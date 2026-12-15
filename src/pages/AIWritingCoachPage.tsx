import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileText,
  History,
  Lightbulb,
  Loader2,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  WRITING_CATEGORIES,
  WRITING_PROMPTS,
  WRITING_TARGET_LEVELS,
  type WritingPromptItem,
  type WritingTargetLevel,
  type WritingTaskCategory,
} from '../data/writingPrompts';
import { playCorrectBeep } from '../utils/cockpitAudio';
import { parseApiJsonResponse } from '../utils/safeJsonResponse';
import { speakEnglish, stopSpeaking } from '../utils/speech';

export interface WritingCriterionScore {
  score: number;
  band: number;
  commentVi: string;
}

export type WritingCorrectionCategory = 'grammar' | 'vocabulary' | 'spelling' | 'style';

export interface WritingCorrectionItem {
  original: string;
  corrected: string;
  category: WritingCorrectionCategory;
  explanationVi: string;
}

export interface WritingUpgradedVocabItem {
  word: string;
  ipa: string;
  meaningVi: string;
}

export interface WritingEvaluationResult {
  overallScore: number;
  ieltsBand: number;
  estimatedCefr: string;
  wordCount: number;
  summaryVi: string;
  criteria: {
    taskResponse: WritingCriterionScore;
    coherence: WritingCriterionScore;
    lexicalResource: WritingCriterionScore;
    grammarAccuracy: WritingCriterionScore;
  };
  corrections: WritingCorrectionItem[];
  upgradedVersion: string;
  upgradeHighlightsVi: string[];
  upgradedVocab: WritingUpgradedVocabItem[];
}

interface StoredWritingSubmission {
  id: string;
  taskType: WritingTaskCategory;
  targetLevel: WritingTargetLevel;
  promptTitle: string;
  promptText: string;
  essay: string;
  evaluation: WritingEvaluationResult;
  createdAt: number;
}

const HISTORY_STORAGE_PREFIX = 'pilot_ai_writing_history_v1';
const WRITING_REWARD_EXP = 15;

const CORRECTION_CATEGORY_META: Record<
  WritingCorrectionCategory,
  {
    labelVi: string;
    inlineClass: string;
    activeInlineClass: string;
    cardBorderClass: string;
    badgeTextClass: string;
  }
> = {
  grammar: {
    labelVi: 'Ngữ pháp',
    inlineClass:
      'bg-rose-100/90 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200 underline decoration-rose-500 decoration-2 underline-offset-2',
    activeInlineClass: 'ring-2 ring-rose-500 bg-rose-200 dark:bg-rose-900',
    cardBorderClass: 'border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20',
    badgeTextClass: 'text-rose-700 dark:text-rose-400',
  },
  vocabulary: {
    labelVi: 'Từ vựng',
    inlineClass:
      'bg-amber-100/90 dark:bg-amber-950/70 text-amber-950 dark:text-amber-200 underline decoration-amber-500 decoration-2 underline-offset-2',
    activeInlineClass: 'ring-2 ring-amber-500 bg-amber-200 dark:bg-amber-900',
    cardBorderClass:
      'border-amber-200 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/20',
    badgeTextClass: 'text-amber-700 dark:text-amber-400',
  },
  spelling: {
    labelVi: 'Chính tả',
    inlineClass:
      'bg-sky-100/90 dark:bg-sky-950/70 text-sky-950 dark:text-sky-200 underline decoration-sky-500 decoration-2 underline-offset-2',
    activeInlineClass: 'ring-2 ring-sky-500 bg-sky-200 dark:bg-sky-900',
    cardBorderClass: 'border-sky-200 dark:border-sky-900/70 bg-sky-50/50 dark:bg-sky-950/20',
    badgeTextClass: 'text-sky-700 dark:text-sky-400',
  },
  style: {
    labelVi: 'Diễn đạt',
    inlineClass:
      'bg-indigo-100/90 dark:bg-indigo-950/70 text-indigo-950 dark:text-indigo-200 underline decoration-indigo-500 decoration-2 underline-offset-2',
    activeInlineClass: 'ring-2 ring-indigo-500 bg-indigo-200 dark:bg-indigo-900',
    cardBorderClass:
      'border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/20',
    badgeTextClass: 'text-indigo-700 dark:text-indigo-400',
  },
};

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function loadHistory(uid?: string | null): StoredWritingSubmission[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = uid ? `${HISTORY_STORAGE_PREFIX}_${uid}` : `${HISTORY_STORAGE_PREFIX}_guest`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredWritingSubmission[]).slice(0, 15) : [];
  } catch {
    return [];
  }
}

function saveHistory(uid: string | null | undefined, items: StoredWritingSubmission[]): void {
  if (typeof window === 'undefined') return;
  try {
    const key = uid ? `${HISTORY_STORAGE_PREFIX}_${uid}` : `${HISTORY_STORAGE_PREFIX}_guest`;
    window.localStorage.setItem(key, JSON.stringify(items.slice(0, 15)));
  } catch {
    // Ignore storage quota errors
  }
}

interface AnnotatedSegment {
  text: string;
  correctionIndex: number | null;
}

function buildAnnotatedSegments(
  essay: string,
  corrections: WritingCorrectionItem[]
): AnnotatedSegment[] {
  if (!essay || corrections.length === 0) {
    return [{ text: essay, correctionIndex: null }];
  }

  interface MatchSpan {
    start: number;
    end: number;
    correctionIndex: number;
  }

  const spans: MatchSpan[] = [];
  const lowerEssay = essay.toLowerCase();

  corrections.forEach((corr, idx) => {
    const needle = corr.original.trim();
    if (!needle) return;

    // Try exact match first, then case-insensitive fallback, skipping overlapping ranges
    let searchFrom = 0;
    let foundIdx = -1;
    while (searchFrom < essay.length) {
      let candidate = essay.indexOf(needle, searchFrom);
      if (candidate === -1) {
        candidate = lowerEssay.indexOf(needle.toLowerCase(), searchFrom);
      }
      if (candidate === -1) break;
      const candEnd = candidate + needle.length;
      const overlaps = spans.some((s) => !(candEnd <= s.start || candidate >= s.end));
      if (!overlaps) {
        foundIdx = candidate;
        break;
      }
      searchFrom = candidate + 1;
    }

    if (foundIdx >= 0) {
      spans.push({
        start: foundIdx,
        end: foundIdx + needle.length,
        correctionIndex: idx,
      });
    }
  });

  if (spans.length === 0) {
    return [{ text: essay, correctionIndex: null }];
  }

  spans.sort((a, b) => a.start - b.start);

  const segments: AnnotatedSegment[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({ text: essay.slice(cursor, span.start), correctionIndex: null });
    }
    segments.push({ text: essay.slice(span.start, span.end), correctionIndex: span.correctionIndex });
    cursor = span.end;
  }
  if (cursor < essay.length) {
    segments.push({ text: essay.slice(cursor), correctionIndex: null });
  }
  return segments;
}

function getScoreStroke(score: number): string {
  if (score >= 85) return '#059669';
  if (score >= 70) return '#0284C7';
  if (score >= 55) return '#D97706';
  return '#DC2626';
}

export function AIWritingCoachPage() {
  const { profile, firebaseUser, awardBonusGems, addToast } = useApp();
  const uid = profile?.uid || firebaseUser?.uid || null;

  const [category, setCategory] = useState<WritingTaskCategory>('ielts_task2');
  const [selectedPromptId, setSelectedPromptId] = useState<string>(WRITING_PROMPTS[0].id);
  const [customPromptTitle, setCustomPromptTitle] = useState('');
  const [customPromptText, setCustomPromptText] = useState('');
  const [targetLevel, setTargetLevel] = useState<WritingTargetLevel>('Band 7.5');

  const [essay, setEssay] = useState('');
  const [showVocabHints, setShowVocabHints] = useState(true);
  const [showHistory, setShowHistory] = useState(false);

  // Timer state
  const [timerSeconds, setTimerSeconds] = useState(40 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Evaluation state
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<WritingEvaluationResult | null>(null);
  const [evaluatedEssaySnapshot, setEvaluatedEssaySnapshot] = useState('');
  const [resultTab, setResultTab] = useState<'corrections' | 'upgrade'>('corrections');
  const [selectedCorrectionIdx, setSelectedCorrectionIdx] = useState<number | null>(null);
  const [copiedUpgrade, setCopiedUpgrade] = useState(false);
  const [isSpeakingUpgrade, setIsSpeakingUpgrade] = useState(false);

  // History & reward deduplication
  const [history, setHistory] = useState<StoredWritingSubmission[]>(() => loadHistory(uid));
  const lastRewardedSignatureRef = useRef<string>('');
  const resultSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHistory(loadHistory(uid));
  }, [uid]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Category prompts list
  const categoryPrompts = useMemo<WritingPromptItem[]>(() => {
    if (category === 'free_writing') return [];
    return WRITING_PROMPTS.filter((p) => p.category === category);
  }, [category]);

  const activePrompt = useMemo<WritingPromptItem | null>(() => {
    if (category === 'free_writing') return null;
    return categoryPrompts.find((p) => p.id === selectedPromptId) || categoryPrompts[0] || null;
  }, [category, categoryPrompts, selectedPromptId]);

  const activeCategoryMeta = useMemo(
    () => WRITING_CATEGORIES.find((c) => c.id === category) || WRITING_CATEGORIES[0],
    [category]
  );

  // Sync timer when prompt changes
  useEffect(() => {
    setTimerRunning(false);
    setTimerSeconds((activePrompt?.suggestedMinutes ?? 20) * 60);
  }, [activePrompt?.id, category]);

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

  const wordCount = useMemo(() => countWords(essay), [essay]);
  const recommendedMinWords = activePrompt?.minWords ?? 60;
  const wordProgressPct = Math.min(100, Math.round((wordCount / recommendedMinWords) * 100));

  const annotatedSegments = useMemo(() => {
    if (!evaluation) return [];
    return buildAnnotatedSegments(evaluatedEssaySnapshot, evaluation.corrections);
  }, [evaluatedEssaySnapshot, evaluation]);

  const handleSelectCategory = (nextCat: WritingTaskCategory) => {
    setCategory(nextCat);
    const meta = WRITING_CATEGORIES.find((c) => c.id === nextCat);
    if (meta) {
      setTargetLevel(meta.defaultTarget);
    }
    if (nextCat !== 'free_writing') {
      const first = WRITING_PROMPTS.find((p) => p.category === nextCat);
      if (first) setSelectedPromptId(first.id);
    }
    setEvalError(null);
  };

  const handleInsertPhrase = (phrase: string) => {
    setEssay((prev) => {
      const trimmedEnd = prev.trimEnd();
      if (!trimmedEnd) return `${phrase} `;
      const separator = /[\s(\["']$/.test(prev) ? '' : ' ';
      return `${prev}${separator}${phrase} `;
    });
  };

  const handleEvaluate = useCallback(async () => {
    const cleaned = essay.trim();
    const wc = countWords(cleaned);
    if (wc < 10) {
      setEvalError('Hãy viết ít nhất 10 từ tiếng Anh để AI có thể phân tích và chấm điểm chi tiết.');
      return;
    }

    stopSpeaking();
    setIsSpeakingUpgrade(false);
    setTimerRunning(false);
    setEvalError(null);
    setIsEvaluating(true);
    setSelectedCorrectionIdx(null);

    const promptTitle =
      category === 'free_writing'
        ? customPromptTitle.trim() || 'Bài viết tự do'
        : activePrompt?.titleVi || activeCategoryMeta.labelVi;

    const promptText =
      category === 'free_writing' ? customPromptText.trim() : activePrompt?.promptEn || '';

    try {
      const res = await fetch('/api/ai/writing-evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          essay: cleaned,
          promptTitle,
          promptText,
          taskType: category,
          targetLevel,
        }),
      });

      const data = await parseApiJsonResponse<WritingEvaluationResult>(
        res,
        'Không thể chấm bài viết lúc này. Vui lòng thử lại.'
      );

      setEvaluation(data);
      setEvaluatedEssaySnapshot(cleaned);
      setResultTab('corrections');
      playCorrectBeep();

      // Persist in per-user writing history
      const submission: StoredWritingSubmission = {
        id: `w_${Date.now()}`,
        taskType: category,
        targetLevel,
        promptTitle,
        promptText,
        essay: cleaned,
        evaluation: data,
        createdAt: Date.now(),
      };
      setHistory((prev) => {
        const next = [submission, ...prev].slice(0, 15);
        saveHistory(uid, next);
        return next;
      });

      // Award EXP once per distinct essay submission
      const signature = `${category}:${cleaned.slice(0, 140)}:${wc}`;
      if (lastRewardedSignatureRef.current !== signature) {
        lastRewardedSignatureRef.current = signature;
        awardBonusGems(0, 'Hoàn thành luyện viết & chấm bài AI', WRITING_REWARD_EXP);
      }

      window.setTimeout(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Lỗi kết nối máy chủ chấm bài AI. Vui lòng thử lại.';
      setEvalError(msg);
      addToast('error', msg);
    } finally {
      setIsEvaluating(false);
    }
  }, [
    essay,
    category,
    customPromptTitle,
    customPromptText,
    activePrompt,
    activeCategoryMeta.labelVi,
    targetLevel,
    uid,
    awardBonusGems,
    addToast,
  ]);

  const handleApplyAllCorrections = () => {
    if (!evaluation || !evaluatedEssaySnapshot) return;
    let updated = evaluatedEssaySnapshot;
    for (const corr of evaluation.corrections) {
      if (corr.original && corr.corrected && updated.includes(corr.original)) {
        updated = updated.replace(corr.original, corr.corrected);
      }
    }
    setEssay(updated);
    addToast('success', 'Đã áp dụng các đề xuất sửa lỗi vào khung viết. Bạn có thể chỉnh tiếp và chấm lại!');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyUpgrade = async () => {
    if (!evaluation?.upgradedVersion) return;
    try {
      await navigator.clipboard.writeText(evaluation.upgradedVersion);
      setCopiedUpgrade(true);
      addToast('success', 'Đã sao chép bài viết bản nâng cấp.');
      window.setTimeout(() => setCopiedUpgrade(false), 2000);
    } catch {
      addToast('error', 'Không thể sao chép tự động. Bạn có thể bôi đen và copy trực tiếp.');
    }
  };

  const handleToggleSpeakUpgrade = () => {
    if (!evaluation?.upgradedVersion) return;
    if (isSpeakingUpgrade) {
      stopSpeaking();
      setIsSpeakingUpgrade(false);
      return;
    }
    setIsSpeakingUpgrade(true);
    speakEnglish(evaluation.upgradedVersion, {
      accent: 'en-US',
      rate: 0.92,
      onEnd: () => setIsSpeakingUpgrade(false),
    });
  };

  const handleLoadHistoryItem = (item: StoredWritingSubmission) => {
    stopSpeaking();
    setIsSpeakingUpgrade(false);
    setCategory(item.taskType);
    setTargetLevel(item.targetLevel);
    if (item.taskType === 'free_writing') {
      setCustomPromptTitle(item.promptTitle);
      setCustomPromptText(item.promptText);
    } else {
      const matched = WRITING_PROMPTS.find((p) => p.titleVi === item.promptTitle);
      if (matched) setSelectedPromptId(matched.id);
    }
    setEssay(item.essay);
    setEvaluatedEssaySnapshot(item.essay);
    setEvaluation(item.evaluation);
    setResultTab('corrections');
    setSelectedCorrectionIdx(null);
    setShowHistory(false);
    setEvalError(null);
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(uid, next);
      return next;
    });
  };

  const circumference = 2 * Math.PI * 42;
  const dashOffset = evaluation ? circumference * (1 - evaluation.overallScore / 100) : circumference;

  const criterionRows = evaluation
    ? [
        {
          key: 'taskResponse',
          labelVi: 'Đáp ứng đề bài & Ý tưởng',
          data: evaluation.criteria.taskResponse,
        },
        {
          key: 'coherence',
          labelVi: 'Mạch lạc & Liên kết câu',
          data: evaluation.criteria.coherence,
        },
        {
          key: 'lexicalResource',
          labelVi: 'Vốn từ vựng & Collocations',
          data: evaluation.criteria.lexicalResource,
        },
        {
          key: 'grammarAccuracy',
          labelVi: 'Ngữ pháp & Chính tả',
          data: evaluation.criteria.grammarAccuracy,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Top Studio Header & Track Selector */}
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              AI Chấm &amp; Nâng Cấp Bài Viết Tiếng Anh
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Chấm điểm chi tiết theo 4 tiêu chí IELTS/CEFR, bôi màu từng lỗi sai trực tiếp và viết lại phiên bản chuẩn cao hơn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-medium whitespace-nowrap">Mục tiêu nâng cấp:</span>
              <select
                value={targetLevel}
                onChange={(e) => setTargetLevel(e.target.value as WritingTargetLevel)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00] cursor-pointer"
              >
                {WRITING_TARGET_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                showHistory
                  ? 'border-[#FF6B00] bg-amber-50 dark:bg-amber-950/50 text-[#D94E00] dark:text-[#FF8524]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Lịch sử ({history.length})
            </button>
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl">
          {WRITING_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                category === cat.id
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat.shortLabelVi}
            </button>
          ))}
        </div>
      </div>

      {/* Collapsible History Drawer */}
      {showHistory && (
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Lịch sử bài viết đã chấm gần đây
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Lưu cục bộ tối đa 15 bài gần nhất
            </span>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              Bạn chưa có bài viết nào được chấm. Hãy viết bài đầu tiên ở bên dưới và nhấn "Chấm bài &amp; Nâng cấp bằng AI".
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadHistoryItem(item)}
                    className="text-left flex-1 min-w-0 space-y-0.5 hover:opacity-85 transition-opacity cursor-pointer"
                  >
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {item.promptTitle}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Điểm: <strong className="text-slate-800 dark:text-slate-200">{item.evaluation.overallScore}/100</strong> · Band{' '}
                      <strong className="text-[#D94E00] dark:text-[#FF8524]">
                        {item.evaluation.ieltsBand.toFixed(1)}
                      </strong>{' '}
                      · {item.evaluation.estimatedCefr} · {item.evaluation.wordCount} từ ·{' '}
                      {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadHistoryItem(item)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Xem lại
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistoryItem(item.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      aria-label="Xóa bài viết khỏi lịch sử"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Two-Zone Workspace: Left = Prompt & Guidance, Right = Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Zone: Prompt Picker & Useful Expressions */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
          {category === 'free_writing' ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Đề bài của bạn (tùy chọn)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nhập đề bài hoặc chủ đề bạn muốn viết để AI chấm sát tiêu chí đáp ứng đề bài.
                </p>
              </div>
              <input
                type="text"
                value={customPromptTitle}
                onChange={(e) => setCustomPromptTitle(e.target.value)}
                placeholder="Tiêu đề ngắn (VD: Email xin nghỉ phép, IELTS Task 2...)"
                maxLength={180}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              />
              <textarea
                value={customPromptText}
                onChange={(e) => setCustomPromptText(e.target.value)}
                rows={4}
                maxLength={750}
                placeholder="Dán nội dung đề bài tiếng Anh (nếu có)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00] resize-y"
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Chọn đề bài luyện viết ({categoryPrompts.length} đề)
                </label>
                <select
                  value={activePrompt?.id || ''}
                  onChange={(e) => {
                    setSelectedPromptId(e.target.value);
                    setEvalError(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00] cursor-pointer"
                >
                  {categoryPrompts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titleVi}
                    </option>
                  ))}
                </select>
              </div>

              {activePrompt && (
                <>
                  <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Độ dài khuyên dùng: <strong className="text-slate-800 dark:text-slate-200">{activePrompt.minWords}–{activePrompt.maxWords} từ</strong> · Thời gian gợi ý:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{activePrompt.suggestedMinutes} phút</strong>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                      {activePrompt.promptEn}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {activePrompt.promptVi}
                    </p>
                  </div>

                  {/* Useful Phrases Helper */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setShowVocabHints((prev) => !prev)}
                      className="w-full flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Lightbulb className="w-3.5 h-3.5 text-[#FF6B00]" />
                        Cụm từ gợi ý ăn điểm (nhấn để chèn)
                      </span>
                      {showVocabHints ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </button>

                    {showVocabHints && (
                      <div className="space-y-1.5">
                        {activePrompt.usefulVocab.map((item) => (
                          <button
                            key={item.phrase}
                            type="button"
                            onClick={() => handleInsertPhrase(item.phrase)}
                            className="w-full text-left px-3 py-2 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 hover:border-[#FF6B00]/50 transition-colors cursor-pointer"
                          >
                            <div className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524]">
                              + {item.phrase}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.meaningVi}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Exam Countdown Timer */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <Clock className="w-4 h-4 text-slate-400" />
              <span>Đồng hồ viết bài:</span>
              <strong
                className={`font-mono text-sm ${
                  timerSeconds <= 120 && timerRunning
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatTimerClock(timerSeconds)}
              </strong>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTimerRunning((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {timerRunning ? 'Tạm dừng' : 'Bắt đầu'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerSeconds((activePrompt?.suggestedMinutes ?? 20) * 60);
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Đặt lại đồng hồ"
                title="Đặt lại đồng hồ"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Zone: Writing Editor */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <PenTool className="w-4 h-4 text-[#FF6B00]" />
              <span>Khung soạn thảo bài viết</span>
            </div>

            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span
                className={`font-semibold ${
                  wordCount >= recommendedMinWords
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {wordCount} / {recommendedMinWords}+ từ
              </span>
              {essay.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setEssay('');
                    setEvalError(null);
                  }}
                  className="text-slate-400 hover:text-rose-600 font-medium transition-colors cursor-pointer"
                >
                  Xóa nháp
                </button>
              )}
            </div>
          </div>

          {/* Word Count Progress Hairline */}
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                wordCount >= recommendedMinWords ? 'bg-emerald-500' : 'bg-[#FF6B00]'
              }`}
              style={{ width: `${wordProgressPct}%` }}
            />
          </div>

          <textarea
            value={essay}
            onChange={(e) => {
              setEssay(e.target.value);
              if (evalError) setEvalError(null);
            }}
            rows={12}
            placeholder="Viết bài tiếng Anh của bạn tại đây (tối thiểu 10 từ)... Ví dụ: mở bài nêu quan điểm, thân bài giải thích kèm ví dụ cụ thể và kết bài tóm tắt."
            className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-sm sm:text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B00] resize-y"
          />

          {evalError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/80 dark:bg-rose-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{evalError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hoàn thành chấm bài AI nhận thưởng <strong className="text-[#D94E00] dark:text-[#FF8524]">+{WRITING_REWARD_EXP} Exp</strong>.
            </p>

            <button
              type="button"
              disabled={isEvaluating || wordCount < 10}
              onClick={() => void handleEvaluate()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] disabled:opacity-50 text-white text-sm font-bold transition-colors shadow-[0_0_18px_rgba(255,107,0,0.26)] whitespace-nowrap cursor-pointer"
            >
              {isEvaluating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  AI đang chấm bài &amp; phân tích...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  Chấm bài &amp; Nâng cấp bằng AI
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Evaluation & Upgrade Report Section */}
      {evaluation && (
        <div ref={resultSectionRef} className="space-y-6">
          {/* Scoreboard & 4-Criteria Rubric Matrix */}
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
              {/* Circular Score Gauge */}
              <div className="flex items-center gap-5 shrink-0">
                <div className="relative w-24 h-24">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="8"
                      className="text-slate-200 dark:text-slate-800"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke={getScoreStroke(evaluation.overallScore)}
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-700 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
                      {evaluation.overallScore}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      / 100
                    </span>
                  </div>
                </div>

                <div className="space-y-1 tabular-nums">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Ước lượng IELTS Band
                  </div>
                  <div className="text-3xl font-extrabold text-[#D94E00] dark:text-[#FF8524] leading-none">
                    {evaluation.ieltsBand.toFixed(1)}
                  </div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Trình độ CEFR: {evaluation.estimatedCefr} · {evaluation.wordCount} từ
                  </div>
                </div>
              </div>

              {/* Executive Summary */}
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <Award className="w-4 h-4" />
                  <span>Nhận xét tổng quan từ Giám khảo AI</span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {evaluation.summaryVi}
                </p>
              </div>
            </div>

            {/* 4 Criteria Breakdown Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {criterionRows.map((row) => (
                <div
                  key={row.key}
                  className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 tabular-nums">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {row.labelVi}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {row.data.score}/100 · Band {row.data.band.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${row.data.score}%`,
                        backgroundColor: getScoreStroke(row.data.score),
                      }}
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {row.data.commentVi}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Deep Dive Tabs: Inline Corrections vs Upgraded Version */}
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl self-start">
                <button
                  type="button"
                  onClick={() => setResultTab('corrections')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    resultTab === 'corrections'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Bôi màu sửa lỗi ({evaluation.corrections.length})
                </button>
                <button
                  type="button"
                  onClick={() => setResultTab('upgrade')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    resultTab === 'upgrade'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Bản nâng cấp ({targetLevel})
                </button>
              </div>

              {resultTab === 'corrections' && evaluation.corrections.length > 0 && (
                <button
                  type="button"
                  onClick={handleApplyAllCorrections}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer self-start sm:self-auto"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Áp dụng tất cả sửa lỗi vào khung viết
                </button>
              )}

              {resultTab === 'upgrade' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleSpeakUpgrade}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#FF6B00]" />
                    {isSpeakingUpgrade ? 'Dừng đọc' : 'Nghe bản nâng cấp'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyUpgrade()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    {copiedUpgrade ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedUpgrade ? 'Đã sao chép' : 'Sao chép'}
                  </button>
                </div>
              )}
            </div>

            {resultTab === 'corrections' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Inline Highlighted Original Essay */}
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Bài gốc của bạn (nhấn vào cụm từ được tô màu để xem giải thích):
                    </span>
                    <div className="flex flex-wrap items-center gap-3 text-[11px]">
                      <span className="text-rose-600 dark:text-rose-400 font-semibold">■ Ngữ pháp</span>
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">■ Từ vựng</span>
                      <span className="text-sky-600 dark:text-sky-400 font-semibold">■ Chính tả</span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold">■ Diễn đạt</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 sm:p-5 text-sm sm:text-[15px] leading-8 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {annotatedSegments.map((seg, idx) => {
                      if (seg.correctionIndex === null) {
                        return <span key={idx}>{seg.text}</span>;
                      }
                      const corr = evaluation.corrections[seg.correctionIndex];
                      const style = CORRECTION_CATEGORY_META[corr.category] || CORRECTION_CATEGORY_META.grammar;
                      const isActive = selectedCorrectionIdx === seg.correctionIndex;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedCorrectionIdx(seg.correctionIndex)}
                          className={`inline rounded px-1 py-0.5 mx-0.5 font-medium transition-all cursor-pointer text-left ${style.inlineClass} ${
                            isActive ? style.activeInlineClass : ''
                          }`}
                          title={`Đề xuất sửa: ${corr.corrected}`}
                        >
                          {seg.text}
                          <sup className="ml-0.5 text-[10px] font-bold opacity-80">
                            {seg.correctionIndex + 1}
                          </sup>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Detailed Corrections List */}
                <div className="lg:col-span-5 space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {evaluation.corrections.length === 0 ? (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>Bài viết không có lỗi ngữ pháp hay chính tả đáng kể! Hãy xem tab Bản nâng cấp để học thêm cách diễn đạt tự nhiên hơn.</span>
                    </div>
                  ) : (
                    evaluation.corrections.map((corr, idx) => {
                      const style =
                        CORRECTION_CATEGORY_META[corr.category] || CORRECTION_CATEGORY_META.grammar;
                      const isActive = selectedCorrectionIdx === idx;
                      return (
                        <div
                          key={`${corr.original}-${idx}`}
                          onClick={() => setSelectedCorrectionIdx(idx)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedCorrectionIdx(idx);
                            }
                          }}
                          className={`rounded-xl border p-3.5 space-y-2 transition-all cursor-pointer ${style.cardBorderClass} ${
                            isActive ? 'ring-2 ring-[#FF6B00]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className={`font-bold ${style.badgeTextClass}`}>
                              #{idx + 1} · {style.labelVi}
                            </span>
                            <AlertTriangle className={`w-3.5 h-3.5 ${style.badgeTextClass}`} />
                          </div>

                          <div className="text-xs sm:text-sm space-y-1">
                            <div className="text-rose-700 dark:text-rose-300 line-through">
                              {corr.original}
                            </div>
                            <div className="flex items-start gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                              <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{corr.corrected}</span>
                            </div>
                          </div>

                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {corr.explanationVi}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* Upgraded Version View */
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Rewritten Upgraded Essay */}
                  <div className="lg:col-span-7 space-y-2.5">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Phiên bản nâng cấp chuẩn <strong className="text-[#D94E00] dark:text-[#FF8524]">{targetLevel}</strong> (giữ nguyên ý tưởng gốc của bạn):
                    </div>
                    <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-5 text-sm sm:text-[15px] leading-8 text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                      {evaluation.upgradedVersion}
                    </div>
                  </div>

                  {/* Upgrade Highlights & Key Vocabulary */}
                  <div className="lg:col-span-5 space-y-5">
                    {evaluation.upgradeHighlightsVi.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" />
                          Vì sao bản nâng cấp đạt điểm cao hơn?
                        </h4>
                        <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {evaluation.upgradeHighlightsVi.map((point, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {evaluation.upgradedVocab.length > 0 && (
                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-[#FF6B00]" />
                          Từ vựng &amp; cụm từ đắt giá trong bài nâng cấp
                        </h4>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                          {evaluation.upgradedVocab.map((v, idx) => (
                            <div
                              key={`${v.word}-${idx}`}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-950/60"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-baseline gap-2">
                                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                    {v.word}
                                  </span>
                                  {v.ipa && (
                                    <span className="text-[11px] font-mono text-[#D94E00] dark:text-[#FF8524]">
                                      {v.ipa}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {v.meaningVi}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => speakEnglish(v.word)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 shrink-0 cursor-pointer"
                                aria-label={`Nghe phát âm ${v.word}`}
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
