import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Flame,
  Gauge,
  Play,
  RotateCcw,
  Square,
  Timer,
  Trophy,
  Volume2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { VocabularyItem } from '../types';
import {
  playCorrectBeep,
  playMissionCompleteChime,
  playWrongTone,
} from '../utils/cockpitAudio';
import { shuffleArray } from '../utils/helpers';
import confetti from '../utils/safeConfetti';
import { speakEnglish } from '../utils/speech';

export type SpeedDurationSec = 30 | 60 | 90;
export type SpeedDirection = 'en_to_vi' | 'vi_to_en' | 'mixed';

interface VocabSpeedTestProps {
  pool: VocabularyItem[];
  sourceKey: string;
  sourceLabel: string;
}

interface GeneratedSpeedQuestion {
  id: string;
  vocab: VocabularyItem;
  direction: 'en_to_vi' | 'vi_to_en';
  promptText: string;
  promptSub?: string;
  options: string[];
  correctIndex: number;
}

interface SpeedMistakeItem {
  questionNumber: number;
  question: GeneratedSpeedQuestion;
  chosenIndex: number;
}

interface SpeedBestRecord {
  bestPoints: number;
  bestCorrect: number;
  bestStreak: number;
}

const STORAGE_PREFIX = 'pilot_vocab_speed_test_best_v1';
const DURATION_OPTIONS: Array<{ sec: SpeedDurationSec; label: string; tag: string }> = [
  { sec: 30, label: '30 giây', tag: 'Siêu tốc' },
  { sec: 60, label: '60 giây', tag: 'Tiêu chuẩn' },
  { sec: 90, label: '90 giây', tag: 'Bền bỉ' },
];

const DIRECTION_OPTIONS: Array<{ id: SpeedDirection; label: string }> = [
  { id: 'en_to_vi', label: 'Anh → Việt' },
  { id: 'vi_to_en', label: 'Việt → Anh' },
  { id: 'mixed', label: 'Hỗn hợp' },
];

function getStorageKey(sourceKey: string, duration: SpeedDurationSec): string {
  return `${STORAGE_PREFIX}::${sourceKey}::${duration}`;
}

function loadBestRecord(sourceKey: string, duration: SpeedDurationSec): SpeedBestRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(sourceKey, duration));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SpeedBestRecord>;
    if (typeof parsed.bestPoints !== 'number') return null;
    return {
      bestPoints: Math.max(0, Math.floor(parsed.bestPoints)),
      bestCorrect: Math.max(0, Math.floor(parsed.bestCorrect ?? 0)),
      bestStreak: Math.max(0, Math.floor(parsed.bestStreak ?? 0)),
    };
  } catch {
    return null;
  }
}

function saveBestRecord(sourceKey: string, duration: SpeedDurationSec, record: SpeedBestRecord) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(sourceKey, duration), JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

function buildSingleQuestion(
  target: VocabularyItem,
  allPool: VocabularyItem[],
  directionMode: SpeedDirection,
  nonce: number
): GeneratedSpeedQuestion {
  const dir: 'en_to_vi' | 'vi_to_en' =
    directionMode === 'mixed'
      ? Math.random() < 0.5
        ? 'en_to_vi'
        : 'vi_to_en'
      : directionMode;

  const isEnToVi = dir === 'en_to_vi';
  const correctValue = isEnToVi ? target.meaningVi : target.word;

  const distractorValues: string[] = [];
  const used = new Set<string>([correctValue.trim().toLowerCase()]);
  for (const candidate of shuffleArray(allPool)) {
    if (candidate.id === target.id) continue;
    const val = isEnToVi ? candidate.meaningVi : candidate.word;
    const norm = val.trim().toLowerCase();
    if (!norm || used.has(norm)) continue;
    used.add(norm);
    distractorValues.push(val);
    if (distractorValues.length >= 3) break;
  }

  const options = shuffleArray([correctValue, ...distractorValues]);
  return {
    id: `${target.id}-${nonce}`,
    vocab: target,
    direction: dir,
    promptText: isEnToVi ? target.word : target.meaningVi,
    promptSub: isEnToVi ? target.ipa : target.partOfSpeech,
    options,
    correctIndex: options.indexOf(correctValue),
  };
}

function getStreakMultiplier(streak: number): number {
  if (streak >= 10) return 3;
  if (streak >= 6) return 2;
  if (streak >= 3) return 1.5;
  return 1;
}

export function VocabSpeedTest({ pool, sourceKey, sourceLabel }: VocabSpeedTestProps) {
  const { awardBonusGems } = useApp();

  const [durationSec, setDurationSec] = useState<SpeedDurationSec>(60);
  const [directionMode, setDirectionMode] = useState<SpeedDirection>('en_to_vi');
  const [phase, setPhase] = useState<'ready' | 'running' | 'finished'>('ready');

  // Active round states
  const [remainingMs, setRemainingMs] = useState<number>(60_000);
  const [currentQuestion, setCurrentQuestion] = useState<GeneratedSpeedQuestion | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [points, setPoints] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [bonusTimeToast, setBonusTimeToast] = useState<string | null>(null);
  const [lastPointsDelta, setLastPointsDelta] = useState<{ key: number; label: string; positive: boolean } | null>(null);
  const [mistakes, setMistakes] = useState<SpeedMistakeItem[]>([]);
  const [showMistakes, setShowMistakes] = useState(false);
  const [isNewBest, setIsNewBest] = useState(false);
  const [earnedExp, setEarnedExp] = useState(0);
  const [elapsedRoundMs, setElapsedRoundMs] = useState(0);

  const [bestRecord, setBestRecord] = useState<SpeedBestRecord | null>(() =>
    loadBestRecord(sourceKey, 60)
  );

  // Refs for accurate timer & seamless queue cycling
  const queueRef = useRef<VocabularyItem[]>([]);
  const questionNonceRef = useRef(0);
  const questionStartMsRef = useRef<number>(Date.now());
  const roundStartMsRef = useRef<number>(Date.now());
  const endTimestampMsRef = useRef<number>(Date.now());
  const advanceTimerRef = useRef<number | null>(null);
  const bonusToastTimerRef = useRef<number | null>(null);
  const finishedOnceRef = useRef(false);

  // Sync best record whenever source or duration changes; also reset to ready if source changes
  useEffect(() => {
    setBestRecord(loadBestRecord(sourceKey, durationSec));
  }, [sourceKey, durationSec]);

  useEffect(() => {
    setPhase('ready');
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, [sourceKey]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
      if (bonusToastTimerRef.current !== null) window.clearTimeout(bonusToastTimerRef.current);
    };
  }, []);

  const pullNextQuestion = useCallback(
    (dirMode: SpeedDirection): GeneratedSpeedQuestion | null => {
      if (pool.length < 4) return null;
      if (queueRef.current.length === 0) {
        queueRef.current = shuffleArray(pool);
      }
      const nextVocab = queueRef.current.shift()!;
      questionNonceRef.current += 1;
      return buildSingleQuestion(nextVocab, pool, dirMode, questionNonceRef.current);
    },
    [pool]
  );

  // Latest stats ref so finishRound always reads exact final values
  const statsRef = useRef({ points: 0, correctCount: 0, maxStreak: 0 });
  statsRef.current = { points, correctCount, maxStreak };

  const finishRound = useCallback(() => {
    if (finishedOnceRef.current) return;
    finishedOnceRef.current = true;
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }

    const elapsed = Math.max(1000, Date.now() - roundStartMsRef.current);
    setElapsedRoundMs(elapsed);
    setRemainingMs(0);
    setPhase('finished');

    const { points: finalPoints, correctCount: finalCorrect, maxStreak: finalMaxStreak } = statsRef.current;

    // Check & persist personal best
    const prevBest = loadBestRecord(sourceKey, durationSec);
    const beatRecord =
      finalPoints > 0 && (!prevBest || finalPoints > prevBest.bestPoints);
    const nextBest: SpeedBestRecord = {
      bestPoints: Math.max(prevBest?.bestPoints ?? 0, finalPoints),
      bestCorrect: Math.max(prevBest?.bestCorrect ?? 0, finalCorrect),
      bestStreak: Math.max(prevBest?.bestStreak ?? 0, finalMaxStreak),
    };
    if (finalPoints > 0) {
      saveBestRecord(sourceKey, durationSec, nextBest);
      setBestRecord(nextBest);
    }
    setIsNewBest(beatRecord);

    // Award real EXP based on correct answers & streak (capped at 60 EXP per round)
    const computedExp =
      finalCorrect > 0
        ? Math.min(60, finalCorrect * 2 + Math.floor(finalMaxStreak / 3) * 3)
        : 0;
    setEarnedExp(computedExp);

    if (computedExp > 0) {
      awardBonusGems(
        0,
        `Hoàn thành Thi thử tốc độ ${durationSec}s (${finalCorrect} câu đúng)`,
        computedExp
      );
    }

    if (finalCorrect > 0) {
      playMissionCompleteChime();
    }
    if (beatRecord) {
      void confetti({
        particleCount: 70,
        spread: 72,
        origin: { y: 0.6 },
        disableForReducedMotion: true,
        colors: ['#FF6B00', '#F59E0B', '#10B981', '#38BDF8'],
      });
    }
  }, [sourceKey, durationSec, awardBonusGems]);

  // High-precision countdown loop while running
  useEffect(() => {
    if (phase !== 'running') return;
    const interval = window.setInterval(() => {
      const left = Math.max(0, endTimestampMsRef.current - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(interval);
        finishRound();
      }
    }, 80);
    return () => window.clearInterval(interval);
  }, [phase, finishRound]);

  const startRound = useCallback(() => {
    if (pool.length < 4) return;
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    finishedOnceRef.current = false;
    queueRef.current = shuffleArray(pool);
    questionNonceRef.current = 0;

    const firstQ = pullNextQuestion(directionMode);
    const now = Date.now();
    roundStartMsRef.current = now;
    questionStartMsRef.current = now;
    endTimestampMsRef.current = now + durationSec * 1000;

    setRemainingMs(durationSec * 1000);
    setCurrentQuestion(firstQ);
    setSelectedIdx(null);
    setPoints(0);
    setCorrectCount(0);
    setTotalAnswered(0);
    setStreak(0);
    setMaxStreak(0);
    setMistakes([]);
    setShowMistakes(false);
    setIsNewBest(false);
    setEarnedExp(0);
    setBonusTimeToast(null);
    setLastPointsDelta(null);
    setPhase('running');
  }, [pool, directionMode, durationSec, pullNextQuestion]);

  const handleSelectOption = useCallback(
    (optIdx: number) => {
      if (phase !== 'running' || !currentQuestion || selectedIdx !== null) return;
      setSelectedIdx(optIdx);

      const answerTimeMs = Date.now() - questionStartMsRef.current;
      const isRight = optIdx === currentQuestion.correctIndex;
      const nextAnswered = totalAnswered + 1;
      setTotalAnswered(nextAnswered);

      if (isRight) {
        playCorrectBeep();
        const nextStreak = streak + 1;
        const nextMaxStreak = Math.max(maxStreak, nextStreak);
        const mult = getStreakMultiplier(nextStreak);
        const speedBonus = answerTimeMs <= 2500 ? 5 : 0;
        const gained = Math.round((10 + speedBonus) * mult);

        setCorrectCount((c) => c + 1);
        setStreak(nextStreak);
        setMaxStreak(nextMaxStreak);
        setPoints((p) => p + gained);
        setLastPointsDelta({
          key: Date.now(),
          label: `+${gained}${mult > 1 ? ` (×${mult})` : ''}`,
          positive: true,
        });

        // Every 5 consecutive correct answers grants +3s bonus time
        if (nextStreak > 0 && nextStreak % 5 === 0) {
          endTimestampMsRef.current += 3000;
          setRemainingMs((prev) => prev + 3000);
          setBonusTimeToast(`Chuỗi ${nextStreak}! +3 giây`);
          if (bonusToastTimerRef.current !== null) {
            window.clearTimeout(bonusToastTimerRef.current);
          }
          bonusToastTimerRef.current = window.setTimeout(() => {
            setBonusTimeToast(null);
          }, 1600);
        }
      } else {
        playWrongTone();
        setStreak(0);
        setLastPointsDelta({
          key: Date.now(),
          label: 'Mất chuỗi',
          positive: false,
        });
        setMistakes((prev) => [
          ...prev,
          {
            questionNumber: nextAnswered,
            question: currentQuestion,
            chosenIndex: optIdx,
          },
        ]);
      }

      const delay = isRight ? 320 : 580;
      advanceTimerRef.current = window.setTimeout(() => {
        if (finishedOnceRef.current) return;
        const nextQ = pullNextQuestion(directionMode);
        questionStartMsRef.current = Date.now();
        setCurrentQuestion(nextQ);
        setSelectedIdx(null);
      }, delay);
    },
    [phase, currentQuestion, selectedIdx, totalAnswered, streak, maxStreak, pullNextQuestion, directionMode]
  );

  // Keyboard shortcuts (1-4 to pick options, R to replay audio) while running
  useEffect(() => {
    if (phase !== 'running' || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        if (idx < currentQuestion.options.length) {
          e.preventDefault();
          handleSelectOption(idx);
        }
      } else if (e.key.toLowerCase() === 'r' && currentQuestion.direction === 'en_to_vi') {
        e.preventDefault();
        speakEnglish(currentQuestion.vocab.word);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, currentQuestion, handleSelectOption]);

  const accuracyPct = useMemo(
    () => (totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0),
    [correctCount, totalAnswered]
  );

  const avgSecondsPerAnswer = useMemo(() => {
    if (totalAnswered === 0) return '—';
    const sec = elapsedRoundMs / 1000 / totalAnswered;
    return `${sec.toFixed(1)}s`;
  }, [elapsedRoundMs, totalAnswered]);

  if (pool.length < 4) {
    return (
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-8 sm:p-10 text-center space-y-2">
        <p className="text-base font-bold text-slate-900 dark:text-white">
          Cần ít nhất 4 từ vựng trong "{sourceLabel}" để mở Thi thử tốc độ
        </p>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Hãy chọn một cấp độ A1–C1, Chuyên ngành, TOEIC/IELTS hoặc lưu thêm từ vựng để bắt đầu thử thách đếm ngược.
        </p>
      </div>
    );
  }

  // PHASE 1: READY / SETUP LOBBY
  if (phase === 'ready') {
    return (
      <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 cockpit-radar-panel p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#FF6B00]/12 border border-[#FF6B00]/35 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                Thi thử tốc độ từ vựng (Speed Test)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Nguồn: <strong className="text-slate-800 dark:text-slate-200">{sourceLabel}</strong> ({pool.length} từ) · Tự động chuyển câu siêu tốc, cộng điểm Combo &amp; +3s mỗi chuỗi 5 câu đúng.
              </p>
            </div>
          </div>
        </div>

        {/* Configuration Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Thời gian đếm ngược
            </span>
            <div className="grid grid-cols-3 gap-2">
              {DURATION_OPTIONS.map((opt) => {
                const active = durationSec === opt.sec;
                return (
                  <button
                    key={opt.sec}
                    type="button"
                    onClick={() => setDurationSec(opt.sec)}
                    className={`py-2.5 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                      active
                        ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524]'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-sm font-extrabold tabular-nums">{opt.label}</div>
                    <div className="text-[11px] opacity-80 mt-0.5">{opt.tag}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Chiều kiểm tra phản xạ
            </span>
            <div className="grid grid-cols-3 gap-2">
              {DIRECTION_OPTIONS.map((opt) => {
                const active = directionMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDirectionMode(opt.id)}
                    className={`py-3 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524]'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Personal Best Strip (if exists) */}
        {bestRecord && bestRecord.bestPoints > 0 && (
          <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
              <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
              Kỷ lục của bạn ({sourceLabel} · {durationSec}s)
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-200">
              <span>
                Điểm: <strong className="font-extrabold">{bestRecord.bestPoints}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>
                Đúng: <strong className="font-extrabold">{bestRecord.bestCorrect}</strong> câu
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>
                Combo: <strong className="font-extrabold">×{bestRecord.bestStreak}</strong>
              </span>
            </div>
          </div>
        )}

        {/* Rules Summary (Clean unboxed list) */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span>Trả lời &lt; 2.5s: +5 điểm tốc độ</span>
          <span>Chuỗi 3 / 6 / 10: nhân ×1.5 / ×2 / ×3 điểm</span>
          <span>Phím tắt: 1–4 chọn nhanh</span>
        </div>

        <button
          type="button"
          onClick={startRound}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] text-white text-sm sm:text-base font-extrabold transition-colors shadow-[0_0_20px_rgba(255,107,0,0.28)] cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          Bắt đầu Thi thử tốc độ ({durationSec} giây)
        </button>
      </div>
    );
  }

  // PHASE 3: FINISHED SUMMARY
  if (phase === 'finished') {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-6 sm:p-8 text-center space-y-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D94E00] dark:text-[#FF8524]">
              <Timer className="w-4 h-4" />
              <span>Hết giờ · Thi thử tốc độ {durationSec} giây ({sourceLabel})</span>
            </div>
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <div className="text-5xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {points.toLocaleString('vi-VN')}
              </div>
              <span className="text-sm font-bold text-slate-500 dark:text-slate-400">điểm</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-semibold tabular-nums">
              {isNewBest && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <Trophy className="w-3.5 h-3.5" />
                  Kỷ lục cá nhân mới!
                </span>
              )}
              {earnedExp > 0 && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <Zap className="w-3.5 h-3.5" />
                  Đã cộng +{earnedExp} Exp vào hồ sơ
                </span>
              )}
            </div>
          </div>

          {/* 4-Column Post-Run Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 tabular-nums">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Câu đúng</div>
              <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {correctCount}/{totalAnswered}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Độ chính xác</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                {accuracyPct}%
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Tốc độ TB</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                {avgSecondsPerAnswer}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Combo dài nhất</div>
              <div className="text-lg font-extrabold text-[#D94E00] dark:text-[#FF8524] mt-0.5">
                {maxStreak} câu
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={startRound}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] text-white text-sm font-bold transition-colors whitespace-nowrap shadow-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              Thi lại {durationSec}s ngay
            </button>
            <button
              type="button"
              onClick={() => setPhase('ready')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Gauge className="w-4 h-4 shrink-0" />
              Đổi thời gian / chế độ
            </button>
            {mistakes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMistakes((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/80 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                {showMistakes ? 'Ẩn câu sai' : `Ôn lại câu sai (${mistakes.length})`}
              </button>
            )}
          </div>
        </div>

        {/* Mistakes Breakdown */}
        {showMistakes && mistakes.length > 0 && (
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
            <div className="space-y-0.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Các từ cần ôn lại ({mistakes.length} câu sai)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Xem nhanh đáp án đúng và nghe lại phát âm để phản xạ tốt hơn ở lượt sau.
              </p>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {mistakes.map((m) => (
                <div
                  key={`${m.questionNumber}-${m.question.id}`}
                  className="py-3.5 first:pt-1 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                        Câu {m.questionNumber}
                      </span>
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        {m.question.vocab.word}
                      </span>
                      {m.question.vocab.ipa && (
                        <span className="text-xs font-mono text-[#D94E00] dark:text-[#FF8524]">
                          {m.question.vocab.ipa}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Bạn chọn:{' '}
                      <span className="font-semibold text-rose-600 dark:text-rose-400 line-through decoration-rose-400/70">
                        {m.question.options[m.chosenIndex]}
                      </span>
                      {' · '}Đáp án đúng:{' '}
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {m.question.options[m.question.correctIndex]}
                      </span>
                    </p>
                    {m.question.vocab.exampleEn && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-serif text-slate-800 dark:text-slate-200">
                          {m.question.vocab.exampleEn}
                        </span>{' '}
                        · {m.question.vocab.exampleVi}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakEnglish(m.question.vocab.word)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 shrink-0 cursor-pointer"
                    aria-label={`Nghe phát âm ${m.question.vocab.word}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // PHASE 2: ACTIVE COUNTDOWN CHALLENGE
  const remainingSecDisplay = (remainingMs / 1000).toFixed(1);
  const progressPct = Math.min(100, Math.max(0, (remainingMs / (durationSec * 1000)) * 100));
  const isUrgent = remainingMs <= 10_000;
  const isWarning = !isUrgent && remainingMs <= 20_000;
  const currentMultiplier = getStreakMultiplier(streak);

  return (
    <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-7 space-y-5">
      {/* Live Countdown & Score Telemetry */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
          <div className="flex items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-1.5 font-mono text-xl sm:text-2xl font-extrabold ${
                isUrgent
                  ? 'text-rose-600 dark:text-rose-400'
                  : isWarning
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              <Timer className="w-5 h-5 shrink-0" />
              <span>{remainingSecDisplay}s</span>
            </div>
            {isUrgent && (
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                Sắp hết giờ!
              </span>
            )}
            {bonusTimeToast && (
              <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                {bonusTimeToast}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 text-slate-800 dark:text-slate-100">
              <Award className="w-3.5 h-3.5 text-[#FF6B00]" />
              <strong className="font-extrabold">{points}</strong> điểm
            </span>
            {streak >= 2 && (
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                <Flame className="w-3.5 h-3.5" />
                {streak}
                {currentMultiplier > 1 ? ` (×${currentMultiplier})` : ''}
              </span>
            )}
            {lastPointsDelta && (
              <span
                key={lastPointsDelta.key}
                className={`font-bold ${
                  lastPointsDelta.positive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {lastPointsDelta.label}
              </span>
            )}
            <button
              type="button"
              onClick={finishRound}
              title="Kết thúc sớm và xem kết quả"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 transition-colors cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              Dừng
            </button>
          </div>
        </div>

        {/* Countdown Progress Bar */}
        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-100 ${
              isUrgent
                ? 'bg-rose-500'
                : isWarning
                  ? 'bg-amber-500'
                  : 'bg-gradient-to-r from-[#FF6B00] to-[#FF9A3C]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Active Question Prompt */}
      {currentQuestion && (
        <>
          <div className="text-center space-y-2 py-2">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Câu #{totalAnswered + 1} ·{' '}
              {currentQuestion.direction === 'en_to_vi'
                ? 'Chọn nghĩa tiếng Việt đúng'
                : 'Chọn từ tiếng Anh tương ứng'}
            </div>

            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight break-words">
              {currentQuestion.promptText}
            </div>

            <div className="flex items-center justify-center gap-3">
              {currentQuestion.promptSub && (
                <span className="text-sm font-mono text-[#D94E00] dark:text-[#FF8524]">
                  {currentQuestion.promptSub}
                </span>
              )}
              {currentQuestion.direction === 'en_to_vi' && (
                <button
                  type="button"
                  onClick={() => speakEnglish(currentQuestion.vocab.word)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-[#FF6B00]/30 text-[#D94E00] dark:text-[#FF8524] text-xs font-semibold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Nghe (R)
                </button>
              )}
            </div>
          </div>

          {/* 4 Instant-Select Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const answered = selectedIdx !== null;
              const isRight = idx === currentQuestion.correctIndex;
              const isChosen = idx === selectedIdx;

              let cls =
                'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/50 hover:border-[#FF6B00]/60 hover:bg-[#FF6B00]/5 text-slate-800 dark:text-slate-100';
              if (answered) {
                if (isRight) {
                  cls =
                    'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-bold';
                } else if (isChosen) {
                  cls =
                    'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200';
                } else {
                  cls = 'border-slate-200 dark:border-slate-800 opacity-45';
                }
              }

              return (
                <button
                  key={`${currentQuestion.id}-${idx}`}
                  type="button"
                  disabled={answered}
                  onClick={() => handleSelectOption(idx)}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${cls}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-mono font-bold inline-flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="leading-snug">{opt}</span>
                  </span>
                  {answered && isRight && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  {answered && isChosen && !isRight && (
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
