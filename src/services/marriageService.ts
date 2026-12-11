import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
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
  auth,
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
export const DIVORCE_COST_GEMS = 10000;

// --- Global Event Bus for Proposal Composer, Marriage Hub & Celebration Modal ---

type MarriageUiEvent =
  | { type: 'open-propose'; target: ProposalTarget }
  | { type: 'open-hub'; tab?: 'incoming' | 'sent' | 'status' }
  | { type: 'open-divorce' }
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

export function openDivorceConfirm(): void {
  uiListeners.forEach((fn) => fn({ type: 'open-divorce' }));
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
    proposalId: id || (typeof raw.proposalId === 'string' ? raw.proposalId : ''),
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
  const status: PilotMarriageDoc['status'] =
    raw.status === 'divorced' ? 'divorced' : 'married';
  const divorcedByUid =
    typeof raw.divorcedByUid === 'string' && raw.divorcedByUid ? raw.divorcedByUid : undefined;
  const divorcedByName =
    typeof raw.divorcedByName === 'string' && raw.divorcedByName.trim()
      ? truncate(raw.divorcedByName.trim(), 100)
      : undefined;
  const divorceCostGems =
    typeof raw.divorceCostGems === 'number' && Number.isFinite(raw.divorceCostGems)
      ? Math.max(0, Math.floor(raw.divorceCostGems))
      : undefined;
  const divorcedAtMs =
    typeof raw.divorcedAtMs === 'number' && Number.isFinite(raw.divorcedAtMs)
      ? Math.max(0, Math.floor(raw.divorcedAtMs))
      : undefined;

  return {
    marriageId: id || (typeof raw.marriageId === 'string' ? raw.marriageId : ''),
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
    status,
    marriedAtMs: Math.max(0, Math.floor(Number(raw.marriedAtMs ?? 0) || 0)),
    ...(divorcedByUid ? { divorcedByUid } : {}),
    ...(divorcedByName ? { divorcedByName } : {}),
    ...(divorceCostGems !== undefined ? { divorceCostGems } : {}),
    ...(divorcedAtMs !== undefined ? { divorcedAtMs } : {}),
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

export function subscribeMyMarriage(
  uid: string,
  onData: (marriage: PilotMarriageDoc | null) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'pilot_marriages'),
    where('coupleUids', 'array-contains', uid)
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
        if (parsed && parsed.status === 'married') {
          list.push(parsed);
        }
      });
      list.sort((a, b) => b.marriedAtMs - a.marriedAtMs);
      onData(list[0] ?? null);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, `pilot_marriages(uid=${uid})`);
      }
    }
  );
}

export async function fetchMarriageById(marriageId: string): Promise<PilotMarriageDoc | null> {
  const safeId = sanitizeId(marriageId);
  if (!safeId) return null;
  try {
    const snap = await getDoc(doc(db, 'pilot_marriages', safeId));
    if (!snap.exists()) return null;
    return normalizeMarriageDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

// --- Transactional Mutations ---

function isPermissionError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

function isRecoverableTxError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return (
    code === 'aborted' ||
    code === 'failed-precondition' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'internal' ||
    code === 'unknown'
  );
}

async function refreshAuthTokenIfPossible(): Promise<void> {
  if (!auth.currentUser) return;
  await auth.currentUser.reload().catch(() => undefined);
  await auth.currentUser.getIdToken(true).catch(() => undefined);
}

function buildHangarUpdateFromExisting(params: {
  existingRaw: Partial<PilotHangarDoc> | null;
  localHangar?: PilotHangarState | null;
  fallbackGender: PilotGender;
  feeGems: number;
}): PilotHangarState {
  const { existingRaw, localHangar, fallbackGender, feeGems } = params;
  const existingSafe = existingRaw
    ? normalizeHangarState(existingRaw)
    : localHangar
      ? normalizeHangarState(localHangar)
      : DEFAULT_HANGAR_STATE;

  const baseSpent = existingRaw
    ? safeExistingMonotonicInt(existingRaw.spentGems, 100000000)
    : existingSafe.spentGems;
  const baseBonus = existingRaw
    ? safeExistingMonotonicInt(existingRaw.bonusGems, 100000000)
    : existingSafe.bonusGems;
  const nextSpentGems = Math.min(100000000, baseSpent + Math.max(0, feeGems));

  const resolvedGender = existingSafe.pilotGender ?? fallbackGender;
  return preserveExistingHangarMonotonicFields(existingRaw, {
    ...existingSafe,
    pilotGender: resolvedGender,
    equipped: {
      ...existingSafe.equipped,
      gender: resolvedGender,
    },
    spentGems: nextSpentGems,
    bonusGems: baseBonus,
  });
}

async function readServerHangarDoc(
  hangarRef: ReturnType<typeof doc>
): Promise<{ exists: boolean; raw: Partial<PilotHangarDoc> | null }> {
  try {
    const serverSnap = await getDocFromServer(hangarRef);
    return serverSnap.exists()
      ? { exists: true, raw: serverSnap.data() as Partial<PilotHangarDoc> }
      : { exists: false, raw: null };
  } catch {
    const cachedSnap = await getDoc(hangarRef);
    return cachedSnap.exists()
      ? { exists: true, raw: cachedSnap.data() as Partial<PilotHangarDoc> }
      : { exists: false, raw: null };
  }
}

export async function sendMarriageProposal(params: {
  proposerUid: string;
  proposerName: string;
  proposerGender: PilotGender;
  recipientUid: string;
  recipientName: string;
  recipientGender: PilotGender;
  availableGems: number;
  message?: string;
  localHangar?: PilotHangarState | null;
}): Promise<{ proposal: PilotProposalDoc; hangar: PilotHangarState }> {
  const {
    proposerUid,
    proposerName,
    proposerGender,
    recipientUid,
    recipientName,
    recipientGender,
    availableGems,
    localHangar,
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
  if (auth.currentUser && auth.currentUser.uid !== proposerUid) {
    throw new Error('Phiên đăng nhập không khớp. Vui lòng tải lại trang rồi thử lại.');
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

  const executeProposalTransaction = async (): Promise<{
    proposal: PilotProposalDoc;
    hangar: PilotHangarState;
  }> => {
    return runTransaction(db, async (tx) => {
      const hangarSnap = await tx.get(hangarRef);
      const existingRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const nextHangar = buildHangarUpdateFromExisting({
        existingRaw,
        localHangar,
        fallbackGender: proposerGender,
        feeGems: PROPOSAL_FEE_GEMS,
      });

      tx.set(hangarRef, buildCleanPilotHangarPayload(proposerUid, nextHangar));
      tx.set(proposalRef, {
        ...proposalDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return { proposal: proposalDoc, hangar: nextHangar };
    });
  };

  const hangarPath = `pilot_hangar/${proposerUid}`;
  let lastFailedPath = proposalPath;

  const executeSequentialServerFallback = async (): Promise<{
    proposal: PilotProposalDoc;
    hangar: PilotHangarState;
  }> => {
    const serverHangar = await readServerHangarDoc(hangarRef);

    // Ensure pilot_hangar/{proposerUid} exists before creating the proposal (without charging gems yet)
    if (!serverHangar.exists) {
      lastFailedPath = hangarPath;
      const bootstrapHangar = buildHangarUpdateFromExisting({
        existingRaw: null,
        localHangar,
        fallbackGender: proposerGender,
        feeGems: 0,
      });
      await setDoc(hangarRef, buildCleanPilotHangarPayload(proposerUid, bootstrapHangar));
    }

    // Create the proposal first so gems are never deducted if the proposal write is rejected
    lastFailedPath = proposalPath;
    await setDoc(proposalRef, {
      ...proposalDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Deduct proposal fee on the authoritative hangar state
    lastFailedPath = hangarPath;
    const latestHangar = await readServerHangarDoc(hangarRef);
    const nextHangar = buildHangarUpdateFromExisting({
      existingRaw: latestHangar.raw ?? serverHangar.raw,
      localHangar,
      fallbackGender: proposerGender,
      feeGems: PROPOSAL_FEE_GEMS,
    });
    try {
      await setDoc(hangarRef, buildCleanPilotHangarPayload(proposerUid, nextHangar));
    } catch (hangarErr) {
      if (isPermissionError(hangarErr) && auth.currentUser) {
        await refreshAuthTokenIfPossible();
        await setDoc(hangarRef, buildCleanPilotHangarPayload(proposerUid, nextHangar));
      } else {
        throw hangarErr;
      }
    }

    return { proposal: proposalDoc, hangar: nextHangar };
  };

  const isBusinessError = (err: unknown): boolean =>
    err instanceof Error &&
    (err.message.includes('cầu hôn') ||
      err.message.includes('giới tính') ||
      err.message.includes('Phiên đăng nhập'));

  try {
    return await executeProposalTransaction();
  } catch (error) {
    if (isBusinessError(error)) {
      throw error;
    }
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    if (isPermissionError(error) && auth.currentUser) {
      try {
        await refreshAuthTokenIfPossible();
        return await executeProposalTransaction();
      } catch (retryError) {
        if (isBusinessError(retryError)) throw retryError;
        if (isFirestoreQuotaError(retryError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        if (isPermissionError(retryError) || isRecoverableTxError(retryError)) {
          try {
            return await executeSequentialServerFallback();
          } catch (fallbackError) {
            if (isBusinessError(fallbackError)) throw fallbackError;
            if (isFirestoreQuotaError(fallbackError)) {
              throw new Error(
                'Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.'
              );
            }
            handleFirestoreError(fallbackError, OperationType.WRITE, lastFailedPath);
          }
        }
        handleFirestoreError(retryError, OperationType.WRITE, proposalPath);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeSequentialServerFallback();
      } catch (fallbackError) {
        if (isBusinessError(fallbackError)) throw fallbackError;
        if (isFirestoreQuotaError(fallbackError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        handleFirestoreError(fallbackError, OperationType.WRITE, lastFailedPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, proposalPath);
  }
}

export async function respondToMarriageProposal(params: {
  proposalId: string;
  action: 'accepted' | 'declined' | 'cancelled';
}): Promise<void> {
  const path = `pilot_proposals/${params.proposalId}`;
  const runUpdate = () =>
    updateDoc(doc(db, 'pilot_proposals', params.proposalId), {
      status: params.action,
      respondedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });

  try {
    await runUpdate();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    if (isPermissionError(error) && auth.currentUser) {
      try {
        await refreshAuthTokenIfPossible();
        await runUpdate();
        return;
      } catch (retryError) {
        if (isFirestoreQuotaError(retryError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function organizeWeddingCeremony(params: {
  proposal: PilotProposalDoc;
  groomUid: string;
  availableGems: number;
  localHangar?: PilotHangarState | null;
  groomNameOverride?: string;
  brideNameOverride?: string;
}): Promise<{ marriage: PilotMarriageDoc; hangar: PilotHangarState }> {
  const {
    proposal,
    groomUid,
    availableGems,
    localHangar,
    groomNameOverride,
    brideNameOverride,
  } = params;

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

  const executeWeddingTransaction = async (): Promise<{
    marriage: PilotMarriageDoc;
    hangar: PilotHangarState;
  }> => {
    return runTransaction(db, async (tx) => {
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
      const nextHangar = buildHangarUpdateFromExisting({
        existingRaw,
        localHangar,
        fallbackGender: 'male',
        feeGems: WEDDING_COST_GEMS,
      });

      const resolvedGroomName = truncate(
        groomNameOverride?.trim() || liveProposal.groomName || 'Phi công Nam',
        100
      );
      const resolvedBrideName = truncate(
        brideNameOverride?.trim() || liveProposal.brideName || 'Phi công Nữ',
        100
      );

      const marriageDoc: PilotMarriageDoc = {
        marriageId,
        proposalId: liveProposal.proposalId,
        groomUid: liveProposal.groomUid,
        groomName: resolvedGroomName,
        brideUid: liveProposal.brideUid,
        brideName: resolvedBrideName,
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
  };

  const groomHangarPath = `pilot_hangar/${groomUid}`;
  let lastWeddingFailedPath = marriagePath;

  const executeWeddingSequentialFallback = async (): Promise<{
    marriage: PilotMarriageDoc;
    hangar: PilotHangarState;
  }> => {
    const proposalSnap = await getDocFromServer(proposalRef).catch(() => getDoc(proposalRef));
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

    const serverHangar = await readServerHangarDoc(hangarRef);
    if (!serverHangar.exists) {
      lastWeddingFailedPath = groomHangarPath;
      const bootstrapHangar = buildHangarUpdateFromExisting({
        existingRaw: null,
        localHangar,
        fallbackGender: 'male',
        feeGems: 0,
      });
      await setDoc(hangarRef, buildCleanPilotHangarPayload(groomUid, bootstrapHangar));
    }

    const resolvedGroomName = truncate(
      groomNameOverride?.trim() || liveProposal.groomName || 'Phi công Nam',
      100
    );
    const resolvedBrideName = truncate(
      brideNameOverride?.trim() || liveProposal.brideName || 'Phi công Nữ',
      100
    );

    const marriageDoc: PilotMarriageDoc = {
      marriageId,
      proposalId: liveProposal.proposalId,
      groomUid: liveProposal.groomUid,
      groomName: resolvedGroomName,
      brideUid: liveProposal.brideUid,
      brideName: resolvedBrideName,
      coupleUids: [liveProposal.groomUid, liveProposal.brideUid],
      weddingCostGems: WEDDING_COST_GEMS,
      status: 'married',
      marriedAtMs: nowMs,
    };

    lastWeddingFailedPath = marriagePath;
    await setDoc(marriageRef, {
      ...marriageDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    lastWeddingFailedPath = `pilot_proposals/${proposal.proposalId}`;
    await updateDoc(proposalRef, {
      status: 'married',
      marriageId,
      updatedAt: serverTimestamp(),
    });

    lastWeddingFailedPath = groomHangarPath;
    const latestHangar = await readServerHangarDoc(hangarRef);
    const nextHangar = buildHangarUpdateFromExisting({
      existingRaw: latestHangar.raw ?? serverHangar.raw,
      localHangar,
      fallbackGender: 'male',
      feeGems: WEDDING_COST_GEMS,
    });
    try {
      await setDoc(hangarRef, buildCleanPilotHangarPayload(groomUid, nextHangar));
    } catch (hangarErr) {
      if (isPermissionError(hangarErr) && auth.currentUser) {
        await refreshAuthTokenIfPossible();
        await setDoc(hangarRef, buildCleanPilotHangarPayload(groomUid, nextHangar));
      } else {
        throw hangarErr;
      }
    }

    return { marriage: marriageDoc, hangar: nextHangar };
  };

  const isWeddingBusinessError = (err: unknown): boolean =>
    err instanceof Error &&
    (err.message.includes('đám cưới') ||
      err.message.includes('đính hôn') ||
      err.message.includes('cầu hôn'));

  try {
    return await executeWeddingTransaction();
  } catch (error) {
    if (isWeddingBusinessError(error)) {
      throw error;
    }
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    if (isPermissionError(error) && auth.currentUser) {
      try {
        await refreshAuthTokenIfPossible();
        return await executeWeddingTransaction();
      } catch (retryError) {
        if (isWeddingBusinessError(retryError)) throw retryError;
        if (isFirestoreQuotaError(retryError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        if (isPermissionError(retryError) || isRecoverableTxError(retryError)) {
          try {
            return await executeWeddingSequentialFallback();
          } catch (fallbackError) {
            if (isWeddingBusinessError(fallbackError)) throw fallbackError;
            if (isFirestoreQuotaError(fallbackError)) {
              throw new Error(
                'Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.'
              );
            }
            handleFirestoreError(fallbackError, OperationType.WRITE, lastWeddingFailedPath);
          }
        }
        handleFirestoreError(retryError, OperationType.WRITE, marriagePath);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeWeddingSequentialFallback();
      } catch (fallbackError) {
        if (isWeddingBusinessError(fallbackError)) throw fallbackError;
        if (isFirestoreQuotaError(fallbackError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        handleFirestoreError(fallbackError, OperationType.WRITE, lastWeddingFailedPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, marriagePath);
  }
}

export async function divorceMarriage(params: {
  marriage: PilotMarriageDoc;
  requesterUid: string;
  requesterName: string;
  availableGems: number;
  localHangar?: PilotHangarState | null;
}): Promise<{ marriage: PilotMarriageDoc; hangar: PilotHangarState }> {
  const { marriage, requesterUid, requesterName, availableGems, localHangar } = params;

  const isGroom = marriage.groomUid === requesterUid;
  const isBride = marriage.brideUid === requesterUid;
  if (!isGroom && !isBride) {
    throw new Error('Bạn không phải là một trong hai vợ chồng của cuộc hôn nhân này.');
  }
  if (marriage.status !== 'married') {
    throw new Error('Cuộc hôn nhân này đã kết thúc trước đó rồi.');
  }
  if (availableGems < DIVORCE_COST_GEMS) {
    const missing = DIVORCE_COST_GEMS - availableGems;
    throw new Error(
      `Bạn cần có đủ ${DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc để ly hôn (còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc).`
    );
  }
  if (auth.currentUser && auth.currentUser.uid !== requesterUid) {
    throw new Error('Phiên đăng nhập không khớp. Vui lòng tải lại trang rồi thử lại.');
  }

  const nowMs = Date.now();
  const safeRequesterName = truncate(
    requesterName.trim() || (isGroom ? marriage.groomName : marriage.brideName) || 'Phi công',
    100
  );
  const requesterGender: PilotGender = isGroom ? 'male' : 'female';
  const marriagePath = `pilot_marriages/${marriage.marriageId}`;
  const hangarPath = `pilot_hangar/${requesterUid}`;
  const marriageRef = doc(db, 'pilot_marriages', marriage.marriageId);
  const hangarRef = doc(db, 'pilot_hangar', requesterUid);

  const executeDivorceTransaction = async (): Promise<{
    marriage: PilotMarriageDoc;
    hangar: PilotHangarState;
  }> => {
    return runTransaction(db, async (tx) => {
      const [marriageSnap, hangarSnap] = await Promise.all([
        tx.get(marriageRef),
        tx.get(hangarRef),
      ]);

      if (!marriageSnap.exists()) {
        throw new Error('Không tìm thấy thông tin hôn nhân.');
      }
      const liveMarriage = normalizeMarriageDoc(
        marriageSnap.id,
        marriageSnap.data() as Record<string, unknown>
      );
      if (!liveMarriage || liveMarriage.status !== 'married') {
        throw new Error('Cuộc hôn nhân này đã được ly hôn trước đó rồi.');
      }
      if (liveMarriage.groomUid !== requesterUid && liveMarriage.brideUid !== requesterUid) {
        throw new Error('Bạn không có quyền ly hôn cuộc hôn nhân này.');
      }

      const existingRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const nextHangar = buildHangarUpdateFromExisting({
        existingRaw,
        localHangar,
        fallbackGender: requesterGender,
        feeGems: DIVORCE_COST_GEMS,
      });

      const divorcedDoc: PilotMarriageDoc = {
        ...liveMarriage,
        status: 'divorced',
        divorcedByUid: requesterUid,
        divorcedByName: safeRequesterName,
        divorceCostGems: DIVORCE_COST_GEMS,
        divorcedAtMs: nowMs,
      };

      tx.set(hangarRef, buildCleanPilotHangarPayload(requesterUid, nextHangar));
      tx.update(marriageRef, {
        status: 'divorced',
        divorcedByUid: requesterUid,
        divorcedByName: safeRequesterName,
        divorceCostGems: DIVORCE_COST_GEMS,
        divorcedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });

      return { marriage: divorcedDoc, hangar: nextHangar };
    });
  };

  let lastFailedPath = marriagePath;

  const executeDivorceSequentialFallback = async (): Promise<{
    marriage: PilotMarriageDoc;
    hangar: PilotHangarState;
  }> => {
    const marriageSnap = await getDocFromServer(marriageRef).catch(() => getDoc(marriageRef));
    if (!marriageSnap.exists()) {
      throw new Error('Không tìm thấy thông tin hôn nhân.');
    }
    const liveMarriage = normalizeMarriageDoc(
      marriageSnap.id,
      marriageSnap.data() as Record<string, unknown>
    );
    if (!liveMarriage || liveMarriage.status !== 'married') {
      throw new Error('Cuộc hôn nhân này đã được ly hôn trước đó rồi.');
    }
    if (liveMarriage.groomUid !== requesterUid && liveMarriage.brideUid !== requesterUid) {
      throw new Error('Bạn không có quyền ly hôn cuộc hôn nhân này.');
    }

    const serverHangar = await readServerHangarDoc(hangarRef);
    if (!serverHangar.exists) {
      lastFailedPath = hangarPath;
      const bootstrapHangar = buildHangarUpdateFromExisting({
        existingRaw: null,
        localHangar,
        fallbackGender: requesterGender,
        feeGems: 0,
      });
      await setDoc(hangarRef, buildCleanPilotHangarPayload(requesterUid, bootstrapHangar));
    }

    lastFailedPath = marriagePath;
    await updateDoc(marriageRef, {
      status: 'divorced',
      divorcedByUid: requesterUid,
      divorcedByName: safeRequesterName,
      divorceCostGems: DIVORCE_COST_GEMS,
      divorcedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });

    lastFailedPath = hangarPath;
    const latestHangar = await readServerHangarDoc(hangarRef);
    const nextHangar = buildHangarUpdateFromExisting({
      existingRaw: latestHangar.raw ?? serverHangar.raw,
      localHangar,
      fallbackGender: requesterGender,
      feeGems: DIVORCE_COST_GEMS,
    });
    try {
      await setDoc(hangarRef, buildCleanPilotHangarPayload(requesterUid, nextHangar));
    } catch (hangarErr) {
      if (isPermissionError(hangarErr) && auth.currentUser) {
        await refreshAuthTokenIfPossible();
        await setDoc(hangarRef, buildCleanPilotHangarPayload(requesterUid, nextHangar));
      } else {
        throw hangarErr;
      }
    }

    return {
      marriage: {
        ...liveMarriage,
        status: 'divorced',
        divorcedByUid: requesterUid,
        divorcedByName: safeRequesterName,
        divorceCostGems: DIVORCE_COST_GEMS,
        divorcedAtMs: nowMs,
      },
      hangar: nextHangar,
    };
  };

  const isDivorceBusinessError = (err: unknown): boolean =>
    err instanceof Error &&
    (err.message.includes('ly hôn') ||
      err.message.includes('hôn nhân') ||
      err.message.includes('Phiên đăng nhập'));

  try {
    return await executeDivorceTransaction();
  } catch (error) {
    if (isDivorceBusinessError(error)) throw error;
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    if (isPermissionError(error) && auth.currentUser) {
      try {
        await refreshAuthTokenIfPossible();
        return await executeDivorceTransaction();
      } catch (retryError) {
        if (isDivorceBusinessError(retryError)) throw retryError;
        if (isFirestoreQuotaError(retryError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        if (isPermissionError(retryError) || isRecoverableTxError(retryError)) {
          try {
            return await executeDivorceSequentialFallback();
          } catch (fallbackError) {
            if (isDivorceBusinessError(fallbackError)) throw fallbackError;
            if (isFirestoreQuotaError(fallbackError)) {
              throw new Error(
                'Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.'
              );
            }
            handleFirestoreError(fallbackError, OperationType.WRITE, lastFailedPath);
          }
        }
        handleFirestoreError(retryError, OperationType.WRITE, marriagePath);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeDivorceSequentialFallback();
      } catch (fallbackError) {
        if (isDivorceBusinessError(fallbackError)) throw fallbackError;
        if (isFirestoreQuotaError(fallbackError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        handleFirestoreError(fallbackError, OperationType.WRITE, lastFailedPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, marriagePath);
  }
}

export async function syncUserNameAcrossRelationships(uid: string, newName: string): Promise<void> {
  const safeName = truncate(newName.trim(), 100);
  if (!uid || !safeName) return;

  const authUid = auth.currentUser?.uid || uid;
  const updateDocWithTokenRetry = async (
    collectionName: 'pilot_proposals' | 'pilot_marriages',
    docId: string,
    updates: Record<string, unknown>
  ) => {
    const targetRef = doc(db, collectionName, docId);
    try {
      await updateDoc(targetRef, updates);
    } catch (err) {
      if (isPermissionError(err) && auth.currentUser) {
        await refreshAuthTokenIfPossible();
        await updateDoc(targetRef, updates).catch(() => undefined);
      }
    }
  };

  try {
    // Query via participantUids array-contains on authenticated uid so Firestore list rules always allow it
    const propQuery = query(
      collection(db, 'pilot_proposals'),
      where('participantUids', 'array-contains', authUid)
    );
    const propSnap = await getDocs(propQuery);

    for (const docSnap of propSnap.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      const isTargetInProposal =
        data.proposerUid === uid ||
        data.recipientUid === uid ||
        data.groomUid === uid ||
        data.brideUid === uid;
      if (!isTargetInProposal) continue;

      const updates: Record<string, unknown> = {};
      if (data.proposerUid === uid && data.proposerName !== safeName) {
        updates.proposerName = safeName;
      }
      if (data.recipientUid === uid && data.recipientName !== safeName) {
        updates.recipientName = safeName;
      }
      if (data.groomUid === uid && data.groomName !== safeName) {
        updates.groomName = safeName;
      }
      if (data.brideUid === uid && data.brideName !== safeName) {
        updates.brideName = safeName;
      }

      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDocWithTokenRetry('pilot_proposals', docSnap.id, updates);
      }
    }

    // Query via coupleUids array-contains on authenticated uid so Firestore list rules allow it
    const marQuery = query(
      collection(db, 'pilot_marriages'),
      where('coupleUids', 'array-contains', authUid)
    );
    const marSnap = await getDocs(marQuery);

    for (const docSnap of marSnap.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      // Security rules permit spouse name sync only while marriage status == 'married'
      if (data.status !== 'married') continue;

      const updates: Record<string, unknown> = {};
      if (data.groomUid === uid && data.groomName !== safeName) {
        updates.groomName = safeName;
      }
      if (data.brideUid === uid && data.brideName !== safeName) {
        updates.brideName = safeName;
      }

      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDocWithTokenRetry('pilot_marriages', docSnap.id, updates);
      }
    }
  } catch (err) {
    console.warn('Failed to sync user name across proposals/marriages:', err);
  }
}

