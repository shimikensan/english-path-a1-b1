import type {
  LessonDoc,
  QuizResultDoc,
  UserProgressDoc,
  UserVocabularyDoc,
} from '../types';
import { getCurrentIsoWeekInfo } from './helpers';

export interface ExpBreakdown {
  fromLessons: number;
  fromVocabulary: number;
  fromQuizzes: number;
  fromMissions: number;
  totalExp: number;
  completedLessonsCount: number;
  learnedVocabCount: number;
  quizCount: number;
}

export interface PilotExpLevelInfo {
  level: number;
  titleVi: string;
  currentLevelFloorExp: number;
  nextLevelTargetExp: number;
  expIntoLevel: number;
  expRequiredForNext: number;
  expToNextLevel: number;
  progressPercent: number;
}

export type EngagementStatus = 'high' | 'active' | 'idle_suspect' | 'starter';

export interface EngagementEvaluation {
  status: EngagementStatus;
  labelVi: string;
  expPerHour: number;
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

/**
 * Deterministic active Experience Points (Exp) reward for completing a lesson.
 * Scales strictly by CEFR difficulty and lesson content volume (vocabulary + quiz items).
 */
export function getLessonExpReward(
  lesson: Pick<LessonDoc, 'levelId' | 'vocabulary' | 'quiz'>
): number {
  const base = LEVEL_BASE_EXP[lesson.levelId] ?? 60;
  const vocabBonus = Math.min(80, Math.max(0, lesson.vocabulary?.length ?? 0) * 2);
  const quizBonus = Math.min(60, Math.max(0, lesson.quiz?.length ?? 0) * 2);
  return base + vocabBonus + quizBonus;
}

/**
 * Computes Experience Points (Exp) exclusively from genuine active learning interactions:
 * - Completed lessons & active lesson progress (>= 3 vocab learned in a lesson)
 * - Learned vocabulary words (+10 Exp / word)
 * - Submitted quiz attempts (+20 base + up to +40 accuracy + +20 perfect bonus)
 * - Completed missions & active interactive learning tasks (`bonusExp`)
 *
 * IMPORTANT: Passive open time (`totalAccessSeconds`) contributes strictly 0 Exp.
 */
export function computeExpBreakdown(params: {
  lessons: LessonDoc[];
  progressMap: Record<string, UserProgressDoc>;
  vocabMap: Record<string, UserVocabularyDoc>;
  quizResults: QuizResultDoc[];
  bonusExp: number;
}): ExpBreakdown {
  const { lessons, progressMap, vocabMap, quizResults, bonusExp } = params;

  const lessonById = new Map<string, LessonDoc>();
  for (const l of lessons) {
    lessonById.set(l.lessonId, l);
  }

  let fromLessons = 0;
  let completedLessonsCount = 0;
  for (const prog of Object.values(progressMap)) {
    const lesson = lessonById.get(prog.lessonId);
    if (prog.lessonCompleted) {
      completedLessonsCount += 1;
      fromLessons += lesson
        ? getLessonExpReward(lesson)
        : (LEVEL_BASE_EXP[prog.levelId] ?? 60) + 25;
    } else if ((prog.vocabularyLearned?.length ?? 0) >= 3) {
      fromLessons += 15;
    }
  }

  const learnedVocabCount = Object.values(vocabMap).filter((v) => v.isLearned).length;
  const fromVocabulary = learnedVocabCount * 10;

  let fromQuizzes = 0;
  for (const r of quizResults) {
    const clampedScore = Math.max(0, Math.min(100, Number(r.score) || 0));
    const accuracyExp = Math.round((clampedScore / 100) * 40);
    const perfectBonus = clampedScore >= 100 ? 20 : 0;
    fromQuizzes += 20 + accuracyExp + perfectBonus;
  }

  const fromMissions = Math.max(0, Math.min(100000000, Math.floor(Number(bonusExp) || 0)));
  const totalExp = Math.min(100000000, fromLessons + fromVocabulary + fromQuizzes + fromMissions);

  return {
    fromLessons,
    fromVocabulary,
    fromQuizzes,
    fromMissions,
    totalExp,
    completedLessonsCount,
    learnedVocabCount,
    quizCount: quizResults.length,
  };
}

/**
 * Fallback Exp estimator for legacy leaderboard rows that haven't synced `expPoints` yet.
 * Deliberately excludes `totalAccessSeconds` so AFK time never inflates Exp.
 */
export function estimateLeaderboardExp(entry: {
  expPoints?: number;
  completedLessons: number;
  learnedVocabCount: number;
  averageQuizScore: number;
}): number {
  if (
    typeof entry.expPoints === 'number' &&
    Number.isFinite(entry.expPoints) &&
    entry.expPoints >= 0
  ) {
    return Math.min(100000000, Math.floor(entry.expPoints));
  }
  const safeLessons = Math.max(0, Math.floor(Number(entry.completedLessons) || 0));
  const safeVocab = Math.max(0, Math.floor(Number(entry.learnedVocabCount) || 0));
  const safeQuiz = Math.max(0, Math.min(100, Number(entry.averageQuizScore) || 0));

  const fromLessons = safeLessons * 95;
  const fromVocab = safeVocab * 10;
  const fromQuizEst =
    safeQuiz > 0 && safeLessons > 0
      ? Math.round(20 + (safeQuiz / 100) * 40) * safeLessons
      : 0;

  return Math.min(100000000, fromLessons + fromVocab + fromQuizEst);
}

/**
 * Resolves a learner's authoritative Experience Points (Exp) for leaderboard & admin views.
 */
export function resolveLeaderboardExp(entry: {
  expPoints?: number;
  completedLessons: number;
  learnedVocabCount: number;
  averageQuizScore: number;
}): number {
  return estimateLeaderboardExp(entry);
}

/**
 * Computes genuine active learning Experience Points (Exp) earned inside a given
 * timestamp window [windowStartMs, windowEndMs] from lessons, learned vocabulary, and quizzes.
 * Used to seed accurate Weekly & Monthly Exp for Club Hall of Fame rankings.
 */
export function calculateWindowActivityExp(params: {
  lessons: LessonDoc[];
  progressMap: Record<string, UserProgressDoc>;
  vocabMap: Record<string, UserVocabularyDoc>;
  quizResults: QuizResultDoc[];
  windowStartMs: number;
  windowEndMs: number;
  toMillis: (value: unknown) => number | null;
}): number {
  const {
    lessons,
    progressMap,
    vocabMap,
    quizResults,
    windowStartMs,
    windowEndMs,
    toMillis,
  } = params;

  const inWindow = (ts: unknown): boolean => {
    const ms = toMillis(ts);
    return ms !== null && ms >= windowStartMs && ms <= windowEndMs;
  };

  const lessonById = new Map<string, LessonDoc>();
  for (const l of lessons) {
    lessonById.set(l.lessonId, l);
  }

  let total = 0;

  for (const prog of Object.values(progressMap)) {
    if (!inWindow(prog.lastStudyAt)) continue;
    const lesson = lessonById.get(prog.lessonId);
    if (prog.lessonCompleted) {
      total += lesson
        ? getLessonExpReward(lesson)
        : (LEVEL_BASE_EXP[prog.levelId] ?? 60) + 25;
    } else if ((prog.vocabularyLearned?.length ?? 0) >= 3) {
      total += 15;
    }
  }

  for (const v of Object.values(vocabMap)) {
    if (v.isLearned && inWindow(v.updatedAt)) {
      total += 10;
    }
  }

  for (const r of quizResults) {
    if (!inWindow(r.completedAt)) continue;
    const clampedScore = Math.max(0, Math.min(100, Number(r.score) || 0));
    const accuracyExp = Math.round((clampedScore / 100) * 40);
    const perfectBonus = clampedScore >= 100 ? 20 : 0;
    total += 20 + accuracyExp + perfectBonus;
  }

  return Math.max(0, Math.min(100000000, Math.floor(total)));
}

/**
 * Resolves a learner's Weekly Exp for the specified ISO week key (e.g. "2026-W50").
 * Checks both the active `weeklyExp` / `weeklyExpWeekKey` pair and `weeklyExpHistory`.
 */
export function resolveLeaderboardWeeklyExp(
  entry: {
    weeklyExp?: number;
    weeklyExpWeekKey?: string;
    weeklyExpHistory?: Record<string, number>;
  },
  currentWeekKey: string
): number {
  return resolveLeaderboardWeeklyExpForWeek(entry, currentWeekKey);
}

export const WEEKLY_EXP_HISTORY_MAX_KEYS = 24;
const WEEK_KEY_PATTERN = /^[0-9]{4}-W[0-5][0-9]$/;

/**
 * Sanitizes a YYYY-Www -> Exp history map, keeping only valid ISO week keys with
 * non-negative integer values capped to the newest 24 weeks.
 */
export function sanitizeWeeklyExpHistory(
  raw: unknown,
  maxEntries = WEEKLY_EXP_HISTORY_MAX_KEYS
): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const entries: Array<[string, number]> = [];
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!WEEK_KEY_PATTERN.test(key)) continue;
    const weekNum = Number(key.slice(-2));
    if (weekNum < 1 || weekNum > 53) continue;
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num) || num < 0) continue;
    const safeVal = Math.max(0, Math.min(100000000, Math.floor(num)));
    entries.push([key, safeVal]);
  }
  entries.sort((a, b) => b[0].localeCompare(a[0]));
  const out: Record<string, number> = {};
  for (const [k, v] of entries.slice(0, Math.max(1, Math.min(24, maxEntries)))) {
    out[k] = v;
  }
  return out;
}

/**
 * Merges multiple weekly EXP history maps monotonically (taking Math.max per week)
 * and trims to the newest 24 weeks.
 */
export function mergeWeeklyExpHistory(
  ...maps: Array<Record<string, number> | undefined | null>
): Record<string, number> {
  const acc: Record<string, number> = {};
  for (const map of maps) {
    const clean = sanitizeWeeklyExpHistory(map);
    for (const [key, val] of Object.entries(clean)) {
      acc[key] = Math.max(acc[key] ?? 0, val);
    }
  }
  return sanitizeWeeklyExpHistory(acc);
}

/**
 * Computes genuine active learning Experience Points (Exp) bucketed by ISO week
 * (YYYY-Www) from lesson progress, learned vocabulary, and quiz attempt timestamps.
 */
export function calculateWeeklyExpHistoryMap(params: {
  lessons: LessonDoc[];
  progressMap: Record<string, UserProgressDoc>;
  vocabMap: Record<string, UserVocabularyDoc>;
  quizResults: QuizResultDoc[];
  toMillis: (value: unknown) => number | null;
  maxWeeks?: number;
}): Record<string, number> {
  const { lessons, progressMap, vocabMap, quizResults, toMillis, maxWeeks = 18 } = params;

  const lessonById = new Map<string, LessonDoc>();
  for (const l of lessons) {
    lessonById.set(l.lessonId, l);
  }

  const totals: Record<string, number> = {};
  const addToWeek = (ts: unknown, delta: number) => {
    if (delta <= 0) return;
    const ms = toMillis(ts);
    if (ms === null) return;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return;
    const key = getCurrentIsoWeekInfo(d).weekKey;
    if (!WEEK_KEY_PATTERN.test(key)) return;
    totals[key] = Math.min(100000000, (totals[key] ?? 0) + Math.floor(delta));
  };

  for (const prog of Object.values(progressMap)) {
    const lesson = lessonById.get(prog.lessonId);
    if (prog.lessonCompleted) {
      addToWeek(
        prog.lastStudyAt,
        lesson ? getLessonExpReward(lesson) : (LEVEL_BASE_EXP[prog.levelId] ?? 60) + 25
      );
    } else if ((prog.vocabularyLearned?.length ?? 0) >= 3) {
      addToWeek(prog.lastStudyAt, 15);
    }
  }

  for (const v of Object.values(vocabMap)) {
    if (v.isLearned) {
      addToWeek(v.updatedAt, 10);
    }
  }

  for (const r of quizResults) {
    const clampedScore = Math.max(0, Math.min(100, Number(r.score) || 0));
    const accuracyExp = Math.round((clampedScore / 100) * 40);
    const perfectBonus = clampedScore >= 100 ? 20 : 0;
    addToWeek(r.completedAt, 20 + accuracyExp + perfectBonus);
  }

  return sanitizeWeeklyExpHistory(totals, maxWeeks);
}

/**
 * Resolves a learner's Weekly Exp for any specified ISO week key (e.g. "2026-W50").
 * Checks both the active `weeklyExp` / `weeklyExpWeekKey` pair and the `weeklyExpHistory` map.
 */
export function resolveLeaderboardWeeklyExpForWeek(
  entry: {
    weeklyExp?: number;
    weeklyExpWeekKey?: string;
    weeklyExpHistory?: Record<string, number>;
  },
  weekKey: string
): number {
  if (!WEEK_KEY_PATTERN.test(weekKey)) return 0;
  let best = 0;
  if (
    entry.weeklyExpWeekKey === weekKey &&
    typeof entry.weeklyExp === 'number' &&
    Number.isFinite(entry.weeklyExp) &&
    entry.weeklyExp >= 0
  ) {
    best = Math.max(best, Math.min(100000000, Math.floor(entry.weeklyExp)));
  }
  const histVal = entry.weeklyExpHistory?.[weekKey];
  if (typeof histVal === 'number' && Number.isFinite(histVal) && histVal >= 0) {
    best = Math.max(best, Math.min(100000000, Math.floor(histVal)));
  }
  return best;
}

/**
 * Resolves a learner's Monthly Exp for the specified calendar month key (e.g. "2026-12").
 * Returns 0 if the learner has not synced activity during this month yet.
 */
export function resolveLeaderboardMonthlyExp(
  entry: { monthlyExp?: number; monthlyExpMonthKey?: string; monthlyExpHistory?: Record<string, number> },
  currentMonthKey: string
): number {
  return resolveLeaderboardMonthlyExpForMonth(entry, currentMonthKey);
}

export const MONTHLY_EXP_HISTORY_MAX_KEYS = 24;
const MONTH_KEY_PATTERN = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

/**
 * Sanitizes a YYYY-MM -> Exp history map, keeping only valid month keys with
 * non-negative integer values capped to the newest 24 months.
 */
export function sanitizeMonthlyExpHistory(
  raw: unknown,
  maxEntries = MONTHLY_EXP_HISTORY_MAX_KEYS
): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const entries: Array<[string, number]> = [];
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!MONTH_KEY_PATTERN.test(key)) continue;
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num) || num < 0) continue;
    const safeVal = Math.max(0, Math.min(100000000, Math.floor(num)));
    entries.push([key, safeVal]);
  }
  entries.sort((a, b) => b[0].localeCompare(a[0]));
  const out: Record<string, number> = {};
  for (const [k, v] of entries.slice(0, Math.max(1, Math.min(24, maxEntries)))) {
    out[k] = v;
  }
  return out;
}

/**
 * Merges multiple monthly EXP history maps monotonically (taking Math.max per month)
 * and trims to the newest 24 months.
 */
export function mergeMonthlyExpHistory(
  ...maps: Array<Record<string, number> | undefined | null>
): Record<string, number> {
  const acc: Record<string, number> = {};
  for (const map of maps) {
    const clean = sanitizeMonthlyExpHistory(map);
    for (const [key, val] of Object.entries(clean)) {
      acc[key] = Math.max(acc[key] ?? 0, val);
    }
  }
  return sanitizeMonthlyExpHistory(acc);
}

/**
 * Computes genuine active learning Experience Points (Exp) bucketed by calendar month
 * (YYYY-MM) from lesson progress, learned vocabulary, and quiz attempt timestamps.
 */
export function calculateMonthlyExpHistoryMap(params: {
  lessons: LessonDoc[];
  progressMap: Record<string, UserProgressDoc>;
  vocabMap: Record<string, UserVocabularyDoc>;
  quizResults: QuizResultDoc[];
  toMillis: (value: unknown) => number | null;
  maxMonths?: number;
}): Record<string, number> {
  const { lessons, progressMap, vocabMap, quizResults, toMillis, maxMonths = 18 } = params;

  const lessonById = new Map<string, LessonDoc>();
  for (const l of lessons) {
    lessonById.set(l.lessonId, l);
  }

  const totals: Record<string, number> = {};
  const addToMonth = (ts: unknown, delta: number) => {
    if (delta <= 0) return;
    const ms = toMillis(ts);
    if (ms === null) return;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!MONTH_KEY_PATTERN.test(key)) return;
    totals[key] = Math.min(100000000, (totals[key] ?? 0) + Math.floor(delta));
  };

  for (const prog of Object.values(progressMap)) {
    const lesson = lessonById.get(prog.lessonId);
    if (prog.lessonCompleted) {
      addToMonth(
        prog.lastStudyAt,
        lesson ? getLessonExpReward(lesson) : (LEVEL_BASE_EXP[prog.levelId] ?? 60) + 25
      );
    } else if ((prog.vocabularyLearned?.length ?? 0) >= 3) {
      addToMonth(prog.lastStudyAt, 15);
    }
  }

  for (const v of Object.values(vocabMap)) {
    if (v.isLearned) {
      addToMonth(v.updatedAt, 10);
    }
  }

  for (const r of quizResults) {
    const clampedScore = Math.max(0, Math.min(100, Number(r.score) || 0));
    const accuracyExp = Math.round((clampedScore / 100) * 40);
    const perfectBonus = clampedScore >= 100 ? 20 : 0;
    addToMonth(r.completedAt, 20 + accuracyExp + perfectBonus);
  }

  return sanitizeMonthlyExpHistory(totals, maxMonths);
}

/**
 * Resolves a learner's Monthly Exp for any specified calendar month key (e.g. "2026-11").
 * Checks both the active `monthlyExp` / `monthlyExpMonthKey` pair and the `monthlyExpHistory` map.
 */
export function resolveLeaderboardMonthlyExpForMonth(
  entry: {
    monthlyExp?: number;
    monthlyExpMonthKey?: string;
    monthlyExpHistory?: Record<string, number>;
  },
  monthKey: string
): number {
  if (!MONTH_KEY_PATTERN.test(monthKey)) return 0;
  let best = 0;
  if (
    entry.monthlyExpMonthKey === monthKey &&
    typeof entry.monthlyExp === 'number' &&
    Number.isFinite(entry.monthlyExp) &&
    entry.monthlyExp >= 0
  ) {
    best = Math.max(best, Math.min(100000000, Math.floor(entry.monthlyExp)));
  }
  const histVal = entry.monthlyExpHistory?.[monthKey];
  if (typeof histVal === 'number' && Number.isFinite(histVal) && histVal >= 0) {
    best = Math.max(best, Math.min(100000000, Math.floor(histVal)));
  }
  return best;
}

function expThresholdForLevel(level: number): number {
  if (level <= 1) return 0;
  const n = level - 1;
  return 150 * n + 50 * n * n;
}

function getExpTitleVi(level: number): string {
  if (level >= 25) return 'Huyền thoại Cần mẫn';
  if (level >= 18) return 'Đại tướng Siêu chăm chỉ';
  if (level >= 12) return 'Cơ trưởng Bền bỉ';
  if (level >= 7) return 'Chiến binh Ngôn ngữ';
  if (level >= 4) return 'Phi công Năng nổ';
  if (level >= 2) return 'Học viên Tích cực';
  return 'Tập sự Khởi hành';
}

/**
 * Computes Pilot Experience Level & progress bar metrics from total Exp.
 */
export function getPilotExpLevel(totalExpInput: number): PilotExpLevelInfo {
  const safeExp = Math.max(0, Math.floor(Number(totalExpInput) || 0));
  let level = 1;
  while (level < 99 && safeExp >= expThresholdForLevel(level + 1)) {
    level += 1;
  }
  const currentLevelFloorExp = expThresholdForLevel(level);
  const nextLevelTargetExp = expThresholdForLevel(level + 1);
  const expRequiredForNext = Math.max(1, nextLevelTargetExp - currentLevelFloorExp);
  const expIntoLevel = Math.max(0, safeExp - currentLevelFloorExp);
  const expToNextLevel = Math.max(0, nextLevelTargetExp - safeExp);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((expIntoLevel / expRequiredForNext) * 100))
  );

  return {
    level,
    titleVi: getExpTitleVi(level),
    currentLevelFloorExp,
    nextLevelTargetExp,
    expIntoLevel,
    expRequiredForNext,
    expToNextLevel,
    progressPercent,
  };
}

/**
 * Evaluates genuine study engagement by comparing active Exp against open app duration.
 * Helps admins distinguish truly diligent learners from accounts left open idle.
 */
export function evaluateStudyEngagement(
  expPoints: number,
  totalAccessSeconds?: number
): EngagementEvaluation {
  const safeExp = Math.max(0, Math.floor(Number(expPoints) || 0));
  const safeSec = Math.max(0, Math.floor(Number(totalAccessSeconds) || 0));
  const hours = safeSec / 3600;
  const expPerHour = hours >= 0.08 ? Math.round(safeExp / hours) : safeExp;

  // Open for >= 30 minutes with almost no real learning interaction
  if ((safeSec >= 1800 && safeExp < 50) || (safeSec >= 3600 && expPerHour < 35)) {
    return {
      status: 'idle_suspect',
      labelVi: 'Treo máy / ít tương tác',
      expPerHour,
    };
  }
  if (safeExp >= 500 && (hours < 0.25 || expPerHour >= 120)) {
    return {
      status: 'high',
      labelVi: 'Rất chịu khó',
      expPerHour,
    };
  }
  if (safeExp >= 60) {
    return {
      status: 'active',
      labelVi: 'Tương tác tốt',
      expPerHour,
    };
  }
  return {
    status: 'starter',
    labelVi: 'Mới bắt đầu',
    expPerHour,
  };
}
