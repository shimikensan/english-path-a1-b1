import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { ALL_DEFAULT_LESSONS, DEFAULT_LEVELS, DEFAULT_READING_PASSAGES } from '../data';
import {
  DAILY_CHECKIN_REWARD_EXP,
  DAILY_CHECKIN_REWARD_GEMS,
  hasCheckedInToday,
  mergeDailyCheckInStates,
  normalizeDailyCheckInState,
} from '../data/dailyCheckIn';
import {
  calculateMonthlyExpHistoryMap,
  calculateWeeklyExpHistoryMap,
  calculateWindowActivityExp,
  computeExpBreakdown,
  getPilotExpLevel,
  mergeMonthlyExpHistory,
  mergeWeeklyExpHistory,
  type ExpBreakdown,
  type PilotExpLevelInfo,
} from '../utils/experiencePoints';
import { computeEarnedLevelBadgeIds } from '../data/levelBadges';
import {
  getLuckyWheelAvailability,
  LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS,
  LUCKY_WHEEL_SPIN_EXP,
  type LuckyWheelSegment,
} from '../data/luckyWheel';
import {
  calculateWeeklyActivityGems,
  computeGemBreakdown,
  DEFAULT_EQUIPPED_GEAR,
  DEFAULT_HANGAR_STATE,
  DEFAULT_OWNED_ITEMS,
  getLessonGemReward,
  getPilotGearQuickSellGems,
  isPilotGearSellable,
  PILOT_GEAR_CATALOG,
  PILOT_GENDER_CHANGE_COST_GEMS,
  PILOT_MARKET_MAX_PRICE_GEMS,
  PILOT_MARKET_MIN_PRICE_GEMS,
  type GemBreakdown,
  type PilotGearSlot,
  type PilotGender,
  type PilotHangarState,
} from '../data/pilotGearCatalog';
import { syncUserNameAcrossRelationships } from '../services/marriageService';
import {
  checkAiFeatureEnabled,
  DEFAULT_AI_FEATURE_SETTINGS,
  subscribeAiFeatureSettings,
} from '../services/aiFeatureSettingsService';
import { CARO_DRAW_EXP, CARO_LOSS_EXP, CARO_WIN_EXP } from '../services/caroService';
import {
  CLUB_DUEL_DRAW_EXP,
  CLUB_DUEL_LOSS_EXP,
  CLUB_DUEL_WIN_EXP,
} from '../services/clubVocabDuelService';
import { RPS_LOSS_EXP, RPS_WIN_EXP } from '../services/rpsService';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  googleProvider,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from '../firebase';
import { recordDailyQuizCompleted, recordDailyVocabLearned } from '../utils/dailyChallenges';
import {
  dispatchLevelUpCelebration,
  getLevelCompletionBonusGems,
  getNextCefrLevel,
  hasCelebratedLevelCompletion,
  isCefrProgressionLevel,
  isHigherCefrLevel,
  markLevelCompletionCelebrated,
} from '../utils/levelCelebration';
import {
  cancelMarketListing,
  checkIsAdmin,
  checkUserRevoked,
  claimSoldMarketListingProceeds,
  clearLeaderboardCache,
  createMarketListing,
  ensureUserProfile,
  fetchLessonsOnce,
  fetchLevelsOnce,
  fetchPublicLeaderboardOnce,
  fetchReadingPassagesOnce,
  getCachedLeaderboardSnapshot,
  mergeLuckyWheelStates,
  normalizeLuckyWheelState,
  purchaseMarketListing,
  savePilotHangarState,
  claimDailyCheckInInHangar,
  seedCurriculumToFirestore,
  subscribeActiveMarketListings,
  subscribePilotHangar,
  subscribeQuizResults,
  subscribeSellerMarketListings,
  subscribeUserProfile,
  subscribeUserProgress,
  subscribeUserVocabulary,
  submitQuizAttempt,
  syncUserLeaderboardEntry,
  toggleUserVocabularyState,
  updateMarketListingPrice,
  updateUserAccessTime,
  updateUserProfileData,
} from '../services/firestoreService';
import {
  DIVORCE_COST_GEMS,
  divorceMarriage,
  fetchMarriageById,
  organizeWeddingCeremony,
  PROPOSAL_FEE_GEMS,
  PROPOSAL_MIN_GEMS_REQUIRED,
  respondToMarriageProposal,
  sendMarriageProposal,
  subscribeActiveMarriages,
  subscribeMyMarriage,
  subscribeMyProposals,
  triggerMarriageCelebration,
  WEDDING_COST_GEMS,
  WEDDING_MIN_GEMS_REQUIRED,
} from '../services/marriageService';
import {
  clearFarmTheftHistoryTx,
  clearWitheredSunflowerPlotTx,
  harvestSunflowerPlotTx,
  plantSunflowerSeedTx,
  stealRipeSunflowerPlotTx,
  subscribePilotFarm,
} from '../services/farmService';
import {
  DEFAULT_PILOT_FARM_STATE,
  normalizePilotFarmState,
  SUNFLOWER_SEED_BY_LEVEL,
} from '../data/sunflowerFarm';
import {
  claimMountainClimbGemsTx,
  getEntitledGemsForMountainClimb,
  settleMountainTimeoutPenaltyTx,
  subscribeMyMountainClimbs,
} from '../services/mountainClimbService';
import { subscribeMyEdenGardens } from '../services/edenGardenService';
import { getMountainPeakConfig } from '../data/mountainClimb';
import {
  DICE_BET_OPTIONS,
  DICE_LEVEL_BONUS_GEMS,
  DICE_LOSS_EXP,
  DICE_WIN_EXP,
  DICE_WIN_MULTIPLIER,
  type DiceFaceValue,
} from '../data/diceQuizBank';
import type {
  AiFeatureKey,
  AiFeatureSettingsDoc,
  EdenGardenDoc,
  LeaderboardEntryDoc,
  LearnerCEFRLevel,
  LessonDoc,
  LevelDoc,
  MountainClimbDoc,
  PilotFarmState,
  PilotMarketListingDoc,
  PilotMarriageDoc,
  PilotProposalDoc,
  QuizRating,
  QuizResultDoc,
  ReadingPassageDoc,
  UserProfile,
  UserProgressDoc,
  UserVocabularyDoc,
  VocabularyItem,
} from '../types';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  getCurrentIsoWeekInfo,
  getCurrentMonthInfo,
  toTimestampMillis,
} from '../utils/helpers';
import {
  readOfflineProfileCache,
  readOfflineVocabCache,
  readOfflineVocabFromCacheStorage,
  saveOfflineProfileCache,
  saveOfflineVocabCache,
} from '../utils/offlineVocabCache';
import {
  clearLastReminderShownMs,
  computeLastStudyTimestampMs,
  writeLocalLastStudyMs,
} from '../utils/studyReminder';

const CANONICAL_LEVEL_RANK: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  ESP: 6,
  TOEIC: 7,
  IELTS: 8,
};

function getLevelSortRank(levelId: string, fallbackOrder: number): number {
  return CANONICAL_LEVEL_RANK[levelId] ?? 100 + fallbackOrder;
}

const VALID_LEARNER_LEVELS: ReadonlySet<LearnerCEFRLevel> = new Set(['A1', 'A2', 'B1', 'B2', 'C1']);

function parseLearnerLevel(raw: string | null): LearnerCEFRLevel {
  if (raw && VALID_LEARNER_LEVELS.has(raw as LearnerCEFRLevel)) {
    return raw as LearnerCEFRLevel;
  }
  return 'A1';
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  title?: string;
  durationMs?: number;
  action?: ToastAction;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'reminder';
  title?: string;
  message: string;
  durationMs?: number;
  action?: ToastAction;
}

export interface GemFlightEvent {
  key: number;
  amount: number;
  lessonCompleted: boolean;
  label?: string;
}

interface AppContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  needsEmailVerification: boolean;
  revokedNotice: string | null;
  clearRevokedNotice: () => void;
  profile: UserProfile | null;
  isAdmin: boolean;
  dataLoading: boolean;
  studyDataHydrated: boolean;
  lastStudyAtMs: number | null;
  recordStudyActivity: () => void;
  firestoreSeeded: boolean;
  levels: LevelDoc[];
  lessons: LessonDoc[];
  readingPassages: ReadingPassageDoc[];
  readingPassagesSeeded: boolean;
  readingPassagesLoading: boolean;
  progressMap: Record<string, UserProgressDoc>;
  quizResults: QuizResultDoc[];
  vocabMap: Record<string, UserVocabularyDoc>;
  offlineVocabSyncedAt: number | null;
  isOnline: boolean;
  leaderboard: LeaderboardEntryDoc[];
  leaderboardLoading: boolean;
  leaderboardError: string | null;
  quotaExceeded: boolean;
  refreshLeaderboard: (force?: boolean) => Promise<void>;
  refreshCurriculum: (force?: boolean) => Promise<void>;
  refreshReadingPassages: (force?: boolean) => Promise<void>;
  toasts: ToastMessage[];
  addToast: (type: ToastMessage['type'], message: string, options?: ToastOptions) => void;
  dismissToast: (id: string) => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string, level: LearnerCEFRLevel) => Promise<void>;
  sendResetPasswordEmail: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  changeUserPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  updateProfileSettings: (updates: {
    fullName?: string;
    currentLevel?: LearnerCEFRLevel;
    dailyGoalMinutes?: number;
    reminderEnabled?: boolean;
    avatarUrl?: string;
  }) => Promise<void>;
  updateUserAvatar: (avatarUrl: string) => Promise<boolean>;
  toggleVocabState: (
    lesson: LessonDoc,
    vocab: VocabularyItem,
    changes: { isFavorite?: boolean; isLearned?: boolean }
  ) => Promise<void>;
  saveQuizAttempt: (params: {
    lesson: LessonDoc;
    score: number;
    totalQuestions: number;
    correctAnswers: number;
    wrongAnswers: number;
    rating: QuizRating;
    durationSeconds: number;
  }) => Promise<string>;
  hangarState: PilotHangarState;
  hangarHydrated: boolean;
  gemBreakdown: GemBreakdown;
  expBreakdown: ExpBreakdown;
  pilotExpLevel: PilotExpLevelInfo;
  gemFlightEvent: GemFlightEvent | null;
  triggerGemFlight: (params: Omit<GemFlightEvent, 'key'>) => void;
  clearGemFlight: () => void;
  selectPilotGender: (gender: PilotGender) => Promise<boolean>;
  purchasePilotGear: (itemId: string) => Promise<boolean>;
  equipPilotGear: (slot: PilotGearSlot, itemId: string) => Promise<void>;
  activeMarketListings: PilotMarketListingDoc[];
  myMarketListings: PilotMarketListingDoc[];
  quickSellPilotGear: (itemId: string) => Promise<boolean>;
  listPilotGearOnStall: (itemId: string, askingPriceGems: number) => Promise<boolean>;
  updateMyStallListingPrice: (listingId: string, askingPriceGems: number) => Promise<boolean>;
  cancelMyStallListing: (listingId: string) => Promise<boolean>;
  buyFromPlayerStall: (listingId: string) => Promise<boolean>;
  awardBonusGems: (amount: number, reason?: string, bonusExp?: number) => void;
  claimDailyCheckIn: () => Promise<{
    claimed: boolean;
    alreadyClaimed?: boolean;
    rewardGems: number;
    rewardExp?: number;
  }>;
  consumeLuckyWheelTurn: () => boolean;
  consumePaidLuckyWheelTurn: () => boolean;
  grantLuckyWheelReward: (segment: LuckyWheelSegment) => void;
  buyLuckyWheelSpinWithGems: () => Promise<boolean>;
  settleRpsDuelGems: (params: { deltaGems: number; opponentName: string }) => Promise<void>;
  settleCaroDuelGems: (params: {
    deltaGems: number;
    outcome: 'win' | 'loss' | 'draw';
    opponentName: string;
  }) => Promise<void>;
  settleClubVocabDuelGems: (params: {
    stakeGems: number;
    outcome: 'win' | 'loss' | 'draw';
    opponentName: string;
  }) => Promise<void>;
  settleDiceGameGems: (params: {
    outcome: 'win' | 'loss';
    betGems: number;
    levelId: LearnerCEFRLevel;
    rolledFace: DiceFaceValue;
    predictedFace: DiceFaceValue;
    reason?: 'wrong_face' | 'quiz_failed';
  }) => Promise<void>;
  myProposals: PilotProposalDoc[];
  activeMarriages: PilotMarriageDoc[];
  myActiveEngagement: PilotProposalDoc | null;
  myMarriage: PilotMarriageDoc | null;
  pendingIncomingProposalsCount: number;
  proposeMarriage: (params: {
    recipientUid: string;
    recipientName: string;
    recipientGender: PilotGender;
    message?: string;
  }) => Promise<boolean>;
  respondProposal: (
    proposalId: string,
    action: 'accepted' | 'declined' | 'cancelled'
  ) => Promise<boolean>;
  organizeWedding: (proposal: PilotProposalDoc) => Promise<PilotMarriageDoc | null>;
  divorceCurrentMarriage: () => Promise<boolean>;
  farmState: PilotFarmState;
  farmHydrated: boolean;
  plantSunflowerSeed: (plotIndex: number, levelId: LearnerCEFRLevel) => Promise<boolean>;
  harvestSunflowerPlot: (plotIndex: number) => Promise<{
    ok: boolean;
    rewardGems: number;
    rewardExp: number;
    multiplier: 2 | 1 | 0;
  }>;
  clearWitheredSunflowerPlot: (plotIndex: number) => Promise<boolean>;
  stealOtherPlayerSunflowerPlot: (params: {
    ownerUid: string;
    ownerName: string;
    plotIndex: number;
    stealth: boolean;
  }) => Promise<{
    ok: boolean;
    gainedGems: number;
    gainedExp: number;
    fullRewardGems: number;
    lostToStealthGems: number;
    stealth: boolean;
  }>;
  clearFarmTheftHistory: () => Promise<boolean>;
  myMountainClimbs: MountainClimbDoc[];
  pendingMountainInvitesCount: number;
  myEdenGardens: EdenGardenDoc[];
  pendingEdenInvitesCount: number;
  aiFeatureSettings: AiFeatureSettingsDoc;
  isAiFeatureEnabled: (featureKey: AiFeatureKey) => boolean;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng chức năng Quên mật khẩu.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng nhập ít nhất 6 ký tự.';
    case 'auth/invalid-email':
      return 'Địa chỉ email không hợp lệ.';
    case 'auth/popup-closed-by-user':
      return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trên Firebase Console. Bạn có thể đăng nhập nhanh bằng Google hoặc bật Email/Password trong Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Bạn thao tác quá nhiều lần. Vui lòng chờ một lát rồi thử lại.';
    case 'auth/requires-recent-login':
      return 'Vui lòng đăng xuất và đăng nhập lại trước khi đổi mật khẩu.';
    default:
      return error instanceof Error ? error.message : 'Đã xảy ra lỗi xác thực. Vui lòng thử lại.';
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [revokedNotice, setRevokedNotice] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [aiFeatureSettings, setAiFeatureSettings] = useState<AiFeatureSettingsDoc>(() => ({
    ...DEFAULT_AI_FEATURE_SETTINGS,
  }));

  const isAiFeatureEnabled = useCallback(
    (featureKey: AiFeatureKey) => checkAiFeatureEnabled(aiFeatureSettings, featureKey),
    [aiFeatureSettings]
  );

  const clearRevokedNotice = useCallback(() => setRevokedNotice(null), []);

  const [firestoreLevels, setFirestoreLevels] = useState<LevelDoc[]>([]);
  const [firestoreLessons, setFirestoreLessons] = useState<LessonDoc[]>([]);
  const [firestoreReadings, setFirestoreReadings] = useState<ReadingPassageDoc[]>([]);
  const [readingPassagesLoaded, setReadingPassagesLoaded] = useState(false);
  const [readingPassagesLoading, setReadingPassagesLoading] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, UserProgressDoc>>({});
  const [quizResults, setQuizResults] = useState<QuizResultDoc[]>([]);
  const [vocabMap, setVocabMap] = useState<Record<string, UserVocabularyDoc>>({});
  const [offlineVocabSyncedAt, setOfflineVocabSyncedAt] = useState<number | null>(null);
  const isOnline = useOnlineStatus();
  const [progressHydrated, setProgressHydrated] = useState(false);
  const [quizHydrated, setQuizHydrated] = useState(false);
  const [vocabHydrated, setVocabHydrated] = useState(false);
  const [hangarHydrated, setHangarHydrated] = useState(false);
  const [farmHydrated, setFarmHydrated] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDoc[]>(() =>
    getCachedLeaderboardSnapshot()
  );
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [localStudyTick, setLocalStudyTick] = useState(0);
  const [hangarState, setHangarState] = useState<PilotHangarState>(DEFAULT_HANGAR_STATE);
  const hangarStateRef = useRef<PilotHangarState>(DEFAULT_HANGAR_STATE);
  hangarStateRef.current = hangarState;
  const hangarWriteChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const hangarWriteSeqRef = useRef(0);
  const [farmState, setFarmState] = useState<PilotFarmState>(DEFAULT_PILOT_FARM_STATE);
  const farmStateRef = useRef<PilotFarmState>(DEFAULT_PILOT_FARM_STATE);
  farmStateRef.current = farmState;
  const [activeMarketListings, setActiveMarketListings] = useState<PilotMarketListingDoc[]>([]);
  const [myMarketListings, setMyMarketListings] = useState<PilotMarketListingDoc[]>([]);
  const [myProposals, setMyProposals] = useState<PilotProposalDoc[]>([]);
  const [activeMarriages, setActiveMarriages] = useState<PilotMarriageDoc[]>([]);
  const [myDirectMarriage, setMyDirectMarriage] = useState<PilotMarriageDoc | null>(null);
  const [myMountainClimbs, setMyMountainClimbs] = useState<MountainClimbDoc[]>([]);
  const [myEdenGardens, setMyEdenGardens] = useState<EdenGardenDoc[]>([]);
  const claimingListingIdsRef = useRef<Set<string>>(new Set());
  const claimingMountainIdsRef = useRef<Set<string>>(new Set());
  const settlingMountainTimeoutIdsRef = useRef<Set<string>>(new Set());
  const [gemFlightEvent, setGemFlightEvent] = useState<GemFlightEvent | null>(null);

  const triggerGemFlight = useCallback((params: Omit<GemFlightEvent, 'key'>) => {
    const safeAmount = Math.max(0, Math.floor(params.amount));
    if (safeAmount <= 0) return;
    setGemFlightEvent({
      ...params,
      amount: safeAmount,
      key: Date.now() + Math.floor(Math.random() * 1000),
    });
  }, []);

  const clearGemFlight = useCallback(() => {
    setGemFlightEvent(null);
  }, []);

  const autoSeededRef = useRef(false);
  const quotaToastShownRef = useRef(false);
  const lastLeaderboardSigRef = useRef('');
  const selfHealedNameKeysRef = useRef<Set<string>>(new Set());
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const profileRef = useRef<UserProfile | null>(null);
  const trackedAccessUidRef = useRef<string | null>(null);
  const pendingAccessSecondsRef = useRef(0);
  const lastAccessTickMsRef = useRef(Date.now());
  const lastSyncedAccessSecondsRef = useRef(0);
  const hasFlushedAccessOnceRef = useRef(false);
  const flushingAccessRef = useRef(false);

  useEffect(() => {
    profileRef.current = profile;
    if (!profile?.uid) {
      return;
    }
    if (trackedAccessUidRef.current !== profile.uid) {
      trackedAccessUidRef.current = profile.uid;
      pendingAccessSecondsRef.current = 0;
      lastAccessTickMsRef.current = Date.now();
      lastSyncedAccessSecondsRef.current = Math.max(0, Math.floor(profile.totalAccessSeconds ?? 0));
      hasFlushedAccessOnceRef.current = false;
    } else if (typeof profile.totalAccessSeconds === 'number' && Number.isFinite(profile.totalAccessSeconds)) {
      lastSyncedAccessSecondsRef.current = Math.max(
        lastSyncedAccessSecondsRef.current,
        Math.floor(profile.totalAccessSeconds)
      );
    }
  }, [profile]);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = toastTimersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type: ToastMessage['type'], message: string, options?: ToastOptions) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const durationMs = options?.durationMs ?? (type === 'reminder' ? 12000 : 4500);
      setToasts((prev) => {
        // Avoid stacking multiple reminder toasts simultaneously
        const filtered =
          type === 'reminder' ? prev.filter((t) => t.type !== 'reminder') : prev;
        return [
          ...filtered.slice(-3),
          {
            id,
            type,
            title: options?.title,
            message,
            durationMs,
            action: options?.action,
          },
        ];
      });
      const timerId = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
      toastTimersRef.current.set(id, timerId);
    },
    []
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const notifyQuotaExceeded = useCallback(() => {
    setQuotaExceeded(true);
    if (!quotaToastShownRef.current) {
      quotaToastShownRef.current = true;
      addToast(
        'info',
        'Firestore đã chạm giới hạn lượt đọc miễn phí hôm nay. Bạn vẫn có thể học toàn bộ 51 bài chuẩn; hạn mức sẽ tự đặt lại vào ngày mai.'
      );
    }
  }, [addToast]);

  const refreshLeaderboard = useCallback(
    async (force = false) => {
      setLeaderboardLoading(true);
      setLeaderboardError(null);
      try {
        const { entries } = await fetchPublicLeaderboardOnce(force);
        setLeaderboard(entries);
        setQuotaExceeded(false);
        setLeaderboardError(null);
      } catch (err) {
        const cached = getCachedLeaderboardSnapshot();
        if (cached.length > 0) {
          setLeaderboard(cached);
        }
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
          setLeaderboardError(
            'Cloud Firestore đã chạm giới hạn lượt đọc miễn phí trong ngày (Spark Free Tier). Hạn mức sẽ tự động đặt lại vào ngày mai.'
          );
        } else if (cached.length === 0) {
          setLeaderboardError('Chưa thể tải bảng xếp hạng lúc này. Vui lòng thử lại sau ít giây.');
        }
      } finally {
        setLeaderboardLoading(false);
      }
    },
    [notifyQuotaExceeded]
  );

  const refreshCurriculum = useCallback(
    async (force = false) => {
      try {
        const [lvls, lsns] = await Promise.all([
          fetchLevelsOnce(isAdmin, force),
          fetchLessonsOnce(isAdmin, force),
        ]);
        setFirestoreLevels(lvls);
        setFirestoreLessons(lsns);
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
        }
      }
    },
    [isAdmin, notifyQuotaExceeded]
  );

  const refreshReadingPassages = useCallback(
    async (force = false) => {
      if (!firebaseUser || !firebaseUser.emailVerified) return;
      if (!force && readingPassagesLoaded) return;
      setReadingPassagesLoading(true);
      try {
        const items = await fetchReadingPassagesOnce(isAdmin, force);
        setFirestoreReadings(items);
        setReadingPassagesLoaded(true);
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
        }
      } finally {
        setReadingPassagesLoading(false);
      }
    },
    [firebaseUser, isAdmin, readingPassagesLoaded, notifyQuotaExceeded]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setProgressMap({});
        setQuizResults([]);
        setVocabMap({});
        setOfflineVocabSyncedAt(null);
        setProgressHydrated(false);
        setQuizHydrated(false);
        setVocabHydrated(false);
        setHangarHydrated(false);
        setMyMarketListings([]);
        setMyProposals([]);
        setMyDirectMarriage(null);
        setMyMountainClimbs([]);
        setMyEdenGardens([]);
        claimingListingIdsRef.current.clear();
        autoSeededRef.current = false;
        lastLeaderboardSigRef.current = '';
        trackedAccessUidRef.current = null;
        pendingAccessSecondsRef.current = 0;
        lastSyncedAccessSecondsRef.current = 0;
        hasFlushedAccessOnceRef.current = false;
        setFirestoreLevels([]);
        setFirestoreLessons([]);
        setFirestoreReadings([]);
        setReadingPassagesLoaded(false);
      }
    });
    return unsub;
  }, []);

  // Load public PII-free leaderboard via cached one-time query (avoids continuous snapshot read drain)
  useEffect(() => {
    void refreshLeaderboard(false);
  }, [refreshLeaderboard]);

  // Subscribe to public active player stalls so Leaderboard & Stall modals stay live
  useEffect(() => {
    if (quotaExceeded || !isOnline) return;
    const unsub = subscribeActiveMarketListings(
      (listings) => {
        setActiveMarketListings(listings);
      },
      (err) => {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
        }
      }
    );
    return () => unsub();
  }, [quotaExceeded, isOnline, notifyQuotaExceeded]);

  // Subscribe to public PII-free married couples so Leaderboard & Pilot 3D badges stay live
  useEffect(() => {
    if (quotaExceeded || !isOnline) return;
    let cancelled = false;
    let retryTimer: number | null = null;
    let currentUnsub: (() => void) | null = null;

    const connect = () => {
      if (cancelled) return;
      currentUnsub?.();
      currentUnsub = subscribeActiveMarriages(
        (marriages) => {
          if (!cancelled) {
            setActiveMarriages(marriages);
          }
        },
        (err) => {
          if (cancelled) return;
          if (isFirestoreQuotaError(err)) {
            notifyQuotaExceeded();
            return;
          }
          // Retry on transient startup/network listener termination so marriage state never stays empty
          retryTimer = window.setTimeout(connect, 4000);
        }
      );
    };

    connect();
    return () => {
      cancelled = true;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      currentUnsub?.();
    };
  }, [quotaExceeded, isOnline, notifyQuotaExceeded]);

  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);

  // Attach Firestore subscriptions strictly after auth is ready & user is verified
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      return;
    }

    let cancelled = false;
    const unsubscribers: Array<() => void> = [];

    const handleSubError = (path: string, op: OperationType) => (err: unknown) => {
      if (cancelled) return;
      if (isFirestoreQuotaError(err)) {
        notifyQuotaExceeded();
        return;
      }
      if (!navigator.onLine) {
        return;
      }
      const code = (err as { code?: string } | null)?.code;
      if (code === 'unavailable' || code === 'failed-precondition') {
        return;
      }
      handleFirestoreError(err, op, path);
    };

    const buildFallbackProfile = (): UserProfile => {
      const cached = readOfflineProfileCache(firebaseUser.uid);
      if (cached) return cached;
      return {
        uid: firebaseUser.uid,
        fullName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Học viên',
        email: firebaseUser.email || '',
        currentLevel: 'A1',
        streakDays: 1,
        lastStudyDate: '',
        dailyGoalMinutes: 20,
        reminderEnabled: true,
      };
    };

    const attachSubscriptions = (isRootAdmin: boolean) => {
      unsubscribers.push(
        subscribeAiFeatureSettings((settings) => {
          if (!cancelled) {
            setAiFeatureSettings(settings);
          }
        })
      );
      unsubscribers.push(
        subscribeUserProfile(
          firebaseUser.uid,
          (p) => {
            if (cancelled) return;
            if (p) {
              setProfile(p);
              saveOfflineProfileCache(p);
            } else if (!isRootAdmin && navigator.onLine) {
              void checkUserRevoked(firebaseUser.uid).then((revoked) => {
                if (cancelled || !revoked) return;
                const msg = revoked.reason
                  ? `Tài khoản của bạn đã bị quản trị viên xóa khỏi hệ thống. Lý do: ${revoked.reason}`
                  : 'Tài khoản của bạn đã bị quản trị viên xóa khỏi hệ thống.';
                setRevokedNotice(msg);
                addToast('error', msg);
                void signOut(auth);
              });
            }
          },
          handleSubError(`users/${firebaseUser.uid}`, OperationType.GET)
        )
      );
      unsubscribers.push(
        subscribeUserProgress(
          firebaseUser.uid,
          (map) => {
            if (!cancelled) {
              setProgressMap(map);
              setProgressHydrated(true);
            }
          },
          handleSubError('user_progress', OperationType.LIST)
        )
      );
      unsubscribers.push(
        subscribeQuizResults(
          firebaseUser.uid,
          (results) => {
            if (!cancelled) {
              setQuizResults(results);
              setQuizHydrated(true);
            }
          },
          handleSubError('quiz_results', OperationType.LIST)
        )
      );
      unsubscribers.push(
        subscribeUserVocabulary(
          firebaseUser.uid,
          (vMap) => {
            if (!cancelled) {
              // Avoid overwriting cached offline words with an empty offline snapshot
              if (Object.keys(vMap).length > 0 || navigator.onLine) {
                setVocabMap(vMap);
                const syncedAt = saveOfflineVocabCache(firebaseUser.uid, vMap);
                setOfflineVocabSyncedAt(syncedAt);
              }
              setVocabHydrated(true);
            }
          },
          handleSubError('user_vocabulary', OperationType.LIST)
        )
      );
      unsubscribers.push(
        subscribePilotHangar(
          firebaseUser.uid,
          (remoteHangar, meta) => {
            if (!cancelled) {
              const isConfirmedServer = !meta.fromCache && !meta.hasPendingWrites;
              setHangarState((prev) => {
                // Trust Firestore's ownedItemIds as authoritative so sold or escrowed items never reappear from stale local cache
                const authoritativeOwned = Array.from(
                  new Set([...DEFAULT_OWNED_ITEMS, ...remoteHangar.ownedItemIds])
                );
                const resolvedGender = isConfirmedServer
                  ? remoteHangar.pilotGender ?? null
                  : remoteHangar.pilotGender ?? prev.pilotGender ?? null;
                const merged: PilotHangarState = {
                  pilotGender: resolvedGender,
                  ownedItemIds: authoritativeOwned,
                  equipped: {
                    ...remoteHangar.equipped,
                    ...(resolvedGender ? { gender: resolvedGender } : {}),
                  },
                  spentGems: isConfirmedServer
                    ? remoteHangar.spentGems
                    : Math.max(prev.spentGems, remoteHangar.spentGems),
                  bonusGems: isConfirmedServer
                    ? remoteHangar.bonusGems
                    : Math.max(prev.bonusGems, remoteHangar.bonusGems),
                  bonusExp: isConfirmedServer
                    ? remoteHangar.bonusExp
                    : Math.max(prev.bonusExp ?? 0, remoteHangar.bonusExp ?? 0),
                  luckyWheel: isConfirmedServer
                    ? remoteHangar.luckyWheel
                    : mergeLuckyWheelStates(prev.luckyWheel, remoteHangar.luckyWheel),
                  dailyCheckIn: isConfirmedServer
                    ? remoteHangar.dailyCheckIn
                    : mergeDailyCheckInStates(prev.dailyCheckIn, remoteHangar.dailyCheckIn),
                };
                try {
                  window.localStorage.setItem(
                    `pilot_hangar_v1_${firebaseUser.uid}`,
                    JSON.stringify(merged)
                  );
                } catch {
                  // Ignore storage quota errors
                }
                hangarStateRef.current = merged;
                return merged;
              });
              setHangarHydrated(true);
            }
          },
          () => {
            // Keep local hangar state seamlessly if Firestore is temporarily offline or quota-limited
            if (!cancelled) {
              setHangarHydrated(true);
            }
          }
        )
      );
      unsubscribers.push(
        subscribeSellerMarketListings(
          firebaseUser.uid,
          (listings) => {
            if (!cancelled) {
              setMyMarketListings(listings);
            }
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              notifyQuotaExceeded();
            }
          }
        )
      );
      unsubscribers.push(
        subscribeMyProposals(
          firebaseUser.uid,
          (proposals) => {
            if (!cancelled) {
              setMyProposals(proposals);
            }
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              notifyQuotaExceeded();
            }
          }
        )
      );
      unsubscribers.push(
        subscribeMyMarriage(
          firebaseUser.uid,
          (marriage) => {
            if (!cancelled) {
              setMyDirectMarriage(marriage);
            }
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              notifyQuotaExceeded();
            }
          }
        )
      );
      unsubscribers.push(
        subscribePilotFarm(
          firebaseUser.uid,
          (remoteFarm) => {
            if (!cancelled) {
              setFarmState(remoteFarm);
              farmStateRef.current = remoteFarm;
              setFarmHydrated(true);
              try {
                window.localStorage.setItem(
                  `pilot_farm_v1_${firebaseUser.uid}`,
                  JSON.stringify(remoteFarm)
                );
              } catch {
                // Ignore storage quota errors
              }
            }
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              notifyQuotaExceeded();
            }
            if (!cancelled) {
              setFarmHydrated(true);
            }
          }
        )
      );
      unsubscribers.push(
        subscribeMyMountainClimbs(
          firebaseUser.uid,
          (climbs) => {
            if (!cancelled) {
              setMyMountainClimbs(climbs);
            }
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              notifyQuotaExceeded();
            }
          }
        )
      );
      unsubscribers.push(
        subscribeMyEdenGardens(
          firebaseUser.uid,
          (gardens) => {
            if (!cancelled) {
              setMyEdenGardens(gardens);
            }
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              notifyQuotaExceeded();
            } else {
              console.warn('EdenGarden subscription error:', err);
            }
          }
        )
      );
    };

    const bootstrap = async () => {
      setDataLoading(true);
      setHangarHydrated(false);
      setFarmHydrated(false);

      // Hydrate cached 3D Sunflower Farm state immediately
      try {
        const rawFarm = window.localStorage.getItem(`pilot_farm_v1_${firebaseUser.uid}`);
        if (rawFarm) {
          const parsedFarm = normalizePilotFarmState(JSON.parse(rawFarm));
          setFarmState(parsedFarm);
          farmStateRef.current = parsedFarm;
        } else {
          setFarmState({ ...DEFAULT_PILOT_FARM_STATE, plots: [] });
          farmStateRef.current = { ...DEFAULT_PILOT_FARM_STATE, plots: [] };
        }
      } catch {
        setFarmState({ ...DEFAULT_PILOT_FARM_STATE, plots: [] });
        farmStateRef.current = { ...DEFAULT_PILOT_FARM_STATE, plots: [] };
      }

      // Hydrate cached 3D Pilot Hangar state immediately for instant UI responsiveness
      try {
        const rawHangar = window.localStorage.getItem(`pilot_hangar_v1_${firebaseUser.uid}`);
        if (rawHangar) {
          const parsed = JSON.parse(rawHangar) as Partial<PilotHangarState>;
          const cachedGender: PilotGender | null =
            parsed.pilotGender === 'male' || parsed.pilotGender === 'female'
              ? parsed.pilotGender
              : parsed.equipped?.gender === 'male' || parsed.equipped?.gender === 'female'
                ? parsed.equipped.gender
                : null;
          setHangarState({
            pilotGender: cachedGender,
            ownedItemIds: Array.isArray(parsed.ownedItemIds)
              ? Array.from(new Set([...DEFAULT_HANGAR_STATE.ownedItemIds, ...parsed.ownedItemIds]))
              : [...DEFAULT_HANGAR_STATE.ownedItemIds],
            equipped: {
              ...DEFAULT_HANGAR_STATE.equipped,
              ...(parsed.equipped || {}),
              ...(cachedGender ? { gender: cachedGender } : {}),
            },
            spentGems: Math.max(0, Math.floor(Number(parsed.spentGems ?? 0) || 0)),
            bonusGems: Math.max(0, Math.floor(Number(parsed.bonusGems ?? 0) || 0)),
            bonusExp: Math.max(0, Math.floor(Number(parsed.bonusExp ?? 0) || 0)),
            luckyWheel: normalizeLuckyWheelState(parsed.luckyWheel),
            dailyCheckIn: normalizeDailyCheckInState(parsed.dailyCheckIn),
          });
        } else {
          setHangarState(DEFAULT_HANGAR_STATE);
        }
      } catch {
        setHangarState(DEFAULT_HANGAR_STATE);
      }

      // Hydrate offline cached vocabulary & profile immediately so learned words remain viewable offline
      const cachedVocab = readOfflineVocabCache(firebaseUser.uid);
      if (cachedVocab) {
        setVocabMap(cachedVocab.vocabMap);
        setOfflineVocabSyncedAt(cachedVocab.savedAt);
        setVocabHydrated(true);
      } else {
        void readOfflineVocabFromCacheStorage(firebaseUser.uid).then((cacheSnap) => {
          if (!cancelled && cacheSnap && Object.keys(cacheSnap.vocabMap).length > 0) {
            setVocabMap((prev) => (Object.keys(prev).length > 0 ? prev : cacheSnap.vocabMap));
            setOfflineVocabSyncedAt((prev) => prev ?? cacheSnap.savedAt);
            setVocabHydrated(true);
          }
        });
      }

      const cachedProfile = readOfflineProfileCache(firebaseUser.uid);
      if (cachedProfile) {
        setProfile((prev) => prev ?? cachedProfile);
      }

      const isRootAdmin =
        firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      // If starting completely offline, hydrate immediately from local cache & Firestore IndexedDB cache
      if (!navigator.onLine) {
        setProfile((prev) => prev ?? buildFallbackProfile());
        setIsAdmin(isRootAdmin);
        attachSubscriptions(isRootAdmin);
        if (!cancelled) setDataLoading(false);
        return;
      }

      try {
        if (!isRootAdmin) {
          const revoked = await checkUserRevoked(firebaseUser.uid);
          if (cancelled) return;
          if (revoked) {
            const msg = revoked.reason
              ? `Tài khoản này đã bị quản trị viên xóa khỏi hệ thống. Lý do: ${revoked.reason}`
              : 'Tài khoản này đã bị quản trị viên xóa khỏi hệ thống.';
            setRevokedNotice(msg);
            addToast('error', msg);
            try {
              window.sessionStorage.removeItem('pilot-admin-vault-session');
            } catch {
              // Ignore storage errors
            }
            await signOut(auth);
            return;
          }
        }

        const [ensuredProfile, adminFlag] = await Promise.all([
          ensureUserProfile(firebaseUser),
          checkIsAdmin(firebaseUser),
        ]);
        if (cancelled) return;
        setProfile(ensuredProfile);
        saveOfflineProfileCache(ensuredProfile);
        setIsAdmin(adminFlag);

        // Fetch curriculum once with 30-min local cache instead of permanent 57-doc onSnapshot listeners
        try {
          const [lvls, lsns] = await Promise.all([
            fetchLevelsOnce(adminFlag, false),
            fetchLessonsOnce(adminFlag, false),
          ]);
          if (!cancelled) {
            setFirestoreLevels(lvls);
            setFirestoreLessons(lsns);

            const firestoreIds = new Set(lsns.map((l) => l.lessonId));
            const hasMissingDefaults =
              lsns.length === 0 || ALL_DEFAULT_LESSONS.some((d) => !firestoreIds.has(d.lessonId));
            if (adminFlag && hasMissingDefaults && !autoSeededRef.current) {
              autoSeededRef.current = true;
              seedCurriculumToFirestore()
                .then(async (res) => {
                  if (!cancelled) {
                    const [freshLvls, freshLsns] = await Promise.all([
                      fetchLevelsOnce(true, true),
                      fetchLessonsOnce(true, true),
                    ]);
                    if (!cancelled) {
                      setFirestoreLevels(freshLvls);
                      setFirestoreLessons(freshLsns);
                    }
                    addToast(
                      'info',
                      `Đã tự động đồng bộ ${res.lessonsCount} bài học chuẩn A1–C1 & Chuyên ngành lên Firestore.`
                    );
                  }
                })
                .catch((seedErr) => {
                  if (isFirestoreQuotaError(seedErr)) {
                    notifyQuotaExceeded();
                  } else {
                    autoSeededRef.current = false;
                  }
                });
            }
          }
        } catch (currErr) {
          if (isFirestoreQuotaError(currErr)) {
            notifyQuotaExceeded();
          }
        }

        attachSubscriptions(isRootAdmin);
      } catch (err) {
        if (!cancelled) {
          if (isFirestoreQuotaError(err)) {
            notifyQuotaExceeded();
            setProfile((prev) => prev ?? buildFallbackProfile());
          } else if (!navigator.onLine) {
            setProfile((prev) => prev ?? buildFallbackProfile());
            setIsAdmin(isRootAdmin);
            attachSubscriptions(isRootAdmin);
          } else {
            setProfile((prev) => prev ?? buildFallbackProfile());
            attachSubscriptions(isRootAdmin);
            addToast(
              'info',
              'Không thể kết nối máy chủ lúc này. Đang sử dụng dữ liệu từ vựng đã lưu trong bộ nhớ đệm.'
            );
          }
        }
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
      unsubscribers.forEach((u) => u());
    };
  }, [authReady, firebaseUser, addToast, notifyQuotaExceeded]);

  const firestoreSeeded = firestoreLessons.length > 0;

  const levels = useMemo<LevelDoc[]>(() => {
    if (firestoreLevels.length === 0) return DEFAULT_LEVELS;
    const existingIds = new Set(firestoreLevels.map((l) => l.levelId));
    const missingDefaults = DEFAULT_LEVELS.filter(
      (l) =>
        (l.levelId === 'B2' ||
          l.levelId === 'C1' ||
          l.levelId === 'ESP' ||
          l.levelId === 'TOEIC' ||
          l.levelId === 'IELTS') &&
        !existingIds.has(l.levelId)
    );
    return [...firestoreLevels, ...missingDefaults].sort(
      (a, b) => getLevelSortRank(a.levelId, a.order) - getLevelSortRank(b.levelId, b.order)
    );
  }, [firestoreLevels]);

  const lessons = useMemo<LessonDoc[]>(() => {
    if (firestoreLessons.length === 0) return ALL_DEFAULT_LESSONS;
    const firestoreToeicCount = firestoreLessons.filter((l) => l.levelId === 'TOEIC').length;
    const defaultToeicCount = ALL_DEFAULT_LESSONS.filter((l) => l.levelId === 'TOEIC').length;
    const firestoreIeltsCount = firestoreLessons.filter((l) => l.levelId === 'IELTS').length;
    const defaultIeltsCount = ALL_DEFAULT_LESSONS.filter((l) => l.levelId === 'IELTS').length;

    let baseFirestore = firestoreLessons;
    if (firestoreToeicCount > 0 && firestoreToeicCount < defaultToeicCount) {
      baseFirestore = baseFirestore.filter((l) => l.levelId !== 'TOEIC');
    }
    if (firestoreIeltsCount > 0 && firestoreIeltsCount < defaultIeltsCount) {
      baseFirestore = baseFirestore.filter((l) => l.levelId !== 'IELTS');
    }

    const stripMeaningCue = (text: string): string =>
      text.replace(/\s*\(Nghĩa:\s*"[\s\S]*"\)\s*$/i, '').trim();

    const defaultLessonMap = new Map(ALL_DEFAULT_LESSONS.map((l) => [l.lessonId, l]));
    const normalizedBase = baseFirestore.map((lesson) => {
      const def = defaultLessonMap.get(lesson.lessonId);
      if (!def || !Array.isArray(lesson.quiz) || lesson.quiz.length === 0) return lesson;
      const defFills = def.quiz.filter((q) => q.type === 'fill_blank');
      if (defFills.length === 0) return lesson;
      const defFillById = new Map(defFills.map((q) => [q.id, q]));
      const defFillByStem = new Map(
        defFills.map((q) => [stripMeaningCue(q.question), q])
      );
      let changed = false;
      const nextQuiz = lesson.quiz.map((q) => {
        if (q.type !== 'fill_blank') return q;
        const stem = typeof q.question === 'string' ? stripMeaningCue(q.question) : '';
        const upgraded = defFillById.get(q.id) ?? (stem ? defFillByStem.get(stem) : undefined);
        if (!upgraded) return q;
        const currentAns = q.options?.[q.correctIndex];
        const upgradedAns = upgraded.options?.[upgraded.correctIndex];
        const isLegacyAutoFill =
          typeof q.question === 'string' &&
          q.question.startsWith('Điền từ thích hợp vào chỗ trống:') &&
          currentAns === upgradedAns;
        if (!isLegacyAutoFill) return q;
        changed = true;
        return { ...upgraded, id: q.id || upgraded.id };
      });
      return changed ? { ...lesson, quiz: nextQuiz } : lesson;
    });

    const existingIds = new Set(normalizedBase.map((l) => l.lessonId));
    const missingExtended = ALL_DEFAULT_LESSONS.filter(
      (l) =>
        (l.levelId === 'B2' ||
          l.levelId === 'C1' ||
          l.levelId === 'ESP' ||
          l.levelId === 'TOEIC' ||
          l.levelId === 'IELTS') &&
        !existingIds.has(l.lessonId)
    );
    return [...normalizedBase, ...missingExtended].sort((a, b) => {
      const rankDiff = getLevelSortRank(a.levelId, 99) - getLevelSortRank(b.levelId, 99);
      if (rankDiff !== 0) return rankDiff;
      return a.order - b.order;
    });
  }, [firestoreLessons]);

  const extendedReadingIds = useMemo(
    () => new Set(DEFAULT_READING_PASSAGES.slice(8).map((p) => p.passageId)),
    []
  );

  const hasExtendedReadingsInFirestore = useMemo(
    () => firestoreReadings.some((p) => extendedReadingIds.has(p.passageId)),
    [firestoreReadings, extendedReadingIds]
  );

  const readingPassagesSeeded =
    firestoreReadings.length > 0 && hasExtendedReadingsInFirestore;

  const readingPassages = useMemo<ReadingPassageDoc[]>(() => {
    if (firestoreReadings.length === 0) return DEFAULT_READING_PASSAGES;
    if (hasExtendedReadingsInFirestore) {
      return [...firestoreReadings].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    }
    const existingIds = new Set(firestoreReadings.map((p) => p.passageId));
    const missingExtended = DEFAULT_READING_PASSAGES.filter(
      (p) => extendedReadingIds.has(p.passageId) && !existingIds.has(p.passageId)
    );
    return [...firestoreReadings, ...missingExtended].sort(
      (a, b) => (a.order ?? 999) - (b.order ?? 999)
    );
  }, [firestoreReadings, hasExtendedReadingsInFirestore, extendedReadingIds]);

  const flushAccessTime = useCallback(
    async (minPendingSeconds: number) => {
      if (
        flushingAccessRef.current ||
        quotaExceeded ||
        !firebaseUser ||
        !firebaseUser.emailVerified
      ) {
        return;
      }
      const currentProfile = profileRef.current;
      if (!currentProfile?.uid) return;

      const pending = Math.floor(pendingAccessSecondsRef.current);
      if (pending < minPendingSeconds) return;

      const uid = currentProfile.uid;
      const baseTotal = Math.max(
        0,
        Math.floor(currentProfile.totalAccessSeconds ?? 0),
        lastSyncedAccessSecondsRef.current
      );
      const nextTotal = Math.min(315360000, baseTotal + pending);

      pendingAccessSecondsRef.current = Math.max(0, pendingAccessSecondsRef.current - pending);
      flushingAccessRef.current = true;
      try {
        await updateUserAccessTime(uid, nextTotal);
        lastSyncedAccessSecondsRef.current = Math.max(lastSyncedAccessSecondsRef.current, nextTotal);
        hasFlushedAccessOnceRef.current = true;
        const flushedAt = new Date();
        setProfile((prev) =>
          prev && prev.uid === uid
            ? {
                ...prev,
                totalAccessSeconds: Math.max(prev.totalAccessSeconds ?? 0, nextTotal),
                lastLogin: flushedAt,
              }
            : prev
        );
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
        } else {
          pendingAccessSecondsRef.current += pending;
        }
      } finally {
        flushingAccessRef.current = false;
      }
    },
    [quotaExceeded, firebaseUser, notifyQuotaExceeded]
  );

  // Track cumulative active visible app access duration (quota-friendly: flushes at 30s once, then every 2 minutes or on tab hide)
  useEffect(() => {
    if (quotaExceeded || !firebaseUser || !firebaseUser.emailVerified || !profile?.uid) {
      return;
    }

    lastAccessTickMsRef.current = Date.now();

    const accumulateDelta = () => {
      const now = Date.now();
      const rawDeltaSec = Math.floor((now - lastAccessTickMsRef.current) / 1000);
      lastAccessTickMsRef.current = now;
      if (rawDeltaSec > 0) {
        // Clamp each interval step so sleep/hibernation doesn't inflate active duration
        pendingAccessSecondsRef.current += Math.min(30, rawDeltaSec);
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        accumulateDelta();
        const flushThreshold = hasFlushedAccessOnceRef.current ? 120 : 30;
        if (pendingAccessSecondsRef.current >= flushThreshold) {
          void flushAccessTime(flushThreshold);
        }
      } else {
        lastAccessTickMsRef.current = Date.now();
      }
    }, 15_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        accumulateDelta();
        void flushAccessTime(15);
      } else {
        lastAccessTickMsRef.current = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [quotaExceeded, firebaseUser, profile?.uid, flushAccessTime]);

  const gemBreakdown = useMemo(
    () =>
      computeGemBreakdown({
        profile,
        lessons,
        progressMap,
        vocabMap,
        quizResults,
        bonusGems: hangarState.bonusGems,
        spentGems: hangarState.spentGems,
      }),
    [profile, lessons, progressMap, vocabMap, quizResults, hangarState.bonusGems, hangarState.spentGems]
  );

  const expBreakdown = useMemo(
    () =>
      computeExpBreakdown({
        lessons,
        progressMap,
        vocabMap,
        quizResults,
        bonusExp: hangarState.bonusExp ?? 0,
      }),
    [lessons, progressMap, vocabMap, quizResults, hangarState.bonusExp]
  );

  const pilotExpLevel = useMemo(
    () => getPilotExpLevel(expBreakdown.totalExp),
    [expBreakdown.totalExp]
  );

  // Automatically sync verified learner's public completion stats to /leaderboard/{uid}
  useEffect(() => {
    if (
      quotaExceeded ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !profile ||
      dataLoading ||
      !progressHydrated ||
      !quizHydrated ||
      !vocabHydrated ||
      !hangarHydrated ||
      lessons.length === 0
    ) {
      return;
    }

    const publishedLessons = lessons.filter((l) => l.isPublished !== false);
    const totalLessons = Math.max(1, publishedLessons.length);
    const totalVocab = Math.max(
      1,
      publishedLessons.reduce((sum, l) => sum + l.vocabulary.length, 0)
    );
    const publishedIds = new Set(publishedLessons.map((l) => l.lessonId));
    const completedLessons = Object.values(progressMap).filter(
      (p) => p.lessonCompleted && publishedIds.has(p.lessonId)
    ).length;
    const learnedVocabCount = Object.values(vocabMap).filter((v) => v.isLearned).length;
    const lessonRatio = Math.min(1, completedLessons / totalLessons);
    const vocabRatio = Math.min(1, learnedVocabCount / totalVocab);
    const completionPercent = Math.min(
      100,
      Math.max(0, Math.round((lessonRatio * 0.6 + vocabRatio * 0.4) * 100))
    );
    const averageQuizScore =
      quizResults.length > 0
        ? Math.round(
            quizResults.reduce((sum, r) => sum + (Number.isFinite(r.score) ? r.score : 0), 0) /
              quizResults.length
          )
        : 0;
    const quizDurationFloor = quizResults.reduce(
      (sum, r) => sum + (Number.isFinite(r.durationSeconds) ? Math.max(0, Math.floor(r.durationSeconds)) : 0),
      0
    );
    const effectiveAccessSeconds = Math.max(
      0,
      Math.floor(profile.totalAccessSeconds ?? 0),
      quizDurationFloor
    );
    const firstLoginAt =
      profile.createdAt ??
      (firebaseUser.metadata?.creationTime ? new Date(firebaseUser.metadata.creationTime) : undefined);
    const firstLoginMs = toTimestampMillis(firstLoginAt) ?? '';
    const lastLoginAt =
      profile.lastLogin ??
      (firebaseUser.metadata?.lastSignInTime
        ? new Date(firebaseUser.metadata.lastSignInTime)
        : undefined);
    const lastLoginMs = toTimestampMillis(lastLoginAt) ?? '';
    const gemsEarned = Math.max(0, Math.floor(gemBreakdown.totalEarned));
    const availableGems = Math.max(0, Math.floor(gemBreakdown.availableGems));
    const expPoints = Math.max(0, Math.floor(expBreakdown.totalExp));
    const earnedBadges = computeEarnedLevelBadgeIds({
      lessons: publishedLessons,
      progressMap,
    });
    const badgesSig = earnedBadges.join(',');
    const weekInfo = getCurrentIsoWeekInfo();
    const monthInfo = getCurrentMonthInfo();
    const weeklyActivityGems = calculateWeeklyActivityGems({
      lessons: publishedLessons,
      progressMap,
      vocabMap,
      quizResults,
      weekStartMs: weekInfo.weekStartMs,
      weekEndMs: weekInfo.weekEndMs,
      toMillis: toTimestampMillis,
    });
    const weeklyActivityExp = calculateWindowActivityExp({
      lessons: publishedLessons,
      progressMap,
      vocabMap,
      quizResults,
      windowStartMs: weekInfo.weekStartMs,
      windowEndMs: weekInfo.weekEndMs,
      toMillis: toTimestampMillis,
    });
    const monthlyActivityExp = calculateWindowActivityExp({
      lessons: publishedLessons,
      progressMap,
      vocabMap,
      quizResults,
      windowStartMs: monthInfo.monthStartMs,
      windowEndMs: monthInfo.monthEndMs,
      toMillis: toTimestampMillis,
    });
    const weeklyExpHistorySeed = calculateWeeklyExpHistoryMap({
      lessons: publishedLessons,
      progressMap,
      vocabMap,
      quizResults,
      toMillis: toTimestampMillis,
    });
    const weeklyHistorySig = Object.entries(weeklyExpHistorySeed)
      .slice(0, 6)
      .map(([k, v]) => `${k}:${v}`)
      .join(',');
    const monthlyExpHistorySeed = calculateMonthlyExpHistoryMap({
      lessons: publishedLessons,
      progressMap,
      vocabMap,
      quizResults,
      toMillis: toTimestampMillis,
    });
    const monthlyHistorySig = Object.entries(monthlyExpHistorySeed)
      .slice(0, 6)
      .map(([k, v]) => `${k}:${v}`)
      .join(',');

    const displayName = (profile.fullName || 'Phi công tập sự').trim();
    const resolvedGender = hangarState.pilotGender ?? hangarState.equipped.gender;
    const pilotEquipped = {
      ...(resolvedGender ? { gender: resolvedGender } : {}),
      helmet: hangarState.equipped.helmet,
      goggles: hangarState.equipped.goggles,
      suit: hangarState.equipped.suit,
      scarf: hangarState.equipped.scarf,
      backpack: hangarState.equipped.backpack,
      companion: hangarState.equipped.companion,
      aircraft: hangarState.equipped.aircraft,
    };
    const pilotSig = [
      resolvedGender || 'unset',
      pilotEquipped.helmet,
      pilotEquipped.goggles,
      pilotEquipped.suit,
      pilotEquipped.scarf,
      pilotEquipped.backpack,
      pilotEquipped.companion,
      pilotEquipped.aircraft,
    ].join(',');
    const avatarUrl = profile.avatarUrl ?? '';
    const sig = [
      profile.uid,
      displayName,
      avatarUrl.length,
      avatarUrl.slice(-24),
      profile.currentLevel,
      completedLessons,
      totalLessons,
      completionPercent,
      learnedVocabCount,
      averageQuizScore,
      profile.streakDays ?? 1,
      effectiveAccessSeconds,
      gemsEarned,
      availableGems,
      expPoints,
      badgesSig,
      weeklyActivityGems,
      weekInfo.weekKey,
      weeklyActivityExp,
      weeklyHistorySig,
      monthlyActivityExp,
      monthInfo.monthKey,
      monthlyHistorySig,
      firstLoginMs,
      lastLoginMs,
      pilotSig,
    ].join('|');

    if (lastLeaderboardSigRef.current === sig) {
      return;
    }
    lastLeaderboardSigRef.current = sig;

    syncUserLeaderboardEntry({
      uid: profile.uid,
      displayName,
      avatarUrl,
      currentLevel: profile.currentLevel,
      completedLessons,
      totalLessons,
      completionPercent,
      learnedVocabCount,
      averageQuizScore,
      streakDays: profile.streakDays ?? 1,
      totalAccessSeconds: effectiveAccessSeconds,
      gemsEarned,
      availableGems,
      expPoints,
      earnedBadges,
      weeklyActivityGems,
      weeklyGemsWeekKey: weekInfo.weekKey,
      weeklyActivityExp,
      weeklyExpWeekKey: weekInfo.weekKey,
      weeklyExpHistorySeed,
      monthlyActivityExp,
      monthlyExpMonthKey: monthInfo.monthKey,
      monthlyExpHistorySeed,
      firstLoginAt,
      lastLoginAt,
      pilotEquipped,
      isPublic: true,
    })
      .then((resolvedMetrics) => {
        // Optimistically update local leaderboard state without re-reading the entire collection
        const syncedAt = new Date();
        setLeaderboard((prev) => {
          const nextEntry: LeaderboardEntryDoc = {
            uid: profile.uid,
            displayName,
            avatarUrl,
            currentLevel: profile.currentLevel,
            completedLessons,
            totalLessons,
            completionPercent,
            learnedVocabCount,
            averageQuizScore,
            streakDays: profile.streakDays ?? 1,
            totalAccessSeconds: effectiveAccessSeconds,
            gemsEarned,
            availableGems,
            expPoints,
            earnedBadges,
            weeklyGems: resolvedMetrics?.weeklyGems ?? weeklyActivityGems,
            weeklyGemsWeekKey: resolvedMetrics?.weeklyGemsWeekKey ?? weekInfo.weekKey,
            weeklyGemsBaseline: resolvedMetrics?.weeklyGemsBaseline,
            weeklyExp: resolvedMetrics?.weeklyExp ?? weeklyActivityExp,
            weeklyExpWeekKey: resolvedMetrics?.weeklyExpWeekKey ?? weekInfo.weekKey,
            weeklyExpBaseline: resolvedMetrics?.weeklyExpBaseline,
            weeklyExpHistory:
              resolvedMetrics?.weeklyExpHistory ??
              mergeWeeklyExpHistory(weeklyExpHistorySeed, {
                [weekInfo.weekKey]: resolvedMetrics?.weeklyExp ?? weeklyActivityExp,
              }),
            monthlyExp: resolvedMetrics?.monthlyExp ?? monthlyActivityExp,
            monthlyExpMonthKey: resolvedMetrics?.monthlyExpMonthKey ?? monthInfo.monthKey,
            monthlyExpBaseline: resolvedMetrics?.monthlyExpBaseline,
            monthlyExpHistory:
              resolvedMetrics?.monthlyExpHistory ??
              mergeMonthlyExpHistory(monthlyExpHistorySeed, {
                [monthInfo.monthKey]: resolvedMetrics?.monthlyExp ?? monthlyActivityExp,
              }),
            firstLoginAt,
            lastLoginAt,
            updatedAt: syncedAt,
            pilotEquipped,
            isPublic: true,
          };
          const exists = prev.some((e) => e.uid === profile.uid);
          const merged = exists
            ? prev.map((e) =>
                e.uid === profile.uid
                  ? {
                      ...e,
                      ...nextEntry,
                      avatarUrl,
                      totalAccessSeconds: Math.max(e.totalAccessSeconds ?? 0, effectiveAccessSeconds),
                      gemsEarned,
                      availableGems,
                      expPoints,
                      earnedBadges,
                      weeklyGems: resolvedMetrics?.weeklyGems ?? Math.max(e.weeklyGems ?? 0, weeklyActivityGems),
                      weeklyGemsWeekKey: resolvedMetrics?.weeklyGemsWeekKey ?? weekInfo.weekKey,
                      weeklyGemsBaseline: resolvedMetrics?.weeklyGemsBaseline ?? e.weeklyGemsBaseline,
                      weeklyExp: resolvedMetrics?.weeklyExp ?? Math.max(e.weeklyExp ?? 0, weeklyActivityExp),
                      weeklyExpWeekKey: resolvedMetrics?.weeklyExpWeekKey ?? weekInfo.weekKey,
                      weeklyExpBaseline: resolvedMetrics?.weeklyExpBaseline ?? e.weeklyExpBaseline,
                      weeklyExpHistory:
                        resolvedMetrics?.weeklyExpHistory ??
                        mergeWeeklyExpHistory(e.weeklyExpHistory, weeklyExpHistorySeed, {
                          [weekInfo.weekKey]:
                            resolvedMetrics?.weeklyExp ??
                            Math.max(e.weeklyExp ?? 0, weeklyActivityExp),
                        }),
                      monthlyExp: resolvedMetrics?.monthlyExp ?? Math.max(e.monthlyExp ?? 0, monthlyActivityExp),
                      monthlyExpMonthKey: resolvedMetrics?.monthlyExpMonthKey ?? monthInfo.monthKey,
                      monthlyExpBaseline: resolvedMetrics?.monthlyExpBaseline ?? e.monthlyExpBaseline,
                      monthlyExpHistory:
                        resolvedMetrics?.monthlyExpHistory ??
                        mergeMonthlyExpHistory(e.monthlyExpHistory, monthlyExpHistorySeed, {
                          [monthInfo.monthKey]:
                            resolvedMetrics?.monthlyExp ??
                            Math.max(e.monthlyExp ?? 0, monthlyActivityExp),
                        }),
                      firstLoginAt: e.firstLoginAt ?? firstLoginAt,
                      lastLoginAt: lastLoginAt ?? e.lastLoginAt,
                      updatedAt: syncedAt,
                      pilotEquipped,
                    }
                  : e
              )
            : [...prev, nextEntry];
          return merged.sort((a, b) => {
            if (b.completionPercent !== a.completionPercent) return b.completionPercent - a.completionPercent;
            if (b.completedLessons !== a.completedLessons) return b.completedLessons - a.completedLessons;
            if (b.learnedVocabCount !== a.learnedVocabCount) return b.learnedVocabCount - a.learnedVocabCount;
            if (b.averageQuizScore !== a.averageQuizScore) return b.averageQuizScore - a.averageQuizScore;
            return b.streakDays - a.streakDays;
          });
        });
      })
      .catch((err) => {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
          return;
        }
        console.error('Failed to sync leaderboard entry:', err);
        lastLeaderboardSigRef.current = '';
      });
  }, [
    quotaExceeded,
    firebaseUser,
    profile,
    dataLoading,
    progressHydrated,
    quizHydrated,
    vocabHydrated,
    hangarHydrated,
    lessons,
    progressMap,
    vocabMap,
    quizResults,
    gemBreakdown.totalEarned,
    gemBreakdown.availableGems,
    expBreakdown.totalExp,
    hangarState.pilotGender,
    hangarState.equipped,
    notifyQuotaExceeded,
  ]);

  // --- Auth Actions ---

  const signInWithGoogle = useCallback(async () => {
    setRevokedNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
      addToast('success', 'Đăng nhập bằng Google thành công!');
    } catch (error) {
      const msg = mapFirebaseAuthError(error);
      addToast('error', msg);
      throw new Error(msg);
    }
  }, [addToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setRevokedNotice(null);
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        addToast('success', 'Đăng nhập thành công!');
      } catch (error) {
        const msg = mapFirebaseAuthError(error);
        addToast('error', msg);
        throw new Error(msg);
      }
    },
    [addToast]
  );

  const signUpWithEmail = useCallback(
    async (fullName: string, email: string, password: string, level: LearnerCEFRLevel) => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: fullName.trim() });
        window.localStorage.setItem('english-path-pending-level', level);
        await sendEmailVerification(cred.user);
        addToast(
          'info',
          'Tài khoản đã được tạo! Vui lòng mở hộp thư email và nhấn liên kết xác thực để bắt đầu học.'
        );
      } catch (error) {
        const msg = mapFirebaseAuthError(error);
        addToast('error', msg);
        throw new Error(msg);
      }
    },
    [addToast]
  );

  const sendResetPasswordEmail = useCallback(
    async (email: string) => {
      try {
        await sendPasswordResetEmail(auth, email.trim());
        addToast('success', 'Đã gửi email hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư.');
      } catch (error) {
        const msg = mapFirebaseAuthError(error);
        addToast('error', msg);
        throw new Error(msg);
      }
    },
    [addToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      addToast('success', 'Đã gửi lại email xác thực. Vui lòng kiểm tra hộp thư (kể cả thư mục Spam).');
    } catch (error) {
      const msg = mapFirebaseAuthError(error);
      addToast('error', msg);
    }
  }, [addToast]);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    if (refreshed.emailVerified) {
      // Force React state refresh with a fresh reference via token refresh
      await refreshed.getIdToken(true);
      setFirebaseUser({ ...refreshed } as User);
      const pendingLevel = parseLearnerLevel(window.localStorage.getItem('english-path-pending-level'));
      await ensureUserProfile(refreshed, refreshed.displayName || undefined, pendingLevel);
      window.localStorage.removeItem('english-path-pending-level');
      addToast('success', 'Email đã được xác thực! Chào mừng bạn đến với Học tiếng Anh cùng Cậu bé Pilot.');
      return true;
    }
    addToast('info', 'Email vẫn chưa được xác thực. Vui lòng nhấn vào liên kết trong hộp thư của bạn.');
    return false;
  }, [addToast]);

  const changeUserPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const user = auth.currentUser;
      if (!user || !user.email) {
        throw new Error('Không tìm thấy phiên đăng nhập hợp lệ.');
      }
      try {
        const credential = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, credential);
        await updatePassword(user, newPassword);
        addToast('success', 'Đổi mật khẩu thành công!');
      } catch (error) {
        const msg = mapFirebaseAuthError(error);
        addToast('error', msg);
        throw new Error(msg);
      }
    },
    [addToast]
  );

  const signOutUser = useCallback(async () => {
    if (document.visibilityState === 'visible') {
      const now = Date.now();
      const rawDeltaSec = Math.floor((now - lastAccessTickMsRef.current) / 1000);
      lastAccessTickMsRef.current = now;
      if (rawDeltaSec > 0) {
        pendingAccessSecondsRef.current += Math.min(30, rawDeltaSec);
      }
    }
    await flushAccessTime(5).catch(() => undefined);
    try {
      window.sessionStorage.removeItem('pilot-admin-vault-session');
    } catch {
      // Ignore storage errors
    }
    await signOut(auth);
    addToast('info', 'Đã đăng xuất khỏi tài khoản.');
  }, [addToast, flushAccessTime]);

  // --- Learner Mutations ---

  const updateProfileSettings = useCallback(
    async (updates: {
      fullName?: string;
      currentLevel?: LearnerCEFRLevel;
      dailyGoalMinutes?: number;
      reminderEnabled?: boolean;
      avatarUrl?: string;
    }) => {
      if (!profile) return;
      const cleanName =
        updates.fullName !== undefined
          ? updates.fullName.trim().slice(0, 100) || 'Học viên'
          : undefined;
      const normalizedUpdates =
        cleanName !== undefined ? { ...updates, fullName: cleanName } : updates;

      await updateUserProfileData(profile.uid, normalizedUpdates);

      if (cleanName !== undefined && auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: cleanName }).catch(() => undefined);
      }

      setProfile((prev) => {
        if (!prev) return prev;
        const nextProfile: UserProfile = {
          ...prev,
          ...(cleanName !== undefined ? { fullName: cleanName } : {}),
          ...(updates.currentLevel !== undefined ? { currentLevel: updates.currentLevel } : {}),
          ...(updates.dailyGoalMinutes !== undefined
            ? { dailyGoalMinutes: Math.min(240, Math.max(5, Math.round(updates.dailyGoalMinutes))) }
            : {}),
          ...(updates.reminderEnabled !== undefined
            ? { reminderEnabled: Boolean(updates.reminderEnabled) }
            : {}),
          ...(updates.avatarUrl !== undefined ? { avatarUrl: updates.avatarUrl } : {}),
        };
        saveOfflineProfileCache(nextProfile);
        return nextProfile;
      });

      if (cleanName !== undefined) {
        clearLeaderboardCache();
        lastLeaderboardSigRef.current = '';
        setLeaderboard((prev) =>
          prev.map((e) => (e.uid === profile.uid ? { ...e, displayName: cleanName } : e))
        );
        await syncUserNameAcrossRelationships(profile.uid, cleanName).catch(() => undefined);
      }

      addToast('success', 'Đã cập nhật thông tin cá nhân.');
    },
    [profile, addToast]
  );

  const updateUserAvatar = useCallback(
    async (avatarUrl: string): Promise<boolean> => {
      if (!profile) return false;
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để cập nhật ảnh đại diện.');
        return false;
      }
      try {
        await updateUserProfileData(profile.uid, { avatarUrl });
        setProfile((prev) => (prev ? { ...prev, avatarUrl } : prev));
        setLeaderboard((prev) =>
          prev.map((e) => (e.uid === profile.uid ? { ...e, avatarUrl } : e))
        );
        addToast(
          'success',
          avatarUrl ? 'Đã cập nhật ảnh đại diện mới!' : 'Đã gỡ ảnh đại diện về mặc định.'
        );
        return true;
      } catch (err) {
        const msg =
          err instanceof Error && !err.message.trim().startsWith('{')
            ? err.message
            : 'Không thể lưu ảnh đại diện. Vui lòng thử ảnh khác.';
        addToast('error', msg);
        return false;
      }
    },
    [profile, addToast]
  );

  const studyDataHydrated = Boolean(
    profile && !dataLoading && (quotaExceeded || (progressHydrated && quizHydrated && vocabHydrated))
  );

  const lastStudyAtMs = useMemo(() => {
    if (!profile?.uid) return null;
    // Reference localStudyTick so updates from recordStudyActivity recompute immediately
    void localStudyTick;
    return computeLastStudyTimestampMs({
      uid: profile.uid,
      profile,
      progressMap,
      quizResults,
      vocabMap,
    });
  }, [profile, progressMap, quizResults, vocabMap, localStudyTick]);

  const recordStudyActivity = useCallback(() => {
    const uid = profile?.uid || firebaseUser?.uid;
    if (!uid) return;
    writeLocalLastStudyMs(uid, Date.now());
    clearLastReminderShownMs(uid);
    setLocalStudyTick((n) => n + 1);
    setToasts((prev) => prev.filter((t) => t.type !== 'reminder'));
  }, [profile?.uid, firebaseUser?.uid]);

  const toggleVocabState = useCallback(
    async (
      lesson: LessonDoc,
      vocab: VocabularyItem,
      changes: { isFavorite?: boolean; isLearned?: boolean }
    ) => {
      if (!profile) return;
      if (!navigator.onLine) {
        addToast(
          'info',
          'Bạn đang ở chế độ ngoại tuyến. Bạn có thể xem lại toàn bộ từ vựng đã học; việc cập nhật trạng thái mới cần kết nối mạng.'
        );
        return;
      }
      recordStudyActivity();
      const wasLearned = Boolean(vocabMap[vocab.id]?.isLearned);
      await toggleUserVocabularyState(
        profile,
        lesson,
        vocab,
        changes,
        vocabMap[vocab.id],
        progressMap[lesson.lessonId]
      );
      if (changes.isLearned && !wasLearned) {
        recordDailyVocabLearned(profile.uid, vocab.id);
        addToast('success', `Đã thuộc "${vocab.word}" · +3 Ngọc kiến thức!`);
      }
    },
    [profile, vocabMap, progressMap, recordStudyActivity, addToast]
  );

  const persistHangar = useCallback(
    async (
      uid: string,
      next: PilotHangarState,
      options?: {
        allowGenderChange?: boolean;
        removeItemIds?: string[];
        optimistic?: boolean;
        onError?: (err: unknown) => void;
      }
    ): Promise<boolean> => {
      const writeSeq = ++hangarWriteSeqRef.current;
      const shouldApplyOptimistically = options?.optimistic !== false;
      if (shouldApplyOptimistically) {
        setHangarState(next);
        hangarStateRef.current = next;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
      }
      if (!navigator.onLine) {
        if (!shouldApplyOptimistically) {
          setHangarState(next);
          hangarStateRef.current = next;
          try {
            window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(next));
          } catch {
            // Ignore storage quota errors
          }
        }
        return true;
      }

      // Serialize Firestore hangar transactions so back-to-back writes (e.g. Lucky Wheel turn + reward)
      // always commit in order and an earlier resolution never overwrites a newer optimistic state.
      const runSerializedWrite = async (): Promise<boolean> => {
        try {
          const persisted = await savePilotHangarState(uid, next, options);
          if (writeSeq === hangarWriteSeqRef.current) {
            setHangarState(persisted);
            hangarStateRef.current = persisted;
            try {
              window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(persisted));
            } catch {
              // Ignore storage quota errors
            }
          }
          return true;
        } catch (err) {
          if (isFirestoreQuotaError(err)) {
            notifyQuotaExceeded();
            if (!shouldApplyOptimistically && writeSeq === hangarWriteSeqRef.current) {
              setHangarState(next);
              hangarStateRef.current = next;
              try {
                window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(next));
              } catch {
                // Ignore storage quota errors
              }
            }
            return true;
          }
          options?.onError?.(err);
          return false;
        }
      };

      const queued = hangarWriteChainRef.current.then(runSerializedWrite, runSerializedWrite);
      hangarWriteChainRef.current = queued.catch(() => undefined);
      return queued;
    },
    [notifyQuotaExceeded]
  );

  // Automatically settle Gems into the seller's vault whenever another learner buys an item from their Stall
  useEffect(() => {
    if (!firebaseUser?.uid || !firebaseUser.emailVerified || quotaExceeded || !isOnline) {
      return;
    }
    const unclaimed = myMarketListings.filter(
      (listing) => listing.status === 'sold' && !listing.sellerClaimed
    );
    if (unclaimed.length === 0) return;

    let cancelled = false;
    const sellerUid = firebaseUser.uid;

    unclaimed.forEach((listing) => {
      if (claimingListingIdsRef.current.has(listing.listingId)) return;
      claimingListingIdsRef.current.add(listing.listingId);

      void claimSoldMarketListingProceeds({
        listingId: listing.listingId,
        sellerUid,
      })
        .then((res) => {
          if (cancelled || !res) return;
          setHangarState(res.hangar);
          hangarStateRef.current = res.hangar;
          try {
            window.localStorage.setItem(
              `pilot_hangar_v1_${sellerUid}`,
              JSON.stringify(res.hangar)
            );
          } catch {
            // Ignore storage quota errors
          }
          triggerGemFlight({
            amount: res.creditedGems,
            lessonCompleted: false,
            label: `Gian hàng đã bán · +${res.creditedGems.toLocaleString('vi-VN')} Ngọc`,
          });
          addToast(
            'success',
            `${res.listing.buyerName || 'Một phi công khác'} vừa mua "${res.listing.itemNameVi}" từ Gian hàng của bạn! Cộng +${res.creditedGems.toLocaleString('vi-VN')} Ngọc.`,
            { durationMs: 6500 }
          );
        })
        .catch(() => undefined)
        .finally(() => {
          claimingListingIdsRef.current.delete(listing.listingId);
        });
    });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, quotaExceeded, isOnline, myMarketListings, triggerGemFlight, addToast]);

  // Automatically settle earned Mountain Climb (Leo Nui) Gems into the player's own pilot_hangar atomically
  useEffect(() => {
    if (!firebaseUser?.uid || !firebaseUser.emailVerified || quotaExceeded || !isOnline) {
      return;
    }
    const uid = firebaseUser.uid;
    const claimable = myMountainClimbs.filter((session) => {
      if (
        session.status !== 'active' &&
        session.status !== 'summited' &&
        session.status !== 'cancelled'
      ) {
        return false;
      }
      const entitled = getEntitledGemsForMountainClimb(session);
      const claimed =
        session.hostUid === uid ? session.hostClaimedGems : session.partnerClaimedGems;
      return entitled > claimed;
    });
    if (claimable.length === 0) return;

    let cancelled = false;
    claimable.forEach((session) => {
      if (claimingMountainIdsRef.current.has(session.sessionId)) return;
      claimingMountainIdsRef.current.add(session.sessionId);

      void claimMountainClimbGemsTx({
        sessionId: session.sessionId,
        uid,
        localHangar: hangarStateRef.current,
      })
        .then((res) => {
          if (cancelled || !res) return;
          setHangarState(res.hangar);
          hangarStateRef.current = res.hangar;
          try {
            window.localStorage.setItem(
              `pilot_hangar_v1_${uid}`,
              JSON.stringify(res.hangar)
            );
          } catch {
            // Ignore storage quota errors
          }
          const isSummit = session.status === 'summited';
          const expLabel =
            res.creditedExp > 0
              ? ` · +${res.creditedExp.toLocaleString('vi-VN')} Exp`
              : '';
          triggerGemFlight({
            amount: res.creditedGems,
            lessonCompleted: isSummit,
            label: isSummit
              ? `Chạm đỉnh Leo Núi · +${res.creditedGems.toLocaleString('vi-VN')} Ngọc${expLabel}`
              : `Leo Núi chặng ${session.lastClearedStep} · +${res.creditedGems.toLocaleString('vi-VN')} Ngọc${expLabel}`,
          });
          addToast(
            'success',
            isSummit
              ? `Chúc mừng bạn và đồng đội đã chinh phục đỉnh núi! Cộng +${res.creditedGems.toLocaleString('vi-VN')} Ngọc${expLabel}.`
              : `Vượt qua chặng ${session.lastClearedStep}/${session.totalQuestions} Leo Núi! Cộng +${res.creditedGems.toLocaleString('vi-VN')} Ngọc${expLabel}.`
          );
        })
        .catch(() => undefined)
        .finally(() => {
          claimingMountainIdsRef.current.delete(session.sessionId);
        });
    });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, quotaExceeded, isOnline, myMountainClimbs, triggerGemFlight, addToast]);

  // Automatically settle 50% earned-Gems penalty when a Mountain Climb session times out
  useEffect(() => {
    if (!firebaseUser?.uid || !firebaseUser.emailVerified || quotaExceeded || !isOnline) {
      return;
    }
    const uid = firebaseUser.uid;
    const pendingTimeoutSessions = myMountainClimbs.filter((session) => {
      if (session.status !== 'timed_out') return false;
      const isHost = session.hostUid === uid;
      const isPartner = session.partnerUid === uid;
      if (!isHost && !isPartner) return false;
      const settled = isHost
        ? Boolean(session.hostTimeoutSettled)
        : Boolean(session.partnerTimeoutSettled);
      return !settled;
    });
    if (pendingTimeoutSessions.length === 0) return;

    let cancelled = false;
    pendingTimeoutSessions.forEach((session) => {
      if (settlingMountainTimeoutIdsRef.current.has(session.sessionId)) return;
      settlingMountainTimeoutIdsRef.current.add(session.sessionId);

      void settleMountainTimeoutPenaltyTx({
        sessionId: session.sessionId,
        uid,
        localHangar: hangarStateRef.current,
        availableGems: gemBreakdown.availableGems,
      })
        .then((res) => {
          if (cancelled || !res) return;
          setHangarState(res.hangar);
          hangarStateRef.current = res.hangar;
          try {
            window.localStorage.setItem(
              `pilot_hangar_v1_${uid}`,
              JSON.stringify(res.hangar)
            );
          } catch {
            // Ignore storage quota errors
          }
          const peak = getMountainPeakConfig(session.totalQuestions);
          if (res.deductedGems > 0) {
            addToast(
              'error',
              `Hết giờ, bạn đã thất bại chuyến Leo Núi ${peak.shortNameVi}! Đã trừ -${res.deductedGems.toLocaleString('vi-VN')} Ngọc (50% số Ngọc kiếm được).`,
              { durationMs: 6500 }
            );
          } else if (res.creditedGems > 0) {
            addToast(
              'error',
              `Hết giờ, bạn đã thất bại chuyến Leo Núi ${peak.shortNameVi}! Chỉ nhận ${res.creditedGems.toLocaleString('vi-VN')} Ngọc sau khi trừ 50% phạt hết giờ.`,
              { durationMs: 6500 }
            );
          } else {
            addToast(
              'error',
              `Hết giờ, bạn đã thất bại chuyến Leo Núi ${peak.shortNameVi}!`,
              { durationMs: 5500 }
            );
          }
        })
        .catch(() => undefined)
        .finally(() => {
          settlingMountainTimeoutIdsRef.current.delete(session.sessionId);
        });
    });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, quotaExceeded, isOnline, myMountainClimbs, gemBreakdown.availableGems, addToast]);

  const awardBonusGems = useCallback(
    (amount: number, reason?: string, bonusExp: number = 0) => {
      const uid = profile?.uid || firebaseUser?.uid;
      const safeAdd = Math.max(0, Math.min(1000, Math.floor(amount)));
      const safeExpAdd = Math.max(0, Math.min(5000, Math.floor(bonusExp)));
      if (!uid || (safeAdd <= 0 && safeExpAdd <= 0)) return;
      const current = hangarStateRef.current;
      const next: PilotHangarState = {
        ...current,
        bonusGems: Math.min(100000000, current.bonusGems + safeAdd),
        bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + safeExpAdd),
      };
      void persistHangar(uid, next);
      if (reason) {
        const rewardParts: string[] = [];
        if (safeAdd > 0) rewardParts.push(`+${safeAdd} Ngọc`);
        if (safeExpAdd > 0) rewardParts.push(`+${safeExpAdd} Exp`);
        addToast('success', `${reason} (${rewardParts.join(' · ')})`);
      }
    },
    [profile?.uid, firebaseUser?.uid, persistHangar, addToast]
  );

  const claimDailyCheckIn = useCallback(async (): Promise<{
    claimed: boolean;
    alreadyClaimed?: boolean;
    rewardGems: number;
    rewardExp?: number;
  }> => {
    const uid = profile?.uid || firebaseUser?.uid;
    if (!uid) {
      addToast('info', 'Vui lòng đăng nhập để điểm danh nhận +500 Ngọc & +30 Exp mỗi ngày.');
      return { claimed: false, rewardGems: 0, rewardExp: 0 };
    }
    if (!navigator.onLine) {
      addToast('info', 'Bạn cần kết nối mạng để điểm danh và lưu thưởng lên hệ thống.');
      return { claimed: false, rewardGems: 0, rewardExp: 0 };
    }
    if (hasCheckedInToday(hangarStateRef.current.dailyCheckIn)) {
      addToast('info', 'Bạn đã điểm danh hôm nay rồi! Hẹn gặp lại vào ngày mai nhé.');
      return { claimed: false, alreadyClaimed: true, rewardGems: 0, rewardExp: 0 };
    }
    try {
      const result = await claimDailyCheckInInHangar(uid, hangarStateRef.current);
      setHangarState(result.hangar);
      hangarStateRef.current = result.hangar;
      try {
        window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(result.hangar));
      } catch {
        // Ignore storage quota errors
      }
      if (result.alreadyClaimed) {
        addToast('info', 'Bạn đã điểm danh hôm nay rồi! Quay lại vào ngày mai nhé.');
        return { claimed: false, alreadyClaimed: true, rewardGems: 0, rewardExp: 0 };
      }
      const gainedExp = result.rewardExp || DAILY_CHECKIN_REWARD_EXP;
      triggerGemFlight({
        amount: result.rewardGems || DAILY_CHECKIN_REWARD_GEMS,
        lessonCompleted: false,
        label: `Điểm danh hôm nay · +${DAILY_CHECKIN_REWARD_GEMS} Ngọc · +${gainedExp} Exp`,
      });
      addToast(
        'success',
        `Điểm danh thành công! Bạn nhận được +${DAILY_CHECKIN_REWARD_GEMS.toLocaleString('vi-VN')} Ngọc và +${gainedExp} Exp (chuỗi ${result.hangar.dailyCheckIn.streakDays} ngày).`,
        { durationMs: 5500 }
      );
      return { claimed: true, rewardGems: result.rewardGems, rewardExp: gainedExp };
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        notifyQuotaExceeded();
      }
      const msg =
        err instanceof Error && !err.message.trim().startsWith('{')
          ? err.message
          : 'Không thể điểm danh lúc này. Vui lòng thử lại sau.';
      addToast('error', msg);
      return { claimed: false, rewardGems: 0, rewardExp: 0 };
    }
  }, [profile?.uid, firebaseUser?.uid, addToast, triggerGemFlight, notifyQuotaExceeded]);

  const plantSunflowerSeed = useCallback(
    async (plotIndex: number, levelId: LearnerCEFRLevel): Promise<boolean> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) {
        addToast('info', 'Vui lòng đăng nhập để trồng hoa hướng dương.');
        return false;
      }
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để gieo hạt và đồng bộ Nông trại 3D.');
        return false;
      }
      const seed = SUNFLOWER_SEED_BY_LEVEL[levelId];
      if (!seed) return false;
      if (gemBreakdown.availableGems < seed.seedCostGems) {
        addToast(
          'info',
          `Bạn cần thêm ${seed.seedCostGems - gemBreakdown.availableGems} Ngọc để mua hạt giống ${seed.nameVi}.`
        );
        return false;
      }

      try {
        const res = await plantSunflowerSeedTx({
          uid,
          plotIndex,
          levelId,
          fallbackHangar: hangarStateRef.current,
          fallbackFarm: farmStateRef.current,
          availableGemsBeforeTx: gemBreakdown.availableGems,
        });
        setHangarState(res.hangar);
        hangarStateRef.current = res.hangar;
        setFarmState(res.farm);
        farmStateRef.current = res.farm;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.hangar));
          window.localStorage.setItem(`pilot_farm_v1_${uid}`, JSON.stringify(res.farm));
        } catch {
          // Ignore storage quota errors
        }
        if (!res.ok) {
          addToast('info', res.reason || 'Không thể gieo hạt ở ô đất này.');
          return false;
        }
        addToast(
          'success',
          `Đã gieo hạt ${seed.nameVi} (-${seed.seedCostGems} Ngọc) tại ô #${plotIndex + 1}! Sau 24 giờ có thể thu hoạch ${seed.harvest2xGems} Ngọc.`
        );
        return true;
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
          addToast('error', 'Firestore đang chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
          return false;
        }
        const rawMsg = err instanceof Error ? err.message : '';
        const isPermDenied =
          rawMsg.includes('Missing or insufficient permissions') ||
          rawMsg.includes('permission-denied');
        addToast(
          'error',
          isPermDenied
            ? 'Không thể gieo hạt do quyền ghi bị từ chối. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.'
            : 'Không thể lưu hạt giống lên hệ thống. Vui lòng thử lại.'
        );
        return false;
      }
    },
    [profile?.uid, firebaseUser?.uid, gemBreakdown.availableGems, addToast, notifyQuotaExceeded]
  );

  const harvestSunflowerPlot = useCallback(
    async (
      plotIndex: number
    ): Promise<{ ok: boolean; rewardGems: number; rewardExp: number; multiplier: 2 | 1 | 0 }> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) {
        return { ok: false, rewardGems: 0, rewardExp: 0, multiplier: 0 };
      }
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để thu hoạch và cộng Ngọc + Exp vào kho.');
        return { ok: false, rewardGems: 0, rewardExp: 0, multiplier: 0 };
      }
      try {
        const res = await harvestSunflowerPlotTx({
          uid,
          plotIndex,
          fallbackHangar: hangarStateRef.current,
          fallbackFarm: farmStateRef.current,
        });
        setHangarState(res.hangar);
        hangarStateRef.current = res.hangar;
        setFarmState(res.farm);
        farmStateRef.current = res.farm;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.hangar));
          window.localStorage.setItem(`pilot_farm_v1_${uid}`, JSON.stringify(res.farm));
        } catch {
          // Ignore storage quota errors
        }
        if (!res.ok) {
          addToast('info', res.reason || 'Không thể thu hoạch ô đất này.');
          return { ok: false, rewardGems: 0, rewardExp: 0, multiplier: 0 };
        }
        recordStudyActivity();
        if (res.rewardGems > 0) {
          triggerGemFlight({
            amount: res.rewardGems,
            lessonCompleted: false,
            label: `Thu hoạch Hướng dương ${res.levelId || ''} · +${res.rewardGems} Ngọc · +${res.rewardExp} Exp`,
          });
        }
        addToast(
          'success',
          res.multiplier === 2
            ? `Thu hoạch xuất sắc! Hoa Hướng dương ${res.levelId || ''} nhân đôi mang về +${res.rewardGems.toLocaleString('vi-VN')} Ngọc và +${res.rewardExp.toLocaleString('vi-VN')} Exp!`
            : `Đã thu hoạch hoàn vốn Hoa Hướng dương ${res.levelId || ''} (+${res.rewardGems.toLocaleString('vi-VN')} Ngọc · +${res.rewardExp.toLocaleString('vi-VN')} Exp).`,
          { durationMs: 5500 }
        );
        return {
          ok: true,
          rewardGems: res.rewardGems,
          rewardExp: res.rewardExp,
          multiplier: res.multiplier,
        };
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
          addToast('error', 'Firestore đang chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
          return { ok: false, rewardGems: 0, rewardExp: 0, multiplier: 0 };
        }
        const rawMsg = err instanceof Error ? err.message : '';
        const isPermDenied =
          rawMsg.includes('Missing or insufficient permissions') ||
          rawMsg.includes('permission-denied');
        addToast(
          'error',
          isPermDenied
            ? 'Không thể thu hoạch do quyền ghi bị từ chối. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.'
            : 'Không thể hoàn tất thu hoạch lúc này. Vui lòng thử lại.'
        );
        return { ok: false, rewardGems: 0, rewardExp: 0, multiplier: 0 };
      }
    },
    [
      profile?.uid,
      firebaseUser?.uid,
      addToast,
      triggerGemFlight,
      notifyQuotaExceeded,
      recordStudyActivity,
    ]
  );

  const clearWitheredSunflowerPlot = useCallback(
    async (plotIndex: number): Promise<boolean> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) return false;
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để dọn ô đất.');
        return false;
      }
      try {
        const res = await clearWitheredSunflowerPlotTx({
          uid,
          plotIndex,
          fallbackFarm: farmStateRef.current,
        });
        setFarmState(res.farm);
        farmStateRef.current = res.farm;
        try {
          window.localStorage.setItem(`pilot_farm_v1_${uid}`, JSON.stringify(res.farm));
        } catch {
          // Ignore storage quota errors
        }
        if (!res.ok) {
          addToast('info', res.reason || 'Không thể dọn ô đất này.');
          return false;
        }
        addToast('info', `Đã dọn sạch cây héo tại ô #${plotIndex + 1}. Ô đất đã sẵn sàng gieo hạt mới.`);
        return true;
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
        }
        addToast('error', 'Không thể dọn ô đất lúc này. Vui lòng thử lại.');
        return false;
      }
    },
    [profile?.uid, firebaseUser?.uid, addToast, notifyQuotaExceeded]
  );

  const stealOtherPlayerSunflowerPlot = useCallback(
    async (params: {
      ownerUid: string;
      ownerName: string;
      plotIndex: number;
      stealth: boolean;
    }): Promise<{
      ok: boolean;
      gainedGems: number;
      gainedExp: number;
      fullRewardGems: number;
      lostToStealthGems: number;
      stealth: boolean;
    }> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) {
        addToast('info', 'Vui lòng đăng nhập để thu hoạch từ nông trại người chơi khác.');
        return {
          ok: false,
          gainedGems: 0,
          gainedExp: 0,
          fullRewardGems: 0,
          lostToStealthGems: 0,
          stealth: params.stealth,
        };
      }
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để thu hoạch nông trại trực tuyến.');
        return {
          ok: false,
          gainedGems: 0,
          gainedExp: 0,
          fullRewardGems: 0,
          lostToStealthGems: 0,
          stealth: params.stealth,
        };
      }

      const thiefName =
        profile?.fullName?.trim() || auth.currentUser?.displayName?.trim() || 'Phi công';

      try {
        const res = await stealRipeSunflowerPlotTx({
          thiefUid: uid,
          thiefName,
          ownerUid: params.ownerUid,
          plotIndex: params.plotIndex,
          stealth: params.stealth,
          fallbackThiefHangar: hangarStateRef.current,
        });

        setHangarState(res.thiefHangar);
        hangarStateRef.current = res.thiefHangar;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.thiefHangar));
        } catch {
          // Ignore storage quota errors
        }

        if (!res.ok) {
          addToast('info', res.reason || 'Không thể thu hoạch ô đất này.');
          return {
            ok: false,
            gainedGems: 0,
            gainedExp: 0,
            fullRewardGems: 0,
            lostToStealthGems: 0,
            stealth: params.stealth,
          };
        }

        if (res.gainedGems > 0) {
          triggerGemFlight({
            amount: res.gainedGems,
            lessonCompleted: false,
            label: res.stealth
              ? `Thu hoạch ẩn danh vườn ${params.ownerName} · +${res.gainedGems} Ngọc · +${res.gainedExp} Exp`
              : `Thu hoạch vườn ${params.ownerName} · +${res.gainedGems} Ngọc · +${res.gainedExp} Exp`,
          });
        }

        addToast(
          'success',
          res.stealth
            ? `Thu hoạch ẩn danh thành công! Bạn nhận +${res.gainedGems.toLocaleString('vi-VN')} Ngọc và +${res.gainedExp.toLocaleString('vi-VN')} Exp (đã trừ ${res.lostToStealthGems.toLocaleString('vi-VN')} Ngọc để xóa dấu vết).`
            : `Thu hoạch thành công! Bạn nhận trọn +${res.gainedGems.toLocaleString('vi-VN')} Ngọc và +${res.gainedExp.toLocaleString('vi-VN')} Exp từ vườn của ${params.ownerName} (đã để lại dấu vết).`,
          { durationMs: 5500 }
        );

        return {
          ok: true,
          gainedGems: res.gainedGems,
          gainedExp: res.gainedExp,
          fullRewardGems: res.fullRewardGems,
          lostToStealthGems: res.lostToStealthGems,
          stealth: res.stealth,
        };
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          notifyQuotaExceeded();
          addToast('error', 'Firestore đang chạm hạn mức đọc/ghi hôm nay. Vui lòng thử lại sau.');
          return {
            ok: false,
            gainedGems: 0,
            gainedExp: 0,
            fullRewardGems: 0,
            lostToStealthGems: 0,
            stealth: params.stealth,
          };
        }
        const rawMsg = err instanceof Error ? err.message : '';
        const isPermDenied =
          rawMsg.includes('Missing or insufficient permissions') ||
          rawMsg.includes('permission-denied');
        addToast(
          'error',
          isPermDenied
            ? 'Không thể thu hoạch trộm do quyền ghi bị từ chối hoặc trạng thái cây vừa thay đổi.'
            : 'Không thể thu hoạch từ nông trại này lúc này. Vui lòng thử lại.'
        );
        return {
          ok: false,
          gainedGems: 0,
          gainedExp: 0,
          fullRewardGems: 0,
          lostToStealthGems: 0,
          stealth: params.stealth,
        };
      }
    },
    [profile?.uid, profile?.fullName, firebaseUser?.uid, addToast, triggerGemFlight, notifyQuotaExceeded]
  );

  const clearFarmTheftHistory = useCallback(async (): Promise<boolean> => {
    const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
    if (!uid) return false;
    try {
      const res = await clearFarmTheftHistoryTx({
        uid,
        fallbackFarm: farmStateRef.current,
      });
      setFarmState(res.farm);
      farmStateRef.current = res.farm;
      try {
        window.localStorage.setItem(`pilot_farm_v1_${uid}`, JSON.stringify(res.farm));
      } catch {
        // Ignore storage quota errors
      }
      if (res.ok) {
        addToast('info', 'Đã xóa nhật ký cảnh báo mất trộm.');
      }
      return res.ok;
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        notifyQuotaExceeded();
      }
      addToast('error', 'Không thể xóa nhật ký lúc này. Vui lòng thử lại.');
      return false;
    }
  }, [profile?.uid, firebaseUser?.uid, addToast, notifyQuotaExceeded]);

  const consumeLuckyWheelTurn = useCallback((): boolean => {
    const uid = profile?.uid || firebaseUser?.uid;
    if (!uid) return false;
    if (!hangarHydrated) {
      addToast('info', 'Đang đồng bộ dữ liệu Vòng quay May mắn, vui lòng thử lại sau giây lát.');
      return false;
    }
    const current = hangarStateRef.current;
    const lw = normalizeLuckyWheelState(current.luckyWheel);
    const availability = getLuckyWheelAvailability(lw);
    if (availability.totalAvailableSpins <= 0) {
      return false;
    }

    const nextLuckyWheel = {
      ...lw,
      lastDailySpinDate: availability.hasDailyFreeSpin
        ? availability.todayKey
        : lw.lastDailySpinDate,
      extraSpins: availability.hasDailyFreeSpin
        ? lw.extraSpins
        : Math.max(0, lw.extraSpins - 1),
      totalSpins: lw.totalSpins + 1,
    };

    const next: PilotHangarState = {
      ...current,
      luckyWheel: nextLuckyWheel,
    };
    hangarStateRef.current = next;
    void persistHangar(uid, next, {
      onError: () => {
        addToast('error', 'Không thể lưu lượt quay lên hệ thống. Vui lòng kiểm tra kết nối và thử lại.');
      },
    });
    return true;
  }, [profile?.uid, firebaseUser?.uid, hangarHydrated, persistHangar, addToast]);

  const grantLuckyWheelReward = useCallback(
    (segment: LuckyWheelSegment) => {
      const uid = profile?.uid || firebaseUser?.uid;
      if (!uid) return;
      const current = hangarStateRef.current;
      const lw = normalizeLuckyWheelState(current.luckyWheel);
      const availability = getLuckyWheelAvailability(lw);
      const safeGems = Math.max(0, Math.min(1000, Math.floor(segment.gems)));
      const safeExtra = Math.max(0, Math.min(3, Math.floor(segment.extraSpins)));

      const newRecord = {
        segmentId: segment.id,
        label: segment.label,
        gemsWon: safeGems,
        extraSpinsWon: safeExtra,
        dateKey: availability.todayKey,
        spunAtMs: Date.now(),
      };

      const nextLuckyWheel = {
        ...lw,
        extraSpins: Math.min(50, lw.extraSpins + safeExtra),
        totalGemsWon: Math.min(10000000, lw.totalGemsWon + safeGems),
        lastRewardLabel: segment.label,
        recentHistory: [newRecord, ...lw.recentHistory].slice(0, 8),
      };

      const next: PilotHangarState = {
        ...current,
        bonusGems: Math.min(100000000, current.bonusGems + safeGems),
        bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + LUCKY_WHEEL_SPIN_EXP),
        luckyWheel: nextLuckyWheel,
      };
      hangarStateRef.current = next;
      void persistHangar(uid, next, {
        onError: () => {
          addToast('error', 'Không thể đồng bộ phần thưởng vòng quay lúc này. Vui lòng tải lại trang và kiểm tra.');
        },
      });

      if (safeGems > 0) {
        triggerGemFlight({
          amount: safeGems,
          lessonCompleted: segment.tier === 'jackpot',
          label: `Vòng quay may mắn · +${safeGems.toLocaleString('vi-VN')} Ngọc & +${LUCKY_WHEEL_SPIN_EXP} Exp`,
        });
      } else if (safeExtra > 0) {
        addToast(
          'success',
          `Vòng quay may mắn: Bạn được quay thêm ${safeExtra} lượt miễn phí & +${LUCKY_WHEEL_SPIN_EXP} Exp!`
        );
      } else {
        addToast(
          'info',
          `Vòng quay may mắn: Chúc may mắn lần sau! Bạn vẫn nhận +${LUCKY_WHEEL_SPIN_EXP} Exp.`
        );
      }
    },
    [profile?.uid, firebaseUser?.uid, persistHangar, triggerGemFlight, addToast]
  );

  const buyLuckyWheelSpinWithGems = useCallback(async (): Promise<boolean> => {
    const uid = profile?.uid || firebaseUser?.uid;
    if (!uid) return false;
    const current = hangarStateRef.current;
    const lw = normalizeLuckyWheelState(current.luckyWheel);
    const liveAvailableGems = Math.max(0, gemBreakdown.totalEarned - current.spentGems);

    if (liveAvailableGems < LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS) {
      const shortage = LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS - liveAvailableGems;
      addToast(
        'info',
        `Bạn cần thêm ${shortage.toLocaleString('vi-VN')} Ngọc để đổi 1 lượt quay tiếp (cần ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS.toLocaleString('vi-VN')} Ngọc).`
      );
      return false;
    }

    if (lw.extraSpins >= 50) {
      addToast('info', 'Bạn đã tích tối đa 50 lượt quay thưởng. Hãy quay bớt trước khi đổi thêm!');
      return false;
    }

    const next: PilotHangarState = {
      ...current,
      spentGems: Math.min(100000000, current.spentGems + LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS),
      luckyWheel: {
        ...lw,
        extraSpins: Math.min(50, lw.extraSpins + 1),
      },
    };
    hangarStateRef.current = next;
    await persistHangar(uid, next);
    addToast(
      'success',
      `Đã đổi ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS.toLocaleString('vi-VN')} Ngọc lấy +1 lượt quay may mắn!`
    );
    return true;
  }, [profile?.uid, firebaseUser?.uid, gemBreakdown.totalEarned, persistHangar, addToast]);

  const consumePaidLuckyWheelTurn = useCallback((): boolean => {
    const uid = profile?.uid || firebaseUser?.uid;
    if (!uid) return false;
    if (!hangarHydrated) {
      addToast('info', 'Đang đồng bộ dữ liệu Vòng quay May mắn, vui lòng thử lại sau giây lát.');
      return false;
    }
    const current = hangarStateRef.current;
    const lw = normalizeLuckyWheelState(current.luckyWheel);
    const liveAvailableGems = Math.max(0, gemBreakdown.totalEarned - current.spentGems);

    if (liveAvailableGems < LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS) {
      const shortage = LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS - liveAvailableGems;
      addToast(
        'info',
        `Bạn cần thêm ${shortage.toLocaleString('vi-VN')} Ngọc để đổi 1 lượt quay tiếp (cần ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS.toLocaleString('vi-VN')} Ngọc).`
      );
      return false;
    }

    const next: PilotHangarState = {
      ...current,
      spentGems: Math.min(100000000, current.spentGems + LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS),
      luckyWheel: {
        ...lw,
        totalSpins: lw.totalSpins + 1,
      },
    };
    hangarStateRef.current = next;
    void persistHangar(uid, next, {
      onError: () => {
        addToast('error', 'Không thể lưu giao dịch đổi lượt quay. Vui lòng thử lại.');
      },
    });
    addToast(
      'info',
      `Đã đổi ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS.toLocaleString('vi-VN')} Ngọc lấy lượt quay tiếp — chúc bạn may mắn!`
    );
    return true;
  }, [profile?.uid, firebaseUser?.uid, hangarHydrated, gemBreakdown.totalEarned, persistHangar, addToast]);

  const settleRpsDuelGems = useCallback(
    async ({ deltaGems, opponentName }: { deltaGems: number; opponentName: string }) => {
      const uid = profile?.uid || firebaseUser?.uid;
      if (!uid || !Number.isFinite(deltaGems) || deltaGems === 0) return;

      const current = hangarStateRef.current;
      const liveAvailableGems = Math.max(0, gemBreakdown.totalEarned - current.spentGems);

      if (deltaGems > 0) {
        const winAmount = Math.min(2000, Math.floor(deltaGems));
        if (winAmount <= 0) return;
        const next: PilotHangarState = {
          ...current,
          bonusGems: Math.min(100000000, current.bonusGems + winAmount),
          bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + RPS_WIN_EXP),
        };
        hangarStateRef.current = next;
        await persistHangar(uid, next);
        triggerGemFlight({
          amount: winAmount,
          lessonCompleted: winAmount >= 200,
          label: `Thắng Oẳn Tù Tì · +${winAmount.toLocaleString('vi-VN')} Ngọc & +${RPS_WIN_EXP} Exp`,
        });
        addToast(
          'success',
          `Thắng Oẳn Tù Tì trước ${opponentName}! Nhận +${winAmount.toLocaleString('vi-VN')} Ngọc & +${RPS_WIN_EXP} Exp.`
        );
        return;
      }

      const rawLoss = Math.min(2000, Math.floor(-deltaGems));
      const actualLoss = Math.min(liveAvailableGems, rawLoss);
      const next: PilotHangarState = {
        ...current,
        spentGems: Math.min(100000000, current.spentGems + actualLoss),
        bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + RPS_LOSS_EXP),
      };
      hangarStateRef.current = next;
      await persistHangar(uid, next);
      addToast(
        'info',
        actualLoss > 0
          ? `Thua kèo Oẳn Tù Tì trước ${opponentName} (-${actualLoss.toLocaleString('vi-VN')} Ngọc, nhận +${RPS_LOSS_EXP} Exp).`
          : `Thua kèo Oẳn Tù Tì trước ${opponentName} (nhận +${RPS_LOSS_EXP} Exp).`
      );
    },
    [profile?.uid, firebaseUser?.uid, gemBreakdown.totalEarned, persistHangar, triggerGemFlight, addToast]
  );

  const settleCaroDuelGems = useCallback(
    async ({
      deltaGems,
      outcome,
      opponentName,
    }: {
      deltaGems: number;
      outcome: 'win' | 'loss' | 'draw';
      opponentName: string;
    }) => {
      const uid = profile?.uid || firebaseUser?.uid;
      if (!uid) return;

      const current = hangarStateRef.current;
      const liveAvailableGems = Math.max(0, gemBreakdown.totalEarned - current.spentGems);

      if (outcome === 'draw') {
        const next: PilotHangarState = {
          ...current,
          bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + CARO_DRAW_EXP),
        };
        hangarStateRef.current = next;
        await persistHangar(uid, next);
        addToast(
          'info',
          `Ván Cờ Ca Rô với ${opponentName} hòa nhau — hoàn cược Ngọc & nhận +${CARO_DRAW_EXP} Exp.`
        );
        return;
      }

      if (outcome === 'win' && Number.isFinite(deltaGems) && deltaGems > 0) {
        const winAmount = Math.min(2000, Math.floor(deltaGems));
        if (winAmount <= 0) return;
        const next: PilotHangarState = {
          ...current,
          bonusGems: Math.min(100000000, current.bonusGems + winAmount),
          bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + CARO_WIN_EXP),
        };
        hangarStateRef.current = next;
        await persistHangar(uid, next);
        triggerGemFlight({
          amount: winAmount,
          lessonCompleted: winAmount >= 200,
          label: `Thắng Cờ Ca Rô A1–A2 · +${winAmount.toLocaleString('vi-VN')} Ngọc & +${CARO_WIN_EXP} Exp`,
        });
        addToast(
          'success',
          `Thắng Cờ Ca Rô trước ${opponentName}! Nhận +${winAmount.toLocaleString('vi-VN')} Ngọc & +${CARO_WIN_EXP} Exp.`
        );
        return;
      }

      const rawLoss = Math.min(2000, Math.max(0, Math.floor(-deltaGems)));
      const actualLoss = Math.min(liveAvailableGems, rawLoss);
      const next: PilotHangarState = {
        ...current,
        spentGems: Math.min(100000000, current.spentGems + actualLoss),
        bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + CARO_LOSS_EXP),
      };
      hangarStateRef.current = next;
      await persistHangar(uid, next);
      addToast(
        'info',
        actualLoss > 0
          ? `Thua ván Cờ Ca Rô trước ${opponentName} (-${actualLoss.toLocaleString('vi-VN')} Ngọc, nhận +${CARO_LOSS_EXP} Exp).`
          : `Thua ván Cờ Ca Rô trước ${opponentName} (nhận +${CARO_LOSS_EXP} Exp).`
      );
    },
    [profile?.uid, firebaseUser?.uid, gemBreakdown.totalEarned, persistHangar, triggerGemFlight, addToast]
  );

  const settleClubVocabDuelGems = useCallback(
    async ({
      stakeGems,
      outcome,
      opponentName,
    }: {
      stakeGems: number;
      outcome: 'win' | 'loss' | 'draw';
      opponentName: string;
    }) => {
      const uid = profile?.uid || firebaseUser?.uid;
      if (!uid) return;

      const current = hangarStateRef.current;
      const liveAvailableGems = Math.max(0, gemBreakdown.totalEarned - current.spentGems);
      const clampedStake = Math.min(2000, Math.max(0, Math.floor(stakeGems)));

      if (outcome === 'draw') {
        const next: PilotHangarState = {
          ...current,
          bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + CLUB_DUEL_DRAW_EXP),
        };
        hangarStateRef.current = next;
        await persistHangar(uid, next);
        addToast(
          'info',
          `Đường đua từ vựng với ${opponentName} hòa nhau — hoàn cược Ngọc & nhận +${CLUB_DUEL_DRAW_EXP} Exp.`
        );
        return;
      }

      if (outcome === 'win' && clampedStake > 0) {
        const next: PilotHangarState = {
          ...current,
          bonusGems: Math.min(100000000, current.bonusGems + clampedStake),
          bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + CLUB_DUEL_WIN_EXP),
        };
        hangarStateRef.current = next;
        await persistHangar(uid, next);
        triggerGemFlight({
          amount: clampedStake,
          lessonCompleted: clampedStake >= 200,
          label: `Về đích Đấu trường Club · +${clampedStake.toLocaleString('vi-VN')} Ngọc & +${CLUB_DUEL_WIN_EXP} Exp`,
        });
        addToast(
          'success',
          `Chiến thắng đường đua từ vựng trước ${opponentName}! Nhận +${clampedStake.toLocaleString('vi-VN')} Ngọc & +${CLUB_DUEL_WIN_EXP} Exp.`
        );
        return;
      }

      const actualLoss = Math.min(liveAvailableGems, clampedStake);
      const next: PilotHangarState = {
        ...current,
        spentGems: Math.min(100000000, current.spentGems + actualLoss),
        bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + CLUB_DUEL_LOSS_EXP),
      };
      hangarStateRef.current = next;
      await persistHangar(uid, next);
      addToast(
        'info',
        actualLoss > 0
          ? `Về nhì trước ${opponentName} (-${actualLoss.toLocaleString('vi-VN')} Ngọc, nhận +${CLUB_DUEL_LOSS_EXP} Exp).`
          : `Về nhì trước ${opponentName} (nhận +${CLUB_DUEL_LOSS_EXP} Exp).`
      );
    },
    [profile?.uid, firebaseUser?.uid, gemBreakdown.totalEarned, persistHangar, triggerGemFlight, addToast]
  );

  const settleDiceGameGems = useCallback(
    async ({
      outcome,
      betGems,
      levelId,
      rolledFace,
      predictedFace,
      reason,
    }: {
      outcome: 'win' | 'loss';
      betGems: number;
      levelId: LearnerCEFRLevel;
      rolledFace: DiceFaceValue;
      predictedFace: DiceFaceValue;
      reason?: 'wrong_face' | 'quiz_failed';
    }) => {
      const uid = profile?.uid || firebaseUser?.uid;
      if (!uid) return;
      const validBet = DICE_BET_OPTIONS.includes(betGems as (typeof DICE_BET_OPTIONS)[number])
        ? betGems
        : 100;

      const current = hangarStateRef.current;
      const liveAvailableGems = Math.max(0, gemBreakdown.totalEarned - current.spentGems);

      if (outcome === 'win') {
        const levelBonus = DICE_LEVEL_BONUS_GEMS[levelId] ?? 100;
        const winAmount = Math.min(6500, validBet * DICE_WIN_MULTIPLIER + levelBonus);
        const next: PilotHangarState = {
          ...current,
          bonusGems: Math.min(100000000, current.bonusGems + winAmount),
          bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + DICE_WIN_EXP),
        };
        hangarStateRef.current = next;
        await persistHangar(uid, next);
        triggerGemFlight({
          amount: winAmount,
          lessonCompleted: winAmount >= 400,
          label: `Thắng Xúc Xắc 3D (${levelId}) · +${winAmount.toLocaleString('vi-VN')} Ngọc & +${DICE_WIN_EXP} Exp`,
        });
        addToast(
          'success',
          `Đoán trúng mặt ${rolledFace} & đúng câu ${levelId}! Nhận +${winAmount.toLocaleString('vi-VN')} Ngọc & +${DICE_WIN_EXP} Exp.`
        );
        return;
      }

      const actualLoss = Math.min(liveAvailableGems, validBet);
      const next: PilotHangarState = {
        ...current,
        spentGems: Math.min(100000000, current.spentGems + actualLoss),
        bonusExp: Math.min(100000000, (current.bonusExp ?? 0) + DICE_LOSS_EXP),
      };
      hangarStateRef.current = next;
      await persistHangar(uid, next);
      addToast(
        'info',
        reason === 'quiz_failed'
          ? `Sai 3 lần câu hỏi ${levelId} — mất ${actualLoss.toLocaleString('vi-VN')} Ngọc cược (nhận +${DICE_LOSS_EXP} Exp).`
          : `Mặt trên là ${rolledFace} (đoán ${predictedFace}) — mất ${actualLoss.toLocaleString('vi-VN')} Ngọc cược (nhận +${DICE_LOSS_EXP} Exp).`
      );
    },
    [profile?.uid, firebaseUser?.uid, gemBreakdown.totalEarned, persistHangar, triggerGemFlight, addToast]
  );

  const saveQuizAttempt = useCallback(
    async (params: {
      lesson: LessonDoc;
      score: number;
      totalQuestions: number;
      correctAnswers: number;
      wrongAnswers: number;
      rating: QuizRating;
      durationSeconds: number;
    }) => {
      if (!profile) throw new Error('Bạn cần đăng nhập để lưu kết quả kiểm tra.');
      recordStudyActivity();
      const wasCompleted = Boolean(progressMap[params.lesson.lessonId]?.lessonCompleted);
      const id = await submitQuizAttempt({
        profile,
        lesson: params.lesson,
        score: params.score,
        totalQuestions: params.totalQuestions,
        correctAnswers: params.correctAnswers,
        wrongAnswers: params.wrongAnswers,
        rating: params.rating,
        durationSeconds: params.durationSeconds,
        existingProgress: progressMap[params.lesson.lessonId],
      });
      recordDailyQuizCompleted(profile.uid);
      const quizGems =
        Math.round((Math.max(0, Math.min(100, params.score)) / 100) * 20) +
        (params.score >= 100 ? 8 : 0);
      const completedNow = !wasCompleted && params.score >= 60;
      const lessonBonus = completedNow ? getLessonGemReward(params.lesson) : 0;
      const totalGained = quizGems + lessonBonus;
      if (totalGained > 0) {
        triggerGemFlight({
          amount: totalGained,
          lessonCompleted: completedNow,
          label: completedNow ? 'Hoàn thành bài học' : 'Thưởng kiểm tra',
        });
      }
      addToast(
        'success',
        completedNow
          ? `Hoàn thành bài học (${params.score}%) · Nhận +${totalGained} Ngọc kiến thức!`
          : `Đã lưu kết quả kiểm tra (${params.score}%) · Nhận +${quizGems} Ngọc!`
      );

      // Check if submitting this quiz completed all lessons of a CEFR progression level (A1..C1)
      if (isCefrProgressionLevel(params.lesson.levelId)) {
        const completedLevel = params.lesson.levelId;
        const levelLessons = lessons.filter(
          (l) => l.isPublished !== false && l.levelId === completedLevel
        );
        const wasLevelCompleteBefore =
          levelLessons.length > 0 &&
          levelLessons.every((l) => Boolean(progressMap[l.lessonId]?.lessonCompleted));
        const isLevelCompleteNow =
          levelLessons.length > 0 &&
          levelLessons.every(
            (l) =>
              l.lessonId === params.lesson.lessonId ||
              Boolean(progressMap[l.lessonId]?.lessonCompleted)
          );

        if (!wasLevelCompleteBefore && isLevelCompleteNow) {
          const nextLevel = getNextCefrLevel(completedLevel);
          const shouldPromote = Boolean(
            nextLevel && isHigherCefrLevel(nextLevel, profile.currentLevel)
          );
          if (shouldPromote && nextLevel) {
            void updateUserProfileData(profile.uid, { currentLevel: nextLevel }).catch(
              () => undefined
            );
          }

          const alreadyCelebrated = hasCelebratedLevelCompletion(profile.uid, completedLevel);
          const bonusGems = alreadyCelebrated
            ? 0
            : getLevelCompletionBonusGems(completedLevel);
          if (bonusGems > 0) {
            awardBonusGems(bonusGems);
            markLevelCompletionCelebrated(profile.uid, completedLevel);
          }

          dispatchLevelUpCelebration({
            completedLevel,
            promotedToLevel: nextLevel,
            totalLessonsInLevel: levelLessons.length,
            bonusGems,
            isReplay: false,
            triggerKind: 'level_completed',
          });
        }
      }

      return id;
    },
    [
      profile,
      lessons,
      progressMap,
      addToast,
      recordStudyActivity,
      triggerGemFlight,
      awardBonusGems,
    ]
  );

  const purchasePilotGear = useCallback(
    async (itemId: string): Promise<boolean> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) return false;
      const item = PILOT_GEAR_CATALOG.find((g) => g.id === itemId);
      if (!item) return false;

      const current = hangarStateRef.current;
      if (current.ownedItemIds.includes(item.id)) {
        return true;
      }

      if (gemBreakdown.availableGems < item.priceGems) {
        addToast(
          'info',
          `Bạn cần thêm ${item.priceGems - gemBreakdown.availableGems} Ngọc để mở khóa "${item.nameVi}".`
        );
        return false;
      }

      const next: PilotHangarState = {
        pilotGender: current.pilotGender,
        ownedItemIds: Array.from(new Set([...current.ownedItemIds, item.id])),
        equipped: {
          ...current.equipped,
          [item.slot]: item.id,
        },
        spentGems: Math.min(100000000, current.spentGems + item.priceGems),
        bonusGems: current.bonusGems,
        bonusExp: current.bonusExp,
        luckyWheel: current.luckyWheel,
        dailyCheckIn: current.dailyCheckIn,
      };
      const saved = await persistHangar(uid, next);
      if (!saved) {
        hangarStateRef.current = current;
        setHangarState(current);
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(current));
        } catch {
          // Ignore storage quota errors
        }
        addToast('error', 'Không thể lưu trang bị mới lên hệ thống. Vui lòng thử lại.');
        return false;
      }
      addToast(
        'success',
        item.slot === 'aircraft'
          ? `Đã sở hữu và đưa "${item.nameVi}" vào Hangar (-${item.priceGems} Ngọc)!`
          : `Đã mở khóa và trang bị "${item.nameVi}" (-${item.priceGems} Ngọc)!`
      );
      return true;
    },
    [profile?.uid, firebaseUser?.uid, gemBreakdown.availableGems, persistHangar, addToast]
  );

  const equipPilotGear = useCallback(
    async (slot: PilotGearSlot, itemId: string): Promise<void> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) return;
      const current = hangarStateRef.current;
      if (!current.ownedItemIds.includes(itemId)) return;
      const next: PilotHangarState = {
        ...current,
        equipped: {
          ...current.equipped,
          [slot]: itemId,
        },
      };
      await persistHangar(uid, next);
    },
    [profile?.uid, firebaseUser?.uid, persistHangar]
  );

  const selectPilotGender = useCallback(
    async (gender: PilotGender): Promise<boolean> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) return false;
      const safeGender: PilotGender = gender === 'female' ? 'female' : 'male';
      const current = hangarStateRef.current;
      const existingGender = current.pilotGender ?? current.equipped.gender ?? null;

      if (existingGender === safeGender && current.pilotGender === safeGender) {
        return true;
      }

      const isChangingExisting = existingGender !== null && existingGender !== safeGender;
      if (isChangingExisting) {
        if (gemBreakdown.availableGems < PILOT_GENDER_CHANGE_COST_GEMS) {
          const missing = PILOT_GENDER_CHANGE_COST_GEMS - gemBreakdown.availableGems;
          addToast(
            'info',
            `Đổi giới tính phi công cần ${PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc (bạn còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc).`
          );
          return false;
        }
      }

      const next: PilotHangarState = {
        ...current,
        pilotGender: safeGender,
        equipped: {
          ...current.equipped,
          gender: safeGender,
        },
        spentGems: isChangingExisting
          ? Math.min(100000000, current.spentGems + PILOT_GENDER_CHANGE_COST_GEMS)
          : current.spentGems,
      };
      let saveError: unknown = null;
      const saved = await persistHangar(uid, next, {
        allowGenderChange: true,
        optimistic: false,
        onError: (err) => {
          saveError = err;
        },
      });
      if (!saved) {
        hangarStateRef.current = current;
        setHangarState(current);
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(current));
        } catch {
          // Ignore storage quota errors
        }
        const errText =
          saveError instanceof Error ? saveError.message : String(saveError ?? '');
        const friendlyReason =
          errText.includes('Missing or insufficient permissions') ||
          errText.includes('permission-denied')
            ? 'Không thể lưu giới tính phi công do quyền ghi bị từ chối. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.'
            : errText.includes('unavailable') || errText.includes('network')
              ? 'Kết nối tới máy chủ tạm gián đoạn. Vui lòng kiểm tra mạng và thử lại.'
              : 'Không thể lưu giới tính phi công lên hệ thống. Vui lòng thử lại.';
        addToast('error', friendlyReason);
        return false;
      }
      if (isChangingExisting) {
        addToast(
          'success',
          safeGender === 'female'
            ? `Đã đổi sang nhân vật Phi Công Nữ 3D (-${PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc)!`
            : `Đã đổi sang nhân vật Phi Công Nam 3D (-${PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc)!`
        );
      } else {
        addToast(
          'success',
          safeGender === 'female'
            ? 'Đã chọn nhân vật Phi Công Nữ 3D!'
            : 'Đã chọn nhân vật Phi Công Nam 3D!'
        );
      }
      return true;
    },
    [
      profile?.uid,
      firebaseUser?.uid,
      gemBreakdown.availableGems,
      persistHangar,
      addToast,
    ]
  );

  const quickSellPilotGear = useCallback(
    async (itemId: string): Promise<boolean> => {
      const uid = profile?.uid || firebaseUser?.uid;
      if (!uid) return false;
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để bán vật phẩm.');
        return false;
      }
      const item = PILOT_GEAR_CATALOG.find((g) => g.id === itemId);
      if (!item || !isPilotGearSellable(item)) {
        addToast('info', 'Vật phẩm mặc định không thể bán.');
        return false;
      }
      const current = hangarStateRef.current;
      if (!current.ownedItemIds.includes(item.id)) {
        addToast('info', 'Bạn không sở hữu vật phẩm này trong kho.');
        return false;
      }

      const refundGems = getPilotGearQuickSellGems(item);
      const nextOwnedIds = Array.from(
        new Set([...DEFAULT_OWNED_ITEMS, ...current.ownedItemIds])
      ).filter((id) => id !== item.id);
      const nextEquipped = {
        ...current.equipped,
        ...(current.equipped[item.slot] === item.id
          ? { [item.slot]: DEFAULT_EQUIPPED_GEAR[item.slot] }
          : {}),
      };
      const next: PilotHangarState = {
        ...current,
        ownedItemIds: nextOwnedIds,
        equipped: nextEquipped,
        bonusGems: Math.min(100000000, current.bonusGems + refundGems),
      };

      const saved = await persistHangar(uid, next, { removeItemIds: [item.id] });
      if (!saved) {
        hangarStateRef.current = current;
        setHangarState(current);
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(current));
        } catch {
          // Ignore storage quota errors
        }
        addToast('error', 'Không thể bán vật phẩm lúc này. Vui lòng thử lại.');
        return false;
      }

      triggerGemFlight({
        amount: refundGems,
        lessonCompleted: false,
        label: `Bán 50% · +${refundGems.toLocaleString('vi-VN')} Ngọc`,
      });
      addToast(
        'success',
        `Đã bán "${item.nameVi}" thu về +${refundGems.toLocaleString('vi-VN')} Ngọc (50% giá gốc)!`
      );
      return true;
    },
    [profile?.uid, firebaseUser?.uid, persistHangar, triggerGemFlight, addToast]
  );

  const listPilotGearOnStall = useCallback(
    async (itemId: string, askingPriceGems: number): Promise<boolean> => {
      const uid = profile?.uid || firebaseUser?.uid;
      if (!uid) return false;
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để đăng bán lên Gian hàng.');
        return false;
      }
      const item = PILOT_GEAR_CATALOG.find((g) => g.id === itemId);
      if (!item || !isPilotGearSellable(item)) {
        addToast('info', 'Vật phẩm mặc định không thể đăng lên Gian hàng.');
        return false;
      }
      const current = hangarStateRef.current;
      if (!current.ownedItemIds.includes(item.id)) {
        addToast('info', 'Vật phẩm này không còn trong kho của bạn.');
        return false;
      }
      const safePrice = Math.floor(Number(askingPriceGems));
      if (
        !Number.isFinite(safePrice) ||
        safePrice < PILOT_MARKET_MIN_PRICE_GEMS ||
        safePrice > PILOT_MARKET_MAX_PRICE_GEMS
      ) {
        addToast(
          'error',
          `Giá bán phải từ ${PILOT_MARKET_MIN_PRICE_GEMS.toLocaleString('vi-VN')} đến ${PILOT_MARKET_MAX_PRICE_GEMS.toLocaleString('vi-VN')} Ngọc.`
        );
        return false;
      }

      const sellerName =
        profile?.fullName?.trim() ||
        firebaseUser?.displayName?.trim() ||
        firebaseUser?.email?.split('@')[0] ||
        'Phi công';

      try {
        const res = await createMarketListing({
          sellerUid: uid,
          sellerName,
          itemId: item.id,
          askingPriceGems: safePrice,
        });
        setHangarState(res.hangar);
        hangarStateRef.current = res.hangar;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.hangar));
        } catch {
          // Ignore storage quota errors
        }
        addToast(
          'success',
          `Đã đăng "${item.nameVi}" lên Gian hàng với giá ${safePrice.toLocaleString('vi-VN')} Ngọc!`
        );
        return true;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        const msg =
          rawMsg && !rawMsg.trim().startsWith('{')
            ? rawMsg
            : 'Không thể đăng bán vật phẩm lên Gian hàng lúc này. Vui lòng thử lại.';
        addToast('error', msg);
        return false;
      }
    },
    [profile?.uid, profile?.fullName, firebaseUser?.uid, firebaseUser?.displayName, firebaseUser?.email, addToast]
  );

  const updateMyStallListingPrice = useCallback(
    async (listingId: string, askingPriceGems: number): Promise<boolean> => {
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để cập nhật giá bán.');
        return false;
      }
      const safePrice = Math.floor(Number(askingPriceGems));
      if (
        !Number.isFinite(safePrice) ||
        safePrice < PILOT_MARKET_MIN_PRICE_GEMS ||
        safePrice > PILOT_MARKET_MAX_PRICE_GEMS
      ) {
        addToast(
          'error',
          `Giá bán phải từ ${PILOT_MARKET_MIN_PRICE_GEMS.toLocaleString('vi-VN')} đến ${PILOT_MARKET_MAX_PRICE_GEMS.toLocaleString('vi-VN')} Ngọc.`
        );
        return false;
      }
      try {
        await updateMarketListingPrice({ listingId, askingPriceGems: safePrice });
        addToast('success', `Đã cập nhật giá bán mới: ${safePrice.toLocaleString('vi-VN')} Ngọc.`);
        return true;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        const msg =
          rawMsg && !rawMsg.trim().startsWith('{')
            ? rawMsg
            : 'Không thể cập nhật giá bán lúc này. Vui lòng thử lại.';
        addToast('error', msg);
        return false;
      }
    },
    [addToast]
  );

  const cancelMyStallListing = useCallback(
    async (listingId: string): Promise<boolean> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) return false;
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để thu hồi vật phẩm.');
        return false;
      }
      try {
        const res = await cancelMarketListing({
          listingId,
          sellerUid: uid,
          localHangar: hangarStateRef.current,
        });
        setHangarState(res.hangar);
        hangarStateRef.current = res.hangar;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.hangar));
        } catch {
          // Ignore storage quota errors
        }
        const item = PILOT_GEAR_CATALOG.find((g) => g.id === res.itemId);
        addToast(
          'success',
          `Đã thu hồi "${item?.nameVi || 'vật phẩm'}" về kho Phi công 3D của bạn.`
        );
        return true;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        const msg =
          rawMsg && !rawMsg.trim().startsWith('{')
            ? rawMsg
            : 'Không thể thu hồi vật phẩm lúc này. Vui lòng thử lại.';
        addToast('error', msg);
        return false;
      }
    },
    [profile?.uid, firebaseUser?.uid, addToast]
  );

  const buyFromPlayerStall = useCallback(
    async (listingId: string): Promise<boolean> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) {
        addToast('info', 'Vui lòng đăng nhập để mua vật phẩm từ Gian hàng học viên.');
        return false;
      }
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để mua hàng từ Gian hàng.');
        return false;
      }
      const existing = activeMarketListings.find((l) => l.listingId === listingId);
      if (existing) {
        if (existing.sellerUid === uid) {
          addToast('info', 'Bạn không thể tự mua vật phẩm trong Gian hàng của chính mình.');
          return false;
        }
        if (hangarStateRef.current.ownedItemIds.includes(existing.itemId)) {
          addToast('info', 'Bạn đã sở hữu vật phẩm này trong kho rồi.');
          return false;
        }
        if (gemBreakdown.availableGems < existing.askingPriceGems) {
          const missing = existing.askingPriceGems - gemBreakdown.availableGems;
          addToast(
            'info',
            `Bạn còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc để mua "${existing.itemNameVi}".`
          );
          return false;
        }
      }

      const buyerName =
        profile?.fullName?.trim() ||
        firebaseUser?.displayName?.trim() ||
        firebaseUser?.email?.split('@')[0] ||
        'Phi công';

      try {
        const res = await purchaseMarketListing({
          listingId,
          buyerUid: uid,
          buyerName,
          availableGems: gemBreakdown.availableGems,
          localHangar: hangarStateRef.current,
        });
        setHangarState(res.hangar);
        hangarStateRef.current = res.hangar;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.hangar));
        } catch {
          // Ignore storage quota errors
        }
        addToast(
          'success',
          `Đã mua "${res.listing.itemNameVi}" từ Gian hàng của ${res.listing.sellerName} (-${res.listing.askingPriceGems.toLocaleString('vi-VN')} Ngọc)! Vào Phi Công 3D để trang bị ngay.`
        );
        return true;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        const isPermDenied =
          rawMsg.includes('Missing or insufficient permissions') ||
          rawMsg.includes('permission-denied');
        const msg =
          rawMsg && !rawMsg.trim().startsWith('{')
            ? rawMsg
            : isPermDenied
              ? 'Không thể hoàn tất giao dịch do quyền ghi bị từ chối. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.'
              : 'Không thể hoàn tất giao dịch lúc này. Vui lòng thử lại.';
        addToast('error', msg);
        return false;
      }
    },
    [
      profile?.uid,
      profile?.fullName,
      firebaseUser?.uid,
      firebaseUser?.displayName,
      firebaseUser?.email,
      activeMarketListings,
      gemBreakdown.availableGems,
      addToast,
    ]
  );

  const currentAuthUid = profile?.uid || firebaseUser?.uid || '';

  const myMarriage = useMemo(() => {
    if (!currentAuthUid) return null;
    const raw =
      activeMarriages.find(
        (m) => m.groomUid === currentAuthUid || m.brideUid === currentAuthUid
      ) ??
      (myDirectMarriage &&
      myDirectMarriage.status === 'married' &&
      (myDirectMarriage.groomUid === currentAuthUid ||
        myDirectMarriage.brideUid === currentAuthUid)
        ? myDirectMarriage
        : null);
    if (!raw) return null;

    let groomName = raw.groomName;
    let brideName = raw.brideName;

    if (raw.groomUid === profile?.uid && profile?.fullName) {
      groomName = profile.fullName;
    } else {
      const gEntry = leaderboard.find((e) => e.uid === raw.groomUid);
      if (gEntry?.displayName) groomName = gEntry.displayName;
    }

    if (raw.brideUid === profile?.uid && profile?.fullName) {
      brideName = profile.fullName;
    } else {
      const bEntry = leaderboard.find((e) => e.uid === raw.brideUid);
      if (bEntry?.displayName) brideName = bEntry.displayName;
    }

    return { ...raw, groomName, brideName };
  }, [activeMarriages, myDirectMarriage, currentAuthUid, profile, leaderboard]);

  // Fallback: if a proposal transitioned to 'married' with marriageId but activeMarriages/direct listener lagged or missed it, fetch directly
  useEffect(() => {
    if (!currentAuthUid || myMarriage || quotaExceeded || !isOnline) return;
    const marriedProposal = myProposals.find(
      (p) => p.status === 'married' && p.marriageId
    );
    if (!marriedProposal?.marriageId) return;
    let cancelled = false;
    void fetchMarriageById(marriedProposal.marriageId).then((docVal) => {
      if (!cancelled && docVal && docVal.status === 'married') {
        setMyDirectMarriage(docVal);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentAuthUid, myMarriage, myProposals, quotaExceeded, isOnline]);

  // Self-healing sync check: inspect RAW Firestore marriage/proposal docs so stale snapshots get repaired for both partners
  useEffect(() => {
    if (!currentAuthUid || quotaExceeded || !isOnline) return;
    const liveNameByUid = new Map<string, string>();
    leaderboard.forEach((e) => {
      if (e.uid && e.displayName?.trim()) {
        liveNameByUid.set(e.uid, e.displayName.trim());
      }
    });
    if (profile?.uid && profile.fullName?.trim()) {
      liveNameByUid.set(profile.uid, profile.fullName.trim());
    }

    const queueSync = (targetUid: string, expectedName: string, docKey: string) => {
      if (!targetUid || !expectedName) return;
      const sig = `${currentAuthUid}:${docKey}:${targetUid}:${expectedName}`;
      if (selfHealedNameKeysRef.current.has(sig)) return;
      selfHealedNameKeysRef.current.add(sig);
      void syncUserNameAcrossRelationships(targetUid, expectedName).catch(() => undefined);
    };

    const rawMarriage =
      activeMarriages.find(
        (m) =>
          m.status === 'married' &&
          (m.groomUid === currentAuthUid || m.brideUid === currentAuthUid)
      ) ??
      (myDirectMarriage &&
      myDirectMarriage.status === 'married' &&
      (myDirectMarriage.groomUid === currentAuthUid ||
        myDirectMarriage.brideUid === currentAuthUid)
        ? myDirectMarriage
        : null);

    if (rawMarriage) {
      const liveGroom = liveNameByUid.get(rawMarriage.groomUid);
      if (liveGroom && rawMarriage.groomName !== liveGroom) {
        queueSync(rawMarriage.groomUid, liveGroom, `mar_${rawMarriage.marriageId}`);
      }
      const liveBride = liveNameByUid.get(rawMarriage.brideUid);
      if (liveBride && rawMarriage.brideName !== liveBride) {
        queueSync(rawMarriage.brideUid, liveBride, `mar_${rawMarriage.marriageId}`);
      }
    }

    for (const rawProp of myProposals) {
      if (
        rawProp.status !== 'pending' &&
        rawProp.status !== 'accepted' &&
        rawProp.status !== 'married'
      ) {
        continue;
      }
      const liveProposer = liveNameByUid.get(rawProp.proposerUid);
      if (
        liveProposer &&
        (rawProp.proposerName !== liveProposer ||
          (rawProp.groomUid === rawProp.proposerUid && rawProp.groomName !== liveProposer) ||
          (rawProp.brideUid === rawProp.proposerUid && rawProp.brideName !== liveProposer))
      ) {
        queueSync(rawProp.proposerUid, liveProposer, `prop_${rawProp.proposalId}`);
      }
      const liveRecipient = liveNameByUid.get(rawProp.recipientUid);
      if (
        liveRecipient &&
        (rawProp.recipientName !== liveRecipient ||
          (rawProp.groomUid === rawProp.recipientUid && rawProp.groomName !== liveRecipient) ||
          (rawProp.brideUid === rawProp.recipientUid && rawProp.brideName !== liveRecipient))
      ) {
        queueSync(rawProp.recipientUid, liveRecipient, `prop_${rawProp.proposalId}`);
      }
    }
  }, [
    currentAuthUid,
    activeMarriages,
    myDirectMarriage,
    myProposals,
    profile?.uid,
    profile?.fullName,
    leaderboard,
    quotaExceeded,
    isOnline,
  ]);

  const myActiveEngagement = useMemo(() => {
    if (!currentAuthUid || myMarriage) return null;
    const raw = myProposals.find((p) => p.status === 'accepted') ?? null;
    if (!raw) return null;

    let proposerName = raw.proposerName;
    let recipientName = raw.recipientName;
    let groomName = raw.groomName;
    let brideName = raw.brideName;

    if (raw.proposerUid === profile?.uid && profile?.fullName) {
      proposerName = profile.fullName;
    } else {
      const pEntry = leaderboard.find((e) => e.uid === raw.proposerUid);
      if (pEntry?.displayName) proposerName = pEntry.displayName;
    }

    if (raw.recipientUid === profile?.uid && profile?.fullName) {
      recipientName = profile.fullName;
    } else {
      const rEntry = leaderboard.find((e) => e.uid === raw.recipientUid);
      if (rEntry?.displayName) recipientName = rEntry.displayName;
    }

    if (raw.groomUid === profile?.uid && profile?.fullName) {
      groomName = profile.fullName;
    } else {
      const gEntry = leaderboard.find((e) => e.uid === raw.groomUid);
      if (gEntry?.displayName) groomName = gEntry.displayName;
    }

    if (raw.brideUid === profile?.uid && profile?.fullName) {
      brideName = profile.fullName;
    } else {
      const bEntry = leaderboard.find((e) => e.uid === raw.brideUid);
      if (bEntry?.displayName) brideName = bEntry.displayName;
    }

    return { ...raw, proposerName, recipientName, groomName, brideName };
  }, [myProposals, currentAuthUid, myMarriage, profile, leaderboard]);

  const pendingIncomingProposalsCount = useMemo(() => {
    if (!currentAuthUid) return 0;
    return myProposals.filter(
      (p) => p.status === 'pending' && p.recipientUid === currentAuthUid
    ).length;
  }, [myProposals, currentAuthUid]);

  const pendingMountainInvitesCount = useMemo(() => {
    if (!currentAuthUid) return 0;
    return myMountainClimbs.filter(
      (m) => m.status === 'pending' && m.partnerUid === currentAuthUid
    ).length;
  }, [myMountainClimbs, currentAuthUid]);

  const pendingEdenInvitesCount = useMemo(() => {
    if (!currentAuthUid) return 0;
    return myEdenGardens.filter(
      (g) => g.status === 'pending' && g.partnerUid === currentAuthUid
    ).length;
  }, [myEdenGardens, currentAuthUid]);

  const proposeMarriage = useCallback(
    async (params: {
      recipientUid: string;
      recipientName: string;
      recipientGender: PilotGender;
      message?: string;
    }): Promise<boolean> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) {
        addToast('info', 'Vui lòng đăng nhập để gửi lời cầu hôn.');
        return false;
      }
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để gửi lời cầu hôn.');
        return false;
      }
      const myGender = hangarStateRef.current.pilotGender;
      if (!myGender) {
        addToast('info', 'Bạn cần chọn giới tính Phi Công 3D trước khi cầu hôn.');
        return false;
      }
      if (myGender === params.recipientGender) {
        addToast('info', 'Chỉ có thể cầu hôn người chơi khác giới tính.');
        return false;
      }
      if (myMarriage) {
        addToast('info', 'Bạn đã kết hôn rồi nên không thể cầu hôn thêm.');
        return false;
      }
      if (myActiveEngagement) {
        addToast('info', 'Bạn đang trong thời gian đính hôn rồi.');
        return false;
      }
      const targetMarried = activeMarriages.some(
        (m) => m.groomUid === params.recipientUid || m.brideUid === params.recipientUid
      );
      if (targetMarried) {
        addToast('info', `${params.recipientName} đã kết hôn rồi.`);
        return false;
      }
      const alreadyPending = myProposals.some(
        (p) =>
          p.status === 'pending' &&
          ((p.proposerUid === uid && p.recipientUid === params.recipientUid) ||
            (p.proposerUid === params.recipientUid && p.recipientUid === uid))
      );
      if (alreadyPending) {
        addToast('info', `Đang có lời cầu hôn chờ phản hồi giữa bạn và ${params.recipientName}.`);
        return false;
      }
      if (gemBreakdown.availableGems < PROPOSAL_MIN_GEMS_REQUIRED) {
        const missing = PROPOSAL_MIN_GEMS_REQUIRED - gemBreakdown.availableGems;
        addToast(
          'info',
          `Cần có ít nhất ${PROPOSAL_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc để cầu hôn (bạn còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc).`
        );
        return false;
      }

      const proposerName =
        profile?.fullName?.trim() ||
        firebaseUser?.displayName?.trim() ||
        firebaseUser?.email?.split('@')[0] ||
        'Phi công';

      try {
        const res = await sendMarriageProposal({
          proposerUid: uid,
          proposerName,
          proposerGender: myGender,
          recipientUid: params.recipientUid,
          recipientName: params.recipientName,
          recipientGender: params.recipientGender,
          availableGems: gemBreakdown.availableGems,
          message: params.message,
          localHangar: hangarStateRef.current,
        });
        setHangarState(res.hangar);
        hangarStateRef.current = res.hangar;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.hangar));
        } catch {
          // Ignore storage quota errors
        }
        addToast(
          'success',
          `Đã gửi lời cầu hôn tới ${params.recipientName} (-${PROPOSAL_FEE_GEMS.toLocaleString('vi-VN')} Ngọc)! Hãy chờ đối phương đồng ý nhé.`
        );
        return true;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        const isPermDenied =
          rawMsg.includes('Missing or insufficient permissions') ||
          rawMsg.includes('permission-denied');
        const msg =
          rawMsg && !rawMsg.trim().startsWith('{')
            ? rawMsg
            : isPermDenied
              ? 'Không thể gửi lời cầu hôn do quyền ghi bị từ chối. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.'
              : 'Không thể gửi lời cầu hôn lúc này. Vui lòng thử lại.';
        addToast('error', msg);
        return false;
      }
    },
    [
      profile?.uid,
      profile?.fullName,
      firebaseUser?.uid,
      firebaseUser?.displayName,
      firebaseUser?.email,
      myMarriage,
      myActiveEngagement,
      activeMarriages,
      myProposals,
      gemBreakdown.availableGems,
      addToast,
    ]
  );

  const respondProposal = useCallback(
    async (
      proposalId: string,
      action: 'accepted' | 'declined' | 'cancelled'
    ): Promise<boolean> => {
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để phản hồi lời cầu hôn.');
        return false;
      }
      if (action === 'accepted') {
        if (myMarriage) {
          addToast('info', 'Bạn đã kết hôn rồi nên không thể đồng ý lời cầu hôn khác.');
          return false;
        }
        if (myActiveEngagement) {
          addToast('info', 'Bạn đang đính hôn với người khác rồi.');
          return false;
        }
        const targetProposal = myProposals.find((p) => p.proposalId === proposalId);
        if (targetProposal) {
          const proposerMarried = activeMarriages.some(
            (m) =>
              m.groomUid === targetProposal.proposerUid ||
              m.brideUid === targetProposal.proposerUid
          );
          if (proposerMarried) {
            addToast('info', `${targetProposal.proposerName} đã kết hôn mất rồi.`);
            return false;
          }
        }
      }
      try {
        await respondToMarriageProposal({ proposalId, action });
        if (action === 'accepted') {
          addToast(
            'success',
            'Chúc mừng! Bạn đã đồng ý lời cầu hôn. Nhân vật Nam có thể vào mục Phi Công 3D để tổ chức đám cưới khi đủ 20.000 Ngọc!'
          );
        } else if (action === 'declined') {
          addToast('info', 'Đã từ chối lời cầu hôn.');
        } else {
          addToast('info', 'Đã hủy lời cầu hôn.');
        }
        return true;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        const msg =
          rawMsg && !rawMsg.trim().startsWith('{')
            ? rawMsg
            : 'Không thể cập nhật lời cầu hôn lúc này. Vui lòng thử lại.';
        addToast('error', msg);
        return false;
      }
    },
    [myMarriage, myActiveEngagement, myProposals, activeMarriages, addToast]
  );

  const organizeWedding = useCallback(
    async (proposal: PilotProposalDoc): Promise<PilotMarriageDoc | null> => {
      const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
      if (!uid) return null;
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để tổ chức đám cưới.');
        return null;
      }
      if (proposal.groomUid !== uid) {
        addToast('info', 'Chỉ nhân vật Phi Công Nam mới có thể bấm tổ chức đám cưới.');
        return null;
      }
      if (myMarriage) {
        addToast('info', 'Hai bạn đã tổ chức đám cưới rồi!');
        return myMarriage;
      }
      if (gemBreakdown.availableGems < WEDDING_MIN_GEMS_REQUIRED) {
        const missing = WEDDING_MIN_GEMS_REQUIRED - gemBreakdown.availableGems;
        addToast(
          'info',
          `Nhân vật Nam cần có ít nhất ${WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc để tổ chức đám cưới (còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc).`
        );
        return null;
      }

      const resolvedGroomName =
        (proposal.groomUid === profile?.uid && profile?.fullName?.trim()) ||
        leaderboard.find((e) => e.uid === proposal.groomUid)?.displayName?.trim() ||
        proposal.groomName;
      const resolvedBrideName =
        (proposal.brideUid === profile?.uid && profile?.fullName?.trim()) ||
        leaderboard.find((e) => e.uid === proposal.brideUid)?.displayName?.trim() ||
        proposal.brideName;

      try {
        const res = await organizeWeddingCeremony({
          proposal,
          groomUid: uid,
          availableGems: gemBreakdown.availableGems,
          localHangar: hangarStateRef.current,
          groomNameOverride: resolvedGroomName,
          brideNameOverride: resolvedBrideName,
        });
        setMyDirectMarriage(res.marriage);
        setHangarState(res.hangar);
        hangarStateRef.current = res.hangar;
        try {
          window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.hangar));
        } catch {
          // Ignore storage quota errors
        }
        addToast(
          'success',
          `Tổ chức đám cưới thành công (-${WEDDING_COST_GEMS.toLocaleString('vi-VN')} Ngọc)! Chúc mừng ${res.marriage.groomName} & ${res.marriage.brideName} chính thức trở thành vợ chồng!`,
          { durationMs: 7000 }
        );
        triggerMarriageCelebration(res.marriage);
        return res.marriage;
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : '';
        const isPermDenied =
          rawMsg.includes('Missing or insufficient permissions') ||
          rawMsg.includes('permission-denied');
        const msg =
          rawMsg && !rawMsg.trim().startsWith('{')
            ? rawMsg
            : isPermDenied
              ? 'Không thể tổ chức đám cưới do quyền ghi bị từ chối. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.'
              : 'Không thể tổ chức đám cưới lúc này. Vui lòng thử lại.';
        addToast('error', msg);
        return null;
      }
    },
    [
      profile?.uid,
      profile?.fullName,
      firebaseUser?.uid,
      leaderboard,
      myMarriage,
      gemBreakdown.availableGems,
      addToast,
    ]
  );

  const divorceCurrentMarriage = useCallback(async (): Promise<boolean> => {
    const uid = auth.currentUser?.uid || firebaseUser?.uid || profile?.uid;
    if (!uid) return false;
    if (!navigator.onLine) {
      addToast('info', 'Bạn cần kết nối mạng để thực hiện ly hôn.');
      return false;
    }
    if (!myMarriage) {
      addToast('info', 'Bạn hiện không ở trong cuộc hôn nhân nào.');
      return false;
    }
    if (gemBreakdown.availableGems < DIVORCE_COST_GEMS) {
      const missing = DIVORCE_COST_GEMS - gemBreakdown.availableGems;
      addToast(
        'info',
        `Cần có đủ ${DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc để ly hôn (bạn còn thiếu ${missing.toLocaleString('vi-VN')} Ngọc).`
      );
      return false;
    }

    const requesterName =
      profile?.fullName?.trim() ||
      firebaseUser?.displayName?.trim() ||
      firebaseUser?.email?.split('@')[0] ||
      (myMarriage.groomUid === uid ? myMarriage.groomName : myMarriage.brideName);
    const spouseName =
      myMarriage.groomUid === uid ? myMarriage.brideName : myMarriage.groomName;

    try {
      const res = await divorceMarriage({
        marriage: myMarriage,
        requesterUid: uid,
        requesterName,
        availableGems: gemBreakdown.availableGems,
        localHangar: hangarStateRef.current,
      });
      setMyDirectMarriage(null);
      setHangarState(res.hangar);
      hangarStateRef.current = res.hangar;
      try {
        window.localStorage.setItem(`pilot_hangar_v1_${uid}`, JSON.stringify(res.hangar));
      } catch {
        // Ignore storage quota errors
      }
      addToast(
        'info',
        `Đã hoàn tất ly hôn với ${spouseName} (-${DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc). Cả hai hiện đã trở lại trạng thái độc thân.`,
        { durationMs: 6500 }
      );
      return true;
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      const isPermDenied =
        rawMsg.includes('Missing or insufficient permissions') ||
        rawMsg.includes('permission-denied');
      const msg =
        rawMsg && !rawMsg.trim().startsWith('{')
          ? rawMsg
          : isPermDenied
            ? 'Không thể thực hiện ly hôn do quyền ghi bị từ chối. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.'
            : 'Không thể thực hiện ly hôn lúc này. Vui lòng thử lại.';
      addToast('error', msg);
      return false;
    }
  }, [
    profile?.uid,
    profile?.fullName,
    firebaseUser?.uid,
    firebaseUser?.displayName,
    firebaseUser?.email,
    myMarriage,
    gemBreakdown.availableGems,
    addToast,
  ]);

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        authReady,
        needsEmailVerification,
        revokedNotice,
        clearRevokedNotice,
        profile,
        isAdmin,
        dataLoading,
        studyDataHydrated,
        lastStudyAtMs,
        recordStudyActivity,
        firestoreSeeded,
        levels,
        lessons,
        readingPassages,
        readingPassagesSeeded,
        readingPassagesLoading,
        progressMap,
        quizResults,
        vocabMap,
        offlineVocabSyncedAt,
        isOnline,
        leaderboard,
        leaderboardLoading,
        leaderboardError,
        quotaExceeded,
        refreshLeaderboard,
        refreshCurriculum,
        refreshReadingPassages,
        toasts,
        addToast,
        dismissToast,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendResetPasswordEmail,
        resendVerificationEmail,
        refreshVerificationStatus,
        changeUserPassword,
        signOutUser,
        updateProfileSettings,
        updateUserAvatar,
        toggleVocabState,
        saveQuizAttempt,
        hangarState,
        hangarHydrated,
        gemBreakdown,
        expBreakdown,
        pilotExpLevel,
        gemFlightEvent,
        triggerGemFlight,
        clearGemFlight,
        selectPilotGender,
        purchasePilotGear,
        equipPilotGear,
        activeMarketListings,
        myMarketListings,
        quickSellPilotGear,
        listPilotGearOnStall,
        updateMyStallListingPrice,
        cancelMyStallListing,
        buyFromPlayerStall,
        awardBonusGems,
        claimDailyCheckIn,
        consumeLuckyWheelTurn,
        consumePaidLuckyWheelTurn,
        grantLuckyWheelReward,
        buyLuckyWheelSpinWithGems,
        settleRpsDuelGems,
        settleCaroDuelGems,
        settleClubVocabDuelGems,
        settleDiceGameGems,
        myProposals,
        activeMarriages,
        myActiveEngagement,
        myMarriage,
        pendingIncomingProposalsCount,
        proposeMarriage,
        respondProposal,
        organizeWedding,
        divorceCurrentMarriage,
        farmState,
        farmHydrated,
        plantSunflowerSeed,
        harvestSunflowerPlot,
        clearWitheredSunflowerPlot,
        stealOtherPlayerSunflowerPlot,
        clearFarmTheftHistory,
        myMountainClimbs,
        pendingMountainInvitesCount,
        myEdenGardens,
        pendingEdenInvitesCount,
        aiFeatureSettings,
        isAiFeatureEnabled,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
