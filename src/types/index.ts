import type { Timestamp } from 'firebase/firestore';

export type LearnerCEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export type CEFRLevelId = LearnerCEFRLevel | 'ESP' | 'TOEIC' | 'IELTS' | string;

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'phrase'
  | 'preposition'
  | 'conjunction'
  | 'pronoun';

export type QuizQuestionType =
  | 'vocab_en_to_vi'
  | 'vocab_vi_to_en'
  | 'fill_blank'
  | 'sentence_pattern'
  | 'grammar'
  | 'word_order'
  | 'reading_comprehension';

export type QuizRating =
  | 'Excellent'
  | 'Very Good'
  | 'Good'
  | 'Need More Practice'
  | 'Keep Learning';

export interface VocabularyItem {
  id: string;
  word: string;
  ipa: string;
  partOfSpeech: PartOfSpeech;
  meaningVi: string;
  exampleEn: string;
  exampleVi: string;
  category?: string;
}

export interface DialogueLine {
  speaker: string;
  en: string;
  vi: string;
}

export interface SentencePattern {
  id: string;
  structure: string;
  meaningVi: string;
  usageVi: string;
  exampleEn: string;
  exampleVi: string;
  dialogue: DialogueLine[];
}

export interface GrammarExample {
  en: string;
  vi: string;
  highlight?: string;
}

export interface GrammarMistake {
  wrong: string;
  right: string;
  explanationVi: string;
}

export interface GrammarMiniExercise {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
}

export interface GrammarContent {
  title: string;
  summaryVi: string;
  formula: string;
  usageVi: string[];
  examples: GrammarExample[];
  commonMistakes: GrammarMistake[];
  miniPractice: GrammarMiniExercise[];
}

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  question: string;
  passage?: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
}

export interface LevelDoc {
  levelId: string;
  name: string;
  subtitle: string;
  description: string;
  order: number;
  isPublished: boolean;
  bannerImage?: string;
  updatedAt?: Timestamp | Date | string;
}

export interface LessonDoc {
  lessonId: string;
  levelId: string;
  topic: string;
  topicOrder: number;
  title: string;
  description: string;
  order: number;
  estimatedMinutes: number;
  isPublished: boolean;
  vocabulary: VocabularyItem[];
  sentencePatterns: SentencePattern[];
  grammar: GrammarContent;
  quiz: QuizQuestion[];
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  currentLevel: LearnerCEFRLevel;
  streakDays: number;
  lastStudyDate: string;
  dailyGoalMinutes: number;
  reminderEnabled: boolean;
  createdAt?: Timestamp | Date;
  lastLogin?: Timestamp | Date;
  totalAccessSeconds?: number;
  avatarUrl?: string;
}

export interface AdminRecord {
  uid: string;
  email: string;
  grantedBy: string;
  createdAt?: Timestamp | Date;
}

export interface RevokedUserDoc {
  uid: string;
  email: string;
  fullName: string;
  reason: string;
  revokedBy: string;
  revokedByEmail: string;
  revokedAt?: Timestamp | Date;
}

export interface AdminSecurityVaultDoc {
  configId: 'vault';
  algorithm: 'PBKDF2-SHA256';
  iterations: number;
  saltHex: string;
  hashHex: string;
  updatedBy: string;
  updatedByEmail: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface UserProgressDoc {
  id?: string;
  uid: string;
  lessonId: string;
  levelId: string;
  vocabularyLearned: string[];
  lessonCompleted: boolean;
  quizBestScore: number;
  quizAttempts: number;
  createdAt?: Timestamp | Date;
  lastStudyAt?: Timestamp | Date;
}

export interface QuizResultDoc {
  id?: string;
  uid: string;
  lessonId: string;
  lessonTitle: string;
  levelId: string;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  rating: QuizRating;
  durationSeconds: number;
  completedAt?: Timestamp | Date;
}

export interface UserVocabularyDoc {
  id?: string;
  uid: string;
  vocabularyId: string;
  lessonId: string;
  levelId: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  meaningVi: string;
  exampleEn: string;
  exampleVi: string;
  isFavorite: boolean;
  isLearned: boolean;
  updatedAt?: Timestamp | Date;
}

export type PilotGender = 'male' | 'female';

export interface LeaderboardPilotEquipped {
  gender?: PilotGender;
  helmet: string;
  goggles: string;
  suit: string;
  scarf: string;
  backpack: string;
  companion: string;
  aircraft?: string;
}

export type LevelBadgeId =
  | 'level_a1_pioneer'
  | 'level_a2_specialist'
  | 'level_b1_captain'
  | 'level_b2_strategist'
  | 'level_c1_commander';

export interface LeaderboardEntryDoc {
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
  weeklyGems?: number;
  weeklyGemsWeekKey?: string;
  weeklyGemsBaseline?: number;
  expPoints?: number;
  weeklyExp?: number;
  weeklyExpWeekKey?: string;
  weeklyExpBaseline?: number;
  weeklyExpHistory?: Record<string, number>;
  monthlyExp?: number;
  monthlyExpMonthKey?: string;
  monthlyExpBaseline?: number;
  monthlyExpHistory?: Record<string, number>;
  totalAccessSeconds?: number;
  firstLoginAt?: Timestamp | Date;
  lastLoginAt?: Timestamp | Date;
  pilotEquipped?: LeaderboardPilotEquipped;
  earnedBadges?: LevelBadgeId[];
  avatarUrl?: string;
  isPublic: boolean;
  updatedAt?: Timestamp | Date;
}

export type FeedbackCategory = 'bug' | 'content' | 'feature' | 'ui_ux' | 'other';

export type FeedbackStatus = 'new' | 'reviewing' | 'resolved' | 'closed';

export interface UserFeedbackDoc {
  id?: string;
  uid: string;
  userName: string;
  userEmail: string;
  userLevel: LearnerCEFRLevel;
  category: FeedbackCategory;
  contextPage: string;
  title: string;
  content: string;
  rating: number;
  status: FeedbackStatus;
  adminNote: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface ReadingKeyPhrase {
  phrase: string;
  meaningVi: string;
}

export interface ReadingPassageDoc {
  passageId: string;
  titleEn: string;
  titleVi: string;
  levelId: LearnerCEFRLevel;
  category: string;
  contentEn: string;
  contentVi: string;
  keyPhrases: ReadingKeyPhrase[];
  estimatedMinutes: number;
  order: number;
  isPublished: boolean;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type ClubAvatarGender = 'male' | 'female';

export interface ClubPilotEquipped {
  gender?: PilotGender;
  helmet: string;
  goggles: string;
  suit: string;
  scarf: string;
  backpack: string;
  companion: string;
}

export interface ClubMemberDoc {
  uid: string;
  displayName: string;
  currentLevel: LearnerCEFRLevel;
  avatarGender: ClubAvatarGender;
  pilotEquipped?: ClubPilotEquipped;
  statusText: string;
  posX: number;
  posZ: number;
  rotationY: number;
  isOnline: boolean;
  joinedAt?: Timestamp | Date;
  lastActiveAt?: Timestamp | Date;
  lastActiveAtMs?: number;
}

export interface ClubMessageDoc {
  id: string;
  pairId: string;
  participants: [string, string];
  senderUid: string;
  senderName: string;
  senderAvatar: ClubAvatarGender;
  receiverUid: string;
  text: string;
  createdAt?: Timestamp | Date;
  createdAtMs?: number;
}

export type ClubMusicMode = 'builtin_see_you_again' | 'uploaded';

export interface ClubMusicConfigDoc {
  configId: 'music';
  mode: ClubMusicMode;
  title: string;
  artist: string;
  audioUrl: string;
  fileName: string;
  storedFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  defaultVolume: number;
  enabled: boolean;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: Timestamp | Date;
}

export type StoryCollectionId = 'grimm' | 'andersen' | 'aesop' | 'perrault' | 'originals';

export interface StorySentence {
  en: string;
  vi: string;
}

export interface StoryGlossaryItem {
  word: string;
  ipa: string;
  partOfSpeech: string;
  meaningVi: string;
}

export interface StoryGrammarPoint {
  title: string;
  formula: string;
  explanationVi: string;
  exampleEn: string;
  exampleVi: string;
}

export interface StoryComprehensionQuestion {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
}

export interface EnglishStory {
  id: string;
  titleEn: string;
  titleVi: string;
  author: string;
  collection: StoryCollectionId;
  levelId: LearnerCEFRLevel;
  estimatedMinutes: number;
  coverImage: string;
  summaryVi: string;
  moralVi: string;
  sentences: StorySentence[];
  glossary: StoryGlossaryItem[];
  grammarPoints: StoryGrammarPoint[];
  quiz: StoryComprehensionQuestion[];
}

export interface LuckyWheelSpinRecord {
  segmentId: string;
  label: string;
  gemsWon: number;
  extraSpinsWon: number;
  dateKey: string;
  spunAtMs: number;
}

export interface LuckyWheelState {
  lastDailySpinDate: string;
  extraSpins: number;
  totalSpins: number;
  totalGemsWon: number;
  lastRewardLabel: string;
  recentHistory: LuckyWheelSpinRecord[];
}

export interface DailyCheckInState {
  lastCheckInDate: string;
  streakDays: number;
  totalCheckIns: number;
  totalGemsEarned: number;
  recentDates: string[];
}

export interface PilotHangarDoc {
  uid: string;
  pilotGender?: PilotGender | null;
  ownedItemIds: string[];
  equipped: {
    gender?: PilotGender;
    helmet: string;
    goggles: string;
    suit: string;
    scarf: string;
    backpack: string;
    companion: string;
    aircraft?: string;
  };
  spentGems: number;
  bonusGems: number;
  bonusExp?: number;
  luckyWheel?: LuckyWheelState;
  dailyCheckIn?: DailyCheckInState;
  updatedAt: unknown;
}

export interface ToeicGroupMemberInfo {
  uid: string;
  displayName: string;
  currentLevel: LearnerCEFRLevel;
  joinedAtMs: number;
}

export type ToeicGroupBadgeShape =
  | 'shield'
  | 'hexagon'
  | 'wings'
  | 'crest'
  | 'diamond'
  | 'circle';

export type ToeicGroupBadgeIcon =
  | 'plane'
  | 'crown'
  | 'trophy'
  | 'bolt'
  | 'book'
  | 'compass'
  | 'star'
  | 'flame';

export type ToeicGroupBadgePaletteId =
  | 'pilot_orange'
  | 'navy_gold'
  | 'emerald_ace'
  | 'royal_violet'
  | 'crimson_jet'
  | 'arctic_cyan'
  | 'obsidian_amber'
  | 'rose_squad';

export type ToeicGroupBadgePattern = 'solid' | 'stripes' | 'rays' | 'grid';

export type ToeicGroupBadgeFrame = 'classic' | 'double' | 'laurel' | 'wings_trim';

export interface ToeicGroupBadge {
  shape: ToeicGroupBadgeShape;
  icon: ToeicGroupBadgeIcon;
  paletteId: ToeicGroupBadgePaletteId;
  pattern: ToeicGroupBadgePattern;
  frame: ToeicGroupBadgeFrame;
  monogram: string;
  motto: string;
}

export interface ToeicGroupDoc {
  groupId: string;
  name: string;
  description: string;
  inviteCode: string;
  targetScore: number;
  maxMembers: number;
  creatorUid: string;
  creatorName: string;
  memberUids: string[];
  members: Record<string, ToeicGroupMemberInfo>;
  isPublic: boolean;
  badge?: ToeicGroupBadge;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface ToeicGroupVocabDoc {
  entryId: string;
  groupId: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  meaningVi: string;
  exampleEn: string;
  exampleVi: string;
  noteVi: string;
  topicLabel: string;
  sourceVocabId: string;
  sourceLessonId: string;
  sharedByUid: string;
  sharedByName: string;
  likedByUids: string[];
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface ToeicChallengeQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
}

export interface ToeicChallengeParticipant {
  uid: string;
  displayName: string;
  ready: boolean;
  score: number;
  correctCount: number;
  answeredCount: number;
  finished: boolean;
  finishedAtMs: number;
}

export type ToeicChallengeStatus = 'waiting' | 'active' | 'finished';

export interface ToeicGroupChallengeDoc {
  challengeId: string;
  groupId: string;
  title: string;
  scopeLabel: string;
  hostUid: string;
  hostName: string;
  status: ToeicChallengeStatus;
  questionCount: number;
  timeLimitSeconds: number;
  questions: ToeicChallengeQuestion[];
  participantUids: string[];
  participants: Record<string, ToeicChallengeParticipant>;
  isQuickChallenge?: boolean;
  invitedUids?: string[];
  declinedUids?: string[];
  startedAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type RpsMove = 'rock' | 'paper' | 'scissors';

export type RpsChallengeStatus = 'pending' | 'resolved' | 'declined' | 'cancelled';

export type RpsChallengeOutcome = '' | 'challenger_win' | 'opponent_win' | 'draw';

export type RpsChallengeSource = 'leaderboard' | 'club_3d';

export interface RpsChallengeDoc {
  challengeId: string;
  participants: [string, string];
  challengerUid: string;
  challengerName: string;
  opponentUid: string;
  opponentName: string;
  source: RpsChallengeSource;
  betGems: number;
  challengerMove: RpsMove;
  opponentMove: '' | RpsMove;
  status: RpsChallengeStatus;
  outcome: RpsChallengeOutcome;
  winnerUid: string;
  challengerSettled: boolean;
  opponentSettled: boolean;
  createdAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type AiFeatureKey =
  | 'aiChat'
  | 'aiSpeakingMock'
  | 'aiWriting'
  | 'aiAdaptiveStory'
  | 'aiListeningLab'
  | 'aiListeningTts'
  | 'aiVisualSnap'
  | 'aiTopicQuiz'
  | 'aiTranslate';

export interface AiFeatureSettingsDoc {
  configId: 'ai_features';
  masterEnabled: boolean;
  aiChat: boolean;
  aiSpeakingMock: boolean;
  aiWriting: boolean;
  aiAdaptiveStory: boolean;
  aiListeningLab: boolean;
  aiListeningTts: boolean;
  aiVisualSnap: boolean;
  aiTopicQuiz: boolean;
  aiTranslate: boolean;
  disabledNoticeVi: string;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: Timestamp | Date;
}


export interface RpsDuelTarget {
  opponentUid: string;
  opponentName: string;
  opponentGems?: number;
  source: RpsChallengeSource;
}

export type CaroQuizFilter = 'mixed' | 'A1' | 'A2';

export type CaroMatchStatus = 'pending' | 'active' | 'finished' | 'declined' | 'cancelled';

export type CaroMatchOutcome = '' | 'challenger_win' | 'opponent_win' | 'draw';

export type CaroMatchSource = 'leaderboard' | 'club_3d' | 'games';

export interface CaroQuizQuestion {
  id: string;
  levelId: 'A1' | 'A2';
  category: 'vocabulary' | 'grammar' | 'lesson';
  prompt: string;
  promptViHint?: string;
  speakTextEn?: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
  topicTitle: string;
}

export interface CaroMatchDoc {
  matchId: string;
  participants: [string, string];
  challengerUid: string;
  challengerName: string;
  opponentUid: string;
  opponentName: string;
  source: CaroMatchSource;
  betGems: number;
  quizFilter: CaroQuizFilter;
  board: string;
  turnUid: string;
  status: CaroMatchStatus;
  outcome: CaroMatchOutcome;
  winnerUid: string;
  winningLine: number[];
  moveCount: number;
  placedCount: number;
  lastMoveByUid: string;
  lastMoveIndex: number;
  lastAnsweredCorrect: boolean;
  lastQuestionSummary: string;
  challengerWrongCount: number;
  opponentWrongCount: number;
  challengerSettled: boolean;
  opponentSettled: boolean;
  createdAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface CaroDuelTarget {
  opponentUid: string;
  opponentName: string;
  opponentGems?: number;
  source: CaroMatchSource;
}

export type CaroEmotionId =
  | 'happy'
  | 'sad'
  | 'angry'
  | 'laugh'
  | 'shock'
  | 'clap'
  | 'think'
  | 'love';

export interface CaroChatMessageDoc {
  messageId: string;
  matchId: string;
  senderUid: string;
  senderName: string;
  kind: 'text' | 'emotion';
  text: string;
  emotionId: '' | CaroEmotionId;
  createdAtMs: number;
  createdAt?: Timestamp | Date;
}

export type PilotMarketListingStatus = 'active' | 'sold' | 'cancelled';

export interface PilotMarketListingDoc {
  listingId: string;
  sellerUid: string;
  sellerName: string;
  itemId: string;
  slot: 'helmet' | 'goggles' | 'suit' | 'scarf' | 'backpack' | 'companion' | 'aircraft';
  itemNameVi: string;
  rarity: 'rare' | 'epic' | 'legendary';
  originalPriceGems: number;
  askingPriceGems: number;
  status: PilotMarketListingStatus;
  buyerUid: string;
  buyerName: string;
  sellerClaimed: boolean;
  createdAtMs: number;
  soldAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type PilotProposalStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'cancelled'
  | 'married';

export interface PilotProposalDoc {
  proposalId: string;
  proposerUid: string;
  proposerName: string;
  proposerGender: 'male' | 'female';
  recipientUid: string;
  recipientName: string;
  recipientGender: 'male' | 'female';
  groomUid: string;
  groomName: string;
  brideUid: string;
  brideName: string;
  participantUids: [string, string];
  feeGems: number;
  message: string;
  status: PilotProposalStatus;
  marriageId: string;
  createdAtMs: number;
  respondedAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface PilotMarriageDoc {
  marriageId: string;
  proposalId: string;
  groomUid: string;
  groomName: string;
  brideUid: string;
  brideName: string;
  coupleUids: [string, string];
  weddingCostGems: number;
  status: 'married' | 'divorced';
  marriedAtMs: number;
  divorcedByUid?: string;
  divorcedByName?: string;
  divorceCostGems?: number;
  divorcedAtMs?: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface ProposalTarget {
  recipientUid: string;
  recipientName: string;
  recipientGender: 'male' | 'female';
}

export interface DirectMessagePeer {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  currentLevel?: LearnerCEFRLevel;
}

export interface DirectConversationDoc {
  conversationId: string;
  participantUids: [string, string];
  participantNames: Record<string, string>;
  participantAvatars: Record<string, string>;
  participantLevels: Record<string, LearnerCEFRLevel>;
  lastMessageText: string;
  lastMessageSenderUid: string;
  lastMessageAtMs: number;
  lastReadAtMs: Record<string, number>;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface DirectMessageDoc {
  messageId: string;
  conversationId: string;
  participantUids: [string, string];
  senderUid: string;
  senderName: string;
  text: string;
  createdAtMs: number;
  createdAt?: Timestamp | Date;
}

export interface FarmPlotDoc {
  plotIndex: number;
  levelId: LearnerCEFRLevel;
  seedCostGems: number;
  plantedAtMs: number;
}

export interface FarmTheftEventDoc {
  eventId: string;
  thiefUid: string;
  thiefName: string;
  plotIndex: number;
  levelId: LearnerCEFRLevel;
  fullRewardGems: number;
  thiefGainedGems: number;
  stealth: boolean;
  stolenAtMs: number;
}

export interface PilotFarmState {
  plots: FarmPlotDoc[];
  totalPlanted: number;
  totalHarvested: number;
  totalWitheredCleared: number;
  totalGemsSpent: number;
  totalGemsEarned: number;
  recentThefts: FarmTheftEventDoc[];
}

export interface PilotFarmDoc extends PilotFarmState {
  uid: string;
  updatedAt?: Timestamp | Date;
}

export type MountainPeakTier = 15 | 20 | 30;

export type MountainClimbStatus =
  | 'pending'
  | 'active'
  | 'summited'
  | 'declined'
  | 'cancelled'
  | 'timed_out';

export type MountainStageStatus = 'answering' | 'failed';

export interface MountainClimbQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
  levelId: string;
}

export interface MountainPilotSnapshot {
  gender: PilotGender;
  helmet: string;
  goggles: string;
  suit: string;
  scarf: string;
  backpack: string;
  companion: string;
}

export interface MountainClimbDoc {
  sessionId: string;
  participantUids: [string, string];
  hostUid: string;
  hostName: string;
  hostEquipped: MountainPilotSnapshot;
  partnerUid: string;
  partnerName: string;
  partnerEquipped: MountainPilotSnapshot;
  totalQuestions: MountainPeakTier;
  perQuestionGems: number;
  summitBonusGems: number;
  status: MountainClimbStatus;
  stageStatus: MountainStageStatus;
  currentStepIndex: number;
  rewardedStepsCount: number;
  hostAnswerIndex: number;
  partnerAnswerIndex: number;
  lastHostAnswerIndex: number;
  lastPartnerAnswerIndex: number;
  hostClaimedGems: number;
  partnerClaimedGems: number;
  attemptNumber: number;
  lastClearedStep: number;
  lastClearedAtMs: number;
  startedAtMs?: number;
  timedOutAtMs?: number;
  hostTimeoutSettled?: boolean;
  partnerTimeoutSettled?: boolean;
  questions: MountainClimbQuestion[];
  createdAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface MountainInviteTarget {
  partnerUid: string;
  partnerName: string;
  partnerEquipped?: Partial<LeaderboardPilotEquipped>;
}

export type EdenRelationshipType = 'married' | 'engaged';

export type EdenGardenStatus = 'pending' | 'active' | 'ended' | 'declined' | 'cancelled';

export interface EdenAvatarPos {
  x: number;
  z: number;
  rotY: number;
}

export interface EdenGardenDoc {
  sessionId: string;
  participantUids: [string, string];
  relationshipType: EdenRelationshipType;
  relationshipDocId: string;
  hostUid: string;
  hostName: string;
  hostEquipped: MountainPilotSnapshot;
  partnerUid: string;
  partnerName: string;
  partnerEquipped: MountainPilotSnapshot;
  status: EdenGardenStatus;
  durationMs: number;
  invitedAtMs: number;
  startedAtMs: number;
  endsAtMs: number;
  endedAtMs: number;
  hostPosition: EdenAvatarPos;
  partnerPosition: EdenAvatarPos;
  harvestedNodeIds: string[];
  hostPickedCount: number;
  partnerPickedCount: number;
  hostClaimedGems: number;
  partnerClaimedGems: number;
  createdAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type AppRoute =
  | 'dashboard'
  | 'pilot-hangar'
  | 'roadmap'
  | 'specialized'
  | 'toeic'
  | 'ielts'
  | 'ai-tutor'
  | 'ai-writing'
  | 'ai-story'
  | 'ai-listening'
  | 'ai-visual'
  | 'ai-vocab-quiz'
  | 'english-club'
  | 'private-clubs'
  | 'sunflower-farm'
  | 'mountain-climb'
  | 'eden-garden'
  | 'dice-quiz'
  | 'aviation-adventure'
  | 'junior-pilot'
  | 'vocabulary'
  | 'ipa-chart'
  | 'patterns'
  | 'dialogues'
  | 'reading'
  | 'stories'
  | 'games'
  | 'practice'
  | 'quizzes'
  | 'saved'
  | 'progress'
  | 'leaderboard'
  | 'feedback'
  | 'account'
  | 'lesson'
  | 'admin';

export type LessonTab = 'vocabulary' | 'patterns' | 'grammar' | 'quiz';

export type SystemAnnouncementPriority = 'info' | 'important' | 'event';

export type SystemAnnouncementDisplayMode = 'every_login' | 'once';

export interface SystemAnnouncementDoc {
  announcementId: string;
  title: string;
  content: string;
  priority: SystemAnnouncementPriority;
  displayMode: SystemAnnouncementDisplayMode;
  isActive: boolean;
  targetRoute: string;
  ctaLabel: string;
  createdByUid: string;
  createdByName: string;
  createdAtMs: number;
  updatedAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type PrivateClubRole = 'leader' | 'deputy' | 'member';

export interface PrivateClubDoc {
  clubId: string;
  name: string;
  description: string;
  inviteCode: string;
  leaderUid: string;
  leaderName: string;
  deputyUids: string[];
  memberUids: string[];
  maxMembers: number;
  lastJoinProof?: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface PrivateClubCodeDoc {
  code: string;
  clubId: string;
  clubName: string;
  leaderUid: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type PrivateClubInvitationStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface PrivateClubInvitationDoc {
  invitationId: string;
  clubId: string;
  clubName: string;
  inviteCode: string;
  inviterUid: string;
  inviterName: string;
  inviterRole: 'leader' | 'deputy';
  inviteeUid: string;
  inviteeName: string;
  message: string;
  status: PrivateClubInvitationStatus;
  createdAtMs: number;
  respondedAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type PrivateClubAnnouncementPriority = 'normal' | 'important';

export interface PrivateClubAnnouncementDoc {
  announcementId: string;
  clubId: string;
  title: string;
  content: string;
  priority: PrivateClubAnnouncementPriority;
  pinned: boolean;
  authorUid: string;
  authorName: string;
  authorRole: 'leader' | 'deputy';
  createdAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type ClubVocabDuelLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'MIX';

export type ClubVocabDuelStatus =
  | 'pending'
  | 'active'
  | 'finished'
  | 'declined'
  | 'cancelled';

export type ClubVocabDuelFinishReason =
  | ''
  | 'finished_first'
  | 'time_up'
  | 'forfeit'
  | 'draw';

export interface ClubVocabDuelQuestion {
  id: string;
  word: string;
  ipa: string;
  levelId: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export interface ClubVocabDuelDoc {
  duelId: string;
  clubId: string;
  clubName: string;
  challengerUid: string;
  challengerName: string;
  opponentUid: string;
  opponentName: string;
  participantUids: [string, string];
  stakeGems: number;
  levelId: ClubVocabDuelLevel;
  targetCorrect: number;
  durationSeconds: number;
  status: ClubVocabDuelStatus;
  questions: ClubVocabDuelQuestion[];
  challengerScore: number;
  challengerWrong: number;
  challengerStreak: number;
  challengerAnswered: number;
  challengerFinishedAtMs: number;
  opponentScore: number;
  opponentWrong: number;
  opponentStreak: number;
  opponentAnswered: number;
  opponentFinishedAtMs: number;
  countdownStartMs: number;
  raceStartMs: number;
  raceEndMs: number;
  winnerUid: string;
  finishReason: ClubVocabDuelFinishReason;
  challengerSettled: boolean;
  opponentSettled: boolean;
  createdAtMs: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type JuniorPilotAvatarId =
  | 'bear'
  | 'cat'
  | 'dog'
  | 'fox'
  | 'bunny'
  | 'astronaut';

export type JuniorPilotPlaneColor =
  | 'orange'
  | 'sky'
  | 'emerald'
  | 'violet'
  | 'rose'
  | 'gold';

export interface JuniorPilotProfileDoc {
  uid: string;
  kidName: string;
  avatarId: JuniorPilotAvatarId;
  planeColor: JuniorPilotPlaneColor;
  stars: number;
  unlockedWordIds: string[];
  quizCorrectCount: number;
  spellCompletedCount: number;
  bestStreak: number;
  isPublic: boolean;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

