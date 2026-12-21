import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import confetti, { type ConfettiOptions } from '../utils/safeConfetti';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Gamepad2,
  Gem,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Plane,
  PlayCircle,
  Radar,
  Settings2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DailyChallengesWidget } from '../components/DailyChallengesWidget';
import { DailyCheckInBanner } from '../components/DailyCheckInBanner';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { calculateLessonCompletion, LessonMiniProgress } from '../components/LessonMiniProgress';
import {
  DailyLuckyWheelBanner,
  LuckyWheelFloatingButton,
  LuckyWheelModal,
} from '../components/LuckyWheelModal';
import { PilotHallOfFame } from '../components/PilotHallOfFame';
import { QuickFlashcardWidget } from '../components/QuickFlashcardWidget';
import { StudyStreakWidget } from '../components/StudyStreakWidget';
import { AviationHero3D } from '../components/aviation/AviationHero3D';
import { WordOfTheDayCard } from '../components/WordOfTheDayCard';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { AUTH_HERO_IMAGE, PILOT_RANKS } from '../data';
import {
  AVIATION_AIRPORTS,
  readAviationLocalStats,
  writeAviationLocalStats,
} from '../data/aviationAdventureData';
import type { LuckyWheelSegment } from '../data/luckyWheel';
import type { AppRoute, LessonDoc } from '../types';
import { formatAccessDurationVi, formatShortDateVi, getLocalDateString } from '../utils/helpers';

interface DashboardPageProps {
  onOpenLesson: (lessonId: string) => void;
  onEnterFocusMode: (lessonId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

export function DashboardPage({
  onOpenLesson,
  onEnterFocusMode,
  onNavigate,
}: DashboardPageProps) {
  const { profile, lessons, progressMap, quizResults, vocabMap, gemBreakdown, expBreakdown, pilotExpLevel } = useApp();
  const { theme } = useTheme();
  const [pilotAvatarFailed, setPilotAvatarFailed] = useState(false);
  const [selectedCardLevel, setSelectedCardLevel] = useState<string | null>(null);
  const [luckyWheelOpen, setLuckyWheelOpen] = useState(false);
  const [aviationLocalStats, setAviationLocalStats] = useState(() =>
    readAviationLocalStats(profile?.uid)
  );
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const confettiTimersRef = useRef<number[]>([]);
  const isDark = theme === 'dark';

  useEffect(() => {
    setAviationLocalStats(readAviationLocalStats(profile?.uid));
  }, [profile?.uid]);

  useEffect(() => {
    if (aviationLocalStats.reduced3DMode) return;
    const ctx = gsap.context(() => {
      gsap.from('.dash-hero-anim', {
        y: 16,
        opacity: 0,
        duration: 0.6,
        stagger: 0.07,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, heroSectionRef);
    return () => ctx.revert();
  }, [aviationLocalStats.reduced3DMode]);

  const handleToggleHero3D = useCallback(() => {
    setAviationLocalStats((prev) => {
      const next = { ...prev, reduced3DMode: !prev.reduced3DMode };
      writeAviationLocalStats(profile?.uid, next);
      return next;
    });
  }, [profile?.uid]);

  useEffect(() => {
    return () => {
      confettiTimersRef.current.forEach((id) => window.clearTimeout(id));
      confettiTimersRef.current = [];
    };
  }, []);

  const handleLuckyWheelRewardLanded = useCallback((segment: LuckyWheelSegment) => {
    const isJackpot = segment.gems >= 750;
    const isBigWin = segment.gems >= 500 || segment.extraSpins >= 3;
    if (!isBigWin) return;

    // Clear any previously queued salvos before launching the new celebration
    confettiTimersRef.current.forEach((id) => window.clearTimeout(id));
    confettiTimersRef.current = [];

    const palette = isJackpot
      ? ['#F59E0B', '#FDE047', '#FF6B00', '#38BDF8', '#FFFFFF', '#F43F5E']
      : ['#FF6B00', '#F59E0B', '#38BDF8', '#10B981', '#A855F7'];

    const queueBurst = (delayMs: number, options: ConfettiOptions) => {
      const id = window.setTimeout(() => {
        void confetti({
          disableForReducedMotion: true,
          zIndex: 120,
          colors: palette,
          ...options,
        });
      }, delayMs);
      confettiTimersRef.current.push(id);
    };

    if (isJackpot) {
      // Grand 4-wave firework finale for 750–1.000 Ngọc Jackpot
      queueBurst(0, {
        particleCount: 110,
        spread: 85,
        startVelocity: 48,
        origin: { x: 0.5, y: 0.52 },
        scalar: 1.15,
      });
      queueBurst(180, {
        particleCount: 65,
        angle: 60,
        spread: 62,
        startVelocity: 52,
        origin: { x: 0.08, y: 0.72 },
      });
      queueBurst(180, {
        particleCount: 65,
        angle: 120,
        spread: 62,
        startVelocity: 52,
        origin: { x: 0.92, y: 0.72 },
      });
      queueBurst(460, {
        particleCount: 85,
        spread: 110,
        startVelocity: 38,
        ticks: 220,
        gravity: 0.85,
        origin: { x: 0.5, y: 0.34 },
        scalar: 1.05,
      });
      queueBurst(780, {
        particleCount: 55,
        angle: 70,
        spread: 58,
        startVelocity: 46,
        origin: { x: 0.2, y: 0.65 },
      });
      queueBurst(780, {
        particleCount: 55,
        angle: 110,
        spread: 58,
        startVelocity: 46,
        origin: { x: 0.8, y: 0.65 },
      });
    } else {
      // Energetic 2-wave twin cannon celebration for 500 Ngọc & +3 lượt quay
      queueBurst(0, {
        particleCount: 75,
        spread: 76,
        startVelocity: 42,
        origin: { x: 0.5, y: 0.55 },
        scalar: 1.05,
      });
      queueBurst(220, {
        particleCount: 45,
        angle: 62,
        spread: 55,
        startVelocity: 46,
        origin: { x: 0.12, y: 0.7 },
      });
      queueBurst(220, {
        particleCount: 45,
        angle: 118,
        spread: 55,
        startVelocity: 46,
        origin: { x: 0.88, y: 0.7 },
      });
    }
  }, []);

  const stats = useMemo(() => {
    const learnedVocabCount = Object.values(vocabMap).filter((v) => v.isLearned).length;
    const completedLessons = Object.values(progressMap).filter((p) => p.lessonCompleted);
    const avgScore =
      quizResults.length > 0
        ? Math.round(quizResults.reduce((sum, r) => sum + r.score, 0) / quizResults.length)
        : 0;

    // Level progress breakdown for chart
    const levelChartData = ['A1', 'A2', 'B1', 'B2', 'C1', 'ESP', 'TOEIC', 'IELTS'].map((lvl) => {
      const levelLessons = lessons.filter((l) => l.levelId === lvl);
      const done = levelLessons.filter((l) => progressMap[l.lessonId]?.lessonCompleted).length;
      const pct = levelLessons.length > 0 ? Math.round((done / levelLessons.length) * 100) : 0;
      return {
        level: lvl,
        completed: done,
        total: levelLessons.length,
        percent: pct,
      };
    });

    // Recent quiz scores trend (oldest -> newest)
    const quizTrend = [...quizResults]
      .slice(0, 8)
      .reverse()
      .map((r, idx) => ({
        name: formatShortDateVi(r.completedAt) !== '—' ? formatShortDateVi(r.completedAt) : `Lần ${idx + 1}`,
        score: r.score,
        lesson: r.lessonTitle,
      }));

    // Active lesson: most recently studied incomplete lesson
    const inProgress = lessons
      .filter((l) => {
        const p = progressMap[l.lessonId];
        return p && !p.lessonCompleted && (p.vocabularyLearned.length > 0 || p.quizAttempts > 0);
      })
      .sort((a, b) => a.order - b.order);

    const activeLesson: LessonDoc | undefined =
      inProgress[0] ||
      lessons.find(
        (l) => l.levelId === (profile?.currentLevel || 'A1') && !progressMap[l.lessonId]?.lessonCompleted
      ) ||
      lessons.find((l) => !progressMap[l.lessonId]?.lessonCompleted) ||
      lessons[0];

    // Next recommended lesson (after activeLesson)
    const recommendedLesson: LessonDoc | undefined =
      lessons.find(
        (l) =>
          l.lessonId !== activeLesson?.lessonId &&
          l.levelId === (profile?.currentLevel || 'A1') &&
          !progressMap[l.lessonId]?.lessonCompleted
      ) ||
      lessons.find(
        (l) => l.lessonId !== activeLesson?.lessonId && !progressMap[l.lessonId]?.lessonCompleted
      ) ||
      lessons[1];

    return {
      learnedVocabCount,
      completedCount: completedLessons.length,
      totalLessons: lessons.length,
      avgScore,
      levelChartData,
      quizTrend,
      activeLesson,
      recommendedLesson,
    };
  }, [lessons, progressMap, quizResults, vocabMap, profile?.currentLevel]);

  const studiedToday = profile?.lastStudyDate === getLocalDateString();
  const currentRank = PILOT_RANKS[profile?.currentLevel || 'A1'] || PILOT_RANKS.A1;
  const overallFlightPct =
    stats.totalLessons > 0 ? Math.round((stats.completedCount / stats.totalLessons) * 100) : 0;

  const activeLevelFilter = selectedCardLevel ?? (profile?.currentLevel || 'A1');
  const dashboardLevelLessons = useMemo(() => {
    return lessons.filter((l) => l.levelId === activeLevelFilter).slice(0, 6);
  }, [lessons, activeLevelFilter]);

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* 3D Aviation Hero & Pilot Cockpit Flight Deck */}
      <section
        ref={heroSectionRef}
        className="relative overflow-hidden bg-[#071429] border border-slate-700/80 rounded-2xl p-4 sm:p-6 lg:p-7 text-white min-h-[300px]"
      >
        <AviationHero3D reducedMode={aviationLocalStats.reduced3DMode} />

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-start xl:justify-between gap-5 xl:gap-8">
          <div className="flex items-start gap-3.5 sm:gap-4 min-w-0 flex-1 max-w-2xl">
            <div className="dash-hero-anim flex w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border border-[#FF6B00]/60 shrink-0 bg-gradient-to-br from-[#132B4D] to-[#07111F] items-center justify-center shadow-[0_0_18px_rgba(255,107,0,0.28)]">
              {!pilotAvatarFailed ? (
                <img
                  src={AUTH_HERO_IMAGE}
                  alt="Cậu bé Pilot đồng hành học tiếng Anh"
                  referrerPolicy="no-referrer"
                  onError={() => setPilotAvatarFailed(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <Plane className="w-6 h-6 sm:w-7 sm:h-7 text-[#FF8524]" />
              )}
            </div>
            <div className="space-y-2 min-w-0 flex-1">
              <div className="dash-hero-anim flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Plane className="w-3.5 h-3.5 shrink-0 text-[#FF8524]" />
                  <span>ENGLISH PATH A1–C1</span>
                </span>
                <span className="text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span className="whitespace-nowrap text-sky-300">
                  {currentRank.rankVi} ({currentRank.callsign})
                </span>
                <span className="text-slate-500 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden sm:inline whitespace-nowrap text-slate-300 normal-case">
                  CEFR {profile?.currentLevel || 'A1'} · {profile?.dailyGoalMinutes ?? 20} phút/ngày
                </span>
              </div>

              <h2 className="dash-hero-anim text-xl sm:text-2xl lg:text-[30px] font-black text-white tracking-tight leading-tight">
                FLY HIGHER. LEARN FASTER.{' '}
                <span className="text-amber-400">MASTER ENGLISH.</span>
              </h2>

              <p className="dash-hero-anim text-xs sm:text-sm text-sky-100/95 leading-relaxed">
                Cùng Cậu bé Pilot chinh phục bầu trời tiếng Anh từ A1 đến C1.{' '}
                <span className="text-slate-300">
                  &ldquo;Welcome back, Pilot {profile?.fullName || ''}! Your next destination is{' '}
                  <strong className="text-amber-300">
                    {profile?.currentLevel || 'A1'} Airport
                  </strong>
                  .&rdquo;
                </span>
              </p>

              <p className="dash-hero-anim text-[11px] sm:text-xs text-slate-300/95">
                {studiedToday
                  ? `Hành trình bay hôm nay đã được ghi nhận · Chuỗi ${profile?.streakDays ?? 1} ngày học liên tiếp.`
                  : `Đường băng đã sẵn sàng · Học 5 từ hoặc hoàn thành 1 bài kiểm tra để giữ chuỗi ${profile?.streakDays ?? 1} ngày.`}
                {aviationLocalStats.bestWpm > 0 && (
                  <span className="text-emerald-300 font-semibold ml-1.5 tabular-nums">
                    · Kỷ lục gõ: {aviationLocalStats.bestWpm} WPM ({aviationLocalStats.avgAccuracy}%)
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="dash-hero-anim flex flex-col items-stretch xl:items-end gap-2.5 xl:shrink-0">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleToggleHero3D}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-600/80 bg-slate-950/85 hover:bg-slate-900 text-[11px] font-bold text-slate-200 transition-colors cursor-pointer"
                title="Bật hoặc tắt cảnh 3D để tiết kiệm hiệu năng"
              >
                <Settings2 className="w-3.5 h-3.5 text-amber-400" />
                <span>{aviationLocalStats.reduced3DMode ? 'Bật 3D' : 'Tiết kiệm 2D'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap xl:grid xl:grid-cols-2 items-stretch gap-2">
              <button
                type="button"
                onClick={() => onNavigate('aviation-adventure')}
                className="min-w-0 inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#FF6B00] text-white text-xs sm:text-sm font-extrabold hover:bg-[#FF7E1F] transition-colors shadow-[0_0_20px_rgba(255,107,0,0.32)] cursor-pointer"
              >
                <MapIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">BẮT ĐẦU HÀNH TRÌNH</span>
              </button>

              {stats.activeLesson && (
                <button
                  type="button"
                  onClick={() => onOpenLesson(stats.activeLesson!.lessonId)}
                  className="min-w-0 inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">TIẾP TỤC HỌC</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('aviation-adventure')}
                className="min-w-0 inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 min-h-[44px] rounded-xl border border-amber-400/60 bg-slate-950/85 hover:bg-slate-900 text-xs sm:text-sm font-bold text-amber-300 transition-colors cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4 shrink-0" />
                <span className="truncate">LUYỆN GÕ TIẾNG ANH</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('roadmap')}
                className="min-w-0 inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-500/80 bg-slate-950/80 hover:bg-slate-900 text-xs sm:text-sm font-bold text-slate-100 transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4 shrink-0 text-sky-300" />
                <span className="truncate">KHÁM PHÁ LỘ TRÌNH</span>
              </button>

              {stats.activeLesson && (
                <button
                  type="button"
                  onClick={() => onEnterFocusMode(stats.activeLesson!.lessonId)}
                  title="Ẩn thanh điều hướng phụ và học bài hiện tại toàn màn hình"
                  className="min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl border border-[#FF6B00]/50 bg-slate-950/80 text-xs font-bold text-[#FF9A3C] hover:bg-slate-900 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Chế độ Tập trung</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('pilot-hangar')}
                className="min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl border border-sky-400/50 bg-slate-950/80 text-xs font-bold text-sky-200 hover:bg-slate-900 transition-colors cursor-pointer tabular-nums"
              >
                <Gem className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span className="truncate">
                  Phi công 3D · {gemBreakdown.availableGems.toLocaleString('vi-VN')} Ngọc
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Mini 5-Airport Flight Map Strip (A1 -> A2 -> B1 -> B2 -> C1) */}
        <div className="relative z-10 mt-5 pt-4 border-t border-slate-700/75 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-200 tabular-nums">
            <span className="font-bold flex items-center gap-1.5">
              <Radar className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Bản đồ Hành trình 5 Sân bay A1 → C1</span>
            </span>
            <span className="font-bold text-[#FF8524]">
              {stats.completedCount}/{stats.totalLessons} chặng bài ({overallFlightPct}%)
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1 sm:gap-2">
            {AVIATION_AIRPORTS.map((airport) => {
              const row = stats.levelChartData.find((c) => c.level === airport.levelId);
              const pct = row?.percent ?? 0;
              const isCurrent = (profile?.currentLevel || 'A1') === airport.levelId;
              return (
                <button
                  key={airport.levelId}
                  type="button"
                  onClick={() => onNavigate('aviation-adventure')}
                  className={`min-w-0 rounded-xl border px-1.5 sm:px-2 py-1.5 sm:py-2 text-left transition-colors cursor-pointer ${
                    isCurrent
                      ? 'border-[#FF6B00] bg-slate-950/90'
                      : 'border-slate-700/80 bg-slate-950/75 hover:border-slate-500'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-[10px] sm:text-[11px] font-black tabular-nums leading-tight">
                    <span style={{ color: airport.accentHex }}>{airport.levelId}</span>
                    <span className="text-slate-300">{pct}%</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate hidden sm:block mt-0.5">
                    {airport.cityTag}
                  </div>
                  <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-1.5">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.max(6, pct)}%`, backgroundColor: airport.accentHex }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Daily Check-In Banner (+500 Gems Every Day) */}
      <DailyCheckInBanner />

      {/* Daily Lucky Wheel Banner (1 Free Spin Every Study Day) */}
      <DailyLuckyWheelBanner onOpenWheel={() => setLuckyWheelOpen(true)} />

      {/* Daily Study Reminder Banner (only if enabled & not yet studied today) */}
      {profile?.reminderEnabled && !studiedToday && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-4 py-3.5 sm:px-5 sm:py-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70">
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                Nhắc nhở duy trì thói quen học tiếng Anh
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5">
                Dành {profile.dailyGoalMinutes} phút hôm nay để ôn Flashcard và giữ chuỗi học không bị gián đoạn.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[40px] rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors whitespace-nowrap"
          >
            Ôn tập nhanh 5 phút
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip (2x2 instrument grid on mobile) */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 sm:mb-3">
            <span className="truncate">Từ vựng đã học</span>
            <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {stats.learnedVocabCount}
            <span className="text-xs sm:text-sm font-medium text-slate-400 dark:text-slate-500 ml-1">
              / {lessons.reduce((sum, l) => sum + l.vocabulary.length, 0)}
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1 sm:mt-1.5 leading-snug">
            Đồng bộ theo tài khoản
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 sm:mb-3">
            <span className="truncate">Bài đã xong</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {stats.completedCount}
            <span className="text-xs sm:text-sm font-medium text-slate-400 dark:text-slate-500 ml-1">
              / {stats.totalLessons}
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1 sm:mt-1.5 leading-snug">
            Sau khi nộp kiểm tra
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 sm:mb-3">
            <span className="truncate">Điểm TB kiểm tra</span>
            <Award className="w-4 h-4 text-amber-500 shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {quizResults.length > 0 ? `${stats.avgScore}%` : '—'}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1 sm:mt-1.5 leading-snug">
            {quizResults.length > 0
              ? `${quizResults.length} lượt kiểm tra`
              : 'Chưa có lượt nào'}
          </p>
        </div>

        <div
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5"
          title="Điểm kinh nghiệm (Exp) chỉ tăng khi bạn làm nhiệm vụ, học từ vựng, làm bài kiểm tra và tương tác thực — không tính thời gian mở app treo máy."
        >
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mb-2 sm:mb-3">
            <span className="truncate">Kinh nghiệm (Exp)</span>
            <Zap className="w-4 h-4 text-amber-500 shrink-0" />
          </div>
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums truncate">
              {expBreakdown.totalExp.toLocaleString('vi-VN')}
            </span>
            <span className="text-[11px] sm:text-xs font-extrabold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
              Lv.{pilotExpLevel.level}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-[#FF6B00] transition-all"
              style={{ width: `${Math.max(4, pilotExpLevel.progressPercent)}%` }}
            />
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1 leading-snug truncate tabular-nums">
            Mở app: {formatAccessDurationVi(profile?.totalAccessSeconds)}
          </p>
        </div>
      </section>

      {/* Quick-Flip Random Vocabulary Flashcard Widget */}
      <QuickFlashcardWidget
        onOpenLesson={onOpenLesson}
        onOpenPractice={() => onNavigate('practice')}
      />

      {/* Bảng vàng phi công — Top 3 Weekly Gems Hall of Fame with Radiant Auras */}
      <PilotHallOfFame onNavigate={onNavigate} />

      {/* Dedicated Study Streak Widget with Flame Icon & 7-Day Milestone Celebration */}
      <StudyStreakWidget
        uid={profile?.uid}
        streakDays={profile?.streakDays ?? 1}
        studiedToday={studiedToday}
        dailyGoalMinutes={profile?.dailyGoalMinutes ?? 20}
        onStartStudy={() => {
          if (stats.activeLesson) {
            onOpenLesson(stats.activeLesson.lessonId);
          } else {
            onNavigate('practice');
          }
        }}
      />

      {/* Daily Challenges Widget (3 Daily Missions with Gem Rewards) */}
      <DailyChallengesWidget onNavigate={onNavigate} />

      {/* Word of the Day (Level-Matched Passive Vocabulary Booster) */}
      <WordOfTheDayCard onOpenLesson={onOpenLesson} />

      {/* Active Lesson & Recommended Next Lesson */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {stats.activeLesson && (
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel cockpit-radar-panel-interactive p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
            <div className="space-y-2.5 sm:space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-[#D94E00] dark:text-[#FF8524] shrink-0">
                  Bài học đang học · {stats.activeLesson.levelId}
                </span>
                <span className="truncate">{stats.activeLesson.topic}</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {stats.activeLesson.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {stats.activeLesson.description}
              </p>

              {/* Lesson completion mini progress bar */}
              <div className="pt-1 sm:pt-2">
                <LessonMiniProgress
                  lesson={stats.activeLesson}
                  progress={progressMap[stats.activeLesson.lessonId]}
                  vocabMap={vocabMap}
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => onOpenLesson(stats.activeLesson!.lessonId)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#FF6B00] text-white text-sm font-bold hover:bg-[#FF7E1F] transition-colors whitespace-nowrap"
              >
                Tiếp tục bài học này
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => onEnterFocusMode(stats.activeLesson!.lessonId)}
                title="Mở toàn màn hình ở chế độ Tập trung (Focus Mode)"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#FF6B00]/45 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/18 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
              >
                <Maximize2 className="w-4 h-4 shrink-0" />
                Focus Mode
              </button>
            </div>
          </div>
        )}

        {stats.recommendedLesson && (
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel cockpit-radar-panel-interactive p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
            <div className="space-y-2.5 sm:space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                  Đề xuất tiếp theo · {stats.recommendedLesson.levelId}
                </span>
                <span className="truncate">{stats.recommendedLesson.topic}</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {stats.recommendedLesson.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {stats.recommendedLesson.description}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
                <span>{stats.recommendedLesson.vocabulary.length} từ vựng</span>
                <span aria-hidden="true">·</span>
                <span>{stats.recommendedLesson.sentencePatterns.length} mẫu câu</span>
                <span aria-hidden="true">·</span>
                <span>{stats.recommendedLesson.quiz.length} câu kiểm tra</span>
                <span aria-hidden="true">·</span>
                <span>~{stats.recommendedLesson.estimatedMinutes} phút</span>
              </div>

              {/* Lesson completion mini progress bar */}
              <div className="pt-1">
                <LessonMiniProgress
                  lesson={stats.recommendedLesson}
                  progress={progressMap[stats.recommendedLesson.lessonId]}
                  vocabMap={vocabMap}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenLesson(stats.recommendedLesson!.lessonId)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Mở bài học đề xuất
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        )}
      </section>

      {/* Current Level Lesson Cards Grid with Mini Progress Bars */}
      <section className="space-y-3.5 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Tiến độ từng bài học · Chặng {activeLevelFilter === 'ESP' ? 'Chuyên ngành' : activeLevelFilter}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Theo dõi phần trăm hoàn thành trực quan (50% từ vựng đã thuộc + 50% bài kiểm tra)
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
            <div className="w-full sm:w-auto grid grid-cols-4 sm:inline-flex sm:flex-wrap sm:items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl">
              {(['A1', 'A2', 'B1', 'B2', 'C1', 'ESP', 'TOEIC', 'IELTS'] as const).map((lvl) => {
                const isSelected = activeLevelFilter === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSelectedCardLevel(lvl)}
                    className={`min-w-0 inline-flex items-center justify-center min-h-[34px] sm:min-h-0 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="inline-flex items-center gap-1 self-end sm:self-auto text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] hover:underline whitespace-nowrap"
            >
              Tất cả {stats.totalLessons} bài
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {dashboardLevelLessons.map((lesson, idx) => {
            const prog = progressMap[lesson.lessonId];
            const completion = calculateLessonCompletion(lesson, prog, vocabMap);
            return (
              <button
                key={lesson.lessonId}
                type="button"
                onClick={() => onOpenLesson(lesson.lessonId)}
                className="group text-left bg-white dark:bg-slate-900 cockpit-radar-panel cockpit-radar-panel-interactive p-4 sm:p-5 flex flex-col justify-between gap-3.5 sm:gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
              >
                <div className="space-y-2 w-full">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#D94E00] dark:text-[#FF8524] truncate">
                      {String(idx + 1).padStart(2, '0')}. {lesson.topic}
                    </span>
                    {completion.quizCompleted ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {completion.bestScore}%
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {lesson.estimatedMinutes}p
                      </span>
                    )}
                  </div>

                  <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#D94E00] dark:group-hover:text-[#FF8524] transition-colors">
                    {lesson.title}
                  </h4>
                </div>

                <div className="w-full space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <LessonMiniProgress
                    lesson={lesson}
                    progress={prog}
                    vocabMap={vocabMap}
                    compact
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {lesson.vocabulary.length} từ · {lesson.quiz.length} câu hỏi
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#D94E00] dark:text-[#FF8524]">
                      {completion.percent === 100
                        ? 'Ôn lại'
                        : completion.percent > 0
                          ? 'Học tiếp'
                          : 'Bắt đầu'}
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* AI English Messaging Coach Quick Entry */}
      <section className="bg-white dark:bg-slate-900 cockpit-radar-panel cockpit-radar-panel-interactive p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
        <div className="flex items-start gap-3 sm:gap-4 max-w-3xl">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#FF6B00]/12 border border-[#FF6B00]/35 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] sm:text-xs font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
              CƠ TRƯỞNG AI · NHẮN TIN & TỪ VỰNG CHỦ ĐỘNG
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Nhắn tin tiếng Anh chủ động cùng Cơ trưởng AI
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Trò chuyện tiếng Anh theo cấp độ CEFR A1–C1 & Chuyên ngành, nhận góp ý sửa lỗi ngữ pháp, gợi ý diễn đạt tự nhiên và nhiệm vụ ứng dụng từ vựng chủ động ngay trong hội thoại.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('ai-tutor')}
          className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0 shadow-[0_0_18px_rgba(255,107,0,0.24)]"
        >
          Nhắn tin với AI
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      {/* Specialized English (Stage 4 ESP) Quick Access Banner */}
      <section className="bg-white dark:bg-slate-900 cockpit-radar-panel cockpit-radar-panel-interactive p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
        <div className="flex items-start gap-3 sm:gap-4 max-w-3xl">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#FF6B00]/12 border border-[#FF6B00]/35 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center shrink-0">
            <Radar className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] sm:text-xs font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
              CHẶNG 6 · TIẾNG ANH CHUYÊN NGÀNH (ESP)
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              4 Chuyên ngành thực chiến: Công tác Cảnh vệ · Chế áp vô tuyến & UAV · Kiểm tra an ninh · Kiểm nghiệm thực phẩm
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              180 thuật ngữ chuyên sâu, 51 mẫu câu nghiệp vụ, 36 từ viết tắt, mô phỏng tình huống bảo vệ yếu nhân/bộ đàm/chốt an ninh/phòng Lab và luyện nghe nhận diện thuật ngữ.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('specialized')}
          className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0 shadow-[0_0_18px_rgba(255,107,0,0.24)]"
        >
          Mở khu Chuyên ngành
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Level Completion Chart */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4 sm:mb-6">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Tiến độ theo cấp độ & Chuyên ngành
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tỷ lệ bài học đã hoàn thành (%) trên A1–C1, Chuyên ngành (ESP), TOEIC & IELTS
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#FF6B00] dark:text-[#FF8524] shrink-0" />
          </div>
          <div className="h-52 sm:h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.levelChartData} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? '#2E445E' : '#94a3b8'}
                  strokeOpacity={isDark ? 0.5 : 0.25}
                />
                <XAxis dataKey="level" interval={0} tick={{ fontSize: 10 }} stroke={isDark ? '#93A8C0' : '#4C627B'} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} stroke={isDark ? '#93A8C0' : '#4C627B'} />
                <Tooltip
                  formatter={(value) => [`${value}%`, 'Hoàn thành']}
                  contentStyle={{
                    borderRadius: 10,
                    backgroundColor: isDark ? '#0D1C30' : '#FFFFFF',
                    border: isDark ? '1px solid #2E445E' : '1px solid #D1DCE8',
                    color: isDark ? '#F1F5F9' : '#0D1C30',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="percent" fill="#FF6B00" radius={[6, 6, 0, 0]} maxBarSize={54} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quiz Score Trend Chart */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4 sm:mb-6">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Biểu đồ điểm kiểm tra gần đây
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Theo dõi sự tiến bộ qua tối đa 8 bài kiểm tra gần nhất
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] hover:underline whitespace-nowrap shrink-0"
            >
              Xem chi tiết
            </button>
          </div>

          {stats.quizTrend.length > 0 ? (
            <div className="h-52 sm:h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.quizTrend} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF6B00" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#FF6B00" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#2E445E' : '#94a3b8'}
                    strokeOpacity={isDark ? 0.5 : 0.25}
                  />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke={isDark ? '#93A8C0' : '#4C627B'} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} stroke={isDark ? '#93A8C0' : '#4C627B'} />
                  <Tooltip
                    formatter={(value) => [`${value}%`, 'Điểm số']}
                    contentStyle={{
                      borderRadius: 10,
                      backgroundColor: isDark ? '#0D1C30' : '#FFFFFF',
                      border: isDark ? '1px solid #2E445E' : '1px solid #D1DCE8',
                      color: isDark ? '#F1F5F9' : '#0D1C30',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#FF6B00"
                    strokeWidth={2.5}
                    fill="url(#scoreFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 sm:h-60 flex flex-col items-center justify-center text-center px-4 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Chưa có dữ liệu điểm kiểm tra
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-xs">
                Hãy hoàn thành bài kiểm tra 15 câu đầu tiên để bắt đầu vẽ biểu đồ tiến độ cá nhân của bạn.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('quizzes')}
                className="px-4 py-2 rounded-lg bg-[#FF6B00] text-white text-xs font-bold hover:bg-[#FF7E1F] transition-colors"
              >
                Làm bài kiểm tra đầu tiên
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Live Learner Completion Leaderboard Preview (Top 5) */}
      <LeaderboardPanel
        compact
        maxRows={5}
        onViewAll={() => onNavigate('leaderboard')}
      />

      {/* Floating Quick-Access Lucky Wheel Icon (Always 1-Tap Visible on Dashboard) */}
      <LuckyWheelFloatingButton
        onOpenWheel={() => setLuckyWheelOpen(true)}
        hidden={luckyWheelOpen}
      />

      {/* Interactive 10-Tier Daily Lucky Wheel Modal */}
      <LuckyWheelModal
        open={luckyWheelOpen}
        onClose={() => setLuckyWheelOpen(false)}
        onRewardLanded={handleLuckyWheelRewardLanded}
      />
    </div>
  );
}
