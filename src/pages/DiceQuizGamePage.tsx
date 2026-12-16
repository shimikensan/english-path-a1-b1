import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Dices,
  Gem,
  Heart,
  History,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { Dice3DStage, type Dice3DStageHandle } from '../components/games/Dice3DStage';
import { useApp } from '../context/AppContext';
import {
  DICE_BET_OPTIONS,
  DICE_CEFR_LEVELS,
  DICE_FACE_OPTIONS,
  DICE_LEVEL_BONUS_GEMS,
  DICE_LEVEL_LABELS,
  DICE_MAX_QUIZ_ATTEMPTS,
  DICE_WIN_EXP,
  DICE_WIN_MULTIPLIER,
  calculateDiceWinReward,
  drawDiceQuizQuestion,
  getDiceQuestionCount,
  type DiceBetAmount,
  type DiceFaceValue,
  type DiceQuizQuestion,
} from '../data/diceQuizBank';
import type { AppRoute, LearnerCEFRLevel } from '../types';
import {
  isGameSfxMuted,
  playCorrectChime,
  playGemCascade,
  playLevelFanfare,
  playTileClick,
  playWrongBuzz,
  setGameSfxMuted,
} from '../utils/gameSfx';
import { speakEnglish } from '../utils/speech';

interface DiceQuizGamePageProps {
  onNavigate?: (route: AppRoute) => void;
}

type DiceRoundPhase = 'setup' | 'rolling' | 'missed' | 'quiz' | 'won' | 'lost';

interface DiceHistoryEntry {
  id: string;
  timestampMs: number;
  predictedFace: DiceFaceValue;
  rolledFace: DiceFaceValue;
  betGems: number;
  levelId: LearnerCEFRLevel;
  outcome: 'win' | 'miss' | 'quiz_failed';
  netGems: number;
  attemptsUsed?: number;
}

interface DiceLocalStats {
  totalRolls: number;
  wins: number;
  bestWinGems: number;
  history: DiceHistoryEntry[];
}

const DEFAULT_DICE_STATS: DiceLocalStats = {
  totalRolls: 0,
  wins: 0,
  bestWinGems: 0,
  history: [],
};

function readDiceStats(storageKey: string): DiceLocalStats {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return DEFAULT_DICE_STATS;
    const parsed = JSON.parse(raw) as Partial<DiceLocalStats>;
    return {
      totalRolls: typeof parsed.totalRolls === 'number' ? parsed.totalRolls : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      bestWinGems: typeof parsed.bestWinGems === 'number' ? parsed.bestWinGems : 0,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 10) : [],
    };
  } catch {
    return DEFAULT_DICE_STATS;
  }
}

const FACE_PIP_DOTS: Record<DiceFaceValue, readonly number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function MiniDieFaceIcon({
  face,
  active,
}: {
  face: DiceFaceValue;
  active: boolean;
}) {
  const dots = FACE_PIP_DOTS[face];
  return (
    <div
      className={`grid grid-cols-3 grid-rows-3 gap-0.5 w-9 h-9 p-1.5 rounded-lg border transition-colors ${
        active
          ? 'bg-[#fdf9f1] border-amber-400 shadow-sm'
          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
      }`}
      aria-hidden="true"
    >
      {Array.from({ length: 9 }).map((_, idx) => {
        const filled = dots.includes(idx);
        const dotColor =
          face === 1
            ? 'bg-red-600'
            : face === 4
              ? 'bg-orange-600'
              : active
                ? 'bg-slate-900'
                : 'bg-slate-600 dark:bg-slate-200';
        return (
          <span
            key={idx}
            className={`w-full h-full rounded-full ${filled ? dotColor : 'opacity-0'}`}
          />
        );
      })}
    </div>
  );
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function DiceQuizGamePage({ onNavigate }: DiceQuizGamePageProps) {
  const { profile, gemBreakdown, recordStudyActivity, settleDiceGameGems } = useApp();
  const diceStageRef = useRef<Dice3DStageHandle | null>(null);
  const stageSectionRef = useRef<HTMLDivElement | null>(null);
  const quizPanelRef = useRef<HTMLDivElement | null>(null);
  const usedQuestionIdsRef = useRef<Set<string>>(new Set());

  const storageKey = `pilot_dice_3d_stats_v1_${profile?.uid || 'guest'}`;
  const [stats, setStats] = useState<DiceLocalStats>(() => readDiceStats(storageKey));

  const [betGems, setBetGems] = useState<DiceBetAmount>(100);
  const [levelId, setLevelId] = useState<LearnerCEFRLevel>(() => {
    const cur = profile?.currentLevel;
    if (cur && DICE_CEFR_LEVELS.includes(cur as LearnerCEFRLevel)) {
      return cur as LearnerCEFRLevel;
    }
    return 'A1';
  });
  const [predictedFace, setPredictedFace] = useState<DiceFaceValue>(6);
  const [currentFace, setCurrentFace] = useState<DiceFaceValue>(6);
  const [phase, setPhase] = useState<DiceRoundPhase>('setup');
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => isGameSfxMuted());

  // Quiz state after matching top face
  const [activeQuestion, setActiveQuestion] = useState<DiceQuizQuestion | null>(null);
  const [wrongAttempts, setWrongAttempts] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState<boolean | null>(null);
  const [lastSettledReward, setLastSettledReward] = useState<{
    multipliedBet: number;
    levelBonus: number;
    totalGems: number;
  } | null>(null);

  useEffect(() => {
    setStats(readDiceStats(storageKey));
  }, [storageKey]);

  const persistStats = useCallback(
    (updater: (prev: DiceLocalStats) => DiceLocalStats) => {
      setStats((prev) => {
        const next = updater(prev);
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [storageKey]
  );

  const availableGems = gemBreakdown.availableGems;
  const canAffordSelectedBet = availableGems >= betGems;
  const rewardPreview = useMemo(
    () => calculateDiceWinReward(betGems, levelId),
    [betGems, levelId]
  );
  const levelQuestionCount = useMemo(() => getDiceQuestionCount(levelId), [levelId]);

  const controlsLocked = phase === 'rolling' || phase === 'quiz';

  const handleToggleSfx = () => {
    const nextMuted = !sfxMuted;
    setSfxMuted(nextMuted);
    setGameSfxMuted(nextMuted);
  };

  const handleSelectPrediction = (face: DiceFaceValue) => {
    if (controlsLocked) return;
    playTileClick();
    setPredictedFace(face);
    if (phase === 'setup' || phase === 'missed' || phase === 'won' || phase === 'lost') {
      setPhase('setup');
      setCurrentFace(face);
      diceStageRef.current?.setPreviewFace(face);
    }
  };

  const handleSelectBet = (amount: DiceBetAmount) => {
    if (controlsLocked) return;
    playTileClick();
    setBetGems(amount);
    if (phase !== 'setup') setPhase('setup');
  };

  const handleSelectLevel = (nextLevel: LearnerCEFRLevel) => {
    if (controlsLocked) return;
    playTileClick();
    setLevelId(nextLevel);
    if (phase !== 'setup') setPhase('setup');
  };

  const drawNextQuestion = useCallback((lvl: LearnerCEFRLevel): DiceQuizQuestion => {
    if (usedQuestionIdsRef.current.size > 160) {
      usedQuestionIdsRef.current.clear();
    }
    const q = drawDiceQuizQuestion(lvl, usedQuestionIdsRef.current);
    usedQuestionIdsRef.current.add(q.id);
    return q;
  }, []);

  // Step 1: Click "Lắc Xúc Xắc 3D" -> open a CEFR quiz question at the selected level first
  const handleRollDice = () => {
    if (controlsLocked || !canAffordSelectedBet) return;
    recordStudyActivity();
    playTileClick();

    setWrongAttempts(0);
    setSelectedOption(null);
    setLastAnswerCorrect(null);
    setLastSettledReward(null);

    const firstQ = drawNextQuestion(levelId);
    setActiveQuestion(firstQ);
    setPhase('quiz');
    window.requestAnimationFrame(() => {
      quizPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  // Step 2: Execute the 3D dice roll once the player answers the CEFR question correctly
  const executeDiceRollAfterCorrectQuiz = async (attemptsUsed: number) => {
    setPhase('rolling');
    stageSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const rolledFace = (Math.floor(Math.random() * 6) + 1) as DiceFaceValue;

    await diceStageRef.current?.rollToFace(rolledFace);
    setCurrentFace(rolledFace);

    if (rolledFace === predictedFace) {
      playLevelFanfare();
      playGemCascade();
      diceStageRef.current?.pulseOutcome('match');
      const reward = calculateDiceWinReward(betGems, levelId);
      setLastSettledReward(reward);
      setPhase('won');

      try {
        void confetti({
          particleCount: 75,
          spread: 70,
          origin: { y: 0.62 },
        });
      } catch {
        // Ignore confetti errors
      }

      persistStats((prev) => ({
        totalRolls: prev.totalRolls + 1,
        wins: prev.wins + 1,
        bestWinGems: Math.max(prev.bestWinGems, reward.totalGems),
        history: [
          {
            id: `win_${Date.now()}`,
            timestampMs: Date.now(),
            predictedFace,
            rolledFace,
            betGems,
            levelId,
            outcome: 'win' as const,
            netGems: reward.totalGems,
            attemptsUsed,
          },
          ...prev.history,
        ].slice(0, 10),
      }));

      void settleDiceGameGems({
        outcome: 'win',
        betGems,
        levelId,
        rolledFace,
        predictedFace,
      });
      return;
    }

    // Answered quiz right, but rolled face did not match prediction -> lose betGems
    playWrongBuzz();
    diceStageRef.current?.pulseOutcome('miss');
    setPhase('missed');

    persistStats((prev) => ({
      ...prev,
      totalRolls: prev.totalRolls + 1,
      history: [
        {
          id: `roll_${Date.now()}`,
          timestampMs: Date.now(),
          predictedFace,
          rolledFace,
          betGems,
          levelId,
          outcome: 'miss' as const,
          netGems: -betGems,
          attemptsUsed,
        },
        ...prev.history,
      ].slice(0, 10),
    }));

    void settleDiceGameGems({
      outcome: 'loss',
      betGems,
      levelId,
      rolledFace,
      predictedFace,
      reason: 'wrong_face',
    });
  };

  const handleAnswerOption = (optionIndex: number) => {
    if (phase !== 'quiz' || !activeQuestion || selectedOption !== null) return;
    setSelectedOption(optionIndex);
    const isCorrect = optionIndex === activeQuestion.correctIndex;
    setLastAnswerCorrect(isCorrect);

    if (isCorrect) {
      playCorrectChime();
      const attemptsUsed = wrongAttempts + 1;
      // Short visual confirmation of the green correct answer, then launch the 3D dice roll
      window.setTimeout(() => {
        void executeDiceRollAfterCorrectQuiz(attemptsUsed);
      }, 420);
      return;
    }

    // Wrong answer
    playWrongBuzz();
    const nextWrong = wrongAttempts + 1;
    setWrongAttempts(nextWrong);

    if (nextWrong >= DICE_MAX_QUIZ_ATTEMPTS) {
      setPhase('lost');
      persistStats((prev) => ({
        ...prev,
        totalRolls: prev.totalRolls + 1,
        history: [
          {
            id: `fail_${Date.now()}`,
            timestampMs: Date.now(),
            predictedFace,
            rolledFace: currentFace,
            betGems,
            levelId,
            outcome: 'quiz_failed' as const,
            netGems: -betGems,
            attemptsUsed: DICE_MAX_QUIZ_ATTEMPTS,
          },
          ...prev.history,
        ].slice(0, 10),
      }));

      void settleDiceGameGems({
        outcome: 'loss',
        betGems,
        levelId,
        rolledFace: currentFace,
        predictedFace,
        reason: 'quiz_failed',
      });
    }
  };

  const handleLoadNextAttemptQuestion = () => {
    if (phase !== 'quiz') return;
    playTileClick();
    const nextQ = drawNextQuestion(levelId);
    setActiveQuestion(nextQ);
    setSelectedOption(null);
    setLastAnswerCorrect(null);
  };

  const handleAbandonQuiz = () => {
    if (phase !== 'quiz') return;
    playWrongBuzz();
    setPhase('lost');
    setWrongAttempts(DICE_MAX_QUIZ_ATTEMPTS);

    persistStats((prev) => ({
      ...prev,
      totalRolls: prev.totalRolls + 1,
      history: [
        {
          id: `quit_${Date.now()}`,
          timestampMs: Date.now(),
          predictedFace,
          rolledFace: currentFace,
          betGems,
          levelId,
          outcome: 'quiz_failed' as const,
          netGems: -betGems,
          attemptsUsed: wrongAttempts,
        },
        ...prev.history,
      ].slice(0, 10),
    }));

    void settleDiceGameGems({
      outcome: 'loss',
      betGems,
      levelId,
      rolledFace: currentFace,
      predictedFace,
      reason: 'quiz_failed',
    });
  };

  const handleResetToSetup = () => {
    playTileClick();
    setPhase('setup');
    setActiveQuestion(null);
    setSelectedOption(null);
    setLastAnswerCorrect(null);
    setWrongAttempts(0);
    setLastSettledReward(null);
  };

  const stageOutcomeState =
    phase === 'quiz'
      ? 'quiz'
      : phase === 'rolling'
        ? 'rolling'
        : phase === 'won'
          ? 'won'
          : phase === 'missed'
            ? 'miss'
            : phase === 'lost'
              ? 'lost'
              : 'idle';

  const remainingLives = Math.max(0, DICE_MAX_QUIZ_ATTEMPTS - wrongAttempts);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('games')}
                className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer mr-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Khu Vui Chơi</span>
              </button>
            )}
            <Dices className="w-4 h-4 shrink-0" />
            <span>Three.js & GSAP · Xúc Xắc 6 Mặt 3D</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Lắc Xúc Xắc 3D Trắc Nghiệm A1–C1
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Cược Ngọc, chọn cấp độ tiếng Anh và đoán mặt trên xúc xắc 1–6. Bấm <strong>Lắc Xúc Xắc 3D</strong> để trả lời câu hỏi trắc nghiệm đúng cấp độ (tối đa 3 lượt thử) — trả lời đúng sẽ lắc xúc xắc ngay, đoán trúng mặt nhận{' '}
            <strong className="text-emerald-600 dark:text-emerald-400">×3 Ngọc cược</strong> cộng thưởng cấp độ{' '}
            <strong className="text-amber-600 dark:text-amber-400">+100 đến +500 Ngọc</strong>.
          </p>
        </div>

        {/* Clean unboxed telemetry & sound control */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1 font-extrabold text-sky-600 dark:text-sky-400">
              <Gem className="w-3.5 h-3.5" />
              {availableGems.toLocaleString('vi-VN')} Ngọc
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>
              Thắng:{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {stats.wins}/{stats.totalRolls}
              </strong>
            </span>
            {stats.bestWinGems > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                  <Trophy className="w-3.5 h-3.5" />
                  Kỷ lục +{stats.bestWinGems.toLocaleString('vi-VN')}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleSfx}
            aria-pressed={!sfxMuted}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              !sfxMuted
                ? 'border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/15'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {!sfxMuted ? (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Âm thanh: Bật</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Âm thanh: Tắt</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 2-column Interactive Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: 3D Dice Stage + Action Bar */}
        <div ref={stageSectionRef} className="lg:col-span-7 space-y-4">
          <Dice3DStage
            ref={diceStageRef}
            currentFace={currentFace}
            predictedFace={predictedFace}
            isRolling={phase === 'rolling'}
            outcomeState={stageOutcomeState}
          />

          {/* Primary Roll Trigger & Live Reward Preview */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  Đoán mặt:{' '}
                  <strong className="text-slate-900 dark:text-white">{predictedFace}</strong>
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span>
                  Cược:{' '}
                  <strong className="text-sky-600 dark:text-sky-400">
                    {betGems.toLocaleString('vi-VN')} Ngọc
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span>
                  Cấp độ:{' '}
                  <strong className="text-amber-600 dark:text-amber-400">
                    {levelId} (+{rewardPreview.levelBonus} Ngọc)
                  </strong>
                </span>
              </div>

              <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                Thắng nhận: +{rewardPreview.totalGems.toLocaleString('vi-VN')} Ngọc
              </div>
            </div>

            {!canAffordSelectedBet && phase !== 'quiz' && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                Số Ngọc khả dụng hiện tại ({availableGems.toLocaleString('vi-VN')} Ngọc) chưa đủ cho mức cược{' '}
                {betGems.toLocaleString('vi-VN')} Ngọc. Hãy chọn mức cược nhỏ hơn hoặc làm bài học để kiếm thêm Ngọc.
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={controlsLocked || !canAffordSelectedBet}
                onClick={handleRollDice}
                className={`flex-1 inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl text-sm sm:text-base font-extrabold transition-all cursor-pointer ${
                  controlsLocked || !canAffordSelectedBet
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    : 'bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:from-[#e85f00] hover:to-amber-400 text-white shadow-lg shadow-[#FF6B00]/25 active:scale-[0.99]'
                }`}
              >
                <Dices className="w-5 h-5" />
                <span>
                  {phase === 'rolling'
                    ? 'Trả lời đúng! Đang lắc xúc xắc 3D...'
                    : phase === 'quiz'
                      ? `Hãy trả lời câu hỏi ${levelId} bên phải để lắc xúc xắc`
                      : `Lắc Xúc Xắc 3D (Trả lời câu ${levelId} · Cược ${betGems.toLocaleString('vi-VN')} Ngọc)`}
                </span>
              </button>

              {(phase === 'missed' || phase === 'won' || phase === 'lost') && (
                <button
                  type="button"
                  onClick={handleResetToSetup}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Đặt lại</span>
                </button>
              )}
            </div>
          </div>

          {/* Outcome Banners (Missed / Won / Lost) */}
          {phase === 'missed' && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/8 dark:bg-rose-500/12 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <XCircle className="w-6 h-6 text-rose-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Chưa trùng khớp! Mặt trên là số {currentFace}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Bạn đã đoán mặt <strong>{predictedFace}</strong> nên mất{' '}
                    <strong className="text-rose-600 dark:text-rose-400">
                      -{betGems.toLocaleString('vi-VN')} Ngọc
                    </strong>{' '}
                    (nhận +5 Exp tham gia). Đổi mặt đoán hoặc nhấn <strong>Lắc Xúc Xắc 3D</strong> để thử lại ngay!
                  </p>
                </div>
              </div>
            </div>
          )}

          {phase === 'won' && lastSettledReward && (
            <div className="rounded-2xl border border-emerald-500/45 bg-emerald-500/10 dark:bg-emerald-500/15 p-4 sm:p-5 space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    Thắng lớn! Đoán trúng mặt {currentFace} & Trả lời đúng {levelId}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 tabular-nums">
                    Nhân {DICE_WIN_MULTIPLIER} cược ({lastSettledReward.multipliedBet.toLocaleString('vi-VN')} Ngọc) + thưởng cấp độ {levelId} (+{lastSettledReward.levelBonus.toLocaleString('vi-VN')} Ngọc) ={' '}
                    <strong className="text-emerald-600 dark:text-emerald-400 font-black">
                      +{lastSettledReward.totalGems.toLocaleString('vi-VN')} Ngọc
                    </strong>{' '}
                    &amp; <strong className="text-amber-600 dark:text-amber-400">+{DICE_WIN_EXP} Exp</strong>!
                  </p>
                </div>
              </div>
              {activeQuestion?.explanationVi && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-slate-900/70 rounded-xl px-3.5 py-2.5 border border-emerald-500/20">
                  <strong>Giải thích:</strong> {activeQuestion.explanationVi}
                </p>
              )}
            </div>
          )}

          {phase === 'lost' && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 dark:bg-rose-500/15 p-4 sm:p-5 space-y-3">
              <div className="flex items-start gap-3">
                <XCircle className="w-6 h-6 text-rose-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Trả lời sai {DICE_MAX_QUIZ_ATTEMPTS} lần cấp độ {levelId} — Mất {betGems.toLocaleString('vi-VN')} Ngọc cược
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Bạn đã hết {DICE_MAX_QUIZ_ATTEMPTS} lượt thử câu hỏi trắc nghiệm cấp độ {levelId} nên không thể lắc xúc xắc ván này. Hãy đặt cược lại để bắt đầu ván mới!
                  </p>
                </div>
              </div>
              {activeQuestion && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-slate-900/70 rounded-xl px-3.5 py-2.5 border border-rose-500/20">
                  <strong>Đáp án đúng:</strong> {activeQuestion.options[activeQuestion.correctIndex]} — {activeQuestion.explanationVi}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Setup Controls OR Active CEFR Quiz Challenge */}
        <div ref={quizPanelRef} className="lg:col-span-5 space-y-4">
          {phase === 'quiz' && activeQuestion ? (
            /* Active CEFR Quiz Gate Panel */
            <div className="rounded-2xl border-2 border-[#FF6B00]/55 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#D94E00] dark:text-[#FF8524] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Thử thách {levelId} · Đang đoán mặt {predictedFace}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                    Trả lời đúng để kích hoạt lắc xúc xắc 3D!
                  </h3>
                </div>

                {/* 3 Attempts Lives Display */}
                <div
                  className="flex items-center gap-1 shrink-0"
                  aria-label={`Còn ${remainingLives} trên ${DICE_MAX_QUIZ_ATTEMPTS} lượt thử`}
                >
                  {Array.from({ length: DICE_MAX_QUIZ_ATTEMPTS }).map((_, idx) => {
                    const alive = idx < remainingLives;
                    return (
                      <Heart
                        key={idx}
                        className={`w-4 h-4 transition-colors ${
                          alive
                            ? 'text-rose-500 fill-rose-500'
                            : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Lần thử{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {Math.min(wrongAttempts + 1, DICE_MAX_QUIZ_ATTEMPTS)}/{DICE_MAX_QUIZ_ATTEMPTS}
                  </strong>{' '}
                  · {activeQuestion.topicTitle}
                </span>
                {activeQuestion.speakTextEn && (
                  <button
                    type="button"
                    onClick={() => speakEnglish(activeQuestion.speakTextEn!)}
                    className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Nghe từ</span>
                  </button>
                )}
              </div>

              {/* Question Prompt */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 p-4 space-y-1.5">
                <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {activeQuestion.prompt}
                </p>
                {activeQuestion.promptViHint && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeQuestion.promptViHint}
                  </p>
                )}
              </div>

              {/* 4 Answer Choices */}
              <div className="space-y-2.5">
                {activeQuestion.options.map((opt, idx) => {
                  const isPicked = selectedOption === idx;
                  const isCorrectOpt = idx === activeQuestion.correctIndex;
                  const revealed = selectedOption !== null;

                  let btnStyle =
                    'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#FF6B00] dark:hover:border-[#FF8524] text-slate-800 dark:text-slate-100';
                  if (revealed) {
                    if (isCorrectOpt) {
                      btnStyle =
                        'border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200';
                    } else if (isPicked && !isCorrectOpt) {
                      btnStyle =
                        'border-rose-500 bg-rose-500/12 text-rose-800 dark:text-rose-200';
                    } else {
                      btnStyle =
                        'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={revealed}
                      onClick={() => handleAnswerOption(idx)}
                      className={`w-full text-left flex items-start gap-3 px-3.5 py-3 rounded-xl border text-sm font-semibold transition-colors ${
                        revealed ? 'cursor-default' : 'cursor-pointer'
                      } ${btnStyle}`}
                    >
                      <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-extrabold flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="leading-snug pt-0.5">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {selectedOption !== null && lastAnswerCorrect === true && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3.5 py-2.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Chính xác! Đang tung xúc xắc 3D...</span>
                </div>
              )}

              {/* Wrong attempt feedback with retry button (when attempts < 3) */}
              {selectedOption !== null && lastAnswerCorrect === false && wrongAttempts < DICE_MAX_QUIZ_ATTEMPTS && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-3">
                  <div className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                    <div className="font-extrabold text-amber-700 dark:text-amber-300">
                      Chưa chính xác! Bạn còn {DICE_MAX_QUIZ_ATTEMPTS - wrongAttempts} lượt thử nữa để lắc xúc xắc.
                    </div>
                    <p className="leading-relaxed">
                      <strong>Đáp án đúng:</strong> {activeQuestion.options[activeQuestion.correctIndex]}.{' '}
                      {activeQuestion.explanationVi}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLoadNextAttemptQuestion}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition-colors cursor-pointer"
                  >
                    <span>
                      Thử câu hỏi tiếp theo (Lần {wrongAttempts + 1}/{DICE_MAX_QUIZ_ATTEMPTS})
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={handleAbandonQuiz}
                  className="text-xs font-medium text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                >
                  Bỏ cuộc (mất {betGems.toLocaleString('vi-VN')} Ngọc cược)
                </button>
              </div>
            </div>
          ) : (
            /* Pre-Roll Setup Controls Card */
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
              {/* Step 1: Bet Amount */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    1. Chọn mức cược Ngọc
                  </label>
                  <span className="text-xs font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                    Có: {availableGems.toLocaleString('vi-VN')} Ngọc
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {DICE_BET_OPTIONS.map((amount) => {
                    const active = betGems === amount;
                    const unaffordable = availableGems < amount;
                    return (
                      <button
                        key={amount}
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => handleSelectBet(amount)}
                        className={`py-2.5 px-1 rounded-xl border text-xs font-extrabold tabular-nums transition-all cursor-pointer ${
                          active
                            ? 'border-sky-500 bg-sky-500 text-white shadow-sm'
                            : unaffordable
                              ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-600'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 hover:border-sky-400'
                        }`}
                      >
                        {amount.toLocaleString('vi-VN')}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: CEFR Level */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    2. Chọn cấp độ trắc nghiệm
                  </label>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Kho {levelId}: {levelQuestionCount} câu
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {DICE_CEFR_LEVELS.map((lvl) => {
                    const active = levelId === lvl;
                    const bonus = DICE_LEVEL_BONUS_GEMS[lvl];
                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => handleSelectLevel(lvl)}
                        className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                          active
                            ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/40'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-amber-400'
                        }`}
                      >
                        <span className="text-sm font-black">{lvl}</span>
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{bonus}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {DICE_LEVEL_LABELS[levelId].name} — {DICE_LEVEL_LABELS[levelId].desc}.
                </p>
              </div>

              {/* Step 3: Predict Top Face 1-6 */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    3. Đoán số mặt trên xúc xắc (1–6)
                  </label>
                  <span className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524]">
                    Đang chọn: Mặt {predictedFace}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-2.5">
                  {DICE_FACE_OPTIONS.map((face) => {
                    const active = predictedFace === face;
                    return (
                      <button
                        key={face}
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => handleSelectPrediction(face)}
                        className={`flex items-center justify-center gap-2.5 py-2.5 px-3 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15 ring-1 ring-[#FF6B00]/40'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <MiniDieFaceIcon face={face} active={active} />
                        <span
                          className={`text-base font-black tabular-nums ${
                            active
                              ? 'text-[#D94E00] dark:text-[#FF8524]'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {face}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Rules Summary */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>Luật chơi & Cơ cấu thưởng</span>
                </div>
                <ul className="space-y-1 list-disc pl-4 leading-relaxed">
                  <li>
                    Bấm <strong>Lắc Xúc Xắc 3D</strong> → trả lời 1 câu hỏi trắc nghiệm đúng cấp độ đã chọn (tối đa{' '}
                    <strong>{DICE_MAX_QUIZ_ATTEMPTS} lượt thử</strong>) để kích hoạt lắc xúc xắc.
                  </li>
                  <li>
                    Trả lời đúng và xúc xắc ra đúng mặt đã đoán → nhận{' '}
                    <strong>×{DICE_WIN_MULTIPLIER} Ngọc cược</strong> + thưởng cấp độ{' '}
                    <strong>A1 (+100) → C1 (+500)</strong>.
                  </li>
                  <li>
                    Trả lời sai đủ <strong>{DICE_MAX_QUIZ_ATTEMPTS} lần</strong> hoặc xúc xắc không ra mặt đã đoán → mất số Ngọc cược và bắt đầu ván mới.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Compact Recent Rolls History */}
          {stats.history.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-400" />
                  <span>Lịch sử lắc gần đây</span>
                </span>
                <span className="text-slate-400 font-medium tabular-nums">
                  {stats.history.length} ván
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.history.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div className="text-slate-600 dark:text-slate-300 truncate">
                      Đoán <strong>{entry.predictedFace}</strong> · Ra{' '}
                      <strong>{entry.rolledFace}</strong> · {entry.levelId}
                      {entry.outcome === 'quiz_failed' && (
                        <span className="text-rose-500 ml-1">(Sai 3 câu)</span>
                      )}
                    </div>
                    <span
                      className={`font-extrabold shrink-0 ${
                        entry.netGems > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {entry.netGems > 0
                        ? `+${entry.netGems.toLocaleString('vi-VN')}`
                        : entry.netGems.toLocaleString('vi-VN')}{' '}
                      Ngọc
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
