import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  XCircle,
} from 'lucide-react';
import { ConfettiCelebration } from '../ConfettiCelebration';
import {
  GUARD_DUTY_FINAL_QUIZ,
  GUARD_DUTY_QUIZ_DOMAINS,
  type GuardDutyQuizDifficulty,
  type GuardDutyQuizDomain,
  type GuardDutySituationalQuestion,
} from '../../data';
import {
  playCorrectBeep,
  playMissionCompleteChime,
  playWrongTone,
} from '../../utils/cockpitAudio';
import { shuffleArray } from '../../utils/helpers';
import { speakEnglish, type SpeechAccent } from '../../utils/speech';

export interface GuardDutyQuizSavedStats {
  bestScore: number;
  bestCorrect: number;
  bestTotal: number;
  attempts: number;
  lastAttemptAt: string;
}

type DomainFilter = 'all' | GuardDutyQuizDomain;
type QuizPhase = 'intro' | 'active' | 'result';
type ReviewFilter = 'all' | 'mistakes';

interface ShuffledGuardQuestion extends GuardDutySituationalQuestion {
  shuffledOptions: string[];
  shuffledCorrectIndex: number;
}

const STORAGE_PREFIX = 'pilot_esp_guard_final_quiz_v1_';

export function loadGuardDutyQuizStats(uid?: string): GuardDutyQuizSavedStats | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${uid || 'guest'}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuardDutyQuizSavedStats>;
    if (typeof parsed.bestScore !== 'number' || typeof parsed.attempts !== 'number') {
      return null;
    }
    return {
      bestScore: parsed.bestScore,
      bestCorrect: typeof parsed.bestCorrect === 'number' ? parsed.bestCorrect : 0,
      bestTotal: typeof parsed.bestTotal === 'number' ? parsed.bestTotal : GUARD_DUTY_FINAL_QUIZ.length,
      attempts: parsed.attempts,
      lastAttemptAt: typeof parsed.lastAttemptAt === 'string' ? parsed.lastAttemptAt : '',
    };
  } catch {
    return null;
  }
}

function saveGuardDutyQuizStats(
  uid: string | undefined,
  score: number,
  correct: number,
  total: number
): GuardDutyQuizSavedStats {
  const prev = loadGuardDutyQuizStats(uid);
  const next: GuardDutyQuizSavedStats = {
    bestScore: prev ? Math.max(prev.bestScore, score) : score,
    bestCorrect: prev && prev.bestScore > score ? prev.bestCorrect : correct,
    bestTotal: prev && prev.bestScore > score ? prev.bestTotal : total,
    attempts: (prev?.attempts ?? 0) + 1,
    lastAttemptAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${uid || 'guest'}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

function buildShuffledQuestions(
  source: GuardDutySituationalQuestion[],
  shouldShuffleQuestions: boolean
): ShuffledGuardQuestion[] {
  const ordered = shouldShuffleQuestions ? shuffleArray(source) : [...source];
  return ordered.map((q) => {
    const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
    const shuffled = shuffleArray(indexed);
    return {
      ...q,
      shuffledOptions: shuffled.map((item) => item.text),
      shuffledCorrectIndex: shuffled.findIndex((item) => item.isCorrect),
    };
  });
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function difficultyLabelVi(difficulty: GuardDutyQuizDifficulty): string {
  if (difficulty === 'critical') return 'Tình huống khẩn cấp';
  if (difficulty === 'advanced') return 'Nâng cao';
  return 'Chuẩn nghiệp vụ';
}

function getRatingVi(score: number): { label: string; summary: string; colorClass: string } {
  if (score >= 90) {
    return {
      label: 'Xuất sắc · Sẵn sàng thực chiến',
      summary: 'Bạn làm chủ xuất sắc khẩu lệnh bộ đàm, quy trình bảo vệ yếu nhân và xử lý tình huống khẩn cấp bằng tiếng Anh.',
      colorClass: 'text-emerald-600 dark:text-emerald-400',
    };
  }
  if (score >= 75) {
    return {
      label: 'Tốt · Nắm vững nghiệp vụ',
      summary: 'Bạn xử lý chắc tay phần lớn tình huống thực tế. Hãy xem lại một vài câu chưa đúng để đạt điểm tuyệt đối.',
      colorClass: 'text-sky-600 dark:text-sky-400',
    };
  }
  if (score >= 60) {
    return {
      label: 'Đạt yêu cầu',
      summary: 'Nền tảng đã ổn. Nên luyện nghe thêm phần lời thoại bộ đàm và ôn lại các mẫu câu điều phối khẩn cấp.',
      colorClass: 'text-amber-600 dark:text-amber-400',
    };
  }
  return {
    label: 'Cần ôn tập thêm',
    summary: 'Hãy ôn lại từ vựng và mẫu câu ở 3 bài học chuyên ngành Công tác Cảnh vệ rồi thực hiện lại bài kiểm tra này.',
    colorClass: 'text-rose-600 dark:text-rose-400',
  };
}

interface GuardDutyFinalQuizProps {
  uid?: string;
  accent: SpeechAccent;
  onStatsUpdated?: (stats: GuardDutyQuizSavedStats) => void;
}

export function GuardDutyFinalQuiz({ uid, accent, onStatsUpdated }: GuardDutyFinalQuizProps) {
  const [domainFilter, setDomainFilter] = useState<DomainFilter>('all');
  const [shuffleOrder, setShuffleOrder] = useState(true);
  const [phase, setPhase] = useState<QuizPhase>('intro');
  const [questions, setQuestions] = useState<ShuffledGuardQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [confettiKey, setConfettiKey] = useState(0);
  const [savedStats, setSavedStats] = useState<GuardDutyQuizSavedStats | null>(() =>
    loadGuardDutyQuizStats(uid)
  );
  const startTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    setSavedStats(loadGuardDutyQuizStats(uid));
  }, [uid]);

  useEffect(() => {
    if (phase !== 'active') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const selectedPool = useMemo(() => {
    if (domainFilter === 'all') return GUARD_DUTY_FINAL_QUIZ;
    return GUARD_DUTY_FINAL_QUIZ.filter((q) => q.domain === domainFilter);
  }, [domainFilter]);

  const currentQ = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const totalCount = questions.length;
  const progressPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  const summary = useMemo(() => {
    let correct = 0;
    const byDomain: Record<GuardDutyQuizDomain, { correct: number; total: number }> = {
      vip: { correct: 0, total: 0 },
      key_area: { correct: 0, total: 0 },
      contingency: { correct: 0, total: 0 },
    };
    for (const q of questions) {
      byDomain[q.domain].total += 1;
      if (answers[q.id] === q.shuffledCorrectIndex) {
        correct += 1;
        byDomain[q.domain].correct += 1;
      }
    }
    const wrong = Math.max(0, totalCount - correct);
    const score = totalCount > 0 ? Math.round((correct / totalCount) * 100) : 0;
    return { correct, wrong, score, byDomain };
  }, [questions, answers, totalCount]);

  const reviewItems = useMemo(() => {
    return questions.map((q, idx) => {
      const picked = answers[q.id];
      const isCorrect = picked === q.shuffledCorrectIndex;
      return { q, number: idx + 1, picked, isCorrect };
    });
  }, [questions, answers]);

  const mistakeItems = useMemo(
    () => reviewItems.filter((item) => !item.isCorrect),
    [reviewItems]
  );

  const visibleReviewItems = reviewFilter === 'mistakes' ? mistakeItems : reviewItems;

  const startQuiz = (customSource?: GuardDutySituationalQuestion[]) => {
    const source = customSource ?? selectedPool;
    const built = buildShuffledQuestions(source, shuffleOrder);
    setQuestions(built);
    setCurrentIdx(0);
    setAnswers({});
    setElapsedSeconds(0);
    setReviewFilter('all');
    startTimeRef.current = Date.now();
    setPhase('active');
  };

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (answers[questionId] !== undefined) return;
    const q = questions.find((item) => item.id === questionId);
    if (q) {
      if (optionIdx === q.shuffledCorrectIndex) {
        playCorrectBeep();
      } else {
        playWrongTone();
      }
    }
    setAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
  };

  const handleSubmit = () => {
    if (answeredCount < totalCount) {
      const firstUnanswered = questions.findIndex((q) => answers[q.id] === undefined);
      if (firstUnanswered >= 0) setCurrentIdx(firstUnanswered);
      return;
    }
    const duration = Math.max(1, Math.floor((Date.now() - startTimeRef.current) / 1000));
    setElapsedSeconds(duration);
    setPhase('result');
    setReviewFilter('all');

    // Only update overall best score when taking the full 15-question comprehensive test
    if (totalCount === GUARD_DUTY_FINAL_QUIZ.length) {
      const updated = saveGuardDutyQuizStats(uid, summary.score, summary.correct, totalCount);
      setSavedStats(updated);
      onStatsUpdated?.(updated);
    }

    if (summary.score >= 80) {
      setConfettiKey((k) => k + 1);
      playMissionCompleteChime();
    }
  };

  if (phase === 'intro') {
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                <ShieldCheck className="w-4 h-4" />
                <span>KIỂM TRA TỔNG HỢP · GUARD DUTY &amp; VIP PROTECTION</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Đánh giá năng lực xử lý tình huống tiếng Anh Công tác Cảnh vệ
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Gồm <strong>15 câu hỏi tình huống thực tế bằng tiếng Anh</strong> (có phát âm giọng Mỹ/Anh chuẩn bộ đàm)
                bao phủ đầy đủ 3 trụ cột nghiệp vụ: bảo vệ yếu nhân, kiểm soát khu vực trọng yếu và ứng phó sự kiện đặc biệt / khẩn cấp.
              </p>
            </div>

            {savedStats && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 px-4 py-3 shrink-0 min-w-[170px]">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Thành tích tốt nhất (Full)
                </div>
                <div className="text-2xl font-extrabold text-[#D94E00] dark:text-[#FF8524] tabular-nums mt-0.5">
                  {savedStats.bestScore}%
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {savedStats.bestCorrect}/{savedStats.bestTotal} câu · {savedStats.attempts} lượt thi
                </div>
              </div>
            )}
          </div>

          {/* 3 Domain Coverage Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {GUARD_DUTY_QUIZ_DOMAINS.map((d) => {
              const count = GUARD_DUTY_FINAL_QUIZ.filter((q) => q.domain === d.id).length;
              const isPicked = domainFilter === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDomainFilter(isPicked ? 'all' : d.id)}
                  className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                    isPicked
                      ? 'border-[#FF6B00] bg-[#FF6B00]/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-[#FF6B00]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                    <span>{d.shortLabelVi}</span>
                    <span>{count} tình huống</span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white mt-1.5 leading-snug">
                    {d.labelEn}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    {d.descriptionVi}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Scope selector & Launch */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setDomainFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  domainFilter === 'all'
                    ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Tổng hợp đủ 15 câu
              </button>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={shuffleOrder}
                  onChange={(e) => setShuffleOrder(e.target.checked)}
                  className="accent-[#FF6B00] w-4 h-4 rounded"
                />
                Trộn ngẫu nhiên thứ tự câu hỏi
              </label>
            </div>

            <button
              type="button"
              onClick={() => startQuiz()}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-extrabold transition-colors shadow-[0_0_20px_rgba(255,107,0,0.28)] cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                Bắt đầu kiểm tra ({selectedPool.length} tình huống)
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'result') {
    const rating = getRatingVi(summary.score);
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <ConfettiCelebration triggerKey={confettiKey} intensity="grand" />

        {/* Result Hero Card */}
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                <Award className="w-4 h-4" />
                <span>KẾT QUẢ KIỂM TRA TỔNG HỢP · CÔNG TÁC CẢNH VỆ</span>
              </div>
              <h3 className={`text-2xl sm:text-3xl font-extrabold ${rating.colorClass}`}>
                {rating.label}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {rating.summary}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 px-6 py-4 text-center shrink-0">
              <div className="text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {summary.score}%
              </div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {summary.correct}/{totalCount} câu đúng · {formatTimer(elapsedSeconds)}
              </div>
            </div>
          </div>

          {/* Domain Mastery Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            {GUARD_DUTY_QUIZ_DOMAINS.map((d) => {
              const stat = summary.byDomain[d.id];
              if (stat.total === 0) return null;
              const pct = Math.round((stat.correct / stat.total) * 100);
              return (
                <div
                  key={d.id}
                  className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-800 dark:text-slate-200">{d.shortLabelVi}</span>
                    <span className="text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                      {stat.correct}/{stat.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 80 ? 'bg-emerald-500' : pct >= 60 ? 'bg-[#FF6B00]' : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => startQuiz(selectedPool)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Làm lại đề này
            </button>
            {mistakeItems.length > 0 && (
              <button
                type="button"
                onClick={() => startQuiz(mistakeItems.map((m) => GUARD_DUTY_FINAL_QUIZ.find((raw) => raw.id === m.q.id) || m.q))}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-bold hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                Luyện lại {mistakeItems.length} câu chưa đúng
              </button>
            )}
            <button
              type="button"
              onClick={() => setPhase('intro')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Chọn lại phạm vi đề
            </button>
          </div>
        </div>

        {/* Detailed Answer Review */}
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
              Xem lại chi tiết từng tình huống
            </h4>
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70">
              <button
                type="button"
                onClick={() => setReviewFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  reviewFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Tất cả ({reviewItems.length})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter('mistakes')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  reviewFilter === 'mistakes'
                    ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Câu sai ({mistakeItems.length})
              </button>
            </div>
          </div>

          {visibleReviewItems.length === 0 ? (
            <div className="py-8 text-center text-sm text-emerald-600 dark:text-emerald-400 font-semibold">
              Tuyệt vời! Bạn không làm sai câu nào trong lượt kiểm tra này.
            </div>
          ) : (
            <div className="space-y-4">
              {visibleReviewItems.map((item) => (
                <div
                  key={item.q.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                      Tình huống {item.number} · {item.q.domainLabelVi}
                    </span>
                    {item.isCorrect ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Chính xác
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                        <XCircle className="w-3.5 h-3.5" />
                        Chưa chính xác
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.q.titleVi}
                  </p>
                  <p className="text-xs font-serif text-slate-700 dark:text-slate-300 leading-relaxed">
                    &ldquo;{item.q.scenarioEn}&rdquo;
                  </p>
                  {!item.isCorrect && item.picked !== undefined && (
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      <strong>Bạn đã chọn:</strong> {item.q.shuffledOptions[item.picked]}
                    </p>
                  )}
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    <strong>Đáp án chuẩn:</strong> {item.q.shuffledOptions[item.q.shuffledCorrectIndex]}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.q.explanationVi}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Key Phrase: &ldquo;{item.q.keyPhraseEn}&rdquo;
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglish(item.q.keyPhraseEn, { accent })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] text-xs font-bold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Nghe
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ACTIVE QUIZ PHASE
  if (!currentQ) return null;
  const pickedOption = answers[currentQ.id];
  const isAnswered = pickedOption !== undefined;
  const isCorrect = pickedOption === currentQ.shuffledCorrectIndex;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Progress & Timer Strip */}
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
            <span>
              Tình huống {currentIdx + 1} / {totalCount}
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500 dark:text-slate-400 font-semibold">
              Đã trả lời {answeredCount}/{totalCount}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#FF6B00]" />
              {formatTimer(elapsedSeconds)}
            </div>
            <button
              type="button"
              onClick={() => setPhase('intro')}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              Thoát
            </button>
          </div>
        </div>

        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#FF6B00] to-[#FF9A3C] rounded-full transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {questions.map((q, idx) => {
            const ans = answers[q.id];
            const active = idx === currentIdx;
            const style =
              ans === undefined
                ? active
                  ? 'border-[#FF6B00] bg-amber-50 dark:bg-amber-950/60 text-[#D94E00] dark:text-[#FF8524]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                : ans === q.shuffledCorrectIndex
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300';
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`w-8 h-8 rounded-lg border text-xs font-mono font-semibold transition-colors cursor-pointer ${style} ${
                  active ? 'ring-2 ring-[#FF6B00]/40' : ''
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Situational Question Card */}
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
            {currentQ.domainLabelVi} · {difficultyLabelVi(currentQ.difficulty)}
          </span>
          <span className="text-slate-500 dark:text-slate-400 font-semibold">
            {currentQ.titleVi}
          </span>
        </div>

        {/* Tactical English Scenario Briefing Box */}
        <div className="rounded-2xl bg-[#091526] text-white border border-slate-700/80 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#FF8524]">
              <Radio className="w-3.5 h-3.5" />
              {currentQ.speakerLabel}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => speakEnglish(currentQ.scenarioEn, { accent, rate: 0.94 })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Nghe tình huống
              </button>
              <button
                type="button"
                onClick={() => speakEnglish(currentQ.scenarioEn, { accent, rate: 0.74 })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 text-slate-200 hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                Nghe chậm
              </button>
            </div>
          </div>
          <p className="text-sm sm:text-base font-serif leading-relaxed text-slate-100">
            {currentQ.scenarioEn}
          </p>
        </div>

        <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
          {currentQ.questionEn}
        </h4>

        {/* 4 Response Options */}
        <div className="space-y-3">
          {currentQ.shuffledOptions.map((optText, idx) => {
            const letter = String.fromCharCode(65 + idx);
            const isSelected = pickedOption === idx;
            const isRight = idx === currentQ.shuffledCorrectIndex;

            let cls =
              'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-[#FF6B00] hover:bg-amber-50/40 dark:hover:bg-slate-800';
            if (isAnswered) {
              if (isRight) {
                cls =
                  'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200 font-semibold';
              } else if (isSelected) {
                cls =
                  'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-950 dark:text-rose-200';
              } else {
                cls =
                  'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500';
              }
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={isAnswered}
                onClick={() => handleSelectOption(currentQ.id, idx)}
                className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm leading-relaxed transition-colors flex items-start justify-between gap-3 ${cls} ${
                  isAnswered ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-xs mt-0.5 text-[#D94E00] dark:text-[#FF8524] shrink-0">
                    {letter}.
                  </span>
                  <span>{optText}</span>
                </span>
                {isAnswered && isRight && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                )}
                {isAnswered && isSelected && !isRight && (
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>

        {/* Instant Explanation & Key Phrase */}
        {isAnswered && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="space-y-1.5">
              <div
                className={`text-sm font-bold ${
                  isCorrect
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isCorrect
                  ? 'Chính xác! Xử lý đúng quy trình nghiệp vụ Cảnh vệ.'
                  : 'Chưa chính xác — xem phân tích tình huống bên dưới:'}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {currentQ.explanationVi}
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#FF6B00]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                  MẪU CÂU NGHIỆP VỤ CẦN NHỚ (KEY PHRASE)
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  &ldquo;{currentQ.keyPhraseEn}&rdquo;
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {currentQ.keyPhraseVi}
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakEnglish(currentQ.keyPhraseEn, { accent })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] text-xs font-bold hover:bg-[#FF6B00]/20 transition-colors whitespace-nowrap self-start sm:self-center cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                Đọc mẫu câu
              </button>
            </div>
          </div>
        )}

        {/* Navigation Bar */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Câu trước
          </button>

          <div className="flex items-center gap-2.5">
            {currentIdx < totalCount - 1 && (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(totalCount - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Câu tiếp theo
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
            {(answeredCount === totalCount || currentIdx === totalCount - 1) && (
              <button
                type="button"
                onClick={handleSubmit}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-bold transition-colors shadow-[0_0_16px_rgba(255,107,0,0.22)] cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Nộp bài &amp; Xem kết quả
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
