import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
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
  EDEN_GARDEN_DURATION_MS,
  EDEN_HARVEST_NODE_BY_ID,
  EDEN_REWARD_PER_ITEM_GEMS,
  getEdenEntryQuotaState,
  type EligibleEdenPartner,
} from '../data/edenGardenCatalog';
import { normalizeMountainPilotSnapshot } from '../data/mountainClimb';
import type { PilotHangarState } from '../data/pilotGearCatalog';
import {
  auth,
  db,
  isFirestoreQuotaError,
} from '../firebase';
import type {
  EdenAvatarPos,
  EdenGardenDoc,
  LeaderboardEntryDoc,
  MountainPilotSnapshot,
  PilotHangarDoc,
} from '../types';
import {
  buildCleanPilotHangarPayload,
  ensureUserProfile,
  normalizeHangarState,
  preserveExistingHangarMonotonicFields,
} from './firestoreService';

const COLLECTION = 'eden_gardens';

// --- UI Event Bus ---
const edenSessionListeners = new Set<(sessionId: string | null) => void>();
let pendingEdenSessionTarget: string | null | undefined = undefined;
let suppressAutoSelectEden = false;

export function openEdenGardenSession(sessionId: string | null): void {
  suppressAutoSelectEden = sessionId === null;
  pendingEdenSessionTarget = sessionId;
  edenSessionListeners.forEach((cb) => cb(sessionId));
}

export function openEdenGardenLobby(): void {
  openEdenGardenSession(null);
}

export function consumePendingEdenSessionTarget(): string | null | undefined {
  const next = pendingEdenSessionTarget;
  pendingEdenSessionTarget = undefined;
  return next;
}

export function shouldSuppressEdenAutoOpen(): boolean {
  return suppressAutoSelectEden;
}

export function setSuppressEdenAutoOpen(suppress: boolean): void {
  suppressAutoSelectEden = suppress;
}

export function subscribeEdenSessionOpen(
  callback: (sessionId: string | null) => void
): () => void {
  edenSessionListeners.add(callback);
  return () => {
    edenSessionListeners.delete(callback);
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

function isPermissionError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.toLowerCase().includes('permission-denied')
  );
}

async function refreshAuthTokenIfPossible(): Promise<void> {
  if (!auth.currentUser) return;
  await auth.currentUser.reload().catch(() => undefined);
  await auth.currentUser.getIdToken(true).catch(() => undefined);
}

async function withPermissionRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isPermissionError(err) && auth.currentUser) {
      await refreshAuthTokenIfPossible();
      return await fn();
    }
    throw err;
  }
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

export function formatEdenGardenError(err: unknown, fallback: string): string {
  if (isFirestoreQuotaError(err)) {
    return 'Hệ thống lưu trữ đã chạm giới hạn hôm nay (Quota exceeded). Vui lòng thử lại sau.';
  }
  const code = (err as { code?: string } | null)?.code || '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();

  if (code === 'unauthenticated' || !auth.currentUser) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng tải lại trang hoặc đăng nhập lại để vào Vườn địa đàng.';
  }
  if (auth.currentUser && !auth.currentUser.emailVerified) {
    return 'Bạn cần xác minh email tài khoản trước khi vào Vườn địa đàng.';
  }
  if (code === 'permission-denied' || lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    if (msg.includes('[')) {
      return msg;
    }
    return `${fallback} Máy chủ từ chối quyền ghi — hãy tải lại trang để làm mới phiên đăng nhập rồi thử lại.`;
  }
  if (code === 'unavailable' || lower.includes('unavailable') || lower.includes('offline')) {
    return 'Kết nối Firestore tạm gián đoạn. Vui lòng thử lại sau vài giây.';
  }
  if (err instanceof Error && msg.trim()) {
    return msg;
  }
  return fallback;
}

export function subscribeMyEdenGardens(
  uid: string,
  onUpdate: (sessions: EdenGardenDoc[]) => void,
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
        .map((d) => d.data() as EdenGardenDoc)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onUpdate(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

async function fetchPartnerEquippedSnapshot(partnerUid: string): Promise<MountainPilotSnapshot> {
  try {
    const snap = await getDoc(doc(db, 'leaderboard', partnerUid));
    if (snap.exists()) {
      const entry = snap.data() as Partial<LeaderboardEntryDoc>;
      return normalizeMountainPilotSnapshot(entry.pilotEquipped);
    }
  } catch {
    // Fallback to default pilot look
  }
  return normalizeMountainPilotSnapshot(undefined);
}

async function getDocPreferServer(ref: ReturnType<typeof doc>) {
  return getDocFromServer(ref).catch(() => getDoc(ref));
}

async function getDocsPreferServer(q: ReturnType<typeof query>) {
  return getDocsFromServer(q).catch(() => getDocs(q));
}

async function resolveAuthoritativeRelationship(
  hostUid: string,
  partner: EligibleEdenPartner
): Promise<{
  relationshipType: EligibleEdenPartner['relationshipType'];
  relationshipDocId: string;
}> {
  const partnerUid = partner.partnerUid;

  const matchesPair = (raw: Record<string, unknown>, aKey: string, bKey: string, listKey: string): boolean => {
    const a = typeof raw[aKey] === 'string' ? raw[aKey] : '';
    const b = typeof raw[bKey] === 'string' ? raw[bKey] : '';
    if ((a === hostUid && b === partnerUid) || (a === partnerUid && b === hostUid)) {
      return true;
    }
    const arr = Array.isArray(raw[listKey]) ? raw[listKey] : [];
    return arr.includes(hostUid) && arr.includes(partnerUid);
  };

  try {
    if (partner.relationshipType === 'married') {
      const directSnap = await getDocPreferServer(doc(db, 'pilot_marriages', partner.relationshipDocId));
      if (directSnap.exists()) {
        const raw = directSnap.data() as Record<string, unknown>;
        if (raw.status === 'married' && matchesPair(raw, 'groomUid', 'brideUid', 'coupleUids')) {
          return { relationshipType: 'married', relationshipDocId: directSnap.id };
        }
      }
      const q = query(
        collection(db, 'pilot_marriages'),
        where('coupleUids', 'array-contains', hostUid)
      );
      const snap = await getDocsPreferServer(q);
      for (const d of snap.docs) {
        const raw = d.data() as Record<string, unknown>;
        if (raw.status === 'married' && matchesPair(raw, 'groomUid', 'brideUid', 'coupleUids')) {
          return { relationshipType: 'married', relationshipDocId: d.id };
        }
      }
    } else {
      const directSnap = await getDocPreferServer(doc(db, 'pilot_proposals', partner.relationshipDocId));
      if (directSnap.exists()) {
        const raw = directSnap.data() as Record<string, unknown>;
        if (raw.status === 'married' && typeof raw.marriageId === 'string' && raw.marriageId) {
          const mSnap = await getDocPreferServer(doc(db, 'pilot_marriages', raw.marriageId));
          if (mSnap.exists() && mSnap.data()?.status === 'married') {
            return { relationshipType: 'married', relationshipDocId: mSnap.id };
          }
        }
        if (
          (raw.status === 'accepted' || raw.status === 'married') &&
          matchesPair(raw, 'proposerUid', 'recipientUid', 'participantUids')
        ) {
          return { relationshipType: 'engaged', relationshipDocId: directSnap.id };
        }
      }
      const q = query(
        collection(db, 'pilot_proposals'),
        where('participantUids', 'array-contains', hostUid)
      );
      const snap = await getDocsPreferServer(q);
      for (const d of snap.docs) {
        const raw = d.data() as Record<string, unknown>;
        if (
          (raw.status === 'accepted' || raw.status === 'married') &&
          matchesPair(raw, 'proposerUid', 'recipientUid', 'participantUids')
        ) {
          if (raw.status === 'married' && typeof raw.marriageId === 'string' && raw.marriageId) {
            return { relationshipType: 'married', relationshipDocId: raw.marriageId };
          }
          return { relationshipType: 'engaged', relationshipDocId: d.id };
        }
      }
    }
  } catch {
    // Fall back to client-held relationship values
  }

  return {
    relationshipType: partner.relationshipType,
    relationshipDocId: partner.relationshipDocId,
  };
}

function validateEdenPayloadPreflight(payload: EdenGardenDoc): string[] {
  const issues: string[] = [];
  const validIdRe = /^[a-zA-Z0-9_-]{1,128}$/;
  if (!validIdRe.test(payload.sessionId) || payload.sessionId.length > 80) issues.push('sessionId');
  if (!validIdRe.test(payload.relationshipDocId)) issues.push('relationshipDocId');
  if (!validIdRe.test(payload.hostUid)) issues.push('hostUid');
  if (!validIdRe.test(payload.partnerUid) || payload.partnerUid === payload.hostUid) issues.push('partnerUid');
  if (!payload.hostName || payload.hostName.length > 100) issues.push('hostName');
  if (!payload.partnerName || payload.partnerName.length > 100) issues.push('partnerName');
  if (payload.durationMs !== 1800000) issues.push('durationMs');
  if (payload.status === 'active' && (payload.startedAtMs <= 0 || payload.endsAtMs !== payload.startedAtMs + 1800000)) {
    issues.push('timer');
  }
  const gearSlots = ['helmet', 'goggles', 'suit', 'scarf', 'backpack', 'companion'] as const;
  (
    [
      ['hostEq', payload.hostEquipped],
      ['partnerEq', payload.partnerEquipped],
    ] as const
  ).forEach(([label, eq]) => {
    if (eq.gender !== 'male' && eq.gender !== 'female') issues.push(`${label}.gender`);
    for (const slot of gearSlots) {
      if (typeof eq[slot] !== 'string' || !validIdRe.test(eq[slot])) {
        issues.push(`${label}.${slot}`);
      }
    }
  });
  return issues;
}

async function fetchUserEdenGardens(uid: string): Promise<EdenGardenDoc[]> {
  const q = query(
    collection(db, COLLECTION),
    where('participantUids', 'array-contains', uid)
  );
  const snap = await getDocsPreferServer(q);
  return snap.docs.map((d) => d.data() as EdenGardenDoc);
}

export async function createEdenGardenInvite(params: {
  hostUid: string;
  hostName: string;
  hostEquipped: Partial<MountainPilotSnapshot>;
  partner: EligibleEdenPartner;
}): Promise<EdenGardenDoc> {
  const { hostUid, hostName, hostEquipped, partner } = params;

  if (!auth.currentUser || auth.currentUser.uid !== hostUid) {
    throw new Error('Phiên đăng nhập không khớp. Vui lòng đăng nhập lại.');
  }

  // Non-blocking profile touch: do not abort Eden Garden entry if users/{uid} lastLogin write hits a transient hiccup
  void ensureUserProfile(auth.currentUser).catch(() => undefined);

  const [existingSessions, partnerEquipped, resolvedRel] = await Promise.all([
    fetchUserEdenGardens(hostUid).catch(() => [] as EdenGardenDoc[]),
    fetchPartnerEquippedSnapshot(partner.partnerUid),
    resolveAuthoritativeRelationship(hostUid, partner),
  ]);

  const now = Date.now();
  const hasPendingInvite = existingSessions.some((s) => s.status === 'pending');
  if (hasPendingInvite) {
    throw new Error('Bạn đang có lời mời Vườn địa đàng chờ phản hồi.');
  }
  const quota = getEdenEntryQuotaState(existingSessions, now);
  if (!quota.canStartNewVisit) {
    throw new Error(
      quota.blockMessageVi ||
        'Bạn đã đạt giới hạn lượt vào Vườn địa đàng hoặc đang trong thời gian chờ 5 giờ.'
    );
  }

  const randSuffix = Math.random().toString(36).slice(2, 8);
  const sessionId = `eden_${now}_${randSuffix}`;

  const payload: EdenGardenDoc = {
    sessionId,
    participantUids: [hostUid, partner.partnerUid],
    relationshipType: resolvedRel.relationshipType,
    relationshipDocId: resolvedRel.relationshipDocId.trim(),
    hostUid,
    hostName: hostName.trim().slice(0, 100) || 'Phi công',
    hostEquipped: serializePilotSnapshot(normalizeMountainPilotSnapshot(hostEquipped)),
    partnerUid: partner.partnerUid,
    partnerName: partner.partnerName.trim().slice(0, 100) || 'Bạn đời',
    partnerEquipped: serializePilotSnapshot(partnerEquipped),
    status: 'pending',
    durationMs: EDEN_GARDEN_DURATION_MS,
    invitedAtMs: now,
    startedAtMs: 0,
    endsAtMs: 0,
    endedAtMs: 0,
    hostPosition: { x: -3.2, z: 0.4, rotY: 1.571 },
    partnerPosition: { x: 3.2, z: -0.4, rotY: -1.571 },
    harvestedNodeIds: [],
    hostPickedCount: 0,
    partnerPickedCount: 0,
    hostClaimedGems: 0,
    partnerClaimedGems: 0,
    createdAtMs: now,
  };

  const preflightIssues = validateEdenPayloadPreflight(payload);
  if (preflightIssues.length > 0) {
    throw new Error(`Dữ liệu Vườn địa đàng chưa hợp lệ (${preflightIssues.join(', ')}).`);
  }

  try {
    await withPermissionRetry(() =>
      setDoc(doc(db, COLLECTION, sessionId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    if (isPermissionError(err) && auth.currentUser) {
      const tokenRes = await auth.currentUser.getIdTokenResult(true).catch(() => null);
      const emailVerifiedClaim = tokenRes?.claims?.email_verified === true;
      const relColl = resolvedRel.relationshipType === 'married' ? 'pilot_marriages' : 'pilot_proposals';
      const [relSnap, revSnap, edenProbe, mclimbProbe] = await Promise.all([
        getDocPreferServer(doc(db, relColl, payload.relationshipDocId)).catch(() => null),
        getDocFromServer(doc(db, 'revoked_users', hostUid)).catch(() => null),
        getDocFromServer(doc(db, 'eden_gardens', 'probe_nonexistent_check'))
          .then((s) => `ok:${s.exists()}`)
          .catch((e) => `err:${(e as { code?: string })?.code || 'unknown'}`),
        getDocFromServer(doc(db, 'mountain_climbs', 'probe_nonexistent_check'))
          .then((s) => `ok:${s.exists()}`)
          .catch((e) => `err:${(e as { code?: string })?.code || 'unknown'}`),
      ]);
      const relData = relSnap?.exists() ? (relSnap.data() as Record<string, unknown>) : null;
      const relPairMatch = relData
        ? resolvedRel.relationshipType === 'married'
          ? (Array.isArray(relData.coupleUids) &&
              relData.coupleUids.includes(hostUid) &&
              relData.coupleUids.includes(partner.partnerUid)) ||
            (relData.groomUid === hostUid && relData.brideUid === partner.partnerUid) ||
            (relData.groomUid === partner.partnerUid && relData.brideUid === hostUid)
          : (Array.isArray(relData.participantUids) &&
              relData.participantUids.includes(hostUid) &&
              relData.participantUids.includes(partner.partnerUid)) ||
            (relData.proposerUid === hostUid && relData.recipientUid === partner.partnerUid) ||
            (relData.proposerUid === partner.partnerUid && relData.recipientUid === hostUid)
        : false;
      const relInfo = relSnap?.exists()
        ? `${relColl}:${relSnap.id}(${String(relData?.status || '?')},pair=${relPairMatch},rev=${revSnap?.exists() ?? '?'},eGet=${edenProbe},mGet=${mclimbProbe})`
        : `${relColl}:${resolvedRel.relationshipDocId}(missing,rev=${revSnap?.exists() ?? '?'},eGet=${edenProbe},mGet=${mclimbProbe})`;
      console.error('EdenGarden create rejected:', {
        sessionId,
        hostUid,
        partnerUid: partner.partnerUid,
        emailVerifiedClaim,
        relInfo,
        err,
      });
      if (!emailVerifiedClaim) {
        throw new Error(
          'Phiên đăng nhập chưa có xác nhận emailVerified trong token. Hãy đăng xuất rồi đăng nhập lại. [token_unverified]'
        );
      }
      throw new Error(
        `Không thể mở Vườn địa đàng do máy chủ từ chối quyền ghi. [${relInfo}]`
      );
    }
    throw err;
  }

  return payload;
}

export async function respondEdenGardenInvite(params: {
  sessionId: string;
  partnerUid: string;
  decision: 'active' | 'declined';
}): Promise<void> {
  const { sessionId, partnerUid, decision } = params;
  const ref = doc(db, COLLECTION, sessionId);

  if (decision === 'active') {
    const partnerSessions = await fetchUserEdenGardens(partnerUid).catch(() => [] as EdenGardenDoc[]);
    const quota = getEdenEntryQuotaState(partnerSessions, Date.now());
    if (!quota.canStartNewVisit) {
      throw new Error(
        quota.blockMessageVi ||
          'Bạn đã đạt giới hạn 2 lần/ngày hoặc chưa đủ 5 giờ kể từ lần vào Vườn địa đàng trước.'
      );
    }
  }

  const runRespondTx = () =>
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Lời mời Vườn địa đàng không còn tồn tại.');
      }
      const data = snap.data() as EdenGardenDoc;
      if (data.partnerUid !== partnerUid) {
        throw new Error('Bạn không phải người được mời trong phòng này.');
      }
      if (decision === 'active' && data.status === 'active') {
        return;
      }
      if (data.status !== 'pending') {
        throw new Error('Lời mời này đã được xử lý trước đó.');
      }

      if (decision === 'active') {
        const startedAtMs = Date.now();
        tx.update(ref, {
          status: 'active',
          startedAtMs,
          endsAtMs: startedAtMs + EDEN_GARDEN_DURATION_MS,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
      }
    });

  try {
    await withPermissionRetry(runRespondTx);
  } catch (err) {
    if (!isRecoverableTxError(err)) throw err;
    if (decision === 'active') {
      const startedAtMs = Date.now();
      await withPermissionRetry(() =>
        updateDoc(ref, {
          status: 'active',
          startedAtMs,
          endsAtMs: startedAtMs + EDEN_GARDEN_DURATION_MS,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await withPermissionRetry(() =>
        updateDoc(ref, {
          status: 'declined',
          updatedAt: serverTimestamp(),
        })
      );
    }
  }
}

export async function cancelEdenGardenInvite(params: {
  sessionId: string;
  hostUid: string;
}): Promise<void> {
  const { sessionId, hostUid } = params;
  const ref = doc(db, COLLECTION, sessionId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data() as EdenGardenDoc;
  if (data.hostUid !== hostUid || data.status !== 'pending') return;
  await withPermissionRetry(() =>
    updateDoc(ref, {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    })
  );
}

export async function endEdenGardenSession(params: {
  sessionId: string;
  uid: string;
}): Promise<void> {
  const { sessionId, uid } = params;
  const ref = doc(db, COLLECTION, sessionId);
  const runEndTx = () =>
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as EdenGardenDoc;
      if (!data.participantUids.includes(uid) || data.status !== 'active') return;
      tx.update(ref, {
        status: 'ended',
        endedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    });

  try {
    await withPermissionRetry(runEndTx);
  } catch (err) {
    if (!isRecoverableTxError(err)) throw err;
    await withPermissionRetry(() =>
      updateDoc(ref, {
        status: 'ended',
        endedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      })
    );
  }
}

export async function updateEdenAvatarPosition(params: {
  sessionId: string;
  isHost: boolean;
  position: EdenAvatarPos;
}): Promise<void> {
  const { sessionId, isHost, position } = params;
  const rawX = Number.isFinite(position.x) ? position.x : 0;
  const rawZ = Number.isFinite(position.z) ? position.z : 0;
  const rawRotY = Number.isFinite(position.rotY) ? position.rotY : 0;
  const safePos: EdenAvatarPos = {
    x: Number(Math.max(-55, Math.min(55, rawX)).toFixed(2)),
    z: Number(Math.max(-55, Math.min(55, rawZ)).toFixed(2)),
    rotY: Number(Math.max(-10, Math.min(10, rawRotY)).toFixed(3)),
  };
  const field = isHost ? 'hostPosition' : 'partnerPosition';
  try {
    await updateDoc(doc(db, COLLECTION, sessionId), {
      [field]: safePos,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking live avatar sync
  }
}

export async function pickEdenGardenItemTx(params: {
  sessionId: string;
  uid: string;
  nodeId: string;
  localHangar: PilotHangarState;
}): Promise<{
  gainedGems: number;
  gainedExp: number;
  nextHangar: PilotHangarState;
}> {
  const { sessionId, uid, nodeId, localHangar } = params;
  const EDEN_REWARD_PER_ITEM_EXP = 15;

  const nodeSpec = EDEN_HARVEST_NODE_BY_ID[nodeId];
  if (!nodeSpec) {
    throw new Error('Vật phẩm trong vườn không hợp lệ.');
  }

  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Phiên đăng nhập không khớp. Vui lòng tải lại trang rồi thử thu hoạch lại.');
  }
  if (!auth.currentUser.emailVerified) {
    await refreshAuthTokenIfPossible();
    if (!auth.currentUser?.emailVerified) {
      throw new Error('Bạn cần xác minh email tài khoản trước khi thu hoạch.');
    }
  }

  const gardenRef = doc(db, COLLECTION, sessionId);
  const hangarRef = doc(db, 'pilot_hangar', uid);

  const computeNextHangar = (
    existingHangarRaw: Partial<PilotHangarDoc> | null
  ): PilotHangarState => {
    const baseHangar = existingHangarRaw
      ? normalizeHangarState(existingHangarRaw)
      : normalizeHangarState(localHangar);
    return preserveExistingHangarMonotonicFields(existingHangarRaw, {
      ...baseHangar,
      bonusGems: Math.min(100000000, (baseHangar.bonusGems || 0) + EDEN_REWARD_PER_ITEM_GEMS),
      bonusExp: Math.min(100000000, (baseHangar.bonusExp || 0) + EDEN_REWARD_PER_ITEM_EXP),
    });
  };

  const assertCanPickGarden = (garden: EdenGardenDoc) => {
    if (!Array.isArray(garden.participantUids) || !garden.participantUids.includes(uid)) {
      throw new Error('Bạn không có quyền hái trong phòng này.');
    }
    if (garden.status !== 'active') {
      throw new Error('Phiên Vườn địa đàng đã kết thúc.');
    }
    if (garden.endsAtMs > 0 && Date.now() > garden.endsAtMs + 2500) {
      throw new Error('Đã hết 30 phút dạo vườn!');
    }
    if (Array.isArray(garden.harvestedNodeIds) && garden.harvestedNodeIds.includes(nodeId)) {
      throw new Error('Bông hoa / trái cây này vừa được hái rồi!');
    }
    if (Array.isArray(garden.harvestedNodeIds) && garden.harvestedNodeIds.length >= 96) {
      throw new Error('Toàn bộ hoa và trái cây trong vườn đã được thu hoạch hết!');
    }
  };

  const buildGardenPickPatch = (garden: EdenGardenDoc) => {
    const isHost = garden.hostUid === uid;
    const prevHarvested = Array.isArray(garden.harvestedNodeIds)
      ? garden.harvestedNodeIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    const prevPickedCount = Math.max(
      0,
      Math.floor(Number(isHost ? garden.hostPickedCount : garden.partnerPickedCount) || 0)
    );
    const prevClaimedGems = Math.max(
      0,
      Math.floor(Number(isHost ? garden.hostClaimedGems : garden.partnerClaimedGems) || 0)
    );
    const nextHarvested = [...prevHarvested, nodeId];
    const nextPickedCount = Math.min(96, prevPickedCount + 1);
    const nextClaimedGems = Math.min(
      4800,
      Math.min(
        nextPickedCount * EDEN_REWARD_PER_ITEM_GEMS,
        prevClaimedGems + EDEN_REWARD_PER_ITEM_GEMS
      )
    );
    return {
      isHost,
      nextHarvested,
      nextPickedCount,
      nextClaimedGems,
      patch: {
        harvestedNodeIds: nextHarvested,
        ...(isHost
          ? { hostPickedCount: nextPickedCount, hostClaimedGems: nextClaimedGems }
          : { partnerPickedCount: nextPickedCount, partnerClaimedGems: nextClaimedGems }),
        updatedAt: serverTimestamp(),
      },
    };
  };

  const creditHangarSafely = async (): Promise<PilotHangarState> => {
    const latestHangarSnap = await getDocPreferServer(hangarRef);
    const existingHangarRaw = latestHangarSnap.exists()
      ? (latestHangarSnap.data() as Partial<PilotHangarDoc>)
      : null;
    const safeHangar = computeNextHangar(existingHangarRaw);
    await withPermissionRetry(() =>
      setDoc(hangarRef, buildCleanPilotHangarPayload(uid, safeHangar))
    );
    return safeHangar;
  };

  // Tier 1: Atomic 2-document transaction (eden_gardens + pilot_hangar)
  const runAtomicTx = async () =>
    runTransaction(db, async (tx) => {
      const gardenSnap = await tx.get(gardenRef);
      const hangarSnap = await tx.get(hangarRef);
      if (!gardenSnap.exists()) {
        throw new Error('Phiên Vườn địa đàng không tồn tại.');
      }
      const garden = gardenSnap.data() as EdenGardenDoc;
      assertCanPickGarden(garden);

      const { patch } = buildGardenPickPatch(garden);
      const existingHangarRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const safeHangar = computeNextHangar(existingHangarRaw);

      tx.update(gardenRef, patch);
      tx.set(hangarRef, buildCleanPilotHangarPayload(uid, safeHangar));

      return {
        gainedGems: EDEN_REWARD_PER_ITEM_GEMS,
        gainedExp: EDEN_REWARD_PER_ITEM_EXP,
        nextHangar: safeHangar,
      };
    });

  // Tier 2 & 3: Single-doc transaction on eden_gardens (or direct server-backed explicit updateDoc),
  // followed by clean server-backed pilot_hangar credit (avoids cross-doc tx issues and FieldValue quirks)
  const executeSequentialFallback = async (primaryErr: unknown) => {
    let failedStep: 'eden_gardens' | 'pilot_hangar' = 'eden_gardens';
    let lastGardenDiag = '';
    try {
      failedStep = 'eden_gardens';

      const runGardenOnlyTx = () =>
        runTransaction(db, async (tx) => {
          const gardenSnap = await tx.get(gardenRef);
          if (!gardenSnap.exists()) {
            throw new Error('Phiên Vườn địa đàng không tồn tại.');
          }
          const garden = gardenSnap.data() as EdenGardenDoc;
          assertCanPickGarden(garden);
          const { isHost, nextPickedCount, nextClaimedGems, patch } = buildGardenPickPatch(garden);
          lastGardenDiag = `host=${isHost},pMatch=${garden.partnerUid === uid},authMatch=${auth.currentUser?.uid === uid},status=${garden.status},len=${Array.isArray(garden.harvestedNodeIds) ? garden.harvestedNodeIds.length : -1},pc=${nextPickedCount},cg=${nextClaimedGems}`;
          tx.update(gardenRef, patch);
        });

      try {
        await withPermissionRetry(runGardenOnlyTx);
      } catch (gardenTxErr) {
        if (isFirestoreQuotaError(gardenTxErr)) throw gardenTxErr;
        if (!isRecoverableTxError(gardenTxErr) && !isPermissionError(gardenTxErr)) {
          throw gardenTxErr;
        }

        // Tier 3: Direct explicit updateDoc using fresh server snapshot (zero arrayUnion/increment transforms)
        const freshSnap = await getDocPreferServer(gardenRef);
        if (!freshSnap.exists()) {
          throw new Error('Phiên Vườn địa đàng không tồn tại.');
        }
        const garden = freshSnap.data() as EdenGardenDoc;
        assertCanPickGarden(garden);
        const { isHost, nextPickedCount, nextClaimedGems, patch } = buildGardenPickPatch(garden);
        lastGardenDiag = `host=${isHost},pMatch=${garden.partnerUid === uid},authMatch=${auth.currentUser?.uid === uid},status=${garden.status},len=${Array.isArray(garden.harvestedNodeIds) ? garden.harvestedNodeIds.length : -1},pc=${nextPickedCount},cg=${nextClaimedGems}`;

        try {
          await withPermissionRetry(() => updateDoc(gardenRef, patch));
        } catch (directUpdateErr) {
          if (isPermissionError(directUpdateErr)) {
            const latestSnap = await getDocFromServer(gardenRef).catch(() => null);
            const latestGarden = latestSnap?.exists()
              ? (latestSnap.data() as EdenGardenDoc)
              : null;
            if (
              latestGarden &&
              Array.isArray(latestGarden.harvestedNodeIds) &&
              latestGarden.harvestedNodeIds.includes(nodeId)
            ) {
              throw new Error('Bông hoa / trái cây này vừa được hái rồi!');
            }
            if (latestGarden && latestGarden.status !== 'active') {
              throw new Error('Phiên Vườn địa đàng đã kết thúc.');
            }
          }
          throw directUpdateErr;
        }
      }

      // Step 2: Credit +50 Gems & +15 Exp cleanly onto pilot_hangar/{uid}
      failedStep = 'pilot_hangar';
      const safeHangar = await creditHangarSafely();

      return {
        gainedGems: EDEN_REWARD_PER_ITEM_GEMS,
        gainedExp: EDEN_REWARD_PER_ITEM_EXP,
        nextHangar: safeHangar,
      };
    } catch (fallbackErr) {
      if (isPermissionError(fallbackErr)) {
        const errCode = (fallbackErr as { code?: string } | null)?.code || 'permission-denied';
        const primaryCode = (primaryErr as { code?: string } | null)?.code || 'unknown';
        const tokenRes = auth.currentUser
          ? await auth.currentUser.getIdTokenResult(false).catch(() => null)
          : null;
        const emailVerifiedClaim = tokenRes?.claims?.email_verified === true;
        console.error(`EdenGarden pick failed at ${failedStep}:`, {
          sessionId,
          nodeId,
          lastGardenDiag,
          emailVerifiedClaim,
          primaryCode,
          primaryErr,
          fallbackErr,
        });
        throw new Error(
          `Chưa thể thu hoạch vật phẩm do máy chủ từ chối quyền ghi. [pick:${failedStep}:${errCode}:${lastGardenDiag},ev=${emailVerifiedClaim}]`
        );
      }
      throw fallbackErr;
    }
  };

  try {
    return await withPermissionRetry(runAtomicTx);
  } catch (err) {
    if (isFirestoreQuotaError(err)) throw err;
    if (isRecoverableTxError(err) || isPermissionError(err)) {
      return await executeSequentialFallback(err);
    }
    throw err;
  }
}
