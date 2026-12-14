import type {
  FarmPlotDoc,
  FarmTheftEventDoc,
  LearnerCEFRLevel,
  LessonDoc,
  PilotFarmState,
  VocabularyItem,
} from '../types';

export const FARM_PLOT_COUNT = 12;
export const MAX_FARM_THEFT_LOGS = 20;
export const ANONYMOUS_FARM_THIEF_NAME = 'Phi công ẩn danh';

export const FARM_HOUR_MS = 60 * 60 * 1000;
export const FARM_MATURE_MS = 24 * FARM_HOUR_MS; // 24h -> ready to harvest at 2x
export const FARM_DEGRADED_MS = 48 * FARM_HOUR_MS; // 48h -> harvest drops to 1x (seed cost)
export const FARM_WITHERED_MS = 72 * FARM_HOUR_MS; // 72h -> withered, cannot harvest

export type FarmPlotStage = 'empty' | 'growing' | 'harvest_2x' | 'harvest_1x' | 'withered';

export interface SunflowerSeedConfig {
  levelId: LearnerCEFRLevel;
  nameVi: string;
  varietyVi: string;
  seedCostGems: number;
  harvest2xGems: number;
  harvest1xGems: number;
  harvest2xExp: number;
  harvest1xExp: number;
  accentHex: string;
  petalHex: string;
  petalTipHex: string;
  ribbonHex: string;
  badgeTextClass: string;
  borderActiveClass: string;
}

export const SUNFLOWER_SEED_CATALOG: readonly SunflowerSeedConfig[] = [
  {
    levelId: 'A1',
    nameVi: 'Hướng dương A1',
    varietyVi: 'Mầm Tiên Phong',
    seedCostGems: 50,
    harvest2xGems: 100,
    harvest1xGems: 50,
    harvest2xExp: 25,
    harvest1xExp: 15,
    accentHex: '#38BDF8',
    petalHex: '#FACC15',
    petalTipHex: '#FDE047',
    ribbonHex: '#0284C7',
    badgeTextClass: 'text-sky-300',
    borderActiveClass: 'border-sky-400 bg-sky-500/15',
  },
  {
    levelId: 'A2',
    nameVi: 'Hướng dương A2',
    varietyVi: 'Nắng Sơ Cấp',
    seedCostGems: 100,
    harvest2xGems: 200,
    harvest1xGems: 100,
    harvest2xExp: 40,
    harvest1xExp: 20,
    accentHex: '#FF8524',
    petalHex: '#F59E0B',
    petalTipHex: '#FCD34D',
    ribbonHex: '#EA580C',
    badgeTextClass: 'text-orange-300',
    borderActiveClass: 'border-orange-400 bg-orange-500/15',
  },
  {
    levelId: 'B1',
    nameVi: 'Hướng dương B1',
    varietyVi: 'Vàng Cơ Trưởng',
    seedCostGems: 150,
    harvest2xGems: 300,
    harvest1xGems: 150,
    harvest2xExp: 60,
    harvest1xExp: 30,
    accentHex: '#34D399',
    petalHex: '#FBBF24',
    petalTipHex: '#FEF08A',
    ribbonHex: '#059669',
    badgeTextClass: 'text-emerald-300',
    borderActiveClass: 'border-emerald-400 bg-emerald-500/15',
  },
  {
    levelId: 'B2',
    nameVi: 'Hướng dương B2',
    varietyVi: 'Hoàng Kim Bậc Thầy',
    seedCostGems: 200,
    harvest2xGems: 400,
    harvest1xGems: 200,
    harvest2xExp: 80,
    harvest1xExp: 40,
    accentHex: '#A78BFA',
    petalHex: '#F59E0B',
    petalTipHex: '#FDE68A',
    ribbonHex: '#7C3AED',
    badgeTextClass: 'text-violet-300',
    borderActiveClass: 'border-violet-400 bg-violet-500/15',
  },
  {
    levelId: 'C1',
    nameVi: 'Hướng dương C1',
    varietyVi: 'Thái Dương Huyền Thoại',
    seedCostGems: 250,
    harvest2xGems: 500,
    harvest1xGems: 250,
    harvest2xExp: 100,
    harvest1xExp: 50,
    accentHex: '#FDE047',
    petalHex: '#FB923C',
    petalTipHex: '#FEF9C3',
    ribbonHex: '#D97706',
    badgeTextClass: 'text-amber-300',
    borderActiveClass: 'border-amber-400 bg-amber-500/15',
  },
] as const;

export const SUNFLOWER_SEED_BY_LEVEL: Record<LearnerCEFRLevel, SunflowerSeedConfig> =
  Object.fromEntries(SUNFLOWER_SEED_CATALOG.map((s) => [s.levelId, s])) as Record<
    LearnerCEFRLevel,
    SunflowerSeedConfig
  >;

export const VALID_FARM_LEVELS: readonly LearnerCEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export function isValidFarmLevel(value: unknown): value is LearnerCEFRLevel {
  return typeof value === 'string' && (VALID_FARM_LEVELS as readonly string[]).includes(value);
}

export const DEFAULT_PILOT_FARM_STATE: PilotFarmState = {
  plots: [],
  totalPlanted: 0,
  totalHarvested: 0,
  totalWitheredCleared: 0,
  totalGemsSpent: 0,
  totalGemsEarned: 0,
  recentThefts: [],
};

export function normalizePilotFarmState(raw: unknown): PilotFarmState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PILOT_FARM_STATE, plots: [], recentThefts: [] };
  }
  const obj = raw as Partial<PilotFarmState>;
  const rawPlots = Array.isArray(obj.plots) ? obj.plots : [];
  const seenIndex = new Set<number>();
  const plots: FarmPlotDoc[] = [];

  for (const item of rawPlots) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<FarmPlotDoc>;
    const plotIndex = Math.floor(Number(rec.plotIndex));
    if (!Number.isFinite(plotIndex) || plotIndex < 0 || plotIndex >= FARM_PLOT_COUNT) continue;
    if (seenIndex.has(plotIndex)) continue;
    if (!isValidFarmLevel(rec.levelId)) continue;
    const plantedAtMs = Math.floor(Number(rec.plantedAtMs));
    if (!Number.isFinite(plantedAtMs) || plantedAtMs <= 0) continue;

    const canonicalSeed = SUNFLOWER_SEED_BY_LEVEL[rec.levelId];
    seenIndex.add(plotIndex);
    plots.push({
      plotIndex,
      levelId: rec.levelId,
      seedCostGems: canonicalSeed.seedCostGems,
      plantedAtMs,
    });
  }

  plots.sort((a, b) => a.plotIndex - b.plotIndex);

  const rawThefts = Array.isArray(obj.recentThefts) ? obj.recentThefts : [];
  const seenEventIds = new Set<string>();
  const recentThefts: FarmTheftEventDoc[] = [];

  for (const item of rawThefts) {
    if (!item || typeof item !== 'object') continue;
    const ev = item as Partial<FarmTheftEventDoc>;
    const eventId = typeof ev.eventId === 'string' ? ev.eventId.trim() : '';
    if (!eventId || seenEventIds.has(eventId)) continue;
    if (!isValidFarmLevel(ev.levelId)) continue;
    const plotIndex = Math.floor(Number(ev.plotIndex));
    if (!Number.isFinite(plotIndex) || plotIndex < 0 || plotIndex >= FARM_PLOT_COUNT) continue;
    const stealth = Boolean(ev.stealth);
    const seed = SUNFLOWER_SEED_BY_LEVEL[ev.levelId];
    const fullRewardRaw = Math.floor(Number(ev.fullRewardGems));
    const fullRewardGems =
      fullRewardRaw === seed.harvest2xGems || fullRewardRaw === seed.harvest1xGems
        ? fullRewardRaw
        : seed.harvest2xGems;
    const thiefGainedGems = stealth ? Math.floor(fullRewardGems / 2) : fullRewardGems;
    const stolenAtMs = Math.floor(Number(ev.stolenAtMs));
    if (!Number.isFinite(stolenAtMs) || stolenAtMs <= 0) continue;

    const thiefUid = stealth
      ? 'anonymous'
      : typeof ev.thiefUid === 'string' && ev.thiefUid.trim().length > 0
        ? ev.thiefUid.trim().slice(0, 128)
        : 'anonymous';
    const thiefName = stealth
      ? ANONYMOUS_FARM_THIEF_NAME
      : typeof ev.thiefName === 'string' && ev.thiefName.trim().length > 0
        ? ev.thiefName.trim().slice(0, 100)
        : 'Phi công';

    seenEventIds.add(eventId);
    recentThefts.push({
      eventId: eventId.slice(0, 128),
      thiefUid,
      thiefName,
      plotIndex,
      levelId: ev.levelId,
      fullRewardGems,
      thiefGainedGems,
      stealth,
      stolenAtMs,
    });
  }

  recentThefts.sort((a, b) => b.stolenAtMs - a.stolenAtMs);

  return {
    plots: plots.slice(0, FARM_PLOT_COUNT),
    totalPlanted: Math.max(0, Math.min(1000000, Math.floor(Number(obj.totalPlanted ?? 0) || 0))),
    totalHarvested: Math.max(0, Math.min(1000000, Math.floor(Number(obj.totalHarvested ?? 0) || 0))),
    totalWitheredCleared: Math.max(
      0,
      Math.min(1000000, Math.floor(Number(obj.totalWitheredCleared ?? 0) || 0))
    ),
    totalGemsSpent: Math.max(
      0,
      Math.min(100000000, Math.floor(Number(obj.totalGemsSpent ?? 0) || 0))
    ),
    totalGemsEarned: Math.max(
      0,
      Math.min(100000000, Math.floor(Number(obj.totalGemsEarned ?? 0) || 0))
    ),
    recentThefts: recentThefts.slice(0, MAX_FARM_THEFT_LOGS),
  };
}

export interface EvaluatedFarmPlot {
  plotIndex: number;
  plot: FarmPlotDoc | null;
  stage: FarmPlotStage;
  elapsedMs: number;
  /** 0..1 progress toward 24h maturity */
  growthProgress: number;
  /** Current harvestable value in Gems (0 if growing/empty/withered) */
  harvestValueGems: number;
  /** Current harvestable Experience Points (0 if growing/empty/withered) */
  harvestValueExp: number;
  /** Time remaining until the next stage transition in ms */
  msToNextStage: number;
  nextStageLabelVi: string;
  stageLabelVi: string;
}

export function evaluateFarmPlot(
  plotIndex: number,
  plot: FarmPlotDoc | null,
  nowMs: number = Date.now()
): EvaluatedFarmPlot {
  if (!plot) {
    return {
      plotIndex,
      plot: null,
      stage: 'empty',
      elapsedMs: 0,
      growthProgress: 0,
      harvestValueGems: 0,
      harvestValueExp: 0,
      msToNextStage: 0,
      nextStageLabelVi: 'Sẵn sàng gieo hạt',
      stageLabelVi: 'Đất trống',
    };
  }

  const seed = SUNFLOWER_SEED_BY_LEVEL[plot.levelId];
  const elapsedMs = Math.max(0, nowMs - plot.plantedAtMs);

  if (elapsedMs < FARM_MATURE_MS) {
    return {
      plotIndex,
      plot,
      stage: 'growing',
      elapsedMs,
      growthProgress: Math.min(1, elapsedMs / FARM_MATURE_MS),
      harvestValueGems: 0,
      harvestValueExp: 0,
      msToNextStage: FARM_MATURE_MS - elapsedMs,
      nextStageLabelVi: `Thu hoạch x2 (+${seed.harvest2xGems} Ngọc · +${seed.harvest2xExp} Exp)`,
      stageLabelVi: 'Đang lớn',
    };
  }

  if (elapsedMs < FARM_DEGRADED_MS) {
    return {
      plotIndex,
      plot,
      stage: 'harvest_2x',
      elapsedMs,
      growthProgress: 1,
      harvestValueGems: seed.harvest2xGems,
      harvestValueExp: seed.harvest2xExp,
      msToNextStage: FARM_DEGRADED_MS - elapsedMs,
      nextStageLabelVi: `Giảm về hoàn vốn (${seed.harvest1xGems} Ngọc · +${seed.harvest1xExp} Exp)`,
      stageLabelVi: 'Chín vàng · Thu x2',
    };
  }

  if (elapsedMs < FARM_WITHERED_MS) {
    return {
      plotIndex,
      plot,
      stage: 'harvest_1x',
      elapsedMs,
      growthProgress: 1,
      harvestValueGems: seed.harvest1xGems,
      harvestValueExp: seed.harvest1xExp,
      msToNextStage: FARM_WITHERED_MS - elapsedMs,
      nextStageLabelVi: 'Héo chết (0 Ngọc)',
      stageLabelVi: 'Quá lứa · Hoàn vốn 1x',
    };
  }

  return {
    plotIndex,
    plot,
    stage: 'withered',
    elapsedMs,
    growthProgress: 1,
    harvestValueGems: 0,
    harvestValueExp: 0,
    msToNextStage: 0,
    nextStageLabelVi: 'Cần dọn đất trồng lại',
    stageLabelVi: 'Đã héo chết',
  };
}

export function formatFarmCountdown(ms: number): string {
  const safeSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export interface FarmHarvestQuizQuestion {
  vocab: VocabularyItem;
  levelId: LearnerCEFRLevel;
  options: [string, string, string, string];
  correctIndex: number;
}

/**
 * Builds a single vocabulary meaning quiz strictly matching the seed's CEFR level
 * (A1, A2, B1, B2, or C1), pulling 3 distinct Vietnamese meaning distractors.
 */
export function buildFarmHarvestQuizQuestion(
  lessons: LessonDoc[],
  levelId: LearnerCEFRLevel,
  excludeWordIds: ReadonlySet<string> = new Set()
): FarmHarvestQuizQuestion | null {
  const levelVocab: VocabularyItem[] = [];
  const allVocab: VocabularyItem[] = [];

  for (const lesson of lessons) {
    if (lesson.isPublished === false) continue;
    for (const item of lesson.vocabulary || []) {
      if (!item?.word || !item?.meaningVi) continue;
      allVocab.push(item);
      if (lesson.levelId === levelId) {
        levelVocab.push(item);
      }
    }
  }

  const pool = levelVocab.length > 0 ? levelVocab : allVocab;
  if (pool.length === 0) return null;

  const freshPool = pool.filter((v) => !excludeWordIds.has(v.id));
  const targetPool = freshPool.length > 0 ? freshPool : pool;
  const target = targetPool[Math.floor(Math.random() * targetPool.length)];

  const targetMeaningNorm = target.meaningVi.trim().toLowerCase();
  const distractorPool = [
    ...levelVocab.filter((v) => v.meaningVi.trim().toLowerCase() !== targetMeaningNorm),
    ...allVocab.filter((v) => v.meaningVi.trim().toLowerCase() !== targetMeaningNorm),
  ];

  // Deduplicate distractors by normalized meaning
  const uniqueDistractors: string[] = [];
  const seenMeanings = new Set<string>([targetMeaningNorm]);
  for (const item of distractorPool) {
    const norm = item.meaningVi.trim().toLowerCase();
    if (seenMeanings.has(norm)) continue;
    seenMeanings.add(norm);
    uniqueDistractors.push(item.meaningVi.trim());
  }

  // Shuffle distractors using Fisher-Yates
  for (let i = uniqueDistractors.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [uniqueDistractors[i], uniqueDistractors[j]] = [uniqueDistractors[j], uniqueDistractors[i]];
  }

  const fallbackMeanings = [
    'Sự khởi hành đúng giờ',
    'Kế hoạch phát triển lâu dài',
    'Thói quen sinh hoạt hàng ngày',
    'Cuộc trò chuyện thân mật',
  ];
  while (uniqueDistractors.length < 3) {
    const fb = fallbackMeanings.find((m) => !seenMeanings.has(m.toLowerCase()));
    if (!fb) break;
    seenMeanings.add(fb.toLowerCase());
    uniqueDistractors.push(fb);
  }

  const rawOptions = [target.meaningVi.trim(), ...uniqueDistractors.slice(0, 3)];
  for (let i = rawOptions.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rawOptions[i], rawOptions[j]] = [rawOptions[j], rawOptions[i]];
  }

  const correctIndex = rawOptions.indexOf(target.meaningVi.trim());

  return {
    vocab: target,
    levelId,
    options: [rawOptions[0], rawOptions[1], rawOptions[2], rawOptions[3]],
    correctIndex: correctIndex >= 0 ? correctIndex : 0,
  };
}
