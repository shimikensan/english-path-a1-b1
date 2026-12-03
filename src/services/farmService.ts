import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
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
  DEFAULT_PILOT_FARM_STATE,
  FARM_DEGRADED_MS,
  FARM_MATURE_MS,
  FARM_PLOT_COUNT,
  FARM_WITHERED_MS,
  normalizePilotFarmState,
  SUNFLOWER_SEED_BY_LEVEL,
} from '../data/sunflowerFarm';
import type {
  FarmPlotDoc,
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
    updatedAt: serverTimestamp(),
  };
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
 * Atomically deducts seed cost from pilot_hangar/{uid} and plants a Sunflower seed
 * on an empty plot inside pilot_farms/{uid}.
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
  const safeFallbackHangar = normalizeHangarState(fallbackHangar);
  const safeFallbackFarm = normalizePilotFarmState(fallbackFarm);

  const runTx = async () => {
    return runTransaction(db, async (tx) => {
      const [hangarSnap, farmSnap] = await Promise.all([tx.get(hangarRef), tx.get(farmRef)]);
      const existingHangarRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const existingFarmRaw = farmSnap.exists()
        ? (farmSnap.data() as Partial<PilotFarmDoc>)
        : null;

      const baseHangar = existingHangarRaw
        ? normalizeHangarState(existingHangarRaw)
        : safeFallbackHangar;
      const baseFarm = existingFarmRaw
        ? normalizePilotFarmState(existingFarmRaw)
        : safeFallbackFarm;

      if (baseFarm.plots.some((p) => p.plotIndex === safePlotIndex)) {
        return {
          ok: false,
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

      tx.set(hangarRef, buildCleanPilotHangarPayload(uid, nextHangar));
      tx.set(farmRef, buildCleanPilotFarmPayload(uid, nextFarm));

      return {
        ok: true,
        hangar: nextHangar,
        farm: nextFarm,
      };
    });
  };

  try {
    return await runTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    const code = (error as { code?: string } | null)?.code;
    if (
      auth.currentUser &&
      (code === 'permission-denied' || code === 'aborted' || code === 'failed-precondition')
    ) {
      try {
        await auth.currentUser.reload().catch(() => undefined);
        await auth.currentUser.getIdToken(true);
        return await runTx();
      } catch (retryErr) {
        handleFirestoreError(retryErr, OperationType.WRITE, farmPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, farmPath);
  }
}

/**
 * Atomically harvests a mature sunflower (>=24h and <72h) after the learner
 * passes the level-scoped vocabulary meaning check, crediting 2x Gems (24h..48h)
 * or 1x Gems (48h..72h) into pilot_hangar/{uid}.bonusGems.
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
      multiplier: 0,
      hangar: fallbackHangar,
      farm: fallbackFarm,
    };
  }

  const safePlotIndex = Math.floor(plotIndex);
  const hangarRef = doc(db, 'pilot_hangar', uid);
  const farmRef = doc(db, 'pilot_farms', uid);
  const farmPath = `pilot_farms/${uid}`;
  const safeFallbackHangar = normalizeHangarState(fallbackHangar);
  const safeFallbackFarm = normalizePilotFarmState(fallbackFarm);

  const runTx = async () => {
    return runTransaction(db, async (tx) => {
      const [hangarSnap, farmSnap] = await Promise.all([tx.get(hangarRef), tx.get(farmRef)]);
      const existingHangarRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const existingFarmRaw = farmSnap.exists()
        ? (farmSnap.data() as Partial<PilotFarmDoc>)
        : null;

      const baseHangar = existingHangarRaw
        ? normalizeHangarState(existingHangarRaw)
        : safeFallbackHangar;
      const baseFarm = existingFarmRaw
        ? normalizePilotFarmState(existingFarmRaw)
        : safeFallbackFarm;

      const targetPlot = baseFarm.plots.find((p) => p.plotIndex === safePlotIndex);
      if (!targetPlot) {
        return {
          ok: false,
          reason: 'Ô đất này đã được thu hoạch hoặc đang trống.',
          rewardGems: 0,
          multiplier: 0 as const,
          hangar: baseHangar,
          farm: baseFarm,
        };
      }

      const elapsedMs = Math.max(0, Date.now() - targetPlot.plantedAtMs);
      if (elapsedMs < FARM_MATURE_MS) {
        return {
          ok: false,
          reason: 'Hoa hướng dương chưa đủ 24 giờ để thu hoạch.',
          rewardGems: 0,
          multiplier: 0 as const,
          levelId: targetPlot.levelId,
          hangar: baseHangar,
          farm: baseFarm,
        };
      }

      if (elapsedMs >= FARM_WITHERED_MS) {
        return {
          ok: false,
          reason: 'Cây đã quá 72 giờ và bị héo chết, không thể thu hoạch nữa.',
          rewardGems: 0,
          multiplier: 0 as const,
          levelId: targetPlot.levelId,
          hangar: baseHangar,
          farm: baseFarm,
        };
      }

      const seed = SUNFLOWER_SEED_BY_LEVEL[targetPlot.levelId];
      const multiplier: 2 | 1 = elapsedMs < FARM_DEGRADED_MS ? 2 : 1;
      const rewardGems = multiplier === 2 ? seed.harvest2xGems : seed.harvest1xGems;

      const nextHangar: PilotHangarState = preserveExistingHangarMonotonicFields(existingHangarRaw, {
        ...baseHangar,
        bonusGems: Math.min(100000000, baseHangar.bonusGems + rewardGems),
      });

      const nextFarm = normalizePilotFarmState({
        ...baseFarm,
        plots: baseFarm.plots.filter((p) => p.plotIndex !== safePlotIndex),
        totalHarvested: Math.min(1000000, baseFarm.totalHarvested + 1),
        totalGemsEarned: Math.min(100000000, baseFarm.totalGemsEarned + rewardGems),
      });

      tx.set(hangarRef, buildCleanPilotHangarPayload(uid, nextHangar));
      tx.set(farmRef, buildCleanPilotFarmPayload(uid, nextFarm));

      return {
        ok: true,
        rewardGems,
        multiplier,
        levelId: targetPlot.levelId,
        hangar: nextHangar,
        farm: nextFarm,
      };
    });
  };

  try {
    return await runTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    const code = (error as { code?: string } | null)?.code;
    if (
      auth.currentUser &&
      (code === 'permission-denied' || code === 'aborted' || code === 'failed-precondition')
    ) {
      try {
        await auth.currentUser.reload().catch(() => undefined);
        await auth.currentUser.getIdToken(true);
        return await runTx();
      } catch (retryErr) {
        handleFirestoreError(retryErr, OperationType.WRITE, farmPath);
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

  const runTx = async () => {
    return runTransaction(db, async (tx) => {
      const farmSnap = await tx.get(farmRef);
      const existingFarmRaw = farmSnap.exists()
        ? (farmSnap.data() as Partial<PilotFarmDoc>)
        : null;
      const baseFarm = existingFarmRaw
        ? normalizePilotFarmState(existingFarmRaw)
        : safeFallbackFarm;

      const targetPlot = baseFarm.plots.find((p) => p.plotIndex === safePlotIndex);
      if (!targetPlot) {
        return { ok: true, farm: baseFarm };
      }

      const elapsedMs = Math.max(0, Date.now() - targetPlot.plantedAtMs);
      if (elapsedMs < FARM_WITHERED_MS) {
        return {
          ok: false,
          reason: 'Cây vẫn còn sống, bạn chỉ có thể dọn bỏ cây đã héo chết sau 72 giờ.',
          farm: baseFarm,
        };
      }

      const nextFarm = normalizePilotFarmState({
        ...baseFarm,
        plots: baseFarm.plots.filter((p) => p.plotIndex !== safePlotIndex),
        totalWitheredCleared: Math.min(1000000, baseFarm.totalWitheredCleared + 1),
      });

      tx.set(farmRef, buildCleanPilotFarmPayload(uid, nextFarm));
      return { ok: true, farm: nextFarm };
    });
  };

  try {
    return await runTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    const code = (error as { code?: string } | null)?.code;
    if (
      auth.currentUser &&
      (code === 'permission-denied' || code === 'aborted' || code === 'failed-precondition')
    ) {
      try {
        await auth.currentUser.reload().catch(() => undefined);
        await auth.currentUser.getIdToken(true);
        return await runTx();
      } catch (retryErr) {
        handleFirestoreError(retryErr, OperationType.WRITE, farmPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, farmPath);
  }
}
