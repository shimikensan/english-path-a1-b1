import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from '../firebase';
import type {
  DirectConversationDoc,
  DirectMessageDoc,
  DirectMessagePeer,
  LearnerCEFRLevel,
} from '../types';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import { truncate } from '../utils/helpers';

export const DIRECT_MESSAGE_MAX_CHARS = 600;

/**
 * Preserves exact case of Firebase Auth UIDs (which are case-sensitive)
 * while stripping any disallowed characters to match Firestore isValidId().
 */
export function sanitizeUid(input: string): string {
  return (input ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
}

// --- Global Event Bus for Direct Message Hub & Unread Count ---

type DirectMessageUiEvent =
  | { type: 'open-peer'; peer: DirectMessagePeer }
  | { type: 'open-inbox' };

const uiListeners = new Set<(event: DirectMessageUiEvent) => void>();
const unreadListeners = new Set<(count: number) => void>();
let currentUnreadCount = 0;

export function subscribeDirectMessageUiEvents(
  listener: (event: DirectMessageUiEvent) => void
): () => void {
  uiListeners.add(listener);
  return () => {
    uiListeners.delete(listener);
  };
}

export function openDirectMessageWithPeer(peer: DirectMessagePeer): void {
  uiListeners.forEach((fn) => fn({ type: 'open-peer', peer }));
}

export function openDirectMessageInbox(): void {
  uiListeners.forEach((fn) => fn({ type: 'open-inbox' }));
}

export function publishDirectMessageUnreadCount(count: number): void {
  const safe = Math.max(0, Math.floor(count));
  if (safe === currentUnreadCount) return;
  currentUnreadCount = safe;
  unreadListeners.forEach((fn) => fn(safe));
}

export function getDirectMessageUnreadCount(): number {
  return currentUnreadCount;
}

export function subscribeDirectMessageUnreadCount(
  listener: (count: number) => void
): () => void {
  unreadListeners.add(listener);
  listener(currentUnreadCount);
  return () => {
    unreadListeners.delete(listener);
  };
}

// --- Helpers & Normalizers ---

function normalizeCefrLevel(value: unknown): LearnerCEFRLevel {
  if (
    value === 'A1' ||
    value === 'A2' ||
    value === 'B1' ||
    value === 'B2' ||
    value === 'C1'
  ) {
    return value;
  }
  return 'A1';
}

export function buildSortedParticipantPair(uidA: string, uidB: string): [string, string] {
  const a = sanitizeUid(uidA);
  const b = sanitizeUid(uidB);
  if (!a || !b || a === b) {
    throw new Error('Không thể tạo cuộc trò chuyện với cùng một tài khoản.');
  }
  return a < b ? [a, b] : [b, a];
}

export function buildDirectConversationId(uidA: string, uidB: string): string {
  const [first, second] = buildSortedParticipantPair(uidA, uidB);
  return `dm_${first}_${second}`;
}

export function getConversationPeerUid(
  conversation: DirectConversationDoc,
  myUid: string
): string {
  return conversation.participantUids[0] === myUid
    ? conversation.participantUids[1]
    : conversation.participantUids[0];
}

export function isConversationUnread(
  conversation: DirectConversationDoc,
  myUid: string
): boolean {
  if (!conversation.lastMessageAtMs || !conversation.lastMessageSenderUid) return false;
  if (conversation.lastMessageSenderUid === myUid) return false;
  const myReadAt = conversation.lastReadAtMs?.[myUid] ?? 0;
  return conversation.lastMessageAtMs > myReadAt;
}

function normalizeConversationDoc(
  id: string,
  raw: Record<string, unknown>
): DirectConversationDoc | null {
  const uidsRaw = Array.isArray(raw.participantUids) ? raw.participantUids : [];
  if (uidsRaw.length !== 2 || typeof uidsRaw[0] !== 'string' || typeof uidsRaw[1] !== 'string') {
    return null;
  }
  const pair: [string, string] = [uidsRaw[0], uidsRaw[1]];
  if (!pair[0] || !pair[1] || pair[0] === pair[1]) return null;

  const rawNames = (raw.participantNames && typeof raw.participantNames === 'object'
    ? raw.participantNames
    : {}) as Record<string, unknown>;
  const rawAvatars = (raw.participantAvatars && typeof raw.participantAvatars === 'object'
    ? raw.participantAvatars
    : {}) as Record<string, unknown>;
  const rawLevels = (raw.participantLevels && typeof raw.participantLevels === 'object'
    ? raw.participantLevels
    : {}) as Record<string, unknown>;
  const rawReads = (raw.lastReadAtMs && typeof raw.lastReadAtMs === 'object'
    ? raw.lastReadAtMs
    : {}) as Record<string, unknown>;

  const participantNames: Record<string, string> = {};
  const participantAvatars: Record<string, string> = {};
  const participantLevels: Record<string, LearnerCEFRLevel> = {};
  const lastReadAtMs: Record<string, number> = {};

  for (const uid of pair) {
    const n = typeof rawNames[uid] === 'string' && rawNames[uid].trim() ? rawNames[uid].trim() : 'Phi công';
    participantNames[uid] = truncate(n, 100);
    participantAvatars[uid] = sanitizeAvatarUrl(rawAvatars[uid]);
    participantLevels[uid] = normalizeCefrLevel(rawLevels[uid]);
    const r = Number(rawReads[uid]);
    lastReadAtMs[uid] = Number.isFinite(r) && r >= 0 ? Math.floor(r) : 0;
  }

  return {
    conversationId: typeof raw.conversationId === 'string' && raw.conversationId ? raw.conversationId : id,
    participantUids: pair,
    participantNames,
    participantAvatars,
    participantLevels,
    lastMessageText: typeof raw.lastMessageText === 'string' ? raw.lastMessageText : '',
    lastMessageSenderUid: typeof raw.lastMessageSenderUid === 'string' ? raw.lastMessageSenderUid : '',
    lastMessageAtMs:
      typeof raw.lastMessageAtMs === 'number' && Number.isFinite(raw.lastMessageAtMs)
        ? Math.max(0, Math.floor(raw.lastMessageAtMs))
        : 0,
    lastReadAtMs,
    createdAt: raw.createdAt as DirectConversationDoc['createdAt'],
    updatedAt: raw.updatedAt as DirectConversationDoc['updatedAt'],
  };
}

function normalizeMessageDoc(
  id: string,
  raw: Record<string, unknown>
): DirectMessageDoc | null {
  const uidsRaw = Array.isArray(raw.participantUids) ? raw.participantUids : [];
  if (uidsRaw.length !== 2 || typeof uidsRaw[0] !== 'string' || typeof uidsRaw[1] !== 'string') {
    return null;
  }
  const senderUid = typeof raw.senderUid === 'string' ? raw.senderUid : '';
  const text = typeof raw.text === 'string' ? raw.text : '';
  if (!senderUid || !text) return null;

  return {
    messageId: typeof raw.messageId === 'string' && raw.messageId ? raw.messageId : id,
    conversationId: typeof raw.conversationId === 'string' ? raw.conversationId : '',
    participantUids: [uidsRaw[0], uidsRaw[1]],
    senderUid,
    senderName:
      typeof raw.senderName === 'string' && raw.senderName.trim()
        ? truncate(raw.senderName.trim(), 100)
        : 'Phi công',
    text,
    createdAtMs:
      typeof raw.createdAtMs === 'number' && Number.isFinite(raw.createdAtMs)
        ? Math.max(0, Math.floor(raw.createdAtMs))
        : 0,
    createdAt: raw.createdAt as DirectMessageDoc['createdAt'],
  };
}

// --- Real-Time Subscriptions ---

export function subscribeMyDirectConversations(
  uid: string,
  onData: (conversations: DirectConversationDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'direct_conversations';
  const q = query(collection(db, path), where('participantUids', 'array-contains', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => normalizeConversationDoc(d.id, d.data() as Record<string, unknown>))
        .filter((item): item is DirectConversationDoc => item !== null)
        .sort((a, b) => b.lastMessageAtMs - a.lastMessageAtMs);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else if (!isFirestoreQuotaError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeDirectMessages(
  conversationId: string,
  uid: string,
  onData: (messages: DirectMessageDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = `direct_conversations/${conversationId}/messages`;
  const q = query(collection(db, path), where('participantUids', 'array-contains', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => normalizeMessageDoc(d.id, d.data() as Record<string, unknown>))
        .filter((item): item is DirectMessageDoc => item !== null)
        .sort((a, b) => {
          if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
          return a.messageId.localeCompare(b.messageId);
        });
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else if (!isFirestoreQuotaError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

// --- Mutations ---

function generateMessageId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `msg_${Date.now()}_${rand}`;
}

export async function sendDirectMessage(params: {
  currentUser: {
    uid: string;
    displayName: string;
    avatarUrl?: string;
    currentLevel?: LearnerCEFRLevel;
  };
  peer: DirectMessagePeer;
  text: string;
}): Promise<{ conversationId: string; messageId: string }> {
  const trimmed = params.text.trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập nội dung tin nhắn.');
  }
  if (trimmed.length > DIRECT_MESSAGE_MAX_CHARS) {
    throw new Error(`Tin nhắn tối đa ${DIRECT_MESSAGE_MAX_CHARS} ký tự.`);
  }

  const myUid = sanitizeUid(params.currentUser.uid);
  const peerUid = sanitizeUid(params.peer.uid);
  if (!myUid || !peerUid || myUid === peerUid) {
    throw new Error('Không thể nhắn tin cho chính mình.');
  }

  const participantUids = buildSortedParticipantPair(myUid, peerUid);
  const conversationId = `dm_${participantUids[0]}_${participantUids[1]}`;
  const convRef = doc(db, 'direct_conversations', conversationId);
  const messageId = generateMessageId();
  const msgRef = doc(db, 'direct_conversations', conversationId, 'messages', messageId);

  const myName = truncate(params.currentUser.displayName.trim() || 'Phi công', 100) || 'Phi công';
  const peerName = truncate(params.peer.displayName.trim() || 'Phi công', 100) || 'Phi công';
  const myAvatar = sanitizeAvatarUrl(params.currentUser.avatarUrl);
  const peerAvatar = sanitizeAvatarUrl(params.peer.avatarUrl);
  const myLevel = normalizeCefrLevel(params.currentUser.currentLevel);
  const peerLevel = normalizeCefrLevel(params.peer.currentLevel);
  const previewText = truncate(trimmed.replace(/\s+/g, ' '), 280);

  try {
    const convSnap = await getDoc(convRef);
    let effectiveNowMs = Math.floor(Date.now());
    let canonicalUids: [string, string] = participantUids;

    if (!convSnap.exists()) {
      const createConvPayload = {
        conversationId,
        participantUids: canonicalUids,
        participantNames: {
          [myUid]: myName,
          [peerUid]: peerName,
        },
        participantAvatars: {
          [myUid]: myAvatar,
          [peerUid]: peerAvatar,
        },
        participantLevels: {
          [myUid]: myLevel,
          [peerUid]: peerLevel,
        },
        lastMessageText: previewText,
        lastMessageSenderUid: myUid,
        lastMessageAtMs: effectiveNowMs,
        lastReadAtMs: {
          [myUid]: effectiveNowMs,
          [peerUid]: 0,
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(convRef, createConvPayload);
    } else {
      const existing = normalizeConversationDoc(
        convSnap.id,
        convSnap.data() as Record<string, unknown>
      );
      if (existing) {
        canonicalUids = existing.participantUids;
        effectiveNowMs = Math.floor(Math.max(Date.now(), existing.lastMessageAtMs));
      }
      const existingReads = existing?.lastReadAtMs ?? { [myUid]: 0, [peerUid]: 0 };
      const existingPeerName = existing?.participantNames?.[peerUid] || peerName;
      const existingPeerAvatar = peerAvatar || existing?.participantAvatars?.[peerUid] || '';
      const existingPeerLevel = params.peer.currentLevel
        ? peerLevel
        : existing?.participantLevels?.[peerUid] || peerLevel;

      await updateDoc(convRef, {
        participantNames: {
          [myUid]: myName,
          [peerUid]: existingPeerName,
        },
        participantAvatars: {
          [myUid]: myAvatar,
          [peerUid]: existingPeerAvatar,
        },
        participantLevels: {
          [myUid]: myLevel,
          [peerUid]: existingPeerLevel,
        },
        lastMessageText: previewText,
        lastMessageSenderUid: myUid,
        lastMessageAtMs: effectiveNowMs,
        lastReadAtMs: {
          ...existingReads,
          [myUid]: Math.floor(Math.max(effectiveNowMs, existingReads[myUid] ?? 0)),
        },
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(msgRef, {
      messageId,
      conversationId,
      participantUids: canonicalUids,
      senderUid: myUid,
      senderName: myName,
      text: trimmed,
      createdAtMs: effectiveNowMs,
      createdAt: serverTimestamp(),
    });

    return { conversationId, messageId };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw new Error('Hệ thống đang tạm quá tải. Vui lòng thử lại sau ít phút.');
    }
    handleFirestoreError(error, OperationType.WRITE, `direct_conversations/${conversationId}`);
  }
}

export async function markDirectConversationRead(params: {
  conversation: DirectConversationDoc;
  uid: string;
  myName?: string;
  myAvatarUrl?: string;
  myLevel?: LearnerCEFRLevel;
}): Promise<void> {
  const { conversation, uid } = params;
  const currentRead = conversation.lastReadAtMs?.[uid] ?? 0;
  if (conversation.lastMessageAtMs <= currentRead) {
    return;
  }

  const nextRead = Math.floor(Math.max(Date.now(), conversation.lastMessageAtMs, currentRead));
  const convRef = doc(db, 'direct_conversations', conversation.conversationId);

  const nextNames = { ...conversation.participantNames };
  const nextAvatars = { ...conversation.participantAvatars };
  const nextLevels = { ...conversation.participantLevels };

  if (params.myName && params.myName.trim()) {
    nextNames[uid] = truncate(params.myName.trim(), 100);
  }
  if (params.myAvatarUrl !== undefined) {
    nextAvatars[uid] = sanitizeAvatarUrl(params.myAvatarUrl);
  }
  if (params.myLevel) {
    nextLevels[uid] = normalizeCefrLevel(params.myLevel);
  }

  try {
    await updateDoc(convRef, {
      participantNames: nextNames,
      participantAvatars: nextAvatars,
      participantLevels: nextLevels,
      lastReadAtMs: {
        ...conversation.lastReadAtMs,
        [uid]: nextRead,
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isFirestoreQuotaError(error)) {
      console.error('Failed to mark direct conversation read:', error);
    }
  }
}

export async function deleteDirectMessage(params: {
  conversationId: string;
  messageId: string;
  remainingMessages: DirectMessageDoc[];
}): Promise<void> {
  const { conversationId, messageId, remainingMessages } = params;
  if (!conversationId || !messageId) return;

  const msgRef = doc(db, 'direct_conversations', conversationId, 'messages', messageId);
  const convRef = doc(db, 'direct_conversations', conversationId);

  try {
    await deleteDoc(msgRef);

    const convSnap = await getDoc(convRef);
    if (!convSnap.exists()) return;

    const sortedRemaining = [...remainingMessages]
      .filter((m) => m.messageId !== messageId)
      .sort((a, b) => {
        if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
        return a.messageId.localeCompare(b.messageId);
      });

    const latest = sortedRemaining[sortedRemaining.length - 1];
    if (latest) {
      await updateDoc(convRef, {
        lastMessageText: truncate(latest.text.trim().replace(/\s+/g, ' '), 280),
        lastMessageSenderUid: latest.senderUid,
        lastMessageAtMs: latest.createdAtMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(convRef, {
        lastMessageText: '',
        lastMessageSenderUid: '',
        lastMessageAtMs: 0,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw new Error('Hệ thống đang tạm quá tải. Vui lòng thử lại sau ít phút.');
    }
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `direct_conversations/${conversationId}/messages/${messageId}`
    );
  }
}

export async function deleteDirectConversation(params: {
  conversationId: string;
  currentUid: string;
}): Promise<void> {
  const conversationId = params.conversationId.trim();
  const uid = sanitizeUid(params.currentUid);
  if (!conversationId || !uid) return;

  const messagesCol = collection(db, 'direct_conversations', conversationId, 'messages');
  const convRef = doc(db, 'direct_conversations', conversationId);

  try {
    const snap = await getDocs(
      query(messagesCol, where('participantUids', 'array-contains', uid))
    );

    // Delete subcollection messages first while parent conversation still exists for Security Rules
    const BATCH_LIMIT = 400;
    for (let i = 0; i < snap.docs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      const slice = snap.docs.slice(i, i + BATCH_LIMIT);
      slice.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    const convSnap = await getDoc(convRef);
    if (convSnap.exists()) {
      await deleteDoc(convRef);
    }
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw new Error('Hệ thống đang tạm quá tải. Vui lòng thử lại sau ít phút.');
    }
    handleFirestoreError(error, OperationType.DELETE, `direct_conversations/${conversationId}`);
  }
}
