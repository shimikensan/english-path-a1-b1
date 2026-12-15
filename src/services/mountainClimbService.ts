import {
  collection,
  doc,
  getDocFromServer,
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
  ensureUserProfile,
  normalizeHangarState,
  preserveExistingHangarMonotonicFields,
} from './firestoreService';

const COLLECTION = 'mountain_climbs';

const mountainComposerListeners = new Set<(target: MountainInviteTarget) => void>();
const mountainHubListeners = new Set<() => void>();
const activeMountainListeners = new Set<(sessionId: string | null) => void>();
let pendingMountainSessionTarget: string | null | undefined = undefined;
let suppressAutoSelectActiveMountain = false;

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

export function openActiveMountainSession(sessionId: string | null): void {
  suppressAutoSelectActiveMountain = sessionId === null;
  pendingMountainSessionTarget = sessionId;
  activeMountainListeners.forEach((cb) => cb(sessionId));
}

export function openMountainClimbLobby(): void {
  openActiveMountainSession(null);
}

export function consumePendingMountainSessionTarget(): string | null | undefined {
  const target = pendingMountainSessionTarget;
  pendingMountainSessionTarget = undefined;
  return target;
}

export function shouldSuppressMountainAutoOpen(): boolean {
  return suppressAutoSelectActiveMountain;
}

export function setSuppressMountainAutoOpen(suppress: boolean): void {
  suppressAutoSelectActiveMountain = suppress;
}

export function subscribeActiveMountainOpen(
  callback: (sessionId: string | null) => void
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

export function formatMountainClimbError(
  err: unknown,
  fallback: string
): { message: string; isQuota: boolean } {
  if (isFirestoreQuotaError(err)) {
    return {
      message:
        'Hệ thống lưu trữ đã chạm giới hạn miễn phí hôm nay (Quota exceeded). Vui lòng thử lại sau hoặc liên hệ quản trị viên.',
      isQuota: true,
    };
  }

  let rawMessage = err instanceof Error ? err.message : String(err ?? '');
  let parsedCode = '';
  let emailVerifiedFromErr: boolean | null | undefined;
  let userIdFromErr: string | null | undefined;

  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: string;
        code?: string;
        authInfo?: { emailVerified?: boolean | null; userId?: string | null };
      };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        rawMessage = parsed.error;
      }
      if (typeof parsed.code === 'string' && parsed.code.trim()) {
        parsedCode = parsed.code.trim();
      }
      emailVerifiedFromErr = parsed.authInfo?.emailVerified;
      userIdFromErr = parsed.authInfo?.userId;
    } catch {
      // Keep rawMessage
    }
  }

  const code = parsedCode || (err as { code?: string } | null)?.code || '';

  if (code === 'resource-exhausted' || isFirestoreQuotaError(rawMessage)) {
    return {
      message:
        'Hệ thống lưu trữ đã chạm giới hạn miễn phí hôm nay (Quota exceeded). Vui lòng thử lại sau hoặc liên hệ quản trị viên.',
      isQuota: true,
    };
  }

  const lower = rawMessage.toLowerCase();

  if (code === 'unauthenticated' || lower.includes('unauthenticated') || userIdFromErr === null) {
    return {
      message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại rồi gửi lời mời Leo Núi.',
      isQuota: false,
    };
  }

  if (emailVerifiedFromErr === false) {
    return {
      message: 'Tài khoản của bạn chưa xác minh email nên chưa thể gửi lời mời Leo Núi.',
      isQuota: false,
    };
  }

  if (rawMessage.startsWith('Không đủ quyền tạo phòng Leo Núi [')) {
    return {
      message: rawMessage,
      isQuota: false,
    };
  }

  if (
    code === 'permission-denied' ||
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    const diag = [code, rawMessage.replace(/\s+/g, ' ').trim().slice(0, 90)]
      .filter(Boolean)
      .join(': ');
    return {
      message: `${fallback} (${diag || 'permission-denied'}). Hãy tải lại trang (F5) hoặc đăng nhập lại rồi thử lại.`,
      isQuota: false,
    };
  }

  if (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    lower.includes('unavailable') ||
    lower.includes('deadline') ||
    lower.includes('client is offline') ||
    lower.includes('failed to get document because the client is offline') ||
    lower.includes('could not reach cloud firestore')
  ) {
    return {
      message: 'Mất kết nối hoặc quá thời gian phản hồi từ máy chủ Firestore. Vui lòng kiểm tra mạng và thử lại.',
      isQuota: false,
    };
  }

  if (
    code === 'invalid-argument' ||
    code === 'failed-precondition' ||
    lower.includes('invalid data') ||
    lower.includes('unsupported field value')
  ) {
    return {
      message: 'Dữ liệu câu hỏi hoặc hồ sơ bạn đồng hành chưa hợp lệ. Vui lòng tải lại trang và thử lại.',
      isQuota: false,
    };
  }

  if (err instanceof Error && !trimmed.startsWith('{') && trimmed.length > 0) {
    return { message: err.message, isQuota: false };
  }

  const detail = [code, rawMessage.replace(/\s+/g, ' ').trim()]
    .filter(Boolean)
    .join(': ')
    .slice(0, 140);
  return {
    message: detail ? `${fallback} (${detail})` : fallback,
    isQuota: false,
  };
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

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Vui lòng đăng nhập tài khoản Google để rủ bạn đồng hành Leo Núi.');
  }
  if (!currentUser.emailVerified) {
    await currentUser.reload().catch(() => undefined);
    if (!currentUser.emailVerified) {
      throw new Error('Tài khoản của bạn chưa xác minh email nên chưa thể tạo phòng Leo Núi.');
    }
  }
  try {
    let tokenRes = await currentUser.getIdTokenResult();
    if (tokenRes.claims?.email_verified !== true) {
      await currentUser.reload().catch(() => undefined);
      await currentUser.getIdToken(true);
      tokenRes = await currentUser.getIdTokenResult();
      if (tokenRes.claims?.email_verified !== true) {
        throw new Error(
          'Phiên xác thực email chưa được cập nhật. Vui lòng đăng xuất rồi đăng nhập lại để Leo Núi.'
        );
      }
    }
  } catch (tokenErr) {
    if (tokenErr instanceof Error && tokenErr.message.includes('Phiên xác thực email')) {
      throw tokenErr;
    }
  }

  const resolvedHostUid = currentUser.uid || hostUid;
  const cleanPartnerUid = partnerUid.trim();
  if (
    !resolvedHostUid ||
    !cleanPartnerUid ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(resolvedHostUid) ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanPartnerUid) ||
    resolvedHostUid === cleanPartnerUid
  ) {
    throw new Error('Bạn phải chọn một bạn đồng hành khác hợp lệ trên Bảng xếp hạng để rủ Leo Núi.');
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
    participantUids: [resolvedHostUid, cleanPartnerUid] as [string, string],
    hostUid: resolvedHostUid,
    hostName: hostName.trim().slice(0, 100) || 'Phi công',
    hostEquipped: serializePilotSnapshot(
      normalizeMountainPilotSnapshot(hostEquipped, hostGender)
    ),
    partnerUid: cleanPartnerUid,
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

  const invalidReasons: string[] = [];
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sessionId)) invalidReasons.push('sessionId');
  if (!payload.hostName || payload.hostName.length > 100) invalidReasons.push('hostName');
  if (!payload.partnerName || payload.partnerName.length > 100) invalidReasons.push('partnerName');
  const qFirst = payload.questions[0];
  const qLast = payload.questions[payload.questions.length - 1];
  (
    [
      ['q0', qFirst],
      ['qLast', qLast],
    ] as const
  ).forEach(([tag, item]) => {
    if (!item || !item.id || !item.prompt || !item.explanationVi || !item.levelId) {
      invalidReasons.push(`${tag}:missing`);
    } else if (
      item.id.length > 128 ||
      item.prompt.length > 600 ||
      item.explanationVi.length > 600 ||
      item.levelId.length > 32
    ) {
      invalidReasons.push(`${tag}:length`);
    } else if (item.options.length !== 4 || item.options.some((o) => !o || o.length > 240)) {
      invalidReasons.push(`${tag}:options`);
    } else if (!Number.isInteger(item.correctIndex) || item.correctIndex < 0 || item.correctIndex > 3) {
      invalidReasons.push(`${tag}:correctIndex`);
    }
  });
  const gearSlots = ['helmet', 'goggles', 'suit', 'scarf', 'backpack', 'companion'] as const;
  (
    [
      ['hostEquipped', payload.hostEquipped],
      ['partnerEquipped', payload.partnerEquipped],
    ] as const
  ).forEach(([label, eq]) => {
    if (eq.gender !== 'male' && eq.gender !== 'female') {
      invalidReasons.push(`${label}:gender`);
    }
    for (const slot of gearSlots) {
      const val = eq[slot];
      if (typeof val !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(val)) {
        invalidReasons.push(`${label}:${slot}`);
      }
    }
  });
  if (invalidReasons.length > 0) {
    throw new Error(`Dữ liệu phòng Leo Núi chưa hợp lệ (${invalidReasons.join(', ')}).`);
  }

  try {
    await setDoc(ref, payload);
    return {
      ...payload,
      createdAt: new Date(nowMs),
      updatedAt: new Date(nowMs),
    };
  } catch (err) {
    if (!isFirestoreQuotaError(err)) {
      const code = (err as { code?: string } | null)?.code || '';
      const msgLower = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
      if (
        code === 'permission-denied' ||
        code === 'unauthenticated' ||
        msgLower.includes('permission') ||
        isRecoverableTxError(err)
      ) {
        await refreshAuthTokenIfPossible();
        let diagEmailVerified = String(currentUser.emailVerified);
        let diagProvider = 'unknown';
        let diagRevoked = 'unknown';
        let diagUserDoc = 'unknown';
        try {
          const freshToken = await currentUser.getIdTokenResult();
          diagEmailVerified = String(freshToken.claims?.email_verified);
          const fbClaim = freshToken.claims?.firebase as { sign_in_provider?: string } | undefined;
          diagProvider = fbClaim?.sign_in_provider || 'unknown';
        } catch {
          // ignore
        }
        try {
          const revSnap = await getDocFromServer(doc(db, 'revoked_users', resolvedHostUid));
          diagRevoked = String(revSnap.exists());
        } catch (revErr) {
          diagRevoked = `err:${(revErr as { code?: string })?.code || 'unknown'}`;
        }
        try {
          const serverUserSnap = await getDocFromServer(doc(db, 'users', resolvedHostUid));
          diagUserDoc = String(serverUserSnap.exists());
          if (!serverUserSnap.exists()) {
            await setDoc(doc(db, 'users', resolvedHostUid), {
              uid: resolvedHostUid,
              fullName: hostName.trim().slice(0, 100) || 'Phi công',
              email: (currentUser.email || '').trim().slice(0, 200),
              currentLevel: 'A1',
              streakDays: 1,
              lastStudyDate: '',
              dailyGoalMinutes: 20,
              reminderEnabled: true,
              totalAccessSeconds: 0,
              createdAt: serverTimestamp(),
              lastLogin: serverTimestamp(),
            });
            diagUserDoc = 'created';
          }
        } catch (uErr) {
          diagUserDoc = `err:${(uErr as { code?: string })?.code || 'unknown'}`;
          await ensureUserProfile(currentUser, hostName).catch(() => undefined);
        }
        try {
          await setDoc(ref, payload);
          return {
            ...payload,
            createdAt: new Date(nowMs),
            updatedAt: new Date(nowMs),
          };
        } catch (retryErr) {
          const rCode = (retryErr as { code?: string } | null)?.code || 'unknown';
          const rMsg = retryErr instanceof Error ? retryErr.message : String(retryErr ?? '');
          const diagNote = `${rCode} | uid=${resolvedHostUid.slice(0, 8)} p=${cleanPartnerUid.slice(0, 8)} verified=${diagEmailVerified} prov=${diagProvider} rev=${diagRevoked} user=${diagUserDoc} t=${payload.totalQuestions} q=${payload.questions.length} | ${rMsg}`;
          console.error('MountainClimb invite retry failed:', diagNote);
          throw new Error(
            `Không đủ quyền tạo phòng Leo Núi [${diagNote}].`
          );
        }
      }
    }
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
  const runRespond = (): Promise<MountainClimbDoc> =>
    runTransaction(db, async (tx) => {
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
      const nowMs = Date.now();
      tx.update(ref, {
        status: decision,
        ...(decision === 'active' ? { startedAtMs: nowMs } : {}),
        updatedAt: serverTimestamp(),
      });
      return {
        ...existing,
        status: decision,
        ...(decision === 'active' ? { startedAtMs: nowMs } : {}),
      };
    });

  try {
    return await runRespond();
  } catch (err) {
    if (err instanceof Error && !err.message.trim().startsWith('{')) {
      const code = (err as { code?: string } | null)?.code || '';
      if (code === 'permission-denied' || code === 'unauthenticated' || isRecoverableTxError(err)) {
        await refreshAuthTokenIfPossible();
        try {
          return await runRespond();
        } catch (retryErr) {
          if (retryErr instanceof Error && !retryErr.message.trim().startsWith('{') && !(retryErr as { code?: string })?.code) {
            throw retryErr;
          }
          handleFirestoreError(retryErr, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
        }
      }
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
  const runCancel = () =>
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const existing = snap.data() as MountainClimbDoc;
      if (existing.hostUid !== hostUid || existing.status !== 'pending') return;
      tx.update(ref, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    });

  try {
    await runCancel();
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code === 'permission-denied' || code === 'unauthenticated' || isRecoverableTxError(err)) {
      await refreshAuthTokenIfPossible();
      try {
        await runCancel();
        return;
      } catch (retryErr) {
        handleFirestoreError(retryErr, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
      }
    }
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
  }
}

export async function cancelActiveMountainClimbTx(params: {
  sessionId: string;
  uid: string;
}): Promise<MountainClimbDoc> {
  const { sessionId, uid } = params;
  const ref = doc(db, COLLECTION, sessionId);
  const runGiveUp = (): Promise<MountainClimbDoc> =>
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Không tìm thấy chuyến Leo Núi này.');
      }
      const existing = snap.data() as MountainClimbDoc;
      if (!existing.participantUids.includes(uid)) {
        throw new Error('Bạn không phải thành viên của chuyến Leo Núi này.');
      }
      if (existing.status === 'cancelled') {
        return existing;
      }
      if (existing.status !== 'active') {
        throw new Error('Chuyến Leo Núi này không còn ở trạng thái đang leo.');
      }
      tx.update(ref, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      return {
        ...existing,
        status: 'cancelled',
      };
    });

  try {
    return await runGiveUp();
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code === 'permission-denied' || code === 'unauthenticated' || isRecoverableTxError(err)) {
      await refreshAuthTokenIfPossible();
      try {
        return await runGiveUp();
      } catch (retryErr) {
        if (
          retryErr instanceof Error &&
          !retryErr.message.trim().startsWith('{') &&
          !(retryErr as { code?: string })?.code
        ) {
          throw retryErr;
        }
        handleFirestoreError(retryErr, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
      }
    }
    if (err instanceof Error && !err.message.trim().startsWith('{')) {
      throw err;
    }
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
  const runSubmit = (): Promise<SubmitMountainAnswerResult> =>
    runTransaction(db, async (tx) => {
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

  try {
    return await runSubmit();
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code === 'permission-denied' || code === 'unauthenticated' || isRecoverableTxError(err)) {
      await refreshAuthTokenIfPossible();
      try {
        return await runSubmit();
      } catch (retryErr) {
        if (retryErr instanceof Error && !retryErr.message.trim().startsWith('{') && !(retryErr as { code?: string })?.code) {
          throw retryErr;
        }
        handleFirestoreError(retryErr, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
      }
    }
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
  const runRestart = (): Promise<MountainClimbDoc> =>
    runTransaction(db, async (tx) => {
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

  try {
    return await runRestart();
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code === 'permission-denied' || code === 'unauthenticated' || isRecoverableTxError(err)) {
      await refreshAuthTokenIfPossible();
      try {
        return await runRestart();
      } catch (retryErr) {
        if (retryErr instanceof Error && !retryErr.message.trim().startsWith('{') && !(retryErr as { code?: string })?.code) {
          throw retryErr;
        }
        handleFirestoreError(retryErr, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
      }
    }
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
  creditedExp: number;
} | null> {
  const { sessionId, uid, localHangar } = params;
  const sessionRef = doc(db, COLLECTION, sessionId);
  const hangarRef = doc(db, 'pilot_hangar', uid);

  const runClaim = () =>
    runTransaction(db, async (tx) => {
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists()) return null;
      const existing = sessionSnap.data() as MountainClimbDoc;
      if (
        existing.status !== 'active' &&
        existing.status !== 'summited' &&
        existing.status !== 'cancelled'
      ) {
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

      const creditedExp = Math.max(10, Math.round(delta / 4));
      const safeHangar = preserveExistingHangarMonotonicFields(existingRaw, {
        ...remoteHangar,
        bonusGems: Math.min(100000000, remoteHangar.bonusGems + delta),
        bonusExp: Math.min(100000000, (remoteHangar.bonusExp || 0) + creditedExp),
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
        creditedExp,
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

export async function ensureMountainClimbStartedAtTx(params: {
  sessionId: string;
  uid: string;
}): Promise<MountainClimbDoc | null> {
  const { sessionId, uid } = params;
  const ref = doc(db, COLLECTION, sessionId);
  const runInit = (): Promise<MountainClimbDoc | null> =>
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return null;
      const existing = snap.data() as MountainClimbDoc;
      if (existing.status !== 'active' || !existing.participantUids.includes(uid)) {
        return null;
      }
      if (typeof existing.startedAtMs === 'number' && existing.startedAtMs > 0) {
        return existing;
      }
      const nowMs = Date.now();
      tx.update(ref, {
        startedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });
      return {
        ...existing,
        startedAtMs: nowMs,
      };
    });

  try {
    return await runInit();
  } catch (err) {
    if (isRecoverableTxError(err)) {
      await refreshAuthTokenIfPossible();
      try {
        return await runInit();
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function timeoutMountainClimbTx(params: {
  sessionId: string;
  uid: string;
}): Promise<MountainClimbDoc> {
  const { sessionId, uid } = params;
  const ref = doc(db, COLLECTION, sessionId);
  const runTimeout = (): Promise<MountainClimbDoc> =>
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Không tìm thấy chuyến Leo Núi này.');
      }
      const existing = snap.data() as MountainClimbDoc;
      if (!existing.participantUids.includes(uid)) {
        throw new Error('Bạn không phải thành viên của chuyến Leo Núi này.');
      }
      if (existing.status === 'timed_out') {
        return existing;
      }
      if (existing.status !== 'active') {
        return existing;
      }
      const peak = getMountainPeakConfig(existing.totalQuestions);
      const startMs =
        typeof existing.startedAtMs === 'number' && existing.startedAtMs > 0
          ? existing.startedAtMs
          : existing.createdAtMs;
      if (Date.now() + 2000 < startMs + peak.timeLimitMs) {
        return existing;
      }

      const nowMs = Date.now();
      tx.update(ref, {
        status: 'timed_out',
        timedOutAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });
      return {
        ...existing,
        status: 'timed_out',
        timedOutAtMs: nowMs,
      };
    });

  try {
    return await runTimeout();
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code === 'permission-denied' || code === 'unauthenticated' || isRecoverableTxError(err)) {
      await refreshAuthTokenIfPossible();
      try {
        return await runTimeout();
      } catch (retryErr) {
        if (
          retryErr instanceof Error &&
          !retryErr.message.trim().startsWith('{') &&
          !(retryErr as { code?: string })?.code
        ) {
          throw retryErr;
        }
        handleFirestoreError(retryErr, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
      }
    }
    if (err instanceof Error && !err.message.trim().startsWith('{')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
  }
}

export async function settleMountainTimeoutPenaltyTx(params: {
  sessionId: string;
  uid: string;
  localHangar: PilotHangarState;
  availableGems: number;
}): Promise<{
  session: MountainClimbDoc;
  hangar: PilotHangarState;
  deductedGems: number;
  creditedGems: number;
} | null> {
  const { sessionId, uid, localHangar, availableGems } = params;
  const sessionRef = doc(db, COLLECTION, sessionId);
  const hangarRef = doc(db, 'pilot_hangar', uid);

  const runSettle = () =>
    runTransaction(db, async (tx) => {
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists()) return null;
      const existing = sessionSnap.data() as MountainClimbDoc;
      if (existing.status !== 'timed_out') return null;

      const isHost = existing.hostUid === uid;
      const isPartner = existing.partnerUid === uid;
      if (!isHost && !isPartner) return null;

      const alreadySettled = isHost
        ? Boolean(existing.hostTimeoutSettled)
        : Boolean(existing.partnerTimeoutSettled);
      if (alreadySettled) return null;

      const grossEarned = existing.rewardedStepsCount * existing.perQuestionGems;
      const penaltyGems = Math.floor(grossEarned / 2);
      const netTargetClaimed = grossEarned - penaltyGems;
      const alreadyClaimed = isHost ? existing.hostClaimedGems : existing.partnerClaimedGems;

      const hangarSnap = await tx.get(hangarRef);
      const existingRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const remoteHangar = existingRaw
        ? normalizeHangarState(existingRaw)
        : normalizeHangarState(localHangar);

      let deductedGems = 0;
      let creditedGems = 0;
      let candidateHangar: PilotHangarState = { ...remoteHangar };

      if (alreadyClaimed > netTargetClaimed) {
        const rawDeduct = alreadyClaimed - netTargetClaimed;
        deductedGems = Math.min(Math.max(0, Math.floor(availableGems)), rawDeduct);
        candidateHangar = {
          ...remoteHangar,
          spentGems: Math.min(100000000, remoteHangar.spentGems + deductedGems),
        };
      } else if (alreadyClaimed < netTargetClaimed) {
        creditedGems = netTargetClaimed - alreadyClaimed;
        candidateHangar = {
          ...remoteHangar,
          bonusGems: Math.min(100000000, remoteHangar.bonusGems + creditedGems),
          bonusExp: Math.min(
            100000000,
            (remoteHangar.bonusExp || 0) + Math.max(10, Math.round(creditedGems / 4))
          ),
        };
      }

      const safeHangar = preserveExistingHangarMonotonicFields(existingRaw, candidateHangar);
      tx.set(hangarRef, buildCleanPilotHangarPayload(uid, safeHangar));

      if (isHost) {
        tx.update(sessionRef, {
          hostTimeoutSettled: true,
          hostClaimedGems: netTargetClaimed,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(sessionRef, {
          partnerTimeoutSettled: true,
          partnerClaimedGems: netTargetClaimed,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        session: {
          ...existing,
          ...(isHost
            ? { hostTimeoutSettled: true, hostClaimedGems: netTargetClaimed }
            : { partnerTimeoutSettled: true, partnerClaimedGems: netTargetClaimed }),
        },
        hangar: safeHangar,
        deductedGems,
        creditedGems,
      };
    });

  try {
    return await runSettle();
  } catch (err) {
    if (isRecoverableTxError(err)) {
      await refreshAuthTokenIfPossible();
      try {
        return await runSettle();
      } catch (retryErr) {
        if (isFirestoreQuotaError(retryErr)) return null;
        throw retryErr;
      }
    }
    if (isFirestoreQuotaError(err)) return null;
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION}/${sessionId}`);
  }
}
