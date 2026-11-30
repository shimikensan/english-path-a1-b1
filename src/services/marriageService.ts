import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_HANGAR_STATE,
  type PilotGender,
  type PilotHangarState,
} from '../data/pilotGearCatalog';
import {
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from '../firebase';
import type {
  PilotHangarDoc,
  PilotMarriageDoc,
  PilotProposalDoc,
  PilotProposalStatus,
  ProposalTarget,
} from '../types';
import { sanitizeId, truncate } from '../utils/helpers';
import {
  buildCleanPilotHangarPayload,
  normalizeHangarState,
  preserveExistingHangarMonotonicFields,
  safeExistingMonotonicInt,
} from './firestoreService';

export const PROPOSAL_MIN_GEMS_REQUIRED = 10000;
export const PROPOSAL_FEE_GEMS = 2000;
export const WEDDING_MIN_GEMS_REQUIRED = 20000;
export const WEDDING_COST_GEMS = 20000;

// --- Global Event Bus for Proposal Composer, Marriage Hub & Celebration Modal ---

type MarriageUiEvent =
  | { type: 'open-propose'; target: ProposalTarget }
  | { type: 'open-hub'; tab?: 'incoming' | 'sent' | 'status' }
  | { type: 'celebrate-marriage'; marriage: PilotMarriageDoc };

const uiListeners = new Set<(event: MarriageUiEvent) => void>();

export function subscribeMarriageUiEvents(
  listener: (event: MarriageUiEvent) => void
): () => void {
  uiListeners.add(listener);
  return () => {
    uiListeners.delete(listener);
  };
}

export function openProposalComposer(target: ProposalTarget): void {
  uiListeners.forEach((fn) => fn({ type: 'open-propose', target }));
}

export function openMarriageHub(tab: 'incoming' | 'sent' | 'status' = 'incoming'): void {
  uiListeners.forEach((fn) => fn({ type: 'open-hub', tab }));
}

export function triggerMarriageCelebration(marriage: PilotMarriageDoc): void {
  uiListeners.forEach((fn) => fn({ type: 'celebrate-marriage', marriage }));
}

// --- Normalizers ---

function normalizeProposalDoc(
  id: string,
  raw: Record<string, unknown>
): PilotProposalDoc | null {
  const proposerUid = typeof raw.proposerUid === 'string' ? raw.proposerUid : '';
  const recipientUid = typeof raw.recipientUid === 'string' ? raw.recipientUid : '';
  const proposerGender =
    raw.proposerGender === 'male' || raw.proposerGender === 'female'
      ? raw.proposerGender
      : null;
  const recipientGender =
    raw.recipientGender === 'male' || raw.recipientGender === 'female'
      ? raw.recipientGender
      : null;
  if (!proposerUid || !recipientUid || !proposerGender || !recipientGender) {
    return null;
  }
  const status: PilotProposalStatus =
    raw.status === 'pending' ||
    raw.status === 'accepted' ||
    raw.status === 'declined' ||
    raw.status === 'cancelled' ||
    raw.status === 'married'
      ? raw.status
      : 'pending';

  const proposerName = truncate(
    typeof raw.proposerName === 'string' && raw.proposerName.trim()
      ? raw.proposerName.trim()
      : 'Phi công',
    100
  );
  const recipientName = truncate(
    typeof raw.recipientName === 'string' && raw.recipientName.trim()
      ? raw.recipientName.trim()
      : 'Phi công',
    100
  );
  const groomUid =
    typeof raw.groomUid === 'string' && raw.groomUid
      ? raw.groomUid
      : proposerGender === 'male'
        ? proposerUid
        : recipientUid;
  const groomName = truncate(
    typeof raw.groomName === 'string' && raw.groomName.trim()
      ? raw.groomName.trim()
      : proposerGender === 'male'
        ? proposerName
        : recipientName,
    100
  );
  const brideUid =
    typeof raw.brideUid === 'string' && raw.brideUid
      ? raw.brideUid
      : proposerGender === 'female'
        ? proposerUid
        : recipientUid;
  const brideName = truncate(
    typeof raw.brideName === 'string' && raw.brideName.trim()
      ? raw.brideName.trim()
      : proposerGender === 'female'
        ? proposerName
        : recipientName,
    100
  );

  return {
    proposalId: typeof raw.proposalId === 'string' && raw.proposalId ? raw.proposalId : id,
    proposerUid,
    proposerName,
    proposerGender,
    recipientUid,
    recipientName,
    recipientGender,
    groomUid,
    groomName,
    brideUid,
    brideName,
    participantUids: [proposerUid, recipientUid],
    feeGems: Number(raw.feeGems) || PROPOSAL_FEE_GEMS,
    message: typeof raw.message === 'string' ? truncate(raw.message, 200) : '',
    status,
    marriageId: typeof raw.marriageId === 'string' ? raw.marriageId : '',
    createdAtMs: Math.max(0, Math.floor(Number(raw.createdAtMs ?? 0) || 0)),
    respondedAtMs: Math.max(0, Math.floor(Number(raw.respondedAtMs ?? 0) || 0)),
    createdAt: raw.createdAt as PilotProposalDoc['createdAt'],
    updatedAt: raw.updatedAt as PilotProposalDoc['updatedAt'],
  };
}

function normalizeMarriageDoc(
  id: string,
  raw: Record<string, unknown>
): PilotMarriageDoc | null {
  const groomUid = typeof raw.groomUid === 'string' ? raw.groomUid : '';
  const brideUid = typeof raw.brideUid === 'string' ? raw.brideUid : '';
  if (!groomUid || !brideUid || groomUid === brideUid) {
    return null;
  }
  return {
    marriageId: typeof raw.marriageId === 'string' && raw.marriageId ? raw.marriageId : id,
    proposalId: typeof raw.proposalId === 'string' ? raw.proposalId : '',
    groomUid,
    groomName: truncate(
      typeof raw.groomName === 'string' && raw.groomName.trim()
        ? raw.groomName.trim()
        : 'Phi công Nam',
      100
    ),
    brideUid,
    brideName: truncate(
      typeof raw.brideName === 'string' && raw.brideName.trim()
        ? raw.brideName.trim()
        : 'Phi công Nữ',
      100
    ),
    coupleUids: [groomUid, brideUid],
    weddingCostGems: Number(raw.weddingCostGems) || WEDDING_COST_GEMS,
    status: 'married',
    marriedAtMs: Math.max(0, Math.floor(Number(raw.marriedAtMs ?? 0) || 0)),
    createdAt: raw.createdAt as PilotMarriageDoc['createdAt'],
    updatedAt: raw.updatedAt as PilotMarriageDoc['updatedAt'],
  };
}

// --- Real-time Subscriptions ---

export function subscribeMyProposals(
  uid: string,
  onData: (proposals: PilotProposalDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'pilot_proposals'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PilotProposalDoc[] = [];
      snap.forEach((docSnap) => {
        const parsed = normalizeProposalDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) list.push(parsed);
      });
      list.sort((a, b) => (b.respondedAtMs || b.createdAtMs) - (a.respondedAtMs || a.createdAtMs));
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, `pilot_proposals(uid=${uid})`);
      }
    }
  );
}

export function subscribeActiveMarriages(
  onData: (marriages: PilotMarriageDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'pilot_marriages'),
    where('status', '==', 'married')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PilotMarriageDoc[] = [];
      snap.forEach((docSnap) => {
        const parsed = normalizeMarriageDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) list.push(parsed);
      });
      list.sort((a, b) => b.marriedAtMs - a.marriedAtMs);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, 'pilot_marriages');
      }
    }
  );
}

// --- Transactional Mutations ---

export async function sendMarriageProposal(params: {
  proposerUid: string;
  proposerName: string;
  proposerGender: PilotGender;
  recipientUid: string;
  recipientName: string;
  recipientGender: PilotGender;
  availableGems: number;
  message?: string;
}): Promise<{ proposal: PilotProposalDoc; hangar: PilotHangarState }> {
  const {
    proposerUid,
    proposerName,
    proposerGender,
    recipientUid,
    recipientName,
    recipientGender,
    availableGems,
  } = params;

  if (proposerUid === recipientUid) {
    throw new Error('Bạn không thể tự cầu hôn chính mình.');
  }
  if (proposerGender === recipientGender) {
    throw new Error('Chỉ có thể cầu hôn người chơi khác giới tính.');
  }
  if (availableGems < PROPOSAL_MIN_GEMS_REQUIRED) {
    const missing = PROPOSAL_MIN_GEMS_REQUIRED - availableGems;
    throw new Error(
      `Bạn cần có ít nhất ${PROPOSAL_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc để cầu hôn (còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc).`
    );
  }

  const nowMs = Date.now();
  const rand = Math.random().toString(36).slice(2, 7);
  const proposalId = sanitizeId(
    `prop_${proposerUid.slice(0, 10)}_${recipientUid.slice(0, 10)}_${nowMs.toString(36)}_${rand}`
  ).slice(0, 120);
  const proposalPath = `pilot_proposals/${proposalId}`;
  const proposalRef = doc(db, 'pilot_proposals', proposalId);
  const hangarRef = doc(db, 'pilot_hangar', proposerUid);

  const safeProposerName = truncate(proposerName.trim() || 'Phi công', 100);
  const safeRecipientName = truncate(recipientName.trim() || 'Phi công', 100);
  const safeMessage = truncate((params.message ?? '').trim(), 200);

  const groomUid = proposerGender === 'male' ? proposerUid : recipientUid;
  const groomName = proposerGender === 'male' ? safeProposerName : safeRecipientName;
  const brideUid = proposerGender === 'female' ? proposerUid : recipientUid;
  const brideName = proposerGender === 'female' ? safeProposerName : safeRecipientName;

  try {
    return await runTransaction(db, async (tx) => {
      const hangarSnap = await tx.get(hangarRef);
      const existingRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const existingSafe = existingRaw
        ? normalizeHangarState(existingRaw)
        : DEFAULT_HANGAR_STATE;

      const baseSpent = existingRaw
        ? safeExistingMonotonicInt(existingRaw.spentGems, 100000000)
        : existingSafe.spentGems;
      const baseBonus = existingRaw
        ? safeExistingMonotonicInt(existingRaw.bonusGems, 100000000)
        : existingSafe.bonusGems;
      const nextSpentGems = Math.min(100000000, baseSpent + PROPOSAL_FEE_GEMS);

      const resolvedGender = existingSafe.pilotGender ?? proposerGender;
      const nextHangar = preserveExistingHangarMonotonicFields(existingRaw, {
        ...existingSafe,
        pilotGender: resolvedGender,
        equipped: {
          ...existingSafe.equipped,
          gender: resolvedGender,
        },
        spentGems: nextSpentGems,
        bonusGems: baseBonus,
      });

      const proposalDoc: PilotProposalDoc = {
        proposalId,
        proposerUid,
        proposerName: safeProposerName,
        proposerGender,
        recipientUid,
        recipientName: safeRecipientName,
        recipientGender,
        groomUid,
        groomName,
        brideUid,
        brideName,
        participantUids: [proposerUid, recipientUid],
        feeGems: PROPOSAL_FEE_GEMS,
        message: safeMessage,
        status: 'pending',
        marriageId: '',
        createdAtMs: nowMs,
        respondedAtMs: 0,
      };

      tx.set(hangarRef, buildCleanPilotHangarPayload(proposerUid, nextHangar));
      tx.set(proposalRef, {
        ...proposalDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return { proposal: proposalDoc, hangar: nextHangar };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('cầu hôn') || error.message.includes('giới tính'))
    ) {
      throw error;
    }
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    handleFirestoreError(error, OperationType.WRITE, proposalPath);
  }
}

export async function respondToMarriageProposal(params: {
  proposalId: string;
  action: 'accepted' | 'declined' | 'cancelled';
}): Promise<void> {
  const path = `pilot_proposals/${params.proposalId}`;
  try {
    await updateDoc(doc(db, 'pilot_proposals', params.proposalId), {
      status: params.action,
      respondedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function organizeWeddingCeremony(params: {
  proposal: PilotProposalDoc;
  groomUid: string;
  availableGems: number;
}): Promise<{ marriage: PilotMarriageDoc; hangar: PilotHangarState }> {
  const { proposal, groomUid, availableGems } = params;

  if (proposal.status !== 'accepted') {
    throw new Error('Lời cầu hôn cần được đối phương đồng ý trước khi tổ chức đám cưới.');
  }
  if (proposal.groomUid !== groomUid) {
    throw new Error('Chỉ nhân vật Phi Công Nam mới có thể tổ chức đám cưới.');
  }
  if (availableGems < WEDDING_MIN_GEMS_REQUIRED) {
    const missing = WEDDING_MIN_GEMS_REQUIRED - availableGems;
    throw new Error(
      `Nhân vật Nam cần có ít nhất ${WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc để tổ chức đám cưới (còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc).`
    );
  }

  const nowMs = Date.now();
  const rand = Math.random().toString(36).slice(2, 7);
  const marriageId = sanitizeId(
    `wed_${proposal.groomUid.slice(0, 10)}_${proposal.brideUid.slice(0, 10)}_${nowMs.toString(36)}_${rand}`
  ).slice(0, 120);
  const marriagePath = `pilot_marriages/${marriageId}`;
  const marriageRef = doc(db, 'pilot_marriages', marriageId);
  const proposalRef = doc(db, 'pilot_proposals', proposal.proposalId);
  const hangarRef = doc(db, 'pilot_hangar', groomUid);

  try {
    return await runTransaction(db, async (tx) => {
      const [proposalSnap, hangarSnap] = await Promise.all([
        tx.get(proposalRef),
        tx.get(hangarRef),
      ]);

      if (!proposalSnap.exists()) {
        throw new Error('Không tìm thấy thông tin đính hôn.');
      }
      const liveProposal = normalizeProposalDoc(
        proposalSnap.id,
        proposalSnap.data() as Record<string, unknown>
      );
      if (!liveProposal || liveProposal.status !== 'accepted') {
        throw new Error(
          liveProposal?.status === 'married'
            ? 'Hai bạn đã tổ chức đám cưới trước đó rồi!'
            : 'Lời cầu hôn hiện không ở trạng thái đã đồng ý.'
        );
      }
      if (liveProposal.groomUid !== groomUid) {
        throw new Error('Chỉ nhân vật Phi Công Nam mới có thể tổ chức đám cưới.');
      }

      const existingRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const existingSafe = existingRaw
        ? normalizeHangarState(existingRaw)
        : DEFAULT_HANGAR_STATE;

      const baseSpent = existingRaw
        ? safeExistingMonotonicInt(existingRaw.spentGems, 100000000)
        : existingSafe.spentGems;
      const baseBonus = existingRaw
        ? safeExistingMonotonicInt(existingRaw.bonusGems, 100000000)
        : existingSafe.bonusGems;
      const nextSpentGems = Math.min(100000000, baseSpent + WEDDING_COST_GEMS);

      const resolvedGender = existingSafe.pilotGender ?? 'male';
      const nextHangar = preserveExistingHangarMonotonicFields(existingRaw, {
        ...existingSafe,
        pilotGender: resolvedGender,
        equipped: {
          ...existingSafe.equipped,
          gender: resolvedGender,
        },
        spentGems: nextSpentGems,
        bonusGems: baseBonus,
      });

      const marriageDoc: PilotMarriageDoc = {
        marriageId,
        proposalId: liveProposal.proposalId,
        groomUid: liveProposal.groomUid,
        groomName: liveProposal.groomName,
        brideUid: liveProposal.brideUid,
        brideName: liveProposal.brideName,
        coupleUids: [liveProposal.groomUid, liveProposal.brideUid],
        weddingCostGems: WEDDING_COST_GEMS,
        status: 'married',
        marriedAtMs: nowMs,
      };

      tx.set(hangarRef, buildCleanPilotHangarPayload(groomUid, nextHangar));
      tx.set(marriageRef, {
        ...marriageDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(proposalRef, {
        status: 'married',
        marriageId,
        updatedAt: serverTimestamp(),
      });

      return { marriage: marriageDoc, hangar: nextHangar };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('đám cưới') ||
        error.message.includes('đính hôn') ||
        error.message.includes('cầu hôn'))
    ) {
      throw error;
    }
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    handleFirestoreError(error, OperationType.WRITE, marriagePath);
  }
}
