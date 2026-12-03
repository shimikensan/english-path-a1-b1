import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  isFirestoreQuotaError,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import {
  buildMountainQuestionDeck,
  getMountainPeakConfig,
  normalizeMountainPilotSnapshot,
} from '../data/mountainClimb';
import type { PilotHangarState } from '../data/pilotGearCatalog';
import type {
  LeaderboardPilotEquipped,
  LessonDoc,
  MountainClimbDoc,
  MountainClimbQuestion,
  MountainInviteTarget,
  MountainPeakTier,
  MountainPilotSnapshot,
  PilotGender,
  PilotHangarDoc,
} from '../types';
import {
  buildCleanPilotHangarPayload,
  normalizeHangarState,
  preserveExistingHangarMonotonicFields,
} from './firestoreService';

const COLLECTION = 'mountain_climbs';

const mountainComposerListeners = new Set<(target: MountainInviteTarget) => void>();
const mountainHubListeners = new Set<() => void>();
const activeMountainListeners = new Set<(sessionId: string) => void>();

export function openMountainInviteComposer(target: MountainInviteTarget): void {
  mountainComposerListeners.forEach((cb) => cb(target));
}

export function subscribeMountainComposerOpen(
  callback: (target: MountainInviteTarget) => void
): () => void {
  mountainComposerListeners.add(callback);
  return () => {
    mountainComposerListeners.delete(callback);
  };
}

export function openMountainClimbHub(): void {
  mountainHubListeners.forEach((cb) => cb());
}

export function subscribeMountainHubOpen(callback: () => void): () => void {
  mountainHubListeners.add(callback);
  return () => {
    mountainHubListeners.delete(callback);
  };
}

export function openActiveMountainSession(sessionId: string): void {
  activeMountainListeners.forEach((cb) => cb(sessionId));
}

export function subscribeActiveMountainOpen(
  callback: (sessionId: string) => void
): () => void {
  activeMountainListeners.add(callback);
  return () => {
    activeMountainListeners.delete(callback);
  };
}

export function getEntitledGemsForMountainClimb(
  session: Pick<MountainClimbDoc, 'rewardedStepsCount' | 'perQuestionGems' | 'status' | 'summitBonusGems'>
): number {
  return (
    session.rewardedStepsCount * session.perQuestionGems +
    (session.status === 'summited' ? session.summitBonusGems : 0)
  );
}

function serializeQuestion(q: MountainClimbQuestion): MountainClimbQuestion {
  return {
    id: q.id,
    prompt: q.prompt,
    options: [q.options[0], q.options[1], q.options[2], q.options[3]],
    correctIndex: q.correctIndex,
    explanationVi: q.explanationVi,
    levelId: q.levelId,
  };
}

function serializePilotSnapshot(eq: MountainPilotSnapshot): MountainPilotSnapshot {
  return {
    gender: eq.gender === 'female' ? 'female' : 'male',
    helmet: eq.helmet,
    goggles: eq.goggles,
    suit: eq.suit,
    scarf: eq.scarf,
    backpack: eq.backpack,
    companion: eq.companion,
  };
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
  try {
    await auth.currentUser.reload().catch(() => undefined);
    await auth.currentUser.getIdToken(true);
  } catch {
    // Continue gracefully
  }
}

export function subscribeMyMountainClimbs(
  uid: string,
  onUpdate: (sessions: MountainClimbDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as MountainClimbDoc)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onUpdate(list);
    },
    (err) => {
      if (isFirestoreQuotaError(err)) {
        onError?.(err);
        return;
      }
      onError?.(err);
    }
  );
}

export async function createMountainClimbInvite(params: {
  hostUid: string;
  hostName: string;
  hostEquipped?: Partial<LeaderboardPilotEquipped> | null;
  hostGender?: PilotGender;
  partnerUid: string;
  partnerName: string;
  partnerEquipped?: Partial<LeaderboardPilotEquipped> | null;
  tier: MountainPeakTier;
  lessons: LessonDoc[];
}): Promise<MountainClimbDoc> {
  const {
    hostUid,
    hostName,
    hostEquipped,
    hostGender = 'male',
    partnerUid,
    partnerName,
    partnerEquipped,
    tier,
    lessons,
  } = params;

  if (!hostUid || !partnerUid || hostUid === partnerUid) {
    throw new Error('Bạn phải chọn một bạn đồng hành khác trên Bảng xếp hạng để rủ Leo Núi.');
  }

  const peak = getMountainPeakConfig(tier);
  const questions = buildMountainQuestionDeck(lessons, peak.tier).map(serializeQuestion);
  if (questions.length !== peak.tier) {
    throw new Error('Không đủ câu hỏi tiếng Anh hợp lệ cho ngọn núi này.');
  }

  const nowMs = Date.now();
  const sessionId = `mclimb_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, COLLECTION, sessionId);

  const payload = {
    sessionId,
    participantUids: [hostUid, partnerUid] as [string, string],
    hostUid,
    hostName: hostName.trim().slice(0, 100) || 'Phi công',
    hostEquipped: serializePilotSnapshot(
      normalizeMountainPilotSnapshot(hostEquipped, hostGender)
    ),
    partnerUid,
    partnerName: partnerName.trim().slice(0, 100) || 'Bạn đồng hành',
    partnerEquipped: serializePilotSnapshot(
      normalizeMountainPilotSnapshot(partnerEquipped, 'male')
    ),
    totalQuestions: peak.tier,
    perQuestionGems: peak.perQuestionGems,
    summitBonusGems: peak.summitBonusGems,
    status: 'pending' as const,
    stageStatus: 'answering' as const,
    currentStepIndex: 0,
    rewardedStepsCount: 0,
    hostAnswerIndex: -1,
    partnerAnswerIndex: -1,
    lastHostAnswerIndex: -1,
    lastPartnerAnswerIndex: -1,
    hostClaimedGems: 0,
    partnerClaimedGems: 0,
    attemptNumber: 1,
    lastClearedStep: 0,
    lastClearedAtMs: 0,
    questions,
    createdAtMs: nowMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    return {
      ...payload,
      createdAt: new Date(nowMs),
      updatedAt: new Date(nowMs),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COLLECTION}/${sessionId}`);
  }
}

export async function respondMountainClimbInvite(params: {
  sessionId: string;
  partnerUid: string;
  decision: 'active' | 'declined';
}): Promise<MountainClimbDoc> {
  const { sessionId, partnerUid, decision } = params;
  const ref = doc(db, COLLECTION, sessionId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Không tìm thấy lời mời Leo Núi này.');
      }
      const existing = snap.data() as MountainClimbDoc;
      if (existing.partnerUid !== partnerUid) {
        throw new Error('Chỉ người được mời mới có thể phản hồi lời mời Leo Núi.');
      }
      if (existing.status !== 'pending') {
        return existing;
      }
      tx.update(ref, {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      return {
        ...existing,
        status: decision,
      };
    });
  } catch (err) {
    if (err instanceof Error && !err.message.trim().startsWith('{')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
  }
}

export async function cancelMountainClimbInvite(params: {
  sessionId: string;
  hostUid: string;
}): Promise<void> {
  const { sessionId, hostUid } = params;
  const ref = doc(db, COLLECTION, sessionId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const existing = snap.data() as MountainClimbDoc;
      if (existing.hostUid !== hostUid || existing.status !== 'pending') return;
      tx.update(ref, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
  }
}

export interface SubmitMountainAnswerResult {
  session: MountainClimbDoc;
  resolved: boolean;
  passed?: boolean;
  summited?: boolean;
  clearedStep?: number;
  newlyRewarded?: boolean;
}

export async function submitMountainAnswerTx(params: {
  sessionId: string;
  uid: string;
  optionIndex: number;
}): Promise<SubmitMountainAnswerResult> {
  const { sessionId, uid, optionIndex } = params;
  if (optionIndex < 0 || optionIndex > 3 || !Number.isInteger(optionIndex)) {
    throw new Error('Lựa chọn câu trả lời không hợp lệ.');
  }

  const ref = doc(db, COLLECTION, sessionId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Chuyến Leo Núi không tồn tại hoặc đã bị xóa.');
      }
      const existing = snap.data() as MountainClimbDoc;
      if (existing.status !== 'active') {
        throw new Error('Chuyến Leo Núi này không còn ở trạng thái đang leo.');
      }
      if (existing.stageStatus !== 'answering') {
        throw new Error('Chặng hiện tại đã kết thúc — hãy bấm Chơi lại từ Câu 1.');
      }

      const isHost = existing.hostUid === uid;
      const isPartner = existing.partnerUid === uid;
      if (!isHost && !isPartner) {
        throw new Error('Bạn không phải thành viên của chuyến Leo Núi này.');
      }

      const myExistingPick = isHost ? existing.hostAnswerIndex : existing.partnerAnswerIndex;
      if (myExistingPick !== -1) {
        return { session: existing, resolved: false };
      }

      const otherPick = isHost ? existing.partnerAnswerIndex : existing.hostAnswerIndex;
      // First player to submit on this stage
      if (otherPick === -1) {
        if (isHost) {
          tx.update(ref, {
            hostAnswerIndex: optionIndex,
            updatedAt: serverTimestamp(),
          });
          return {
            session: { ...existing, hostAnswerIndex: optionIndex },
            resolved: false,
          };
        }
        tx.update(ref, {
          partnerAnswerIndex: optionIndex,
          updatedAt: serverTimestamp(),
        });
        return {
          session: { ...existing, partnerAnswerIndex: optionIndex },
          resolved: false,
        };
      }

      // Second player completes the pair -> deterministic co-op evaluation
      const currentQ = existing.questions[existing.currentStepIndex];
      if (!currentQ) {
        throw new Error('Không tìm thấy câu hỏi cho chặng hiện tại.');
      }

      const hostPick = isHost ? optionIndex : existing.hostAnswerIndex;
      const partnerPick = isPartner ? optionIndex : existing.partnerAnswerIndex;
      const bothCorrect =
        hostPick === currentQ.correctIndex && partnerPick === currentQ.correctIndex;

      if (bothCorrect) {
        const clearedStep = existing.currentStepIndex + 1;
        const reachedSummit = clearedStep === existing.totalQuestions;
        const nextRewardedStepsCount = Math.max(existing.rewardedStepsCount, clearedStep);
        const newlyRewarded = nextRewardedStepsCount > existing.rewardedStepsCount;
        const nextStatus = reachedSummit ? ('summited' as const) : ('active' as const);
        const nextStepIndex = reachedSummit
          ? existing.currentStepIndex
          : existing.currentStepIndex + 1;
        const nowMs = Date.now();

        tx.update(ref, {
          status: nextStatus,
          stageStatus: 'answering',
          currentStepIndex: nextStepIndex,
          rewardedStepsCount: nextRewardedStepsCount,
          hostAnswerIndex: -1,
          partnerAnswerIndex: -1,
          lastHostAnswerIndex: hostPick,
          lastPartnerAnswerIndex: partnerPick,
          lastClearedStep: clearedStep,
          lastClearedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        });

        return {
          session: {
            ...existing,
            status: nextStatus,
            stageStatus: 'answering',
            currentStepIndex: nextStepIndex,
            rewardedStepsCount: nextRewardedStepsCount,
            hostAnswerIndex: -1,
            partnerAnswerIndex: -1,
            lastHostAnswerIndex: hostPick,
            lastPartnerAnswerIndex: partnerPick,
            lastClearedStep: clearedStep,
            lastClearedAtMs: nowMs,
          },
          resolved: true,
          passed: true,
          summited: reachedSummit,
          clearedStep,
          newlyRewarded,
        };
      }

      // Either player answered wrong -> Freeze stage as failed; must restart from Question 1!
      tx.update(ref, {
        status: 'active',
        stageStatus: 'failed',
        currentStepIndex: existing.currentStepIndex,
        rewardedStepsCount: existing.rewardedStepsCount,
        hostAnswerIndex: hostPick,
        partnerAnswerIndex: partnerPick,
        lastHostAnswerIndex: hostPick,
        lastPartnerAnswerIndex: partnerPick,
        lastClearedStep: existing.lastClearedStep,
        lastClearedAtMs: existing.lastClearedAtMs,
        updatedAt: serverTimestamp(),
      });

      return {
        session: {
          ...existing,
          status: 'active',
          stageStatus: 'failed',
          hostAnswerIndex: hostPick,
          partnerAnswerIndex: partnerPick,
          lastHostAnswerIndex: hostPick,
          lastPartnerAnswerIndex: partnerPick,
        },
        resolved: true,
        passed: false,
      };
    });
  } catch (err) {
    if (err instanceof Error && !err.message.trim().startsWith('{')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
  }
}

export async function retryMountainClimbTx(params: {
  sessionId: string;
  uid: string;
  lessons: LessonDoc[];
}): Promise<MountainClimbDoc> {
  const { sessionId, uid, lessons } = params;
  const ref = doc(db, COLLECTION, sessionId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Không tìm thấy chuyến Leo Núi này.');
      }
      const existing = snap.data() as MountainClimbDoc;
      if (!existing.participantUids.includes(uid)) {
        throw new Error('Bạn không phải thành viên của chuyến Leo Núi này.');
      }
      if (existing.status !== 'active' || existing.stageStatus !== 'failed') {
        return existing;
      }

      const freshQuestions = buildMountainQuestionDeck(
        lessons,
        existing.totalQuestions
      ).map(serializeQuestion);
      const nextAttempt = existing.attemptNumber + 1;

      tx.update(ref, {
        stageStatus: 'answering',
        currentStepIndex: 0,
        hostAnswerIndex: -1,
        partnerAnswerIndex: -1,
        lastHostAnswerIndex: -1,
        lastPartnerAnswerIndex: -1,
        attemptNumber: nextAttempt,
        questions: freshQuestions,
        updatedAt: serverTimestamp(),
      });

      return {
        ...existing,
        stageStatus: 'answering',
        currentStepIndex: 0,
        hostAnswerIndex: -1,
        partnerAnswerIndex: -1,
        lastHostAnswerIndex: -1,
        lastPartnerAnswerIndex: -1,
        attemptNumber: nextAttempt,
        questions: freshQuestions,
      };
    });
  } catch (err) {
    if (err instanceof Error && !err.message.trim().startsWith('{')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
  }
}

export async function claimMountainClimbGemsTx(params: {
  sessionId: string;
  uid: string;
  localHangar: PilotHangarState;
}): Promise<{
  session: MountainClimbDoc;
  hangar: PilotHangarState;
  creditedGems: number;
} | null> {
  const { sessionId, uid, localHangar } = params;
  const sessionRef = doc(db, COLLECTION, sessionId);
  const hangarRef = doc(db, 'pilot_hangar', uid);

  const runClaim = () =>
    runTransaction(db, async (tx) => {
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists()) return null;
      const existing = sessionSnap.data() as MountainClimbDoc;
      if (existing.status !== 'active' && existing.status !== 'summited') {
        return null;
      }

      const isHost = existing.hostUid === uid;
      const isPartner = existing.partnerUid === uid;
      if (!isHost && !isPartner) return null;

      const entitled = getEntitledGemsForMountainClimb(existing);
      const alreadyClaimed = isHost ? existing.hostClaimedGems : existing.partnerClaimedGems;
      if (entitled <= alreadyClaimed) {
        return null;
      }

      const delta = entitled - alreadyClaimed;
      const hangarSnap = await tx.get(hangarRef);
      const existingRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const remoteHangar = existingRaw
        ? normalizeHangarState(existingRaw)
        : normalizeHangarState(localHangar);

      const safeHangar = preserveExistingHangarMonotonicFields(existingRaw, {
        ...remoteHangar,
        bonusGems: Math.min(100000000, remoteHangar.bonusGems + delta),
      });

      tx.set(hangarRef, buildCleanPilotHangarPayload(uid, safeHangar));
      if (isHost) {
        tx.update(sessionRef, {
          hostClaimedGems: entitled,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(sessionRef, {
          partnerClaimedGems: entitled,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        session: {
          ...existing,
          ...(isHost ? { hostClaimedGems: entitled } : { partnerClaimedGems: entitled }),
        },
        hangar: safeHangar,
        creditedGems: delta,
      };
    });

  try {
    return await runClaim();
  } catch (err) {
    if (isRecoverableTxError(err)) {
      await refreshAuthTokenIfPossible();
      try {
        return await runClaim();
      } catch (retryErr) {
        if (isFirestoreQuotaError(retryErr)) return null;
        throw retryErr;
      }
    }
    if (isFirestoreQuotaError(err)) return null;
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
  }
}
