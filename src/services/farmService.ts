import {
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from '../firebase';
import type { PilotHangarState } from '../data/pilotGearCatalog';
import {
  ANONYMOUS_FARM_THIEF_NAME,
  DEFAULT_PILOT_FARM_STATE,
  FARM_DEGRADED_MS,
  FARM_MATURE_MS,
  FARM_PLOT_COUNT,
  FARM_WITHERED_MS,
  MAX_FARM_THEFT_LOGS,
  normalizePilotFarmState,
  SUNFLOWER_SEED_BY_LEVEL,
} from '../data/sunflowerFarm';
import type {
  FarmPlotDoc,
  FarmTheftEventDoc,
  LearnerCEFRLevel,
  PilotFarmDoc,
  PilotFarmState,
  PilotHangarDoc,
} from '../types';
import {
  buildCleanPilotHangarPayload,
  normalizeHangarState,
  preserveExistingHangarMonotonicFields,
} from './firestoreService';

function serializeTheftEvent(ev: FarmTheftEventDoc): FarmTheftEventDoc {
  return {
    eventId: ev.eventId,
    thiefUid: ev.thiefUid,
    thiefName: ev.thiefName,
    plotIndex: ev.plotIndex,
    levelId: ev.levelId,
    fullRewardGems: ev.fullRewardGems,
    thiefGainedGems: ev.thiefGainedGems,
    stealth: ev.stealth,
    stolenAtMs: ev.stolenAtMs,
  };
}

function buildCleanPilotFarmPayload(uid: string, state: PilotFarmState) {
  const safe = normalizePilotFarmState(state);
  return {
    uid,
    plots: safe.plots.map((p) => ({
      plotIndex: p.plotIndex,
      levelId: p.levelId,
      seedCostGems: p.seedCostGems,
      plantedAtMs: p.plantedAtMs,
    })),
    totalPlanted: safe.totalPlanted,
    totalHarvested: safe.totalHarvested,
    totalWitheredCleared: safe.totalWitheredCleared,
    totalGemsSpent: safe.totalGemsSpent,
    totalGemsEarned: safe.totalGemsEarned,
    recentThefts: safe.recentThefts.slice(0, MAX_FARM_THEFT_LOGS).map(serializeTheftEvent),
    updatedAt: serverTimestamp(),
  };
}

function isPermissionError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('permission-denied')
  );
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
    // Continue with current session if token refresh fails transiently
  }
}

async function readServerDocSafe<T>(
  ref: DocumentReference
): Promise<{ exists: boolean; raw: Partial<T> | null }> {
  try {
    const snap = await getDocFromServer(ref);
    return snap.exists()
      ? { exists: true, raw: snap.data() as Partial<T> }
      : { exists: false, raw: null };
  } catch {
    try {
      const snap = await getDoc(ref);
      return snap.exists()
        ? { exists: true, raw: snap.data() as Partial<T> }
        : { exists: false, raw: null };
    } catch {
      return { exists: false, raw: null };
    }
  }
}

async function setDocWithAuthRetry(
  ref: DocumentReference,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    await setDoc(ref, payload);
  } catch (err) {
    if (isPermissionError(err) && auth.currentUser) {
      await refreshAuthTokenIfPossible();
      await setDoc(ref, payload);
      return;
    }
    throw err;
  }
}

async function updateDocWithAuthRetry(
  ref: DocumentReference,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    await updateDoc(ref, payload);
  } catch (err) {
    if (isPermissionError(err) && auth.currentUser) {
      await refreshAuthTokenIfPossible();
      await updateDoc(ref, payload);
      return;
    }
    throw err;
  }
}

export function subscribePilotFarm(
  uid: string,
  onUpdate: (state: PilotFarmState) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `pilot_farms/${uid}`;
  const ref = doc(db, 'pilot_farms', uid);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({ ...DEFAULT_PILOT_FARM_STATE, plots: [] });
        return;
      }
      onUpdate(normalizePilotFarmState(snap.data() as Partial<PilotFarmDoc>));
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        try {
          handleFirestoreError(err, OperationType.GET, path);
        } catch {
          // Swallow inside background snapshot callback
        }
      }
    }
  );
}

/**
 * Deducts seed cost from pilot_hangar/{uid} and plants a Sunflower seed
 * on an empty plot inside pilot_farms/{uid}.
 * Uses an atomic transaction first, with an authoritative sequential server write fallback
 * for Firestore Enterprise + persistentMultipleTabManager compatibility.
 */
export async function plantSunflowerSeedTx(params: {
  uid: string;
  plotIndex: number;
  levelId: LearnerCEFRLevel;
  fallbackHangar: PilotHangarState;
  fallbackFarm: PilotFarmState;
  availableGemsBeforeTx: number;
}): Promise<{
  ok: boolean;
  reason?: string;
  hangar: PilotHangarState;
  farm: PilotFarmState;
}> {
  const {
    uid,
    plotIndex,
    levelId,
    fallbackHangar,
    fallbackFarm,
    availableGemsBeforeTx,
  } = params;

  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== uid) {
    return {
      ok: false,
      reason: 'Vui lòng đăng nhập và xác minh email để trồng hoa hướng dương.',
      hangar: fallbackHangar,
      farm: fallbackFarm,
    };
  }

  const safePlotIndex = Math.floor(plotIndex);
  if (safePlotIndex < 0 || safePlotIndex >= FARM_PLOT_COUNT) {
    return {
      ok: false,
      reason: 'Ô đất không hợp lệ.',
      hangar: fallbackHangar,
      farm: fallbackFarm,
    };
  }

  const seed = SUNFLOWER_SEED_BY_LEVEL[levelId];
  if (!seed) {
    return {
      ok: false,
      reason: 'Loại hạt giống không hợp lệ.',
      hangar: fallbackHangar,
      farm: fallbackFarm,
    };
  }

  if (availableGemsBeforeTx < seed.seedCostGems) {
    return {
      ok: false,
      reason: `Bạn cần ít nhất ${seed.seedCostGems} Ngọc để mua hạt giống ${seed.nameVi}.`,
      hangar: fallbackHangar,
      farm: fallbackFarm,
    };
  }

  const hangarRef = doc(db, 'pilot_hangar', uid);
  const farmRef = doc(db, 'pilot_farms', uid);
  const farmPath = `pilot_farms/${uid}`;
  const hangarPath = `pilot_hangar/${uid}`;
  const safeFallbackHangar = normalizeHangarState(fallbackHangar);
  const safeFallbackFarm = normalizePilotFarmState(fallbackFarm);

  const computePlantStates = (
    existingHangarRaw: Partial<PilotHangarDoc> | null,
    existingFarmRaw: Partial<PilotFarmDoc> | null
  ) => {
    const baseHangar = existingHangarRaw
      ? normalizeHangarState(existingHangarRaw)
      : safeFallbackHangar;
    const baseFarm = existingFarmRaw
      ? normalizePilotFarmState(existingFarmRaw)
      : safeFallbackFarm;

    if (baseFarm.plots.some((p) => p.plotIndex === safePlotIndex)) {
      return {
        ok: false as const,
        reason: 'Ô đất này đang có cây trồng. Hãy chọn ô đất trống khác.',
        hangar: baseHangar,
        farm: baseFarm,
      };
    }

    const newPlot: FarmPlotDoc = {
      plotIndex: safePlotIndex,
      levelId,
      seedCostGems: seed.seedCostGems,
      plantedAtMs: Date.now(),
    };

    const nextHangar: PilotHangarState = preserveExistingHangarMonotonicFields(existingHangarRaw, {
      ...baseHangar,
      spentGems: Math.min(100000000, baseHangar.spentGems + seed.seedCostGems),
    });

    const nextFarm = normalizePilotFarmState({
      ...baseFarm,
      plots: [...baseFarm.plots, newPlot],
      totalPlanted: Math.min(1000000, baseFarm.totalPlanted + 1),
      totalGemsSpent: Math.min(100000000, baseFarm.totalGemsSpent + seed.seedCostGems),
    });

    return {
      ok: true as const,
      hangar: nextHangar,
      farm: nextFarm,
    };
  };

  const runTx = async () => {
    return runTransaction(db, async (tx) => {
      const hangarSnap = await tx.get(hangarRef);
      const farmSnap = await tx.get(farmRef);
      const existingHangarRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const existingFarmRaw = farmSnap.exists()
        ? (farmSnap.data() as Partial<PilotFarmDoc>)
        : null;

      const computed = computePlantStates(existingHangarRaw, existingFarmRaw);
      if (!computed.ok) {
        return computed;
      }

      tx.set(hangarRef, buildCleanPilotHangarPayload(uid, computed.hangar));
      tx.set(farmRef, buildCleanPilotFarmPayload(uid, computed.farm));
      return computed;
    });
  };

  let lastFailedPath = farmPath;

  const executeSequentialServerFallback = async () => {
    const serverHangar = await readServerDocSafe<PilotHangarDoc>(hangarRef);
    const serverFarm = await readServerDocSafe<PilotFarmDoc>(farmRef);

    const computed = computePlantStates(serverHangar.raw, serverFarm.raw);
    if (!computed.ok) {
      return computed;
    }

    // Write pilot_farms/{uid} first so gems are never deducted if the farm write fails
    lastFailedPath = farmPath;
    await setDocWithAuthRetry(farmRef, buildCleanPilotFarmPayload(uid, computed.farm));

    // Deduct seed cost from pilot_hangar/{uid}
    lastFailedPath = hangarPath;
    const latestHangar = await readServerDocSafe<PilotHangarDoc>(hangarRef);
    const authoritativeBaseHangar = latestHangar.raw
      ? normalizeHangarState(latestHangar.raw)
      : serverHangar.raw
        ? normalizeHangarState(serverHangar.raw)
        : safeFallbackHangar;
    const authoritativeNextHangar = preserveExistingHangarMonotonicFields(
      latestHangar.raw ?? serverHangar.raw,
      {
        ...authoritativeBaseHangar,
        spentGems: Math.min(100000000, authoritativeBaseHangar.spentGems + seed.seedCostGems),
      }
    );
    await setDocWithAuthRetry(hangarRef, buildCleanPilotHangarPayload(uid, authoritativeNextHangar));

    return {
      ok: true,
      hangar: authoritativeNextHangar,
      farm: computed.farm,
    };
  };

  try {
    return await runTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    if (isPermissionError(error) && auth.currentUser) {
      try {
        await refreshAuthTokenIfPossible();
        return await runTx();
      } catch (retryErr) {
        if (isFirestoreQuotaError(retryErr)) {
          throw retryErr;
        }
        if (isPermissionError(retryErr) || isRecoverableTxError(retryErr)) {
          try {
            return await executeSequentialServerFallback();
          } catch (fallbackErr) {
            if (isFirestoreQuotaError(fallbackErr)) {
              throw fallbackErr;
            }
            handleFirestoreError(fallbackErr, OperationType.WRITE, lastFailedPath);
          }
        }
        handleFirestoreError(retryErr, OperationType.WRITE, farmPath);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeSequentialServerFallback();
      } catch (fallbackErr) {
        if (isFirestoreQuotaError(fallbackErr)) {
          throw fallbackErr;
        }
        handleFirestoreError(fallbackErr, OperationType.WRITE, lastFailedPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, farmPath);
  }
}

/**
 * Harvests a mature sunflower (>=24h and <72h) after the learner passes the
 * level-scoped vocabulary meaning check, crediting 2x Gems (24h..48h) or
 * 1x Gems (48h..72h) and corresponding EXP into pilot_hangar/{uid}.
 */
export async function harvestSunflowerPlotTx(params: {
  uid: string;
  plotIndex: number;
  fallbackHangar: PilotHangarState;
  fallbackFarm: PilotFarmState;
}): Promise<{
  ok: boolean;
  reason?: string;
  rewardGems: number;
  rewardExp: number;
  multiplier: 2 | 1 | 0;
  levelId?: LearnerCEFRLevel;
  hangar: PilotHangarState;
  farm: PilotFarmState;
}> {
  const { uid, plotIndex, fallbackHangar, fallbackFarm } = params;

  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== uid) {
    return {
      ok: false,
      reason: 'Vui lòng đăng nhập và xác minh email để thu hoạch.',
      rewardGems: 0,
      rewardExp: 0,
      multiplier: 0,
      hangar: fallbackHangar,
      farm: fallbackFarm,
    };
  }

  const safePlotIndex = Math.floor(plotIndex);
  const hangarRef = doc(db, 'pilot_hangar', uid);
  const farmRef = doc(db, 'pilot_farms', uid);
  const farmPath = `pilot_farms/${uid}`;
  const hangarPath = `pilot_hangar/${uid}`;
  const safeFallbackHangar = normalizeHangarState(fallbackHangar);
  const safeFallbackFarm = normalizePilotFarmState(fallbackFarm);

  const computeHarvestStates = (
    existingHangarRaw: Partial<PilotHangarDoc> | null,
    existingFarmRaw: Partial<PilotFarmDoc> | null
  ) => {
    const baseHangar = existingHangarRaw
      ? normalizeHangarState(existingHangarRaw)
      : safeFallbackHangar;
    const baseFarm = existingFarmRaw
      ? normalizePilotFarmState(existingFarmRaw)
      : safeFallbackFarm;

    const targetPlot = baseFarm.plots.find((p) => p.plotIndex === safePlotIndex);
    if (!targetPlot) {
      return {
        ok: false as const,
        reason: 'Ô đất này đã được thu hoạch hoặc đang trống.',
        rewardGems: 0,
        rewardExp: 0,
        multiplier: 0 as const,
        hangar: baseHangar,
        farm: baseFarm,
      };
    }

    const elapsedMs = Math.max(0, Date.now() - targetPlot.plantedAtMs);
    if (elapsedMs < FARM_MATURE_MS) {
      return {
        ok: false as const,
        reason: 'Hoa hướng dương chưa đủ 24 giờ để thu hoạch.',
        rewardGems: 0,
        rewardExp: 0,
        multiplier: 0 as const,
        levelId: targetPlot.levelId,
        hangar: baseHangar,
        farm: baseFarm,
      };
    }

    if (elapsedMs >= FARM_WITHERED_MS) {
      return {
        ok: false as const,
        reason: 'Cây đã quá 72 giờ và bị héo chết, không thể thu hoạch nữa.',
        rewardGems: 0,
        rewardExp: 0,
        multiplier: 0 as const,
        levelId: targetPlot.levelId,
        hangar: baseHangar,
        farm: baseFarm,
      };
    }

    const seed = SUNFLOWER_SEED_BY_LEVEL[targetPlot.levelId];
    const multiplier: 2 | 1 = elapsedMs < FARM_DEGRADED_MS ? 2 : 1;
    const rewardGems = multiplier === 2 ? seed.harvest2xGems : seed.harvest1xGems;
    const rewardExp = multiplier === 2 ? seed.harvest2xExp : seed.harvest1xExp;

    const nextHangar: PilotHangarState = preserveExistingHangarMonotonicFields(existingHangarRaw, {
      ...baseHangar,
      bonusGems: Math.min(100000000, baseHangar.bonusGems + rewardGems),
      bonusExp: Math.min(100000000, (baseHangar.bonusExp ?? 0) + rewardExp),
    });

    const nextFarm = normalizePilotFarmState({
      ...baseFarm,
      plots: baseFarm.plots.filter((p) => p.plotIndex !== safePlotIndex),
      totalHarvested: Math.min(1000000, baseFarm.totalHarvested + 1),
      totalGemsEarned: Math.min(100000000, baseFarm.totalGemsEarned + rewardGems),
    });

    return {
      ok: true as const,
      rewardGems,
      rewardExp,
      multiplier,
      levelId: targetPlot.levelId,
      hangar: nextHangar,
      farm: nextFarm,
    };
  };

  const runTx = async () => {
    return runTransaction(db, async (tx) => {
      const hangarSnap = await tx.get(hangarRef);
      const farmSnap = await tx.get(farmRef);
      const existingHangarRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const existingFarmRaw = farmSnap.exists()
        ? (farmSnap.data() as Partial<PilotFarmDoc>)
        : null;

      const computed = computeHarvestStates(existingHangarRaw, existingFarmRaw);
      if (!computed.ok) {
        return computed;
      }

      tx.set(hangarRef, buildCleanPilotHangarPayload(uid, computed.hangar));
      tx.set(farmRef, buildCleanPilotFarmPayload(uid, computed.farm));
      return computed;
    });
  };

  let lastFailedPath = farmPath;

  const executeSequentialServerFallback = async () => {
    const serverHangar = await readServerDocSafe<PilotHangarDoc>(hangarRef);
    const serverFarm = await readServerDocSafe<PilotFarmDoc>(farmRef);

    const computed = computeHarvestStates(serverHangar.raw, serverFarm.raw);
    if (!computed.ok) {
      return computed;
    }

    // Clear the harvested plot first so double-harvest cannot occur if hangar write retries
    lastFailedPath = farmPath;
    await setDocWithAuthRetry(farmRef, buildCleanPilotFarmPayload(uid, computed.farm));

    lastFailedPath = hangarPath;
    const latestHangar = await readServerDocSafe<PilotHangarDoc>(hangarRef);
    const authoritativeBaseHangar = latestHangar.raw
      ? normalizeHangarState(latestHangar.raw)
      : serverHangar.raw
        ? normalizeHangarState(serverHangar.raw)
        : safeFallbackHangar;
    const authoritativeNextHangar = preserveExistingHangarMonotonicFields(
      latestHangar.raw ?? serverHangar.raw,
      {
        ...authoritativeBaseHangar,
        bonusGems: Math.min(100000000, authoritativeBaseHangar.bonusGems + computed.rewardGems),
        bonusExp: Math.min(100000000, (authoritativeBaseHangar.bonusExp ?? 0) + computed.rewardExp),
      }
    );
    await setDocWithAuthRetry(hangarRef, buildCleanPilotHangarPayload(uid, authoritativeNextHangar));

    return {
      ok: true,
      rewardGems: computed.rewardGems,
      rewardExp: computed.rewardExp,
      multiplier: computed.multiplier,
      levelId: computed.levelId,
      hangar: authoritativeNextHangar,
      farm: computed.farm,
    };
  };

  try {
    return await runTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    if (isPermissionError(error) && auth.currentUser) {
      try {
        await refreshAuthTokenIfPossible();
        return await runTx();
      } catch (retryErr) {
        if (isFirestoreQuotaError(retryErr)) {
          throw retryErr;
        }
        if (isPermissionError(retryErr) || isRecoverableTxError(retryErr)) {
          try {
            return await executeSequentialServerFallback();
          } catch (fallbackErr) {
            if (isFirestoreQuotaError(fallbackErr)) {
              throw fallbackErr;
            }
            handleFirestoreError(fallbackErr, OperationType.WRITE, lastFailedPath);
          }
        }
        handleFirestoreError(retryErr, OperationType.WRITE, farmPath);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeSequentialServerFallback();
      } catch (fallbackErr) {
        if (isFirestoreQuotaError(fallbackErr)) {
          throw fallbackErr;
        }
        handleFirestoreError(fallbackErr, OperationType.WRITE, lastFailedPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, farmPath);
  }
}

/**
 * Clears a withered (>=72h) sunflower plot so the learner can plant a fresh seed.
 */
export async function clearWitheredSunflowerPlotTx(params: {
  uid: string;
  plotIndex: number;
  fallbackFarm: PilotFarmState;
}): Promise<{
  ok: boolean;
  reason?: string;
  farm: PilotFarmState;
}> {
  const { uid, plotIndex, fallbackFarm } = params;

  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== uid) {
    return {
      ok: false,
      reason: 'Vui lòng đăng nhập và xác minh email để dọn ô đất.',
      farm: fallbackFarm,
    };
  }

  const safePlotIndex = Math.floor(plotIndex);
  const farmRef = doc(db, 'pilot_farms', uid);
  const farmPath = `pilot_farms/${uid}`;
  const safeFallbackFarm = normalizePilotFarmState(fallbackFarm);

  const computeClearState = (existingFarmRaw: Partial<PilotFarmDoc> | null) => {
    const baseFarm = existingFarmRaw
      ? normalizePilotFarmState(existingFarmRaw)
      : safeFallbackFarm;

    const targetPlot = baseFarm.plots.find((p) => p.plotIndex === safePlotIndex);
    if (!targetPlot) {
      return { ok: true as const, changed: false, farm: baseFarm };
    }

    const elapsedMs = Math.max(0, Date.now() - targetPlot.plantedAtMs);
    if (elapsedMs < FARM_WITHERED_MS) {
      return {
        ok: false as const,
        changed: false,
        reason: 'Cây vẫn còn sống, bạn chỉ có thể dọn bỏ cây đã héo chết sau 72 giờ.',
        farm: baseFarm,
      };
    }

    const nextFarm = normalizePilotFarmState({
      ...baseFarm,
      plots: baseFarm.plots.filter((p) => p.plotIndex !== safePlotIndex),
      totalWitheredCleared: Math.min(1000000, baseFarm.totalWitheredCleared + 1),
    });

    return { ok: true as const, changed: true, farm: nextFarm };
  };

  const runTx = async () => {
    return runTransaction(db, async (tx) => {
      const farmSnap = await tx.get(farmRef);
      const existingFarmRaw = farmSnap.exists()
        ? (farmSnap.data() as Partial<PilotFarmDoc>)
        : null;
      const computed = computeClearState(existingFarmRaw);
      if (!computed.ok || !computed.changed) {
        return { ok: computed.ok, reason: computed.reason, farm: computed.farm };
      }

      tx.set(farmRef, buildCleanPilotFarmPayload(uid, computed.farm));
      return { ok: true, farm: computed.farm };
    });
  };

  const executeDirectServerFallback = async () => {
    const serverFarm = await readServerDocSafe<PilotFarmDoc>(farmRef);
    const computed = computeClearState(serverFarm.raw);
    if (!computed.ok || !computed.changed) {
      return { ok: computed.ok, reason: computed.reason, farm: computed.farm };
    }

    await setDocWithAuthRetry(farmRef, buildCleanPilotFarmPayload(uid, computed.farm));
    return { ok: true, farm: computed.farm };
  };

  try {
    return await runTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    if (isPermissionError(error) && auth.currentUser) {
      try {
        await refreshAuthTokenIfPossible();
        return await runTx();
      } catch (retryErr) {
        if (isFirestoreQuotaError(retryErr)) {
          throw retryErr;
        }
        if (isPermissionError(retryErr) || isRecoverableTxError(retryErr)) {
          try {
            return await executeDirectServerFallback();
          } catch (fallbackErr) {
            if (isFirestoreQuotaError(fallbackErr)) {
              throw fallbackErr;
            }
            handleFirestoreError(fallbackErr, OperationType.WRITE, farmPath);
          }
        }
        handleFirestoreError(retryErr, OperationType.WRITE, farmPath);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeDirectServerFallback();
      } catch (fallbackErr) {
        if (isFirestoreQuotaError(fallbackErr)) {
          throw fallbackErr;
        }
        handleFirestoreError(fallbackErr, OperationType.WRITE, farmPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, farmPath);
  }
}

/**
 * Live-subscribes to another learner's 3D Sunflower Farm for leaderboard visits.
 */
export function subscribeOtherPilotFarm(
  ownerUid: string,
  onUpdate: (state: PilotFarmState, exists: boolean) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `pilot_farms/${ownerUid}`;
  const ref = doc(db, 'pilot_farms', ownerUid);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({ ...DEFAULT_PILOT_FARM_STATE, plots: [], recentThefts: [] }, false);
        return;
      }
      onUpdate(normalizePilotFarmState(snap.data() as Partial<PilotFarmDoc>), true);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        try {
          handleFirestoreError(err, OperationType.GET, path);
        } catch {
          // Swallow inside background snapshot callback
        }
      }
    }
  );
}

/**
 * Steals 1 mature sunflower plot (>=24h and <72h) from another learner's farm.
 * - stealth = false ("Để lại dấu vết"): thief gets 100% Gems, owner sees thief's UID + name.
 * - stealth = true  ("Xóa dấu vết"): thief loses 50% Gems (gets 50%), owner sees anonymous entry only.
 */
export async function stealRipeSunflowerPlotTx(params: {
  thiefUid: string;
  thiefName: string;
  ownerUid: string;
  plotIndex: number;
  stealth: boolean;
  fallbackThiefHangar: PilotHangarState;
}): Promise<{
  ok: boolean;
  reason?: string;
  gainedGems: number;
  gainedExp: number;
  fullRewardGems: number;
  lostToStealthGems: number;
  levelId?: LearnerCEFRLevel;
  stealth: boolean;
  thiefHangar: PilotHangarState;
  ownerFarm?: PilotFarmState;
}> {
  const { thiefUid, thiefName, ownerUid, plotIndex, stealth, fallbackThiefHangar } = params;
  const safeFallbackHangar = normalizeHangarState(fallbackThiefHangar);

  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== thiefUid) {
    return {
      ok: false,
      reason: 'Vui lòng đăng nhập và xác minh email để thu hoạch nông trại của người khác.',
      gainedGems: 0,
      gainedExp: 0,
      fullRewardGems: 0,
      lostToStealthGems: 0,
      stealth,
      thiefHangar: safeFallbackHangar,
    };
  }

  if (!ownerUid || thiefUid === ownerUid) {
    return {
      ok: false,
      reason: 'Bạn không thể trộm nông trại của chính mình.',
      gainedGems: 0,
      gainedExp: 0,
      fullRewardGems: 0,
      lostToStealthGems: 0,
      stealth,
      thiefHangar: safeFallbackHangar,
    };
  }

  const safePlotIndex = Math.floor(plotIndex);
  if (!Number.isFinite(safePlotIndex) || safePlotIndex < 0 || safePlotIndex >= FARM_PLOT_COUNT) {
    return {
      ok: false,
      reason: 'Ô đất không hợp lệ.',
      gainedGems: 0,
      gainedExp: 0,
      fullRewardGems: 0,
      lostToStealthGems: 0,
      stealth,
      thiefHangar: safeFallbackHangar,
    };
  }

  const cleanThiefName =
    thiefName.trim().slice(0, 100) || auth.currentUser.displayName?.trim().slice(0, 100) || 'Phi công';
  const ownerFarmRef = doc(db, 'pilot_farms', ownerUid);
  const thiefHangarRef = doc(db, 'pilot_hangar', thiefUid);
  const ownerFarmPath = `pilot_farms/${ownerUid}`;
  const thiefHangarPath = `pilot_hangar/${thiefUid}`;

  const computeStealPlan = (
    existingOwnerFarmRaw: Partial<PilotFarmDoc> | null,
    existingThiefHangarRaw: Partial<PilotHangarDoc> | null
  ) => {
    const baseThiefHangar = existingThiefHangarRaw
      ? normalizeHangarState(existingThiefHangarRaw)
      : safeFallbackHangar;

    if (!existingOwnerFarmRaw) {
      return {
        ok: false as const,
        reason: 'Người chơi này chưa gieo hạt hướng dương nào.',
        gainedGems: 0,
        gainedExp: 0,
        fullRewardGems: 0,
        lostToStealthGems: 0,
        stealth,
        thiefHangar: baseThiefHangar,
      };
    }

    const ownerFarm = normalizePilotFarmState(existingOwnerFarmRaw);
    const rawPlots = Array.isArray(existingOwnerFarmRaw.plots) ? existingOwnerFarmRaw.plots : [];
    const targetPlot = ownerFarm.plots.find((p) => p.plotIndex === safePlotIndex);
    if (!targetPlot) {
      return {
        ok: false as const,
        reason: 'Ô đất này đã được thu hoạch hoặc đang trống.',
        gainedGems: 0,
        gainedExp: 0,
        fullRewardGems: 0,
        lostToStealthGems: 0,
        stealth,
        thiefHangar: baseThiefHangar,
        ownerFarm,
      };
    }

    const elapsedMs = Math.max(0, Date.now() - targetPlot.plantedAtMs);
    if (elapsedMs < FARM_MATURE_MS) {
      return {
        ok: false as const,
        reason: 'Cây ở ô này chưa đủ 24 giờ để chín, bạn chưa thể thu hoạch trộm.',
        gainedGems: 0,
        gainedExp: 0,
        fullRewardGems: 0,
        lostToStealthGems: 0,
        levelId: targetPlot.levelId,
        stealth,
        thiefHangar: baseThiefHangar,
        ownerFarm,
      };
    }

    if (elapsedMs >= FARM_WITHERED_MS) {
      return {
        ok: false as const,
        reason: 'Cây đã quá 72 giờ và bị héo chết (0 Ngọc), không thể thu hoạch.',
        gainedGems: 0,
        gainedExp: 0,
        fullRewardGems: 0,
        lostToStealthGems: 0,
        levelId: targetPlot.levelId,
        stealth,
        thiefHangar: baseThiefHangar,
        ownerFarm,
      };
    }

    const seed = SUNFLOWER_SEED_BY_LEVEL[targetPlot.levelId];
    const isPeak = elapsedMs < FARM_DEGRADED_MS;
    const fullRewardGems = isPeak ? seed.harvest2xGems : seed.harvest1xGems;
    const fullRewardExp = isPeak ? seed.harvest2xExp : seed.harvest1xExp;
    const thiefGainedGems = stealth ? Math.floor(fullRewardGems / 2) : fullRewardGems;
    const thiefGainedExp = stealth ? Math.floor(fullRewardExp / 2) : fullRewardExp;
    const lostToStealthGems = fullRewardGems - thiefGainedGems;
    const nowMs = Date.now();
    const eventId = `theft_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

    const theftEvent: FarmTheftEventDoc = {
      eventId,
      thiefUid: stealth ? 'anonymous' : thiefUid,
      thiefName: stealth ? ANONYMOUS_FARM_THIEF_NAME : cleanThiefName,
      plotIndex: safePlotIndex,
      levelId: targetPlot.levelId,
      fullRewardGems,
      thiefGainedGems,
      stealth,
      stolenAtMs: nowMs,
    };

    // Remove strictly 1 matching raw plot entry so incoming().plots.size() == existing().plots.size() - 1 always holds
    const targetRawIdx = rawPlots.findIndex(
      (p) =>
        p && typeof p === 'object' && Math.floor(Number((p as FarmPlotDoc).plotIndex)) === safePlotIndex
    );
    if (targetRawIdx < 0) {
      return {
        ok: false as const,
        reason: 'Ô đất này đã được thu hoạch hoặc đang trống.',
        gainedGems: 0,
        gainedExp: 0,
        fullRewardGems: 0,
        lostToStealthGems: 0,
        stealth,
        thiefHangar: baseThiefHangar,
        ownerFarm,
      };
    }
    const nextRawPlots = [...rawPlots.slice(0, targetRawIdx), ...rawPlots.slice(targetRawIdx + 1)];
    const existingRawThefts = Array.isArray(existingOwnerFarmRaw.recentThefts)
      ? existingOwnerFarmRaw.recentThefts
      : [];
    const nextRawThefts = [serializeTheftEvent(theftEvent), ...existingRawThefts].slice(
      0,
      MAX_FARM_THEFT_LOGS
    );

    const nextOwnerFarm = normalizePilotFarmState({
      ...ownerFarm,
      plots: ownerFarm.plots.filter((p) => p.plotIndex !== safePlotIndex),
      recentThefts: [theftEvent, ...ownerFarm.recentThefts].slice(0, MAX_FARM_THEFT_LOGS),
    });

    const nextThiefHangar: PilotHangarState = preserveExistingHangarMonotonicFields(
      existingThiefHangarRaw,
      {
        ...baseThiefHangar,
        bonusGems: Math.min(100000000, baseThiefHangar.bonusGems + thiefGainedGems),
        bonusExp: Math.min(100000000, (baseThiefHangar.bonusExp ?? 0) + thiefGainedExp),
      }
    );

    return {
      ok: true as const,
      gainedGems: thiefGainedGems,
      gainedExp: thiefGainedExp,
      fullRewardGems,
      lostToStealthGems,
      levelId: targetPlot.levelId,
      stealth,
      thiefHangar: nextThiefHangar,
      ownerFarm: nextOwnerFarm,
      nextRawPlots,
      nextRawThefts,
    };
  };

  const runTx = async () => {
    return runTransaction(db, async (tx) => {
      const ownerFarmSnap = await tx.get(ownerFarmRef);
      const thiefHangarSnap = await tx.get(thiefHangarRef);

      const existingOwnerFarmRaw = ownerFarmSnap.exists()
        ? (ownerFarmSnap.data() as Partial<PilotFarmDoc>)
        : null;
      const existingThiefHangarRaw = thiefHangarSnap.exists()
        ? (thiefHangarSnap.data() as Partial<PilotHangarDoc>)
        : null;

      const plan = computeStealPlan(existingOwnerFarmRaw, existingThiefHangarRaw);
      if (!plan.ok) {
        return {
          ok: false,
          reason: plan.reason,
          gainedGems: 0,
          gainedExp: 0,
          fullRewardGems: 0,
          lostToStealthGems: 0,
          levelId: plan.levelId,
          stealth,
          thiefHangar: plan.thiefHangar,
          ownerFarm: plan.ownerFarm,
        };
      }

      tx.update(ownerFarmRef, {
        plots: plan.nextRawPlots,
        recentThefts: plan.nextRawThefts,
        updatedAt: serverTimestamp(),
      });
      tx.set(thiefHangarRef, buildCleanPilotHangarPayload(thiefUid, plan.thiefHangar));

      return {
        ok: true,
        gainedGems: plan.gainedGems,
        gainedExp: plan.gainedExp,
        fullRewardGems: plan.fullRewardGems,
        lostToStealthGems: plan.lostToStealthGems,
        levelId: plan.levelId,
        stealth,
        thiefHangar: plan.thiefHangar,
        ownerFarm: plan.ownerFarm,
      };
    });
  };

  let lastFailedPath = ownerFarmPath;

  const executeSequentialServerFallback = async () => {
    const [serverFarm, serverHangar] = await Promise.all([
      readServerDocSafe<PilotFarmDoc>(ownerFarmRef),
      readServerDocSafe<PilotHangarDoc>(thiefHangarRef),
    ]);

    let activePlan = computeStealPlan(serverFarm.raw, serverHangar.raw);
    if (!activePlan.ok) {
      return {
        ok: false,
        reason: activePlan.reason,
        gainedGems: 0,
        gainedExp: 0,
        fullRewardGems: 0,
        lostToStealthGems: 0,
        levelId: activePlan.levelId,
        stealth,
        thiefHangar: activePlan.thiefHangar,
        ownerFarm: activePlan.ownerFarm,
      };
    }

    // Step 1: Update owner farm FIRST via single-doc updateDoc so thief never receives Gems if farm update fails
    lastFailedPath = ownerFarmPath;
    try {
      await updateDocWithAuthRetry(ownerFarmRef, {
        plots: activePlan.nextRawPlots,
        recentThefts: activePlan.nextRawThefts,
        updatedAt: serverTimestamp(),
      });
    } catch (updateErr) {
      if (isFirestoreQuotaError(updateErr)) {
        throw updateErr;
      }
      // If farm changed concurrently (e.g. another thief harvested a different plot or this plot), re-check once
      if (isPermissionError(updateErr) || isRecoverableTxError(updateErr)) {
        const freshFarm = await readServerDocSafe<PilotFarmDoc>(ownerFarmRef);
        const recheckedPlan = computeStealPlan(freshFarm.raw, serverHangar.raw);
        if (!recheckedPlan.ok) {
          return {
            ok: false,
            reason: recheckedPlan.reason,
            gainedGems: 0,
            gainedExp: 0,
            fullRewardGems: 0,
            lostToStealthGems: 0,
            levelId: recheckedPlan.levelId,
            stealth,
            thiefHangar: recheckedPlan.thiefHangar,
            ownerFarm: recheckedPlan.ownerFarm,
          };
        }
        activePlan = recheckedPlan;
        await updateDocWithAuthRetry(ownerFarmRef, {
          plots: activePlan.nextRawPlots,
          recentThefts: activePlan.nextRawThefts,
          updatedAt: serverTimestamp(),
        });
      } else {
        throw updateErr;
      }
    }

    // Step 2: Credit thief's Gems & EXP on pilot_hangar/{thiefUid}
    lastFailedPath = thiefHangarPath;
    const latestHangar = await readServerDocSafe<PilotHangarDoc>(thiefHangarRef);
    const authoritativeBaseHangar = latestHangar.raw
      ? normalizeHangarState(latestHangar.raw)
      : serverHangar.raw
        ? normalizeHangarState(serverHangar.raw)
        : safeFallbackHangar;
    const authoritativeNextHangar = preserveExistingHangarMonotonicFields(
      latestHangar.raw ?? serverHangar.raw,
      {
        ...authoritativeBaseHangar,
        bonusGems: Math.min(100000000, authoritativeBaseHangar.bonusGems + activePlan.gainedGems),
        bonusExp: Math.min(100000000, (authoritativeBaseHangar.bonusExp ?? 0) + activePlan.gainedExp),
      }
    );

    await setDocWithAuthRetry(
      thiefHangarRef,
      buildCleanPilotHangarPayload(thiefUid, authoritativeNextHangar)
    );

    return {
      ok: true,
      gainedGems: activePlan.gainedGems,
      gainedExp: activePlan.gainedExp,
      fullRewardGems: activePlan.fullRewardGems,
      lostToStealthGems: activePlan.lostToStealthGems,
      levelId: activePlan.levelId,
      stealth,
      thiefHangar: authoritativeNextHangar,
      ownerFarm: activePlan.ownerFarm,
    };
  };

  try {
    return await runTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    if (isPermissionError(error) && auth.currentUser) {
      try {
        await refreshAuthTokenIfPossible();
        return await runTx();
      } catch (retryErr) {
        if (isFirestoreQuotaError(retryErr)) {
          throw retryErr;
        }
        if (isPermissionError(retryErr) || isRecoverableTxError(retryErr)) {
          try {
            return await executeSequentialServerFallback();
          } catch (fallbackErr) {
            if (isFirestoreQuotaError(fallbackErr)) {
              throw fallbackErr;
            }
            handleFirestoreError(fallbackErr, OperationType.WRITE, lastFailedPath);
          }
        }
        handleFirestoreError(retryErr, OperationType.WRITE, ownerFarmPath);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeSequentialServerFallback();
      } catch (fallbackErr) {
        if (isFirestoreQuotaError(fallbackErr)) {
          throw fallbackErr;
        }
        handleFirestoreError(fallbackErr, OperationType.WRITE, lastFailedPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, ownerFarmPath);
  }
}

/**
 * Clears recent theft trace alerts on the owner's own farm document.
 */
export async function clearFarmTheftHistoryTx(params: {
  uid: string;
  fallbackFarm: PilotFarmState;
}): Promise<{ ok: boolean; farm: PilotFarmState }> {
  const { uid, fallbackFarm } = params;
  const safeFallbackFarm = normalizePilotFarmState(fallbackFarm);

  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== uid) {
    return { ok: false, farm: safeFallbackFarm };
  }

  const farmRef = doc(db, 'pilot_farms', uid);
  const farmPath = `pilot_farms/${uid}`;

  try {
    const serverFarm = await readServerDocSafe<PilotFarmDoc>(farmRef);
    const baseFarm = serverFarm.raw ? normalizePilotFarmState(serverFarm.raw) : safeFallbackFarm;
    const nextFarm = normalizePilotFarmState({
      ...baseFarm,
      recentThefts: [],
    });
    if (serverFarm.exists) {
      await setDocWithAuthRetry(farmRef, buildCleanPilotFarmPayload(uid, nextFarm));
    }
    return { ok: true, farm: nextFarm };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, farmPath);
  }
}
