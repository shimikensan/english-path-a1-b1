import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import confetti from '../../utils/safeConfetti';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flower2,
  Footprints,
  Gem,
  Loader2,
  LogIn,
  ShieldAlert,
  Sparkles,
  Sprout,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PILOT_RANKS } from '../../data';
import {
  DEFAULT_PILOT_FARM_STATE,
  evaluateFarmPlot,
  FARM_PLOT_COUNT,
  formatFarmCountdown,
  SUNFLOWER_SEED_BY_LEVEL,
  type EvaluatedFarmPlot,
} from '../../data/sunflowerFarm';
import { subscribeOtherPilotFarm } from '../../services/farmService';
import type { LearnerCEFRLevel, PilotFarmState } from '../../types';
import { playGemCascade, playTileClick } from '../../utils/gameSfx';
import { SunflowerFarm3DScene, type FarmCameraPreset } from './SunflowerFarm3DScene';

export interface FarmVisitTarget {
  uid: string;
  displayName: string;
  currentLevel?: LearnerCEFRLevel;
  globalRank?: number;
}

interface VisitPlayerFarmModalProps {
  owner: FarmVisitTarget | null;
  onClose: () => void;
  onRequireLogin?: () => void;
}

const CAMERA_PRESET_BUTTONS: ReadonlyArray<{ id: FarmCameraPreset; label: string }> = [
  { id: 'overview', label: 'Toàn cảnh' },
  { id: 'garden', label: 'Vườn hoa' },
  { id: 'top', label: 'Từ trên' },
  { id: 'windmill', label: 'Cối xay' },
];

export function VisitPlayerFarmModal({
  owner,
  onClose,
  onRequireLogin,
}: VisitPlayerFarmModalProps) {
  const {
    profile,
    firebaseUser,
    gemBreakdown,
    stealOtherPlayerSunflowerPlot,
  } = useApp();

  const currentUid = profile?.uid || firebaseUser?.uid || null;
  const isSignedInVerified = Boolean(firebaseUser && firebaseUser.emailVerified && currentUid);
  const isOwnFarm = Boolean(owner && currentUid && owner.uid === currentUid);

  const [farmState, setFarmState] = useState<PilotFarmState>({
    ...DEFAULT_PILOT_FARM_STATE,
    plots: [],
    recentThefts: [],
  });
  const [farmExists, setFarmExists] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedPlotIndex, setSelectedPlotIndex] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<FarmCameraPreset>('overview');
  const [cameraPresetNonce, setCameraPresetNonce] = useState<number>(0);
  const [stealthMode, setStealthMode] = useState<boolean>(false);
  const [busyPlotIndex, setBusyPlotIndex] = useState<number | null>(null);
  const [lastStealBanner, setLastStealBanner] = useState<{
    plotIndex: number;
    gainedGems: number;
    gainedExp: number;
    lostGems: number;
    stealth: boolean;
  } | null>(null);

  // Live 1s clock for countdowns & ripe transitions
  useEffect(() => {
    if (!owner) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [owner]);

  // Reset modal transient state when switching target owner
  useEffect(() => {
    if (!owner) return;
    setSelectedPlotIndex(0);
    setCameraPreset('overview');
    setCameraPresetNonce((n) => n + 1);
    setBusyPlotIndex(null);
    setLastStealBanner(null);
    setLoadError(null);
  }, [owner?.uid]);

  // Subscribe to target player's live farm state
  useEffect(() => {
    if (!owner || !currentUid) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    const unsubscribe = subscribeOtherPilotFarm(
      owner.uid,
      (remoteFarm, exists) => {
        setFarmState(remoteFarm);
        setFarmExists(exists);
        setLoading(false);
        setLoadError(null);
      },
      () => {
        setLoading(false);
        setLoadError('Không thể tải dữ liệu nông trại lúc này. Vui lòng thử lại sau.');
      }
    );

    return () => unsubscribe();
  }, [owner?.uid, currentUid]);

  // Lock body scroll & close on Escape
  useEffect(() => {
    if (!owner) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && busyPlotIndex === null) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [owner, busyPlotIndex, onClose]);

  const evaluatedPlots = useMemo<EvaluatedFarmPlot[]>(() => {
    const byIndex = new Map(farmState.plots.map((p) => [p.plotIndex, p]));
    return Array.from({ length: FARM_PLOT_COUNT }, (_, idx) =>
      evaluateFarmPlot(idx, byIndex.get(idx) ?? null, nowMs)
    );
  }, [farmState.plots, nowMs]);

  // Auto-focus the first ripe plot when data loads
  useEffect(() => {
    if (loading) return;
    const firstRipe = evaluatedPlots.find(
      (p) => p.stage === 'harvest_2x' || p.stage === 'harvest_1x'
    );
    if (firstRipe) {
      setSelectedPlotIndex(firstRipe.plotIndex);
      return;
    }
    const firstGrowing = evaluatedPlots.find((p) => p.stage === 'growing');
    if (firstGrowing) {
      setSelectedPlotIndex(firstGrowing.plotIndex);
    }
    // Only run on initial load completion for an owner
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, owner?.uid]);

  const summary = useMemo(() => {
    let plantedCount = 0;
    let ripeCount = 0;
    let growingCount = 0;
    let witheredCount = 0;
    let totalRipeValueGems = 0;

    for (const item of evaluatedPlots) {
      if (item.stage !== 'empty') plantedCount += 1;
      if (item.stage === 'harvest_2x' || item.stage === 'harvest_1x') {
        ripeCount += 1;
        totalRipeValueGems += item.harvestValueGems;
      } else if (item.stage === 'growing') {
        growingCount += 1;
      } else if (item.stage === 'withered') {
        witheredCount += 1;
      }
    }

    return {
      plantedCount,
      ripeCount,
      growingCount,
      witheredCount,
      totalRipeValueGems,
    };
  }, [evaluatedPlots]);

  if (!owner || typeof document === 'undefined') return null;

  const selectedEvaluated = evaluatedPlots[selectedPlotIndex] ?? evaluatedPlots[0];
  const isSelectedRipe =
    selectedEvaluated?.stage === 'harvest_2x' || selectedEvaluated?.stage === 'harvest_1x';
  const pilotRank = owner.currentLevel ? PILOT_RANKS[owner.currentLevel] : null;

  const handleSelectPlot = (plotIndex: number) => {
    playTileClick();
    setSelectedPlotIndex(plotIndex);
  };

  const handleSelectCamera = (preset: FarmCameraPreset) => {
    playTileClick();
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  };

  const handleStealPlot = async (plotIndex: number, useStealth: boolean) => {
    if (!owner || busyPlotIndex !== null || isOwnFarm || !isSignedInVerified) return;
    setBusyPlotIndex(plotIndex);
    try {
      const result = await stealOtherPlayerSunflowerPlot({
        ownerUid: owner.uid,
        ownerName: owner.displayName,
        plotIndex,
        stealth: useStealth,
      });
      if (result.ok) {
        setNowMs(Date.now());
        setLastStealBanner({
          plotIndex,
          gainedGems: result.gainedGems,
          gainedExp: result.gainedExp,
          lostGems: result.lostToStealthGems,
          stealth: result.stealth,
        });
        playGemCascade();
        void confetti({
          particleCount: 55,
          spread: 65,
          origin: { y: 0.6 },
          colors: result.stealth
            ? ['#A78BFA', '#38BDF8', '#94A3B8']
            : ['#FACC15', '#FF6B00', '#34D399'],
        });
      }
    } finally {
      setBusyPlotIndex(null);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[94] flex items-center justify-center bg-slate-950/85 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visit-player-farm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && busyPlotIndex === null) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-6xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] flex flex-col rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl overflow-hidden text-white">
        {/* Top Modal Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950/80">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-extrabold text-amber-400">
                <Sun className="w-3.5 h-3.5" />
                Ghé thăm Nông trại 3D
              </span>
              {typeof owner.globalRank === 'number' && (
                <>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#FF8524] tabular-nums">
                    <Trophy className="w-3.5 h-3.5" />
                    Hạng #{owner.globalRank}
                  </span>
                </>
              )}
              {pilotRank && owner.currentLevel && (
                <>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-300 font-semibold">
                    {pilotRank.rankVi} · CEFR {owner.currentLevel}
                  </span>
                </>
              )}
            </div>
            <h3
              id="visit-player-farm-title"
              className="text-base sm:text-lg font-extrabold text-white truncate mt-0.5"
            >
              Vườn Hướng dương của {owner.displayName}
              {isOwnFarm && (
                <span className="ml-2 text-xs font-semibold text-amber-300">(Vườn của bạn)</span>
              )}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentUid && (
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-500/35 bg-sky-950/50 text-xs font-extrabold text-sky-300 tabular-nums">
                <Gem className="w-3.5 h-3.5 text-sky-400" />
                <span>{gemBreakdown.availableGems.toLocaleString('vi-VN')} Ngọc</span>
              </div>
            )}
            <button
              type="button"
              disabled={busyPlotIndex !== null}
              onClick={onClose}
              aria-label="Đóng cửa sổ nông trại"
              className="p-2 rounded-xl border border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!currentUid ? (
          <div className="p-8 sm:p-12 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center">
              <LogIn className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h4 className="text-lg font-extrabold text-white">
                Đăng nhập để ghé thăm Nông trại 3D
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Hãy đăng nhập và xác minh tài khoản để xem vườn hoa hướng dương của{' '}
                <strong>{owner.displayName}</strong> và thu hoạch (trộm) khi cây đến lúc chín!
              </p>
            </div>
            {onRequireLogin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireLogin();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7D1F] text-white text-sm font-extrabold transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập ngay</span>
              </button>
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 flex flex-col lg:grid lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
            {/* Left: Interactive 3D Sunflower Farm Viewport */}
            <div className="lg:col-span-7 relative h-[360px] min-h-[360px] sm:h-[430px] lg:h-full lg:min-h-[480px] bg-[#132234] shrink-0 lg:shrink">
              <SunflowerFarm3DScene
                evaluatedPlots={evaluatedPlots}
                selectedPlotIndex={selectedPlotIndex}
                cameraPreset={cameraPreset}
                cameraPresetNonce={cameraPresetNonce}
                onSelectPlot={handleSelectPlot}
              />

              {/* Top-Left Summary HUD (solid dark background, zero backdrop-blur) */}
              <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2 z-10">
                <div className="pointer-events-auto rounded-xl bg-slate-950/92 border border-slate-700/80 px-3 py-2 text-xs shadow-lg">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                    <span className="text-slate-300">
                      Đang trồng:{' '}
                      <strong className="text-white">
                        {summary.plantedCount}/{FARM_PLOT_COUNT}
                      </strong>
                    </span>
                    <span className="text-amber-300 font-bold">
                      Có thể trộm: {summary.ripeCount} cây
                    </span>
                    {summary.ripeCount > 0 && (
                      <span className="text-emerald-300 font-bold">
                        Tổng giá trị: {summary.totalRipeValueGems.toLocaleString('vi-VN')} Ngọc
                      </span>
                    )}
                  </div>
                </div>

                {/* Top-Right Camera Presets */}
                <div className="pointer-events-auto inline-flex items-center gap-1 rounded-xl bg-slate-950/92 border border-slate-700/80 p-1 shadow-lg">
                  <Camera className="w-3.5 h-3.5 text-slate-400 ml-1 mr-0.5 hidden sm:block shrink-0" />
                  {CAMERA_PRESET_BUTTONS.map((btn) => {
                    const active = cameraPreset === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleSelectCamera(btn.id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#FF6B00] text-white'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Selected Plot HUD */}
              {selectedEvaluated && (
                <div className="absolute bottom-3 inset-x-3 z-10">
                  <div className="rounded-xl bg-slate-950/94 border border-slate-700/85 px-3.5 py-2.5 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-white">
                          Ô đất #{selectedEvaluated.plotIndex + 1}
                        </span>
                        <span className="text-xs font-bold text-amber-300">
                          {selectedEvaluated.plot
                            ? `${SUNFLOWER_SEED_BY_LEVEL[selectedEvaluated.plot.levelId].nameVi} · ${selectedEvaluated.stageLabelVi}`
                            : 'Đất trống'}
                        </span>
                      </div>
                      {selectedEvaluated.stage === 'growing' && (
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-sky-300 font-mono tabular-nums">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>Chín sau {formatFarmCountdown(selectedEvaluated.msToNextStage)}</span>
                        </div>
                      )}
                      {isSelectedRipe && (
                        <p className="mt-0.5 text-[11px] text-emerald-300 tabular-nums">
                          Giá trị cây chín:{' '}
                          <strong>
                            +{selectedEvaluated.harvestValueGems.toLocaleString('vi-VN')} Ngọc · +
                            {selectedEvaluated.harvestValueExp.toLocaleString('vi-VN')} Exp
                          </strong>{' '}
                          (Ẩn danh nhận +
                          {Math.floor(selectedEvaluated.harvestValueGems / 2).toLocaleString('vi-VN')}{' '}
                          Ngọc · +
                          {Math.floor(selectedEvaluated.harvestValueExp / 2).toLocaleString('vi-VN')}{' '}
                          Exp)
                        </p>
                      )}
                      {selectedEvaluated.stage === 'withered' && (
                        <p className="mt-0.5 text-[11px] text-rose-300">
                          Cây đã héo quá 72 giờ (0 Ngọc).
                        </p>
                      )}
                    </div>

                    {!isOwnFarm && isSelectedRipe && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!isSignedInVerified || busyPlotIndex !== null}
                          onClick={() => void handleStealPlot(selectedEvaluated.plotIndex, false)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7D1F] disabled:opacity-50 text-white text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer tabular-nums"
                        >
                          {busyPlotIndex === selectedEvaluated.plotIndex ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Footprints className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Trộm +{selectedEvaluated.harvestValueGems} Ngọc · +
                            {selectedEvaluated.harvestValueExp} Exp
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={!isSignedInVerified || busyPlotIndex !== null}
                          onClick={() => void handleStealPlot(selectedEvaluated.plotIndex, true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer tabular-nums"
                        >
                          {busyPlotIndex === selectedEvaluated.plotIndex ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Ẩn danh +{Math.floor(selectedEvaluated.harvestValueGems / 2)} Ngọc · +
                            {Math.floor(selectedEvaluated.harvestValueExp / 2)} Exp
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Steal Strategy Selector & 12-Plot Inspector */}
            <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col gap-4 shrink-0 lg:shrink lg:min-h-0 lg:overflow-y-auto bg-slate-900">
              {!isSignedInVerified && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 flex items-start gap-2.5 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Tài khoản của bạn cần xác minh email để có thể thu hoạch (trộm) hoa từ vườn người khác.
                  </span>
                </div>
              )}

              {lastStealBanner && (
                <div
                  className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
                    lastStealBanner.stealth
                      ? 'border-violet-500/50 bg-violet-950/35 text-violet-100'
                      : 'border-emerald-500/50 bg-emerald-950/35 text-emerald-100'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  <div className="space-y-0.5 tabular-nums">
                    <div className="font-extrabold">
                      Thu hoạch Ô #{lastStealBanner.plotIndex + 1} thành công · +
                      {lastStealBanner.gainedGems.toLocaleString('vi-VN')} Ngọc · +
                      {lastStealBanner.gainedExp.toLocaleString('vi-VN')} Exp
                    </div>
                    <p className="text-[11px] opacity-90">
                      {lastStealBanner.stealth
                        ? `Bạn đã chi ${lastStealBanner.lostGems.toLocaleString('vi-VN')} Ngọc (50%) để xóa sạch dấu vết — ${owner.displayName} sẽ không biết ai đã hái.`
                        : `${owner.displayName} sẽ nhìn thấy tên bạn trong Nhật ký mất trộm của nông trại.`}
                    </p>
                  </div>
                </div>
              )}

              {/* Steal Method Toggle Explanation */}
              {!isOwnFarm ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Chế độ thu hoạch (trộm) mặc định
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playTileClick();
                        setStealthMode(false);
                      }}
                      className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                        !stealthMode
                          ? 'border-[#FF6B00] bg-[#FF6B00]/15 ring-1 ring-[#FF6B00]/40'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                        <Footprints className="w-3.5 h-3.5 text-[#FF8524] shrink-0" />
                        <span>Để lại dấu vết</span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                        Nhận <strong className="text-amber-300">100% Ngọc</strong>, chủ vườn biết tên bạn.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playTileClick();
                        setStealthMode(true);
                      }}
                      className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                        stealthMode
                          ? 'border-violet-500 bg-violet-500/15 ring-1 ring-violet-500/40'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                        <EyeOff className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                        <span>Xóa dấu vết</span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                        Mất <strong className="text-violet-300">50% Ngọc</strong>, ẩn danh hoàn toàn.
                      </p>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-sky-500/35 bg-sky-950/25 p-3.5 text-xs text-sky-200 flex items-start gap-2.5">
                  <Eye className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    Bạn đang xem trước nông trại của chính mình như cách người khác thấy trên Bảng xếp hạng.
                  </span>
                </div>
              )}

              {/* Farm Loading / Error / Empty / 12-Plot List */}
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                  <span>Đang tải vườn hoa 3D của {owner.displayName}...</span>
                </div>
              ) : loadError ? (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{loadError}</span>
                </div>
              ) : !farmExists || summary.plantedCount === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-6 text-center space-y-2">
                  <Sprout className="w-8 h-8 text-slate-600 mx-auto" />
                  <div className="text-sm font-bold text-slate-200">
                    Vườn của {owner.displayName} hiện chưa có cây nào
                  </div>
                  <p className="text-xs text-slate-400">
                    Hãy ghé lại sau khi {owner.displayName} gieo hạt hướng dương và hoa bắt đầu nở nhé!
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5">
                      <Flower2 className="w-4 h-4 text-amber-400" />
                      <span>Danh sách luống cây ({summary.plantedCount} ô đang trồng)</span>
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {summary.ripeCount > 0
                        ? `${summary.ripeCount} cây chín`
                        : `${summary.growingCount} đang lớn`}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {evaluatedPlots
                      .filter((item) => item.stage !== 'empty')
                      .sort((a, b) => {
                        const rank = (s: EvaluatedFarmPlot['stage']) =>
                          s === 'harvest_2x' ? 0 : s === 'harvest_1x' ? 1 : s === 'growing' ? 2 : 3;
                        return rank(a.stage) - rank(b.stage) || a.plotIndex - b.plotIndex;
                      })
                      .map((item) => {
                        const isRipe = item.stage === 'harvest_2x' || item.stage === 'harvest_1x';
                        const isSelected = item.plotIndex === selectedPlotIndex;
                        const seedCfg = item.plot ? SUNFLOWER_SEED_BY_LEVEL[item.plot.levelId] : null;
                        const isBusy = busyPlotIndex === item.plotIndex;
                        const netGems = stealthMode
                          ? Math.floor(item.harvestValueGems / 2)
                          : item.harvestValueGems;

                        return (
                          <div
                            key={item.plotIndex}
                            onClick={() => handleSelectPlot(item.plotIndex)}
                            className={`rounded-xl border p-3 transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[#FF6B00] bg-slate-950/90 ring-1 ring-[#FF6B00]/40'
                                : isRipe
                                  ? 'border-amber-500/45 bg-amber-950/15 hover:border-amber-400'
                                  : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-extrabold text-white">
                                    Ô #{item.plotIndex + 1}
                                  </span>
                                  {seedCfg && (
                                    <span className={`text-xs font-bold ${seedCfg.badgeTextClass}`}>
                                      {seedCfg.nameVi}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                                  {item.stage === 'growing' && (
                                    <span className="text-sky-300 font-mono">
                                      Chín sau {formatFarmCountdown(item.msToNextStage)} ({Math.round(item.growthProgress * 100)}%)
                                    </span>
                                  )}
                                  {item.stage === 'harvest_2x' && (
                                    <span className="text-amber-300 font-semibold">
                                      Chín vàng x2 · {item.harvestValueGems} Ngọc · +{item.harvestValueExp} Exp
                                    </span>
                                  )}
                                  {item.stage === 'harvest_1x' && (
                                    <span className="text-orange-300 font-semibold">
                                      Quá lứa x1 · {item.harvestValueGems} Ngọc · +{item.harvestValueExp} Exp
                                    </span>
                                  )}
                                  {item.stage === 'withered' && (
                                    <span className="text-rose-400">Đã héo chết (0 Ngọc)</span>
                                  )}
                                </div>
                              </div>

                              {!isOwnFarm && isRipe && (
                                <button
                                  type="button"
                                  disabled={!isSignedInVerified || busyPlotIndex !== null}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleStealPlot(item.plotIndex, stealthMode);
                                  }}
                                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 tabular-nums ${
                                    stealthMode
                                      ? 'bg-violet-600 hover:bg-violet-500 text-white'
                                      : 'bg-[#FF6B00] hover:bg-[#FF7D1F] text-white'
                                  }`}
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : stealthMode ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Footprints className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {isBusy
                                      ? 'Đang hái...'
                                      : stealthMode
                                        ? `Ẩn danh +${netGems}`
                                        : `Trộm +${netGems}`}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
