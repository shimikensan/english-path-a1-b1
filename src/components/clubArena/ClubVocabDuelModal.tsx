import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Flame,
  Gem,
  Plane,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ClubVocabDuelDoc } from '../../types';
import {
  acceptClubVocabDuel,
  cancelClubVocabDuel,
  CLUB_DUEL_DRAW_EXP,
  CLUB_DUEL_LOSS_EXP,
  CLUB_DUEL_WIN_EXP,
  declineClubVocabDuel,
  finalizeClubDuelOnTimeoutTx,
  forfeitClubDuelTx,
  markClubDuelSettled,
  submitClubDuelAnswerTx,
} from '../../services/clubVocabDuelService';
import {
  isGameSfxMuted,
  playAircraftFlyby,
  playArenaVictoryFanfare,
  playCorrectChime,
  playTileClick,
  playWrongBuzz,
  setGameSfxMuted,
} from '../../utils/gameSfx';
import { speakEnglish, stopSpeaking } from '../../utils/speech';
import {
  ClubVocabRaceScene3D,
  type ClubRaceCameraMode,
  type ClubRacePhase,
} from './ClubVocabRaceScene3D';

interface ClubVocabDuelModalProps {
  duel: ClubVocabDuelDoc;
  myUid: string;
  onClose: () => void;
  onRematch?: (duel: ClubVocabDuelDoc) => void;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ClubVocabDuelModal: React.FC<ClubVocabDuelModalProps> = ({
  duel,
  myUid,
  onClose,
  onRematch,
}) => {
  const { settleClubVocabDuelGems, addToast } = useApp();

  const myRole: 'challenger' | 'opponent' | 'spectator' =
    myUid === duel.challengerUid
      ? 'challenger'
      : myUid === duel.opponentUid
        ? 'opponent'
        : 'spectator';

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [cameraMode, setCameraMode] = useState<ClubRaceCameraMode>('broadcast');
  const [muted, setMuted] = useState<boolean>(() => isGameSfxMuted());
  const [questionIdx, setQuestionIdx] = useState<number>(() =>
    myRole === 'challenger'
      ? duel.challengerAnswered
      : myRole === 'opponent'
        ? duel.opponentAnswered
        : 0
  );
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [answerFeedback, setAnswerFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmForfeit, setConfirmForfeit] = useState(false);

  const timeoutTriggeredRef = useRef(false);
  const settledRef = useRef(false);
  const lastCountdownBeepRef = useRef<number>(-1);
  const celebratedRef = useRef(false);
  const fireworkTimersRef = useRef<number[]>([]);

  const launchVictoryFireworksShow = useCallback(() => {
    // Clear any prior scheduled burst timers
    fireworkTimersRef.current.forEach((t) => window.clearTimeout(t));
    fireworkTimersRef.current = [];

    playArenaVictoryFanfare();

    const palette = ['#FF6B00', '#FFD166', '#06B6D4', '#EC4899', '#10B981', '#A855F7', '#FFFFFF'];

    // Side victory cannons immediately
    void confetti({
      particleCount: 60,
      angle: 60,
      spread: 62,
      origin: { x: 0.04, y: 0.72 },
      colors: palette,
      zIndex: 120,
    });
    void confetti({
      particleCount: 60,
      angle: 120,
      spread: 62,
      origin: { x: 0.96, y: 0.72 },
      colors: palette,
      zIndex: 120,
    });

    // Choreographed aerial firework bursts synced with audio salvo
    const bursts: { delayMs: number; x: number; y: number; count: number; colors: string[] }[] = [
      { delayMs: 260, x: 0.25, y: 0.30, count: 80, colors: ['#FF6B00', '#FFD166', '#FFFFFF'] },
      { delayMs: 740, x: 0.75, y: 0.26, count: 85, colors: ['#06B6D4', '#EC4899', '#FEF08A'] },
      { delayMs: 1300, x: 0.50, y: 0.22, count: 105, colors: palette },
      { delayMs: 1900, x: 0.32, y: 0.34, count: 80, colors: ['#10B981', '#38BDF8', '#FFFFFF'] },
      { delayMs: 2540, x: 0.68, y: 0.30, count: 95, colors: ['#A855F7', '#F472B6', '#FACC15'] },
    ];

    bursts.forEach((b) => {
      const tid = window.setTimeout(() => {
        void confetti({
          particleCount: b.count,
          spread: 360,
          startVelocity: 34,
          ticks: 95,
          gravity: 0.72,
          scalar: 1.05,
          origin: { x: b.x, y: b.y },
          colors: b.colors,
          zIndex: 120,
        });
      }, b.delayMs);
      fireworkTimersRef.current.push(tid);
    });
  }, []);

  // Live 100ms clock for crisp countdown board & 3-2-1 launch
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => {
      window.clearInterval(id);
      fireworkTimersRef.current.forEach((t) => window.clearTimeout(t));
      fireworkTimersRef.current = [];
      stopSpeaking();
    };
  }, []);

  // Derive synchronized race phase
  const phase: ClubRacePhase = useMemo(() => {
    if (duel.status === 'finished') return 'finished';
    if (duel.status !== 'active') return 'waiting';
    if (duel.raceStartMs > 0 && nowMs < duel.raceStartMs) return 'countdown';
    return 'racing';
  }, [duel.status, duel.raceStartMs, nowMs]);

  const countdownDigit = useMemo(() => {
    if (phase !== 'countdown') return 0;
    return Math.max(1, Math.min(3, Math.ceil((duel.raceStartMs - nowMs) / 1000)));
  }, [phase, duel.raceStartMs, nowMs]);

  const remainingSeconds = useMemo(() => {
    if (duel.status === 'pending') return duel.durationSeconds;
    if (duel.status === 'finished') {
      if (duel.raceEndMs <= 0) return 0;
      const finishTime = Math.max(duel.challengerFinishedAtMs, duel.opponentFinishedAtMs);
      if (finishTime > 0 && duel.finishReason === 'finished_first') {
        return Math.max(0, Math.ceil((duel.raceEndMs - finishTime) / 1000));
      }
      return 0;
    }
    if (phase === 'countdown') return duel.durationSeconds;
    if (duel.raceEndMs <= 0) return duel.durationSeconds;
    return Math.max(0, (duel.raceEndMs - nowMs) / 1000);
  }, [
    duel.status,
    duel.durationSeconds,
    duel.raceEndMs,
    duel.challengerFinishedAtMs,
    duel.opponentFinishedAtMs,
    duel.finishReason,
    phase,
    nowMs,
  ]);

  const winnerRole: 'challenger' | 'opponent' | 'draw' | null = useMemo(() => {
    if (duel.status !== 'finished') return null;
    if (!duel.winnerUid || duel.finishReason === 'draw') return 'draw';
    if (duel.winnerUid === duel.challengerUid) return 'challenger';
    if (duel.winnerUid === duel.opponentUid) return 'opponent';
    return 'draw';
  }, [duel.status, duel.winnerUid, duel.finishReason, duel.challengerUid, duel.opponentUid]);

  // Countdown tick audio + launch jet sound
  useEffect(() => {
    if (phase === 'countdown' && countdownDigit > 0 && lastCountdownBeepRef.current !== countdownDigit) {
      lastCountdownBeepRef.current = countdownDigit;
      playTileClick();
    } else if (phase === 'racing' && lastCountdownBeepRef.current !== 0) {
      lastCountdownBeepRef.current = 0;
      playAircraftFlyby();
    }
  }, [phase, countdownDigit]);

  // Timeout auto-finalization when countdown hits 0
  useEffect(() => {
    if (
      phase === 'racing' &&
      myRole !== 'spectator' &&
      duel.raceEndMs > 0 &&
      nowMs >= duel.raceEndMs + 250 &&
      !timeoutTriggeredRef.current
    ) {
      timeoutTriggeredRef.current = true;
      void finalizeClubDuelOnTimeoutTx({ clubId: duel.clubId, duelId: duel.duelId }).catch(
        () => {
          timeoutTriggeredRef.current = false;
        }
      );
    }
  }, [phase, myRole, duel.raceEndMs, duel.clubId, duel.duelId, nowMs]);

  // Idempotent Gem Settlement + Victory Confetti when finished
  useEffect(() => {
    if (duel.status !== 'finished') return;

    if (!celebratedRef.current) {
      celebratedRef.current = true;
      const iWon = duel.winnerUid === myUid;
      const hasWinner = Boolean(duel.winnerUid) && duel.finishReason !== 'draw';
      if (iWon || (myRole === 'spectator' && hasWinner)) {
        launchVictoryFireworksShow();
      }
    }

    if (myRole === 'spectator' || settledRef.current) return;
    const alreadySettled =
      myRole === 'challenger' ? duel.challengerSettled : duel.opponentSettled;
    if (alreadySettled) {
      settledRef.current = true;
      return;
    }

    settledRef.current = true;
    const outcome: 'win' | 'loss' | 'draw' =
      !duel.winnerUid || duel.finishReason === 'draw'
        ? 'draw'
        : duel.winnerUid === myUid
          ? 'win'
          : 'loss';
    const otherName =
      myRole === 'challenger' ? duel.opponentName : duel.challengerName;

    void (async () => {
      try {
        await markClubDuelSettled(duel.clubId, duel.duelId, myRole);
        await settleClubVocabDuelGems({
          stakeGems: duel.stakeGems,
          outcome,
          opponentName: otherName,
        });
      } catch {
        // Ignore duplicate settlement contention
      }
    })();
  }, [
    duel.status,
    duel.winnerUid,
    duel.finishReason,
    duel.challengerSettled,
    duel.opponentSettled,
    duel.clubId,
    duel.duelId,
    duel.stakeGems,
    duel.challengerName,
    duel.opponentName,
    myRole,
    myUid,
    settleClubVocabDuelGems,
    launchVictoryFireworksShow,
  ]);

  const currentQuestion = useMemo(() => {
    if (!duel.questions || duel.questions.length === 0) return null;
    return duel.questions[questionIdx % duel.questions.length];
  }, [duel.questions, questionIdx]);

  const handleSelectOption = useCallback(
    async (optIndex: number) => {
      if (
        phase !== 'racing' ||
        myRole === 'spectator' ||
        !currentQuestion ||
        submittingAnswer ||
        selectedOpt !== null
      ) {
        return;
      }

      const isCorrect = optIndex === currentQuestion.correctIndex;
      setSelectedOpt(optIndex);
      setAnswerFeedback(isCorrect ? 'correct' : 'wrong');
      setSubmittingAnswer(true);

      if (isCorrect) {
        playCorrectChime();
      } else {
        playWrongBuzz();
      }

      try {
        const result = await submitClubDuelAnswerTx({
          clubId: duel.clubId,
          duelId: duel.duelId,
          uid: myUid,
          isCorrect,
        });
        if (isCorrect && result.nextStreak >= 3) {
          playAircraftFlyby();
        }
      } catch {
        // Handled cleanly on next snapshot
      }

      window.setTimeout(() => {
        setQuestionIdx((prev) => prev + 1);
        setSelectedOpt(null);
        setAnswerFeedback('idle');
        setSubmittingAnswer(false);
      }, isCorrect ? 360 : 620);
    },
    [
      phase,
      myRole,
      currentQuestion,
      submittingAnswer,
      selectedOpt,
      duel.clubId,
      duel.duelId,
      myUid,
    ]
  );

  // Desktop keyboard shortcuts 1-4 for rapid racing
  useEffect(() => {
    if (phase !== 'racing' || myRole === 'spectator') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const idx = Number(e.key) - 1;
        void handleSelectOption(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, myRole, handleSelectOption]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setGameSfxMuted(next);
  };

  const handleCycleCamera = () => {
    const modes: ClubRaceCameraMode[] = ['broadcast', 'chase_p1', 'chase_p2', 'overhead'];
    const idx = modes.indexOf(cameraMode);
    setCameraMode(modes[(idx + 1) % modes.length]);
  };

  const cameraLabel: Record<ClubRaceCameraMode, string> = {
    broadcast: 'Toàn cảnh',
    chase_p1: 'Đuôi Cam',
    chase_p2: 'Đuôi Xanh',
    overhead: 'Trên cao',
  };

  const handleAccept = async () => {
    setBusyAction(true);
    try {
      await acceptClubVocabDuel(duel.clubId, duel.duelId);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể nhận lời thách đấu.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDecline = async () => {
    setBusyAction(true);
    try {
      await declineClubVocabDuel(duel.clubId, duel.duelId);
      onClose();
    } catch {
      addToast('error', 'Không thể từ chối kèo lúc này.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCancel = async () => {
    setBusyAction(true);
    try {
      await cancelClubVocabDuel(duel.clubId, duel.duelId);
      onClose();
    } catch {
      addToast('error', 'Không thể hủy kèo lúc này.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleForfeit = async () => {
    setBusyAction(true);
    try {
      await forfeitClubDuelTx({ clubId: duel.clubId, duelId: duel.duelId, uid: myUid });
      setConfirmForfeit(false);
    } catch {
      addToast('error', 'Không thể đầu hàng lúc này.');
    } finally {
      setBusyAction(false);
    }
  };

  const p1Pct = Math.min(100, Math.round((duel.challengerScore / Math.max(1, duel.targetCorrect)) * 100));
  const p2Pct = Math.min(100, Math.round((duel.opponentScore / Math.max(1, duel.targetCorrect)) * 100));
  const isUrgent = phase === 'racing' && remainingSeconds <= 10;
  const isWarning = phase === 'racing' && remainingSeconds > 10 && remainingSeconds <= 20;

  const outcomeTitle = useMemo(() => {
    if (duel.status !== 'finished') return '';
    if (winnerRole === 'draw') return 'HÒA NHAU NGANG TÀI NGANG SỨC!';
    if (myRole === 'spectator') {
      const champ = winnerRole === 'challenger' ? duel.challengerName : duel.opponentName;
      return `${champ.toUpperCase()} VỀ ĐÍCH SỐ 1!`;
    }
    return duel.winnerUid === myUid ? 'CHIẾN THẮNG NGOẠN MỤC!' : 'VỀ NHÌ ĐẦY NỖ LỰC!';
  }, [duel.status, duel.winnerUid, duel.challengerName, duel.opponentName, winnerRole, myRole, myUid]);

  const finishReasonText = useMemo(() => {
    if (duel.finishReason === 'finished_first') return 'Cán đích đầu tiên trên đường bay 3D';
    if (duel.finishReason === 'time_up') return 'Hết thời gian đếm ngược — phân thắng bại theo điểm';
    if (duel.finishReason === 'forfeit') return 'Đối thủ rời đường băng sớm';
    if (duel.finishReason === 'draw') return 'Hai phi công đạt điểm bằng nhau khi hết giờ';
    return '';
  }, [duel.finishReason]);

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-[#081326] text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Đấu trường Phi công Đua Từ Vựng 3D"
    >
      {/* Top Broadcast Scoreboard & Prominent Countdown Timer Board */}
      <header className="shrink-0 bg-[#0b1a33] border-b border-sky-400/25 px-3 sm:px-5 py-2.5">
        <div className="max-w-6xl mx-auto flex flex-col gap-2">
          {/* Row 1: Match Meta + Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FF6B00] text-white text-[11px] font-black uppercase tracking-wide shrink-0">
                <Plane className="w-3.5 h-3.5" />
                <span>Đấu trường 3D</span>
              </span>
              <span className="text-xs font-bold text-sky-200 truncate hidden sm:inline">
                {duel.clubName} · Cấp {duel.levelId === 'MIX' ? 'Tổng hợp A1–C1' : duel.levelId} · Mục tiêu {duel.targetCorrect} từ
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-extrabold tabular-nums shrink-0">
                <Gem className="w-3 h-3" />
                <span>Cược {duel.stakeGems.toLocaleString('vi-VN')}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCycleCamera}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-sky-100 cursor-pointer transition-colors"
                title="Đổi góc quay Camera 3D"
              >
                <Camera className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">{cameraLabel[cameraMode]}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-100 cursor-pointer transition-colors"
                title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              </button>
              {phase === 'racing' && myRole !== 'spectator' ? (
                <button
                  type="button"
                  onClick={() => setConfirmForfeit(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/50 text-[11px] font-bold text-rose-300 cursor-pointer transition-colors"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Bỏ cuộc</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Đóng</span>
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Pilot 1 vs Prominent Countdown Board vs Pilot 2 */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            {/* Pilot 1 (Orange) */}
            <div className="bg-[#122646] border border-[#FF6B00]/50 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2">
              <div className="flex items-center justify-between gap-1.5 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B00] shrink-0" />
                  <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {duel.challengerName}
                    {myRole === 'challenger' && (
                      <span className="ml-1 text-[10px] text-amber-300">(Bạn)</span>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  {duel.challengerStreak >= 2 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-amber-300">
                      <Flame className="w-3 h-3" />
                      x{duel.challengerStreak}
                    </span>
                  )}
                  <span className="text-xs sm:text-sm font-black text-[#FF8524]">
                    {duel.challengerScore}/{duel.targetCorrect}
                  </span>
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FFD166] transition-all duration-300"
                  style={{ width: `${p1Pct}%` }}
                />
              </div>
            </div>

            {/* Center Countdown Board (Bảng đếm ngược) */}
            <div
              className={`flex flex-col items-center justify-center px-3.5 sm:px-5 py-1.5 rounded-xl border-2 min-w-[94px] sm:min-w-[122px] tabular-nums transition-colors ${
                isUrgent
                  ? 'bg-rose-950 border-rose-500 text-rose-200'
                  : isWarning
                    ? 'bg-amber-950 border-amber-400 text-amber-200'
                    : 'bg-[#071020] border-sky-400/60 text-white'
              }`}
            >
              <span className="text-[9px] font-black uppercase tracking-widest text-sky-300 flex items-center gap-1">
                <Clock className="w-2.5 h-2.5" />
                <span>Đếm ngược</span>
              </span>
              <span className="text-lg sm:text-2xl font-black leading-none mt-0.5">
                {formatClock(remainingSeconds)}
              </span>
            </div>

            {/* Pilot 2 (Cyan) */}
            <div className="bg-[#122646] border border-cyan-400/50 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2">
              <div className="flex items-center justify-between gap-1.5 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shrink-0" />
                  <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {duel.opponentName}
                    {myRole === 'opponent' && (
                      <span className="ml-1 text-[10px] text-cyan-300">(Bạn)</span>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  {duel.opponentStreak >= 2 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-pink-300">
                      <Flame className="w-3 h-3" />
                      x{duel.opponentStreak}
                    </span>
                  )}
                  <span className="text-xs sm:text-sm font-black text-cyan-300">
                    {duel.opponentScore}/{duel.targetCorrect}
                  </span>
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-pink-400 transition-all duration-300"
                  style={{ width: `${p2Pct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Center Colorful 3D Three.js + GSAP Race Arena */}
      <div className="relative flex-1 min-h-[230px] sm:min-h-[300px] bg-sky-500">
        <ClubVocabRaceScene3D
          challengerName={duel.challengerName}
          opponentName={duel.opponentName}
          challengerScore={duel.challengerScore}
          opponentScore={duel.opponentScore}
          challengerWrong={duel.challengerWrong}
          opponentWrong={duel.opponentWrong}
          challengerStreak={duel.challengerStreak}
          opponentStreak={duel.opponentStreak}
          targetCorrect={duel.targetCorrect}
          phase={phase}
          countdownDigit={countdownDigit}
          winnerRole={winnerRole}
          cameraMode={cameraMode}
          myRole={myRole}
        />

        {/* Waiting Overlay (Pending Invite) */}
        {phase === 'waiting' && (
          <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#071122]/75">
            <div className="w-full max-w-md rounded-2xl bg-[#0e203d] border-2 border-sky-400/50 p-5 sm:p-6 text-center space-y-4 shadow-2xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#FF6B00] to-amber-400 flex items-center justify-center shadow-lg">
                <Plane className="w-7 h-7 text-white" />
              </div>

              {duel.status === 'pending' && myRole === 'challenger' && (
                <>
                  <div>
                    <h3 className="text-lg font-black text-white">
                      Đang chờ {duel.opponentName} cất cánh...
                    </h3>
                    <p className="text-xs sm:text-sm text-sky-200 mt-1">
                      Lời thách đấu cược{' '}
                      <strong className="text-amber-300">
                        {duel.stakeGems.toLocaleString('vi-VN')} Ngọc
                      </strong>{' '}
                      (Cấp {duel.levelId}, {duel.targetCorrect} từ / {duel.durationSeconds}s) đã gửi trực tiếp trong Club.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleCancel()}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Hủy lời thách đấu
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Thu gọn chờ ở Club
                    </button>
                  </div>
                </>
              )}

              {duel.status === 'pending' && myRole === 'opponent' && (
                <>
                  <div>
                    <h3 className="text-lg font-black text-white">
                      {duel.challengerName} gạ bạn đua máy bay 3D!
                    </h3>
                    <p className="text-xs sm:text-sm text-sky-200 mt-1">
                      Cược{' '}
                      <strong className="text-amber-300">
                        {duel.stakeGems.toLocaleString('vi-VN')} Ngọc
                      </strong>{' '}
                      · Cấp {duel.levelId} · {duel.targetCorrect} từ · {duel.durationSeconds} giây.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleAccept()}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:brightness-110 text-white text-xs sm:text-sm font-black cursor-pointer disabled:opacity-50"
                    >
                      Chấp nhận & Cất cánh!
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleDecline()}
                      className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                    >
                      Từ chối
                    </button>
                  </div>
                </>
              )}

              {(duel.status === 'cancelled' || duel.status === 'declined') && (
                <>
                  <h3 className="text-lg font-black text-rose-300">
                    {duel.status === 'cancelled'
                      ? 'Trận đấu đã bị hủy bởi người thách đấu'
                      : `${duel.opponentName} đã từ chối lời thách đấu`}
                  </h3>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Quay lại Club
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Synchronized 3 - 2 - 1 Launch Overlay */}
        {phase === 'countdown' && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-[#071122]/45">
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FF6B00] text-white text-xs font-black uppercase tracking-widest">
                Chuẩn bị cất cánh
              </div>
              <div className="text-7xl sm:text-9xl font-black text-amber-300 drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)] tabular-nums">
                {countdownDigit}
              </div>
              <p className="text-sm font-bold text-white drop-shadow">
                Trả lời đúng từ vựng để tăng tốc phản lực về đích!
              </p>
            </div>
          </div>
        )}

        {/* Victory / Result Overlay */}
        {phase === 'finished' && (
          <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#071122]/78">
            <div className="w-full max-w-lg rounded-2xl bg-[#0e203d] border-2 border-amber-400/70 p-5 sm:p-6 text-center space-y-4 shadow-2xl">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-[#FF6B00] flex items-center justify-center shadow-lg">
                <Trophy className="w-8 h-8 text-white" />
              </div>

              <div>
                <h3 className="text-xl sm:text-2xl font-black text-amber-300">
                  {outcomeTitle}
                </h3>
                <p className="text-xs sm:text-sm text-sky-200 mt-1">{finishReasonText}</p>
              </div>

              {/* Final Score Comparison */}
              <div className="grid grid-cols-2 gap-3 text-left">
                <div
                  className={`rounded-xl p-3 border ${
                    winnerRole === 'challenger'
                      ? 'bg-amber-500/15 border-amber-400'
                      : 'bg-slate-800/80 border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-bold text-[#FF8524] truncate">
                    {duel.challengerName}
                  </div>
                  <div className="text-xl font-black text-white tabular-nums mt-0.5">
                    {duel.challengerScore}/{duel.targetCorrect} từ
                  </div>
                  <div className="text-[11px] text-slate-300">Sai: {duel.challengerWrong}</div>
                </div>

                <div
                  className={`rounded-xl p-3 border ${
                    winnerRole === 'opponent'
                      ? 'bg-cyan-500/15 border-cyan-400'
                      : 'bg-slate-800/80 border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-bold text-cyan-300 truncate">
                    {duel.opponentName}
                  </div>
                  <div className="text-xl font-black text-white tabular-nums mt-0.5">
                    {duel.opponentScore}/{duel.targetCorrect} từ
                  </div>
                  <div className="text-[11px] text-slate-300">Sai: {duel.opponentWrong}</div>
                </div>
              </div>

              {/* Gem & EXP Payout Pill */}
              {myRole !== 'spectator' && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#071122] border border-amber-400/40 text-xs sm:text-sm font-extrabold">
                  <Award className="w-4 h-4 text-amber-400" />
                  {winnerRole === 'draw' ? (
                    <span className="text-sky-200">
                      Hoàn cược {duel.stakeGems.toLocaleString('vi-VN')} Ngọc · +{CLUB_DUEL_DRAW_EXP} Exp
                    </span>
                  ) : duel.winnerUid === myUid ? (
                    <span className="text-emerald-300">
                      +{duel.stakeGems.toLocaleString('vi-VN')} Ngọc · +{CLUB_DUEL_WIN_EXP} Exp
                    </span>
                  ) : (
                    <span className="text-rose-300">
                      -{duel.stakeGems.toLocaleString('vi-VN')} Ngọc · +{CLUB_DUEL_LOSS_EXP} Exp
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {duel.winnerUid === myUid && (
                  <button
                    type="button"
                    onClick={launchVictoryFireworksShow}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-cyan-500 hover:brightness-110 text-white text-xs sm:text-sm font-black cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Bắn pháo hoa</span>
                  </button>
                )}
                {myRole !== 'spectator' && onRematch && (
                  <button
                    type="button"
                    onClick={() => onRematch(duel)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:brightness-110 text-white text-xs sm:text-sm font-black cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Tái đấu ngay</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Quay lại Club
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Confirm Forfeit Inline Dialog */}
        {confirmForfeit && phase === 'racing' && (
          <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#071122]/80">
            <div className="w-full max-w-sm rounded-2xl bg-[#102341] border border-rose-500/60 p-5 text-center space-y-4">
              <h4 className="text-base font-black text-rose-300">Xác nhận rời đường đua?</h4>
              <p className="text-xs text-slate-200">
                Nếu bỏ cuộc giữa chừng, đối thủ sẽ thắng và nhận{' '}
                <strong>{duel.stakeGems.toLocaleString('vi-VN')} Ngọc</strong> cược.
              </p>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleForfeit()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  Xác nhận bỏ cuộc
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmForfeit(false)}
                  className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
                >
                  Tiếp tục bay
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Vocabulary Cockpit (for Active Racers) OR Spectator Strip */}
      <footer className="shrink-0 bg-[#0b1a33] border-t border-sky-400/25 px-3 sm:px-5 py-3">
        <div className="max-w-4xl mx-auto">
          {myRole === 'spectator' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 py-1">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-sky-200">
                <Eye className="w-4 h-4 text-cyan-400" />
                <span>
                  Chế độ khán giả trực tiếp · {duel.challengerName} vs {duel.opponentName}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCycleCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-extrabold text-white cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Góc nhìn: {cameraLabel[cameraMode]}</span>
              </button>
            </div>
          ) : phase === 'racing' && currentQuestion ? (
            <div className="space-y-2.5">
              {/* Question Prompt & Audio Pronunciation */}
              <div className="flex items-center justify-between gap-3 bg-[#122646] border border-sky-400/30 rounded-xl px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-sky-500/25 text-sky-300 text-[10px] font-black uppercase">
                      {currentQuestion.levelId} · Câu #{questionIdx + 1}
                    </span>
                    {currentQuestion.ipa && (
                      <span className="text-xs font-mono text-amber-300">
                        {currentQuestion.ipa}
                      </span>
                    )}
                  </div>
                  <p className="text-sm sm:text-base font-extrabold text-white mt-0.5 leading-snug">
                    {currentQuestion.prompt}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => speakEnglish(currentQuestion.word, { rate: 0.95 })}
                  title="Nghe phát âm từ vựng"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer transition-colors"
                >
                  <Volume2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Nghe</span>
                </button>
              </div>

              {/* 4 Vibrant Option Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentQuestion.options.map((opt, idx) => {
                  const isPicked = selectedOpt === idx;
                  const isRight = idx === currentQuestion.correctIndex;
                  let btnStyle =
                    'bg-[#142a4f] hover:bg-[#1b396b] border-sky-400/35 text-white hover:border-amber-400';

                  if (selectedOpt !== null) {
                    if (isRight) {
                      btnStyle =
                        'bg-emerald-600 border-emerald-300 text-white shadow-lg shadow-emerald-500/30';
                    } else if (isPicked && !isRight) {
                      btnStyle = 'bg-rose-600 border-rose-300 text-white';
                    } else {
                      btnStyle = 'bg-slate-800/70 border-slate-700 text-slate-400';
                    }
                  }

                  return (
                    <button
                      key={`${currentQuestion.id}_${idx}`}
                      type="button"
                      disabled={selectedOpt !== null || submittingAnswer}
                      onClick={() => void handleSelectOption(idx)}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 sm:py-3 rounded-xl border-2 text-left text-xs sm:text-sm font-bold transition-all cursor-pointer disabled:cursor-default ${btnStyle}`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-black/30 flex items-center justify-center text-xs font-black shrink-0">
                          {idx + 1}
                        </span>
                        <span className="truncate">{opt}</span>
                      </span>
                      {selectedOpt !== null && isRight && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
                      )}
                      {selectedOpt !== null && isPicked && !isRight && (
                        <XCircle className="w-4 h-4 text-rose-200 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {answerFeedback !== 'idle' && (
                <div
                  className={`text-center text-xs font-black ${
                    answerFeedback === 'correct' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {answerFeedback === 'correct'
                    ? 'TĂNG TỐC PHẢN LỰC! Máy bay đang lao mạnh về đích!'
                    : 'Gặp vùng nhiễu động! Chọn nhanh câu tiếp theo để bứt phá!'}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 py-1.5 text-xs text-sky-200 font-semibold">
              <Plane className="w-4 h-4 text-[#FF6B00]" />
              <span>
                {phase === 'countdown'
                  ? 'Động cơ đã bật — sẵn sàng bứt tốc ngay khi hết đếm ngược!'
                  : phase === 'finished'
                    ? 'Chuyến bay đối kháng đã hoàn tất.'
                    : 'Đang chờ cả hai phi công sẵn sàng trên đường băng xuất phát...'}
              </span>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
