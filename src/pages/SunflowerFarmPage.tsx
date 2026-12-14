import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  EyeOff,
  Flower2,
  Footprints,
  Gem,
  Loader2,
  Lock,
  Skull,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  Trophy,
} from 'lucide-react';
import { FarmHarvestQuizModal } from '../components/farm/FarmHarvestQuizModal';
import {
  SunflowerFarm3DScene,
  type FarmCameraPreset,
} from '../components/farm/SunflowerFarm3DScene';
import {
  VisitPlayerFarmModal,
  type FarmVisitTarget,
} from '../components/farm/VisitPlayerFarmModal';
import { useApp } from '../context/AppContext';
import { computeLevelBadgeProgress } from '../data/levelBadges';
import {
  evaluateFarmPlot,
  FARM_PLOT_COUNT,
  formatFarmCountdown,
  SUNFLOWER_SEED_BY_LEVEL,
  SUNFLOWER_SEED_CATALOG,
  type EvaluatedFarmPlot,
} from '../data/sunflowerFarm';
import type { AppRoute, LearnerCEFRLevel } from '../types';
import { playTileClick } from '../utils/gameSfx';

interface SunflowerFarmPageProps {
  onNavigate: (route: AppRoute) => void;
}

const CAMERA_PRESET_BUTTONS: ReadonlyArray<{ id: FarmCameraPreset; label: string }> = [
  { id: 'overview', label: 'Toàn cảnh' },
  { id: 'garden', label: 'Vườn hoa' },
  { id: 'top', label: 'Từ trên' },
  { id: 'windmill', label: 'Cối xay' },
];

export function SunflowerFarmPage({ onNavigate }: SunflowerFarmPageProps) {
  const {
    lessons,
    progressMap,
    gemBreakdown,
    farmState,
    farmHydrated,
    plantSunflowerSeed,
    harvestSunflowerPlot,
    clearWitheredSunflowerPlot,
    clearFarmTheftHistory,
  } = useApp();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedPlotIndex, setSelectedPlotIndex] = useState<number>(0);
  const [selectedSeedLevel, setSelectedSeedLevel] = useState<LearnerCEFRLevel>('A1');
  const [seedManuallyChosen, setSeedManuallyChosen] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<FarmCameraPreset>('overview');
  const [cameraPresetNonce, setCameraPresetNonce] = useState<number>(0);
  const [hudExpanded, setHudExpanded] = useState<boolean>(true);
  const [busyPlotIndex, setBusyPlotIndex] = useState<number | null>(null);
  const [harvestModalPlotIndex, setHarvestModalPlotIndex] = useState<number | null>(null);
  const [visitThiefTarget, setVisitThiefTarget] = useState<FarmVisitTarget | null>(null);
  const [clearingTheftLog, setClearingTheftLog] = useState<boolean>(false);

  // Live 1-second timer for accurate 24h / 48h / 72h transitions & countdowns
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Determine unlocked seed levels strictly from completed CEFR levels (100% completion)
  const levelProgressList = useMemo(
    () => computeLevelBadgeProgress({ lessons, progressMap }),
    [lessons, progressMap]
  );

  const levelProgressById = useMemo(() => {
    const map = {} as Record<LearnerCEFRLevel, (typeof levelProgressList)[number]>;
    for (const item of levelProgressList) {
      map[item.badge.levelId] = item;
    }
    return map;
  }, [levelProgressList]);

  const unlockedLevels = useMemo(
    () => levelProgressList.filter((item) => item.earned).map((item) => item.badge.levelId),
    [levelProgressList]
  );

  const unlockedLevelSet = useMemo(() => new Set<LearnerCEFRLevel>(unlockedLevels), [unlockedLevels]);

  // Default seed selection to highest unlocked level unless the player picks another
  useEffect(() => {
    if (seedManuallyChosen) return;
    if (unlockedLevels.length > 0) {
      setSelectedSeedLevel(unlockedLevels[unlockedLevels.length - 1]);
    } else {
      setSelectedSeedLevel('A1');
    }
  }, [unlockedLevels, seedManuallyChosen]);

  // Evaluate all 12 plots against current timestamp
  const evaluatedPlots = useMemo<EvaluatedFarmPlot[]>(() => {
    const byIndex = new Map(farmState.plots.map((p) => [p.plotIndex, p]));
    return Array.from({ length: FARM_PLOT_COUNT }, (_, idx) =>
      evaluateFarmPlot(idx, byIndex.get(idx) ?? null, nowMs)
    );
  }, [farmState.plots, nowMs]);

  const farmSummary = useMemo(() => {
    let plantedCount = 0;
    let ready2xCount = 0;
    let ready1xCount = 0;
    let witheredCount = 0;
    let pendingHarvestGems = 0;
    let pendingHarvestExp = 0;

    for (const item of evaluatedPlots) {
      if (item.stage !== 'empty') plantedCount += 1;
      if (item.stage === 'harvest_2x') {
        ready2xCount += 1;
        pendingHarvestGems += item.harvestValueGems;
        pendingHarvestExp += item.harvestValueExp;
      } else if (item.stage === 'harvest_1x') {
        ready1xCount += 1;
        pendingHarvestGems += item.harvestValueGems;
        pendingHarvestExp += item.harvestValueExp;
      } else if (item.stage === 'withered') {
        witheredCount += 1;
      }
    }

    return {
      plantedCount,
      readyTotal: ready2xCount + ready1xCount,
      ready2xCount,
      ready1xCount,
      witheredCount,
      pendingHarvestGems,
      pendingHarvestExp,
    };
  }, [evaluatedPlots]);

  const selectedEvaluated = evaluatedPlots[selectedPlotIndex] ?? evaluatedPlots[0];
  const selectedSeed = SUNFLOWER_SEED_BY_LEVEL[selectedSeedLevel];
  const isSelectedSeedUnlocked = unlockedLevelSet.has(selectedSeedLevel);
  const canAffordSelectedSeed = gemBreakdown.availableGems >= selectedSeed.seedCostGems;

  const harvestModalPlot =
    harvestModalPlotIndex !== null ? evaluatedPlots[harvestModalPlotIndex] ?? null : null;

  const handleSelectPlot = (plotIndex: number) => {
    playTileClick();
    setSelectedPlotIndex(plotIndex);
    setHudExpanded(true);
  };

  const handleSelectCamera = (preset: FarmCameraPreset) => {
    playTileClick();
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  };

  const handlePlantOnPlot = async (plotIndex: number, levelId: LearnerCEFRLevel) => {
    if (busyPlotIndex !== null) return;
    setBusyPlotIndex(plotIndex);
    try {
      const ok = await plantSunflowerSeed(plotIndex, levelId);
      if (ok) {
        setNowMs(Date.now());
      }
    } finally {
      setBusyPlotIndex(null);
    }
  };

  const handleClearWithered = async (plotIndex: number) => {
    if (busyPlotIndex !== null) return;
    setBusyPlotIndex(plotIndex);
    try {
      const ok = await clearWitheredSunflowerPlot(plotIndex);
      if (ok) {
        setNowMs(Date.now());
      }
    } finally {
      setBusyPlotIndex(null);
    }
  };

  const handleOpenHarvestQuiz = (plotIndex: number) => {
    const target = evaluatedPlots[plotIndex];
    if (!target || (target.stage !== 'harvest_2x' && target.stage !== 'harvest_1x')) return;
    playTileClick();
    setSelectedPlotIndex(plotIndex);
    setHarvestModalPlotIndex(plotIndex);
  };

  const netProfitGems = farmState.totalGemsEarned - farmState.totalGemsSpent;

  return (
    <div className="space-y-6">
      {/* 3D Sunflower Farm Hero Viewport */}
      <section className="relative h-[520px] sm:h-[580px] lg:h-[630px] rounded-2xl overflow-hidden border border-slate-800 bg-[#132234] shadow-2xl">
        <SunflowerFarm3DScene
          evaluatedPlots={evaluatedPlots}
          selectedPlotIndex={selectedPlotIndex}
          cameraPreset={cameraPreset}
          cameraPresetNonce={cameraPresetNonce}
          onSelectPlot={handleSelectPlot}
        />

        {/* Top-Left Title & Live Telemetry Overlay (solid dark, zero backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2 z-10">
          <div className="pointer-events-auto rounded-xl bg-slate-950/92 border border-slate-700/80 px-3.5 py-2.5 max-w-md shadow-lg">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-400">
              <Sun className="w-3.5 h-3.5 shrink-0" />
              <span>Nông trại 3D · Hoa hướng dương</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white leading-tight mt-0.5">
              Nông trại vui vẻ
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 tabular-nums">
              <span>
                Đang trồng:{' '}
                <strong className="text-white">
                  {farmSummary.plantedCount}/{FARM_PLOT_COUNT}
                </strong>
              </span>
              <span>
                Chờ thu:{' '}
                <strong className="text-amber-300">{farmSummary.readyTotal} cây</strong>
              </span>
              {farmSummary.witheredCount > 0 && (
                <span>
                  Héo: <strong className="text-rose-400">{farmSummary.witheredCount}</strong>
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-sky-300 font-bold">
                <Gem className="w-3.5 h-3.5" />
                {gemBreakdown.availableGems.toLocaleString('vi-VN')}
              </span>
              {farmState.recentThefts.length > 0 && (
                <span className="inline-flex items-center gap-1 text-rose-300 font-bold">
                  <Footprints className="w-3.5 h-3.5" />
                  Bị trộm: {farmState.recentThefts.length} lượt
                </span>
              )}
            </div>
          </div>

          {/* Top-Right Camera Presets + HUD Collapse Toggle */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1 rounded-xl bg-slate-950/92 border border-slate-700/80 p-1 shadow-lg">
              <Camera className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5 hidden sm:block shrink-0" />
              {CAMERA_PRESET_BUTTONS.map((btn) => {
                const active = cameraPreset === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handleSelectCamera(btn.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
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

            <button
              type="button"
              onClick={() => setHudExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-950/92 border border-slate-700/80 text-xs font-bold text-slate-200 hover:text-white hover:border-slate-500 shadow-lg cursor-pointer"
            >
              {hudExpanded ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Thu gọn</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Điều khiển Ô #{selectedPlotIndex + 1}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Bottom Control Dock (solid dark surface, zero backdrop-blur) */}
        {hudExpanded && selectedEvaluated && (
          <div className="absolute bottom-3 inset-x-3 z-10">
            <div className="rounded-xl bg-slate-950/94 border border-slate-700/85 px-4 py-3 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Left: Selected plot status + prev/next */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Chọn ô đất trước"
                    onClick={() =>
                      handleSelectPlot((selectedPlotIndex - 1 + FARM_PLOT_COUNT) % FARM_PLOT_COUNT)
                    }
                    className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Chọn ô đất kế tiếp"
                    onClick={() => handleSelectPlot((selectedPlotIndex + 1) % FARM_PLOT_COUNT)}
                    className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-white">
                      Ô đất #{selectedEvaluated.plotIndex + 1}
                    </span>
                    <span className="text-xs font-bold text-amber-300">
                      {selectedEvaluated.plot
                        ? `${SUNFLOWER_SEED_BY_LEVEL[selectedEvaluated.plot.levelId].nameVi} · ${selectedEvaluated.stageLabelVi}`
                        : 'Đất trống · Nhấn vào luống 3D bất kỳ để chọn'}
                    </span>
                  </div>

                  {selectedEvaluated.stage === 'growing' && (
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-300 tabular-nums">
                      <span className="inline-flex items-center gap-1 font-mono text-sky-300 font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        Còn {formatFarmCountdown(selectedEvaluated.msToNextStage)}
                      </span>
                      <div className="w-28 sm:w-36 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-amber-400"
                          style={{
                            width: `${Math.max(4, Math.round(selectedEvaluated.growthProgress * 100))}%`,
                          }}
                        />
                      </div>
                      <span className="text-slate-400">
                        {Math.round(selectedEvaluated.growthProgress * 100)}%
                      </span>
                    </div>
                  )}

                  {selectedEvaluated.stage === 'harvest_2x' && (
                    <p className="mt-0.5 text-xs text-emerald-300 tabular-nums">
                      Thu hoạch ngay nhận{' '}
                      <strong className="text-amber-300">
                        +{selectedEvaluated.harvestValueGems.toLocaleString('vi-VN')} Ngọc (x2) · +
                        {selectedEvaluated.harvestValueExp.toLocaleString('vi-VN')} Exp
                      </strong>{' '}
                      · Giảm về 1x sau{' '}
                      <span className="font-mono font-bold">
                        {formatFarmCountdown(selectedEvaluated.msToNextStage)}
                      </span>
                    </p>
                  )}

                  {selectedEvaluated.stage === 'harvest_1x' && (
                    <p className="mt-0.5 text-xs text-amber-300 tabular-nums">
                      Đã quá 48 giờ — còn hoàn vốn{' '}
                      <strong>
                        +{selectedEvaluated.harvestValueGems.toLocaleString('vi-VN')} Ngọc (x1) · +
                        {selectedEvaluated.harvestValueExp.toLocaleString('vi-VN')} Exp
                      </strong>{' '}
                      · Héo chết sau{' '}
                      <span className="font-mono font-bold text-rose-300">
                        {formatFarmCountdown(selectedEvaluated.msToNextStage)}
                      </span>
                    </p>
                  )}

                  {selectedEvaluated.stage === 'withered' && (
                    <p className="mt-0.5 text-xs text-rose-300">
                      Quá 72 giờ không thu hoạch nên cây đã héo chết (0 Ngọc). Hãy dọn đất để trồng vụ mới.
                    </p>
                  )}
                </div>
              </div>

              {/* Right: Contextual Action Bar */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {selectedEvaluated.stage === 'empty' && (
                  <>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-900 border border-slate-800 p-1">
                      {SUNFLOWER_SEED_CATALOG.map((seedCfg) => {
                        const unlocked = unlockedLevelSet.has(seedCfg.levelId);
                        const active = selectedSeedLevel === seedCfg.levelId;
                        return (
                          <button
                            key={seedCfg.levelId}
                            type="button"
                            onClick={() => {
                              playTileClick();
                              setSelectedSeedLevel(seedCfg.levelId);
                              setSeedManuallyChosen(true);
                            }}
                            title={
                              unlocked
                                ? `${seedCfg.nameVi}: ${seedCfg.seedCostGems} Ngọc -> Thu x2 = ${seedCfg.harvest2xGems} Ngọc + ${seedCfg.harvest2xExp} Exp`
                                : `Hoàn thành 100% lộ trình ${seedCfg.levelId} để mở khóa hạt giống này`
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                              active
                                ? unlocked
                                  ? 'bg-[#FF6B00] text-white'
                                  : 'bg-slate-700 text-slate-100'
                                : unlocked
                                  ? 'text-slate-300 hover:bg-slate-800'
                                  : 'text-slate-500 hover:bg-slate-800/70'
                            }`}
                          >
                            {!unlocked && <Lock className="w-3 h-3 shrink-0" />}
                            <span>{seedCfg.levelId}</span>
                            <span className="hidden sm:inline opacity-85">
                              {seedCfg.seedCostGems}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {isSelectedSeedUnlocked ? (
                      <button
                        type="button"
                        disabled={
                          !farmHydrated || !canAffordSelectedSeed || busyPlotIndex !== null
                        }
                        onClick={() =>
                          void handlePlantOnPlot(selectedEvaluated.plotIndex, selectedSeedLevel)
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7D1F] disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                      >
                        {busyPlotIndex === selectedEvaluated.plotIndex ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sprout className="w-4 h-4" />
                        )}
                        <span>
                          {canAffordSelectedSeed
                            ? `Gieo hạt ${selectedSeedLevel} (-${selectedSeed.seedCostGems} Ngọc)`
                            : `Thiếu Ngọc (cần ${selectedSeed.seedCostGems})`}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigate('roadmap')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Hoàn thành {selectedSeedLevel} để mở hạt</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}

                {selectedEvaluated.stage === 'growing' && (
                  <div className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-semibold text-slate-300">
                    Đang sinh trưởng · Chờ đủ 24 giờ để trả lời từ vựng và thu hoạch
                  </div>
                )}

                {(selectedEvaluated.stage === 'harvest_2x' ||
                  selectedEvaluated.stage === 'harvest_1x') && (
                  <button
                    type="button"
                    onClick={() => handleOpenHarvestQuiz(selectedEvaluated.plotIndex)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                      selectedEvaluated.stage === 'harvest_2x'
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        : 'bg-[#FF6B00] hover:bg-[#FF7D1F] text-white'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      Thu hoạch (+{selectedEvaluated.harvestValueGems.toLocaleString('vi-VN')} Ngọc · +
                      {selectedEvaluated.harvestValueExp.toLocaleString('vi-VN')} Exp)
                    </span>
                  </button>
                )}

                {selectedEvaluated.stage === 'withered' && (
                  <button
                    type="button"
                    disabled={busyPlotIndex !== null}
                    onClick={() => void handleClearWithered(selectedEvaluated.plotIndex)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {busyPlotIndex === selectedEvaluated.plotIndex ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    <span>Dọn bỏ cây héo</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Recent Theft Trace Alerts & Visit Leaderboard Bar */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
              <Footprints className="w-4 h-4 text-rose-400" />
              <span>
                Nhật ký Trộm hoa & Dấu vết ({farmState.recentThefts.length})
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Khi hoa chín (24–72 giờ), người chơi khác từ Bảng xếp hạng có thể ghé thăm và thu hoạch trộm. Người trộm sẽ để lại dấu vết trừ khi chịu mất 50% Ngọc để ẩn danh.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {farmState.recentThefts.length > 0 && (
              <button
                type="button"
                disabled={clearingTheftLog}
                onClick={async () => {
                  setClearingTheftLog(true);
                  try {
                    await clearFarmTheftHistory();
                  } finally {
                    setClearingTheftLog(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{clearingTheftLog ? 'Đang xóa...' : 'Xóa nhật ký'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('leaderboard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7D1F] text-white text-xs font-extrabold transition-colors cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Sang Bảng xếp hạng thăm vườn</span>
            </button>
          </div>
        </div>

        {farmState.recentThefts.length > 0 && (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {farmState.recentThefts.map((ev) => {
              const seedCfg = SUNFLOWER_SEED_BY_LEVEL[ev.levelId];
              const timeStr = new Date(ev.stolenAtMs).toLocaleString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
                day: '2-digit',
                month: '2-digit',
              });
              const canRetaliate = !ev.stealth && ev.thiefUid !== 'anonymous';

              return (
                <div
                  key={ev.eventId}
                  className={`rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                    ev.stealth
                      ? 'border-violet-500/35 bg-violet-950/20'
                      : 'border-rose-500/35 bg-rose-950/20'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {ev.stealth ? (
                        <span className="inline-flex items-center gap-1 font-extrabold text-violet-300">
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                          Phi công ẩn danh
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-extrabold text-rose-300">
                          <Footprints className="w-3.5 h-3.5 shrink-0" />
                          {ev.thiefName}
                        </span>
                      )}
                      <span className="text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-300">
                        Ô #{ev.plotIndex + 1} ({seedCfg?.nameVi || ev.levelId})
                      </span>
                      <span className="text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-400 tabular-nums">{timeStr}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 tabular-nums">
                      {ev.stealth
                        ? `Đã thu hoạch ẩn danh giá trị ${ev.fullRewardGems.toLocaleString('vi-VN')} Ngọc (kẻ trộm mất 50% còn +${ev.thiefGainedGems.toLocaleString('vi-VN')} Ngọc để xóa hoàn toàn dấu vết).`
                        : `Đã thu hoạch trộm trọn vẹn +${ev.thiefGainedGems.toLocaleString('vi-VN')} Ngọc và để lại dấu vết!`}
                    </p>
                  </div>

                  {canRetaliate && (
                    <button
                      type="button"
                      onClick={() =>
                        setVisitThiefTarget({
                          uid: ev.thiefUid,
                          displayName: ev.thiefName,
                        })
                      }
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Sprout className="w-3.5 h-3.5" />
                      <span>Ghé vườn {ev.thiefName}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Locked Guidance Banner when player has not completed any CEFR level yet */}
      {unlockedLevels.length === 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-950/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-amber-200">
                Hoàn thành cấp độ đầu tiên để mở khóa Hạt giống Hoa hướng dương
              </h3>
              <p className="text-xs text-slate-300 max-w-2xl">
                Hạt giống hoa hướng dương chỉ mở bán theo các cấp độ CEFR mà bạn đã hoàn thành 100% bài học (A1 = 50 Ngọc, A2 = 100 Ngọc, B1 = 150 Ngọc, B2 = 200 Ngọc, C1 = 250 Ngọc). Hoàn thành lộ trình A1 để gieo hạt đầu tiên ngay!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('roadmap')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7D1F] text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Vào Lộ trình học</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Seed Shop Catalog (A1 -> C1) */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Flower2 className="w-5 h-5 text-amber-400" />
              <span>Cửa hàng Hạt giống Hoa hướng dương theo Cấp độ</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Hoàn thành 100% bài học của từng cấp độ để mở khóa hạt giống tương ứng. Sau 24 giờ thu hoạch gấp đôi số Ngọc kèm điểm kinh nghiệm Exp.
            </p>
          </div>
          <div className="text-xs text-slate-300 tabular-nums">
            Đã mở khóa:{' '}
            <strong className="text-amber-300">
              {unlockedLevels.length}/{SUNFLOWER_SEED_CATALOG.length} cấp độ
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {SUNFLOWER_SEED_CATALOG.map((seedCfg) => {
            const prog = levelProgressById[seedCfg.levelId];
            const unlocked = Boolean(prog?.earned);
            const active = selectedSeedLevel === seedCfg.levelId;

            return (
              <div
                key={seedCfg.levelId}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  active && unlocked
                    ? `${seedCfg.borderActiveClass} ring-1 ring-white/15`
                    : unlocked
                      ? 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                      : 'border-slate-800/80 bg-slate-950/60'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-extrabold ${seedCfg.badgeTextClass}`}>
                      CEFR {seedCfg.levelId}
                    </span>
                    {unlocked ? (
                      <span className="text-[11px] font-bold text-emerald-400">Đã mở</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                        <Lock className="w-3 h-3" />
                        Chưa mở
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="text-sm font-bold text-white">{seedCfg.nameVi}</div>
                    <div className="text-[11px] text-slate-400">{seedCfg.varietyVi}</div>
                  </div>

                  <div className="pt-2 border-t border-slate-800 space-y-1 text-xs tabular-nums">
                    <div className="flex items-center justify-between text-slate-300">
                      <span>Giá hạt giống</span>
                      <strong className="text-white">{seedCfg.seedCostGems} Ngọc</strong>
                    </div>
                    <div className="flex items-center justify-between text-emerald-300">
                      <span>Thu 24–48 giờ (x2)</span>
                      <strong>
                        +{seedCfg.harvest2xGems} Ngọc · +{seedCfg.harvest2xExp} Exp
                      </strong>
                    </div>
                    <div className="flex items-center justify-between text-amber-300">
                      <span>Thu 48–72 giờ (x1)</span>
                      <strong>
                        +{seedCfg.harvest1xGems} Ngọc · +{seedCfg.harvest1xExp} Exp
                      </strong>
                    </div>
                  </div>
                </div>

                {unlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      playTileClick();
                      setSelectedSeedLevel(seedCfg.levelId);
                      setSeedManuallyChosen(true);
                    }}
                    className={`w-full py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FF6B00] text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {active ? 'Đang chọn hạt này' : 'Chọn để gieo'}
                  </button>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>
                        Tiến độ {seedCfg.levelId}: {prog?.completedLessons ?? 0}/
                        {prog?.totalLessons ?? 0} bài
                      </span>
                      <span>{prog?.percent ?? 0}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#FF6B00]"
                        style={{ width: `${prog?.percent ?? 0}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('roadmap')}
                      className="w-full py-1.5 rounded-lg border border-slate-700/80 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
                    >
                      Học tiếp cấp {seedCfg.levelId}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 12-Plot Overview Grid */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Sprout className="w-5 h-5 text-emerald-400" />
              <span>Quản lý nhanh 12 Ô đất Nông trại</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Nhấn vào ô bất kỳ để chọn trên bản đồ 3D, gieo hạt, trả lời từ vựng thu hoạch hoặc dọn cây héo.
            </p>
          </div>
          {farmSummary.pendingHarvestGems > 0 && (
            <div className="text-xs font-bold text-amber-300 tabular-nums">
              Có thể thu ngay: +{farmSummary.pendingHarvestGems.toLocaleString('vi-VN')} Ngọc · +
              {farmSummary.pendingHarvestExp.toLocaleString('vi-VN')} Exp
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {evaluatedPlots.map((item) => {
            const isSelected = item.plotIndex === selectedPlotIndex;
            const seedCfg = item.plot ? SUNFLOWER_SEED_BY_LEVEL[item.plot.levelId] : null;
            const isBusy = busyPlotIndex === item.plotIndex;

            let cardBorder = 'border-slate-800 bg-slate-900/75 hover:border-slate-700';
            if (isSelected) {
              cardBorder = 'border-[#FF6B00] bg-slate-900 ring-1 ring-[#FF6B00]/50';
            } else if (item.stage === 'harvest_2x') {
              cardBorder = 'border-amber-400/60 bg-amber-950/15 hover:border-amber-400';
            } else if (item.stage === 'harvest_1x') {
              cardBorder = 'border-orange-500/50 bg-orange-950/15 hover:border-orange-400';
            } else if (item.stage === 'withered') {
              cardBorder = 'border-rose-500/45 bg-rose-950/15 hover:border-rose-400';
            }

            return (
              <div
                key={item.plotIndex}
                onClick={() => handleSelectPlot(item.plotIndex)}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors cursor-pointer ${cardBorder}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">
                      Ô #{item.plotIndex + 1}
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        item.stage === 'harvest_2x'
                          ? 'text-amber-300'
                          : item.stage === 'harvest_1x'
                            ? 'text-orange-300'
                            : item.stage === 'withered'
                              ? 'text-rose-400'
                              : item.stage === 'growing'
                                ? 'text-emerald-400'
                                : 'text-slate-500'
                      }`}
                    >
                      {item.stageLabelVi}
                    </span>
                  </div>

                  {seedCfg ? (
                    <div className="text-xs font-semibold text-slate-200 truncate">
                      {seedCfg.nameVi}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">Chưa gieo hạt</div>
                  )}

                  {item.stage === 'growing' && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                        <span>Thu x2 sau</span>
                        <span className="text-sky-300">
                          {formatFarmCountdown(item.msToNextStage)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400"
                          style={{
                            width: `${Math.max(4, Math.round(item.growthProgress * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {item.stage === 'harvest_2x' && (
                    <div className="text-[11px] text-amber-200 font-mono tabular-nums">
                      Giảm về 1x sau {formatFarmCountdown(item.msToNextStage)}
                    </div>
                  )}

                  {item.stage === 'harvest_1x' && (
                    <div className="text-[11px] text-rose-300 font-mono tabular-nums">
                      Héo chết sau {formatFarmCountdown(item.msToNextStage)}
                    </div>
                  )}

                  {item.stage === 'withered' && (
                    <div className="flex items-center gap-1 text-[11px] text-rose-300">
                      <Skull className="w-3.5 h-3.5 shrink-0" />
                      <span>Quá 72 giờ · 0 Ngọc</span>
                    </div>
                  )}
                </div>

                {/* Plot direct CTA */}
                {item.stage === 'empty' && (
                  <button
                    type="button"
                    disabled={
                      !farmHydrated || !isSelectedSeedUnlocked || !canAffordSelectedSeed || isBusy
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      void handlePlantOnPlot(item.plotIndex, selectedSeedLevel);
                    }}
                    className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-[#FF6B00] disabled:bg-slate-900 disabled:text-slate-600 text-slate-200 hover:text-white text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isBusy
                      ? 'Đang gieo...'
                      : isSelectedSeedUnlocked
                        ? `Gieo ${selectedSeedLevel} (-${selectedSeed.seedCostGems})`
                        : `Khóa (${selectedSeedLevel})`}
                  </button>
                )}

                {(item.stage === 'harvest_2x' || item.stage === 'harvest_1x') && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenHarvestQuiz(item.plotIndex);
                    }}
                    className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                      item.stage === 'harvest_2x'
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        : 'bg-[#FF6B00] hover:bg-[#FF7D1F] text-white'
                    }`}
                  >
                    Thu +{item.harvestValueGems} Ngọc · +{item.harvestValueExp} Exp
                  </button>
                )}

                {item.stage === 'withered' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleClearWithered(item.plotIndex);
                    }}
                    className="w-full py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    {isBusy ? 'Đang dọn...' : 'Dọn cây héo'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Lifecycle Rules & Lifetime Farm Stats */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>Quy tắc sinh trưởng & thu hoạch Hoa hướng dương</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-1">
              <div className="font-bold text-sky-300">1. Gieo hạt (0 – 24 giờ)</div>
              <p className="text-slate-400 leading-relaxed">
                Chọn hạt giống theo cấp độ CEFR đã hoàn thành 100% (A1: 50, A2: 100, B1: 150, B2: 200, C1: 250 Ngọc). Cây lớn dần từ mầm non lên nụ hoa trên mô hình 3D.
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-1">
              <div className="font-bold text-amber-300">2. Chín vàng (24 – 48 giờ · x2 Ngọc + Exp)</div>
              <p className="text-slate-400 leading-relaxed">
                Hoa hướng dương nở rộ phát sáng. Trả lời đúng nghĩa 1 từ vựng tiếng Anh đúng cấp độ hạt giống để thu hoạch gấp đôi Ngọc (VD: 50 → 100 Ngọc) và cộng thêm 25–100 Exp.
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-1">
              <div className="font-bold text-orange-300">3. Quá lứa (48 – 72 giờ · Hoàn vốn x1 + Exp)</div>
              <p className="text-slate-400 leading-relaxed">
                Nếu quá 48 giờ chưa thu hoạch, giá trị thu hoạch giảm về đúng bằng giá mua hạt giống ban đầu (50 / 100 / 150 / 200 / 250 Ngọc) kèm 15–50 Exp.
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-1">
              <div className="font-bold text-rose-400">4. Héo chết (Sau 72 giờ · 0 Ngọc)</div>
              <p className="text-slate-400 leading-relaxed">
                Quá 72 giờ không thu hoạch, cây hướng dương sẽ héo khô hoàn toàn và không thể thu hoạch. Bạn cần nhấn dọn bỏ để trồng vụ mới.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-white">Sổ tay Nông trại của bạn</div>
            <p className="text-xs text-slate-400">
              Dữ liệu luống cây và Ngọc được đồng bộ trực tiếp với tài khoản Firebase.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 tabular-nums">
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Hạt đã gieo</div>
              <div className="text-lg font-extrabold text-white mt-0.5">
                {farmState.totalPlanted}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Cây đã thu hoạch</div>
              <div className="text-lg font-extrabold text-emerald-400 mt-0.5">
                {farmState.totalHarvested}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Tổng Ngọc thu</div>
              <div className="text-lg font-extrabold text-amber-300 mt-0.5">
                {farmState.totalGemsEarned.toLocaleString('vi-VN')}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
              <div className="text-[11px] text-slate-400">Lợi nhuận ròng</div>
              <div
                className={`text-lg font-extrabold mt-0.5 ${
                  netProfitGems >= 0 ? 'text-sky-300' : 'text-rose-400'
                }`}
              >
                {netProfitGems >= 0 ? '+' : ''}
                {netProfitGems.toLocaleString('vi-VN')}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Level-scoped vocabulary quiz modal for harvesting */}
      {harvestModalPlot &&
        harvestModalPlot.plot &&
        (harvestModalPlot.stage === 'harvest_2x' || harvestModalPlot.stage === 'harvest_1x') && (
          <FarmHarvestQuizModal
            open={harvestModalPlotIndex !== null}
            plotIndex={harvestModalPlot.plotIndex}
            levelId={harvestModalPlot.plot.levelId}
            expectedRewardGems={harvestModalPlot.harvestValueGems}
            expectedRewardExp={harvestModalPlot.harvestValueExp}
            multiplier={harvestModalPlot.stage === 'harvest_2x' ? 2 : 1}
            lessons={lessons}
            onClose={() => setHarvestModalPlotIndex(null)}
            onConfirmHarvest={async () => {
              const result = await harvestSunflowerPlot(harvestModalPlot.plotIndex);
              if (result.ok) {
                setNowMs(Date.now());
              }
              return result;
            }}
          />
        )}

      <VisitPlayerFarmModal
        owner={visitThiefTarget}
        onClose={() => setVisitThiefTarget(null)}
      />
    </div>
  );
}
