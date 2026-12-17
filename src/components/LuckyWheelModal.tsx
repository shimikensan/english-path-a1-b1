import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Clock,
  Flame,
  Gem,
  Gift,
  History,
  RotateCw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getLuckyWheelAvailability,
  getTimeUntilNextDaySpinVi,
  LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS,
  LUCKY_WHEEL_SEGMENTS,
  LUCKY_WHEEL_SLICE_DEG,
  LUCKY_WHEEL_SPIN_EXP,
  pickWeightedWheelSegment,
  type LuckyWheelSegment,
} from '../data/luckyWheel';
import {
  playFireworkSalvoSfx,
  playWheelTickSfx,
  startWheelSpinTensionAudio,
  unlockCockpitAudio,
  useCockpitAudio,
} from '../utils/cockpitAudio';
import {
  playLuckyWheelDisappointedSfx,
  playLuckyWheelExtraSpinBell,
  playLuckyWheelGemTingTing,
  prepareLuckyWheelSoundLib,
  syncLuckyWheelHowlerMute,
} from '../utils/luckyWheelSoundLib';

type WheelPhase = 'IDLE' | 'SPINNING' | 'RESULT';
type SpinStage = 'idle' | 'launch' | 'cruise' | 'climax';
type ImpactShakeKind = 'none' | 'gem' | 'jackpot';

interface SparkParticle {
  id: number;
  dx: number;
  dy: number;
  color: string;
  size: number;
  delayMs: number;
  rotateDeg: number;
}

const CONFETTI_COLORS = ['#F59E0B', '#38BDF8', '#FF6B00', '#10B981', '#A855F7', '#F43F5E'];

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeWedgePath(
  cx: number,
  cy: number,
  r: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const start = polarToCartesian(cx, cy, r, startAngleDeg);
  const end = polarToCartesian(cx, cy, r, endAngleDeg);
  const largeArcFlag = endAngleDeg - startAngleDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function buildSparkBurst(isJackpot: boolean): SparkParticle[] {
  const count = isJackpot ? 34 : 22;
  return Array.from({ length: count }, (_, idx) => {
    const angle = (idx / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
    const dist = (isJackpot ? 130 : 95) + Math.random() * 80;
    return {
      id: idx,
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist,
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      size: 6 + Math.round(Math.random() * 5),
      delayMs: Math.round(Math.random() * 90),
      rotateDeg: Math.round(Math.random() * 360),
    };
  });
}

function formatSpinTime(ms: number, dateKey: string): string {
  if (!ms || ms <= 0) return dateKey;
  try {
    const d = new Date(ms);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return dateKey;
  }
}

interface LuckyWheelModalProps {
  open: boolean;
  onClose: () => void;
  onRewardLanded?: (segment: LuckyWheelSegment) => void;
}

export function LuckyWheelModal({ open, onClose, onRewardLanded }: LuckyWheelModalProps) {
  const {
    hangarState,
    hangarHydrated,
    gemBreakdown,
    consumeLuckyWheelTurn,
    consumePaidLuckyWheelTurn,
    grantLuckyWheelReward,
  } = useApp();
  const { audioEnabled, toggleAudio } = useCockpitAudio();

  const [phase, setPhase] = useState<WheelPhase>('IDLE');
  const [spinStage, setSpinStage] = useState<SpinStage>('idle');
  const [impactShake, setImpactShake] = useState<ImpactShakeKind>('none');
  const [impactShakeKey, setImpactShakeKey] = useState<number>(0);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [clackerKick, setClackerKick] = useState<number>(0);
  const [activeLedOffset, setActiveLedOffset] = useState<number>(0);
  const [landedSegment, setLandedSegment] = useState<LuckyWheelSegment | null>(null);
  const [sparks, setSparks] = useState<SparkParticle[]>([]);
  const [sparkKey, setSparkKey] = useState<number>(0);

  const rotationRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const clackerTimeoutRef = useRef<number | null>(null);
  const impactShakeTimeoutRef = useRef<number | null>(null);
  const stopTensionAudioRef = useRef<(() => void) | null>(null);
  const pendingRewardRef = useRef<LuckyWheelSegment | null>(null);
  const phaseRef = useRef<WheelPhase>('IDLE');
  phaseRef.current = phase;

  const availability = useMemo(
    () => getLuckyWheelAvailability(hangarState.luckyWheel),
    [hangarState.luckyWheel]
  );

  const timeUntilTomorrow = useMemo(() => getTimeUntilNextDaySpinVi(), [open, phase]);

  // Reset stale result banner whenever the modal is freshly opened
  useEffect(() => {
    if (open && phaseRef.current !== 'SPINNING') {
      setPhase('IDLE');
      setLandedSegment(null);
      setSparks([]);
      setImpactShake('none');
    }
  }, [open]);

  // Sync Howler.js audio library mute state & immediately silence spin tension if muted mid-spin
  useEffect(() => {
    syncLuckyWheelHowlerMute(audioEnabled);
    if (!audioEnabled && stopTensionAudioRef.current) {
      stopTensionAudioRef.current();
      stopTensionAudioRef.current = null;
    }
  }, [audioEnabled]);

  // Ambient LED chase while idle or spinning
  useEffect(() => {
    if (!open || prefersReducedMotion()) return;
    const interval = window.setInterval(
      () => setActiveLedOffset((prev) => (prev + 1) % 10),
      phase === 'SPINNING' ? (spinStage === 'climax' ? 65 : 90) : 420
    );
    return () => window.clearInterval(interval);
  }, [open, phase, spinStage]);

  // Lock background page scroll & allow Escape key to close modal when not spinning
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phaseRef.current !== 'SPINNING') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  // Safety net: if component unmounts unexpectedly mid-spin, commit pending reward & stop audio
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (clackerTimeoutRef.current !== null) {
        window.clearTimeout(clackerTimeoutRef.current);
      }
      if (impactShakeTimeoutRef.current !== null) {
        window.clearTimeout(impactShakeTimeoutRef.current);
      }
      if (stopTensionAudioRef.current) {
        stopTensionAudioRef.current();
        stopTensionAudioRef.current = null;
      }
      if (pendingRewardRef.current) {
        const seg = pendingRewardRef.current;
        pendingRewardRef.current = null;
        grantLuckyWheelReward(seg);
      }
    };
  }, [grantLuckyWheelReward]);

  const finishSpin = useCallback(
    (segment: LuckyWheelSegment) => {
      if (stopTensionAudioRef.current) {
        stopTensionAudioRef.current();
        stopTensionAudioRef.current = null;
      }
      pendingRewardRef.current = null;
      setSpinStage('idle');
      setLandedSegment(segment);
      setPhase('RESULT');
      grantLuckyWheelReward(segment);
      onRewardLanded?.(segment);

      if (segment.gems > 0) {
        const isJackpot = segment.gems >= 750;
        const isBigImpact = segment.gems >= 500;
        playLuckyWheelGemTingTing(segment.gems);
        if (isJackpot) {
          window.setTimeout(() => playFireworkSalvoSfx(), 260);
        }
        if (!prefersReducedMotion()) {
          setSparks(buildSparkBurst(isJackpot));
          setSparkKey((k) => k + 1);
          setImpactShake(isBigImpact ? 'jackpot' : 'gem');
          setImpactShakeKey((k) => k + 1);
          if (impactShakeTimeoutRef.current !== null) {
            window.clearTimeout(impactShakeTimeoutRef.current);
          }
          impactShakeTimeoutRef.current = window.setTimeout(
            () => setImpactShake('none'),
            isBigImpact ? 850 : 620
          );
        }
      } else if (segment.extraSpins > 0) {
        playLuckyWheelExtraSpinBell();
        if (!prefersReducedMotion()) {
          setSparks(buildSparkBurst(false));
          setSparkKey((k) => k + 1);
          setImpactShake('gem');
          setImpactShakeKey((k) => k + 1);
          if (impactShakeTimeoutRef.current !== null) {
            window.clearTimeout(impactShakeTimeoutRef.current);
          }
          impactShakeTimeoutRef.current = window.setTimeout(() => setImpactShake('none'), 560);
        }
      } else {
        playLuckyWheelDisappointedSfx();
      }
    },
    [grantLuckyWheelReward, onRewardLanded]
  );

  const launchWheelSpinAnimation = useCallback(() => {
    const { segment, index } = pickWeightedWheelSegment();
    pendingRewardRef.current = segment;
    setLandedSegment(null);
    setSparks([]);
    setImpactShake('none');
    setPhase('SPINNING');
    setSpinStage('launch');

    const reduced = prefersReducedMotion();
    const sliceCenterDeg = index * LUCKY_WHEEL_SLICE_DEG + LUCKY_WHEEL_SLICE_DEG / 2;
    const desiredMod = (360 - (sliceCenterDeg % 360)) % 360;
    // Subtle natural jitter inside the winning wedge (never close to the ±18° boundary)
    const jitter = reduced ? 0 : (Math.random() - 0.5) * 20;

    const startRot = rotationRef.current;
    const currentMod = ((startRot % 360) + 360) % 360;
    const deltaToTarget = (((desiredMod + jitter - currentMod) % 360) + 360) % 360;
    const fullTurns = reduced ? 1 : 6 + Math.floor(Math.random() * 3); // 6..8 full rotations
    const totalDelta = fullTurns * 360 + deltaToTarget;
    const durationMs = reduced ? 550 : 4500;

    // Launch dramatic spinning soundtrack synced to wheel duration
    if (stopTensionAudioRef.current) {
      stopTensionAudioRef.current();
    }
    stopTensionAudioRef.current = startWheelSpinTensionAudio(durationMs / 1000);

    let lastPegIndex = Math.floor(startRot / LUCKY_WHEEL_SLICE_DEG);
    let activeStage: SpinStage = 'launch';
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = easeOutQuint(t);
      const currentRot = startRot + totalDelta * eased;

      rotationRef.current = currentRot;
      setRotationDeg(currentRot);

      // Transition dramatic CSS vibration intensity across Launch -> Cruise -> Climax crawl
      const nextStage: SpinStage = t < 0.12 ? 'launch' : t < 0.68 ? 'cruise' : 'climax';
      if (nextStage !== activeStage) {
        activeStage = nextStage;
        setSpinStage(nextStage);
      }

      const currentPegIndex = Math.floor(currentRot / LUCKY_WHEEL_SLICE_DEG);
      if (currentPegIndex !== lastPegIndex) {
        lastPegIndex = currentPegIndex;
        const speedRatio = Math.max(0, 1 - t);
        playWheelTickSfx(speedRatio);

        setClackerKick(-26);
        if (clackerTimeoutRef.current !== null) {
          window.clearTimeout(clackerTimeoutRef.current);
        }
        clackerTimeoutRef.current = window.setTimeout(() => {
          setClackerKick(0);
        }, 70);
      }

      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        setClackerKick(0);
        finishSpin(segment);
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, [finishSpin]);

  const handleSpin = useCallback(() => {
    if (phaseRef.current === 'SPINNING') return;
    if (!hangarHydrated || availability.totalAvailableSpins <= 0) return;

    unlockCockpitAudio();
    prepareLuckyWheelSoundLib();
    const consumed = consumeLuckyWheelTurn();
    if (!consumed) return;

    launchWheelSpinAnimation();
  }, [hangarHydrated, availability.totalAvailableSpins, consumeLuckyWheelTurn, launchWheelSpinAnimation]);

  const handleBuySpinWithGems = useCallback(() => {
    if (phaseRef.current === 'SPINNING' || !hangarHydrated) return;
    unlockCockpitAudio();
    prepareLuckyWheelSoundLib();
    const consumed = consumePaidLuckyWheelTurn();
    if (!consumed) return;

    launchWheelSpinAnimation();
  }, [hangarHydrated, consumePaidLuckyWheelTurn, launchWheelSpinAnimation]);

  if (!open) return null;

  const isSpinning = phase === 'SPINNING';
  const canSpin = !isSpinning && hangarHydrated && availability.totalAvailableSpins > 0;
  const isOutOfSpins = !isSpinning && hangarHydrated && availability.totalAvailableSpins === 0;
  const canAffordExtraSpin = hangarHydrated && gemBreakdown.availableGems >= LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS;
  const missingGemsForSpin = Math.max(0, LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS - gemBreakdown.availableGems);
  const history = hangarState.luckyWheel?.recentHistory ?? [];

  const screenShakeClass = isSpinning
    ? spinStage === 'launch'
      ? 'lw-shake-launch'
      : spinStage === 'climax'
        ? 'lw-shake-climax'
        : 'lw-shake-cruise'
    : impactShake === 'jackpot'
      ? 'lw-shake-jackpot-impact'
      : impactShake === 'gem'
        ? 'lw-shake-gem-impact'
        : '';

  const modalContent = (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lucky-wheel-modal-title"
      onClick={() => {
        if (!isSpinning) onClose();
      }}
    >
      <div
        className={`relative w-full max-w-5xl max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2.5rem)] flex flex-col rounded-2xl border bg-[#07111F] text-white shadow-2xl overflow-hidden transition-colors duration-300 ${
          impactShake === 'jackpot'
            ? 'border-amber-400/90 shadow-[0_0_55px_rgba(245,158,11,0.45)]'
            : impactShake === 'gem'
              ? 'border-sky-400/80 shadow-[0_0_40px_rgba(56,189,248,0.38)]'
              : isSpinning && spinStage === 'climax'
                ? 'border-[#FF6B00]/80 shadow-[0_0_45px_rgba(255,107,0,0.32)]'
                : 'border-slate-700/80'
        } ${screenShakeClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle aviation cockpit glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-24 w-80 h-80 rounded-full bg-[#FF6B00]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -right-20 w-80 h-80 rounded-full bg-sky-500/15 blur-3xl"
        />

        {/* Pinned Modal Top Header (never covered or scrolled out of view) */}
        <div className="relative z-20 shrink-0 flex items-center justify-between gap-3 sm:gap-4 px-4 sm:px-7 py-3.5 sm:py-4 border-b border-slate-800/90 bg-[#07111F]/95 backdrop-blur-sm">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-semibold text-[#FF8524]">
              <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Quà đăng nhập học mỗi ngày</span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-sky-300 hidden sm:inline">
                10 mức phần thưởng · Tối đa 1.000 Ngọc · +{LUCKY_WHEEL_SPIN_EXP} Exp/lượt
              </span>
            </div>
            <h2
              id="lucky-wheel-modal-title"
              className="text-base sm:text-xl font-extrabold tracking-tight text-white mt-0.5 truncate"
            >
              Vòng Quay May Mắn Phi Công
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleAudio}
              title={audioEnabled ? 'Tắt âm thanh vòng quay' : 'Bật âm thanh vòng quay'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {audioEnabled ? (
                <Volume2 className="w-4 h-4 text-sky-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              <span className="hidden sm:inline">{audioEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</span>
            </button>
            <button
              type="button"
              disabled={isSpinning}
              onClick={onClose}
              aria-label="Đóng vòng quay may mắn"
              title="Đóng cửa sổ (Esc)"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-600 bg-slate-800/90 hover:bg-rose-600 hover:border-rose-500 text-xs font-bold text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <X className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Đóng</span>
            </button>
          </div>
        </div>

        {/* Scrollable Main 2-Column Content */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 p-4 sm:p-7 items-center">
          {/* Left Column: Interactive 10-Segment Wheel Stage */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="relative w-full max-w-[264px] sm:max-w-[400px] aspect-square flex items-center justify-center select-none">
              {/* Ambient aura & dramatic tension / impact shockwave behind wheel */}
              <div
                aria-hidden="true"
                className={`absolute inset-4 rounded-full transition-opacity duration-500 blur-2xl ${
                  landedSegment && landedSegment.gems >= 750
                    ? 'bg-amber-400/45 opacity-100'
                    : landedSegment && landedSegment.gems > 0
                      ? 'bg-sky-400/35 opacity-100'
                      : isSpinning && spinStage === 'climax'
                        ? 'bg-[#FF6B00]/40 opacity-100 lw-climax-aura'
                        : isSpinning
                          ? 'bg-[#FF6B00]/25 opacity-100'
                          : 'bg-sky-500/15 opacity-75'
                }`}
              />

              {/* Dramatic CSS Shockwave Ring on Gem / Bonus Landing */}
              {impactShake !== 'none' && (
                <div
                  key={`shock-${impactShakeKey}`}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-6 rounded-full border-4 z-20 lw-impact-shockwave ${
                    impactShake === 'jackpot'
                      ? 'border-amber-300 shadow-[0_0_32px_rgba(251,191,36,0.8)]'
                      : 'border-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.75)]'
                  }`}
                />
              )}

              {/* Celebratory Spark Burst */}
              {sparks.length > 0 && (
                <div
                  key={sparkKey}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-visible"
                >
                  {sparks.map((s) => (
                    <span
                      key={s.id}
                      className="absolute rounded-sm"
                      style={{
                        width: `${s.size}px`,
                        height: `${s.size * 1.4}px`,
                        backgroundColor: s.color,
                        transform: `translate(${s.dx}px, ${s.dy}px) rotate(${s.rotateDeg}deg)`,
                        opacity: 0,
                        animation: `luckyWheelSpark 950ms cubic-bezier(0.16, 1, 0.3, 1) ${s.delayMs}ms forwards`,
                        ['--dx' as string]: `${s.dx}px`,
                        ['--dy' as string]: `${s.dy}px`,
                        ['--rot' as string]: `${s.rotateDeg}deg`,
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Fixed Top Aviation Pointer Clacker */}
              <div
                aria-hidden="true"
                className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 origin-[50%_14px] transition-transform duration-75"
                style={{ transform: `translateX(-50%) rotate(${clackerKick}deg)` }}
              >
                <svg viewBox="0 0 44 52" className="w-9 h-[42px] sm:w-11 sm:h-[52px] drop-shadow-[0_6px_10px_rgba(0,0,0,0.65)]">
                  <defs>
                    <linearGradient id="lwPointerGold" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#FDE68A" />
                      <stop offset="45%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#B45309" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M22 50 L6 16 C4 10 9 3 16 3 L28 3 C35 3 40 10 38 16 Z"
                    fill="url(#lwPointerGold)"
                    stroke="#FFFBEB"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <circle cx="22" cy="14" r="5" fill="#07111F" stroke="#FEF3C7" strokeWidth="2" />
                </svg>
              </div>

              {/* Rotating 10-Segment SVG Wheel */}
              <svg
                viewBox="0 0 440 440"
                className="relative z-10 w-full h-full drop-shadow-[0_18px_36px_rgba(0,0,0,0.65)]"
                aria-label="Vòng quay may mắn 10 mức phần thưởng"
              >
                <defs>
                  <linearGradient id="lwOuterBezel" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#1E293B" />
                    <stop offset="50%" stopColor="#0F172A" />
                    <stop offset="100%" stopColor="#1E293B" />
                  </linearGradient>
                  <linearGradient id="lwGoldTrim" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FDE68A" />
                    <stop offset="50%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#D97706" />
                  </linearGradient>
                  {LUCKY_WHEEL_SEGMENTS.map((seg) => (
                    <linearGradient
                      key={seg.id}
                      id={`lw-grad-${seg.id}`}
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor={seg.colorStart} />
                      <stop offset="100%" stopColor={seg.colorEnd} />
                    </linearGradient>
                  ))}
                </defs>

                {/* Static Outer Metallic Bezel */}
                <circle cx="220" cy="220" r="215" fill="url(#lwGoldTrim)" />
                <circle cx="220" cy="220" r="209" fill="url(#lwOuterBezel)" />
                <circle
                  cx="220"
                  cy="220"
                  r="194"
                  fill="none"
                  stroke="#F59E0B"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                />

                {/* Static Perimeter 20 Chasing Aviation Bulbs */}
                {Array.from({ length: 20 }, (_, i) => {
                  const pos = polarToCartesian(220, 220, 201.5, i * 18);
                  const isLit =
                    phase === 'RESULT' && landedSegment && landedSegment.tier !== 'miss'
                      ? true
                      : (i + activeLedOffset) % 2 === 0;
                  return (
                    <circle
                      key={i}
                      cx={pos.x}
                      cy={pos.y}
                      r={isLit ? 4.2 : 3.2}
                      fill={isLit ? '#FDE68A' : '#475569'}
                      stroke="#0F172A"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Rotating Disc Group */}
                <g transform={`rotate(${rotationDeg} 220 220)`}>
                  {LUCKY_WHEEL_SEGMENTS.map((seg, i) => {
                    const startAngle = i * LUCKY_WHEEL_SLICE_DEG;
                    const endAngle = startAngle + LUCKY_WHEEL_SLICE_DEG;
                    const midAngle = startAngle + LUCKY_WHEEL_SLICE_DEG / 2;
                    const wedgePath = describeWedgePath(220, 220, 191, startAngle, endAngle);
                    const isWinner = phase === 'RESULT' && landedSegment?.id === seg.id;

                    // Label position along wedge midline (at radius ~130 from center)
                    const labelTopPos = polarToCartesian(220, 220, 144, midAngle);
                    const labelBottomPos = polarToCartesian(220, 220, 118, midAngle);
                    const iconPos = polarToCartesian(220, 220, 171, midAngle);

                    return (
                      <g key={seg.id}>
                        <path
                          d={wedgePath}
                          fill={`url(#lw-grad-${seg.id})`}
                          stroke={isWinner ? '#FEF08A' : '#0F172A'}
                          strokeWidth={isWinner ? 3.5 : 1.8}
                        />

                        {/* Subtle radial highlight line for jackpot/extra tiers */}
                        {seg.tier === 'jackpot' && (
                          <path
                            d={wedgePath}
                            fill="none"
                            stroke="#FEF3C7"
                            strokeOpacity="0.65"
                            strokeWidth="2.5"
                          />
                        )}

                        {/* Outer micro emblem dot/diamond */}
                        <g transform={`translate(${iconPos.x.toFixed(2)}, ${iconPos.y.toFixed(2)}) rotate(${midAngle})`}>
                          {seg.gems > 0 ? (
                            <polygon
                              points="0,-6 5,0 0,6 -5,0"
                              fill={seg.accentColor}
                              fillOpacity="0.92"
                            />
                          ) : seg.extraSpins > 0 ? (
                            <circle r="4.5" fill={seg.accentColor} />
                          ) : (
                            <circle r="3.5" fill="#94A3B8" />
                          )}
                        </g>

                        {/* Primary Value Label */}
                        <text
                          x={labelTopPos.x}
                          y={labelTopPos.y}
                          fill={seg.textColor}
                          fontSize={seg.shortTop.length > 6 ? '13.5' : '16.5'}
                          fontWeight="900"
                          textAnchor="middle"
                          dominantBaseline="central"
                          transform={`rotate(${midAngle} ${labelTopPos.x} ${labelTopPos.y})`}
                          style={{ letterSpacing: '-0.02em' }}
                        >
                          {seg.shortTop}
                        </text>

                        {/* Secondary Subtitle Label */}
                        <text
                          x={labelBottomPos.x}
                          y={labelBottomPos.y}
                          fill={seg.accentColor}
                          fontSize="9.5"
                          fontWeight="800"
                          textAnchor="middle"
                          dominantBaseline="central"
                          transform={`rotate(${midAngle} ${labelBottomPos.x} ${labelBottomPos.y})`}
                          style={{ letterSpacing: '0.06em' }}
                        >
                          {seg.shortBottom}
                        </text>
                      </g>
                    );
                  })}

                  {/* 10 Physical Metallic Pegs on Slice Boundaries */}
                  {LUCKY_WHEEL_SEGMENTS.map((seg, i) => {
                    const peg = polarToCartesian(220, 220, 189, i * LUCKY_WHEEL_SLICE_DEG);
                    return (
                      <circle
                        key={`peg-${seg.id}`}
                        cx={peg.x}
                        cy={peg.y}
                        r="4.2"
                        fill="#FFFBEB"
                        stroke="#B45309"
                        strokeWidth="1.8"
                      />
                    );
                  })}

                  {/* Inner Hub Rim */}
                  <circle cx="220" cy="220" r="52" fill="#0F172A" stroke="url(#lwGoldTrim)" strokeWidth="4" />
                </g>
              </svg>

              {/* Center Interactive Spin / Exchange Hub Button */}
              <button
                type="button"
                disabled={isSpinning || (!canSpin && !canAffordExtraSpin)}
                onClick={canSpin ? handleSpin : handleBuySpinWithGems}
                aria-label={
                  canSpin
                    ? 'Quay vòng quay may mắn ngay'
                    : `Đổi ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS} Ngọc và quay tiếp ngay`
                }
                className={`absolute z-20 w-[66px] h-[66px] sm:w-[88px] sm:h-[88px] rounded-full flex flex-col items-center justify-center border-2 transition-all tabular-nums ${
                  canSpin
                    ? 'bg-gradient-to-b from-[#FF8524] to-[#D94E00] border-amber-200 text-white shadow-[0_0_26px_rgba(255,107,0,0.55)] hover:scale-105 active:scale-95 cursor-pointer'
                    : isOutOfSpins && canAffordExtraSpin
                      ? 'bg-gradient-to-b from-sky-500 to-indigo-600 border-sky-200 text-white shadow-[0_0_24px_rgba(56,189,248,0.5)] hover:scale-105 active:scale-95 cursor-pointer'
                      : 'bg-slate-800 border-slate-600 text-slate-400 cursor-not-allowed'
                }`}
              >
                {isOutOfSpins && canAffordExtraSpin ? (
                  <>
                    <Gem className="w-3.5 h-3.5 sm:w-4 sm:h-4 mb-0.5 text-amber-200" />
                    <span className="text-[10px] sm:text-[11px] font-black tracking-wide leading-none">
                      ĐỔI {LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS}
                    </span>
                    <span className="text-[9px] sm:text-[10px] font-bold text-sky-100 mt-0.5">QUAY NGAY</span>
                  </>
                ) : (
                  <>
                    <RotateCw className={`w-4 h-4 sm:w-5 sm:h-5 mb-0.5 ${isSpinning ? 'animate-spin text-amber-300' : ''}`} />
                    <span className="text-[10px] sm:text-xs font-black tracking-wide leading-none">
                      {isSpinning ? 'ĐANG QUAY' : canSpin ? 'QUAY' : 'HẾT LƯỢT'}
                    </span>
                    {!isSpinning && canSpin && (
                      <span className="text-[9px] sm:text-[10px] font-bold text-amber-100 mt-0.5">
                        Còn {availability.totalAvailableSpins}
                      </span>
                    )}
                    {isOutOfSpins && !canAffordExtraSpin && (
                      <span className="text-[8px] sm:text-[9px] font-semibold text-slate-400 mt-0.5">
                        Cần {LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS} Ngọc
                      </span>
                    )}
                  </>
                )}
              </button>
            </div>

            {/* Primary Action Button Under Wheel */}
            <div className="mt-5 w-full max-w-[380px] flex flex-col items-center gap-2">
              {canSpin || isSpinning ? (
                <button
                  type="button"
                  disabled={!canSpin}
                  onClick={handleSpin}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-3.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all text-center tabular-nums ${
                    canSpin
                      ? 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white shadow-[0_0_24px_rgba(255,107,0,0.38)] cursor-pointer'
                      : 'bg-slate-800/90 border border-slate-700 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {isSpinning ? (
                    <>
                      <RotateCw className="w-4 h-4 animate-spin shrink-0" />
                      <span>Vòng quay đang chạy... chúc bạn may mắn!</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>
                        {availability.hasDailyFreeSpin
                          ? `Quay miễn phí hôm nay (${availability.totalAvailableSpins} lượt)`
                          : `Quay tiếp lượt thưởng (${availability.totalAvailableSpins} lượt)`}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!canAffordExtraSpin}
                    onClick={handleBuySpinWithGems}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-3.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all text-center tabular-nums ${
                      canAffordExtraSpin
                        ? 'bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 hover:from-sky-400 hover:via-blue-500 hover:to-indigo-500 text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] cursor-pointer'
                        : 'bg-slate-800/90 border border-slate-700 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Gem className={`w-4 h-4 shrink-0 ${canAffordExtraSpin ? 'text-amber-300' : 'text-slate-500'}`} />
                    <span>
                      {canAffordExtraSpin
                        ? `Đổi ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS.toLocaleString('vi-VN')} Ngọc & Quay tiếp ngay`
                        : `Cần ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS.toLocaleString('vi-VN')} Ngọc để quay tiếp (thiếu ${missingGemsForSpin.toLocaleString('vi-VN')} Ngọc)`}
                    </span>
                  </button>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Hoặc nhận lượt miễn phí mới sau {timeUntilTomorrow}</span>
                  </div>
                </>
              )}

              <p className="text-[11px] text-slate-400 text-center">
                Mỗi ngày vào học nhận <strong className="text-slate-200">1 lượt miễn phí</strong> và mỗi lần quay đều
                cộng ngay <strong className="text-amber-300">+{LUCKY_WHEEL_SPIN_EXP} Exp</strong>. Hết lượt có thể{' '}
                <strong className="text-sky-300">đổi {LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS} Ngọc lấy +1 lượt</strong>{' '}
                hoặc trúng ô <strong className="text-emerald-400">+2 / +3 lượt</strong> để quay tiếp ngay!
              </p>
            </div>
          </div>

          {/* Right Column: Live HUD, Outcome Banner, 10 Prize Tiers & History */}
          <div className="lg:col-span-5 space-y-4 min-w-0">
            {/* Compact 3-Metric HUD */}
            <div className="grid grid-cols-3 divide-x divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/75 p-3 sm:p-3.5 tabular-nums">
              <div className="pr-2 sm:pr-3 min-w-0">
                <div className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">
                  Lượt còn lại
                </div>
                <div className="mt-1 text-lg sm:text-xl font-extrabold text-[#FF8524]">
                  {availability.totalAvailableSpins}
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  {availability.hasDailyFreeSpin ? '1 lượt ngày' : 'Đã quay ngày'}
                  {availability.extraSpins > 0 ? ` + ${availability.extraSpins}` : ''}
                </div>
              </div>
              <div className="px-2 sm:px-3 min-w-0">
                <div className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">
                  Ngọc hiện có
                </div>
                <div className="mt-1 flex items-center gap-1 text-base sm:text-xl font-extrabold text-sky-300">
                  <Gem className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
                  <span className="truncate">{gemBreakdown.availableGems.toLocaleString('vi-VN')}</span>
                </div>
                <div className="text-[10px] text-slate-500 truncate">Đồng bộ BXH</div>
              </div>
              <div className="pl-2 sm:pl-3 min-w-0">
                <div className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate">
                  Tổng đã trúng
                </div>
                <div className="mt-1 text-base sm:text-xl font-extrabold text-amber-300 truncate">
                  {(hangarState.luckyWheel?.totalGemsWon ?? 0).toLocaleString('vi-VN')}
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  Sau {hangarState.luckyWheel?.totalSpins ?? 0} lượt
                </div>
              </div>
            </div>

            {/* Result Outcome Banner */}
            {phase === 'RESULT' && landedSegment ? (
              <div
                className={`rounded-xl border p-4 transition-all ${
                  landedSegment.tier === 'jackpot'
                    ? 'border-amber-400/70 bg-amber-500/15'
                    : landedSegment.gems > 0
                      ? 'border-sky-400/60 bg-sky-500/15'
                      : landedSegment.extraSpins > 0
                        ? 'border-emerald-400/60 bg-emerald-500/15'
                        : 'border-slate-700 bg-slate-800/70'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      landedSegment.tier === 'jackpot'
                        ? 'bg-amber-400 text-slate-950'
                        : landedSegment.gems > 0
                          ? 'bg-sky-500 text-white'
                          : landedSegment.extraSpins > 0
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    {landedSegment.tier === 'jackpot' ? (
                      <Trophy className="w-5 h-5" />
                    ) : landedSegment.gems > 0 ? (
                      <Gem className="w-5 h-5" />
                    ) : landedSegment.extraSpins > 0 ? (
                      <Flame className="w-5 h-5" />
                    ) : (
                      <Gift className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-white">
                        {landedSegment.celebrationTitle}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-[11px] font-extrabold text-amber-200 tabular-nums">
                        <Zap className="w-3 h-3 text-amber-300" />+{LUCKY_WHEEL_SPIN_EXP} Exp
                      </span>
                    </div>
                    <p className="text-xs text-slate-200/90 mt-1 leading-relaxed">
                      {landedSegment.celebrationMessage}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                <div className="text-xs font-bold text-slate-200">
                  {isSpinning
                    ? 'Đang xoay vòng quay may mắn...'
                    : availability.totalAvailableSpins > 0
                      ? 'Sẵn sàng cất cánh nhận Ngọc & Exp!'
                      : 'Bạn đã dùng hết lượt quay hôm nay'}
                </div>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  {isSpinning
                    ? `Kim chỉ đang lướt qua 10 ô phần thưởng. Phần thưởng Ngọc cùng +${LUCKY_WHEEL_SPIN_EXP} Exp sẽ cộng trực tiếp vào tài khoản ngay khi vòng quay dừng.`
                    : availability.totalAvailableSpins > 0
                      ? `Nhấn nút QUAY ở tâm vòng quay để nhận ngay +${LUCKY_WHEEL_SPIN_EXP} Exp mỗi lượt và thử vận may trúng từ 100 đến 1.000 Ngọc hoặc thêm 2–3 lượt quay miễn phí.`
                      : canAffordExtraSpin
                        ? `Bạn có thể đổi ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS} Ngọc lấy ngay +1 lượt quay tiếp (mỗi lượt vẫn nhận +${LUCKY_WHEEL_SPIN_EXP} Exp), hoặc quay lại vào ngày mai (sau ${timeUntilTomorrow}) để nhận lượt miễn phí mới!`
                        : `Học thêm bài để tích đủ ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS} Ngọc đổi lượt quay tiếp, hoặc quay lại ngày mai (sau ${timeUntilTomorrow}) để nhận lượt miễn phí mới!`}
                </p>
              </div>
            )}

            {/* 10 Prize Tiers Compact Grid */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200 mb-2.5">
                <span>10 mức thưởng trên vòng quay</span>
                <span className="text-[11px] font-medium text-slate-400">10 ô đều nhau</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs tabular-nums">
                {LUCKY_WHEEL_SEGMENTS.map((seg) => {
                  const isHighlighted = phase === 'RESULT' && landedSegment?.id === seg.id;
                  return (
                    <div
                      key={seg.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
                        isHighlighted
                          ? 'border-amber-300 bg-amber-400/15 text-white font-bold'
                          : 'border-slate-800/90 bg-slate-950/40 text-slate-300'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.colorStart }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{seg.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recent Spin History */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-sky-400" />
                  Lịch sử quay gần đây
                </span>
                <span className="text-[11px] font-normal text-slate-400">
                  Đồng bộ tài khoản
                </span>
              </div>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Chưa có lượt quay nào. Hãy thử lượt quay miễn phí hôm nay!
                </p>
              ) : (
                <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                  {history.slice(0, 5).map((item, idx) => (
                    <div
                      key={`${item.spunAtMs}_${idx}`}
                      className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-800/70 last:border-b-0 tabular-nums"
                    >
                      <span
                        className={`font-semibold truncate ${
                          item.gemsWon >= 750
                            ? 'text-amber-300'
                            : item.gemsWon > 0
                              ? 'text-sky-300'
                              : item.extraSpinsWon > 0
                                ? 'text-emerald-300'
                                : 'text-slate-400'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {formatSpinTime(item.spunAtMs, item.dateKey)} · {item.dateKey.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      </div>

      {/* Keyframe animations for spark burst, dramatic CSS screen-shake & landing shockwave */}
      <style>{`
        @keyframes luckyWheelSpark {
          0% {
            opacity: 1;
            transform: translate(0px, 0px) scale(0.4) rotate(0deg);
          }
          70% {
            opacity: 1;
          }
          100% {
            opacity: 0;
            transform: translate(var(--dx), var(--dy)) scale(1.1) rotate(var(--rot));
          }
        }

        @keyframes lwLaunchRumble {
          0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
          20% { transform: translate3d(-3px, 2px, 0) rotate(-0.35deg); }
          40% { transform: translate3d(3px, -2px, 0) rotate(0.35deg); }
          60% { transform: translate3d(-2.5px, -1.5px, 0) rotate(-0.25deg); }
          80% { transform: translate3d(2.5px, 1.5px, 0) rotate(0.25deg); }
        }

        @keyframes lwSpinCruiseTremor {
          0%, 100% { transform: translate3d(0, 0, 0); }
          25% { transform: translate3d(1.2px, -0.8px, 0); }
          50% { transform: translate3d(-1.2px, 0.8px, 0); }
          75% { transform: translate3d(0.8px, 1px, 0); }
        }

        @keyframes lwSpinClimaxTension {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          15% { transform: translate3d(-2.2px, 1.4px, 0) scale(1.005); }
          30% { transform: translate3d(2.2px, -1.4px, 0) scale(1); }
          50% { transform: translate3d(-1.6px, -1.2px, 0) scale(1.008); }
          70% { transform: translate3d(1.8px, 1.4px, 0) scale(1); }
          85% { transform: translate3d(-1.2px, 0.8px, 0) scale(1.004); }
        }

        @keyframes lwGemImpactShake {
          0% { transform: translate3d(0, 0, 0) scale(1); }
          12% { transform: translate3d(-6px, -4px, 0) rotate(-0.7deg) scale(1.015); }
          26% { transform: translate3d(6px, 4px, 0) rotate(0.7deg) scale(1.01); }
          42% { transform: translate3d(-4.5px, 3px, 0) rotate(-0.45deg); }
          58% { transform: translate3d(4px, -2.5px, 0) rotate(0.4deg); }
          74% { transform: translate3d(-2px, 1.5px, 0) rotate(-0.2deg); }
          88% { transform: translate3d(1.5px, -1px, 0) rotate(0.1deg); }
          100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
        }

        @keyframes lwJackpotImpactShake {
          0% { transform: translate3d(0, 0, 0) scale(1); }
          10% { transform: translate3d(-10px, -6px, 0) rotate(-1.2deg) scale(1.024); }
          22% { transform: translate3d(10px, 6px, 0) rotate(1.2deg) scale(1.018); }
          34% { transform: translate3d(-8px, 5px, 0) rotate(-0.9deg) scale(1.012); }
          46% { transform: translate3d(8px, -5px, 0) rotate(0.85deg); }
          60% { transform: translate3d(-5px, -3px, 0) rotate(-0.5deg); }
          74% { transform: translate3d(4px, 3px, 0) rotate(0.35deg); }
          88% { transform: translate3d(-2px, 1px, 0) rotate(-0.15deg); }
          100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
        }

        @keyframes lwImpactShockwave {
          0% { opacity: 0.95; transform: scale(0.72); }
          100% { opacity: 0; transform: scale(1.28); }
        }

        @keyframes lwClimaxAuraPulse {
          0%, 100% { opacity: 0.55; transform: scale(0.96); }
          50% { opacity: 1; transform: scale(1.06); }
        }

        .lw-shake-launch {
          animation: lwLaunchRumble 120ms linear infinite;
          will-change: transform;
        }
        .lw-shake-cruise {
          animation: lwSpinCruiseTremor 140ms linear infinite;
          will-change: transform;
        }
        .lw-shake-climax {
          animation: lwSpinClimaxTension 240ms ease-in-out infinite;
          will-change: transform;
        }
        .lw-shake-gem-impact {
          animation: lwGemImpactShake 580ms cubic-bezier(0.22, 1, 0.36, 1) 1;
          will-change: transform;
        }
        .lw-shake-jackpot-impact {
          animation: lwJackpotImpactShake 800ms cubic-bezier(0.22, 1, 0.36, 1) 1;
          will-change: transform;
        }
        .lw-impact-shockwave {
          animation: lwImpactShockwave 680ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .lw-climax-aura {
          animation: lwClimaxAuraPulse 420ms ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          .lw-shake-launch,
          .lw-shake-cruise,
          .lw-shake-climax,
          .lw-shake-gem-impact,
          .lw-shake-jackpot-impact,
          .lw-impact-shockwave,
          .lw-climax-aura {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

interface DailyLuckyWheelBannerProps {
  onOpenWheel: () => void;
}

/**
 * Clean, zero-popup Daily Lucky Wheel strip for DashboardPage.
 * Displays real-time daily/extra spin availability and opens the full interactive wheel on click.
 */
export function DailyLuckyWheelBanner({ onOpenWheel }: DailyLuckyWheelBannerProps) {
  const { hangarState, hangarHydrated, gemBreakdown } = useApp();
  const availability = useMemo(
    () => getLuckyWheelAvailability(hangarState.luckyWheel),
    [hangarState.luckyWheel]
  );
  const timeUntilTomorrow = useMemo(() => getTimeUntilNextDaySpinVi(), [availability.todayKey]);
  const hasSpins = hangarHydrated && availability.totalAvailableSpins > 0;
  const canExchangeWithGems = hangarHydrated && gemBreakdown.availableGems >= LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS;

  return (
    <section
      aria-label="Vòng quay may mắn nhận Ngọc mỗi ngày"
      className={`relative overflow-hidden rounded-2xl border p-4 sm:p-6 transition-colors ${
        hasSpins
          ? 'border-[#FF6B00]/45 bg-gradient-to-r from-[#07111F] via-[#0F1E36] to-[#1A1A2E] text-white'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
      }`}
    >
      {hasSpins && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#FF6B00]/20 blur-3xl"
        />
      )}

      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          {/* Compact 10-wedge wheel emblem */}
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border ${
              hasSpins
                ? 'bg-slate-900/80 border-amber-400/50 shadow-[0_0_20px_rgba(245,158,11,0.28)]'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
            }`}
          >
            <svg viewBox="0 0 64 64" className="w-11 h-11" aria-hidden="true">
              {LUCKY_WHEEL_SEGMENTS.map((seg, i) => (
                <path
                  key={seg.id}
                  d={describeWedgePath(32, 32, 27, i * 36, (i + 1) * 36)}
                  fill={seg.colorStart}
                  stroke="#0F172A"
                  strokeWidth="1"
                />
              ))}
              <circle cx="32" cy="32" r="28" fill="none" stroke="#F59E0B" strokeWidth="2.5" />
              <circle cx="32" cy="32" r="8" fill="#07111F" stroke="#FDE68A" strokeWidth="2" />
              <polygon points="32,1 36,9 28,9" fill="#FDE68A" />
            </svg>
          </div>

          <div className="min-w-0 space-y-1">
            <div
              className={`flex flex-wrap items-center gap-2 text-xs font-bold ${
                hasSpins ? 'text-amber-300' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <span>Vòng quay may mắn hàng ngày</span>
              <span className="opacity-50" aria-hidden="true">
                ·
              </span>
              <span className={hasSpins ? 'text-sky-300' : 'text-slate-500 dark:text-slate-400'}>
                100 – 1.000 Ngọc · +{LUCKY_WHEEL_SPIN_EXP} Exp/lượt · Thêm 2–3 lượt quay
              </span>
            </div>

            <h3 className="text-base sm:text-lg font-extrabold tracking-tight">
              {hasSpins
                ? availability.hasDailyFreeSpin
                  ? `Bạn đang có ${availability.totalAvailableSpins} lượt quay may mắn hôm nay!`
                  : `Bạn còn ${availability.totalAvailableSpins} lượt quay thưởng đang chờ!`
                : 'Bạn đã hoàn thành lượt quay miễn phí hôm nay'}
            </h3>

            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                hasSpins ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {hasSpins
                ? `Mỗi ngày vào học được quay miễn phí 1 lần — nhận ngay +${LUCKY_WHEEL_SPIN_EXP} Exp mỗi lượt quay cùng cơ hội trúng từ 100 đến 1.000 Ngọc kiến thức mua trang bị & máy bay 3D.`
                : `Lượt miễn phí mới mở sau ${timeUntilTomorrow} — hoặc đổi ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS} Ngọc lấy +1 lượt quay tiếp ngay (+${LUCKY_WHEEL_SPIN_EXP} Exp/lượt)! Tổng Ngọc đã quay: ${(hangarState.luckyWheel?.totalGemsWon ?? 0).toLocaleString('vi-VN')} Ngọc.`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto shrink-0">
          <button
            type="button"
            onClick={onOpenWheel}
            className={`w-full md:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-extrabold transition-all whitespace-nowrap cursor-pointer tabular-nums ${
              hasSpins
                ? 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white shadow-[0_0_22px_rgba(255,107,0,0.4)]'
                : canExchangeWithGems
                  ? 'border border-sky-500/45 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                  : 'border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
            } ${availability.hasDailyFreeSpin ? 'lucky-wheel-shimmer' : ''}`}
          >
            <Sparkles className="relative z-10 w-4 h-4 shrink-0" />
            <span className="relative z-10">
              {hasSpins
                ? `Quay ngay (${availability.totalAvailableSpins} lượt)`
                : canExchangeWithGems
                  ? `Đổi ${LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS} Ngọc quay tiếp`
                  : 'Xem Vòng Quay May Mắn'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}

interface LuckyWheelFloatingButtonProps {
  onOpenWheel: () => void;
  hidden?: boolean;
}

/**
 * Floating quick-access Lucky Wheel dock ("icon phao nổi") pinned to the bottom-right
 * corner of DashboardPage so learners spot their daily free spin immediately on any scroll position.
 */
export function LuckyWheelFloatingButton({
  onOpenWheel,
  hidden = false,
}: LuckyWheelFloatingButtonProps) {
  const { hangarState, hangarHydrated } = useApp();
  const [calloutDismissed, setCalloutDismissed] = useState(false);

  const availability = useMemo(
    () => getLuckyWheelAvailability(hangarState.luckyWheel),
    [hangarState.luckyWheel]
  );
  const timeUntilTomorrow = useMemo(() => getTimeUntilNextDaySpinVi(), [availability.todayKey]);
  const hasSpins = hangarHydrated && availability.totalAvailableSpins > 0;
  const showDailyShimmer = hangarHydrated && availability.hasDailyFreeSpin;

  if (hidden) return null;

  const floatingDock = (
    <div
      className="fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] right-3 sm:bottom-7 sm:right-7 z-40 flex items-end gap-2.5 pointer-events-none"
      aria-label="Truy cập nhanh Vòng quay May mắn"
    >
      {/* Compact quick-notice card next to floating icon when spins are available */}
      {hasSpins && !calloutDismissed && (
        <div
          className={`pointer-events-auto hidden sm:flex items-center gap-2.5 pl-3.5 pr-2 py-2.5 rounded-2xl bg-[#07111F]/95 border border-amber-400/45 shadow-[0_12px_30px_rgba(7,17,31,0.55)] backdrop-blur-md text-white ${
            showDailyShimmer ? 'lucky-wheel-shimmer-card' : ''
          }`}
        >
          <button
            type="button"
            onClick={onOpenWheel}
            className="relative z-10 text-left cursor-pointer group"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300 leading-none">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Vòng quay May mắn</span>
            </div>
            <div className="mt-1 text-xs font-extrabold text-white group-hover:text-[#FF9A3C] transition-colors tabular-nums whitespace-nowrap">
              Còn {availability.totalAvailableSpins} lượt · Nhận tới 1.000 Ngọc
            </div>
          </button>
          <button
            type="button"
            onClick={() => setCalloutDismissed(true)}
            aria-label="Thu gọn thẻ thông báo vòng quay"
            title="Thu gọn (giữ nút tròn)"
            className="relative z-10 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Circular Lucky Wheel Icon (FAB) */}
      <button
        type="button"
        onClick={onOpenWheel}
        title={
          hasSpins
            ? `Vòng quay May mắn — Còn ${availability.totalAvailableSpins} lượt quay hôm nay!`
            : `Vòng quay May mắn — Quay lại sau ${timeUntilTomorrow}`
        }
        aria-label={
          hasSpins
            ? `Mở Vòng quay May mắn, còn ${availability.totalAvailableSpins} lượt quay`
            : 'Mở Vòng quay May mắn'
        }
        className={`pointer-events-auto group relative w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${
          hasSpins
            ? 'bg-[#07111F] border-2 border-amber-400/90 shadow-[0_10px_28px_rgba(255,107,0,0.48)] lucky-wheel-fab-float'
            : 'bg-white/95 dark:bg-[#0B172A]/95 border border-slate-300 dark:border-slate-700 shadow-lg'
        }`}
      >
        {/* Subtle luminous outer halo when free spin is waiting */}
        {hasSpins && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1.5 rounded-full bg-gradient-to-tr from-[#FF6B00]/35 via-amber-400/30 to-sky-400/25 blur-md lucky-wheel-fab-glow"
          />
        )}

        {/* Crisp 10-segment miniature spinning wheel SVG */}
        <svg
          viewBox="0 0 64 64"
          className={`relative z-10 w-9 h-9 sm:w-12 sm:h-12 ${
            hasSpins ? 'lucky-wheel-fab-spin' : 'opacity-85 group-hover:opacity-100 transition-opacity'
          }`}
          aria-hidden="true"
        >
          {LUCKY_WHEEL_SEGMENTS.map((seg, i) => (
            <path
              key={seg.id}
              d={describeWedgePath(32, 32, 26.5, i * 36, (i + 1) * 36)}
              fill={seg.colorStart}
              stroke="#0F172A"
              strokeWidth="1"
            />
          ))}
          <circle cx="32" cy="32" r="27.5" fill="none" stroke="#F59E0B" strokeWidth="2.5" />
          <circle cx="32" cy="32" r="8.5" fill="#07111F" stroke="#FDE68A" strokeWidth="2" />
          <circle cx="32" cy="32" r="3" fill="#FF6B00" />
        </svg>

        {/* Clipped diagonal CSS shimmer sheen over wheel face when daily free spin is unspun */}
        {showDailyShimmer && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full overflow-hidden z-[15]"
          >
            <span className="lucky-wheel-shimmer-band" />
          </span>
        )}

        {/* Delicate twinkling golden star gleams around the FAB rim when daily spin is waiting */}
        {showDailyShimmer && (
          <>
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 -left-1 z-30 w-3.5 h-3.5 text-amber-200 drop-shadow-[0_0_5px_rgba(253,230,138,0.95)] lucky-wheel-sparkle-star"
            >
              <path
                d="M8 0.5 L9.8 6.2 L15.5 8 L9.8 9.8 L8 15.5 L6.2 9.8 L0.5 8 L6.2 6.2 Z"
                fill="currentColor"
              />
            </svg>
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-0.5 -right-0.5 z-30 w-3 h-3 text-amber-300 drop-shadow-[0_0_4px_rgba(251,191,36,0.9)] lucky-wheel-sparkle-star-delay"
            >
              <path
                d="M8 0.5 L9.8 6.2 L15.5 8 L9.8 9.8 L8 15.5 L6.2 9.8 L0.5 8 L6.2 6.2 Z"
                fill="currentColor"
              />
            </svg>
          </>
        )}

        {/* Fixed miniature gold top pointer */}
        <svg
          viewBox="0 0 16 14"
          className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 z-20 w-4 h-3.5 drop-shadow"
          aria-hidden="true"
        >
          <polygon points="8,13 2,2 14,2" fill="#FDE68A" stroke="#B45309" strokeWidth="1.4" />
        </svg>

        {/* Live Remaining Spins Counter Badge */}
        {hasSpins && (
          <span className="absolute -top-1.5 -right-1.5 z-30 min-w-[22px] h-[22px] px-1 rounded-full bg-[#FF6B00] text-white text-[11px] font-black border-2 border-[#07111F] flex items-center justify-center shadow-md tabular-nums">
            {availability.totalAvailableSpins}
          </span>
        )}
      </button>

      <style>{`
        @keyframes luckyWheelFabFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
        }
        @keyframes luckyWheelFabSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes luckyWheelFabGlow {
          0%, 100% { opacity: 0.65; transform: scale(0.96); }
          50% { opacity: 1; transform: scale(1.06); }
        }
        .lucky-wheel-fab-float {
          animation: luckyWheelFabFloat 3.2s ease-in-out infinite;
        }
        .lucky-wheel-fab-spin {
          animation: luckyWheelFabSpin 14s linear infinite;
        }
        .lucky-wheel-fab-glow {
          animation: luckyWheelFabGlow 2.4s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .lucky-wheel-fab-float,
          .lucky-wheel-fab-spin,
          .lucky-wheel-fab-glow {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(floatingDock, document.body) : floatingDock;
}

