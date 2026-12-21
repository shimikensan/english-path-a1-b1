import { sendPasswordResetEmail, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ALL_DEFAULT_LESSONS,
  DEFAULT_LEVELS,
  DEFAULT_READING_PASSAGES,
  getDefaultLessonsByLevel,
} from '../data';
import { syncUserNameAcrossRelationships } from './marriageService';
import {
  computeEarnedLevelBadgeIds,
  sanitizeEarnedLevelBadges,
} from '../data/levelBadges';
import {
  computeGemBreakdown,
  DEFAULT_EQUIPPED_GEAR,
  DEFAULT_HANGAR_STATE,
  DEFAULT_LUCKY_WHEEL_STATE,
  DEFAULT_OWNED_ITEMS,
  isPilotGearSellable,
  PILOT_GEAR_BY_ID,
  PILOT_GEAR_CATALOG,
  PILOT_GENDER_CHANGE_COST_GEMS,
  PILOT_MARKET_MAX_PRICE_GEMS,
  PILOT_MARKET_MIN_PRICE_GEMS,
  resolveLeaderboardCurrentGems,
  type PilotGender,
  type PilotHangarState,
} from '../data/pilotGearCatalog';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  isTransientConnectionError,
  OperationType,
} from '../firebase';
import {
  base64ToBytes,
  bytesToBase64,
  CLUB_AUDIO_CHUNK_RAW_BYTES,
  detectVerifiedAudioFormat,
  generateClubTrackId,
  isValidUploadedClubAudioUrl,
  MAX_CLUB_AUDIO_CHUNKS,
  MAX_CLUB_AUDIO_UPLOAD_BYTES,
  parseFirestoreClubAudioUrl,
} from '../utils/audioFormat';
import type {
  AdminRecord,
  AdminSecurityVaultDoc,
  ClubAvatarGender,
  ClubMemberDoc,
  ClubMessageDoc,
  ClubMusicConfigDoc,
  ClubPilotEquipped,
  FeedbackCategory,
  FeedbackStatus,
  LeaderboardEntryDoc,
  LeaderboardPilotEquipped,
  LearnerCEFRLevel,
  LessonDoc,
  LevelBadgeId,
  LevelDoc,
  LuckyWheelSpinRecord,
  LuckyWheelState,
  PilotHangarDoc,
  PilotMarketListingDoc,
  QuizRating,
  QuizResultDoc,
  ReadingPassageDoc,
  RevokedUserDoc,
  UserFeedbackDoc,
  UserProfile,
  UserProgressDoc,
  UserVocabularyDoc,
  VocabularyItem,
} from '../types';
import {
  buildNextDailyCheckInState,
  DAILY_CHECKIN_REWARD_EXP,
  DAILY_CHECKIN_REWARD_GEMS,
  hasCheckedInToday,
  mergeDailyCheckInStates,
  normalizeDailyCheckInState,
} from '../data/dailyCheckIn';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import {
  calculateMonthlyExpHistoryMap,
  calculateWeeklyExpHistoryMap,
  computeExpBreakdown,
  mergeMonthlyExpHistory,
  mergeWeeklyExpHistory,
  sanitizeMonthlyExpHistory,
  sanitizeWeeklyExpHistory,
} from '../utils/experiencePoints';
import {
  calculateUpdatedStreak,
  getCurrentIsoWeekInfo,
  getCurrentMonthInfo,
  getLocalDateString,
  getVietnamDateString,
  sanitizeId,
  toTimestampMillis,
  truncate,
} from '../utils/helpers';

// --- Lightweight Local TTL Cache (cuts repeat Firestore read units on reloads) ---

const CACHE_KEY_LEVELS = 'pilot_fs_cache_levels_v1';
const CACHE_KEY_LESSONS = 'pilot_fs_cache_lessons_v1';
const CACHE_KEY_LEADERBOARD = 'pilot_fs_cache_leaderboard_v1';
const CACHE_KEY_READINGS = 'pilot_fs_cache_readings_v1';

const CURRICULUM_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const LEADERBOARD_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

interface CachedPayload<T> {
  savedAt: number;
  data: T;
}

function readLocalCache<T>(key: string, maxAgeMs: number): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPayload<T>;
    if (!parsed || typeof parsed.savedAt !== 'number' || !Array.isArray(parsed.data)) {
      return null;
    }
    if (Date.now() - parsed.savedAt > maxAgeMs) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function readStaleLocalCache<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPayload<T>;
    if (!parsed || !Array.isArray(parsed.data)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCurriculumCache(): void {
  try {
    window.localStorage.removeItem(CACHE_KEY_LEVELS);
    window.localStorage.removeItem(CACHE_KEY_LESSONS);
  } catch {
    // Ignore storage errors
  }
}

export function clearLeaderboardCache(): void {
  try {
    window.localStorage.removeItem(CACHE_KEY_LEADERBOARD);
  } catch {
    // Ignore storage errors
  }
}

export function getCachedLeaderboardSnapshot(): LeaderboardEntryDoc[] {
  return readStaleLocalCache<LeaderboardEntryDoc[]>(CACHE_KEY_LEADERBOARD) ?? [];
}

function sortLeaderboardEntries(entries: LeaderboardEntryDoc[]): LeaderboardEntryDoc[] {
  return [...entries].sort((a, b) => {
    if (b.completionPercent !== a.completionPercent) {
      return b.completionPercent - a.completionPercent;
    }
    if (b.completedLessons !== a.completedLessons) {
      return b.completedLessons - a.completedLessons;
    }
    if (b.learnedVocabCount !== a.learnedVocabCount) {
      return b.learnedVocabCount - a.learnedVocabCount;
    }
    if (b.averageQuizScore !== a.averageQuizScore) {
      return b.averageQuizScore - a.averageQuizScore;
    }
    return b.streakDays - a.streakDays;
  });
}

// --- User Profile & RBAC ---

export async function ensureUserProfile(
  firebaseUser: User,
  preferredName?: string,
  preferredLevel: LearnerCEFRLevel = 'A1'
): Promise<UserProfile> {
  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { lastLogin: serverTimestamp() });
      const data = snap.data() as UserProfile;
      return data;
    }

    const displayName = truncate(
      preferredName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Học viên',
      100
    );
    const email = truncate(firebaseUser.email || '', 200);

    const payload = {
      uid: firebaseUser.uid,
      fullName: displayName || 'Học viên',
      email,
      currentLevel: preferredLevel,
      streakDays: 1,
      lastStudyDate: '',
      dailyGoalMinutes: 20,
      reminderEnabled: true,
      totalAccessSeconds: 0,
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp(),
    };

    await setDoc(ref, payload);
    return {
      ...payload,
      createdAt: new Date(),
      lastLogin: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserAccessTime(
  uid: string,
  totalAccessSeconds: number
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const safeSeconds = Math.max(0, Math.min(315360000, Math.floor(totalAccessSeconds)));
  try {
    await updateDoc(ref, {
      totalAccessSeconds: safeSeconds,
      lastLogin: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileData(
  uid: string,
  updates: {
    fullName?: string;
    currentLevel?: LearnerCEFRLevel;
    dailyGoalMinutes?: number;
    reminderEnabled?: boolean;
    avatarUrl?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = {
    lastLogin: serverTimestamp(),
  };
  const cleanFullName =
    updates.fullName !== undefined
      ? truncate(updates.fullName.trim(), 100) || 'Học viên'
      : undefined;
  if (cleanFullName !== undefined) {
    payload.fullName = cleanFullName;
  }
  if (updates.currentLevel !== undefined) {
    payload.currentLevel = updates.currentLevel;
  }
  if (updates.dailyGoalMinutes !== undefined) {
    payload.dailyGoalMinutes = Math.min(240, Math.max(5, Math.round(updates.dailyGoalMinutes)));
  }
  if (updates.reminderEnabled !== undefined) {
    payload.reminderEnabled = Boolean(updates.reminderEnabled);
  }
  if (updates.avatarUrl !== undefined) {
    payload.avatarUrl = sanitizeAvatarUrl(updates.avatarUrl);
  }

  try {
    await updateDoc(ref, payload);
    if (cleanFullName !== undefined) {
      void syncUserNameAcrossRelationships(uid, cleanFullName).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordStudyActivityStreak(profile: UserProfile): Promise<void> {
  const path = `users/${profile.uid}`;
  const ref = doc(db, 'users', profile.uid);
  const next = calculateUpdatedStreak(profile.streakDays, profile.lastStudyDate);
  const safeStreak = Math.min(10000, Math.max(0, Math.round(next.streakDays)));
  if (next.lastStudyDate === profile.lastStudyDate && safeStreak === profile.streakDays) {
    return;
  }
  try {
    await updateDoc(ref, {
      streakDays: safeStreak,
      lastStudyDate: truncate(next.lastStudyDate, 20),
      lastLogin: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkIsAdmin(firebaseUser: User): Promise<boolean> {
  if (!firebaseUser.emailVerified) return false;
  if (firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${firebaseUser.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

// --- Levels & Lessons Fetching & Subscriptions ---

export async function fetchLevelsOnce(
  isAdmin: boolean,
  forceRefresh = false
): Promise<LevelDoc[]> {
  if (!forceRefresh && !isAdmin) {
    const cached = readLocalCache<LevelDoc[]>(CACHE_KEY_LEVELS, CURRICULUM_CACHE_TTL_MS);
    if (cached && cached.length > 0) {
      return cached;
    }
  }

  const path = 'levels';
  const q = isAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('isPublished', '==', true));

  try {
    const snapshot = await getDocs(q);
    const items = snapshot.docs
      .map((d) => d.data() as LevelDoc)
      .sort((a, b) => a.order - b.order);
    if (!isAdmin && items.length > 0) {
      writeLocalCache(CACHE_KEY_LEVELS, items);
    }
    return items;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      const stale = readStaleLocalCache<LevelDoc[]>(CACHE_KEY_LEVELS);
      if (stale && stale.length > 0) {
        return stale;
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchLessonsOnce(
  isAdmin: boolean,
  forceRefresh = false
): Promise<LessonDoc[]> {
  if (!forceRefresh && !isAdmin) {
    const cached = readLocalCache<LessonDoc[]>(CACHE_KEY_LESSONS, CURRICULUM_CACHE_TTL_MS);
    if (cached && cached.length > 0) {
      return cached;
    }
  }

  const path = 'lessons';
  const q = isAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('isPublished', '==', true));

  try {
    const snapshot = await getDocs(q);
    const items = snapshot.docs
      .map((d) => d.data() as LessonDoc)
      .sort((a, b) => a.order - b.order);
    if (!isAdmin && items.length > 0) {
      writeLocalCache(CACHE_KEY_LESSONS, items);
    }
    return items;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      const stale = readStaleLocalCache<LessonDoc[]>(CACHE_KEY_LESSONS);
      if (stale && stale.length > 0) {
        return stale;
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeLevels(
  isAdmin: boolean,
  onData: (levels: LevelDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'levels';
  const q = isAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('isPublished', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as LevelDoc)
        .sort((a, b) => a.order - b.order);
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeLessons(
  isAdmin: boolean,
  onData: (lessons: LessonDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'lessons';
  const q = isAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('isPublished', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as LessonDoc)
        .sort((a, b) => a.order - b.order);
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

// --- User Progress, Vocabulary & Quiz Results Subscriptions ---

export function subscribeUserProgress(
  uid: string,
  onData: (progressMap: Record<string, UserProgressDoc>) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'user_progress';
  const q = query(collection(db, path), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, UserProgressDoc> = {};
      snapshot.docs.forEach((d) => {
        const item = { id: d.id, ...(d.data() as UserProgressDoc) };
        map[item.lessonId] = item;
      });
      onData(map);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeQuizResults(
  uid: string,
  onData: (results: QuizResultDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'quiz_results';
  const q = query(collection(db, path), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as QuizResultDoc) }))
        .sort((a, b) => {
          const ta =
            a.completedAt && typeof a.completedAt === 'object' && 'toMillis' in a.completedAt
              ? (a.completedAt as { toMillis: () => number }).toMillis()
              : 0;
          const tb =
            b.completedAt && typeof b.completedAt === 'object' && 'toMillis' in b.completedAt
              ? (b.completedAt as { toMillis: () => number }).toMillis()
              : 0;
          return tb - ta;
        });
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeUserVocabulary(
  uid: string,
  onData: (vocabMap: Record<string, UserVocabularyDoc>) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'user_vocabulary';
  const q = query(collection(db, path), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, UserVocabularyDoc> = {};
      snapshot.docs.forEach((d) => {
        const item = { id: d.id, ...(d.data() as UserVocabularyDoc) };
        map[item.vocabularyId] = item;
      });
      onData(map);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

// --- Learner Progress Mutations ---

export async function toggleUserVocabularyState(
  profile: UserProfile,
  lesson: LessonDoc,
  vocab: VocabularyItem,
  changes: { isFavorite?: boolean; isLearned?: boolean },
  existingVocabDoc?: UserVocabularyDoc,
  existingProgressDoc?: UserProgressDoc
): Promise<void> {
  const uid = profile.uid;
  const vocabDocId = `${uid}_${vocab.id}`;
  const vocabPath = `user_vocabulary/${vocabDocId}`;
  const vocabRef = doc(db, 'user_vocabulary', vocabDocId);

  const nextFavorite = changes.isFavorite ?? existingVocabDoc?.isFavorite ?? false;
  const nextLearned = changes.isLearned ?? existingVocabDoc?.isLearned ?? false;

  try {
    const snap = await getDoc(vocabRef);
    if (snap.exists()) {
      await updateDoc(vocabRef, {
        isFavorite: nextFavorite,
        isLearned: nextLearned,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(vocabRef, {
        uid,
        vocabularyId: vocab.id,
        lessonId: lesson.lessonId,
        levelId: lesson.levelId,
        word: truncate(vocab.word, 100),
        ipa: truncate(vocab.ipa, 100),
        partOfSpeech: truncate(vocab.partOfSpeech, 40),
        meaningVi: truncate(vocab.meaningVi, 250),
        exampleEn: truncate(vocab.exampleEn, 350),
        exampleVi: truncate(vocab.exampleVi, 350),
        isFavorite: nextFavorite,
        isLearned: nextLearned,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, vocabPath);
  }

  // Sync learned vocabulary array on user_progress when isLearned toggles
  if (changes.isLearned !== undefined) {
    const progressId = `${uid}_${lesson.lessonId}`;
    const progressPath = `user_progress/${progressId}`;
    const progressRef = doc(db, 'user_progress', progressId);
    const prevLearned = new Set(existingProgressDoc?.vocabularyLearned || []);
    if (nextLearned) {
      prevLearned.add(vocab.id);
    } else {
      prevLearned.delete(vocab.id);
    }
    const nextLearnedList = Array.from(prevLearned).slice(0, 40);

    try {
      const pSnap = await getDoc(progressRef);
      if (pSnap.exists()) {
        await updateDoc(progressRef, {
          vocabularyLearned: nextLearnedList,
          lastStudyAt: serverTimestamp(),
        });
      } else {
        await setDoc(progressRef, {
          uid,
          lessonId: lesson.lessonId,
          levelId: lesson.levelId,
          vocabularyLearned: nextLearnedList,
          lessonCompleted: false,
          quizBestScore: 0,
          quizAttempts: 0,
          createdAt: serverTimestamp(),
          lastStudyAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, progressPath);
    }

    await recordStudyActivityStreak(profile);
  }
}

export async function submitQuizAttempt(params: {
  profile: UserProfile;
  lesson: LessonDoc;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  rating: QuizRating;
  durationSeconds: number;
  existingProgress?: UserProgressDoc;
}): Promise<string> {
  const {
    profile,
    lesson,
    score,
    totalQuestions,
    correctAnswers,
    wrongAnswers,
    rating,
    durationSeconds,
    existingProgress,
  } = params;

  const uid = profile.uid;
  const safeScore = Math.min(100, Math.max(0, Math.round(score)));
  const resultId = `qr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const resultPath = `quiz_results/${resultId}`;

  try {
    await setDoc(doc(db, 'quiz_results', resultId), {
      uid,
      lessonId: lesson.lessonId,
      lessonTitle: truncate(lesson.title, 160) || 'Bài học',
      levelId: lesson.levelId,
      score: safeScore,
      totalQuestions,
      correctAnswers,
      wrongAnswers,
      rating,
      durationSeconds: Math.min(7200, Math.max(0, Math.round(durationSeconds))),
      completedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, resultPath);
  }

  const progressId = `${uid}_${lesson.lessonId}`;
  const progressPath = `user_progress/${progressId}`;
  const progressRef = doc(db, 'user_progress', progressId);
  const bestScore = Math.max(existingProgress?.quizBestScore ?? 0, safeScore);
  const attempts = Math.min(1000, (existingProgress?.quizAttempts ?? 0) + 1);

  try {
    const pSnap = await getDoc(progressRef);
    if (pSnap.exists()) {
      const serverData = pSnap.data() as Partial<UserProgressDoc>;
      const serverBest = Math.min(100, Math.max(serverData.quizBestScore ?? 0, bestScore));
      const serverAttempts = Math.min(1000, Math.max(attempts, (serverData.quizAttempts ?? 0) + 1));
      await updateDoc(progressRef, {
        lessonCompleted: true,
        quizBestScore: serverBest,
        quizAttempts: serverAttempts,
        lastStudyAt: serverTimestamp(),
      });
    } else {
      await setDoc(progressRef, {
        uid,
        lessonId: lesson.lessonId,
        levelId: lesson.levelId,
        vocabularyLearned: (existingProgress?.vocabularyLearned ?? []).slice(0, 40),
        lessonCompleted: true,
        quizBestScore: bestScore,
        quizAttempts: attempts,
        createdAt: serverTimestamp(),
        lastStudyAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, progressPath);
  }

  await recordStudyActivityStreak(profile);

  return resultId;
}

// --- Admin Curriculum & Seeding Mutations ---

export async function seedCurriculumToFirestore(
  targetLevel?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'ESP' | 'TOEIC' | 'IELTS'
): Promise<{
  levelsCount: number;
  lessonsCount: number;
}> {
  const levelsToSeed = targetLevel
    ? DEFAULT_LEVELS.filter((l) => l.levelId === targetLevel)
    : DEFAULT_LEVELS;
  const lessonsToSeed = targetLevel
    ? getDefaultLessonsByLevel(targetLevel)
    : ALL_DEFAULT_LESSONS;

  try {
    // Write levels first
    const levelBatch = writeBatch(db);
    for (const lvl of levelsToSeed) {
      const ref = doc(db, 'levels', lvl.levelId);
      levelBatch.set(ref, {
        levelId: lvl.levelId,
        name: truncate(lvl.name, 100),
        subtitle: truncate(lvl.subtitle, 150),
        description: truncate(lvl.description, 600),
        order: lvl.order,
        isPublished: true,
        updatedAt: serverTimestamp(),
      });
    }
    await levelBatch.commit();

    // Write lessons in batches of 10 to stay well under Firestore write payload limits
    for (let i = 0; i < lessonsToSeed.length; i += 10) {
      const chunk = lessonsToSeed.slice(i, i + 10);
      const batch = writeBatch(db);
      for (const lesson of chunk) {
        const ref = doc(db, 'lessons', lesson.lessonId);
        const existing = await getDoc(ref);
        if (existing.exists()) {
          batch.update(ref, {
            levelId: lesson.levelId,
            topic: truncate(lesson.topic, 120),
            topicOrder: lesson.topicOrder,
            title: truncate(lesson.title, 160),
            description: truncate(lesson.description, 600),
            order: lesson.order,
            estimatedMinutes: lesson.estimatedMinutes,
            isPublished: lesson.isPublished,
            vocabulary: lesson.vocabulary.slice(0, 40),
            sentencePatterns: lesson.sentencePatterns.slice(0, 20),
            grammar: lesson.grammar,
            quiz: lesson.quiz.slice(0, 40),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            lessonId: lesson.lessonId,
            levelId: lesson.levelId,
            topic: truncate(lesson.topic, 120),
            topicOrder: lesson.topicOrder,
            title: truncate(lesson.title, 160),
            description: truncate(lesson.description, 600),
            order: lesson.order,
            estimatedMinutes: lesson.estimatedMinutes,
            isPublished: lesson.isPublished,
            vocabulary: lesson.vocabulary.slice(0, 40),
            sentencePatterns: lesson.sentencePatterns.slice(0, 20),
            grammar: lesson.grammar,
            quiz: lesson.quiz.slice(0, 40),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }

    clearCurriculumCache();
    return { levelsCount: levelsToSeed.length, lessonsCount: lessonsToSeed.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'lessons');
  }
}

export async function adminSaveLevel(level: Omit<LevelDoc, 'updatedAt' | 'bannerImage'>): Promise<void> {
  const cleanId = sanitizeId(level.levelId, 32).toUpperCase();
  const path = `levels/${cleanId}`;
  const ref = doc(db, 'levels', cleanId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: truncate(level.name, 100),
        subtitle: truncate(level.subtitle, 150),
        description: truncate(level.description, 600),
        order: Math.max(1, Math.min(100, Number(level.order) || 1)),
        isPublished: Boolean(level.isPublished),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        levelId: cleanId,
        name: truncate(level.name, 100),
        subtitle: truncate(level.subtitle, 150),
        description: truncate(level.description, 600),
        order: Math.max(1, Math.min(100, Number(level.order) || 1)),
        isPublished: Boolean(level.isPublished),
        updatedAt: serverTimestamp(),
      });
    }
    clearCurriculumCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDeleteLevel(levelId: string): Promise<void> {
  const path = `levels/${levelId}`;
  try {
    await deleteDoc(doc(db, 'levels', levelId));
    clearCurriculumCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSaveLesson(lesson: LessonDoc): Promise<void> {
  const cleanLessonId = sanitizeId(lesson.lessonId, 80);
  const path = `lessons/${cleanLessonId}`;
  const ref = doc(db, 'lessons', cleanLessonId);
  try {
    const existing = await getDoc(ref);
    const editableFields = {
      levelId: sanitizeId(lesson.levelId, 32).toUpperCase(),
      topic: truncate(lesson.topic, 120),
      topicOrder: Math.max(1, Math.min(100, Number(lesson.topicOrder) || 1)),
      title: truncate(lesson.title, 160),
      description: truncate(lesson.description, 600),
      order: Math.max(1, Math.min(500, Number(lesson.order) || 1)),
      estimatedMinutes: Math.max(5, Math.min(180, Number(lesson.estimatedMinutes) || 20)),
      isPublished: Boolean(lesson.isPublished),
      vocabulary: lesson.vocabulary.slice(0, 40),
      sentencePatterns: lesson.sentencePatterns.slice(0, 20),
      grammar: lesson.grammar,
      quiz: lesson.quiz.slice(0, 40),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, editableFields);
    } else {
      await setDoc(ref, {
        lessonId: cleanLessonId,
        ...editableFields,
        createdAt: serverTimestamp(),
      });
    }
    clearCurriculumCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDeleteLesson(lessonId: string): Promise<void> {
  const path = `lessons/${lessonId}`;
  try {
    await deleteDoc(doc(db, 'lessons', lessonId));
    clearCurriculumCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminListAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => {
      const data = d.data() as Partial<UserProfile>;
      return {
        uid: d.id,
        fullName: (typeof data.fullName === 'string' && data.fullName.trim()) || data.email?.split('@')[0] || 'Phi công tập sự',
        email: typeof data.email === 'string' ? data.email : '',
        currentLevel:
          data.currentLevel === 'A2' ||
          data.currentLevel === 'B1' ||
          data.currentLevel === 'B2' ||
          data.currentLevel === 'C1'
            ? data.currentLevel
            : 'A1',
        streakDays: Number.isFinite(Number(data.streakDays)) ? Math.max(0, Math.round(Number(data.streakDays))) : 1,
        lastStudyDate: typeof data.lastStudyDate === 'string' ? data.lastStudyDate : '',
        dailyGoalMinutes: Number.isFinite(Number(data.dailyGoalMinutes)) ? Number(data.dailyGoalMinutes) : 20,
        reminderEnabled: typeof data.reminderEnabled === 'boolean' ? data.reminderEnabled : true,
        createdAt: data.createdAt,
        lastLogin: data.lastLogin,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListAllQuizResults(): Promise<QuizResultDoc[]> {
  const path = 'quiz_results';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as QuizResultDoc) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListAdmins(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => d.data() as AdminRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminGrantAdmin(
  targetUser: { uid: string; email: string },
  grantedByUid: string
): Promise<void> {
  const path = `admins/${targetUser.uid}`;
  try {
    await setDoc(doc(db, 'admins', targetUser.uid), {
      uid: targetUser.uid,
      email: truncate(targetUser.email, 200),
      grantedBy: grantedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminRevokeAdmin(targetUid: string): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Admin Security Vault (Secondary Management Password) ---

export async function adminGetSecurityVault(): Promise<AdminSecurityVaultDoc | null> {
  const path = 'admin_security/vault';
  try {
    const snap = await getDoc(doc(db, 'admin_security', 'vault'));
    if (!snap.exists()) return null;
    return snap.data() as AdminSecurityVaultDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function adminSaveSecurityVault(params: {
  algorithm: 'PBKDF2-SHA256';
  iterations: number;
  saltHex: string;
  hashHex: string;
  adminUid: string;
  adminEmail: string;
}): Promise<AdminSecurityVaultDoc> {
  const path = 'admin_security/vault';
  const ref = doc(db, 'admin_security', 'vault');
  try {
    const existing = await getDoc(ref);
    const cleanEmail = truncate(params.adminEmail, 200);
    if (existing.exists()) {
      await updateDoc(ref, {
        algorithm: params.algorithm,
        iterations: params.iterations,
        saltHex: params.saltHex,
        hashHex: params.hashHex,
        updatedBy: params.adminUid,
        updatedByEmail: cleanEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        configId: 'vault',
        algorithm: params.algorithm,
        iterations: params.iterations,
        saltHex: params.saltHex,
        hashHex: params.hashHex,
        updatedBy: params.adminUid,
        updatedByEmail: cleanEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    return fresh.data() as AdminSecurityVaultDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminResetSecurityVault(): Promise<void> {
  const path = 'admin_security/vault';
  try {
    await deleteDoc(doc(db, 'admin_security', 'vault'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Public Learner Completion Leaderboard (PII-Free Projection) ---

export async function fetchPublicLeaderboardOnce(
  forceRefresh = false
): Promise<{ entries: LeaderboardEntryDoc[]; fromCache: boolean }> {
  if (!forceRefresh) {
    const cached = readLocalCache<LeaderboardEntryDoc[]>(
      CACHE_KEY_LEADERBOARD,
      LEADERBOARD_CACHE_TTL_MS
    );
    if (cached) {
      return { entries: sortLeaderboardEntries(cached), fromCache: true };
    }
  }

  const path = 'leaderboard';
  const q = query(collection(db, path), where('isPublic', '==', true));

  try {
    const snapshot = await getDocs(q);
    const items = sortLeaderboardEntries(
      snapshot.docs.map((d) => d.data() as LeaderboardEntryDoc)
    );
    writeLocalCache(CACHE_KEY_LEADERBOARD, items);
    return { entries: items, fromCache: false };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    if (isTransientConnectionError(error)) {
      const stale = readStaleLocalCache<LeaderboardEntryDoc[]>(CACHE_KEY_LEADERBOARD);
      if (stale) {
        return { entries: sortLeaderboardEntries(stale), fromCache: true };
      }
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribePublicLeaderboard(
  onData: (entries: LeaderboardEntryDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'leaderboard';
  const q = query(collection(db, path), where('isPublic', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = sortLeaderboardEntries(
        snapshot.docs.map((d) => d.data() as LeaderboardEntryDoc)
      );
      writeLocalCache(CACHE_KEY_LEADERBOARD, items);
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

function toSafePastFirestoreTimestamp(value: unknown): Timestamp | null {
  const ms = toTimestampMillis(value);
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return null;
  // Clamp slightly below local clock if needed so firstLoginAt <= request.time never fails due to minor skew
  const clampedMs = Math.min(ms, Date.now() - 1000);
  return Timestamp.fromMillis(Math.max(0, clampedMs));
}

const VALID_FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeLeaderboardPilotEquipped(
  raw?: Partial<LeaderboardPilotEquipped> | null
): LeaderboardPilotEquipped | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const pick = (val: unknown, fallback: string): string =>
    typeof val === 'string' && val.length <= 64 && VALID_FIRESTORE_ID_REGEX.test(val) ? val : fallback;
  const safeGender: PilotGender | undefined =
    raw.gender === 'male' || raw.gender === 'female' ? raw.gender : undefined;
  return {
    ...(safeGender ? { gender: safeGender } : {}),
    helmet: pick(raw.helmet, DEFAULT_EQUIPPED_GEAR.helmet),
    goggles: pick(raw.goggles, DEFAULT_EQUIPPED_GEAR.goggles),
    suit: pick(raw.suit, DEFAULT_EQUIPPED_GEAR.suit),
    scarf: pick(raw.scarf, DEFAULT_EQUIPPED_GEAR.scarf),
    backpack: pick(raw.backpack, DEFAULT_EQUIPPED_GEAR.backpack),
    companion: pick(raw.companion, DEFAULT_EQUIPPED_GEAR.companion),
    aircraft: pick(raw.aircraft, DEFAULT_EQUIPPED_GEAR.aircraft),
  };
}

export async function syncUserLeaderboardEntry(entry: {
  uid: string;
  displayName: string;
  currentLevel: LearnerCEFRLevel;
  completedLessons: number;
  totalLessons: number;
  completionPercent: number;
  learnedVocabCount: number;
  averageQuizScore: number;
  streakDays: number;
  gemsEarned?: number;
  availableGems?: number;
  weeklyActivityGems?: number;
  weeklyGemsWeekKey?: string;
  expPoints?: number;
  weeklyActivityExp?: number;
  weeklyExpWeekKey?: string;
  weeklyExpHistorySeed?: Record<string, number>;
  monthlyActivityExp?: number;
  monthlyExpMonthKey?: string;
  monthlyExpHistorySeed?: Record<string, number>;
  totalAccessSeconds?: number;
  firstLoginAt?: Timestamp | Date;
  lastLoginAt?: Timestamp | Date;
  pilotEquipped?: LeaderboardPilotEquipped;
  earnedBadges?: LevelBadgeId[];
  avatarUrl?: string;
  isPublic?: boolean;
}): Promise<{
  weeklyGems?: number;
  weeklyGemsWeekKey?: string;
  weeklyGemsBaseline?: number;
  weeklyExp?: number;
  weeklyExpWeekKey?: string;
  weeklyExpBaseline?: number;
  weeklyExpHistory?: Record<string, number>;
  monthlyExp?: number;
  monthlyExpMonthKey?: string;
  monthlyExpBaseline?: number;
  monthlyExpHistory?: Record<string, number>;
} | void> {
  const path = `leaderboard/${entry.uid}`;
  const ref = doc(db, 'leaderboard', entry.uid);

  const safeLevel: LearnerCEFRLevel =
    entry.currentLevel === 'A2' ||
    entry.currentLevel === 'B1' ||
    entry.currentLevel === 'B2' ||
    entry.currentLevel === 'C1'
      ? entry.currentLevel
      : 'A1';

  const safeClampedInt = (value: unknown, min: number, max: number, fallback = min): number => {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(n)));
  };

  const safeAccessSeconds = safeClampedInt(entry.totalAccessSeconds ?? 0, 0, 315360000, 0);
  const safeGemsEarned = safeClampedInt(entry.gemsEarned ?? 0, 0, 10000000, 0);
  const safeAvailableGems = safeClampedInt(
    typeof entry.availableGems === 'number' && Number.isFinite(entry.availableGems)
      ? entry.availableGems
      : safeGemsEarned,
    0,
    10000000,
    safeGemsEarned
  );
  const safeActivityWeekly = safeClampedInt(entry.weeklyActivityGems ?? 0, 0, 10000000, 0);
  const safeExpPoints =
    typeof entry.expPoints === 'number' && Number.isFinite(entry.expPoints)
      ? safeClampedInt(entry.expPoints, 0, 100000000, 0)
      : undefined;
  const safeActivityWeeklyExp = safeClampedInt(entry.weeklyActivityExp ?? 0, 0, 100000000, 0);
  const safeActivityMonthlyExp = safeClampedInt(entry.monthlyActivityExp ?? 0, 0, 100000000, 0);
  const weekKeyValid =
    typeof entry.weeklyGemsWeekKey === 'string' &&
    /^[0-9]{4}-W[0-5][0-9]$/.test(entry.weeklyGemsWeekKey);
  const expWeekKeyValid =
    typeof entry.weeklyExpWeekKey === 'string' &&
    /^[0-9]{4}-W[0-5][0-9]$/.test(entry.weeklyExpWeekKey);
  const expMonthKeyValid =
    typeof entry.monthlyExpMonthKey === 'string' &&
    /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(entry.monthlyExpMonthKey);
  const candidateFirstLogin = toSafePastFirestoreTimestamp(entry.firstLoginAt);
  const candidateLastLogin = toSafePastFirestoreTimestamp(entry.lastLoginAt);
  const safePilotEquipped = sanitizeLeaderboardPilotEquipped(entry.pilotEquipped);
  const safeEarnedBadges =
    entry.earnedBadges !== undefined ? sanitizeEarnedLevelBadges(entry.earnedBadges) : undefined;

  const baseMutableFields: Record<string, unknown> = {
    displayName: truncate(entry.displayName.trim() || 'Phi công tập sự', 100) || 'Phi công tập sự',
    currentLevel: safeLevel,
    completedLessons: safeClampedInt(Math.round(entry.completedLessons), 0, 500, 0),
    totalLessons: safeClampedInt(Math.round(entry.totalLessons), 1, 500, 1),
    completionPercent: safeClampedInt(Math.round(entry.completionPercent), 0, 100, 0),
    learnedVocabCount: safeClampedInt(Math.round(entry.learnedVocabCount), 0, 5000, 0),
    averageQuizScore: safeClampedInt(Math.round(entry.averageQuizScore), 0, 100, 0),
    streakDays: safeClampedInt(Math.round(entry.streakDays), 0, 10000, 0),
    gemsEarned: safeGemsEarned,
    availableGems: safeAvailableGems,
    ...(safeExpPoints !== undefined ? { expPoints: safeExpPoints } : {}),
    isPublic: entry.isPublic ?? true,
    updatedAt: serverTimestamp(),
  };

  if (safePilotEquipped) {
    baseMutableFields.pilotEquipped = safePilotEquipped;
  }
  if (safeEarnedBadges !== undefined) {
    baseMutableFields.earnedBadges = safeEarnedBadges;
  }
  if (entry.avatarUrl !== undefined) {
    baseMutableFields.avatarUrl = sanitizeAvatarUrl(entry.avatarUrl);
  }

  try {
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch (readErr) {
      if (isFirestoreQuotaError(readErr)) {
        throw readErr;
      }
      snap = await getDoc(ref);
    }
    const resolvedMetrics: {
      weeklyGems?: number;
      weeklyGemsWeekKey?: string;
      weeklyGemsBaseline?: number;
      weeklyExp?: number;
      weeklyExpWeekKey?: string;
      weeklyExpBaseline?: number;
      weeklyExpHistory?: Record<string, number>;
      monthlyExp?: number;
      monthlyExpMonthKey?: string;
      monthlyExpBaseline?: number;
      monthlyExpHistory?: Record<string, number>;
    } = {};

    if (snap.exists()) {
      const existingData = snap.data() as Partial<LeaderboardEntryDoc>;
      const existingAccess =
        typeof existingData.totalAccessSeconds === 'number' &&
        Number.isFinite(existingData.totalAccessSeconds)
          ? Math.max(0, Math.min(315360000, Math.floor(existingData.totalAccessSeconds)))
          : 0;
      const updatePayload: Record<string, unknown> = {
        ...baseMutableFields,
        totalAccessSeconds: Math.min(315360000, Math.max(existingAccess, safeAccessSeconds)),
      };

      if (weekKeyValid && entry.weeklyGemsWeekKey) {
        const sameWeek = existingData.weeklyGemsWeekKey === entry.weeklyGemsWeekKey;
        const existingBaseline =
          sameWeek &&
          typeof existingData.weeklyGemsBaseline === 'number' &&
          Number.isFinite(existingData.weeklyGemsBaseline)
            ? Math.max(0, Math.min(10000000, Math.floor(existingData.weeklyGemsBaseline)))
            : Math.max(0, safeGemsEarned - safeActivityWeekly);
        const existingWeekly =
          sameWeek &&
          typeof existingData.weeklyGems === 'number' &&
          Number.isFinite(existingData.weeklyGems)
            ? Math.max(0, Math.min(10000000, Math.floor(existingData.weeklyGems)))
            : 0;
        const deltaFromBaseline = Math.max(0, safeGemsEarned - existingBaseline);
        const nextWeeklyGems = Math.min(
          10000000,
          Math.max(existingWeekly, safeActivityWeekly, deltaFromBaseline)
        );
        updatePayload.weeklyGems = nextWeeklyGems;
        updatePayload.weeklyGemsWeekKey = entry.weeklyGemsWeekKey;
        updatePayload.weeklyGemsBaseline = existingBaseline;
        resolvedMetrics.weeklyGems = nextWeeklyGems;
        resolvedMetrics.weeklyGemsWeekKey = entry.weeklyGemsWeekKey;
        resolvedMetrics.weeklyGemsBaseline = existingBaseline;
      }

      const existingUpdatedMs = toTimestampMillis(existingData.updatedAt);
      const existingStoredExp =
        typeof existingData.expPoints === 'number' &&
        Number.isFinite(existingData.expPoints) &&
        existingData.expPoints >= 0
          ? Math.min(100000000, Math.floor(existingData.expPoints))
          : null;

      if (safeExpPoints !== undefined && expWeekKeyValid && entry.weeklyExpWeekKey) {
        const sameExpWeek = existingData.weeklyExpWeekKey === entry.weeklyExpWeekKey;
        const currentWeekWindow = getCurrentIsoWeekInfo();
        const priorUpdatedInCurrentWeek =
          existingUpdatedMs !== null &&
          existingUpdatedMs >= currentWeekWindow.weekStartMs &&
          existingUpdatedMs <= currentWeekWindow.weekEndMs;
        const fallbackWeekBaseline =
          !sameExpWeek && priorUpdatedInCurrentWeek && existingStoredExp !== null && existingStoredExp <= safeExpPoints
            ? Math.min(Math.max(0, safeExpPoints - safeActivityWeeklyExp), existingStoredExp)
            : Math.max(0, safeExpPoints - safeActivityWeeklyExp);
        const existingExpBaseline =
          sameExpWeek &&
          typeof existingData.weeklyExpBaseline === 'number' &&
          Number.isFinite(existingData.weeklyExpBaseline)
            ? Math.max(0, Math.min(100000000, Math.floor(existingData.weeklyExpBaseline)))
            : fallbackWeekBaseline;
        const existingWeeklyExp =
          sameExpWeek &&
          typeof existingData.weeklyExp === 'number' &&
          Number.isFinite(existingData.weeklyExp)
            ? Math.max(0, Math.min(100000000, Math.floor(existingData.weeklyExp)))
            : 0;
        const deltaWeeklyExp = Math.max(0, safeExpPoints - existingExpBaseline);
        const nextWeeklyExp = Math.min(
          100000000,
          Math.max(existingWeeklyExp, safeActivityWeeklyExp, deltaWeeklyExp)
        );
        updatePayload.weeklyExp = nextWeeklyExp;
        updatePayload.weeklyExpWeekKey = entry.weeklyExpWeekKey;
        updatePayload.weeklyExpBaseline = existingExpBaseline;
        resolvedMetrics.weeklyExp = nextWeeklyExp;
        resolvedMetrics.weeklyExpWeekKey = entry.weeklyExpWeekKey;
        resolvedMetrics.weeklyExpBaseline = existingExpBaseline;

        const priorWeeklySnapshotMap: Record<string, number> = {};
        if (
          typeof existingData.weeklyExpWeekKey === 'string' &&
          /^[0-9]{4}-W[0-5][0-9]$/.test(existingData.weeklyExpWeekKey) &&
          typeof existingData.weeklyExp === 'number' &&
          Number.isFinite(existingData.weeklyExp) &&
          existingData.weeklyExp >= 0
        ) {
          priorWeeklySnapshotMap[existingData.weeklyExpWeekKey] = Math.min(
            100000000,
            Math.floor(existingData.weeklyExp)
          );
        }
        const mergedWeeklyHistory = mergeWeeklyExpHistory(
          existingData.weeklyExpHistory,
          priorWeeklySnapshotMap,
          entry.weeklyExpHistorySeed,
          { [entry.weeklyExpWeekKey]: nextWeeklyExp }
        );
        if (Object.keys(mergedWeeklyHistory).length > 0) {
          updatePayload.weeklyExpHistory = mergedWeeklyHistory;
          resolvedMetrics.weeklyExpHistory = mergedWeeklyHistory;
        }
      }

      if (safeExpPoints !== undefined && expMonthKeyValid && entry.monthlyExpMonthKey) {
        const sameExpMonth = existingData.monthlyExpMonthKey === entry.monthlyExpMonthKey;
        const currentMonthWindow = getCurrentMonthInfo();
        const priorUpdatedInCurrentMonth =
          existingUpdatedMs !== null &&
          existingUpdatedMs >= currentMonthWindow.monthStartMs &&
          existingUpdatedMs <= currentMonthWindow.monthEndMs;
        const fallbackMonthBaseline =
          !sameExpMonth && priorUpdatedInCurrentMonth && existingStoredExp !== null && existingStoredExp <= safeExpPoints
            ? Math.min(Math.max(0, safeExpPoints - safeActivityMonthlyExp), existingStoredExp)
            : Math.max(0, safeExpPoints - safeActivityMonthlyExp);
        const existingMonthBaseline =
          sameExpMonth &&
          typeof existingData.monthlyExpBaseline === 'number' &&
          Number.isFinite(existingData.monthlyExpBaseline)
            ? Math.max(0, Math.min(100000000, Math.floor(existingData.monthlyExpBaseline)))
            : fallbackMonthBaseline;
        const existingMonthlyExp =
          sameExpMonth &&
          typeof existingData.monthlyExp === 'number' &&
          Number.isFinite(existingData.monthlyExp)
            ? Math.max(0, Math.min(100000000, Math.floor(existingData.monthlyExp)))
            : 0;
        const deltaMonthlyExp = Math.max(0, safeExpPoints - existingMonthBaseline);
        const nextMonthlyExp = Math.min(
          100000000,
          Math.max(existingMonthlyExp, safeActivityMonthlyExp, deltaMonthlyExp)
        );
        updatePayload.monthlyExp = nextMonthlyExp;
        updatePayload.monthlyExpMonthKey = entry.monthlyExpMonthKey;
        updatePayload.monthlyExpBaseline = existingMonthBaseline;
        resolvedMetrics.monthlyExp = nextMonthlyExp;
        resolvedMetrics.monthlyExpMonthKey = entry.monthlyExpMonthKey;
        resolvedMetrics.monthlyExpBaseline = existingMonthBaseline;

        const priorSnapshotMap: Record<string, number> = {};
        if (
          typeof existingData.monthlyExpMonthKey === 'string' &&
          /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(existingData.monthlyExpMonthKey) &&
          typeof existingData.monthlyExp === 'number' &&
          Number.isFinite(existingData.monthlyExp) &&
          existingData.monthlyExp >= 0
        ) {
          priorSnapshotMap[existingData.monthlyExpMonthKey] = Math.min(
            100000000,
            Math.floor(existingData.monthlyExp)
          );
        }
        const mergedHistory = mergeMonthlyExpHistory(
          existingData.monthlyExpHistory,
          priorSnapshotMap,
          entry.monthlyExpHistorySeed,
          { [entry.monthlyExpMonthKey]: nextMonthlyExp }
        );
        if (Object.keys(mergedHistory).length > 0) {
          updatePayload.monthlyExpHistory = mergedHistory;
          resolvedMetrics.monthlyExpHistory = mergedHistory;
        }
      }

      // Only backfill firstLoginAt if not already recorded (immutable once set)
      if (!existingData.firstLoginAt && candidateFirstLogin) {
        updatePayload.firstLoginAt = candidateFirstLogin;
      }
      if (candidateLastLogin) {
        updatePayload.lastLoginAt = candidateLastLogin;
      }
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        uid: entry.uid,
        ...baseMutableFields,
        totalAccessSeconds: safeAccessSeconds,
        firstLoginAt: candidateFirstLogin ?? serverTimestamp(),
        lastLoginAt: candidateLastLogin ?? serverTimestamp(),
      };
      if (weekKeyValid && entry.weeklyGemsWeekKey) {
        const baseline = Math.max(0, safeGemsEarned - safeActivityWeekly);
        const nextWeeklyGems = Math.min(10000000, Math.max(safeActivityWeekly, safeGemsEarned - baseline));
        createPayload.weeklyGems = nextWeeklyGems;
        createPayload.weeklyGemsWeekKey = entry.weeklyGemsWeekKey;
        createPayload.weeklyGemsBaseline = baseline;
        resolvedMetrics.weeklyGems = nextWeeklyGems;
        resolvedMetrics.weeklyGemsWeekKey = entry.weeklyGemsWeekKey;
        resolvedMetrics.weeklyGemsBaseline = baseline;
      }
      if (safeExpPoints !== undefined && expWeekKeyValid && entry.weeklyExpWeekKey) {
        const expWeekBase = Math.max(0, safeExpPoints - safeActivityWeeklyExp);
        const nextWeeklyExp = Math.min(100000000, Math.max(safeActivityWeeklyExp, safeExpPoints - expWeekBase));
        createPayload.weeklyExp = nextWeeklyExp;
        createPayload.weeklyExpWeekKey = entry.weeklyExpWeekKey;
        createPayload.weeklyExpBaseline = expWeekBase;
        resolvedMetrics.weeklyExp = nextWeeklyExp;
        resolvedMetrics.weeklyExpWeekKey = entry.weeklyExpWeekKey;
        resolvedMetrics.weeklyExpBaseline = expWeekBase;

        const mergedWeeklyHistory = mergeWeeklyExpHistory(entry.weeklyExpHistorySeed, {
          [entry.weeklyExpWeekKey]: nextWeeklyExp,
        });
        if (Object.keys(mergedWeeklyHistory).length > 0) {
          createPayload.weeklyExpHistory = mergedWeeklyHistory;
          resolvedMetrics.weeklyExpHistory = mergedWeeklyHistory;
        }
      }
      if (safeExpPoints !== undefined && expMonthKeyValid && entry.monthlyExpMonthKey) {
        const expMonthBase = Math.max(0, safeExpPoints - safeActivityMonthlyExp);
        const nextMonthlyExp = Math.min(100000000, Math.max(safeActivityMonthlyExp, safeExpPoints - expMonthBase));
        createPayload.monthlyExp = nextMonthlyExp;
        createPayload.monthlyExpMonthKey = entry.monthlyExpMonthKey;
        createPayload.monthlyExpBaseline = expMonthBase;
        resolvedMetrics.monthlyExp = nextMonthlyExp;
        resolvedMetrics.monthlyExpMonthKey = entry.monthlyExpMonthKey;
        resolvedMetrics.monthlyExpBaseline = expMonthBase;

        const mergedHistory = mergeMonthlyExpHistory(entry.monthlyExpHistorySeed, {
          [entry.monthlyExpMonthKey]: nextMonthlyExp,
        });
        if (Object.keys(mergedHistory).length > 0) {
          createPayload.monthlyExpHistory = mergedHistory;
          resolvedMetrics.monthlyExpHistory = mergedHistory;
        }
      }
      await setDoc(ref, createPayload);
    }
    clearLeaderboardCache();
    return Object.keys(resolvedMetrics).length > 0 ? resolvedMetrics : undefined;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminSyncAllUsersLeaderboard(
  publishedLessons: LessonDoc[]
): Promise<{ syncedUsers: number; removedOrphans: number; totalLessons: number }> {
  const effectiveLessons =
    publishedLessons.length > 0
      ? publishedLessons.filter((l) => l.isPublished !== false)
      : ALL_DEFAULT_LESSONS;

  const totalLessons = Math.max(1, Math.min(500, effectiveLessons.length));
  const totalVocab = Math.max(
    1,
    effectiveLessons.reduce((sum, l) => sum + l.vocabulary.length, 0)
  );
  const validLessonIds = new Set(effectiveLessons.map((l) => l.lessonId));

  try {
    const [usersSnap, progressSnap, vocabSnap, quizSnap, leaderboardSnap, hangarSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'user_progress')),
      getDocs(collection(db, 'user_vocabulary')),
      getDocs(collection(db, 'quiz_results')),
      getDocs(collection(db, 'leaderboard')),
      getDocs(collection(db, 'pilot_hangar')).catch(() => null),
    ]);

    const hangarByUid = new Map<
      string,
      { equipped?: LeaderboardPilotEquipped; spentGems: number; bonusGems: number; bonusExp: number }
    >();
    if (hangarSnap) {
      hangarSnap.docs.forEach((d) => {
        const h = d.data() as Partial<PilotHangarDoc>;
        hangarByUid.set(d.id, {
          equipped: sanitizeLeaderboardPilotEquipped(h.equipped),
          spentGems:
            typeof h.spentGems === 'number' && Number.isFinite(h.spentGems)
              ? Math.max(0, Math.floor(h.spentGems))
              : 0,
          bonusGems:
            typeof h.bonusGems === 'number' && Number.isFinite(h.bonusGems)
              ? Math.max(0, Math.floor(h.bonusGems))
              : 0,
          bonusExp:
            typeof h.bonusExp === 'number' && Number.isFinite(h.bonusExp)
              ? Math.max(0, Math.floor(h.bonusExp))
              : 0,
        });
      });
    }

    const completedLessonsByUid = new Map<string, Set<string>>();
    const progressMapByUid = new Map<string, Record<string, UserProgressDoc>>();
    progressSnap.docs.forEach((d) => {
      const p = d.data() as Partial<UserProgressDoc>;
      if (!p.uid || !p.lessonId) return;
      let userProgMap = progressMapByUid.get(p.uid);
      if (!userProgMap) {
        userProgMap = {};
        progressMapByUid.set(p.uid, userProgMap);
      }
      userProgMap[p.lessonId] = {
        uid: p.uid,
        lessonId: p.lessonId,
        levelId: p.levelId ?? 'A1',
        vocabularyLearned: Array.isArray(p.vocabularyLearned) ? p.vocabularyLearned : [],
        lessonCompleted: Boolean(p.lessonCompleted),
        quizBestScore: typeof p.quizBestScore === 'number' ? p.quizBestScore : 0,
        quizAttempts: typeof p.quizAttempts === 'number' ? p.quizAttempts : 0,
        ...(p.lastStudyAt ? { lastStudyAt: p.lastStudyAt } : {}),
      };
      if (!p.lessonCompleted) return;
      if (validLessonIds.size > 0 && !validLessonIds.has(p.lessonId)) return;
      let set = completedLessonsByUid.get(p.uid);
      if (!set) {
        set = new Set<string>();
        completedLessonsByUid.set(p.uid, set);
      }
      set.add(p.lessonId);
    });

    const learnedVocabByUid = new Map<string, number>();
    const vocabMapByUid = new Map<string, Record<string, UserVocabularyDoc>>();
    vocabSnap.docs.forEach((d) => {
      const v = d.data() as Partial<UserVocabularyDoc>;
      if (!v.uid) return;
      if (v.isLearned) {
        learnedVocabByUid.set(v.uid, (learnedVocabByUid.get(v.uid) ?? 0) + 1);
      }
      let userVocabMap = vocabMapByUid.get(v.uid);
      if (!userVocabMap) {
        userVocabMap = {};
        vocabMapByUid.set(v.uid, userVocabMap);
      }
      const vKey = v.vocabularyId || d.id;
      userVocabMap[vKey] = {
        uid: v.uid,
        vocabularyId: vKey,
        lessonId: v.lessonId ?? '',
        levelId: v.levelId ?? 'A1',
        word: v.word ?? '',
        ipa: v.ipa ?? '',
        partOfSpeech: v.partOfSpeech ?? '',
        meaningVi: v.meaningVi ?? '',
        exampleEn: v.exampleEn ?? '',
        exampleVi: v.exampleVi ?? '',
        isFavorite: Boolean(v.isFavorite),
        isLearned: Boolean(v.isLearned),
        ...(v.updatedAt ? { updatedAt: v.updatedAt } : {}),
      };
    });

    const quizScoresByUid = new Map<string, { sum: number; count: number; durationSeconds: number }>();
    const quizResultsByUid = new Map<string, QuizResultDoc[]>();
    quizSnap.docs.forEach((d) => {
      const q = d.data() as Partial<QuizResultDoc>;
      if (!q.uid || typeof q.score !== 'number' || !Number.isFinite(q.score)) return;
      const cur = quizScoresByUid.get(q.uid) ?? { sum: 0, count: 0, durationSeconds: 0 };
      cur.sum += q.score;
      cur.count += 1;
      if (typeof q.durationSeconds === 'number' && Number.isFinite(q.durationSeconds) && q.durationSeconds > 0) {
        cur.durationSeconds += Math.floor(q.durationSeconds);
      }
      quizScoresByUid.set(q.uid, cur);

      let list = quizResultsByUid.get(q.uid);
      if (!list) {
        list = [];
        quizResultsByUid.set(q.uid, list);
      }
      list.push({
        uid: q.uid,
        lessonId: q.lessonId ?? '',
        lessonTitle: q.lessonTitle ?? '',
        levelId: q.levelId ?? 'A1',
        score: q.score,
        totalQuestions: typeof q.totalQuestions === 'number' ? q.totalQuestions : 0,
        correctAnswers: typeof q.correctAnswers === 'number' ? q.correctAnswers : 0,
        wrongAnswers: typeof q.wrongAnswers === 'number' ? q.wrongAnswers : 0,
        rating: q.rating ?? 'Good',
        durationSeconds: typeof q.durationSeconds === 'number' ? q.durationSeconds : 0,
        ...(q.completedAt ? { completedAt: q.completedAt } : {}),
      });
    });

    const existingLeaderboardMap = new Map<string, LeaderboardEntryDoc>();
    leaderboardSnap.docs.forEach((d) => {
      existingLeaderboardMap.set(d.id, d.data() as LeaderboardEntryDoc);
    });

    const validUserDocs = usersSnap.docs
      .filter((d) => VALID_FIRESTORE_ID_REGEX.test(d.id))
      .map((d) => ({ id: d.id, data: d.data() as Partial<UserProfile> }));

    const validUserIds = new Set(validUserDocs.map((u) => u.id));
    let syncedUsers = 0;

    const buildEntryPayload = (uid: string, user: Partial<UserProfile>) => {
      const existingEntry = existingLeaderboardMap.get(uid);
      const completedLessons = Math.min(500, completedLessonsByUid.get(uid)?.size ?? 0);
      const learnedVocabCount = Math.min(5000, learnedVocabByUid.get(uid) ?? 0);
      const quizAgg = quizScoresByUid.get(uid);
      const averageQuizScore =
        quizAgg && quizAgg.count > 0
          ? Math.min(100, Math.max(0, Math.round(quizAgg.sum / quizAgg.count)))
          : 0;

      const lessonRatio = Math.min(1, completedLessons / totalLessons);
      const vocabRatio = Math.min(1, learnedVocabCount / totalVocab);
      const completionPercent = Math.min(
        100,
        Math.max(0, Math.round((lessonRatio * 0.6 + vocabRatio * 0.4) * 100))
      );

      const safeLevel: LearnerCEFRLevel =
        user.currentLevel === 'A2' ||
        user.currentLevel === 'B1' ||
        user.currentLevel === 'B2' ||
        user.currentLevel === 'C1'
          ? user.currentLevel
          : 'A1';

      const rawName =
        (typeof user.fullName === 'string' && user.fullName.trim()) ||
        (typeof user.email === 'string' && user.email.split('@')[0]?.trim()) ||
        'Phi công tập sự';
      const safeName = truncate(rawName, 100) || 'Phi công tập sự';

      const rawStreak = Number(user.streakDays);
      const safeStreak = Number.isFinite(rawStreak)
        ? Math.max(0, Math.min(10000, Math.round(rawStreak)))
        : 1;

      const userTrackedSec =
        typeof user.totalAccessSeconds === 'number' && Number.isFinite(user.totalAccessSeconds)
          ? Math.floor(user.totalAccessSeconds)
          : 0;
      const existingLeaderboardSec =
        typeof existingEntry?.totalAccessSeconds === 'number' &&
        Number.isFinite(existingEntry.totalAccessSeconds)
          ? Math.floor(existingEntry.totalAccessSeconds)
          : 0;
      const quizFloorSec = quizAgg?.durationSeconds ?? 0;
      const totalAccessSeconds = Math.max(
        0,
        Math.min(315360000, Math.max(userTrackedSec, existingLeaderboardSec, quizFloorSec))
      );

      const firstLoginTs =
        toSafePastFirestoreTimestamp(existingEntry?.firstLoginAt) ??
        toSafePastFirestoreTimestamp(user.createdAt);
      const lastLoginTs =
        toSafePastFirestoreTimestamp(user.lastLogin) ??
        toSafePastFirestoreTimestamp(existingEntry?.lastLoginAt) ??
        firstLoginTs;

      const hangarInfo = hangarByUid.get(uid);
      const exactBreakdown = computeGemBreakdown({
        profile: {
          uid,
          fullName: safeName,
          email: typeof user.email === 'string' ? user.email : '',
          currentLevel: safeLevel,
          streakDays: safeStreak,
          lastStudyDate: typeof user.lastStudyDate === 'string' ? user.lastStudyDate : '',
          dailyGoalMinutes: typeof user.dailyGoalMinutes === 'number' ? user.dailyGoalMinutes : 20,
          reminderEnabled: Boolean(user.reminderEnabled),
          totalAccessSeconds: userTrackedSec,
        },
        lessons: effectiveLessons,
        progressMap: progressMapByUid.get(uid) ?? {},
        vocabMap: vocabMapByUid.get(uid) ?? {},
        quizResults: quizResultsByUid.get(uid) ?? [],
        bonusGems: hangarInfo?.bonusGems ?? 0,
        spentGems: hangarInfo?.spentGems ?? 0,
      });
      const gemsEarned = Math.max(0, Math.min(10000000, Math.floor(exactBreakdown.totalEarned)));
      const availableGems = Math.max(0, Math.min(10000000, Math.floor(exactBreakdown.availableGems)));
      const exactExpBreakdown = computeExpBreakdown({
        lessons: effectiveLessons,
        progressMap: progressMapByUid.get(uid) ?? {},
        vocabMap: vocabMapByUid.get(uid) ?? {},
        quizResults: quizResultsByUid.get(uid) ?? [],
        bonusExp: hangarInfo?.bonusExp ?? 0,
      });
      const expPoints = Math.max(0, Math.min(100000000, Math.floor(exactExpBreakdown.totalExp)));

      const earnedBadges = computeEarnedLevelBadgeIds({
        lessons: effectiveLessons,
        progressMap: progressMapByUid.get(uid) ?? {},
      });

      const syncedPilotEquipped =
        hangarInfo?.equipped ??
        sanitizeLeaderboardPilotEquipped(existingEntry?.pilotEquipped);

      const payload: Record<string, unknown> = {
        displayName: safeName,
        currentLevel: safeLevel,
        completedLessons,
        totalLessons,
        completionPercent,
        learnedVocabCount,
        averageQuizScore,
        streakDays: safeStreak,
        totalAccessSeconds,
        gemsEarned,
        availableGems,
        expPoints,
        earnedBadges,
        isPublic: true,
        updatedAt: serverTimestamp(),
      };
      if (
        typeof existingEntry?.weeklyGems === 'number' &&
        Number.isFinite(existingEntry.weeklyGems) &&
        typeof existingEntry?.weeklyGemsWeekKey === 'string' &&
        /^[0-9]{4}-W[0-5][0-9]$/.test(existingEntry.weeklyGemsWeekKey)
      ) {
        payload.weeklyGems = Math.max(0, Math.min(10000000, Math.floor(existingEntry.weeklyGems)));
        payload.weeklyGemsWeekKey = existingEntry.weeklyGemsWeekKey;
        if (
          typeof existingEntry.weeklyGemsBaseline === 'number' &&
          Number.isFinite(existingEntry.weeklyGemsBaseline)
        ) {
          payload.weeklyGemsBaseline = Math.max(
            0,
            Math.min(10000000, Math.floor(existingEntry.weeklyGemsBaseline))
          );
        }
      }
      if (
        typeof existingEntry?.weeklyExp === 'number' &&
        Number.isFinite(existingEntry.weeklyExp) &&
        typeof existingEntry?.weeklyExpWeekKey === 'string' &&
        /^[0-9]{4}-W[0-5][0-9]$/.test(existingEntry.weeklyExpWeekKey)
      ) {
        payload.weeklyExp = Math.max(0, Math.min(100000000, Math.floor(existingEntry.weeklyExp)));
        payload.weeklyExpWeekKey = existingEntry.weeklyExpWeekKey;
        if (
          typeof existingEntry.weeklyExpBaseline === 'number' &&
          Number.isFinite(existingEntry.weeklyExpBaseline)
        ) {
          payload.weeklyExpBaseline = Math.max(
            0,
            Math.min(100000000, Math.floor(existingEntry.weeklyExpBaseline))
          );
        }
      }
      if (
        typeof existingEntry?.monthlyExp === 'number' &&
        Number.isFinite(existingEntry.monthlyExp) &&
        typeof existingEntry?.monthlyExpMonthKey === 'string' &&
        /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(existingEntry.monthlyExpMonthKey)
      ) {
        payload.monthlyExp = Math.max(0, Math.min(100000000, Math.floor(existingEntry.monthlyExp)));
        payload.monthlyExpMonthKey = existingEntry.monthlyExpMonthKey;
        if (
          typeof existingEntry.monthlyExpBaseline === 'number' &&
          Number.isFinite(existingEntry.monthlyExpBaseline)
        ) {
          payload.monthlyExpBaseline = Math.max(
            0,
            Math.min(100000000, Math.floor(existingEntry.monthlyExpBaseline))
          );
        }
      }
      const computedWeeklyHistory = calculateWeeklyExpHistoryMap({
        lessons: effectiveLessons,
        progressMap: progressMapByUid.get(uid) ?? {},
        vocabMap: vocabMapByUid.get(uid) ?? {},
        quizResults: quizResultsByUid.get(uid) ?? [],
        toMillis: toTimestampMillis,
      });
      const existingCurrentWeekPair: Record<string, number> =
        typeof payload.weeklyExpWeekKey === 'string' && typeof payload.weeklyExp === 'number'
          ? { [payload.weeklyExpWeekKey]: payload.weeklyExp }
          : {};
      const mergedWeeklyHistory = mergeWeeklyExpHistory(
        sanitizeWeeklyExpHistory(existingEntry?.weeklyExpHistory),
        existingCurrentWeekPair,
        computedWeeklyHistory
      );
      if (Object.keys(mergedWeeklyHistory).length > 0) {
        payload.weeklyExpHistory = mergedWeeklyHistory;
      }
      const computedMonthlyHistory = calculateMonthlyExpHistoryMap({
        lessons: effectiveLessons,
        progressMap: progressMapByUid.get(uid) ?? {},
        vocabMap: vocabMapByUid.get(uid) ?? {},
        quizResults: quizResultsByUid.get(uid) ?? [],
        toMillis: toTimestampMillis,
      });
      const existingCurrentMonthPair: Record<string, number> =
        typeof payload.monthlyExpMonthKey === 'string' && typeof payload.monthlyExp === 'number'
          ? { [payload.monthlyExpMonthKey]: payload.monthlyExp }
          : {};
      const mergedMonthlyHistory = mergeMonthlyExpHistory(
        sanitizeMonthlyExpHistory(existingEntry?.monthlyExpHistory),
        existingCurrentMonthPair,
        computedMonthlyHistory
      );
      if (Object.keys(mergedMonthlyHistory).length > 0) {
        payload.monthlyExpHistory = mergedMonthlyHistory;
      }
      if (firstLoginTs) {
        payload.firstLoginAt = firstLoginTs;
      }
      if (lastLoginTs) {
        payload.lastLoginAt = lastLoginTs;
      }
      if (syncedPilotEquipped) {
        payload.pilotEquipped = syncedPilotEquipped;
      }
      const syncedAvatar = sanitizeAvatarUrl(user.avatarUrl ?? existingEntry?.avatarUrl);
      if (syncedAvatar || user.avatarUrl === '') {
        payload.avatarUrl = syncedAvatar;
      }
      return payload;
    };

    // Only upsert user accounts that are missing or whose fields actually changed
    const docsToWrite = validUserDocs.filter(({ id: uid, data: user }) => {
      const existing = existingLeaderboardMap.get(uid);
      if (!existing || existing.uid !== uid) return true;
      const next = buildEntryPayload(uid, user);
      const existingFirstMs = toTimestampMillis(existing.firstLoginAt);
      const nextFirstMs = toTimestampMillis(next.firstLoginAt);
      const existingLastMs = toTimestampMillis(existing.lastLoginAt);
      const nextLastMs = toTimestampMillis(next.lastLoginAt);
      const existingPilotKey = existing.pilotEquipped
        ? JSON.stringify(existing.pilotEquipped)
        : '';
      const nextPilotKey = next.pilotEquipped
        ? JSON.stringify(next.pilotEquipped)
        : '';
      const existingBadgesKey = Array.isArray(existing.earnedBadges)
        ? existing.earnedBadges.join(',')
        : '__UNSET__';
      const nextBadgesKey = Array.isArray(next.earnedBadges)
        ? (next.earnedBadges as string[]).join(',')
        : '';
      const existingHistoryKey = existing.monthlyExpHistory
        ? JSON.stringify(sanitizeMonthlyExpHistory(existing.monthlyExpHistory))
        : '';
      const nextHistoryKey = next.monthlyExpHistory
        ? JSON.stringify(next.monthlyExpHistory)
        : '';
      const existingWeeklyHistoryKey = existing.weeklyExpHistory
        ? JSON.stringify(sanitizeWeeklyExpHistory(existing.weeklyExpHistory))
        : '';
      const nextWeeklyHistoryKey = next.weeklyExpHistory
        ? JSON.stringify(next.weeklyExpHistory)
        : '';
      return (
        existing.displayName !== next.displayName ||
        existing.currentLevel !== next.currentLevel ||
        existing.completedLessons !== next.completedLessons ||
        existing.totalLessons !== next.totalLessons ||
        existing.completionPercent !== next.completionPercent ||
        existing.learnedVocabCount !== next.learnedVocabCount ||
        existing.averageQuizScore !== next.averageQuizScore ||
        existing.streakDays !== next.streakDays ||
        (existing.totalAccessSeconds ?? 0) !== (next.totalAccessSeconds as number) ||
        (existing.gemsEarned ?? -1) !== (next.gemsEarned as number) ||
        (existing.availableGems ?? -1) !== (next.availableGems as number) ||
        existingBadgesKey !== nextBadgesKey ||
        (existingFirstMs === null && nextFirstMs !== null) ||
        (nextLastMs !== null && existingLastMs !== nextLastMs) ||
        existingPilotKey !== nextPilotKey ||
        existingHistoryKey !== nextHistoryKey ||
        existingWeeklyHistoryKey !== nextWeeklyHistoryKey ||
        existing.isPublic !== true
      );
    });

    syncedUsers = validUserDocs.length - docsToWrite.length;

    // Upsert changed/missing user accounts in batches of 150, with resilient per-doc fallback
    for (let i = 0; i < docsToWrite.length; i += 150) {
      const chunk = docsToWrite.slice(i, i + 150);
      const batch = writeBatch(db);

      for (const { id: uid, data: user } of chunk) {
        const ref = doc(db, 'leaderboard', uid);
        const existingEntry = existingLeaderboardMap.get(uid);
        const mutableFields = buildEntryPayload(uid, user);

        if (existingEntry && existingEntry.uid === uid) {
          batch.update(ref, mutableFields);
        } else {
          batch.set(ref, {
            uid,
            ...mutableFields,
          });
        }
      }

      try {
        await batch.commit();
        syncedUsers += chunk.length;
      } catch (batchErr) {
        if (isFirestoreQuotaError(batchErr)) {
          throw batchErr;
        }
        // Fallback to per-document sync so one malformed legacy doc never blocks the rest
        for (const { id: uid, data: user } of chunk) {
          try {
            const ref = doc(db, 'leaderboard', uid);
            const existingEntry = existingLeaderboardMap.get(uid);
            const mutableFields = buildEntryPayload(uid, user);
            if (existingEntry && existingEntry.uid === uid) {
              await updateDoc(ref, mutableFields);
            } else {
              await setDoc(ref, { uid, ...mutableFields });
            }
            syncedUsers += 1;
          } catch (docErr) {
            if (isFirestoreQuotaError(docErr)) {
              throw docErr;
            }
            console.warn(`Skipped leaderboard sync for user ${uid}:`, docErr);
          }
        }
      }
    }

    // Remove orphan leaderboard docs whose user account no longer exists in /users
    const orphanIds = Array.from(existingLeaderboardMap.keys()).filter(
      (id) => !validUserIds.has(id) && VALID_FIRESTORE_ID_REGEX.test(id)
    );
    let removedOrphans = 0;
    for (let i = 0; i < orphanIds.length; i += 150) {
      const chunk = orphanIds.slice(i, i + 150);
      const delBatch = writeBatch(db);
      chunk.forEach((id) => delBatch.delete(doc(db, 'leaderboard', id)));
      try {
        await delBatch.commit();
        removedOrphans += chunk.length;
      } catch (delErr) {
        if (isFirestoreQuotaError(delErr)) {
          throw delErr;
        }
        console.warn('Failed to remove orphan leaderboard docs:', delErr);
      }
    }

    clearLeaderboardCache();
    return { syncedUsers, removedOrphans, totalLessons };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'leaderboard');
  }
}

// --- User Feedback & Admin Triage (On-Demand Reads to Conserve Quota) ---

const VALID_FEEDBACK_CATEGORIES: FeedbackCategory[] = ['bug', 'content', 'feature', 'ui_ux', 'other'];
const VALID_FEEDBACK_STATUSES: FeedbackStatus[] = ['new', 'reviewing', 'resolved', 'closed'];

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis?: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export interface SubmitUserFeedbackInput {
  category: FeedbackCategory;
  contextPage: string;
  title: string;
  content: string;
  rating: number;
}

export async function submitUserFeedback(
  profile: UserProfile,
  input: SubmitUserFeedbackInput
): Promise<UserFeedbackDoc> {
  const safeTitle = truncate(input.title.trim(), 120);
  const safeContent = truncate(input.content.trim(), 2000);
  if (safeTitle.length < 3) {
    throw new Error('Tiêu đề góp ý cần ít nhất 3 ký tự.');
  }
  if (safeContent.length < 5) {
    throw new Error('Nội dung góp ý cần ít nhất 5 ký tự.');
  }

  const feedbackId = `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const safeCategory: FeedbackCategory = VALID_FEEDBACK_CATEGORIES.includes(input.category)
    ? input.category
    : 'other';
  const safeLevel: LearnerCEFRLevel =
    profile.currentLevel === 'A2' ||
    profile.currentLevel === 'B1' ||
    profile.currentLevel === 'B2' ||
    profile.currentLevel === 'C1'
      ? profile.currentLevel
      : 'A1';
  const safeRating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  const safeName = truncate(profile.fullName.trim() || 'Phi công tập sự', 100) || 'Phi công tập sự';
  const safeEmail = truncate(profile.email.trim() || 'learner@example.com', 200);
  const safeContext = truncate(input.contextPage.trim(), 80);

  const payload = {
    uid: profile.uid,
    userName: safeName,
    userEmail: safeEmail,
    userLevel: safeLevel,
    category: safeCategory,
    contextPage: safeContext,
    title: safeTitle,
    content: safeContent,
    rating: safeRating,
    status: 'new' as FeedbackStatus,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'user_feedback', feedbackId), payload);
    const now = new Date();
    return {
      id: feedbackId,
      uid: payload.uid,
      userName: payload.userName,
      userEmail: payload.userEmail,
      userLevel: payload.userLevel,
      category: payload.category,
      contextPage: payload.contextPage,
      title: payload.title,
      content: payload.content,
      rating: payload.rating,
      status: 'new',
      adminNote: '',
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `user_feedback/${feedbackId}`);
  }
}

export async function fetchMyFeedback(uid: string): Promise<UserFeedbackDoc[]> {
  try {
    const q = query(collection(db, 'user_feedback'), where('uid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as UserFeedbackDoc) }))
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'user_feedback');
  }
}

export async function adminListAllFeedback(): Promise<UserFeedbackDoc[]> {
  try {
    const snap = await getDocs(collection(db, 'user_feedback'));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as UserFeedbackDoc) }))
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'user_feedback');
  }
}

export async function adminUpdateFeedback(
  feedbackId: string,
  patch: { status: FeedbackStatus; adminNote: string }
): Promise<void> {
  const safeId = sanitizeId(feedbackId, 128);
  const safeStatus: FeedbackStatus = VALID_FEEDBACK_STATUSES.includes(patch.status)
    ? patch.status
    : 'reviewing';
  const safeNote = truncate(patch.adminNote.trim(), 1000);

  try {
    await updateDoc(doc(db, 'user_feedback', safeId), {
      status: safeStatus,
      adminNote: safeNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `user_feedback/${safeId}`);
  }
}

export async function adminDeleteFeedback(feedbackId: string): Promise<void> {
  const safeId = sanitizeId(feedbackId, 128);
  try {
    await deleteDoc(doc(db, 'user_feedback', safeId));
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `user_feedback/${safeId}`);
  }
}

// --- Bilingual Reading Comprehension Passages (Cached On-Demand Reads + Admin CRUD) ---

export function clearReadingPassagesCache(): void {
  try {
    window.localStorage.removeItem(CACHE_KEY_READINGS);
  } catch {
    // Ignore storage errors
  }
}

function normalizeReadingLevel(raw: string): LearnerCEFRLevel {
  if (raw === 'A2' || raw === 'B1' || raw === 'B2' || raw === 'C1') return raw;
  return 'A1';
}

export async function fetchReadingPassagesOnce(
  isAdmin: boolean,
  forceRefresh = false
): Promise<ReadingPassageDoc[]> {
  if (!forceRefresh && !isAdmin) {
    const cached = readLocalCache<ReadingPassageDoc[]>(CACHE_KEY_READINGS, CURRICULUM_CACHE_TTL_MS);
    if (cached) {
      return cached;
    }
  }
  try {
    const q = isAdmin
      ? collection(db, 'reading_passages')
      : query(collection(db, 'reading_passages'), where('isPublished', '==', true));
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => d.data() as ReadingPassageDoc)
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    if (!isAdmin && items.length > 0) {
      writeLocalCache(CACHE_KEY_READINGS, items);
    }
    return items;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      const stale = readStaleLocalCache<ReadingPassageDoc[]>(CACHE_KEY_READINGS);
      if (stale) return stale;
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'reading_passages');
  }
}

export async function adminSaveReadingPassage(
  passage: ReadingPassageDoc,
  isNew: boolean
): Promise<void> {
  const safeId = sanitizeId(passage.passageId || `read_${Date.now().toString(36)}`, 80);
  const safeTitleEn = truncate(passage.titleEn, 160);
  const safeTitleVi = truncate(passage.titleVi, 160);
  const safeCategory = truncate(passage.category || 'Động lực & Cuộc sống', 60) || 'Động lực & Cuộc sống';
  const safeContentEn = truncate(passage.contentEn, 3000);
  const safeContentVi = truncate(passage.contentVi, 3500);

  if (safeTitleEn.length < 1 || safeTitleVi.length < 1) {
    throw new Error('Tiêu đề tiếng Anh và tiếng Việt không được để trống.');
  }
  if (safeContentEn.length < 10 || safeContentVi.length < 10) {
    throw new Error('Nội dung bài đọc tiếng Anh và bản dịch tiếng Việt cần tối thiểu 10 ký tự.');
  }

  const safeKeyPhrases = (passage.keyPhrases || [])
    .slice(0, 12)
    .map((kp) => ({
      phrase: truncate(kp.phrase || '', 120),
      meaningVi: truncate(kp.meaningVi || '', 200),
    }))
    .filter((kp) => kp.phrase.length > 0 && kp.meaningVi.length > 0);

  const mutableFields = {
    titleEn: safeTitleEn,
    titleVi: safeTitleVi,
    levelId: normalizeReadingLevel(passage.levelId),
    category: safeCategory,
    contentEn: safeContentEn,
    contentVi: safeContentVi,
    keyPhrases: safeKeyPhrases,
    estimatedMinutes: Math.max(1, Math.min(30, Math.round(Number(passage.estimatedMinutes) || 3))),
    order: Math.max(1, Math.min(500, Math.round(Number(passage.order) || 1))),
    isPublished: Boolean(passage.isPublished),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'reading_passages', safeId);
    if (isNew) {
      await setDoc(ref, {
        passageId: safeId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, mutableFields);
      } else {
        await setDoc(ref, {
          passageId: safeId,
          ...mutableFields,
          createdAt: serverTimestamp(),
        });
      }
    }
    clearReadingPassagesCache();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `reading_passages/${safeId}`
    );
  }
}

export async function adminDeleteReadingPassage(passageId: string): Promise<void> {
  const safeId = sanitizeId(passageId, 80);
  try {
    await deleteDoc(doc(db, 'reading_passages', safeId));
    clearReadingPassagesCache();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `reading_passages/${safeId}`);
  }
}

export async function seedReadingPassagesToFirestore(
  onProgress?: (written: number, total: number) => void
): Promise<{ createdCount: number; totalCount: number }> {
  try {
    const existingSnap = await getDocs(collection(db, 'reading_passages'));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const missing = DEFAULT_READING_PASSAGES.filter((p) => !existingIds.has(p.passageId));

    if (missing.length > 0) {
      const CHUNK_SIZE = 50;
      let written = 0;
      for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
        const chunk = missing.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const passage of chunk) {
          const ref = doc(db, 'reading_passages', passage.passageId);
          batch.set(ref, {
            passageId: passage.passageId,
            titleEn: truncate(passage.titleEn, 160),
            titleVi: truncate(passage.titleVi, 160),
            levelId: normalizeReadingLevel(passage.levelId),
            category: truncate(passage.category, 60),
            contentEn: truncate(passage.contentEn, 3000),
            contentVi: truncate(passage.contentVi, 3500),
            keyPhrases: passage.keyPhrases.slice(0, 12).map((kp) => ({
              phrase: truncate(kp.phrase, 120),
              meaningVi: truncate(kp.meaningVi, 200),
            })),
            estimatedMinutes: Math.max(1, Math.min(30, Math.round(passage.estimatedMinutes))),
            order: Math.max(1, Math.min(500, Math.round(passage.order))),
            isPublished: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        written += chunk.length;
        onProgress?.(written, missing.length);
      }
    }

    clearReadingPassagesCache();
    return {
      createdCount: missing.length,
      totalCount: existingIds.size + missing.length,
    };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'reading_passages');
  }
}

// --- Admin User Password Reset, Account Deletion & Revocation ---

export async function checkUserRevoked(uid: string): Promise<RevokedUserDoc | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'revoked_users', uid));
    if (!snap.exists()) return null;
    return snap.data() as RevokedUserDoc;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      return null;
    }
    return null;
  }
}

export async function adminListRevokedUsers(): Promise<RevokedUserDoc[]> {
  const path = 'revoked_users';
  try {
    const snap = await getDocs(collection(db, path));
    const list = snap.docs.map((d) => ({
      ...(d.data() as RevokedUserDoc),
      uid: d.id,
    }));
    return list.sort((a, b) => {
      const ta =
        a.revokedAt && typeof a.revokedAt === 'object' && 'toMillis' in a.revokedAt
          ? (a.revokedAt as { toMillis: () => number }).toMillis()
          : 0;
      const tb =
        b.revokedAt && typeof b.revokedAt === 'object' && 'toMillis' in b.revokedAt
          ? (b.revokedAt as { toMillis: () => number }).toMillis()
          : 0;
      return tb - ta;
    });
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminRestoreRevokedUser(targetUid: string): Promise<void> {
  const exactUid = (targetUid ?? '').trim();
  if (!exactUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(exactUid)) {
    throw new Error('Mã tài khoản cần mở khóa không hợp lệ.');
  }
  const path = `revoked_users/${exactUid}`;
  try {
    await deleteDoc(doc(db, 'revoked_users', exactUid));
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSendUserPasswordResetEmail(targetEmail: string): Promise<void> {
  const cleanEmail = targetEmail.trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Địa chỉ email của tài khoản không hợp lệ.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (error) {
    const code = (error as { code?: string } | null)?.code || '';
    switch (code) {
      case 'auth/invalid-email':
        throw new Error('Địa chỉ email không đúng định dạng.');
      case 'auth/user-not-found':
        throw new Error('Không tìm thấy tài khoản tương ứng trên Firebase Authentication.');
      case 'auth/too-many-requests':
        throw new Error('Đã gửi quá nhiều yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau ít phút.');
      case 'auth/operation-not-allowed':
        throw new Error(
          'Phương thức đăng nhập Email/Mật khẩu chưa được bật trên Firebase Console.'
        );
      default:
        throw new Error(
          error instanceof Error
            ? `Không thể gửi email đặt lại mật khẩu: ${error.message}`
            : 'Không thể gửi email đặt lại mật khẩu. Vui lòng thử lại.'
        );
    }
  }
}

export async function adminDeleteUserAccount(params: {
  targetUser: UserProfile;
  adminUid: string;
  adminEmail: string;
  reason?: string;
}): Promise<{ deletedDocsCount: number; revokedRecord: RevokedUserDoc }> {
  const { targetUser, adminUid, adminEmail, reason } = params;
  const targetUid = targetUser.uid;
  const normalizedTargetEmail = targetUser.email.trim().toLowerCase();

  if (!targetUid) {
    throw new Error('Không xác định được mã tài khoản cần xóa.');
  }
  if (targetUid === adminUid) {
    throw new Error('Bạn không thể tự xóa tài khoản quản trị đang đăng nhập.');
  }
  if (normalizedTargetEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Không thể xóa tài khoản Quản trị gốc của hệ thống.');
  }

  try {
    const [
      progressSnap,
      quizSnap,
      vocabSnap,
      feedbackSnap,
      adminSnap,
      leaderboardSnap,
      clubMemberSnap,
      userSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'user_progress'), where('uid', '==', targetUid))),
      getDocs(query(collection(db, 'quiz_results'), where('uid', '==', targetUid))),
      getDocs(query(collection(db, 'user_vocabulary'), where('uid', '==', targetUid))),
      getDocs(query(collection(db, 'user_feedback'), where('uid', '==', targetUid))),
      getDoc(doc(db, 'admins', targetUid)),
      getDoc(doc(db, 'leaderboard', targetUid)),
      getDoc(doc(db, 'club_members', targetUid)),
      getDoc(doc(db, 'users', targetUid)),
    ]);

    const refsToDelete: DocumentReference[] = [];
    progressSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    quizSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    vocabSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    feedbackSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    if (adminSnap.exists()) refsToDelete.push(adminSnap.ref);
    if (leaderboardSnap.exists()) refsToDelete.push(leaderboardSnap.ref);
    if (clubMemberSnap.exists()) refsToDelete.push(clubMemberSnap.ref);
    if (userSnap.exists()) refsToDelete.push(userSnap.ref);

    // Record revocation BEFORE or atomically with deletion so a concurrent login cannot recreate the profile
    const revokedRef = doc(db, 'revoked_users', targetUid);
    const existingRevoked = await getDoc(revokedRef);
    if (existingRevoked.exists()) {
      await deleteDoc(revokedRef);
    }

    const cleanReason = truncate(
      (reason ?? '').trim() || 'Tài khoản đã bị quản trị viên xóa khỏi hệ thống.',
      300
    );
    const cleanFullName = truncate(targetUser.fullName.trim() || 'Học viên', 100);
    const cleanEmail = truncate(targetUser.email.trim() || 'unknown@user.local', 200);
    const cleanAdminEmail = truncate(adminEmail.trim() || BOOTSTRAPPED_ADMIN_EMAIL, 200);

    await setDoc(revokedRef, {
      uid: targetUid,
      email: cleanEmail,
      fullName: cleanFullName,
      reason: cleanReason,
      revokedBy: adminUid,
      revokedByEmail: cleanAdminEmail,
      revokedAt: serverTimestamp(),
    });

    // Execute cascade deletes in safe chunks of 400 (well under Firestore's 500-op batch limit)
    const BATCH_LIMIT = 400;
    for (let i = 0; i < refsToDelete.length; i += BATCH_LIMIT) {
      const chunk = refsToDelete.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    clearLeaderboardCache();

    return {
      deletedDocsCount: refsToDelete.length,
      revokedRecord: {
        uid: targetUid,
        email: cleanEmail,
        fullName: cleanFullName,
        reason: cleanReason,
        revokedBy: adminUid,
        revokedByEmail: cleanAdminEmail,
        revokedAt: new Date(),
      },
    };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `users/${targetUid}`);
  }
}

// --- 3D English Club Presence & 1-on-1 Direct Messaging ---

export function buildClubPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

function clampClubNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(min, Math.min(max, Math.round(val * 100) / 100));
}

function sanitizeClubPilotEquipped(
  raw?: Partial<ClubPilotEquipped> | null,
  fallbackGender?: ClubAvatarGender
): ClubPilotEquipped {
  const pick = (val: unknown, fallback: string): string =>
    typeof val === 'string' && VALID_GEAR_ID_SET.has(val) ? val : fallback;
  const safeGender: PilotGender | undefined =
    raw?.gender === 'male' || raw?.gender === 'female'
      ? raw.gender
      : fallbackGender === 'male' || fallbackGender === 'female'
        ? fallbackGender
        : undefined;
  return {
    ...(safeGender ? { gender: safeGender } : {}),
    helmet: pick(raw?.helmet, DEFAULT_EQUIPPED_GEAR.helmet),
    goggles: pick(raw?.goggles, DEFAULT_EQUIPPED_GEAR.goggles),
    suit: pick(raw?.suit, DEFAULT_EQUIPPED_GEAR.suit),
    scarf: pick(raw?.scarf, DEFAULT_EQUIPPED_GEAR.scarf),
    backpack: pick(raw?.backpack, DEFAULT_EQUIPPED_GEAR.backpack),
    companion: pick(raw?.companion, DEFAULT_EQUIPPED_GEAR.companion),
  };
}

export async function upsertClubMemberPresence(params: {
  uid: string;
  displayName: string;
  currentLevel: LearnerCEFRLevel;
  avatarGender?: ClubAvatarGender;
  pilotEquipped?: Partial<ClubPilotEquipped>;
  statusText: string;
  posX: number;
  posZ: number;
  rotationY: number;
  isOnline: boolean;
}): Promise<void> {
  const path = `club_members/${params.uid}`;
  const ref = doc(db, 'club_members', params.uid);

  const safeLevel: LearnerCEFRLevel =
    params.currentLevel === 'A2' ||
    params.currentLevel === 'B1' ||
    params.currentLevel === 'B2' ||
    params.currentLevel === 'C1'
      ? params.currentLevel
      : 'A1';
  const safeGender: ClubAvatarGender = params.avatarGender === 'female' ? 'female' : 'male';
  const safePilotEquipped = sanitizeClubPilotEquipped(params.pilotEquipped, safeGender);
  const safeName = truncate(params.displayName.trim() || 'Phi công tập sự', 100) || 'Phi công tập sự';
  const safeStatus = truncate(params.statusText.trim(), 120);
  const safePosX = clampClubNumber(params.posX, -20, 20);
  const safePosZ = clampClubNumber(params.posZ, -20, 20);
  const safeRotY = clampClubNumber(params.rotationY, -10, 10);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        displayName: safeName,
        currentLevel: safeLevel,
        avatarGender: safeGender,
        pilotEquipped: safePilotEquipped,
        statusText: safeStatus,
        posX: safePosX,
        posZ: safePosZ,
        rotationY: safeRotY,
        isOnline: Boolean(params.isOnline),
        lastActiveAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: params.uid,
        displayName: safeName,
        currentLevel: safeLevel,
        avatarGender: safeGender,
        pilotEquipped: safePilotEquipped,
        statusText: safeStatus,
        posX: safePosX,
        posZ: safePosZ,
        rotationY: safeRotY,
        isOnline: Boolean(params.isOnline),
        joinedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function heartbeatClubMemberPresence(uid: string): Promise<void> {
  if (!uid) return;
  const ref = doc(db, 'club_members', uid);
  try {
    await updateDoc(ref, {
      isOnline: true,
      lastActiveAt: serverTimestamp(),
    });
  } catch {
    // Best-effort heartbeat; ignore quota or not-yet-created errors
  }
}

export async function setClubMemberOffline(uid: string): Promise<void> {
  if (!uid) return;
  const ref = doc(db, 'club_members', uid);
  try {
    await updateDoc(ref, {
      isOnline: false,
      lastActiveAt: serverTimestamp(),
    });
  } catch {
    // Best-effort offline update on page leave/unmount
  }
}

export function subscribeClubMembers(
  onData: (members: ClubMemberDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'club_members';
  // Only subscribe to members flagged online in the 3D room (bounded for quota efficiency;
  // staleness TTL is enforced client-side using lastActiveAtMs)
  const q = query(collection(db, path), where('isOnline', '==', true), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => {
          const data = d.data() as ClubMemberDoc;
          const lastActiveAtMs = d.metadata.hasPendingWrites
            ? 0
            : getTimestampMillis(data.lastActiveAt);
          return {
            ...data,
            lastActiveAtMs,
          };
        })
        .filter((m) => Boolean(m && m.uid && m.isOnline))
        .sort((a, b) => (b.lastActiveAtMs ?? 0) - (a.lastActiveAtMs ?? 0));
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else if (!isFirestoreQuotaError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeUserClubMessages(
  uid: string,
  onData: (messages: ClubMessageDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'club_messages';
  // Single-clause query avoids needing a composite Firestore index; sort in-memory by createdAt
  const q = query(collection(db, path), where('participants', 'array-contains', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ClubMessageDoc[] = snapshot.docs
        .map((d) => {
          const data = d.data() as Omit<ClubMessageDoc, 'id'>;
          return {
            ...data,
            id: d.id,
            createdAtMs: getTimestampMillis(data.createdAt) || Date.now(),
          };
        })
        .sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else if (!isFirestoreQuotaError(error)) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function sendClubDirectMessage(params: {
  messageId: string;
  senderUid: string;
  senderName: string;
  senderAvatar: ClubAvatarGender;
  receiverUid: string;
  text: string;
}): Promise<ClubMessageDoc> {
  const safeId = sanitizeId(params.messageId, 128);
  const path = `club_messages/${safeId}`;
  const cleanText = truncate(params.text.trim(), 1000);
  if (!cleanText) {
    throw new Error('Vui lòng nhập nội dung tin nhắn tiếng Anh.');
  }
  if (!params.receiverUid || params.receiverUid === params.senderUid) {
    throw new Error('Không thể gửi tin nhắn cho chính mình.');
  }

  const pairId = buildClubPairId(params.senderUid, params.receiverUid);
  const participants: [string, string] = [params.senderUid, params.receiverUid];
  const safeSenderName = truncate(params.senderName.trim() || 'Phi công tập sự', 100) || 'Phi công tập sự';
  const safeAvatar: ClubAvatarGender = params.senderAvatar === 'female' ? 'female' : 'male';

  try {
    await setDoc(doc(db, 'club_messages', safeId), {
      pairId,
      participants,
      senderUid: params.senderUid,
      senderName: safeSenderName,
      senderAvatar: safeAvatar,
      receiverUid: params.receiverUid,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    return {
      id: safeId,
      pairId,
      participants,
      senderUid: params.senderUid,
      senderName: safeSenderName,
      senderAvatar: safeAvatar,
      receiverUid: params.receiverUid,
      text: cleanText,
      createdAt: new Date(),
      createdAtMs: Date.now(),
    };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- 3D English Club Global Background Music Config ---

export const DEFAULT_CLUB_MUSIC_CONFIG: ClubMusicConfigDoc = {
  configId: 'music',
  mode: 'builtin_see_you_again',
  title: 'See You Again (Piano Lounge)',
  artist: 'Pilot 3D Club Instrumental',
  audioUrl: '',
  fileName: '',
  storedFileName: '',
  mimeType: '',
  fileSizeBytes: 0,
  defaultVolume: 0.42,
  enabled: true,
  updatedBy: 'system',
  updatedByName: 'Hệ thống mặc định',
};

export async function getClubMusicConfig(): Promise<ClubMusicConfigDoc> {
  const ref = doc(db, 'club_settings', 'music');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return DEFAULT_CLUB_MUSIC_CONFIG;
    return snap.data() as ClubMusicConfigDoc;
  } catch {
    return DEFAULT_CLUB_MUSIC_CONFIG;
  }
}

export function subscribeClubMusicConfig(
  onData: (config: ClubMusicConfigDoc) => void
): Unsubscribe {
  const ref = doc(db, 'club_settings', 'music');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as ClubMusicConfigDoc);
      } else {
        onData(DEFAULT_CLUB_MUSIC_CONFIG);
      }
    },
    () => {
      onData(DEFAULT_CLUB_MUSIC_CONFIG);
    }
  );
}

export interface UploadedClubMusicResult {
  trackId: string;
  totalChunks: number;
  audioUrl: string;
  storedFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  blob: Blob;
}

export async function uploadClubMusicToFirestore(params: {
  file: File;
  adminUid: string;
  onProgress?: (percent: number, doneChunks: number, totalChunks: number) => void;
}): Promise<UploadedClubMusicResult> {
  const { file, adminUid, onProgress } = params;
  if (!file || file.size <= 0) {
    throw new Error('Không nhận được dữ liệu tệp âm thanh.');
  }
  if (file.size > MAX_CLUB_AUDIO_UPLOAD_BYTES) {
    throw new Error('Tệp nhạc vượt quá giới hạn tối đa 15 MB.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const detected = detectVerifiedAudioFormat(bytes);
  if (!detected) {
    throw new Error(
      'Định dạng âm thanh không hợp lệ hoặc tệp bị lỗi. Vui lòng chọn tệp MP3, WAV, OGG, M4A, WebM, AAC hoặc FLAC.'
    );
  }

  const totalChunks = Math.ceil(bytes.length / CLUB_AUDIO_CHUNK_RAW_BYTES);
  if (totalChunks < 1 || totalChunks > MAX_CLUB_AUDIO_CHUNKS) {
    throw new Error('Tệp nhạc vượt quá số phần lưu trữ tối đa cho phép (15 MB).');
  }

  const trackId = generateClubTrackId();
  const writtenChunkIds: string[] = [];
  let completedChunks = 0;

  onProgress?.(5, 0, totalChunks);

  const concurrency = 4;
  try {
    for (let startIdx = 0; startIdx < totalChunks; startIdx += concurrency) {
      const batchIndices: number[] = [];
      for (let i = startIdx; i < Math.min(startIdx + concurrency, totalChunks); i += 1) {
        batchIndices.push(i);
      }

      await Promise.all(
        batchIndices.map(async (chunkIndex) => {
          const sliceStart = chunkIndex * CLUB_AUDIO_CHUNK_RAW_BYTES;
          const sliceEnd = Math.min(sliceStart + CLUB_AUDIO_CHUNK_RAW_BYTES, bytes.length);
          const chunkBytes = bytes.subarray(sliceStart, sliceEnd);
          const dataBase64 = bytesToBase64(chunkBytes);
          const chunkId = `${trackId}_c${chunkIndex}`;

          await setDoc(doc(db, 'club_music_chunks', chunkId), {
            trackId,
            chunkIndex,
            totalChunks,
            mimeType: detected.mime,
            dataBase64,
            updatedBy: adminUid,
            updatedAt: serverTimestamp(),
          });

          writtenChunkIds.push(chunkId);
          completedChunks += 1;
          const pct = Math.min(95, Math.max(8, Math.round((completedChunks / totalChunks) * 90) + 5));
          onProgress?.(pct, completedChunks, totalChunks);
        })
      );
    }
  } catch (error) {
    // Best-effort rollback of any partial chunks so Firestore stays clean
    await Promise.allSettled(
      writtenChunkIds.map((chunkId) => deleteDoc(doc(db, 'club_music_chunks', chunkId)))
    );
    if (isFirestoreQuotaError(error)) {
      throw new Error('Hệ thống lưu trữ đang tạm đạt giới hạn lượt ghi trong ngày. Vui lòng thử lại sau.');
    }
    const errCode = (error as { code?: string } | null)?.code;
    if (errCode === 'permission-denied') {
      throw new Error('Tài khoản của bạn chưa có quyền quản trị viên đã xác thực email để tải nhạc lên.');
    }
    throw new Error('Không thể tải các phần dữ liệu âm thanh lên máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.');
  }

  const audioUrl = `firestore://club_music_chunks/${trackId}/${totalChunks}`;
  const storedFileName = `${trackId}.${detected.ext}`;
  const blob = new Blob([bytes], { type: detected.mime });

  return {
    trackId,
    totalChunks,
    audioUrl,
    storedFileName,
    mimeType: detected.mime,
    fileSizeBytes: bytes.length,
    blob,
  };
}

export async function loadFirestoreClubMusicBlob(
  audioUrl: string,
  fallbackMimeType = 'audio/mpeg'
): Promise<Blob> {
  const parsed = parseFirestoreClubAudioUrl(audioUrl);
  if (!parsed) {
    throw new Error('Đường dẫn tệp âm thanh không hợp lệ.');
  }

  const { trackId, totalChunks } = parsed;
  const decodedParts: Uint8Array<ArrayBuffer>[] = new Array(totalChunks);
  let resolvedMime = fallbackMimeType || 'audio/mpeg';

  const concurrency = 6;
  for (let startIdx = 0; startIdx < totalChunks; startIdx += concurrency) {
    const batchIndices: number[] = [];
    for (let i = startIdx; i < Math.min(startIdx + concurrency, totalChunks); i += 1) {
      batchIndices.push(i);
    }

    await Promise.all(
      batchIndices.map(async (chunkIndex) => {
        const chunkId = `${trackId}_c${chunkIndex}`;
        const snap = await getDoc(doc(db, 'club_music_chunks', chunkId));
        if (!snap.exists()) {
          throw new Error(`Thiếu phần dữ liệu âm thanh #${chunkIndex + 1}.`);
        }
        const data = snap.data() as { dataBase64?: string; mimeType?: string };
        if (typeof data.dataBase64 !== 'string' || !data.dataBase64) {
          throw new Error(`Dữ liệu âm thanh #${chunkIndex + 1} không hợp lệ.`);
        }
        if (chunkIndex === 0 && typeof data.mimeType === 'string' && data.mimeType) {
          resolvedMime = data.mimeType;
        }
        const rawBytes = base64ToBytes(data.dataBase64);
        const copy = new Uint8Array(new ArrayBuffer(rawBytes.byteLength));
        copy.set(rawBytes);
        decodedParts[chunkIndex] = copy;
      })
    );
  }

  return new Blob(decodedParts, { type: resolvedMime });
}

export async function deleteFirestoreClubMusicTrack(audioUrl: string): Promise<void> {
  const parsed = parseFirestoreClubAudioUrl(audioUrl);
  if (!parsed) return;
  const { trackId, totalChunks } = parsed;
  const concurrency = 6;
  for (let startIdx = 0; startIdx < totalChunks; startIdx += concurrency) {
    const ops: Promise<void>[] = [];
    for (let i = startIdx; i < Math.min(startIdx + concurrency, totalChunks); i += 1) {
      ops.push(deleteDoc(doc(db, 'club_music_chunks', `${trackId}_c${i}`)));
    }
    await Promise.allSettled(ops);
  }
}

export async function adminSaveClubMusicConfig(params: {
  mode: 'builtin_see_you_again' | 'uploaded';
  title: string;
  artist: string;
  audioUrl: string;
  fileName: string;
  storedFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  defaultVolume: number;
  enabled: boolean;
  adminUid: string;
  adminName: string;
}): Promise<ClubMusicConfigDoc> {
  const path = 'club_settings/music';
  const ref = doc(db, 'club_settings', 'music');

  const safeMode: 'builtin_see_you_again' | 'uploaded' =
    params.mode === 'uploaded' ? 'uploaded' : 'builtin_see_you_again';
  const safeAudioUrl = safeMode === 'uploaded' ? params.audioUrl.trim() : '';
  if (safeMode === 'uploaded' && !isValidUploadedClubAudioUrl(safeAudioUrl)) {
    throw new Error('Đường dẫn tệp âm thanh tải lên không hợp lệ.');
  }

  const safePayload = {
    mode: safeMode,
    title:
      truncate(params.title.trim(), 120) ||
      (safeMode === 'builtin_see_you_again' ? 'See You Again (Piano Lounge)' : 'Nhạc nền Câu lạc bộ 3D'),
    artist: truncate(params.artist.trim(), 100),
    audioUrl: truncate(safeAudioUrl, 300),
    fileName: safeMode === 'uploaded' ? truncate(params.fileName.trim(), 160) : '',
    storedFileName: safeMode === 'uploaded' ? truncate(params.storedFileName.trim(), 120) : '',
    mimeType: safeMode === 'uploaded' ? truncate(params.mimeType.trim(), 60) : '',
    fileSizeBytes:
      safeMode === 'uploaded'
        ? Math.max(0, Math.min(20971520, Math.round(params.fileSizeBytes || 0)))
        : 0,
    defaultVolume: Math.max(0, Math.min(1, Math.round((params.defaultVolume ?? 0.42) * 100) / 100)),
    enabled: Boolean(params.enabled),
    updatedBy: params.adminUid,
    updatedByName: truncate(params.adminName.trim() || 'Quản trị viên', 100) || 'Quản trị viên',
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, safePayload);
    } else {
      await setDoc(ref, {
        configId: 'music',
        ...safePayload,
      });
    }
    return {
      configId: 'music',
      ...safePayload,
      updatedAt: new Date(),
    };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- 3D Pilot Hangar & Gem Economy Ledger ---

const VALID_GEAR_ID_SET = new Set(PILOT_GEAR_CATALOG.map((item) => item.id));

const DATE_KEY_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export function normalizeLuckyWheelState(raw?: Partial<LuckyWheelState> | null): LuckyWheelState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LUCKY_WHEEL_STATE, recentHistory: [] };
  }

  const rawDate = typeof raw.lastDailySpinDate === 'string' ? raw.lastDailySpinDate.trim() : '';
  const lastDailySpinDate = DATE_KEY_REGEX.test(rawDate) ? rawDate : '';
  const extraSpins = Math.max(0, Math.min(50, Math.floor(Number(raw.extraSpins ?? 0) || 0)));
  const totalSpins = Math.max(0, Math.min(100000, Math.floor(Number(raw.totalSpins ?? 0) || 0)));
  const totalGemsWon = Math.max(
    0,
    Math.min(10000000, Math.floor(Number(raw.totalGemsWon ?? 0) || 0))
  );
  const lastRewardLabel = truncate(
    typeof raw.lastRewardLabel === 'string' ? raw.lastRewardLabel.trim() : '',
    80
  );

  const recentHistory: LuckyWheelSpinRecord[] = [];
  if (Array.isArray(raw.recentHistory)) {
    for (const entry of raw.recentHistory) {
      if (recentHistory.length >= 8) break;
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Partial<LuckyWheelSpinRecord>;
      const segId = sanitizeId(typeof e.segmentId === 'string' ? e.segmentId : '');
      const dateKey = typeof e.dateKey === 'string' && DATE_KEY_REGEX.test(e.dateKey) ? e.dateKey : '';
      if (!segId || !dateKey) continue;
      recentHistory.push({
        segmentId: segId,
        label: truncate(typeof e.label === 'string' ? e.label.trim() : segId, 80),
        gemsWon: Math.max(0, Math.min(1000, Math.floor(Number(e.gemsWon ?? 0) || 0))),
        extraSpinsWon: Math.max(0, Math.min(3, Math.floor(Number(e.extraSpinsWon ?? 0) || 0))),
        dateKey,
        spunAtMs: Math.max(0, Math.floor(Number(e.spunAtMs ?? 0) || 0)),
      });
    }
  }

  return {
    lastDailySpinDate,
    extraSpins,
    totalSpins,
    totalGemsWon,
    lastRewardLabel,
    recentHistory,
  };
}

export function mergeLuckyWheelStates(
  localState: LuckyWheelState,
  remoteState: LuckyWheelState
): LuckyWheelState {
  const local = normalizeLuckyWheelState(localState);
  const remote = normalizeLuckyWheelState(remoteState);

  const latestDate =
    local.lastDailySpinDate >= remote.lastDailySpinDate
      ? local.lastDailySpinDate
      : remote.lastDailySpinDate;

  // Compare freshness:
  // 1) Strictly higher totalSpins always wins (consuming a turn increments totalSpins and may decrement extraSpins).
  // 2) On equal totalSpins, extraSpins can ONLY increase (from buying spins or winning +2/+3 spins),
  //    so Math.max(local.extraSpins, remote.extraSpins) guarantees bought/won spins are never wiped out.
  const localLatestSpunMs = local.recentHistory[0]?.spunAtMs ?? 0;
  const remoteLatestSpunMs = remote.recentHistory[0]?.spunAtMs ?? 0;

  let extraSpins: number;
  let localNewer: boolean;

  if (local.totalSpins !== remote.totalSpins) {
    localNewer = local.totalSpins > remote.totalSpins;
    extraSpins = localNewer ? local.extraSpins : remote.extraSpins;
  } else {
    extraSpins = Math.max(local.extraSpins, remote.extraSpins);
    localNewer =
      localLatestSpunMs > remoteLatestSpunMs ||
      (localLatestSpunMs === remoteLatestSpunMs &&
        (local.totalGemsWon > remote.totalGemsWon ||
          local.recentHistory.length > remote.recentHistory.length ||
          local.extraSpins >= remote.extraSpins));
  }

  const primary = localNewer ? local : remote;

  return {
    lastDailySpinDate: latestDate,
    extraSpins,
    totalSpins: Math.max(local.totalSpins, remote.totalSpins),
    totalGemsWon: Math.max(local.totalGemsWon, remote.totalGemsWon),
    lastRewardLabel:
      primary.lastRewardLabel || (localNewer ? remote.lastRewardLabel : local.lastRewardLabel),
    recentHistory:
      primary.recentHistory.length > 0
        ? primary.recentHistory
        : localNewer
          ? remote.recentHistory
          : local.recentHistory,
  };
}

export function normalizeHangarState(raw?: Partial<PilotHangarDoc> | null): PilotHangarState {
  if (!raw) return DEFAULT_HANGAR_STATE;

  const ownedSet = new Set<string>(DEFAULT_OWNED_ITEMS);
  if (Array.isArray(raw.ownedItemIds)) {
    for (const id of raw.ownedItemIds) {
      if (typeof id === 'string' && VALID_GEAR_ID_SET.has(id)) {
        ownedSet.add(id);
      }
    }
  }

  const pickValidSlot = (val: unknown, fallback: string): string => {
    if (typeof val === 'string' && VALID_GEAR_ID_SET.has(val) && ownedSet.has(val)) {
      return val;
    }
    return fallback;
  };

  const validPilotGender: PilotGender | null =
    raw.pilotGender === 'male' || raw.pilotGender === 'female'
      ? raw.pilotGender
      : raw.equipped?.gender === 'male' || raw.equipped?.gender === 'female'
        ? raw.equipped.gender
        : null;

  return {
    pilotGender: validPilotGender,
    ownedItemIds: Array.from(ownedSet).slice(0, 100),
    equipped: {
      ...(validPilotGender ? { gender: validPilotGender } : {}),
      helmet: pickValidSlot(raw.equipped?.helmet, DEFAULT_EQUIPPED_GEAR.helmet),
      goggles: pickValidSlot(raw.equipped?.goggles, DEFAULT_EQUIPPED_GEAR.goggles),
      suit: pickValidSlot(raw.equipped?.suit, DEFAULT_EQUIPPED_GEAR.suit),
      scarf: pickValidSlot(raw.equipped?.scarf, DEFAULT_EQUIPPED_GEAR.scarf),
      backpack: pickValidSlot(raw.equipped?.backpack, DEFAULT_EQUIPPED_GEAR.backpack),
      companion: pickValidSlot(raw.equipped?.companion, DEFAULT_EQUIPPED_GEAR.companion),
      aircraft: pickValidSlot(raw.equipped?.aircraft, DEFAULT_EQUIPPED_GEAR.aircraft),
    },
    spentGems: Math.max(0, Math.min(100000000, Math.floor(Number(raw.spentGems ?? 0) || 0))),
    bonusGems: Math.max(0, Math.min(100000000, Math.floor(Number(raw.bonusGems ?? 0) || 0))),
    bonusExp: Math.max(0, Math.min(100000000, Math.floor(Number(raw.bonusExp ?? 0) || 0))),
    luckyWheel: normalizeLuckyWheelState(raw.luckyWheel),
    dailyCheckIn: normalizeDailyCheckInState(raw.dailyCheckIn),
  };
}

export function buildCleanPilotHangarPayload(
  uid: string,
  state: PilotHangarState
): Record<string, unknown> {
  const safe = normalizeHangarState(state);
  const cleanEquipped: Record<string, string> = {
    helmet: safe.equipped.helmet,
    goggles: safe.equipped.goggles,
    suit: safe.equipped.suit,
    scarf: safe.equipped.scarf,
    backpack: safe.equipped.backpack,
    companion: safe.equipped.companion,
    aircraft: safe.equipped.aircraft,
  };
  if (safe.pilotGender) {
    cleanEquipped.gender = safe.pilotGender;
  }

  const payload: Record<string, unknown> = {
    uid,
    ownedItemIds: safe.ownedItemIds,
    equipped: cleanEquipped,
    spentGems: safe.spentGems,
    bonusGems: safe.bonusGems,
    bonusExp: safe.bonusExp,
    luckyWheel: normalizeLuckyWheelState(safe.luckyWheel),
    dailyCheckIn: normalizeDailyCheckInState(safe.dailyCheckIn),
    updatedAt: serverTimestamp(),
  };
  if (safe.pilotGender) {
    payload.pilotGender = safe.pilotGender;
  }
  return payload;
}

export function safeExistingMonotonicInt(value: unknown, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(max, Math.ceil(num));
}

export function preserveExistingHangarMonotonicFields(
  existingRaw: Partial<PilotHangarDoc> | null | undefined,
  candidate: PilotHangarState
): PilotHangarState {
  if (!existingRaw) return candidate;
  const existingWheel =
    existingRaw.luckyWheel && typeof existingRaw.luckyWheel === 'object'
      ? existingRaw.luckyWheel
      : null;
  const baseWheel = normalizeLuckyWheelState(candidate.luckyWheel);
  const mergedCheckIn = mergeDailyCheckInStates(
    candidate.dailyCheckIn,
    normalizeDailyCheckInState(existingRaw.dailyCheckIn)
  );
  return {
    ...candidate,
    spentGems: Math.min(
      100000000,
      Math.max(candidate.spentGems, safeExistingMonotonicInt(existingRaw.spentGems, 100000000))
    ),
    bonusGems: Math.min(
      100000000,
      Math.max(candidate.bonusGems, safeExistingMonotonicInt(existingRaw.bonusGems, 100000000))
    ),
    bonusExp: Math.min(
      100000000,
      Math.max(candidate.bonusExp ?? 0, safeExistingMonotonicInt(existingRaw.bonusExp, 100000000))
    ),
    luckyWheel: {
      ...baseWheel,
      totalSpins: Math.max(
        baseWheel.totalSpins,
        safeExistingMonotonicInt(existingWheel?.totalSpins, 100000)
      ),
      totalGemsWon: Math.max(
        baseWheel.totalGemsWon,
        safeExistingMonotonicInt(existingWheel?.totalGemsWon, 10000000)
      ),
    },
    dailyCheckIn: mergedCheckIn,
  };
}

export function subscribePilotHangar(
  uid: string,
  onData: (
    state: PilotHangarState,
    meta: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = `pilot_hangar/${uid}`;
  return onSnapshot(
    doc(db, 'pilot_hangar', uid),
    (snap) => {
      const meta = {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      };
      if (snap.exists()) {
        onData(normalizeHangarState(snap.data() as Partial<PilotHangarDoc>), meta);
      } else {
        onData(DEFAULT_HANGAR_STATE, meta);
      }
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function savePilotHangarState(
  uid: string,
  state: PilotHangarState,
  options?: { allowGenderChange?: boolean; removeItemIds?: string[] }
): Promise<PilotHangarState> {
  const path = `pilot_hangar/${uid}`;
  const ref = doc(db, 'pilot_hangar', uid);
  const safe = normalizeHangarState(state);

  // Skip Firestore writes before authentication/email verification is established
  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== uid) {
    return safe;
  }

  const removeSet = new Set(
    (options?.removeItemIds ?? []).filter((id) => !DEFAULT_OWNED_ITEMS.includes(id))
  );

  const buildNextStateFromExisting = (
    existingData: Partial<PilotHangarDoc> | null
  ): PilotHangarState => {
    if (!existingData) {
      return {
        ...safe,
        equipped: {
          helmet: safe.equipped.helmet,
          goggles: safe.equipped.goggles,
          suit: safe.equipped.suit,
          scarf: safe.equipped.scarf,
          backpack: safe.equipped.backpack,
          companion: safe.equipped.companion,
          aircraft: safe.equipped.aircraft,
          ...(safe.pilotGender ? { gender: safe.pilotGender } : {}),
        },
      };
    }

    const existingSafe = normalizeHangarState(existingData);
    const existingGender: PilotGender | null =
      existingData.pilotGender === 'male' || existingData.pilotGender === 'female'
        ? existingData.pilotGender
        : existingData.equipped?.gender === 'male' || existingData.equipped?.gender === 'female'
          ? existingData.equipped.gender
          : null;

    // Only explicit gender-selection flows may switch an already-locked pilotGender;
    // background writes (gear, RPS settlement, lucky wheel) preserve existingGender.
    const resolvedGender: PilotGender | null = options?.allowGenderChange
      ? safe.pilotGender ?? existingGender
      : existingGender ?? safe.pilotGender;

    const mergedOwnedIds = Array.from(
      new Set([
        ...DEFAULT_OWNED_ITEMS,
        ...existingSafe.ownedItemIds,
        ...safe.ownedItemIds,
      ])
    )
      .filter((id) => !removeSet.has(id))
      .slice(0, 100);

    const ownedLookup = new Set(mergedOwnedIds);
    const resolveSlot = (val: string, fallback: string) =>
      ownedLookup.has(val) ? val : fallback;

    const mergedEquipped = {
      helmet: resolveSlot(safe.equipped.helmet, DEFAULT_EQUIPPED_GEAR.helmet),
      goggles: resolveSlot(safe.equipped.goggles, DEFAULT_EQUIPPED_GEAR.goggles),
      suit: resolveSlot(safe.equipped.suit, DEFAULT_EQUIPPED_GEAR.suit),
      scarf: resolveSlot(safe.equipped.scarf, DEFAULT_EQUIPPED_GEAR.scarf),
      backpack: resolveSlot(safe.equipped.backpack, DEFAULT_EQUIPPED_GEAR.backpack),
      companion: resolveSlot(safe.equipped.companion, DEFAULT_EQUIPPED_GEAR.companion),
      aircraft: resolveSlot(safe.equipped.aircraft, DEFAULT_EQUIPPED_GEAR.aircraft),
      ...(resolvedGender ? { gender: resolvedGender } : {}),
    };

    const existingSpent = safeExistingMonotonicInt(existingData.spentGems, 100000000);
    const existingBonus = safeExistingMonotonicInt(existingData.bonusGems, 100000000);
    const existingBonusExp = safeExistingMonotonicInt(existingData.bonusExp, 100000000);
    const isGenderChange = Boolean(
      existingGender && resolvedGender && existingGender !== resolvedGender
    );
    const minRequiredSpent = isGenderChange
      ? existingSpent + PILOT_GENDER_CHANGE_COST_GEMS
      : existingSpent;
    const mergedSpent = Math.min(100000000, Math.max(safe.spentGems, minRequiredSpent));
    const mergedBonus = Math.min(100000000, Math.max(safe.bonusGems, existingBonus));
    const mergedBonusExp = Math.min(100000000, Math.max(safe.bonusExp, existingBonusExp));
    const existingRawWheel =
      existingData.luckyWheel && typeof existingData.luckyWheel === 'object'
        ? existingData.luckyWheel
        : null;
    const mergedWheelBase = mergeLuckyWheelStates(
      safe.luckyWheel,
      normalizeLuckyWheelState(existingRawWheel)
    );
    const mergedWheel: LuckyWheelState = {
      ...mergedWheelBase,
      totalSpins: Math.max(
        mergedWheelBase.totalSpins,
        safeExistingMonotonicInt(existingRawWheel?.totalSpins, 100000)
      ),
      totalGemsWon: Math.max(
        mergedWheelBase.totalGemsWon,
        safeExistingMonotonicInt(existingRawWheel?.totalGemsWon, 10000000)
      ),
    };

    const mergedCheckIn = mergeDailyCheckInStates(
      safe.dailyCheckIn,
      normalizeDailyCheckInState(existingData.dailyCheckIn)
    );

    return {
      pilotGender: resolvedGender,
      ownedItemIds: mergedOwnedIds,
      equipped: mergedEquipped,
      spentGems: mergedSpent,
      bonusGems: mergedBonus,
      bonusExp: mergedBonusExp,
      luckyWheel: mergedWheel,
      dailyCheckIn: mergedCheckIn,
    };
  };

  const executeSaveTransaction = async (): Promise<PilotHangarState> => {
    return runTransaction(db, async (tx) => {
      const existing = await tx.get(ref);
      const nextState = buildNextStateFromExisting(
        existing.exists() ? (existing.data() as Partial<PilotHangarDoc>) : null
      );
      // Write full normalized document to strip any legacy/null keys and satisfy strict schema rules
      tx.set(ref, buildCleanPilotHangarPayload(uid, nextState));
      return nextState;
    });
  };

  const executeDirectServerWriteFallback = async (): Promise<PilotHangarState> => {
    let existingData: Partial<PilotHangarDoc> | null = null;
    try {
      const serverSnap = await getDocFromServer(ref);
      if (serverSnap.exists()) {
        existingData = serverSnap.data() as Partial<PilotHangarDoc>;
      }
    } catch {
      const cachedSnap = await getDoc(ref);
      if (cachedSnap.exists()) {
        existingData = cachedSnap.data() as Partial<PilotHangarDoc>;
      }
    }
    const nextState = buildNextStateFromExisting(existingData);
    await setDoc(ref, buildCleanPilotHangarPayload(uid, nextState));
    return nextState;
  };

  const isPermissionError = (err: unknown): boolean => {
    const code = (err as { code?: string } | null)?.code;
    const msg = err instanceof Error ? err.message : String(err ?? '');
    return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
  };

  const isRecoverableTxError = (err: unknown): boolean => {
    const code = (err as { code?: string } | null)?.code;
    return (
      code === 'aborted' ||
      code === 'failed-precondition' ||
      code === 'unavailable' ||
      code === 'deadline-exceeded' ||
      code === 'internal' ||
      code === 'unknown'
    );
  };

  try {
    return await executeSaveTransaction();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      return safe;
    }
    if (auth.currentUser && isPermissionError(error)) {
      try {
        await auth.currentUser.reload().catch(() => undefined);
        await auth.currentUser.getIdToken(true);
        return await executeSaveTransaction();
      } catch (retryError) {
        if (isFirestoreQuotaError(retryError)) {
          return safe;
        }
        if (isPermissionError(retryError) || isRecoverableTxError(retryError)) {
          try {
            return await executeDirectServerWriteFallback();
          } catch (fallbackError) {
            if (isFirestoreQuotaError(fallbackError)) {
              return safe;
            }
            handleFirestoreError(fallbackError, OperationType.WRITE, path);
          }
        }
        handleFirestoreError(retryError, OperationType.WRITE, path);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeDirectServerWriteFallback();
      } catch (fallbackError) {
        if (isFirestoreQuotaError(fallbackError)) {
          return safe;
        }
        if (auth.currentUser && isPermissionError(fallbackError)) {
          try {
            await auth.currentUser.reload().catch(() => undefined);
            await auth.currentUser.getIdToken(true);
            return await executeDirectServerWriteFallback();
          } catch (finalError) {
            if (isFirestoreQuotaError(finalError)) {
              return safe;
            }
            handleFirestoreError(finalError, OperationType.WRITE, path);
          }
        }
        handleFirestoreError(fallbackError, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function claimDailyCheckInInHangar(
  uid: string,
  fallbackState: PilotHangarState,
  todayStr: string = getVietnamDateString()
): Promise<{
  claimed: boolean;
  alreadyClaimed: boolean;
  rewardGems: number;
  rewardExp: number;
  hangar: PilotHangarState;
}> {
  const path = `pilot_hangar/${uid}`;
  const ref = doc(db, 'pilot_hangar', uid);
  const safeFallback = normalizeHangarState(fallbackState);

  if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.uid !== uid) {
    throw new Error('Vui lòng đăng nhập và xác minh email để điểm danh nhận Ngọc.');
  }

  const applyCheckIn = (existingRaw: Partial<PilotHangarDoc> | null) => {
    const base = existingRaw ? normalizeHangarState(existingRaw) : safeFallback;
    const currentCheckIn = normalizeDailyCheckInState(base.dailyCheckIn);
    if (hasCheckedInToday(currentCheckIn, todayStr)) {
      return {
        claimed: false,
        alreadyClaimed: true,
        rewardGems: 0,
        rewardExp: 0,
        nextState: base,
      };
    }

    const nextCheckIn = buildNextDailyCheckInState(currentCheckIn, todayStr);
    const nextState: PilotHangarState = preserveExistingHangarMonotonicFields(existingRaw, {
      ...base,
      bonusGems: Math.min(100000000, base.bonusGems + DAILY_CHECKIN_REWARD_GEMS),
      bonusExp: Math.min(100000000, (base.bonusExp || 0) + DAILY_CHECKIN_REWARD_EXP),
      dailyCheckIn: nextCheckIn,
    });
    return {
      claimed: true,
      alreadyClaimed: false,
      rewardGems: DAILY_CHECKIN_REWARD_GEMS,
      rewardExp: DAILY_CHECKIN_REWARD_EXP,
      nextState,
    };
  };

  const runTx = async () => {
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const existingRaw = snap.exists() ? (snap.data() as Partial<PilotHangarDoc>) : null;
      const result = applyCheckIn(existingRaw);
      if (result.claimed) {
        tx.set(ref, buildCleanPilotHangarPayload(uid, result.nextState));
      }
      return {
        claimed: result.claimed,
        alreadyClaimed: result.alreadyClaimed,
        rewardGems: result.rewardGems,
        rewardExp: result.rewardExp,
        hangar: result.nextState,
      };
    });
  };

  const runDirectFallback = async () => {
    let existingRaw: Partial<PilotHangarDoc> | null = null;
    try {
      const serverSnap = await getDocFromServer(ref);
      if (serverSnap.exists()) {
        existingRaw = serverSnap.data() as Partial<PilotHangarDoc>;
      }
    } catch {
      const cachedSnap = await getDoc(ref);
      if (cachedSnap.exists()) {
        existingRaw = cachedSnap.data() as Partial<PilotHangarDoc>;
      }
    }
    const result = applyCheckIn(existingRaw);
    if (result.claimed) {
      await setDoc(ref, buildCleanPilotHangarPayload(uid, result.nextState));
    }
    return {
      claimed: result.claimed,
      alreadyClaimed: result.alreadyClaimed,
      rewardGems: result.rewardGems,
      rewardExp: result.rewardExp,
      hangar: result.nextState,
    };
  };

  const isRecoverableTxError = (err: unknown): boolean => {
    const code = (err as { code?: string } | null)?.code;
    return (
      code === 'aborted' ||
      code === 'failed-precondition' ||
      code === 'unavailable' ||
      code === 'deadline-exceeded' ||
      code === 'internal' ||
      code === 'unknown'
    );
  };

  const isPermissionError = (err: unknown): boolean => {
    const code = (err as { code?: string } | null)?.code;
    const msg = err instanceof Error ? err.message : String(err ?? '');
    return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
  };

  try {
    return await runTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    if (auth.currentUser && isPermissionError(error)) {
      try {
        await auth.currentUser.reload().catch(() => undefined);
        await auth.currentUser.getIdToken(true);
        return await runTx();
      } catch (retryErr) {
        if (isFirestoreQuotaError(retryErr)) {
          throw retryErr;
        }
        if (isPermissionError(retryErr) || isRecoverableTxError(retryErr)) {
          try {
            return await runDirectFallback();
          } catch (fallbackErr) {
            handleFirestoreError(fallbackErr, OperationType.WRITE, path);
          }
        }
        handleFirestoreError(retryErr, OperationType.WRITE, path);
      }
    }
    if (isRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await runDirectFallback();
      } catch (fallbackErr) {
        if (isFirestoreQuotaError(fallbackErr)) {
          throw fallbackErr;
        }
        if (auth.currentUser && isPermissionError(fallbackErr)) {
          try {
            await auth.currentUser.reload().catch(() => undefined);
            await auth.currentUser.getIdToken(true);
            return await runDirectFallback();
          } catch (finalErr) {
            handleFirestoreError(finalErr, OperationType.WRITE, path);
          }
        }
        handleFirestoreError(fallbackErr, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminGrantGemsToUser(params: {
  targetUid: string;
  amount: number;
}): Promise<{
  previousBonusGems: number;
  nextBonusGems: number;
  addedGems: number;
  updatedAvailableGems: number | null;
}> {
  const targetUid = params.targetUid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
    throw new Error('Mã định danh tài khoản người dùng không hợp lệ.');
  }

  const safeAmount = Math.floor(Number(params.amount));
  if (!Number.isFinite(safeAmount) || safeAmount < 1 || safeAmount > 100000) {
    throw new Error('Số Ngọc bổ sung phải là số nguyên từ 1 đến 100.000.');
  }

  const hangarPath = `pilot_hangar/${targetUid}`;
  const hangarRef = doc(db, 'pilot_hangar', targetUid);

  try {
    const { previousBonusGems, nextBonusGems, addedGems } = await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(hangarRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as Partial<PilotHangarDoc>;
        const existingSafe = normalizeHangarState(existingData);
        const prevBonus = safeExistingMonotonicInt(existingData.bonusGems, 100000000);
        const nextBonus = Math.min(100000000, prevBonus + safeAmount);
        const delta = nextBonus - prevBonus;

        if (delta <= 0) {
          throw new Error('Tài khoản này đã đạt giới hạn tối đa Ngọc thưởng.');
        }

        const nextState = preserveExistingHangarMonotonicFields(existingData, {
          ...existingSafe,
          spentGems: safeExistingMonotonicInt(existingData.spentGems, 100000000),
          bonusGems: nextBonus,
        });
        tx.set(hangarRef, buildCleanPilotHangarPayload(targetUid, nextState));
        return { previousBonusGems: prevBonus, nextBonusGems: nextBonus, addedGems: delta };
      }

      const nextBonus = Math.min(100000000, safeAmount);
      const safeDefault = normalizeHangarState(DEFAULT_HANGAR_STATE);
      tx.set(
        hangarRef,
        buildCleanPilotHangarPayload(targetUid, {
          ...safeDefault,
          spentGems: 0,
          bonusGems: nextBonus,
        })
      );
      return { previousBonusGems: 0, nextBonusGems: nextBonus, addedGems: nextBonus };
    });

    // Mirror granted Gems onto existing leaderboard entry so BXH & Admin UI update immediately
    let updatedAvailableGems: number | null = null;
    try {
      const lbRef = doc(db, 'leaderboard', targetUid);
      const lbSnap = await getDoc(lbRef);
      if (lbSnap.exists()) {
        const lbData = lbSnap.data() as Partial<LeaderboardEntryDoc>;
        const currentAvailable = resolveLeaderboardCurrentGems({
          availableGems: lbData.availableGems,
          gemsEarned: lbData.gemsEarned,
          completedLessons: Number(lbData.completedLessons ?? 0) || 0,
          learnedVocabCount: Number(lbData.learnedVocabCount ?? 0) || 0,
          averageQuizScore: Number(lbData.averageQuizScore ?? 0) || 0,
          streakDays: Number(lbData.streakDays ?? 0) || 0,
          totalAccessSeconds: Number(lbData.totalAccessSeconds ?? 0) || 0,
        });
        const currentEarned =
          typeof lbData.gemsEarned === 'number' &&
          Number.isFinite(lbData.gemsEarned) &&
          lbData.gemsEarned >= 0
            ? Math.floor(lbData.gemsEarned)
            : currentAvailable;

        const nextAvailable = Math.min(10000000, currentAvailable + addedGems);
        const nextEarned = Math.min(10000000, Math.max(nextAvailable, currentEarned + addedGems));

        await updateDoc(lbRef, {
          gemsEarned: nextEarned,
          availableGems: nextAvailable,
          updatedAt: serverTimestamp(),
        });
        updatedAvailableGems = nextAvailable;
        clearLeaderboardCache();
      }
    } catch (lbError) {
      console.warn('Could not mirror admin gem grant onto leaderboard entry:', lbError);
    }

    return {
      previousBonusGems,
      nextBonusGems,
      addedGems,
      updatedAvailableGems,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('giới hạn tối đa') ||
        error.message.includes('Số Ngọc bổ sung') ||
        error.message.includes('Mã định danh'))
    ) {
      throw error;
    }
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    handleFirestoreError(error, OperationType.WRITE, hangarPath);
  }
}

export async function adminRenameUser(params: {
  targetUid: string;
  newFullName: string;
}): Promise<{
  fullName: string;
  syncedLeaderboard: boolean;
}> {
  const targetUid = params.targetUid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
    throw new Error('Mã định danh tài khoản người dùng không hợp lệ.');
  }

  const normalized = params.newFullName.replace(/\s+/g, ' ').trim();
  const cleanName = truncate(normalized, 100);
  if (!cleanName) {
    throw new Error('Tên hiển thị không được để trống.');
  }

  const userPath = `users/${targetUid}`;
  const userRef = doc(db, 'users', targetUid);

  try {
    await updateDoc(userRef, {
      fullName: cleanName,
    });
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  // Mirror new display name onto leaderboard entry if present
  let syncedLeaderboard = false;
  try {
    const lbRef = doc(db, 'leaderboard', targetUid);
    const lbSnap = await getDoc(lbRef);
    if (lbSnap.exists()) {
      await updateDoc(lbRef, {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
      syncedLeaderboard = true;
      clearLeaderboardCache();
    }
  } catch (lbErr) {
    console.warn('Could not mirror admin rename onto leaderboard entry:', lbErr);
  }

  // Best-effort sync to 3D club presence, private club leaderName, and marriage records
  try {
    const clubMemberRef = doc(db, 'club_members', targetUid);
    const clubMemberSnap = await getDoc(clubMemberRef);
    if (clubMemberSnap.exists()) {
      await updateDoc(clubMemberRef, {
        displayName: cleanName,
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-critical secondary sync
  }

  try {
    const ledClubsSnap = await getDocs(
      query(collection(db, 'private_clubs'), where('leaderUid', '==', targetUid))
    );
    for (const clubDoc of ledClubsSnap.docs) {
      const data = clubDoc.data() as { leaderName?: string };
      if (data.leaderName !== cleanName) {
        await updateDoc(clubDoc.ref, {
          leaderName: cleanName,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    }
  } catch {
    // Non-critical secondary sync
  }

  try {
    const marSnap = await getDocs(
      query(collection(db, 'pilot_marriages'), where('coupleUids', 'array-contains', targetUid))
    );
    for (const docSnap of marSnap.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      const updates: Record<string, unknown> = {};
      if (data.groomUid === targetUid && data.groomName !== cleanName) {
        updates.groomName = cleanName;
      }
      if (data.brideUid === targetUid && data.brideName !== cleanName) {
        updates.brideName = cleanName;
      }
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDoc(docSnap.ref, updates).catch(() => undefined);
      }
    }
  } catch {
    // Non-critical secondary sync
  }

  return {
    fullName: cleanName,
    syncedLeaderboard,
  };
}

// --- Player-to-Player 3D Pilot Gear Marketplace (Stalls) ---

function normalizeMarketListingDoc(
  id: string,
  raw: Record<string, unknown>
): PilotMarketListingDoc | null {
  const itemId = typeof raw.itemId === 'string' ? raw.itemId : '';
  const catalogItem = PILOT_GEAR_BY_ID[itemId];
  const sellerUid = typeof raw.sellerUid === 'string' ? raw.sellerUid : '';
  if (!sellerUid || !catalogItem || catalogItem.rarity === 'starter') {
    return null;
  }
  const status =
    raw.status === 'active' || raw.status === 'sold' || raw.status === 'cancelled'
      ? raw.status
      : 'active';
  return {
    listingId: typeof raw.listingId === 'string' && raw.listingId ? raw.listingId : id,
    sellerUid,
    sellerName: truncate(
      typeof raw.sellerName === 'string' && raw.sellerName.trim() ? raw.sellerName.trim() : 'Phi công',
      100
    ),
    itemId: catalogItem.id,
    slot: catalogItem.slot,
    itemNameVi: truncate(
      typeof raw.itemNameVi === 'string' && raw.itemNameVi.trim()
        ? raw.itemNameVi.trim()
        : catalogItem.nameVi,
      120
    ),
    rarity: catalogItem.rarity,
    originalPriceGems: Math.max(1, Math.floor(Number(raw.originalPriceGems ?? catalogItem.priceGems) || catalogItem.priceGems)),
    askingPriceGems: Math.max(
      PILOT_MARKET_MIN_PRICE_GEMS,
      Math.min(
        PILOT_MARKET_MAX_PRICE_GEMS,
        Math.floor(Number(raw.askingPriceGems ?? catalogItem.priceGems) || catalogItem.priceGems)
      )
    ),
    status,
    buyerUid: typeof raw.buyerUid === 'string' ? raw.buyerUid : '',
    buyerName: typeof raw.buyerName === 'string' ? truncate(raw.buyerName, 100) : '',
    sellerClaimed: Boolean(raw.sellerClaimed),
    createdAtMs: Math.max(0, Math.floor(Number(raw.createdAtMs ?? 0) || 0)),
    soldAtMs: Math.max(0, Math.floor(Number(raw.soldAtMs ?? 0) || 0)),
    createdAt: raw.createdAt as PilotMarketListingDoc['createdAt'],
    updatedAt: raw.updatedAt as PilotMarketListingDoc['updatedAt'],
  };
}

export function subscribeActiveMarketListings(
  onData: (listings: PilotMarketListingDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'pilot_market_listings'),
    where('status', '==', 'active')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PilotMarketListingDoc[] = [];
      snap.forEach((docSnap) => {
        const parsed = normalizeMarketListingDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed && parsed.status === 'active') {
          list.push(parsed);
        }
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, 'pilot_market_listings');
      }
    }
  );
}

export function subscribeSellerMarketListings(
  sellerUid: string,
  onData: (listings: PilotMarketListingDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'pilot_market_listings'),
    where('sellerUid', '==', sellerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PilotMarketListingDoc[] = [];
      snap.forEach((docSnap) => {
        const parsed = normalizeMarketListingDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (parsed) {
          list.push(parsed);
        }
      });
      list.sort((a, b) => (b.soldAtMs || b.createdAtMs) - (a.soldAtMs || a.createdAtMs));
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, `pilot_market_listings(seller=${sellerUid})`);
      }
    }
  );
}

function isMarketPermissionError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

function isMarketRecoverableTxError(err: unknown): boolean {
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

async function refreshMarketAuthToken(): Promise<void> {
  if (!auth.currentUser) return;
  await auth.currentUser.reload().catch(() => undefined);
  await auth.currentUser.getIdToken(true).catch(() => undefined);
}

async function readServerDocSafe(ref: ReturnType<typeof doc>) {
  try {
    return await getDocFromServer(ref);
  } catch {
    return await getDoc(ref);
  }
}

export async function createMarketListing(params: {
  sellerUid: string;
  sellerName: string;
  itemId: string;
  askingPriceGems: number;
}): Promise<{ hangar: PilotHangarState; listing: PilotMarketListingDoc }> {
  const { sellerUid, sellerName, itemId } = params;
  const item = PILOT_GEAR_BY_ID[itemId];
  if (!item || !isPilotGearSellable(item) || item.rarity === 'starter') {
    throw new Error('Vật phẩm mặc định không thể đăng bán lên gian hàng.');
  }
  const listingRarity: 'rare' | 'epic' | 'legendary' = item.rarity;

  const safePrice = Math.floor(Number(params.askingPriceGems));
  if (
    !Number.isFinite(safePrice) ||
    safePrice < PILOT_MARKET_MIN_PRICE_GEMS ||
    safePrice > PILOT_MARKET_MAX_PRICE_GEMS
  ) {
    throw new Error(
      `Giá bán phải là số nguyên từ ${PILOT_MARKET_MIN_PRICE_GEMS.toLocaleString('vi-VN')} đến ${PILOT_MARKET_MAX_PRICE_GEMS.toLocaleString('vi-VN')} Ngọc.`
    );
  }

  const nowMs = Date.now();
  const rawListingId = `mkt_${sellerUid.slice(0, 12)}_${item.id}_${nowMs.toString(36)}`;
  const listingId = sanitizeId(rawListingId).slice(0, 120);
  const listingPath = `pilot_market_listings/${listingId}`;
  const listingRef = doc(db, 'pilot_market_listings', listingId);
  const hangarRef = doc(db, 'pilot_hangar', sellerUid);
  const safeSellerName = truncate(sellerName.trim() || 'Phi công', 100);

  const buildEscrowResult = (existingData: Partial<PilotHangarDoc>) => {
    const existingSafe = normalizeHangarState(existingData);
    if (!existingSafe.ownedItemIds.includes(item.id)) {
      throw new Error('Vật phẩm này không có trong kho của bạn hoặc đang được đăng bán.');
    }

    const nextOwnedIds = Array.from(
      new Set([...DEFAULT_OWNED_ITEMS, ...existingSafe.ownedItemIds])
    )
      .filter((id) => id !== item.id)
      .slice(0, 100);

    const nextEquipped = {
      helmet: existingSafe.equipped.helmet,
      goggles: existingSafe.equipped.goggles,
      suit: existingSafe.equipped.suit,
      scarf: existingSafe.equipped.scarf,
      backpack: existingSafe.equipped.backpack,
      companion: existingSafe.equipped.companion,
      aircraft: existingSafe.equipped.aircraft,
      ...(existingSafe.pilotGender ? { gender: existingSafe.pilotGender } : {}),
    };
    if (nextEquipped[item.slot] === item.id) {
      nextEquipped[item.slot] = DEFAULT_EQUIPPED_GEAR[item.slot];
    }

    const nextHangar = preserveExistingHangarMonotonicFields(existingData, {
      ...existingSafe,
      ownedItemIds: nextOwnedIds,
      equipped: nextEquipped,
      spentGems: safeExistingMonotonicInt(existingData.spentGems, 100000000),
      bonusGems: safeExistingMonotonicInt(existingData.bonusGems, 100000000),
    });

    const listingDoc: PilotMarketListingDoc = {
      listingId,
      sellerUid,
      sellerName: safeSellerName,
      itemId: item.id,
      slot: item.slot,
      itemNameVi: truncate(item.nameVi, 120),
      rarity: listingRarity,
      originalPriceGems: item.priceGems,
      askingPriceGems: safePrice,
      status: 'active',
      buyerUid: '',
      buyerName: '',
      sellerClaimed: false,
      createdAtMs: nowMs,
      soldAtMs: 0,
    };

    return { nextHangar, listingDoc };
  };

  const executeTx = async () =>
    runTransaction(db, async (tx) => {
      const hangarSnap = await tx.get(hangarRef);
      if (!hangarSnap.exists()) {
        throw new Error('Bạn chưa sở hữu vật phẩm này trong kho.');
      }
      const { nextHangar, listingDoc } = buildEscrowResult(
        hangarSnap.data() as Partial<PilotHangarDoc>
      );

      tx.set(hangarRef, buildCleanPilotHangarPayload(sellerUid, nextHangar));
      tx.set(listingRef, {
        ...listingDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return { hangar: nextHangar, listing: listingDoc };
    });

  const executeSequentialFallback = async () => {
    const hangarSnap = await readServerDocSafe(hangarRef);
    if (!hangarSnap.exists()) {
      throw new Error('Bạn chưa sở hữu vật phẩm này trong kho.');
    }
    const { nextHangar, listingDoc } = buildEscrowResult(
      hangarSnap.data() as Partial<PilotHangarDoc>
    );

    await setDoc(listingRef, {
      ...listingDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(hangarRef, buildCleanPilotHangarPayload(sellerUid, nextHangar));

    return { hangar: nextHangar, listing: listingDoc };
  };

  const isBusinessErr = (err: unknown) =>
    err instanceof Error &&
    (err.message.includes('không có trong kho') ||
      err.message.includes('chưa sở hữu') ||
      err.message.includes('Giá bán') ||
      err.message.includes('mặc định'));

  try {
    return await executeTx();
  } catch (error) {
    if (isBusinessErr(error)) throw error;
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    if (isMarketPermissionError(error) && auth.currentUser) {
      try {
        await refreshMarketAuthToken();
        return await executeTx();
      } catch (retryError) {
        if (isBusinessErr(retryError)) throw retryError;
        if (isFirestoreQuotaError(retryError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        if (isMarketPermissionError(retryError) || isMarketRecoverableTxError(retryError)) {
          try {
            return await executeSequentialFallback();
          } catch (fallbackError) {
            if (isBusinessErr(fallbackError)) throw fallbackError;
            if (isFirestoreQuotaError(fallbackError)) {
              throw new Error(
                'Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.'
              );
            }
            handleFirestoreError(fallbackError, OperationType.WRITE, listingPath);
          }
        }
        handleFirestoreError(retryError, OperationType.WRITE, listingPath);
      }
    }
    if (isMarketRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeSequentialFallback();
      } catch (fallbackError) {
        if (isBusinessErr(fallbackError)) throw fallbackError;
        if (isFirestoreQuotaError(fallbackError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        handleFirestoreError(fallbackError, OperationType.WRITE, listingPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, listingPath);
  }
}

export async function updateMarketListingPrice(params: {
  listingId: string;
  askingPriceGems: number;
}): Promise<void> {
  const safePrice = Math.floor(Number(params.askingPriceGems));
  if (
    !Number.isFinite(safePrice) ||
    safePrice < PILOT_MARKET_MIN_PRICE_GEMS ||
    safePrice > PILOT_MARKET_MAX_PRICE_GEMS
  ) {
    throw new Error(
      `Giá bán phải là số nguyên từ ${PILOT_MARKET_MIN_PRICE_GEMS.toLocaleString('vi-VN')} đến ${PILOT_MARKET_MAX_PRICE_GEMS.toLocaleString('vi-VN')} Ngọc.`
    );
  }

  const listingPath = `pilot_market_listings/${params.listingId}`;
  const runUpdate = () =>
    updateDoc(doc(db, 'pilot_market_listings', params.listingId), {
      askingPriceGems: safePrice,
      updatedAt: serverTimestamp(),
    });

  try {
    await runUpdate();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    if (isMarketPermissionError(error) && auth.currentUser) {
      try {
        await refreshMarketAuthToken();
        await runUpdate();
        return;
      } catch (retryError) {
        if (isFirestoreQuotaError(retryError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        handleFirestoreError(retryError, OperationType.UPDATE, listingPath);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, listingPath);
  }
}

export async function cancelMarketListing(params: {
  listingId: string;
  sellerUid: string;
  localHangar?: PilotHangarState | null;
}): Promise<{ hangar: PilotHangarState; itemId: string }> {
  const { listingId, sellerUid, localHangar } = params;
  const listingPath = `pilot_market_listings/${listingId}`;
  const listingRef = doc(db, 'pilot_market_listings', listingId);
  const hangarRef = doc(db, 'pilot_hangar', sellerUid);

  const buildCancelResult = (
    listingIdVal: string,
    listingRaw: Record<string, unknown>,
    existingRaw: Partial<PilotHangarDoc> | null
  ) => {
    const listing = normalizeMarketListingDoc(listingIdVal, listingRaw);
    if (!listing || listing.sellerUid !== sellerUid) {
      throw new Error('Bạn không có quyền thu hồi vật phẩm này.');
    }
    if (listing.status !== 'active') {
      throw new Error(
        listing.status === 'sold'
          ? 'Vật phẩm này vừa được người chơi khác mua rồi!'
          : 'Vật phẩm này đã được thu hồi trước đó.'
      );
    }

    const existingSafe = existingRaw
      ? normalizeHangarState(existingRaw)
      : localHangar
        ? normalizeHangarState(localHangar)
        : DEFAULT_HANGAR_STATE;

    const nextOwnedIds = Array.from(
      new Set([...DEFAULT_OWNED_ITEMS, ...existingSafe.ownedItemIds, listing.itemId])
    ).slice(0, 100);

    const nextHangar = preserveExistingHangarMonotonicFields(existingRaw, {
      ...existingSafe,
      ownedItemIds: nextOwnedIds,
      spentGems: existingRaw
        ? safeExistingMonotonicInt(existingRaw.spentGems, 100000000)
        : existingSafe.spentGems,
      bonusGems: existingRaw
        ? safeExistingMonotonicInt(existingRaw.bonusGems, 100000000)
        : existingSafe.bonusGems,
    });

    return { listing, nextHangar };
  };

  const executeTx = async () =>
    runTransaction(db, async (tx) => {
      const listingSnap = await tx.get(listingRef);
      const hangarSnap = await tx.get(hangarRef);

      if (!listingSnap.exists()) {
        throw new Error('Không tìm thấy vật phẩm đang đăng bán này.');
      }
      const existingRaw = hangarSnap.exists()
        ? (hangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const { listing, nextHangar } = buildCancelResult(
        listingSnap.id,
        listingSnap.data() as Record<string, unknown>,
        existingRaw
      );

      tx.update(listingRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      tx.set(hangarRef, buildCleanPilotHangarPayload(sellerUid, nextHangar));

      return { hangar: nextHangar, itemId: listing.itemId };
    });

  const executeSequentialFallback = async () => {
    const [listingSnap, hangarSnap] = await Promise.all([
      readServerDocSafe(listingRef),
      readServerDocSafe(hangarRef),
    ]);
    if (!listingSnap.exists()) {
      throw new Error('Không tìm thấy vật phẩm đang đăng bán này.');
    }
    const existingRaw = hangarSnap.exists()
      ? (hangarSnap.data() as Partial<PilotHangarDoc>)
      : null;
    const { listing, nextHangar } = buildCancelResult(
      listingSnap.id,
      listingSnap.data() as Record<string, unknown>,
      existingRaw
    );

    if (!hangarSnap.exists()) {
      const bootstrapHangar = normalizeHangarState(localHangar ?? DEFAULT_HANGAR_STATE);
      await setDoc(hangarRef, buildCleanPilotHangarPayload(sellerUid, bootstrapHangar));
    }

    await updateDoc(listingRef, {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    await setDoc(hangarRef, buildCleanPilotHangarPayload(sellerUid, nextHangar));

    return { hangar: nextHangar, itemId: listing.itemId };
  };

  const isBusinessErr = (err: unknown) =>
    err instanceof Error &&
    (err.message.includes('thu hồi') ||
      err.message.includes('vừa được') ||
      err.message.includes('Không tìm thấy'));

  try {
    return await executeTx();
  } catch (error) {
    if (isBusinessErr(error)) throw error;
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    if (isMarketPermissionError(error) && auth.currentUser) {
      try {
        await refreshMarketAuthToken();
        return await executeTx();
      } catch (retryError) {
        if (isBusinessErr(retryError)) throw retryError;
        if (isFirestoreQuotaError(retryError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        if (isMarketPermissionError(retryError) || isMarketRecoverableTxError(retryError)) {
          try {
            return await executeSequentialFallback();
          } catch (fallbackError) {
            if (isBusinessErr(fallbackError)) throw fallbackError;
            if (isFirestoreQuotaError(fallbackError)) {
              throw new Error(
                'Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.'
              );
            }
            handleFirestoreError(fallbackError, OperationType.WRITE, listingPath);
          }
        }
        handleFirestoreError(retryError, OperationType.WRITE, listingPath);
      }
    }
    if (isMarketRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeSequentialFallback();
      } catch (fallbackError) {
        if (isBusinessErr(fallbackError)) throw fallbackError;
        if (isFirestoreQuotaError(fallbackError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        handleFirestoreError(fallbackError, OperationType.WRITE, listingPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, listingPath);
  }
}

export async function purchaseMarketListing(params: {
  listingId: string;
  buyerUid: string;
  buyerName: string;
  availableGems: number;
  localHangar?: PilotHangarState | null;
}): Promise<{ hangar: PilotHangarState; listing: PilotMarketListingDoc }> {
  const { listingId, buyerUid, buyerName, availableGems, localHangar } = params;
  const listingPath = `pilot_market_listings/${listingId}`;
  const listingRef = doc(db, 'pilot_market_listings', listingId);
  const buyerHangarRef = doc(db, 'pilot_hangar', buyerUid);
  const safeBuyerName = truncate(buyerName.trim() || 'Phi công', 100);

  if (auth.currentUser && auth.currentUser.uid !== buyerUid) {
    throw new Error('Phiên đăng nhập không khớp. Vui lòng tải lại trang rồi thử lại.');
  }

  const buildPurchaseResult = (
    listingIdVal: string,
    listingRaw: Record<string, unknown>,
    existingRaw: Partial<PilotHangarDoc> | null
  ) => {
    const listing = normalizeMarketListingDoc(listingIdVal, listingRaw);
    if (!listing || listing.status !== 'active') {
      throw new Error('Vật phẩm này vừa được người khác mua hoặc đã bị thu hồi.');
    }
    if (listing.sellerUid === buyerUid) {
      throw new Error('Bạn không thể tự mua vật phẩm trong gian hàng của chính mình.');
    }
    if (availableGems < listing.askingPriceGems) {
      const missing = listing.askingPriceGems - availableGems;
      throw new Error(`Bạn còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc để mua vật phẩm này.`);
    }

    const existingSafe = existingRaw
      ? normalizeHangarState(existingRaw)
      : localHangar
        ? normalizeHangarState(localHangar)
        : DEFAULT_HANGAR_STATE;

    if (existingSafe.ownedItemIds.includes(listing.itemId)) {
      throw new Error('Bạn đã sở hữu vật phẩm này trong kho rồi.');
    }

    const nextOwnedIds = Array.from(
      new Set([...DEFAULT_OWNED_ITEMS, ...existingSafe.ownedItemIds, listing.itemId])
    ).slice(0, 100);
    const baseSpent = existingRaw
      ? safeExistingMonotonicInt(existingRaw.spentGems, 100000000)
      : existingSafe.spentGems;
    const baseBonus = existingRaw
      ? safeExistingMonotonicInt(existingRaw.bonusGems, 100000000)
      : existingSafe.bonusGems;
    const nextSpentGems = Math.min(100000000, baseSpent + listing.askingPriceGems);
    const soldAtMs = Date.now();

    const nextHangar = preserveExistingHangarMonotonicFields(existingRaw, {
      ...existingSafe,
      ownedItemIds: nextOwnedIds,
      spentGems: nextSpentGems,
      bonusGems: baseBonus,
    });

    return {
      listing,
      nextHangar,
      soldAtMs,
      soldListing: {
        ...listing,
        status: 'sold' as const,
        buyerUid,
        buyerName: safeBuyerName,
        soldAtMs,
      },
    };
  };

  const executeTx = async () =>
    runTransaction(db, async (tx) => {
      const listingSnap = await tx.get(listingRef);
      const buyerHangarSnap = await tx.get(buyerHangarRef);

      if (!listingSnap.exists()) {
        throw new Error('Vật phẩm này không còn tồn tại trên gian hàng.');
      }
      const existingRaw = buyerHangarSnap.exists()
        ? (buyerHangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const { nextHangar, soldAtMs, soldListing } = buildPurchaseResult(
        listingSnap.id,
        listingSnap.data() as Record<string, unknown>,
        existingRaw
      );

      tx.update(listingRef, {
        status: 'sold',
        buyerUid,
        buyerName: safeBuyerName,
        soldAtMs,
        updatedAt: serverTimestamp(),
      });
      tx.set(buyerHangarRef, buildCleanPilotHangarPayload(buyerUid, nextHangar));

      return { hangar: nextHangar, listing: soldListing };
    });

  const buyerHangarPath = `pilot_hangar/${buyerUid}`;
  let lastFailedPath = listingPath;

  const executeSequentialFallback = async () => {
    const [listingSnap, buyerHangarSnap] = await Promise.all([
      readServerDocSafe(listingRef),
      readServerDocSafe(buyerHangarRef),
    ]);

    if (!listingSnap.exists()) {
      throw new Error('Vật phẩm này không còn tồn tại trên gian hàng.');
    }
    const existingRaw = buyerHangarSnap.exists()
      ? (buyerHangarSnap.data() as Partial<PilotHangarDoc>)
      : null;
    const { nextHangar, soldAtMs, soldListing } = buildPurchaseResult(
      listingSnap.id,
      listingSnap.data() as Record<string, unknown>,
      existingRaw
    );

    // Mark the listing sold first so buyer gems are never deducted if listing update is rejected
    lastFailedPath = listingPath;
    await updateDoc(listingRef, {
      status: 'sold',
      buyerUid,
      buyerName: safeBuyerName,
      soldAtMs,
      updatedAt: serverTimestamp(),
    });

    lastFailedPath = buyerHangarPath;
    try {
      await setDoc(buyerHangarRef, buildCleanPilotHangarPayload(buyerUid, nextHangar));
    } catch (hangarErr) {
      if (isMarketPermissionError(hangarErr) && auth.currentUser) {
        await refreshMarketAuthToken();
        await setDoc(buyerHangarRef, buildCleanPilotHangarPayload(buyerUid, nextHangar));
      } else {
        throw hangarErr;
      }
    }

    return { hangar: nextHangar, listing: soldListing };
  };

  const isBusinessErr = (err: unknown) =>
    err instanceof Error &&
    (err.message.includes('không còn tồn tại') ||
      err.message.includes('vừa được người khác') ||
      err.message.includes('không thể tự mua') ||
      err.message.includes('còn thiếu') ||
      err.message.includes('đã sở hữu') ||
      err.message.includes('Phiên đăng nhập'));

  try {
    return await executeTx();
  } catch (error) {
    if (isBusinessErr(error)) throw error;
    if (isFirestoreQuotaError(error)) {
      throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
    }
    if (isMarketPermissionError(error) && auth.currentUser) {
      try {
        await refreshMarketAuthToken();
        return await executeTx();
      } catch (retryError) {
        if (isBusinessErr(retryError)) throw retryError;
        if (isFirestoreQuotaError(retryError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        if (isMarketPermissionError(retryError) || isMarketRecoverableTxError(retryError)) {
          try {
            return await executeSequentialFallback();
          } catch (fallbackError) {
            if (isBusinessErr(fallbackError)) throw fallbackError;
            if (isFirestoreQuotaError(fallbackError)) {
              throw new Error(
                'Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.'
              );
            }
            handleFirestoreError(fallbackError, OperationType.WRITE, lastFailedPath);
          }
        }
        handleFirestoreError(retryError, OperationType.WRITE, listingPath);
      }
    }
    if (isMarketRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeSequentialFallback();
      } catch (fallbackError) {
        if (isBusinessErr(fallbackError)) throw fallbackError;
        if (isFirestoreQuotaError(fallbackError)) {
          throw new Error('Firestore đang tạm chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
        }
        handleFirestoreError(fallbackError, OperationType.WRITE, lastFailedPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, listingPath);
  }
}

export async function claimSoldMarketListingProceeds(params: {
  listingId: string;
  sellerUid: string;
}): Promise<{
  listing: PilotMarketListingDoc;
  creditedGems: number;
  hangar: PilotHangarState;
} | null> {
  const { listingId, sellerUid } = params;
  const listingPath = `pilot_market_listings/${listingId}`;
  const listingRef = doc(db, 'pilot_market_listings', listingId);
  const sellerHangarRef = doc(db, 'pilot_hangar', sellerUid);

  const buildClaimResult = (
    listingIdVal: string,
    listingRaw: Record<string, unknown>,
    existingRaw: Partial<PilotHangarDoc> | null
  ) => {
    const listing = normalizeMarketListingDoc(listingIdVal, listingRaw);
    if (
      !listing ||
      listing.sellerUid !== sellerUid ||
      listing.status !== 'sold' ||
      listing.sellerClaimed
    ) {
      return null;
    }

    const existingSafe = existingRaw
      ? normalizeHangarState(existingRaw)
      : DEFAULT_HANGAR_STATE;

    const baseSpent = existingRaw
      ? safeExistingMonotonicInt(existingRaw.spentGems, 100000000)
      : existingSafe.spentGems;
    const baseBonus = existingRaw
      ? safeExistingMonotonicInt(existingRaw.bonusGems, 100000000)
      : existingSafe.bonusGems;
    const nextBonusGems = Math.min(100000000, baseBonus + listing.askingPriceGems);

    const nextHangar = preserveExistingHangarMonotonicFields(existingRaw, {
      ...existingSafe,
      spentGems: baseSpent,
      bonusGems: nextBonusGems,
    });

    return {
      listing: { ...listing, sellerClaimed: true },
      creditedGems: listing.askingPriceGems,
      hangar: nextHangar,
    };
  };

  const executeTx = async () =>
    runTransaction(db, async (tx) => {
      const listingSnap = await tx.get(listingRef);
      const sellerHangarSnap = await tx.get(sellerHangarRef);

      if (!listingSnap.exists()) return null;
      const existingRaw = sellerHangarSnap.exists()
        ? (sellerHangarSnap.data() as Partial<PilotHangarDoc>)
        : null;
      const built = buildClaimResult(
        listingSnap.id,
        listingSnap.data() as Record<string, unknown>,
        existingRaw
      );
      if (!built) return null;

      tx.update(listingRef, {
        sellerClaimed: true,
        updatedAt: serverTimestamp(),
      });
      tx.set(sellerHangarRef, buildCleanPilotHangarPayload(sellerUid, built.hangar));

      return built;
    });

  const executeSequentialFallback = async () => {
    const [listingSnap, sellerHangarSnap] = await Promise.all([
      readServerDocSafe(listingRef),
      readServerDocSafe(sellerHangarRef),
    ]);
    if (!listingSnap.exists()) return null;
    const existingRaw = sellerHangarSnap.exists()
      ? (sellerHangarSnap.data() as Partial<PilotHangarDoc>)
      : null;
    const built = buildClaimResult(
      listingSnap.id,
      listingSnap.data() as Record<string, unknown>,
      existingRaw
    );
    if (!built) return null;

    if (!sellerHangarSnap.exists()) {
      await setDoc(
        sellerHangarRef,
        buildCleanPilotHangarPayload(sellerUid, DEFAULT_HANGAR_STATE)
      );
    }

    await updateDoc(listingRef, {
      sellerClaimed: true,
      updatedAt: serverTimestamp(),
    });
    await setDoc(sellerHangarRef, buildCleanPilotHangarPayload(sellerUid, built.hangar));

    return built;
  };

  try {
    return await executeTx();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      return null;
    }
    if (isMarketPermissionError(error) && auth.currentUser) {
      try {
        await refreshMarketAuthToken();
        return await executeTx();
      } catch (retryError) {
        if (isFirestoreQuotaError(retryError)) return null;
        if (isMarketPermissionError(retryError) || isMarketRecoverableTxError(retryError)) {
          try {
            return await executeSequentialFallback();
          } catch (fallbackError) {
            if (isFirestoreQuotaError(fallbackError)) return null;
            handleFirestoreError(fallbackError, OperationType.WRITE, listingPath);
          }
        }
        handleFirestoreError(retryError, OperationType.WRITE, listingPath);
      }
    }
    if (isMarketRecoverableTxError(error)) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return await executeSequentialFallback();
      } catch (fallbackError) {
        if (isFirestoreQuotaError(fallbackError)) return null;
        handleFirestoreError(fallbackError, OperationType.WRITE, listingPath);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, listingPath);
  }
}




