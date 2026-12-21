import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, isFirestoreQuotaError } from '../firebase';
import type {
  PrivateClubAnnouncementDoc,
  PrivateClubAnnouncementPriority,
  PrivateClubCodeDoc,
  PrivateClubDoc,
  PrivateClubInvitationDoc,
} from '../types';
import { toTimestampMillis } from '../utils/helpers';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PRIVATE_CLUBS_COLLECTION = 'private_clubs';
const PRIVATE_CLUB_CODES_COLLECTION = 'private_club_codes';
const PRIVATE_CLUB_INVITATIONS_COLLECTION = 'private_club_invitations';

export function getClubInvitationId(clubId: string, inviteeUid: string): string {
  return `${clubId}_${inviteeUid}`.slice(0, 196);
}

export function normalizePrivateClubCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

export function generatePrivateClubInviteCode(length = 7): string {
  const safeLen = Math.max(6, Math.min(10, Math.floor(length)));
  let out = '';
  for (let i = 0; i < safeLen; i += 1) {
    const idx = Math.floor(Math.random() * INVITE_ALPHABET.length);
    out += INVITE_ALPHABET[idx];
  }
  return out;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.slice(0, 60);
}

function truncateSafe(value: string, max: number): string {
  return value.trim().slice(0, max);
}

async function allocateUniqueClubCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generatePrivateClubInviteCode(7);
    const snap = await getDoc(doc(db, PRIVATE_CLUB_CODES_COLLECTION, candidate));
    if (!snap.exists()) {
      return candidate;
    }
  }
  return generatePrivateClubInviteCode(8);
}

export function subscribeMyPrivateClubs(
  uid: string,
  onUpdate: (clubs: PrivateClubDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, PRIVATE_CLUBS_COLLECTION),
    where('memberUids', 'array-contains', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PrivateClubDoc[] = snapshot.docs.map((d) => {
        const data = d.data() as PrivateClubDoc;
        return {
          ...data,
          clubId: data.clubId || d.id,
          deputyUids: Array.isArray(data.deputyUids) ? data.deputyUids : [],
          memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
          maxMembers: typeof data.maxMembers === 'number' ? data.maxMembers : 50,
        };
      });
      list.sort((a, b) => {
        const aMs = toTimestampMillis(a.updatedAt) ?? toTimestampMillis(a.createdAt) ?? 0;
        const bMs = toTimestampMillis(b.updatedAt) ?? toTimestampMillis(b.createdAt) ?? 0;
        return bMs - aMs;
      });
      onUpdate(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        console.error('Private clubs subscription error:', err);
      }
    }
  );
}

export function subscribeClubAnnouncements(
  clubId: string,
  onUpdate: (announcements: PrivateClubAnnouncementDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, PRIVATE_CLUBS_COLLECTION, clubId, 'announcements'),
    orderBy('createdAtMs', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PrivateClubAnnouncementDoc[] = snapshot.docs.map((d) => {
        const data = d.data() as PrivateClubAnnouncementDoc;
        return {
          ...data,
          announcementId: data.announcementId || d.id,
          clubId: data.clubId || clubId,
          pinned: Boolean(data.pinned),
          priority: data.priority === 'important' ? 'important' : 'normal',
          authorRole: data.authorRole === 'leader' ? 'leader' : 'deputy',
        };
      });
      list.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
      });
      onUpdate(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        console.error('Private club announcements subscription error:', err);
      }
    }
  );
}

export async function createPrivateClub(params: {
  name: string;
  description: string;
  maxMembers: number;
  leaderUid: string;
  leaderName: string;
}): Promise<{ clubId: string; inviteCode: string; name: string }> {
  const safeName = truncateSafe(params.name, 80);
  if (safeName.length < 2) {
    throw new Error('Tên Club cần có ít nhất 2 ký tự.');
  }
  const safeDescription = truncateSafe(params.description, 280);
  const safeMax = Math.max(2, Math.min(100, Math.floor(params.maxMembers || 50)));
  const safeLeaderName = truncateSafe(params.leaderName || 'Phi công tập sự', 100) || 'Phi công tập sự';

  const clubId = generateId('club');
  const inviteCode = await allocateUniqueClubCode();

  const clubRef = doc(db, PRIVATE_CLUBS_COLLECTION, clubId);
  const codeRef = doc(db, PRIVATE_CLUB_CODES_COLLECTION, inviteCode);

  const batch = writeBatch(db);
  batch.set(clubRef, {
    clubId,
    name: safeName,
    description: safeDescription,
    inviteCode,
    leaderUid: params.leaderUid,
    leaderName: safeLeaderName,
    deputyUids: [],
    memberUids: [params.leaderUid],
    maxMembers: safeMax,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(codeRef, {
    code: inviteCode,
    clubId,
    clubName: safeName,
    leaderUid: params.leaderUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return { clubId, inviteCode, name: safeName };
}

export async function joinPrivateClubByCode(params: {
  inviteCode: string;
  uid: string;
  existingClubIds?: string[];
}): Promise<{ clubId: string; clubName: string; alreadyMember: boolean }> {
  const normalized = normalizePrivateClubCode(params.inviteCode);
  if (normalized.length < 6 || normalized.length > 10) {
    throw new Error('Mã số Club gồm 6 đến 10 ký tự chữ in hoa và số.');
  }

  const codeSnap = await getDoc(doc(db, PRIVATE_CLUB_CODES_COLLECTION, normalized));
  if (!codeSnap.exists()) {
    throw new Error('Không tìm thấy Club với mã số này. Vui lòng kiểm tra lại mã từ Trưởng nhóm.');
  }

  const codeData = codeSnap.data() as PrivateClubCodeDoc;
  if (params.existingClubIds?.includes(codeData.clubId)) {
    return {
      clubId: codeData.clubId,
      clubName: codeData.clubName,
      alreadyMember: true,
    };
  }

  try {
    await updateDoc(doc(db, PRIVATE_CLUBS_COLLECTION, codeData.clubId), {
      memberUids: arrayUnion(params.uid),
      lastJoinProof: `${normalized}_${params.uid}`,
      updatedAt: serverTimestamp(),
    });
    return {
      clubId: codeData.clubId,
      clubName: codeData.clubName,
      alreadyMember: false,
    };
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      throw err;
    }
    throw new Error(
      'Không thể tham gia Club này (có thể nhóm đã đủ thành viên tối đa, bạn đã ở trong nhóm, hoặc mã mời vừa được đổi mới).'
    );
  }
}

export async function updatePrivateClubSettings(params: {
  clubId: string;
  inviteCode: string;
  name: string;
  description: string;
  maxMembers: number;
  currentMemberCount: number;
}): Promise<void> {
  const safeName = truncateSafe(params.name, 80);
  if (safeName.length < 2) {
    throw new Error('Tên Club cần có ít nhất 2 ký tự.');
  }
  const safeDescription = truncateSafe(params.description, 280);
  const safeMax = Math.max(
    Math.max(2, params.currentMemberCount),
    Math.min(100, Math.floor(params.maxMembers || 50))
  );

  const batch = writeBatch(db);
  batch.update(doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId), {
    name: safeName,
    description: safeDescription,
    maxMembers: safeMax,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, PRIVATE_CLUB_CODES_COLLECTION, params.inviteCode), {
    clubName: safeName,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function regeneratePrivateClubInviteCode(params: {
  clubId: string;
  oldCode: string;
  clubName: string;
  leaderUid: string;
}): Promise<string> {
  const newCode = await allocateUniqueClubCode();
  const batch = writeBatch(db);
  batch.delete(doc(db, PRIVATE_CLUB_CODES_COLLECTION, params.oldCode));
  batch.set(doc(db, PRIVATE_CLUB_CODES_COLLECTION, newCode), {
    code: newCode,
    clubId: params.clubId,
    clubName: truncateSafe(params.clubName, 80),
    leaderUid: params.leaderUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId), {
    inviteCode: newCode,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return newCode;
}

export async function setClubDeputyRole(params: {
  clubId: string;
  targetUid: string;
  makeDeputy: boolean;
}): Promise<void> {
  await updateDoc(doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId), {
    deputyUids: params.makeDeputy ? arrayUnion(params.targetUid) : arrayRemove(params.targetUid),
    updatedAt: serverTimestamp(),
  });
}

export async function kickClubMember(params: {
  clubId: string;
  targetUid: string;
  actorIsLeader: boolean;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    memberUids: arrayRemove(params.targetUid),
    updatedAt: serverTimestamp(),
  };
  if (params.actorIsLeader) {
    payload.deputyUids = arrayRemove(params.targetUid);
  }
  await updateDoc(doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId), payload);
}

export async function leavePrivateClub(params: {
  clubId: string;
  uid: string;
}): Promise<void> {
  await updateDoc(doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId), {
    memberUids: arrayRemove(params.uid),
    deputyUids: arrayRemove(params.uid),
    updatedAt: serverTimestamp(),
  });
}

export async function transferClubLeadership(params: {
  clubId: string;
  inviteCode: string;
  newLeaderUid: string;
  newLeaderName: string;
}): Promise<void> {
  const safeLeaderName = truncateSafe(params.newLeaderName || 'Phi công tập sự', 100) || 'Phi công tập sự';
  const batch = writeBatch(db);
  batch.update(doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId), {
    leaderUid: params.newLeaderUid,
    leaderName: safeLeaderName,
    deputyUids: arrayRemove(params.newLeaderUid),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, PRIVATE_CLUB_CODES_COLLECTION, params.inviteCode), {
    leaderUid: params.newLeaderUid,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function deletePrivateClub(params: {
  clubId: string;
  inviteCode: string;
}): Promise<void> {
  const annSnap = await getDocs(
    query(collection(db, PRIVATE_CLUBS_COLLECTION, params.clubId, 'announcements'), limit(50))
  );

  const normalizedCode = normalizePrivateClubCode(params.inviteCode);
  let codeExists = false;
  if (normalizedCode.length >= 6) {
    const codeSnap = await getDoc(doc(db, PRIVATE_CLUB_CODES_COLLECTION, normalizedCode));
    codeExists = codeSnap.exists();
  }

  const batch = writeBatch(db);
  for (const d of annSnap.docs) {
    batch.delete(d.ref);
  }
  if (codeExists) {
    batch.delete(doc(db, PRIVATE_CLUB_CODES_COLLECTION, normalizedCode));
  }
  batch.delete(doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId));
  await batch.commit();
}

export async function postClubAnnouncement(params: {
  clubId: string;
  title: string;
  content: string;
  priority: PrivateClubAnnouncementPriority;
  pinned: boolean;
  authorUid: string;
  authorName: string;
  authorRole: 'leader' | 'deputy';
}): Promise<string> {
  const safeTitle = truncateSafe(params.title, 160);
  const safeContent = truncateSafe(params.content, 2500);
  if (!safeTitle) {
    throw new Error('Vui lòng nhập tiêu đề thông báo.');
  }
  if (!safeContent) {
    throw new Error('Vui lòng nhập nội dung thông báo.');
  }
  const announcementId = generateId('ann');
  const safeAuthorName = truncateSafe(params.authorName || 'Phi công tập sự', 100) || 'Phi công tập sự';

  await setDoc(doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId, 'announcements', announcementId), {
    announcementId,
    clubId: params.clubId,
    title: safeTitle,
    content: safeContent,
    priority: params.priority === 'important' ? 'important' : 'normal',
    pinned: Boolean(params.pinned),
    authorUid: params.authorUid,
    authorName: safeAuthorName,
    authorRole: params.authorRole,
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return announcementId;
}

export async function togglePinClubAnnouncement(params: {
  clubId: string;
  announcementId: string;
  pinned: boolean;
}): Promise<void> {
  await updateDoc(
    doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId, 'announcements', params.announcementId),
    {
      pinned: params.pinned,
      updatedAt: serverTimestamp(),
    }
  );
}

export async function deleteClubAnnouncement(params: {
  clubId: string;
  announcementId: string;
}): Promise<void> {
  await deleteDoc(
    doc(db, PRIVATE_CLUBS_COLLECTION, params.clubId, 'announcements', params.announcementId)
  );
}

// =========================================================================
// DIRECT IN-APP PRIVATE CLUB INVITATIONS
// =========================================================================

function mapClubInvitationDoc(id: string, data: PrivateClubInvitationDoc): PrivateClubInvitationDoc {
  return {
    ...data,
    invitationId: data.invitationId || id,
    inviterRole: data.inviterRole === 'leader' ? 'leader' : 'deputy',
    message: typeof data.message === 'string' ? data.message : '',
    createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : 0,
    respondedAtMs: typeof data.respondedAtMs === 'number' ? data.respondedAtMs : 0,
  };
}

export function subscribeIncomingClubInvitations(
  inviteeUid: string,
  onUpdate: (invitations: PrivateClubInvitationDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, PRIVATE_CLUB_INVITATIONS_COLLECTION),
    where('inviteeUid', '==', inviteeUid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapClubInvitationDoc(d.id, d.data() as PrivateClubInvitationDoc))
        .filter((inv) => inv.status === 'pending')
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onUpdate(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        console.error('Incoming club invitations subscription error:', err);
      }
    }
  );
}

export function subscribeClubOutgoingInvitations(
  clubId: string,
  onUpdate: (invitations: PrivateClubInvitationDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, PRIVATE_CLUB_INVITATIONS_COLLECTION),
    where('clubId', '==', clubId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapClubInvitationDoc(d.id, d.data() as PrivateClubInvitationDoc))
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onUpdate(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        console.error('Outgoing club invitations subscription error:', err);
      }
    }
  );
}

export async function sendPrivateClubInvitation(params: {
  clubId: string;
  clubName: string;
  inviteCode: string;
  inviterUid: string;
  inviterName: string;
  inviterRole: 'leader' | 'deputy';
  inviteeUid: string;
  inviteeName: string;
  message?: string;
}): Promise<string> {
  if (!params.inviteeUid || params.inviteeUid === params.inviterUid) {
    throw new Error('Không thể gửi lời mời cho chính bạn.');
  }
  const safeClubName = truncateSafe(params.clubName, 80);
  const safeCode = normalizePrivateClubCode(params.inviteCode);
  if (safeClubName.length < 2 || safeCode.length < 6) {
    throw new Error('Thông tin Club chưa hợp lệ để gửi lời mời.');
  }
  const safeInviterName = truncateSafe(params.inviterName || 'Phi công tập sự', 100) || 'Phi công tập sự';
  const safeInviteeName = truncateSafe(params.inviteeName || 'Phi công tập sự', 100) || 'Phi công tập sự';
  const safeMessage = truncateSafe(params.message ?? '', 160);
  const invitationId = getClubInvitationId(params.clubId, params.inviteeUid);
  const invRef = doc(db, PRIVATE_CLUB_INVITATIONS_COLLECTION, invitationId);

  const existingSnap = await getDoc(invRef);
  const nowMs = Date.now();

  if (existingSnap.exists()) {
    await updateDoc(invRef, {
      clubName: safeClubName,
      inviteCode: safeCode,
      inviterUid: params.inviterUid,
      inviterName: safeInviterName,
      inviterRole: params.inviterRole,
      inviteeName: safeInviteeName,
      message: safeMessage,
      status: 'pending',
      createdAtMs: nowMs,
      respondedAtMs: 0,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(invRef, {
      invitationId,
      clubId: params.clubId,
      clubName: safeClubName,
      inviteCode: safeCode,
      inviterUid: params.inviterUid,
      inviterName: safeInviterName,
      inviterRole: params.inviterRole,
      inviteeUid: params.inviteeUid,
      inviteeName: safeInviteeName,
      message: safeMessage,
      status: 'pending',
      createdAtMs: nowMs,
      respondedAtMs: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  return invitationId;
}

export async function acceptPrivateClubInvitation(params: {
  invitation: PrivateClubInvitationDoc;
  uid: string;
  existingClubIds?: string[];
}): Promise<{ clubId: string; clubName: string; alreadyMember: boolean }> {
  const { invitation, uid } = params;
  const invRef = doc(db, PRIVATE_CLUB_INVITATIONS_COLLECTION, invitation.invitationId);

  if (params.existingClubIds?.includes(invitation.clubId)) {
    await updateDoc(invRef, {
      status: 'accepted',
      respondedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    return {
      clubId: invitation.clubId,
      clubName: invitation.clubName,
      alreadyMember: true,
    };
  }

  const normalizedCode = normalizePrivateClubCode(invitation.inviteCode);
  const clubRef = doc(db, PRIVATE_CLUBS_COLLECTION, invitation.clubId);

  try {
    const batch = writeBatch(db);
    batch.update(clubRef, {
      memberUids: arrayUnion(uid),
      lastJoinProof: `${normalizedCode}_${uid}`,
      updatedAt: serverTimestamp(),
    });
    batch.update(invRef, {
      status: 'accepted',
      respondedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      clubId: invitation.clubId,
      clubName: invitation.clubName,
      alreadyMember: false,
    };
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      throw err;
    }
    throw new Error(
      'Không thể chấp nhận lời mời này (có thể Club đã đủ thành viên tối đa, nhóm đã giải tán, hoặc Trưởng nhóm vừa đổi mã mời mới).'
    );
  }
}

export async function declinePrivateClubInvitation(invitationId: string): Promise<void> {
  await updateDoc(doc(db, PRIVATE_CLUB_INVITATIONS_COLLECTION, invitationId), {
    status: 'declined',
    respondedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
}

export async function cancelPrivateClubInvitation(invitationId: string): Promise<void> {
  await updateDoc(doc(db, PRIVATE_CLUB_INVITATIONS_COLLECTION, invitationId), {
    status: 'cancelled',
    respondedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
}
