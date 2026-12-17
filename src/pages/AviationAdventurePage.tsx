import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowLeft,
  Award,
  Compass,
  Crown,
  Gamepad2,
  Gauge,
  Map as MapIcon,
  Plane,
  Settings2,
  Sparkles,
  Zap,
} from 'lucide-react';
import { AviationHero3D } from '../components/aviation/AviationHero3D';
import {
  AviationTypingArena,
  type TypingSessionResult,
} from '../components/aviation/AviationTypingArena';
import {
  FlightMap3D,
  type AirportProgressInfo,
} from '../components/aviation/FlightMap3D';
import { useApp } from '../context/AppContext';
import {
  AVIATION_AIRPORTS,
  SENTENCE_MISSION_DESTINATIONS,
  readAviationLocalStats,
  writeAviationLocalStats,
  type AviationGameMode,
  type AviationLocalStats,
} from '../data/aviationAdventureData';
import type { AppRoute, LearnerCEFRLevel } from '../types';

gsap.registerPlugin(ScrollTrigger);

interface AviationAdventurePageProps {
  initialSection?: 'map' | 'games' | 'cockpit';
  onNavigate: (route: AppRoute) => void;
  onOpenLesson: (lessonId: string) => void;
}

const CEFR_ORDER: readonly LearnerCEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;

export function AviationAdventurePage({
  initialSection = 'games',
  onNavigate,
  onOpenLesson,
}: AviationAdventurePageProps) {
  const {
    profile,
    lessons,
    progressMap,
    expBreakdown,
    pilotExpLevel,
    gemBreakdown,
    awardBonusGems,
    recordStudyActivity,
    addToast,
  } = useApp();

  const pageRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<'map' | 'games' | 'cockpit'>(initialSection);
  const [gameMode, setGameMode] = useState<AviationGameMode>('word-rain');
  const [selectedLevel, setSelectedLevel] = useState<LearnerCEFRLevel>(() => {
    const cur = profile?.currentLevel;
    return cur && CEFR_ORDER.includes(cur as LearnerCEFRLevel)
      ? (cur as LearnerCEFRLevel)
      : 'A1';
  });

  const [aviationStats, setAviationStats] = useState<AviationLocalStats>(() =>
    readAviationLocalStats(profile?.uid)
  );

  useEffect(() => {
    setAviationStats(readAviationLocalStats(profile?.uid));
  }, [profile?.uid]);

  const updateAviationStats = useCallback(
    (updater: (prev: AviationLocalStats) => AviationLocalStats) => {
      setAviationStats((prev) => {
        const next = updater(prev);
        writeAviationLocalStats(profile?.uid, next);
        return next;
      });
    },
    [profile?.uid]
  );

  // GSAP ScrollTrigger + Hero Typography Entrance (cleaned up cleanly on unmount)
  useEffect(() => {
    if (aviationStats.reduced3DMode) return;
    const ctx = gsap.context(() => {
      gsap.from('.aviation-hero-line', {
        y: 18,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.utils.toArray<HTMLElement>('.aviation-reveal-card').forEach((card) => {
        gsap.from(card, {
          y: 20,
          opacity: 0,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: card,
            start: 'top 88%',
            once: true,
          },
        });
      });
    }, pageRef);

    return () => ctx.revert();
  }, [aviationStats.reduced3DMode]);

  // Compute real Firebase progress per A1-C1 Airport
  const airportProgress = useMemo<Record<LearnerCEFRLevel, AirportProgressInfo>>(() => {
    const map = {} as Record<LearnerCEFRLevel, AirportProgressInfo>;
    let prevCompleted = true;
    for (const lvl of CEFR_ORDER) {
      const lvlLessons = lessons.filter((l) => l.levelId === lvl);
      const completed = lvlLessons.filter((l) => progressMap[l.lessonId]?.lessonCompleted).length;
      const total = lvlLessons.length;
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
      const nextLesson =
        lvlLessons.find((l) => !progressMap[l.lessonId]?.lessonCompleted) || lvlLessons[0];
      const unlocked =
        lvl === 'A1' ||
        prevCompleted ||
        completed > 0 ||
        CEFR_ORDER.indexOf(lvl) <=
          CEFR_ORDER.indexOf((profile?.currentLevel as LearnerCEFRLevel) || 'A1');

      map[lvl] = {
        levelId: lvl,
        completedLessons: completed,
        totalLessons: total,
        percent: pct,
        unlocked,
        bossDefeated: aviationStats.defeatedBosses.includes(lvl),
        nextLessonId: nextLesson?.lessonId,
      };
      prevCompleted = pct >= 100;
    }
    return map;
  }, [lessons, progressMap, profile?.currentLevel, aviationStats.defeatedBosses]);

  const currentUserLevel = useMemo<LearnerCEFRLevel>(() => {
    const cur = profile?.currentLevel;
    return cur && CEFR_ORDER.includes(cur as LearnerCEFRLevel)
      ? (cur as LearnerCEFRLevel)
      : 'A1';
  }, [profile?.currentLevel]);

  const nextAirportMeta = useMemo(() => {
    const nextUnfinished = CEFR_ORDER.find((lvl) => airportProgress[lvl].percent < 100) || 'C1';
    return AVIATION_AIRPORTS.find((a) => a.levelId === nextUnfinished) || AVIATION_AIRPORTS[0];
  }, [airportProgress]);

  const handleOpenLevelLesson = useCallback(
    (lvl: LearnerCEFRLevel, lessonId?: string) => {
      if (lessonId) {
        onOpenLesson(lessonId);
      } else {
        const first = lessons.find((l) => l.levelId === lvl);
        if (first) onOpenLesson(first.lessonId);
        else onNavigate('roadmap');
      }
    },
    [lessons, onOpenLesson, onNavigate]
  );

  const handleStartLevelGame = useCallback((lvl: LearnerCEFRLevel) => {
    setSelectedLevel(lvl);
    setActiveTab('games');
  }, []);

  const handleSessionComplete = useCallback(
    (result: TypingSessionResult) => {
      recordStudyActivity();
      awardBonusGems(
        result.gemsReward,
        `Aviation Adventure 3D (${result.mode} · ${result.levelId})`,
        result.expReward
      );

      updateAviationStats((prev) => {
        const nextSessions = prev.totalSessions + 1;
        const weightedAccuracy =
          prev.totalSessions > 0
            ? Math.round(
                (prev.avgAccuracy * prev.totalSessions + result.accuracy) / nextSessions
              )
            : result.accuracy;

        const nextMissions =
          result.missionId && !prev.missionsCompleted.includes(result.missionId)
            ? [...prev.missionsCompleted, result.missionId]
            : prev.missionsCompleted;

        const nextBosses =
          result.bossDefeatedLevel &&
          !prev.defeatedBosses.includes(result.bossDefeatedLevel)
            ? [...prev.defeatedBosses, result.bossDefeatedLevel]
            : prev.defeatedBosses;

        return {
          ...prev,
          bestWpm: Math.max(prev.bestWpm, result.wpm),
          lastWpm: result.wpm,
          avgAccuracy: weightedAccuracy,
          totalSessions: nextSessions,
          totalPracticeSec: prev.totalPracticeSec + result.durationSec,
          totalWordsTyped: prev.totalWordsTyped + result.wordsTyped,
          missionsCompleted: nextMissions,
          defeatedBosses: nextBosses,
        };
      });

      if (result.bossDefeatedLevel === 'C1') {
        addToast(
          'success',
          'Chúc mừng! Bạn đã đánh bại Boss C1 và mở khóa danh hiệu ENGLISH MASTER PILOT!'
        );
      }
    },
    [recordStudyActivity, awardBonusGems, updateAviationStats, addToast]
  );

  const masterPilotUnlocked = aviationStats.defeatedBosses.includes('C1');
  const practiceMinutes = Math.floor(aviationStats.totalPracticeSec / 60);

  return (
    <div ref={pageRef} className="space-y-6">
      {/* 3D Aviation Adventure Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-700/80 bg-[#071429] min-h-[270px] sm:min-h-[300px] p-5 sm:p-7 text-white flex flex-col justify-between">
        <AviationHero3D reducedMode={aviationStats.reduced3DMode} />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2.5 max-w-xl">
            <div className="aviation-hero-line flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <button
                type="button"
                onClick={() => onNavigate('games')}
                className="inline-flex items-center gap-1 text-sky-300 hover:text-white transition-colors cursor-pointer mr-1 normal-case"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Khu Vui Chơi</span>
              </button>
              <Plane className="w-4 h-4" />
              <span>ENGLISH PATH A1–C1 · 3D AVIATION ADVENTURE</span>
            </div>

            <h1 className="aviation-hero-line text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white leading-tight">
              FLY HIGHER. LEARN FASTER.{' '}
              <span className="text-amber-400">MASTER ENGLISH.</span>
            </h1>

            <p className="aviation-hero-line text-sm text-sky-100/90 leading-relaxed">
              Cùng Cậu bé Pilot chinh phục bầu trời tiếng Anh từ A1 đến C1 qua Bản đồ 5 Sân bay 3D và 5 chế độ game luyện gõ – luyện nghe – đánh Boss hàng không.
            </p>
          </div>

          {/* Performance Mode Toggle (respects weak devices & prefers-reduced-motion) */}
          <div className="aviation-hero-line flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                updateAviationStats((prev) => ({
                  ...prev,
                  reduced3DMode: !prev.reduced3DMode,
                }))
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-600/80 bg-slate-950/88 hover:bg-slate-900 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {aviationStats.reduced3DMode ? 'Bật đồ họa 3D' : 'Chế độ tiết kiệm 2D'}
              </span>
            </button>
          </div>
        </div>

        {/* 4 Action Buttons */}
        <div className="relative z-10 mt-5 grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap items-stretch gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className="min-w-0 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#ff7f1f] text-white text-xs sm:text-sm font-extrabold transition-colors shadow-lg shadow-[#FF6B00]/25 cursor-pointer"
          >
            <MapIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">BẮT ĐẦU HÀNH TRÌNH</span>
          </button>
          <button
            type="button"
            onClick={() =>
              handleOpenLevelLesson(
                nextAirportMeta.levelId,
                airportProgress[nextAirportMeta.levelId].nextLessonId
              )
            }
            className="min-w-0 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
          >
            <Plane className="w-4 h-4 shrink-0" />
            <span className="truncate">TIẾP TỤC HỌC ({nextAirportMeta.levelId})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('games')}
            className="min-w-0 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 min-h-[44px] rounded-xl border border-amber-400/60 bg-slate-950/85 hover:bg-slate-900 text-amber-300 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span className="truncate">LUYỆN GÕ TIẾNG ANH</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('roadmap')}
            className="min-w-0 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-500/70 bg-slate-950/80 hover:bg-slate-900 text-slate-100 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span className="truncate">KHÁM PHÁ LỘ TRÌNH</span>
          </button>
        </div>
      </section>

      {/* Main Section Switcher Tabs */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Khu vực Phiêu lưu Hàng không 3D"
          className="w-full sm:w-auto flex items-center gap-1 p-1 rounded-xl bg-slate-200/75 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 overflow-x-auto no-scrollbar flex-nowrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'games'}
            onClick={() => setActiveTab('games')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'games'
                ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span>5 Game Luyện Gõ 3D</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'map'}
            onClick={() => setActiveTab('map')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'map'
                ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MapIcon className="w-4 h-4 shrink-0" />
            <span>Bản đồ 5 Sân bay 3D (A1–C1)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cockpit'}
            onClick={() => setActiveTab('cockpit')}
            className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'cockpit'
                ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Gauge className="w-4 h-4 shrink-0" />
            <span>Buồng lái &amp; Thành tích</span>
          </button>
        </div>

        {/* Clean Unboxed Telemetry Strip */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
          <span>
            Kỷ lục: <strong className="text-emerald-600 dark:text-emerald-400">{aviationStats.bestWpm} WPM</strong>
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <span>
            Chính xác: <strong className="text-sky-600 dark:text-sky-400">{aviationStats.avgAccuracy}%</strong>
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <span>
            Boss đã hạ: <strong className="text-purple-600 dark:text-purple-400">{aviationStats.defeatedBosses.length}/5</strong>
          </span>
        </div>
      </div>

      {/* Active Tab Content */}
      {activeTab === 'games' && (
        <AviationTypingArena
          initialMode={gameMode}
          initialLevel={selectedLevel}
          reducedMode={aviationStats.reduced3DMode}
          defeatedBosses={aviationStats.defeatedBosses}
          completedMissions={aviationStats.missionsCompleted}
          onSessionComplete={handleSessionComplete}
        />
      )}

      {activeTab === 'map' && (
        <FlightMap3D
          airportProgress={airportProgress}
          activeLevel={currentUserLevel}
          totalExp={expBreakdown.totalExp}
          reducedMode={aviationStats.reduced3DMode}
          onOpenLevelLesson={handleOpenLevelLesson}
          onStartLevelGame={handleStartLevelGame}
        />
      )}

      {activeTab === 'cockpit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Pilot Cockpit Telemetry Instruments */}
          <div className="aviation-reveal-card lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Bảng Điều Khiển Buồng Lái Phi Công
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tổng hợp đồng bộ dữ liệu thực tế từ Firebase và thành tích luyện gõ của bạn.
                </p>
              </div>
              {masterPilotUnlocked && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/45 text-amber-700 dark:text-amber-300 text-xs font-black">
                  <Crown className="w-4 h-4" />
                  <span>ENGLISH MASTER PILOT</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Trình độ</div>
                <div className="text-xl font-black text-[#D94E00] dark:text-[#FF8524] mt-1">
                  CEFR {currentUserLevel}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Level {pilotExpLevel.level}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Tổng XP &amp; Ngọc</div>
                <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
                  {expBreakdown.totalExp.toLocaleString('vi-VN')} XP
                </div>
                <div className="text-[11px] text-sky-600 dark:text-sky-400 mt-0.5">
                  {gemBreakdown.availableGems.toLocaleString('vi-VN')} Ngọc khả dụng
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Tốc độ gõ</div>
                <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  {aviationStats.bestWpm} WPM
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Độ chính xác TB: {aviationStats.avgAccuracy}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase">Thời gian bay</div>
                <div className="text-xl font-black text-sky-600 dark:text-sky-400 mt-1">
                  {practiceMinutes} phút
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {aviationStats.totalWordsTyped} từ đã gõ
                </div>
              </div>
            </div>

            {/* Achievements Grid */}
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Huy hiệu &amp; Chặng bay đã chinh phục
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                    <Compass className="w-4 h-4 text-sky-500" />
                    Nhiệm vụ Thành phố Quốc tế
                  </span>
                  <strong className="tabular-nums text-sky-600 dark:text-sky-400">
                    {aviationStats.missionsCompleted.length}/{SENTENCE_MISSION_DESTINATIONS.length}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                    <Award className="w-4 h-4 text-purple-500" />
                    Thử thách Boss A1–C1
                  </span>
                  <strong className="tabular-nums text-purple-600 dark:text-purple-400">
                    {aviationStats.defeatedBosses.length}/5 Boss
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Pilot Co-Pilot Encouragement Card */}
          <div className="aviation-reveal-card lg:col-span-4 rounded-2xl border border-[#FF6B00]/35 bg-gradient-to-br from-[#0A1E3D] to-[#132C52] p-5 text-white flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                <Sparkles className="w-4 h-4" />
                <span>Cậu bé Pilot · Thông điệp buồng lái</span>
              </div>
              <blockquote className="space-y-2 text-sm text-sky-100 leading-relaxed">
                <p className="font-extrabold text-white">
                  &ldquo;Welcome back, Pilot {profile?.fullName || ''}!&rdquo;
                </p>
                <p>
                  &ldquo;Your next destination is{' '}
                  <strong className="text-amber-300">{nextAirportMeta.nameEn}</strong>.&rdquo;
                </p>
                <p>
                  {aviationStats.bestWpm > 0
                    ? `"Great job! Your best typing speed is ${aviationStats.bestWpm} WPM with ${aviationStats.avgAccuracy}% accuracy."`
                    : '"Start a quick Word Rain or Speed Typing flight to log your first WPM speed record!"'}
                </p>
              </blockquote>
            </div>

            <button
              type="button"
              onClick={() => {
                setGameMode('boss-flight');
                setSelectedLevel(nextAirportMeta.levelId);
                setActiveTab('games');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#ff7f1f] text-white text-xs font-extrabold transition-colors cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              <span>Thách đấu Boss {nextAirportMeta.levelId} ngay</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
