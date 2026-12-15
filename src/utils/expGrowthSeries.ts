import type {
  LessonDoc,
  QuizResultDoc,
  UserProgressDoc,
  UserVocabularyDoc,
} from '../types';
import { getLessonExpReward, type ExpBreakdown } from './experiencePoints';
import { getCurrentIsoWeekInfo, getLocalDateString, toTimestampMillis } from './helpers';

export type ExpChartGranularity = 'daily' | 'weekly';
export type ExpChartMetricMode = 'earned' | 'cumulative';

export interface ExpGrowthPoint {
  key: string;
  label: string;
  fullLabel: string;
  isCurrent: boolean;
  lessonsExp: number;
  vocabExp: number;
  quizzesExp: number;
  bonusExp: number;
  earnedExp: number;
  cumulativeExp: number;
  activityCount: number;
}

export interface ExpGrowthDataset {
  dailyPoints: ExpGrowthPoint[];
  weeklyPoints: ExpGrowthPoint[];
  todayExp: number;
  thisWeekExp: number;
  prevWeekExp: number;
  weekDeltaExp: number;
  weekDeltaPercent: number | null;
  dailyAverageExp: number;
  weeklyAverageExp: number;
  activeDaysCount: number;
  activeWeeksCount: number;
  bestDay: ExpGrowthPoint | null;
  bestWeek: ExpGrowthPoint | null;
}

const LEVEL_BASE_EXP: Record<string, number> = {
  A1: 50,
  A2: 75,
  B1: 110,
  B2: 150,
  C1: 200,
  ESP: 180,
  TOEIC: 160,
  IELTS: 185,
};

const BONUS_HISTORY_STORAGE_PREFIX = 'pilot_exp_daily_bonus_v1:';

interface StoredBonusExpHistory {
  lastKnownBonusExp: number;
  dailyDeltas: Record<string, number>;
}

/**
 * Tracks positive daily increments of `bonusExp` (missions, farm harvests, daily check-in, mini-games)
 * in browser localStorage per user so the daily/weekly EXP chart reflects bonus EXP accurately
 * without extra Firestore writes.
 */
export function syncAndReadDailyBonusExpMap(
  uid: string | undefined,
  currentBonusExp: number,
  now = new Date()
): Record<string, number> {
  if (!uid || typeof window === 'undefined') return {};
  const safeBonus = Math.max(0, Math.floor(Number(currentBonusExp) || 0));
  const todayKey = getLocalDateString(now);
  const storageKey = `${BONUS_HISTORY_STORAGE_PREFIX}${uid}`;

  let state: StoredBonusExpHistory = {
    lastKnownBonusExp: safeBonus,
    dailyDeltas: {},
  };

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredBonusExpHistory>;
      const prevKnown = Math.max(0, Math.floor(Number(parsed.lastKnownBonusExp) || 0));
      const prevDeltas: Record<string, number> = {};
      if (parsed.dailyDeltas && typeof parsed.dailyDeltas === 'object') {
        for (const [k, v] of Object.entries(parsed.dailyDeltas)) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
            prevDeltas[k] = Math.floor(v);
          }
        }
      }
      state = {
        lastKnownBonusExp: prevKnown,
        dailyDeltas: prevDeltas,
      };
    }

    if (safeBonus > state.lastKnownBonusExp) {
      const delta = safeBonus - state.lastKnownBonusExp;
      state.dailyDeltas[todayKey] = (state.dailyDeltas[todayKey] ?? 0) + delta;
      state.lastKnownBonusExp = safeBonus;
    } else if (safeBonus < state.lastKnownBonusExp) {
      state.lastKnownBonusExp = safeBonus;
    }

    // Prune entries older than 90 days to keep storage tiny
    const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90);
    const cutoffKey = getLocalDateString(cutoff);
    for (const k of Object.keys(state.dailyDeltas)) {
      if (k < cutoffKey) {
        delete state.dailyDeltas[k];
      }
    }

    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }

  return state.dailyDeltas;
}

const WEEKDAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function formatShortDay(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

function formatFullDayVi(date: Date, isToday: boolean): string {
  const weekday = WEEKDAY_SHORT_VI[date.getDay()] ?? '';
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return isToday ? `Hôm nay (${weekday}, ${d}/${m}/${y})` : `${weekday}, ${d}/${m}/${y}`;
}

interface DayBucket {
  lessonsExp: number;
  vocabExp: number;
  quizzesExp: number;
  bonusExp: number;
  activityCount: number;
}

function ensureBucket(map: Map<string, DayBucket>, key: string): DayBucket {
  let bucket = map.get(key);
  if (!bucket) {
    bucket = { lessonsExp: 0, vocabExp: 0, quizzesExp: 0, bonusExp: 0, activityCount: 0 };
    map.set(key, bucket);
  }
  return bucket;
}

/**
 * Builds both 14-day daily and 8-week ISO weekly EXP growth time-series from the learner's
 * timestamped lessons, vocabulary, quiz submissions, and recorded bonus EXP.
 */
export function buildExpGrowthDataset(params: {
  lessons: LessonDoc[];
  progressMap: Record<string, UserProgressDoc>;
  vocabMap: Record<string, UserVocabularyDoc>;
  quizResults: QuizResultDoc[];
  expBreakdown: ExpBreakdown;
  dailyBonusExpMap?: Record<string, number>;
  currentWeekLeaderboardExp?: number;
  daysCount?: number;
  weeksCount?: number;
  now?: Date;
}): ExpGrowthDataset {
  const {
    lessons,
    progressMap,
    vocabMap,
    quizResults,
    expBreakdown,
    dailyBonusExpMap = {},
    currentWeekLeaderboardExp = 0,
    daysCount = 14,
    weeksCount = 8,
    now = new Date(),
  } = params;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = getLocalDateString(todayStart);
  const currentWeekInfo = getCurrentIsoWeekInfo(todayStart);

  const lessonById = new Map<string, LessonDoc>();
  for (const lesson of lessons) {
    lessonById.set(lesson.lessonId, lesson);
  }

  // Bucket every timestamped EXP event by local YYYY-MM-DD
  const byDate = new Map<string, DayBucket>();

  for (const prog of Object.values(progressMap)) {
    const ms = toTimestampMillis(prog.lastStudyAt) ?? toTimestampMillis(prog.createdAt);
    if (ms === null) continue;
    const dateKey = getLocalDateString(new Date(ms));
    const lesson = lessonById.get(prog.lessonId);
    let earned = 0;
    if (prog.lessonCompleted) {
      earned = lesson
        ? getLessonExpReward(lesson)
        : (LEVEL_BASE_EXP[prog.levelId] ?? 60) + 25;
    } else if ((prog.vocabularyLearned?.length ?? 0) >= 3) {
      earned = 15;
    }
    if (earned > 0) {
      const b = ensureBucket(byDate, dateKey);
      b.lessonsExp += earned;
      b.activityCount += 1;
    }
  }

  for (const vocab of Object.values(vocabMap)) {
    if (!vocab.isLearned) continue;
    const ms = toTimestampMillis(vocab.updatedAt);
    if (ms === null) continue;
    const dateKey = getLocalDateString(new Date(ms));
    const b = ensureBucket(byDate, dateKey);
    b.vocabExp += 10;
    b.activityCount += 1;
  }

  for (const quiz of quizResults) {
    const ms = toTimestampMillis(quiz.completedAt);
    if (ms === null) continue;
    const dateKey = getLocalDateString(new Date(ms));
    const clampedScore = Math.max(0, Math.min(100, Number(quiz.score) || 0));
    const accuracyExp = Math.round((clampedScore / 100) * 40);
    const perfectBonus = clampedScore >= 100 ? 20 : 0;
    const earned = 20 + accuracyExp + perfectBonus;
    const b = ensureBucket(byDate, dateKey);
    b.quizzesExp += earned;
    b.activityCount += 1;
  }

  for (const [dateKey, bonusVal] of Object.entries(dailyBonusExpMap)) {
    const safeBonus = Math.max(0, Math.floor(Number(bonusVal) || 0));
    if (safeBonus <= 0) continue;
    const b = ensureBucket(byDate, dateKey);
    b.bonusExp += safeBonus;
    b.activityCount += 1;
  }

  // Reconcile current-week bonus EXP (e.g. from Farm/Check-in/Missions synced before local tracker existed)
  let currentWeekBucketedExp = 0;
  for (const [dateKey, bucket] of byDate.entries()) {
    const [y, m, d] = dateKey.split('-').map(Number);
    if (!y || !m || !d) continue;
    const dt = new Date(y, m - 1, d);
    if (getCurrentIsoWeekInfo(dt).weekKey === currentWeekInfo.weekKey) {
      currentWeekBucketedExp +=
        bucket.lessonsExp + bucket.vocabExp + bucket.quizzesExp + bucket.bonusExp;
    }
  }

  const safeWeeklyLbExp = Math.max(0, Math.floor(Number(currentWeekLeaderboardExp) || 0));
  const reconciledWeeklyBonusDelta = Math.max(
    0,
    Math.min(expBreakdown.fromMissions, safeWeeklyLbExp - currentWeekBucketedExp)
  );
  if (reconciledWeeklyBonusDelta > 0) {
    const todayBucket = ensureBucket(byDate, todayKey);
    todayBucket.bonusExp += reconciledWeeklyBonusDelta;
  }

  const totalExpAnchor = Math.max(0, Math.floor(expBreakdown.totalExp));

  // Build Daily Series (last `daysCount` days, chronological)
  const rawDaily: Array<Omit<ExpGrowthPoint, 'cumulativeExp'>> = [];
  for (let offset = daysCount - 1; offset >= 0; offset--) {
    const d = new Date(todayStart);
    d.setDate(todayStart.getDate() - offset);
    const dateKey = getLocalDateString(d);
    const b = byDate.get(dateKey);
    const lessonsExp = b?.lessonsExp ?? 0;
    const vocabExp = b?.vocabExp ?? 0;
    const quizzesExp = b?.quizzesExp ?? 0;
    const bonusExp = b?.bonusExp ?? 0;
    const earnedExp = lessonsExp + vocabExp + quizzesExp + bonusExp;
    const isCurrent = dateKey === todayKey;

    rawDaily.push({
      key: dateKey,
      label: formatShortDay(d),
      fullLabel: formatFullDayVi(d, isCurrent),
      isCurrent,
      lessonsExp,
      vocabExp,
      quizzesExp,
      bonusExp,
      earnedExp,
      activityCount: b?.activityCount ?? 0,
    });
  }

  // Anchor cumulative EXP backwards from `totalExpAnchor` so the final point matches total EXP
  const dailyPoints: ExpGrowthPoint[] = new Array(rawDaily.length);
  let runningCumulative = totalExpAnchor;
  for (let i = rawDaily.length - 1; i >= 0; i--) {
    const pt = rawDaily[i];
    dailyPoints[i] = {
      ...pt,
      cumulativeExp: Math.max(0, runningCumulative),
    };
    runningCumulative = Math.max(0, runningCumulative - pt.earnedExp);
  }

  // Build Weekly Series (last `weeksCount` ISO weeks, Monday -> Sunday)
  const currentMonday = new Date(currentWeekInfo.weekStartMs);
  const weekBuckets = new Map<string, DayBucket>();
  for (const [dateKey, bucket] of byDate.entries()) {
    const [y, m, d] = dateKey.split('-').map(Number);
    if (!y || !m || !d) continue;
    const dt = new Date(y, m - 1, d);
    const wk = getCurrentIsoWeekInfo(dt).weekKey;
    const wb = ensureBucket(weekBuckets, wk);
    wb.lessonsExp += bucket.lessonsExp;
    wb.vocabExp += bucket.vocabExp;
    wb.quizzesExp += bucket.quizzesExp;
    wb.bonusExp += bucket.bonusExp;
    wb.activityCount += bucket.activityCount;
  }

  const rawWeekly: Array<Omit<ExpGrowthPoint, 'cumulativeExp'>> = [];
  for (let offset = weeksCount - 1; offset >= 0; offset--) {
    const monday = new Date(currentMonday);
    monday.setDate(currentMonday.getDate() - offset * 7);
    const wkInfo = getCurrentIsoWeekInfo(monday);
    const wb = weekBuckets.get(wkInfo.weekKey);
    const lessonsExp = wb?.lessonsExp ?? 0;
    const vocabExp = wb?.vocabExp ?? 0;
    const quizzesExp = wb?.quizzesExp ?? 0;
    const bonusExp = wb?.bonusExp ?? 0;
    const earnedExp = lessonsExp + vocabExp + quizzesExp + bonusExp;
    const isCurrent = wkInfo.weekKey === currentWeekInfo.weekKey;

    rawWeekly.push({
      key: wkInfo.weekKey,
      label: isCurrent ? `T${wkInfo.weekNumber}*` : `T${wkInfo.weekNumber}`,
      fullLabel: isCurrent
        ? `Tuần này • Tuần ${wkInfo.weekNumber} (${wkInfo.rangeLabelVi})`
        : `Tuần ${wkInfo.weekNumber} (${wkInfo.rangeLabelVi})`,
      isCurrent,
      lessonsExp,
      vocabExp,
      quizzesExp,
      bonusExp,
      earnedExp,
      activityCount: wb?.activityCount ?? 0,
    });
  }

  const weeklyPoints: ExpGrowthPoint[] = new Array(rawWeekly.length);
  let runningWeeklyCumulative = totalExpAnchor;
  for (let i = rawWeekly.length - 1; i >= 0; i--) {
    const pt = rawWeekly[i];
    weeklyPoints[i] = {
      ...pt,
      cumulativeExp: Math.max(0, runningWeeklyCumulative),
    };
    runningWeeklyCumulative = Math.max(0, runningWeeklyCumulative - pt.earnedExp);
  }

  const todayExp = dailyPoints[dailyPoints.length - 1]?.earnedExp ?? 0;
  const thisWeekExp = weeklyPoints[weeklyPoints.length - 1]?.earnedExp ?? 0;
  const prevWeekExp = weeklyPoints[weeklyPoints.length - 2]?.earnedExp ?? 0;
  const weekDeltaExp = thisWeekExp - prevWeekExp;
  const weekDeltaPercent =
    prevWeekExp > 0 ? Math.round((weekDeltaExp / prevWeekExp) * 100) : null;

  const dailyTotalWindow = dailyPoints.reduce((sum, p) => sum + p.earnedExp, 0);
  const weeklyTotalWindow = weeklyPoints.reduce((sum, p) => sum + p.earnedExp, 0);
  const dailyAverageExp = dailyPoints.length > 0 ? Math.round(dailyTotalWindow / dailyPoints.length) : 0;
  const weeklyAverageExp =
    weeklyPoints.length > 0 ? Math.round(weeklyTotalWindow / weeklyPoints.length) : 0;

  const activeDaysCount = dailyPoints.filter((p) => p.earnedExp > 0).length;
  const activeWeeksCount = weeklyPoints.filter((p) => p.earnedExp > 0).length;

  const bestDay = dailyPoints.reduce<ExpGrowthPoint | null>(
    (best, p) => (p.earnedExp > (best?.earnedExp ?? 0) ? p : best),
    null
  );
  const bestWeek = weeklyPoints.reduce<ExpGrowthPoint | null>(
    (best, p) => (p.earnedExp > (best?.earnedExp ?? 0) ? p : best),
    null
  );

  return {
    dailyPoints,
    weeklyPoints,
    todayExp,
    thisWeekExp,
    prevWeekExp,
    weekDeltaExp,
    weekDeltaPercent,
    dailyAverageExp,
    weeklyAverageExp,
    activeDaysCount,
    activeWeeksCount,
    bestDay,
    bestWeek,
  };
}
