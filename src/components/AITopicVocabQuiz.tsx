import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  History,
  ListChecks,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  Volume2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { VocabSpeedTest } from './VocabSpeedTest';
import { useApp } from '../context/AppContext';
import type { LearnerCEFRLevel, VocabularyItem } from '../types';
import {
  playCorrectBeep,
  playMissionCompleteChime,
  playWrongTone,
} from '../utils/cockpitAudio';
import { getQuizRating, shuffleArray } from '../utils/helpers';
import confetti from '../utils/safeConfetti';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../utils/speech';

type QuizLevelOption = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'ESP' | 'TOEIC' | 'IELTS';
type QuestionCountOption = 5 | 10 | 15;
type QuestionStyleOption =
  | 'mixed'
  | 'en_to_vi'
  | 'vi_to_en'
  | 'context_fill'
  | 'synonym_collocation';
type QuizStage = 'setup' | 'playing' | 'result' | 'speed_test';
type ResultTab = 'review' | 'vocab';

export interface AITopicQuestion {
  id: string;
  type: 'en_to_vi' | 'vi_to_en' | 'context_fill' | 'synonym_collocation';
  targetWord: string;
  ipa: string;
  partOfSpeech: string;
  prompt: string;
  contextHint?: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
  exampleEn: string;
  exampleVi: string;
}

export interface AITopicQuizPackage {
  id: string;
  createdAt: number;
  topic: string;
  quizTitleVi: string;
  quizTitleEn: string;
  topicSummaryVi: string;
  level: QuizLevelOption;
  questionStyle: QuestionStyleOption;
  vocabulary: VocabularyItem[];
  questions: AITopicQuestion[];
  bestScore?: number;
  attempts?: number;
  rewardClaimed?: boolean;
}

interface AnswerRecord {
  questionIndex: number;
  chosenIndex: number; // -1 if timed out
  isCorrect: boolean;
}

const LEVEL_OPTIONS: QuizLevelOption[] = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'ESP',
  'TOEIC',
  'IELTS',
];

const COUNT_OPTIONS: Array<{ value: QuestionCountOption; label: string }> = [
  { value: 5, label: '5 câu · Nhanh' },
  { value: 10, label: '10 câu · Chuẩn' },
  { value: 15, label: '15 câu · Sâu' },
];

const STYLE_OPTIONS: Array<{ id: QuestionStyleOption; labelVi: string; descVi: string }> = [
  {
    id: 'mixed',
    labelVi: 'Tổng hợp đa dạng',
    descVi: 'Kết hợp Anh–Việt, Việt–Anh, điền ngữ cảnh & đồng nghĩa',
  },
  {
    id: 'en_to_vi',
    labelVi: 'Anh → Việt',
    descVi: 'Nhìn từ tiếng Anh chọn nghĩa tiếng Việt chính xác',
  },
  {
    id: 'vi_to_en',
    labelVi: 'Việt → Anh',
    descVi: 'Phản xạ nhớ từ vựng tiếng Anh từ nghĩa tiếng Việt',
  },
  {
    id: 'context_fill',
    labelVi: 'Điền từ ngữ cảnh',
    descVi: 'Chọn từ khớp tự nhiên vào chỗ trống trong câu thực tế',
  },
  {
    id: 'synonym_collocation',
    labelVi: 'Đồng nghĩa & Cụm từ',
    descVi: 'Luyện từ đồng nghĩa & collocation ghi điểm IELTS/TOEIC',
  },
];

const SUGGESTED_TOPICS: Array<{ label: string; topic: string; recommendedLevel: QuizLevelOption }> = [
  { label: 'Phỏng vấn IT & Lập trình', topic: 'Phỏng vấn kỹ sư phần mềm & lập trình', recommendedLevel: 'B2' },
  { label: 'Tài chính & Đầu tư cá nhân', topic: 'Quản lý tài chính và đầu tư cá nhân', recommendedLevel: 'B2' },
  { label: 'Du lịch sân bay & Khách sạn', topic: 'Du lịch sân bay, hải quan và đặt phòng khách sạn', recommendedLevel: 'B1' },
  { label: 'Họp nhóm & Thuyết trình công sở', topic: 'Họp nhóm, báo cáo tiến độ và thuyết trình công sở', recommendedLevel: 'TOEIC' },
  { label: 'Ẩm thực & Quán cà phê', topic: 'Ẩm thực đường phố và pha chế cà phê', recommendedLevel: 'A2' },
  { label: 'Y tế & Chăm sóc sức khỏe', topic: 'Khám bệnh, sức khỏe tinh thần và dinh dưỡng', recommendedLevel: 'B1' },
  { label: 'Trí tuệ nhân tạo & Khởi nghiệp', topic: 'Trí tuệ nhân tạo, sản phẩm số và khởi nghiệp', recommendedLevel: 'IELTS' },
  { label: 'Thể thao & Bóng đá', topic: 'Bóng đá, chiến thuật thi đấu và luyện tập thể lực', recommendedLevel: 'B1' },
];

const QUESTION_TYPE_LABELS: Record<AITopicQuestion['type'], string> = {
  en_to_vi: 'Chọn nghĩa tiếng Việt',
  vi_to_en: 'Chọn từ tiếng Anh tương ứng',
  context_fill: 'Điền từ đúng vào ngữ cảnh',
  synonym_collocation: 'Đồng nghĩa & Cụm từ tự nhiên',
};

const MAX_SAVED_QUIZZES = 10;
const PER_QUESTION_SECONDS = 15;

function mapInitialLevel(level?: LearnerCEFRLevel): QuizLevelOption {
  if (level && LEVEL_OPTIONS.includes(level)) return level;
  return 'B1';
}

function loadSavedTopicQuizzes(uid: string): AITopicQuizPackage[] {
  try {
    const raw = window.localStorage.getItem(`pilot_ai_topic_quiz_v1_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AITopicQuizPackage =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.topic === 'string' &&
          Array.isArray(item.questions) &&
          item.questions.length > 0
      )
      .slice(0, MAX_SAVED_QUIZZES);
  } catch {
    return [];
  }
}

function saveTopicQuizzes(uid: string, list: AITopicQuizPackage[]): void {
  try {
    window.localStorage.setItem(
      `pilot_ai_topic_quiz_v1_${uid}`,
      JSON.stringify(list.slice(0, MAX_SAVED_QUIZZES))
    );
  } catch {
    // Ignore storage quota errors safely
  }
}

function shuffleQuizQuestions(questions: AITopicQuestion[]): AITopicQuestion[] {
  return shuffleArray(questions).map((q) => {
    const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
    const shuffled = shuffleArray(indexed);
    const newCorrectIdx = shuffled.findIndex((item) => item.isCorrect);
    return {
      ...q,
      options: [
        shuffled[0].text,
        shuffled[1].text,
        shuffled[2].text,
        shuffled[3].text,
      ] as [string, string, string, string],
      correctIndex: Math.max(0, newCorrectIdx),
    };
  });
}

function formatDurationClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function AITopicVocabQuiz() {
  const { profile, firebaseUser, awardBonusGems, addToast } = useApp();
  const uid = firebaseUser?.uid || 'guest';

  // Setup state
  const [topicInput, setTopicInput] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [level, setLevel] = useState<QuizLevelOption>(() =>
    mapInitialLevel(profile?.currentLevel)
  );
  const [questionCount, setQuestionCount] = useState<QuestionCountOption>(10);
  const [questionStyle, setQuestionStyle] = useState<QuestionStyleOption>('mixed');
  const [timedMode, setTimedMode] = useState(false);
  const [accent, setAccent] = useState<SpeechAccent>('en-US');

  // Saved history
  const [savedQuizzes, setSavedQuizzes] = useState<AITopicQuizPackage[]>(() =>
    loadSavedTopicQuizzes(uid)
  );
  const [showHistory, setShowHistory] = useState(false);

  // Generation state
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active quiz session state
  const [stage, setStage] = useState<QuizStage>('setup');
  const [activePackage, setActivePackage] = useState<AITopicQuizPackage | null>(null);
  const [runQuestions, setRunQuestions] = useState<AITopicQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [chosenIndex, setChosenIndex] = useState<number | null>(null);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [questionSecLeft, setQuestionSecLeft] = useState(PER_QUESTION_SECONDS);
  const [elapsedSec, setElapsedSec] = useState(0);
  const startedAtRef = useRef<number>(Date.now());

  // Result view state
  const [resultTab, setResultTab] = useState<ResultTab>('review');
  const [onlyWrongReview, setOnlyWrongReview] = useState(false);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  useEffect(() => {
    setSavedQuizzes(loadSavedTopicQuizzes(uid));
  }, [uid]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const persistPackage = useCallback(
    (pkg: AITopicQuizPackage) => {
      setActivePackage(pkg);
      setSavedQuizzes((prev) => {
        const next = [pkg, ...prev.filter((item) => item.id !== pkg.id)].slice(
          0,
          MAX_SAVED_QUIZZES
        );
        saveTopicQuizzes(uid, next);
        return next;
      });
    },
    [uid]
  );

  const handleSpeak = useCallback(
    (text: string, key: string, rate = 0.92) => {
      if (!text.trim()) return;
      if (speakingKey === key) {
        stopSpeaking();
        setSpeakingKey(null);
        return;
      }
      setSpeakingKey(key);
      speakEnglish(text, {
        accent,
        rate,
        onEnd: () => setSpeakingKey((cur) => (cur === key ? null : cur)),
      });
    },
    [accent, speakingKey]
  );

  const startQuizRun = useCallback(
    (pkg: AITopicQuizPackage, shuffle = false) => {
      stopSpeaking();
      setSpeakingKey(null);
      setActivePackage(pkg);
      setRunQuestions(shuffle ? shuffleQuizQuestions(pkg.questions) : pkg.questions);
      setCurrentIdx(0);
      setChosenIndex(null);
      setAnswers([]);
      setStreak(0);
      setBestStreak(0);
      setQuestionSecLeft(PER_QUESTION_SECONDS);
      setElapsedSec(0);
      startedAtRef.current = Date.now();
      setResultTab('review');
      setOnlyWrongReview(false);
      setStage('playing');
    },
    []
  );

  const handleGenerateQuiz = useCallback(
    async (overrideTopic?: string, overrideLevel?: QuizLevelOption) => {
      const targetTopic = (overrideTopic ?? topicInput).trim();
      const targetLevel = overrideLevel ?? level;

      if (targetTopic.length < 2) {
        setErrorMsg('Vui lòng nhập chủ đề bạn muốn học (ví dụ: Bóng đá, Du lịch, Phỏng vấn IT...).');
        return;
      }

      setGenerating(true);
      setErrorMsg(null);
      stopSpeaking();

      try {
        const res = await fetch('/api/ai/topic-vocab-quiz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: targetTopic,
            level: targetLevel,
            questionCount,
            questionStyle,
            customNotes: customNotes.trim(),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok) {
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Không thể tạo bài trắc nghiệm lúc này. Vui lòng thử lại.'
          );
        }

        const questions = Array.isArray(data.questions)
          ? (data.questions as AITopicQuestion[])
          : [];
        const vocabulary = Array.isArray(data.vocabulary)
          ? (data.vocabulary as VocabularyItem[])
          : [];

        if (questions.length === 0) {
          throw new Error('AI chưa tạo được câu hỏi hợp lệ. Vui lòng thử lại.');
        }

        const pkg: AITopicQuizPackage = {
          id: `aiquiz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
          topic: targetTopic,
          quizTitleVi: String(data.quizTitleVi || `Trắc nghiệm Từ vựng: ${targetTopic}`),
          quizTitleEn: String(data.quizTitleEn || `${targetTopic} Vocabulary Quiz`),
          topicSummaryVi: String(data.topicSummaryVi || ''),
          level: targetLevel,
          questionStyle,
          vocabulary,
          questions,
          attempts: 0,
        };

        persistPackage(pkg);
        addToast('success', `AI đã tạo xong ${pkg.questions.length} câu trắc nghiệm cho chủ đề "${targetTopic}"!`);
        startQuizRun(pkg, false);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Có lỗi khi tạo bài trắc nghiệm AI. Vui lòng thử lại.';
        setErrorMsg(msg);
        addToast('error', msg);
      } finally {
        setGenerating(false);
      }
    },
    [topicInput, level, questionCount, questionStyle, customNotes, persistPackage, addToast, startQuizRun]
  );

  const currentQuestion = runQuestions[currentIdx] || null;

  const commitAnswer = useCallback(
    (optionIdx: number) => {
      if (!currentQuestion || chosenIndex !== null) return;
      const isCorrect = optionIdx === currentQuestion.correctIndex;
      setChosenIndex(optionIdx);
      setAnswers((prev) => [
        ...prev,
        { questionIndex: currentIdx, chosenIndex: optionIdx, isCorrect },
      ]);

      if (isCorrect) {
        playCorrectBeep();
        setStreak((prev) => {
          const next = prev + 1;
          setBestStreak((b) => Math.max(b, next));
          return next;
        });
      } else {
        playWrongTone();
        setStreak(0);
      }
    },
    [currentQuestion, chosenIndex, currentIdx]
  );

  const finishQuiz = useCallback(
    (finalAnswers: AnswerRecord[]) => {
      if (!activePackage) return;
      const total = runQuestions.length;
      const correct = finalAnswers.filter((a) => a.isCorrect).length;
      const scorePercent = total > 0 ? Math.round((correct / total) * 100) : 0;
      const duration = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      setElapsedSec(duration);

      const shouldAward = !activePackage.rewardClaimed && scorePercent >= 60;
      const updatedPkg: AITopicQuizPackage = {
        ...activePackage,
        bestScore: Math.max(activePackage.bestScore ?? 0, scorePercent),
        attempts: (activePackage.attempts ?? 0) + 1,
        rewardClaimed: activePackage.rewardClaimed || shouldAward,
      };
      persistPackage(updatedPkg);
      setStage('result');

      if (scorePercent >= 80) {
        playMissionCompleteChime();
        confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
      }
      if (shouldAward) {
        void awardBonusGems(0, 'Hoàn thành Đề trắc nghiệm Từ vựng AI theo chủ đề', 15);
        addToast('success', `Tuyệt vời! Bạn đạt ${scorePercent}% và nhận +15 Exp thưởng!`);
      }
    },
    [activePackage, runQuestions.length, persistPackage, awardBonusGems, addToast]
  );

  const handleNextQuestion = useCallback(() => {
    if (chosenIndex === null) return;
    stopSpeaking();
    setSpeakingKey(null);
    if (currentIdx + 1 >= runQuestions.length) {
      finishQuiz(answers);
    } else {
      setCurrentIdx((prev) => prev + 1);
      setChosenIndex(null);
      setQuestionSecLeft(PER_QUESTION_SECONDS);
    }
  }, [chosenIndex, currentIdx, runQuestions.length, answers, finishQuiz]);

  // Per-question 15s countdown when timedMode is active
  useEffect(() => {
    if (stage !== 'playing' || !timedMode || chosenIndex !== null) return;
    if (questionSecLeft <= 0) {
      commitAnswer(-1);
      return;
    }
    const timer = window.setInterval(() => {
      setQuestionSecLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage, timedMode, chosenIndex, questionSecLeft, commitAnswer]);

  // Keyboard shortcuts (1-4 to pick option, Enter to continue)
  useEffect(() => {
    if (stage !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (chosenIndex === null && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        commitAnswer(Number(e.key) - 1);
      } else if (chosenIndex !== null && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, chosenIndex, commitAnswer, handleNextQuestion]);

  const handleDeleteSaved = useCallback(
    (id: string) => {
      setSavedQuizzes((prev) => {
        const next = prev.filter((q) => q.id !== id);
        saveTopicQuizzes(uid, next);
        return next;
      });
    },
    [uid]
  );

  const resultStats = useMemo(() => {
    const total = runQuestions.length || 1;
    const correct = answers.filter((a) => a.isCorrect).length;
    const wrong = total - correct;
    const percent = Math.round((correct / total) * 100);
    return { total, correct, wrong, percent, rating: getQuizRating(percent) };
  }, [answers, runQuestions.length]);

  const reviewRows = useMemo(() => {
    return runQuestions
      .map((q, idx) => {
        const rec = answers.find((a) => a.questionIndex === idx);
        return {
          idx,
          question: q,
          chosenIndex: rec?.chosenIndex ?? -1,
          isCorrect: rec?.isCorrect ?? false,
        };
      })
      .filter((row) => (onlyWrongReview ? !row.isCorrect : true));
  }, [runQuestions, answers, onlyWrongReview]);

  // STAGE: SPEED TEST HANDOFF ON AI-GENERATED VOCABULARY
  if (stage === 'speed_test' && activePackage) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
              Thi thử Tốc độ trên bộ từ vựng AI · {activePackage.level}
            </p>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {activePackage.quizTitleVi}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setStage('result')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại kết quả đề AI
          </button>
        </div>

        <VocabSpeedTest
          pool={activePackage.vocabulary}
          sourceKey={`ai_topic_${activePackage.id}`}
          sourceLabel={`Chủ đề AI: ${activePackage.topic}`}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* STAGE 1: SETUP & TOPIC GENERATOR */}
      {stage === 'setup' && (
        <>
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FF6B00] text-white shadow-sm">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                    AI Tạo Bài Trắc Nghiệm Từ Vựng Theo Chủ Đề Bất Kỳ
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                    Nhập bất kỳ chủ đề nào bạn quan tâm — AI sẽ thiết kế ngay bộ đề trắc nghiệm chuẩn CEFR kèm phát âm IPA, giải thích chi tiết và chế độ Thi thử Tốc độ.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/80">
                  {(['en-US', 'en-GB'] as SpeechAccent[]).map((acc) => (
                    <button
                      key={acc}
                      type="button"
                      onClick={() => setAccent(acc)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        accent === acc
                          ? 'bg-white text-[#D94E00] shadow-xs dark:bg-slate-700 dark:text-[#FF8524]'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {acc === 'en-US' ? 'Giọng Mỹ' : 'Giọng Anh'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <History className="h-3.5 w-3.5" />
                  Bộ đề đã tạo ({savedQuizzes.length})
                </button>
              </div>
            </div>

            {/* Topic Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleGenerateQuiz();
              }}
              className="mt-5 space-y-5"
            >
              <div className="grid gap-3 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <label
                    htmlFor="ai-topic-input"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Chủ đề từ vựng bạn muốn kiểm tra
                  </label>
                  <input
                    id="ai-topic-input"
                    type="text"
                    maxLength={120}
                    value={topicInput}
                    onChange={(e) => {
                      setTopicInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="VD: Bóng đá Ngoại hạng Anh, Phỏng vấn xin việc Marketing, Mua sắm ở siêu thị, An toàn hàng không..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#FF6B00] focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="lg:col-span-4">
                  <label
                    htmlFor="ai-topic-notes"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Yêu cầu thêm (không bắt buộc)
                  </label>
                  <input
                    id="ai-topic-notes"
                    type="text"
                    maxLength={160}
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder="VD: Ưu tiên cụm động từ, từ hay gặp trong email..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#FF6B00] focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* Quick Suggested Topics */}
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Gợi ý chủ đề phổ biến (bấm để chọn nhanh):
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_TOPICS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={generating}
                      onClick={() => {
                        setTopicInput(preset.topic);
                        setLevel(preset.recommendedLevel);
                        setErrorMsg(null);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        topicInput === preset.topic
                          ? 'border-[#FF6B00] bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524]'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Configuration Controls Grid */}
              <div className="grid gap-4 border-t border-slate-100 pt-4 lg:grid-cols-12 dark:border-slate-800">
                {/* Level */}
                <div className="lg:col-span-6">
                  <span className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Trình độ mục tiêu
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {LEVEL_OPTIONS.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setLevel(lvl)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          level === lvl
                            ? 'bg-[#FF6B00] text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Count */}
                <div className="lg:col-span-3">
                  <span className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Số lượng câu hỏi
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {COUNT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setQuestionCount(opt.value)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          questionCount === opt.value
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timer toggle */}
                <div className="lg:col-span-3">
                  <span className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Áp lực thời gian
                  </span>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setTimedMode(false)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        !timedMode
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Tự do
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimedMode(true)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        timedMode
                          ? 'bg-[#FF6B00] text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Timer className="h-3 w-3" />
                      15s / câu
                    </button>
                  </div>
                </div>
              </div>

              {/* Question Style Selector */}
              <div>
                <span className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Dạng câu hỏi trắc nghiệm
                </span>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {STYLE_OPTIONS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setQuestionStyle(st.id)}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        questionStyle === st.id
                          ? 'border-[#FF6B00] bg-[#FF6B00]/8 dark:border-[#FF6B00] dark:bg-[#FF6B00]/15'
                          : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {st.labelVi}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                        {st.descVi}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hoàn thành bài trắc nghiệm từ 60% trở lên để nhận thưởng{' '}
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    +15 Exp
                  </span>
                  .
                </p>
                <button
                  type="submit"
                  disabled={generating || topicInput.trim().length < 2}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6B00] px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#FF7E1F] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      AI đang soạn {questionCount} câu trắc nghiệm...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Tạo đề trắc nghiệm ngay ({questionCount} câu)
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Saved AI Topic Quizzes Drawer / Shelf */}
          {(showHistory || savedQuizzes.length > 0) && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <History className="h-4 w-4 text-[#FF6B00]" />
                  Bộ đề trắc nghiệm AI đã tạo gần đây
                </h3>
                {showHistory && (
                  <button
                    type="button"
                    onClick={() => setShowHistory(false)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {savedQuizzes.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                  Bạn chưa tạo bộ đề nào. Hãy nhập chủ đề ở trên để AI tạo đề đầu tiên nhé.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {savedQuizzes.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-[#D94E00] dark:text-[#FF8524]">
                            {pkg.level} · {pkg.questions.length} câu
                          </span>
                          <div className="flex items-center gap-2">
                            {typeof pkg.bestScore === 'number' && (
                              <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                Cao nhất {pkg.bestScore}%
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label="Xóa bộ đề"
                              onClick={() => handleDeleteSaved(pkg.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <h4 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white leading-snug">
                          {pkg.quizTitleVi}
                        </h4>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                          {pkg.topicSummaryVi || pkg.quizTitleEn}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startQuizRun(pkg, true)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FF6B00] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF7E1F] cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Làm bài
                        </button>
                        {pkg.vocabulary.length >= 4 && (
                          <button
                            type="button"
                            onClick={() => {
                              setActivePackage(pkg);
                              setStage('speed_test');
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Zap className="h-3.5 w-3.5 text-amber-500" />
                            Speed
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* STAGE 2: ACTIVE QUIZ RUNNER */}
      {stage === 'playing' && activePackage && currentQuestion && (
        <section className="mx-auto max-w-3xl space-y-4">
          {/* Top Progress & Telemetry Bar */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
                  {activePackage.level} · {activePackage.topic}
                </p>
                <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {activePackage.quizTitleVi}
                </h3>
              </div>

              <div className="flex items-center gap-4 text-xs font-semibold tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  Câu {currentIdx + 1}/{runQuestions.length}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  Đúng {answers.filter((a) => a.isCorrect).length}
                </span>
                {streak >= 2 && (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <Flame className="h-3.5 w-3.5" />
                    Chuỗi {streak}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setStage('setup');
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Thoát
                </button>
              </div>
            </div>

            {/* Overall Progress Bar */}
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-[#FF6B00] transition-all duration-300"
                style={{
                  width: `${Math.round(
                    ((currentIdx + (chosenIndex !== null ? 1 : 0)) / runQuestions.length) * 100
                  )}%`,
                }}
              />
            </div>

            {/* Per-Question 15s Timer */}
            {timedMode && (
              <div className="mt-2.5 flex items-center gap-3">
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                    questionSecLeft <= 5
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {questionSecLeft}s
                </span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full transition-all duration-500 ${
                      questionSecLeft <= 5 ? 'bg-rose-500' : 'bg-sky-500'
                    }`}
                    style={{
                      width: `${Math.round((questionSecLeft / PER_QUESTION_SECONDS) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Question Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {QUESTION_TYPE_LABELS[currentQuestion.type]}
              </span>
              {currentQuestion.type !== 'vi_to_en' && currentQuestion.type !== 'context_fill' && (
                <button
                  type="button"
                  onClick={() => handleSpeak(currentQuestion.targetWord, `q_speak_${currentIdx}`, 0.88)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    speakingKey === `q_speak_${currentIdx}`
                      ? 'bg-[#FF6B00] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Nghe phát âm
                </button>
              )}
            </div>

            <div className="mt-4">
              <h2 className="text-xl sm:text-2xl font-bold leading-snug text-slate-900 dark:text-white">
                {currentQuestion.prompt}
              </h2>
              {currentQuestion.type === 'en_to_vi' && currentQuestion.ipa && (
                <p className="mt-1 font-mono text-sm text-sky-700 dark:text-sky-400">
                  {currentQuestion.ipa} · ({currentQuestion.partOfSpeech})
                </p>
              )}
              {currentQuestion.contextHint && (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Gợi ý: {currentQuestion.contextHint}
                </p>
              )}
            </div>

            {/* 4 Options */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {currentQuestion.options.map((optText, idx) => {
                const isSelected = chosenIndex === idx;
                const isCorrectOpt = idx === currentQuestion.correctIndex;
                const revealed = chosenIndex !== null;

                let stateClass =
                  'border-slate-200 bg-white text-slate-900 hover:border-[#FF6B00] hover:bg-[#FF6B00]/5 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white dark:hover:border-[#FF6B00]';
                if (revealed) {
                  if (isCorrectOpt) {
                    stateClass =
                      'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-100';
                  } else if (isSelected) {
                    stateClass =
                      'border-rose-500 bg-rose-50 text-rose-950 dark:border-rose-500 dark:bg-rose-950/40 dark:text-rose-100';
                  } else {
                    stateClass =
                      'border-slate-200 bg-slate-50/50 text-slate-400 opacity-70 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={revealed}
                    onClick={() => commitAnswer(idx)}
                    className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer disabled:cursor-default ${stateClass}`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {idx + 1}
                    </span>
                    <span className="flex-1 text-sm font-semibold leading-snug">{optText}</span>
                    {revealed && isCorrectOpt && (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {revealed && isSelected && !isCorrectOpt && (
                      <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Instant Explanation & Next CTA */}
            {chosenIndex !== null && (
              <div className="mt-6 space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
                <div
                  className={`rounded-xl border p-4 ${
                    chosenIndex === currentQuestion.correctIndex
                      ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                      : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {chosenIndex === currentQuestion.correctIndex ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                      )}
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {chosenIndex === currentQuestion.correctIndex
                          ? 'Chính xác!'
                          : chosenIndex === -1
                            ? 'Hết giờ!'
                            : 'Chưa chính xác'}
                      </span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        · {currentQuestion.targetWord} {currentQuestion.ipa}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleSpeak(
                          currentQuestion.exampleEn || currentQuestion.targetWord,
                          `exp_${currentIdx}`,
                          0.92
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs hover:text-[#D94E00] cursor-pointer dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Nghe ví dụ
                    </button>
                  </div>

                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                    {currentQuestion.explanationVi}
                  </p>
                  {currentQuestion.exampleEn && (
                    <div className="mt-2.5 rounded-lg bg-white/80 p-2.5 text-xs dark:bg-slate-900/60">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        “{currentQuestion.exampleEn}”
                      </p>
                      {currentQuestion.exampleVi && (
                        <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                          {currentQuestion.exampleVi}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Phím tắt: 1–4 chọn đáp án · Enter sang câu tiếp theo
                  </span>
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#FF6B00] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#FF7E1F] cursor-pointer"
                  >
                    {currentIdx + 1 >= runQuestions.length ? 'Xem kết quả' : 'Câu tiếp theo'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* STAGE 3: RESULTS, REVIEW & SPEED TEST HANDOFF */}
      {stage === 'result' && activePackage && (
        <div className="space-y-5">
          {/* Score Hero Summary */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#FF6B00] text-white shadow-sm">
                  <span className="text-2xl font-extrabold leading-none tabular-nums">
                    {resultStats.percent}%
                  </span>
                  <span className="mt-1 text-[10px] font-semibold opacity-90">
                    {resultStats.correct}/{resultStats.total}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {activePackage.level} · {activePackage.topic} · {resultStats.rating}
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
                    {activePackage.quizTitleVi}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    <span>Đúng: {resultStats.correct} câu</span>
                    <span>Sai: {resultStats.wrong} câu</span>
                    <span>Chuỗi dài nhất: {bestStreak}</span>
                    <span>Thời gian: {formatDurationClock(elapsedSec)}</span>
                    {activePackage.rewardClaimed && (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <Award className="h-3.5 w-3.5" />
                        Đã nhận +15 Exp
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activePackage.vocabulary.length >= 4 && (
                  <button
                    type="button"
                    onClick={() => setStage('speed_test')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-amber-600 cursor-pointer whitespace-nowrap"
                  >
                    <Zap className="h-4 w-4" />
                    Luyện Speed Test bộ từ này
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startQuizRun(activePackage, true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B00] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#FF7E1F] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Làm lại (Xáo câu)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setStage('setup');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#FF6B00]" />
                  Tạo chủ đề mới
                </button>
              </div>
            </div>
          </section>

          {/* Review / Vocabulary Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/90">
              <button
                type="button"
                onClick={() => setResultTab('review')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  resultTab === 'review'
                    ? 'bg-white text-[#D94E00] shadow-xs dark:bg-slate-900 dark:text-[#FF8524]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Chi tiết bài làm ({runQuestions.length})
              </button>
              <button
                type="button"
                onClick={() => setResultTab('vocab')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  resultTab === 'vocab'
                    ? 'bg-white text-[#D94E00] shadow-xs dark:bg-slate-900 dark:text-[#FF8524]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Bảng từ vựng chủ đề ({activePackage.vocabulary.length})
              </button>
            </div>

            {resultTab === 'review' && resultStats.wrong > 0 && (
              <button
                type="button"
                onClick={() => setOnlyWrongReview((v) => !v)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  onlyWrongReview
                    ? 'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {onlyWrongReview
                  ? `Đang lọc ${resultStats.wrong} câu sai`
                  : `Chỉ xem ${resultStats.wrong} câu làm sai`}
              </button>
            )}
          </div>

          {/* Review Tab */}
          {resultTab === 'review' && (
            <div className="space-y-3">
              {reviewRows.map((row) => (
                <div
                  key={row.question.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {row.isCorrect ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                      )}
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          Câu {row.idx + 1}: {row.question.prompt}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Từ mục tiêu:{' '}
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {row.question.targetWord}
                          </span>{' '}
                          {row.question.ipa}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleSpeak(row.question.targetWord, `rev_${row.idx}`, 0.88)
                      }
                      className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:text-[#D94E00] cursor-pointer dark:bg-slate-800 dark:text-slate-300"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-lg bg-emerald-50/70 px-3 py-2 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                      <span className="font-semibold">Đáp án đúng: </span>
                      {row.question.options[row.question.correctIndex]}
                    </div>
                    {!row.isCorrect && (
                      <div className="rounded-lg bg-rose-50/70 px-3 py-2 text-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                        <span className="font-semibold">Bạn chọn: </span>
                        {row.chosenIndex >= 0
                          ? row.question.options[row.chosenIndex]
                          : 'Hết giờ chưa chọn'}
                      </div>
                    )}
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {row.question.explanationVi}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Vocabulary Deck Tab */}
          {resultTab === 'vocab' && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activePackage.vocabulary.map((v) => {
                const key = `deck_${v.id}`;
                return (
                  <div
                    key={v.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-bold text-slate-900 dark:text-white">
                            {v.word}
                          </p>
                          <p className="font-mono text-xs text-sky-700 dark:text-sky-400">
                            {v.ipa} · ({v.partOfSpeech})
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Nghe phát âm ${v.word}`}
                          onClick={() => handleSpeak(v.word, key, 0.88)}
                          className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                            speakingKey === key
                              ? 'bg-[#FF6B00] text-white'
                              : 'bg-slate-100 text-slate-600 hover:text-[#D94E00] dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {v.meaningVi}
                      </p>
                    </div>
                    {v.exampleEn && (
                      <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                        <p className="italic text-slate-700 dark:text-slate-300">“{v.exampleEn}”</p>
                        {v.exampleVi && (
                          <p className="mt-0.5 text-slate-500 dark:text-slate-400">{v.exampleVi}</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
