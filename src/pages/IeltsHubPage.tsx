import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Gem,
  GraduationCap,
  Headphones,
  Layers,
  MessageSquareQuote,
  Mic,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  AnimatedTabPanel,
  TabActiveIndicator,
  useTabDirection,
} from '../components/MotionTabTransition';
import { useApp } from '../context/AppContext';
import {
  IELTS_BAND_UPGRADES,
  IELTS_CATEGORIES,
  IELTS_READING_DRILLS,
  IELTS_SPEAKING_PROMPTS,
  IELTS_TOPICS,
  LESSONS_IELTS,
  type IeltsCategoryId,
  type IeltsReadingDrill,
} from '../data';
import { LEVEL_BANNERS } from '../data/levels';
import { getLessonGemReward } from '../data/pilotGearCatalog';
import type { LessonDoc, LessonTab, VocabularyItem } from '../types';
import { getLocalDateString, shuffleArray } from '../utils/helpers';
import { speakEnglish, type SpeechAccent } from '../utils/speech';

interface IeltsHubPageProps {
  onOpenLesson: (lessonId: string, tab?: LessonTab) => void;
}

type IeltsWorkspaceTab = 'topics' | 'reading' | 'writing' | 'speaking' | 'listening';

interface ListeningQuestion {
  id: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  topicLabel: string;
  exampleEn: string;
  exampleVi: string;
  correctMeaning: string;
  options: string[];
  correctIndex: number;
}

const CATEGORY_MAP = new Map(IELTS_CATEGORIES.map((c) => [c.id, c]));

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function IeltsHubPage({ onOpenLesson }: IeltsHubPageProps) {
  const {
    profile,
    lessons,
    progressMap,
    vocabMap,
    toggleVocabState,
    awardBonusGems,
    triggerGemFlight,
    recordStudyActivity,
    addToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<IeltsWorkspaceTab>('topics');
  const tabDirection = useTabDirection(activeTab, [
    'topics',
    'reading',
    'writing',
    'speaking',
    'listening',
  ] as const);
  const [accent, setAccent] = useState<SpeechAccent>('en-GB');
  const [bannerFailed, setBannerFailed] = useState(false);

  // Topics & Writing shared category filter
  const [selectedCategory, setSelectedCategory] = useState<'all' | IeltsCategoryId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [topicSearch, setTopicSearch] = useState('');
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [savingVocabId, setSavingVocabId] = useState<string | null>(null);

  // Writing Upgrade state
  const [writingTaskFilter, setWritingTaskFilter] = useState<'all' | 'Task 1' | 'Task 2'>('all');
  const [writingSearch, setWritingSearch] = useState('');
  const [writingHideBand8, setWritingHideBand8] = useState(false);
  const [writingRevealedIds, setWritingRevealedIds] = useState<Record<string, boolean>>({});

  // Reading TFNG / Inference state
  const [readingCategory, setReadingCategory] = useState<'all' | IeltsCategoryId>('all');
  const [readingQuestions, setReadingQuestions] = useState<IeltsReadingDrill[]>(() =>
    shuffleArray(IELTS_READING_DRILLS).slice(0, 10)
  );
  const [readingIndex, setReadingIndex] = useState(0);
  const [readingSelected, setReadingSelected] = useState<number | null>(null);
  const [readingCorrectCount, setReadingCorrectCount] = useState(0);
  const [readingFinished, setReadingFinished] = useState(false);
  const [readingAwardedGems, setReadingAwardedGems] = useState(0);

  // Speaking Simulator state
  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    IELTS_SPEAKING_PROMPTS[0]?.id ?? 'isp_01'
  );
  const [showSampleAnswer, setShowSampleAnswer] = useState(false);
  const [timerMode, setTimerMode] = useState<'idle' | 'prep' | 'talk'>('idle');
  const [timerSeconds, setTimerSeconds] = useState(60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [claimedSpeakingToday, setClaimedSpeakingToday] = useState<Record<string, boolean>>({});

  // Listening state
  const [listeningScope, setListeningScope] = useState<string>('all');
  const [listeningSlow, setListeningSlow] = useState(false);
  const [listeningIndex, setListeningIndex] = useState(0);
  const [listeningSelected, setListeningSelected] = useState<number | null>(null);
  const [listeningCorrectCount, setListeningCorrectCount] = useState(0);
  const [listeningFinished, setListeningFinished] = useState(false);
  const [listeningAwardedGems, setListeningAwardedGems] = useState(0);
  const [listeningSeed, setListeningSeed] = useState(1);

  // Hydrate today's claimed speaking rewards from localStorage
  const speakingStorageKey = useMemo(
    () => `ielts_speaking_claimed_${profile?.uid ?? 'guest'}_${getLocalDateString()}`,
    [profile?.uid]
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(speakingStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        if (parsed && typeof parsed === 'object') {
          setClaimedSpeakingToday(parsed);
          return;
        }
      }
      setClaimedSpeakingToday({});
    } catch {
      setClaimedSpeakingToday({});
    }
  }, [speakingStorageKey]);

  // Countdown tick for Speaking Prep (1m) / Talk (2m)
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const ieltsLessons = useMemo<LessonDoc[]>(() => {
    const fromContext = lessons.filter((l) => l.levelId === 'IELTS');
    const source = fromContext.length >= LESSONS_IELTS.length ? fromContext : LESSONS_IELTS;
    return [...source].sort((a, b) => a.order - b.order);
  }, [lessons]);

  const lessonById = useMemo(
    () => new Map(ieltsLessons.map((l) => [l.lessonId, l])),
    [ieltsLessons]
  );

  // Aggregate IELTS progress & Gem calculations across all 24 topics (288 words)
  const ieltsStats = useMemo(() => {
    let completedLessons = 0;
    let totalVocab = 0;
    let learnedVocab = 0;
    let totalLessonGemsAvailable = 0;
    let earnedFromIeltsLessons = 0;

    ieltsLessons.forEach((lesson) => {
      const reward = getLessonGemReward(lesson);
      totalLessonGemsAvailable += reward + lesson.vocabulary.length * 3;
      totalVocab += lesson.vocabulary.length;

      const prog = progressMap[lesson.lessonId];
      if (prog?.lessonCompleted) {
        completedLessons += 1;
        earnedFromIeltsLessons += reward;
      }

      lesson.vocabulary.forEach((v) => {
        if (vocabMap[v.id]?.isLearned) {
          learnedVocab += 1;
          earnedFromIeltsLessons += 3;
        }
      });
    });

    const overallPct =
      totalVocab > 0
        ? Math.round(
            ((completedLessons / Math.max(1, ieltsLessons.length)) * 0.5 +
              (learnedVocab / totalVocab) * 0.5) *
              100
          )
        : 0;

    return {
      completedLessons,
      totalLessons: ieltsLessons.length,
      learnedVocab,
      totalVocab,
      totalLessonGemsAvailable,
      earnedFromIeltsLessons,
      overallPct,
    };
  }, [ieltsLessons, progressMap, vocabMap]);

  const filteredTopics = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    return IELTS_TOPICS.filter((topic) => {
      if (selectedCategory !== 'all' && topic.categoryId !== selectedCategory) return false;
      const done = Boolean(progressMap[topic.lessonId]?.lessonCompleted);
      if (statusFilter === 'done' && !done) return false;
      if (statusFilter === 'todo' && done) return false;
      if (!q) return true;
      const lesson = lessonById.get(topic.lessonId);
      const matchesTopic =
        topic.code.toLowerCase().includes(q) ||
        topic.titleVi.toLowerCase().includes(q) ||
        topic.titleEn.toLowerCase().includes(q) ||
        topic.summaryVi.toLowerCase().includes(q);
      const matchesVocab = lesson?.vocabulary.some(
        (v) => v.word.toLowerCase().includes(q) || v.meaningVi.toLowerCase().includes(q)
      );
      return matchesTopic || Boolean(matchesVocab);
    });
  }, [selectedCategory, statusFilter, topicSearch, progressMap, lessonById]);

  const filteredUpgrades = useMemo(() => {
    const q = writingSearch.trim().toLowerCase();
    return IELTS_BAND_UPGRADES.filter((item) => {
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (writingTaskFilter !== 'all' && item.taskType !== writingTaskFilter) return false;
      if (!q) return true;
      return (
        item.meaningVi.toLowerCase().includes(q) ||
        item.band55.toLowerCase().includes(q) ||
        item.band80.toLowerCase().includes(q) ||
        item.collocations.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [selectedCategory, writingTaskFilter, writingSearch]);

  const activeSpeakingPrompt = useMemo(
    () =>
      IELTS_SPEAKING_PROMPTS.find((p) => p.id === selectedPromptId) ?? IELTS_SPEAKING_PROMPTS[0],
    [selectedPromptId]
  );

  // Listening Question Pool across 288 IELTS words
  const listeningQuestions = useMemo<ListeningQuestion[]>(() => {
    void listeningSeed;
    const allPool: Array<{
      vocab: VocabularyItem;
      topicLabel: string;
      categoryId: IeltsCategoryId;
      lessonId: string;
    }> = [];

    IELTS_TOPICS.forEach((topic) => {
      const lesson = lessonById.get(topic.lessonId);
      if (!lesson) return;
      lesson.vocabulary.forEach((vocab) => {
        allPool.push({
          vocab,
          topicLabel: `${topic.code}. ${topic.titleVi}`,
          categoryId: topic.categoryId,
          lessonId: topic.lessonId,
        });
      });
    });

    let scopedPool = allPool;
    if (listeningScope.startsWith('cat:')) {
      const catId = listeningScope.slice(4);
      scopedPool = allPool.filter((entry) => entry.categoryId === catId);
    } else if (listeningScope.startsWith('topic:')) {
      const lsnId = listeningScope.slice(6);
      scopedPool = allPool.filter((entry) => entry.lessonId === lsnId);
    }

    const picked = shuffleArray(scopedPool).slice(0, 10);

    return picked.map((entry, idx) => {
      const distractors = shuffleArray(
        allPool
          .filter(
            (other) =>
              other.vocab.id !== entry.vocab.id &&
              other.vocab.meaningVi !== entry.vocab.meaningVi
          )
          .map((other) => other.vocab.meaningVi)
      ).slice(0, 3);
      const options = shuffleArray([entry.vocab.meaningVi, ...distractors]);
      return {
        id: `ielts_listen_${idx}_${entry.vocab.id}`,
        word: entry.vocab.word,
        ipa: entry.vocab.ipa,
        partOfSpeech: entry.vocab.partOfSpeech,
        topicLabel: entry.topicLabel,
        exampleEn: entry.vocab.exampleEn,
        exampleVi: entry.vocab.exampleVi,
        correctMeaning: entry.vocab.meaningVi,
        options,
        correctIndex: options.indexOf(entry.vocab.meaningVi),
      };
    });
  }, [lessonById, listeningScope, listeningSeed]);

  const handleToggleQuickVocab = async (lesson: LessonDoc, vocab: VocabularyItem) => {
    setSavingVocabId(vocab.id);
    try {
      const alreadyLearned = Boolean(vocabMap[vocab.id]?.isLearned);
      await toggleVocabState(lesson, vocab, { isLearned: !alreadyLearned });
    } catch {
      addToast('error', 'Không thể cập nhật trạng thái từ vựng lúc này.');
    } finally {
      setSavingVocabId(null);
    }
  };

  // Reading handlers
  const startReadingRound = useCallback((cat: 'all' | IeltsCategoryId) => {
    const source =
      cat === 'all'
        ? IELTS_READING_DRILLS
        : IELTS_READING_DRILLS.filter((q) => q.categoryId === cat);
    const count = Math.min(10, source.length);
    setReadingCategory(cat);
    setReadingQuestions(shuffleArray(source).slice(0, count));
    setReadingIndex(0);
    setReadingSelected(null);
    setReadingCorrectCount(0);
    setReadingFinished(false);
    setReadingAwardedGems(0);
  }, []);

  const handleSelectReading = (optionIdx: number) => {
    if (readingSelected !== null) return;
    const current = readingQuestions[readingIndex];
    if (!current) return;
    setReadingSelected(optionIdx);
    if (optionIdx === current.correctIndex) {
      setReadingCorrectCount((c) => c + 1);
    }
    recordStudyActivity();
  };

  const handleNextReading = () => {
    if (readingIndex + 1 < readingQuestions.length) {
      setReadingIndex((i) => i + 1);
      setReadingSelected(null);
      return;
    }
    setReadingFinished(true);
    const total = Math.max(1, readingQuestions.length);
    const accuracy = Math.round((readingCorrectCount / total) * 100);
    if (accuracy >= 60) {
      const reward = accuracy === 100 ? 30 : accuracy >= 80 ? 22 : 15;
      const rewardExp = accuracy === 100 ? 60 : accuracy >= 80 ? 45 : 30;
      setReadingAwardedGems(reward);
      awardBonusGems(reward, `Hoàn thành luyện Reading IELTS (${accuracy}%)`, rewardExp);
      triggerGemFlight({
        amount: reward,
        lessonCompleted: accuracy >= 80,
        label: 'Thưởng IELTS Reading',
      });
    } else {
      setReadingAwardedGems(0);
    }
  };

  // Speaking handlers
  const handleSelectSpeakingPrompt = (promptId: string) => {
    setSelectedPromptId(promptId);
    setShowSampleAnswer(false);
    setTimerRunning(false);
    setTimerMode('idle');
    setTimerSeconds(60);
  };

  const startSpeakingTimer = (mode: 'prep' | 'talk') => {
    setTimerMode(mode);
    setTimerSeconds(mode === 'prep' ? 60 : 120);
    setTimerRunning(true);
    recordStudyActivity();
  };

  const handleCompleteSpeakingPrompt = () => {
    if (!activeSpeakingPrompt) return;
    if (claimedSpeakingToday[activeSpeakingPrompt.id]) {
      addToast('info', 'Bạn đã nhận +10 Ngọc cho chủ đề Speaking này hôm nay rồi!');
      return;
    }
    const nextClaimed = { ...claimedSpeakingToday, [activeSpeakingPrompt.id]: true };
    setClaimedSpeakingToday(nextClaimed);
    try {
      window.localStorage.setItem(speakingStorageKey, JSON.stringify(nextClaimed));
    } catch {
      // Ignore storage quota errors
    }
    awardBonusGems(10, `Hoàn thành luyện nói IELTS: ${activeSpeakingPrompt.categoryVi}`, 35);
    triggerGemFlight({
      amount: 10,
      lessonCompleted: false,
      label: 'Thưởng IELTS Speaking',
    });
    recordStudyActivity();
  };

  // Listening handlers
  const restartListeningRound = useCallback((nextScope: string) => {
    setListeningScope(nextScope);
    setListeningSeed((s) => s + 1);
    setListeningIndex(0);
    setListeningSelected(null);
    setListeningCorrectCount(0);
    setListeningFinished(false);
    setListeningAwardedGems(0);
  }, []);

  const handleSelectListening = (optionIdx: number) => {
    if (listeningSelected !== null) return;
    const current = listeningQuestions[listeningIndex];
    if (!current) return;
    setListeningSelected(optionIdx);
    if (optionIdx === current.correctIndex) {
      setListeningCorrectCount((c) => c + 1);
    }
    recordStudyActivity();
  };

  const handleNextListening = () => {
    if (listeningIndex + 1 < listeningQuestions.length) {
      setListeningIndex((i) => i + 1);
      setListeningSelected(null);
      return;
    }
    setListeningFinished(true);
    const total = Math.max(1, listeningQuestions.length);
    const accuracy = Math.round((listeningCorrectCount / total) * 100);
    if (accuracy >= 60) {
      const reward = accuracy === 100 ? 25 : accuracy >= 80 ? 20 : 15;
      const rewardExp = accuracy === 100 ? 55 : accuracy >= 80 ? 40 : 30;
      setListeningAwardedGems(reward);
      awardBonusGems(reward, `Hoàn thành luyện nghe từ vựng IELTS (${accuracy}%)`, rewardExp);
      triggerGemFlight({
        amount: reward,
        lessonCompleted: accuracy >= 80,
        label: 'Thưởng Nghe IELTS',
      });
    } else {
      setListeningAwardedGems(0);
    }
  };

  const currentReading = readingQuestions[readingIndex];
  const currentListening = listeningQuestions[listeningIndex];
  const bannerUrl = LEVEL_BANNERS.IELTS;

  return (
    <div className="space-y-6">
      {/* IELTS Academic Cockpit Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-700/80 bg-gradient-to-br from-[#07111F] via-[#0D1F38] to-[#132B4D] text-white">
        {!bannerFailed && bannerUrl && (
          <img
            src={bannerUrl}
            alt="IELTS Academic Cockpit Banner"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-30"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#07111F]/95 via-[#0B1D36]/88 to-[#102646]/78"
          aria-hidden="true"
        />

        <div className="relative z-10 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF8524]">
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>LUYỆN THI IELTS ACADEMIC · 24 CHỦ ĐỀ BAND 7.0 – 8.5</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              Chinh phục 4 Kỹ năng IELTS Học thuật & Tích lũy Ngọc kiến thức
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Hệ thống toàn diện 24 chuyên đề với{' '}
              <span className="font-semibold text-white tabular-nums">{ieltsStats.totalVocab}</span>{' '}
              từ vựng Band 7.0–8.5, bài đọc True / False / Not Given, nâng cấp câu Writing Task 1–2
              từ Band 5.5 lên 8.0+, phòng luyện Speaking bấm giờ Part 1–3 và luyện nghe học thuật.
            </p>

            {/* Accent selector & Gem earning summary */}
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-300">
              <div className="inline-flex items-center gap-1.5 text-amber-300 font-semibold tabular-nums">
                <Gem className="w-3.5 h-3.5 shrink-0" />
                <span>+3 Ngọc/từ thuộc · +101 Ngọc/bài thi · +15–30 Ngọc/phiên Reading</span>
              </div>

              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-900/80 border border-slate-700">
                <button
                  type="button"
                  onClick={() => setAccent('en-GB')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    accent === 'en-GB'
                      ? 'bg-[#FF6B00] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Giọng Anh (UK)
                </button>
                <button
                  type="button"
                  onClick={() => setAccent('en-US')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    accent === 'en-US'
                      ? 'bg-[#FF6B00] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Giọng Mỹ (US)
                </button>
              </div>
            </div>
          </div>

          {/* 3 Compact Live Stats */}
          <div className="grid grid-cols-3 gap-3 shrink-0 lg:w-[390px]">
            <div className="rounded-xl bg-slate-900/75 border border-slate-700/80 p-3.5">
              <div className="text-[11px] font-medium text-slate-400">Chủ đề đã xong</div>
              <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                {ieltsStats.completedLessons}/{ieltsStats.totalLessons}
              </div>
              <div className="text-[11px] text-emerald-400 mt-0.5 tabular-nums">
                {ieltsStats.overallPct}% tiến độ
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/75 border border-slate-700/80 p-3.5">
              <div className="text-[11px] font-medium text-slate-400">Từ IELTS đã thuộc</div>
              <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                {ieltsStats.learnedVocab}/{ieltsStats.totalVocab}
              </div>
              <div className="text-[11px] text-sky-300 mt-0.5">+3 Ngọc / từ</div>
            </div>

            <div className="rounded-xl bg-slate-900/75 border border-amber-500/35 p-3.5">
              <div className="text-[11px] font-medium text-amber-200/80">Ngọc từ IELTS</div>
              <div className="text-xl font-extrabold text-amber-300 mt-1 tabular-nums">
                {ieltsStats.earnedFromIeltsLessons.toLocaleString('vi-VN')}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                /{ieltsStats.totalLessonGemsAvailable.toLocaleString('vi-VN')}+ Ngọc
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl"
          role="tablist"
          aria-label="Phân khu luyện thi IELTS"
        >
          {[
            { id: 'topics' as const, label: '24 Chủ đề Academic', icon: Layers },
            { id: 'reading' as const, label: 'Reading TFNG (+Ngọc)', icon: BookOpenCheck },
            { id: 'writing' as const, label: 'Writing Band 8.0+', icon: PenTool },
            { id: 'speaking' as const, label: 'Speaking Part 1–3', icon: Mic },
            { id: 'listening' as const, label: 'Luyện nghe 288 từ (+Ngọc)', icon: Headphones },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[#D94E00] dark:text-[#FF8524]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <TabActiveIndicator
                    layoutId="ielts-workspace-active-tab"
                    className="absolute inset-0 rounded-lg bg-white dark:bg-slate-900 shadow-xs ring-1 ring-[#FF6B00]/30"
                  />
                )}
                <Icon className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10">{tab.label}</span>
              </motion.button>
            );
          })}
        </div>

        {(activeTab === 'topics' || activeTab === 'writing') && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {activeTab === 'topics' && (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl">
                {[
                  { id: 'all' as const, label: 'Tất cả' },
                  { id: 'todo' as const, label: 'Chưa xong' },
                  { id: 'done' as const, label: 'Đã xong' },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === st.id
                        ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'writing' && (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl">
                {(['all', 'Task 1', 'Task 2'] as const).map((tk) => (
                  <button
                    key={tk}
                    type="button"
                    onClick={() => setWritingTaskFilter(tk)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      writingTaskFilter === tk
                        ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tk === 'all' ? 'Tất cả Task' : tk}
                  </button>
                ))}
              </div>
            )}

            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={activeTab === 'topics' ? topicSearch : writingSearch}
                onChange={(e) =>
                  activeTab === 'topics'
                    ? setTopicSearch(e.target.value)
                    : setWritingSearch(e.target.value)
                }
                placeholder={
                  activeTab === 'topics'
                    ? 'Tìm chủ đề 1..24 hoặc từ vựng...'
                    : 'Tìm collocation hoặc ý tưởng Writing...'
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              />
            </div>
          </div>
        )}
      </div>

      {/* 6 Thematic Category Filter Strip (shared by Topics & Writing) */}
      {(activeTab === 'topics' || activeTab === 'writing') && (
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#FF6B00] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Tất cả 24 chủ đề
            </button>
            {IELTS_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#FF6B00] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className="font-mono opacity-80 mr-1">{cat.rangeLabel}</span>
                  {cat.titleVi}
                </button>
              );
            })}
          </div>
          {activeTab === 'topics' && (
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Đang hiển thị{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {filteredTopics.length}
              </span>{' '}
              / 24 chủ đề IELTS ({filteredTopics.reduce((s, t) => s + t.wordCount, 0)} từ vựng học
              thuật)
            </div>
          )}
        </div>
      )}

      <AnimatedTabPanel activeKey={activeTab} direction={tabDirection} className="space-y-6">
      {/* ================================================================= */}
      {/* TAB 1: 24 CHỦ ĐỀ IELTS ACADEMIC (1 – 24)                          */}
      {/* ================================================================= */}
      {activeTab === 'topics' &&
        (filteredTopics.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Không tìm thấy chủ đề hoặc từ vựng IELTS nào phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {filteredTopics.map((topic) => {
              const lesson = lessonById.get(topic.lessonId);
              if (!lesson) return null;

              const prog = progressMap[lesson.lessonId];
              const isCompleted = Boolean(prog?.lessonCompleted);
              const bestScore = prog?.quizBestScore ?? 0;
              const learnedCount = lesson.vocabulary.filter((v) => vocabMap[v.id]?.isLearned).length;
              const totalWords = lesson.vocabulary.length;
              const vocabPct = totalWords > 0 ? Math.round((learnedCount / totalWords) * 100) : 0;
              const lessonGemReward = getLessonGemReward(lesson);
              const isExpanded = Boolean(expandedTopics[topic.id]);
              const visibleVocab = isExpanded ? lesson.vocabulary : lesson.vocabulary.slice(0, 4);
              const catMeta = CATEGORY_MAP.get(topic.categoryId);

              return (
                <article
                  key={topic.id}
                  className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                            {topic.code}
                          </span>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-medium text-slate-500 dark:text-slate-400">
                            {catMeta?.titleVi}
                          </span>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-semibold text-sky-600 dark:text-sky-400">
                            {topic.bandRange}
                          </span>
                          {isCompleted && (
                            <>
                              <span className="text-slate-400" aria-hidden="true">
                                ·
                              </span>
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Đạt {bestScore}%
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                          {topic.code}. {topic.titleVi}{' '}
                          <span className="font-semibold text-slate-500 dark:text-slate-400">
                            ({topic.titleEn})
                          </span>
                        </h3>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                          <Gem className="w-3.5 h-3.5" />
                          <span>+{lessonGemReward} Ngọc</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {totalWords} từ · {lesson.quiz.length} câu thi
                        </div>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {topic.summaryVi}
                    </p>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        Chiến lược IELTS:{' '}
                      </span>
                      {topic.examTipVi}
                    </div>

                    {/* Vocabulary Preview + Expand to all 12 words */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Từ vựng học thuật (nghe & đánh dấu +3 Ngọc)
                        </span>
                        <span className="font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                          {learnedCount}/{totalWords} từ ({vocabPct}%)
                        </span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#FF6B00] to-amber-400 transition-all duration-300"
                          style={{ width: `${vocabPct}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {visibleVocab.map((vocab) => {
                          const isLearned = Boolean(vocabMap[vocab.id]?.isLearned);
                          return (
                            <div
                              key={vocab.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                                isLearned
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                                  : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {vocab.word}{' '}
                                  <span className="font-mono font-normal text-[11px] text-slate-500 dark:text-slate-400">
                                    {vocab.ipa}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                                  {vocab.meaningVi}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => speakEnglish(vocab.word, { accent })}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#FF6B00] hover:bg-white dark:hover:bg-slate-800 transition-colors"
                                  aria-label={`Nghe phát âm ${vocab.word}`}
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={savingVocabId === vocab.id}
                                  onClick={() => void handleToggleQuickVocab(lesson, vocab)}
                                  className={`p-1.5 rounded-lg transition-colors ${
                                    isLearned
                                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-100/80 dark:bg-emerald-900/40'
                                      : 'text-slate-400 hover:text-emerald-600 hover:bg-white dark:hover:bg-slate-800'
                                  }`}
                                  title={
                                    isLearned ? 'Đã thuộc từ này' : 'Đánh dấu đã thuộc (+3 Ngọc)'
                                  }
                                  aria-label={`Đánh dấu đã thuộc ${vocab.word}`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {totalWords > 4 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTopics((prev) => ({
                              ...prev,
                              [topic.id]: !prev[topic.id],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] hover:underline pt-1"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>Thu gọn danh sách từ</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>
                                Xem nhanh toàn bộ {totalWords} từ vựng chủ đề {topic.code}
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onOpenLesson(lesson.lessonId, 'vocabulary')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Học chi tiết ({totalWords} từ)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenLesson(lesson.lessonId, 'patterns')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-[#FF6B00]/50 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageSquareQuote className="w-3.5 h-3.5" />
                      <span>Mẫu câu & Ngữ pháp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenLesson(lesson.lessonId, 'quiz')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ml-auto"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>{isCompleted ? 'Thi lại (15 câu)' : 'Thi lấy Ngọc'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ))}

      {/* ================================================================= */}
      {/* TAB 2: READING TFNG & INFERENCE (+NGỌC)                           */}
      {/* ================================================================= */}
      {activeTab === 'reading' && (
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Luyện IELTS Academic Reading (True / False / Not Given & Inference)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Phân biệt bẫy FALSE (trái ngược) và NOT GIVEN (không nhắc tới). Đạt ≥60% nhận
                +15 đến +30 Ngọc!
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={readingCategory}
                onChange={(e) => startReadingRound(e.target.value as 'all' | IeltsCategoryId)}
                aria-label="Chọn nhóm chủ đề luyện Reading IELTS"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              >
                <option value="all">Trộn tất cả 6 nhóm chủ đề (10 câu)</option>
                {IELTS_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.rangeLabel} · {c.titleVi}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => startReadingRound(readingCategory)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đề mới</span>
              </button>
            </div>
          </div>

          {readingFinished ? (
            <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-6 sm:p-8 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Award className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  Hoàn thành phiên luyện IELTS Reading!
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                  Bạn trả lời chính xác{' '}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {readingCorrectCount}/{readingQuestions.length}
                  </span>{' '}
                  câu ({Math.round((readingCorrectCount / Math.max(1, readingQuestions.length)) * 100)}
                  %)
                </p>
              </div>

              {readingAwardedGems > 0 ? (
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-sm font-bold tabular-nums">
                  <Gem className="w-4 h-4" />
                  <span>Đã cộng +{readingAwardedGems} Ngọc vào tài khoản của bạn!</span>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hãy đạt từ 60% trở lên để mở khóa phần thưởng +15 đến +30 Ngọc nhé!
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => startReadingRound(readingCategory)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Luyện bộ bài đọc mới</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('topics')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00] whitespace-nowrap shrink-0"
                >
                  <span>Về danh sách 24 chủ đề</span>
                </button>
              </div>
            </div>
          ) : (
            currentReading && (
              <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#D94E00] dark:text-[#FF8524]">
                      {currentReading.categoryVi}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-sky-600 dark:text-sky-400">
                      {currentReading.skillType}
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums">
                    Câu {readingIndex + 1}/{readingQuestions.length} · Đúng {readingCorrectCount}
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#FF6B00] transition-all duration-300"
                    style={{
                      width: `${Math.round(((readingIndex + (readingSelected !== null ? 1 : 0)) / Math.max(1, readingQuestions.length)) * 100)}%`,
                    }}
                  />
                </div>

                {/* Passage */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {currentReading.passageTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglish(currentReading.passage, { accent, rate: 0.94 })}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] hover:underline whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Nghe đoạn đọc</span>
                    </button>
                  </div>
                  <p className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-relaxed">
                    {currentReading.passage}
                  </p>
                </div>

                <p className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {currentReading.statement}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentReading.options.map((option, idx) => {
                    const isAnswered = readingSelected !== null;
                    const isCorrect = idx === currentReading.correctIndex;
                    const isPicked = idx === readingSelected;

                    let btnStyle =
                      'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-[#FF6B00] text-slate-800 dark:text-slate-100';
                    if (isAnswered) {
                      if (isCorrect) {
                        btnStyle =
                          'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                      } else if (isPicked) {
                        btnStyle =
                          'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                      } else {
                        btnStyle =
                          'border-slate-200/60 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-slate-400';
                      }
                    }

                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={isAnswered}
                        onClick={() => handleSelectReading(idx)}
                        className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-left text-sm font-semibold transition-colors ${btnStyle}`}
                      >
                        <span>
                          <span className="font-mono text-xs opacity-70 mr-2">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          {option}
                        </span>
                        {isAnswered && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        )}
                        {isAnswered && isPicked && !isCorrect && (
                          <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {readingSelected !== null && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Bằng chứng từ bài đọc
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {currentReading.explanationVi}
                      </p>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleNextReading}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>
                          {readingIndex + 1 < readingQuestions.length
                            ? 'Câu tiếp theo'
                            : 'Xem kết quả & Nhận Ngọc'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: WRITING BAND 8.0+ UPGRADE                                  */}
      {/* ================================================================= */}
      {activeTab === 'writing' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                24 Mẫu Nâng cấp Diễn đạt Writing (Band 5.5 → Band 8.0+)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chuyển cách diễn đạt phổ thông sang collocation học thuật chuẩn Task 1 & Task 2.
                Bật chế độ tự kiểm tra để tập viết lại câu trước khi xem gợi ý.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setWritingHideBand8((prev) => !prev);
                setWritingRevealedIds({});
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                writingHideBand8
                  ? 'bg-[#FF6B00] text-white'
                  : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#FF6B00]/50'
              }`}
            >
              {writingHideBand8 ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>
                {writingHideBand8 ? 'Hiện toàn bộ câu Band 8.0+' : 'Tự kiểm tra (Ẩn câu Band 8.0+)'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredUpgrades.map((item) => {
              const catMeta = CATEGORY_MAP.get(item.categoryId);
              const isRevealed = !writingHideBand8 || Boolean(writingRevealedIds[item.id]);

              return (
                <article
                  key={item.id}
                  className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-[#D94E00] dark:text-[#FF8524]">
                          {item.taskType}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          {catMeta ? `${catMeta.rangeLabel} · ${catMeta.titleVi}` : 'IELTS Writing'}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                        {item.meaningVi}
                      </h4>
                    </div>

                    {writingHideBand8 && (
                      <button
                        type="button"
                        onClick={() =>
                          setWritingRevealedIds((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00] whitespace-nowrap shrink-0"
                      >
                        {isRevealed ? 'Ẩn' : 'Xem nâng cấp'}
                      </button>
                    )}
                  </div>

                  {/* Band 5.5 vs Band 8.0 comparison */}
                  <div className="space-y-2">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Diễn đạt cơ bản (Band 5.5)
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        {item.band55}
                      </p>
                    </div>

                    <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Nâng cấp học thuật (Band 8.0+)
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                          {isRevealed ? item.band80 : '• • • Hãy tự diễn đạt lại theo collocation gợi ý • • •'}
                        </p>
                      </div>
                      {isRevealed && (
                        <button
                          type="button"
                          onClick={() => speakEnglish(item.band80, { accent })}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#FF6B00] hover:bg-white dark:hover:bg-slate-800 shrink-0"
                          aria-label="Nghe câu Band 8.0+"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Collocations inline strip */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200 mr-1">
                      Collocations:
                    </span>
                    {item.collocations.map((col, idx) => (
                      <span key={col} className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakEnglish(col, { accent })}
                          className="font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                        >
                          {col}
                        </button>
                        {idx < item.collocations.length - 1 && (
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                        )}
                      </span>
                    ))}
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-1">
                    <p>
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        Mẹo giám khảo:{' '}
                      </span>
                      {item.examTipVi}
                    </p>
                    <div className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 px-3 py-2 border border-slate-200/70 dark:border-slate-800">
                      <div className="space-y-0.5">
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {item.exampleEn}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">{item.exampleVi}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.exampleEn, { accent })}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#FF6B00] shrink-0"
                        aria-label="Nghe câu ví dụ Writing"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: SPEAKING SIMULATOR (PART 1–3 + BẤM GIỜ +10 NGỌC)           */}
      {/* ================================================================= */}
      {activeTab === 'speaking' && activeSpeakingPrompt && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Prompt Selector Sidebar */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-4 space-y-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  12 Bộ đề IELTS Speaking (Part 1–3)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mỗi bộ hoàn thành bấm giờ nhận +10 Ngọc/ngày
                </p>
              </div>
              <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
                {IELTS_SPEAKING_PROMPTS.map((prompt, idx) => {
                  const selected = prompt.id === activeSpeakingPrompt.id;
                  const doneToday = Boolean(claimedSpeakingToday[prompt.id]);
                  return (
                    <button
                      key={prompt.id}
                      type="button"
                      onClick={() => handleSelectSpeakingPrompt(prompt.id)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors flex items-start justify-between gap-2 ${
                        selected
                          ? 'border-[#FF6B00] bg-orange-50/70 dark:bg-orange-950/30'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#D94E00] dark:text-[#FF8524]">
                          Đề {String(idx + 1).padStart(2, '0')} · {prompt.categoryVi}
                        </div>
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-2 mt-0.5">
                          {prompt.part2Title}
                        </div>
                      </div>
                      {doneToday && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Active Cue Card & Simulator */}
          <div className="lg:col-span-8 space-y-4">
            {/* Live Prep & Talk Countdown Bar */}
            <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-slate-900 dark:bg-slate-950 border border-slate-700 text-white flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5 text-[#FF8524]" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {timerMode === 'prep'
                      ? 'Đồng hồ chuẩn bị Part 2 (1 phút)'
                      : timerMode === 'talk'
                        ? 'Đồng hồ nói trực tiếp Part 2 (2 phút)'
                        : 'Bộ đếm giờ chuẩn phòng thi IELTS Speaking'}
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatTimerClock(timerSeconds)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => startSpeakingTimer('prep')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00] whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 text-sky-500" />
                  <span>Chuẩn bị 1p</span>
                </button>
                <button
                  type="button"
                  onClick={() => startSpeakingTimer('talk')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold whitespace-nowrap shrink-0"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Bắt đầu nói 2p</span>
                </button>
                {timerMode !== 'idle' && (
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{timerRunning ? 'Tạm dừng' : 'Tiếp tục'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Part 1, 2, 3 Content */}
            <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-5">
              {/* Part 1 */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  Part 1 · Khởi động (4–5 phút)
                </div>
                <div className="space-y-2">
                  {activeSpeakingPrompt.part1Questions.map((q) => (
                    <div
                      key={q}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5"
                    >
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                        {q}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakEnglish(q, { accent })}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#FF6B00] shrink-0"
                        aria-label="Nghe câu hỏi Part 1"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Part 2 Cue Card */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#D94E00] dark:text-[#FF8524]">
                      Part 2 · Cue Card (Chuẩn bị 1p · Nói 2p)
                    </div>
                    <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                      {activeSpeakingPrompt.part2Title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakEnglish(activeSpeakingPrompt.part2Title, { accent })}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#FF6B00] shrink-0"
                    aria-label="Nghe đề Cue Card"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  You should say:
                </p>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200 list-disc pl-5">
                  {activeSpeakingPrompt.part2CueBullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>

                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Từ vựng mục tiêu Band 8.0+:
                  </span>
                  {activeSpeakingPrompt.band8Vocab.map((term, idx) => (
                    <span key={term} className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => speakEnglish(term, { accent })}
                        className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        {term}
                      </button>
                      {idx < activeSpeakingPrompt.band8Vocab.length - 1 && (
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* Part 3 */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                  Part 3 · Thảo luận mở rộng
                </div>
                <div className="space-y-2">
                  {activeSpeakingPrompt.part3Questions.map((q) => (
                    <div
                      key={q}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5"
                    >
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                        {q}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakEnglish(q, { accent })}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#FF6B00] shrink-0"
                        aria-label="Nghe câu hỏi Part 3"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sample Answer + Reward action */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setShowSampleAnswer((s) => !s)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00] whitespace-nowrap shrink-0"
                  >
                    {showSampleAnswer ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                    <span>
                      {showSampleAnswer ? 'Ẩn bài nói mẫu Band 8.0+' : 'Xem bài nói mẫu Band 8.0+'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCompleteSpeakingPrompt}
                    disabled={Boolean(claimedSpeakingToday[activeSpeakingPrompt.id])}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                      claimedSpeakingToday[activeSpeakingPrompt.id]
                        ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800/60'
                        : 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white'
                    }`}
                  >
                    {claimedSpeakingToday[activeSpeakingPrompt.id] ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Đã nhận +10 Ngọc hôm nay</span>
                      </>
                    ) : (
                      <>
                        <Gem className="w-4 h-4" />
                        <span>Hoàn thành lượt nói (+10 Ngọc)</span>
                      </>
                    )}
                  </button>
                </div>

                {showSampleAnswer && (
                  <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Bài mẫu tham khảo Band 8.0+
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          speakEnglish(activeSpeakingPrompt.sampleAnswerEn, {
                            accent,
                            rate: 0.94,
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:underline whitespace-nowrap shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Nghe giọng mẫu</span>
                      </button>
                    </div>
                    <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                      {activeSpeakingPrompt.sampleAnswerEn}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50">
                      {activeSpeakingPrompt.sampleAnswerVi}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: LUYỆN NGHE 288 TỪ IELTS ACADEMIC (+NGỌC)                   */}
      {/* ================================================================= */}
      {activeTab === 'listening' && (
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Luyện nghe nhận diện 288 từ vựng IELTS Academic
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Chọn toàn bộ 24 chủ đề, theo 6 nhóm hoặc từng chuyên đề. Đạt ≥60% nhận +15 đến +25
                Ngọc!
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={listeningScope}
                onChange={(e) => restartListeningRound(e.target.value)}
                aria-label="Chọn phạm vi luyện nghe IELTS"
                className="max-w-[240px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              >
                <option value="all">Trộn ngẫu nhiên 288 từ (24 chủ đề)</option>
                <optgroup label="Theo 6 nhóm chủ đề IELTS">
                  {IELTS_CATEGORIES.map((c) => (
                    <option key={c.id} value={`cat:${c.id}`}>
                      Chủ đề {c.rangeLabel}: {c.titleVi}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Theo từng chủ đề 1 – 24">
                  {IELTS_TOPICS.map((t) => (
                    <option key={t.id} value={`topic:${t.lessonId}`}>
                      {t.code}. {t.titleVi}
                    </option>
                  ))}
                </optgroup>
              </select>

              <button
                type="button"
                onClick={() => setListeningSlow((s) => !s)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  listeningSlow
                    ? 'border-[#FF6B00] bg-orange-50 dark:bg-orange-950/40 text-[#D94E00] dark:text-[#FF8524]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {listeningSlow ? 'Tốc độ: 0.78x (Chậm)' : 'Tốc độ: 0.95x (Chuẩn)'}
              </button>
            </div>
          </div>

          {listeningFinished ? (
            <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-6 sm:p-8 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-100 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Headphones className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  Hoàn thành phiên luyện nghe IELTS!
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                  Bạn nghe chính xác{' '}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {listeningCorrectCount}/{listeningQuestions.length}
                  </span>{' '}
                  từ khóa (
                  {Math.round((listeningCorrectCount / Math.max(1, listeningQuestions.length)) * 100)}
                  %)
                </p>
              </div>

              {listeningAwardedGems > 0 ? (
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-sm font-bold tabular-nums">
                  <Gem className="w-4 h-4" />
                  <span>Đã thưởng +{listeningAwardedGems} Ngọc kiến thức!</span>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hãy đạt tối thiểu 60% để nhận thưởng Ngọc kiến thức ở lượt tiếp theo.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => restartListeningRound(listeningScope)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Luyện nghe lượt mới</span>
                </button>
              </div>
            </div>
          ) : (
            currentListening && (
              <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-7 space-y-6">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-[#D94E00] dark:text-[#FF8524]">
                    {currentListening.topicLabel} · Giọng{' '}
                    {accent === 'en-GB' ? 'Anh (UK)' : 'Mỹ (US)'}
                  </span>
                  <span className="font-semibold tabular-nums">
                    Câu {listeningIndex + 1}/{listeningQuestions.length} · Đúng{' '}
                    {listeningCorrectCount}
                  </span>
                </div>

                {/* Audio Trigger Area */}
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-6 flex flex-col items-center text-center gap-3">
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        speakEnglish(currentListening.word, {
                          accent,
                          rate: listeningSlow ? 0.78 : 0.95,
                        })
                      }
                      className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-5 h-5" />
                      <span>Nghe từ vựng</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        speakEnglish(currentListening.exampleEn, {
                          accent,
                          rate: listeningSlow ? 0.78 : 0.94,
                        })
                      }
                      className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#FF6B00] text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Headphones className="w-4 h-4 text-[#FF6B00]" />
                      <span>Nghe câu học thuật</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Bấm nút loa để nghe phát âm, sau đó chọn nghĩa tiếng Việt tương ứng bên dưới.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentListening.options.map((meaning, idx) => {
                    const isAnswered = listeningSelected !== null;
                    const isCorrect = idx === currentListening.correctIndex;
                    const isPicked = idx === listeningSelected;

                    let btnStyle =
                      'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-[#FF6B00] text-slate-800 dark:text-slate-100';
                    if (isAnswered) {
                      if (isCorrect) {
                        btnStyle =
                          'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                      } else if (isPicked) {
                        btnStyle =
                          'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                      } else {
                        btnStyle =
                          'border-slate-200/60 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-slate-400';
                      }
                    }

                    return (
                      <button
                        key={meaning}
                        type="button"
                        disabled={isAnswered}
                        onClick={() => handleSelectListening(idx)}
                        className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-left text-sm font-semibold transition-colors ${btnStyle}`}
                      >
                        <span>{meaning}</span>
                        {isAnswered && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        )}
                        {isAnswered && isPicked && !isCorrect && (
                          <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {listeningSelected !== null && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-base font-extrabold text-slate-900 dark:text-white">
                        {currentListening.word}
                      </span>
                      <span className="text-xs font-mono text-sky-600 dark:text-sky-400">
                        {currentListening.ipa}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({currentListening.partOfSpeech})
                      </span>
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        — {currentListening.correctMeaning}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {currentListening.exampleEn} — {currentListening.exampleVi}
                    </p>
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={handleNextListening}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>
                          {listeningIndex + 1 < listeningQuestions.length
                            ? 'Từ tiếp theo'
                            : 'Hoàn tất & Nhận Ngọc'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}
      </AnimatedTabPanel>
    </div>
  );
}
