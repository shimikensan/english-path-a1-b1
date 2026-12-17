import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Crown,
  Eye,
  Gem,
  GraduationCap,
  Medal,
  RefreshCw,
  Trophy,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PILOT_RANKS } from '../data';
import {
  computeEarnedLevelBadgeIds,
  resolveLeaderboardBadges,
  type LevelBadgeDefinition,
} from '../data/levelBadges';
import { resolveLeaderboardCurrentGems } from '../data/pilotGearCatalog';
import { openDirectMessageWithPeer } from '../services/directMessageService';
import type { AppRoute, LeaderboardEntryDoc } from '../types';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import { getPilotExpLevel, resolveLeaderboardExp } from '../utils/experiencePoints';
import { formatAccessDurationVi } from '../utils/helpers';
import { LevelBadgeStrip } from './LevelBadgeEmblem';
import {
  LeaderboardPilotModal,
  type RankedLeaderboardEntry,
} from './pilot3d/LeaderboardPilotModal';

interface PilotHallOfFameProps {
  onNavigate: (route: AppRoute) => void;
  hideViewAllButton?: boolean;
}

type HonorBoardId = 'knowledge' | 'wealth' | 'diligence';
type HonorBoardFilter = 'all' | HonorBoardId;

interface HallOfFamePilot extends RankedLeaderboardEntry {
  rank: number;
  effectiveAccessSeconds: number;
  effectiveExp: number;
  badges: LevelBadgeDefinition[];
}

interface HonorBoardConfig {
  id: HonorBoardId;
  title: string;
  subtitle: string;
  shortTag: string;
  icon: typeof GraduationCap;
  headerAccentClass: string;
  badgeBgClass: string;
  rankLabels: Record<1 | 2 | 3, string>;
}

const HONOR_BOARDS: HonorBoardConfig[] = [
  {
    id: 'knowledge',
    title: 'Tam đại Trí thức',
    subtitle: 'Top 3 học viên có phần trăm hoàn thiện cao nhất',
    shortTag: 'Trí thức',
    icon: GraduationCap,
    headerAccentClass: 'text-emerald-700 dark:text-emerald-400',
    badgeBgClass:
      'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    rankLabels: {
      1: 'Hạng 1 · Đứng đầu Trí thức',
      2: 'Hạng 2 · Á quân Trí thức',
      3: 'Hạng 3 · Top 3 Trí thức',
    },
  },
  {
    id: 'wealth',
    title: 'Tam đại Phú hộ',
    subtitle: 'Top 3 học viên sở hữu số Ngọc nhiều nhất',
    shortTag: 'Phú hộ',
    icon: Gem,
    headerAccentClass: 'text-amber-700 dark:text-amber-400',
    badgeBgClass: 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300',
    rankLabels: {
      1: 'Hạng 1 · Quán quân Phú hộ',
      2: 'Hạng 2 · Á quân Phú hộ',
      3: 'Hạng 3 · Top 3 Phú hộ',
    },
  },
  {
    id: 'diligence',
    title: 'Tam đại Cần mẫn',
    subtitle: 'Top 3 học viên có điểm kinh nghiệm (Exp) tương tác thực cao nhất (không tính treo máy)',
    shortTag: 'Cần mẫn',
    icon: Zap,
    headerAccentClass: 'text-[#D94E00] dark:text-[#FF8524]',
    badgeBgClass: 'bg-[#FF6B00]/12 border-[#FF6B00]/35 text-[#D94E00] dark:text-[#FF8524]',
    rankLabels: {
      1: 'Hạng 1 · Quán quân Cần mẫn',
      2: 'Hạng 2 · Á quân Cần mẫn',
      3: 'Hạng 3 · Top 3 Cần mẫn',
    },
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface TierVisualConfig {
  medalIcon: typeof Crown;
  orderClass: string;
  elevationClass: string;
  cardGlowClass: string;
  cardSurfaceClass: string;
  ambientGlowStyle: string;
  conicRingStyle: string;
  spinClass: string;
  breatheClass: string;
  avatarSurfaceClass: string;
  rankNumberClass: string;
  metricTextClass: string;
  pedestalBarClass: string;
}

const TIER_VISUALS: Record<1 | 2 | 3, TierVisualConfig> = {
  1: {
    medalIcon: Crown,
    orderClass: 'order-1 lg:order-2',
    elevationClass: 'lg:-mt-3 lg:pb-6',
    cardGlowClass: 'hof-card-gold',
    cardSurfaceClass:
      'bg-gradient-to-b from-amber-50/90 via-white to-white dark:from-[#261B0A]/90 dark:via-[#111E33] dark:to-[#0D1C30] border-amber-300/80 dark:border-amber-400/50',
    ambientGlowStyle:
      'radial-gradient(circle, rgba(251,191,36,0.52) 0%, rgba(255,107,0,0.24) 44%, rgba(251,191,36,0) 74%)',
    conicRingStyle:
      'conic-gradient(from 0deg, rgba(251,191,36,0.95), rgba(255,107,0,0.25), rgba(254,240,138,0.95), rgba(245,158,11,0.2), rgba(251,191,36,0.95))',
    spinClass: 'hof-aura-spin-gold',
    breatheClass: 'hof-aura-breathe-gold',
    avatarSurfaceClass:
      'bg-gradient-to-br from-amber-100 via-amber-50 to-orange-100 dark:from-amber-900/90 dark:via-[#2C1B06] dark:to-orange-950 text-amber-900 dark:text-amber-200 border-amber-400/80 dark:border-amber-300/70',
    rankNumberClass: 'text-amber-700 dark:text-amber-300',
    metricTextClass: 'text-amber-700 dark:text-amber-300',
    pedestalBarClass: 'from-amber-400 via-[#FF6B00] to-amber-300',
  },
  2: {
    medalIcon: Medal,
    orderClass: 'order-2 lg:order-1',
    elevationClass: 'lg:mt-4',
    cardGlowClass: 'hof-card-silver',
    cardSurfaceClass:
      'bg-gradient-to-b from-sky-50/80 via-white to-white dark:from-[#0E223B]/90 dark:via-[#101F35] dark:to-[#0D1C30] border-sky-300/75 dark:border-sky-400/45',
    ambientGlowStyle:
      'radial-gradient(circle, rgba(125,211,252,0.46) 0%, rgba(148,163,184,0.22) 48%, rgba(56,189,248,0) 74%)',
    conicRingStyle:
      'conic-gradient(from 45deg, rgba(125,211,252,0.92), rgba(148,163,184,0.22), rgba(226,232,240,0.95), rgba(56,189,248,0.22), rgba(125,211,252,0.92))',
    spinClass: 'hof-aura-spin-silver',
    breatheClass: 'hof-aura-breathe-silver',
    avatarSurfaceClass:
      'bg-gradient-to-br from-sky-100 via-slate-50 to-slate-200 dark:from-slate-700 dark:via-slate-800 dark:to-sky-950 text-slate-800 dark:text-sky-100 border-sky-300/80 dark:border-sky-300/60',
    rankNumberClass: 'text-sky-700 dark:text-sky-300',
    metricTextClass: 'text-sky-700 dark:text-sky-300',
    pedestalBarClass: 'from-slate-300 via-sky-400 to-slate-200',
  },
  3: {
    medalIcon: Award,
    orderClass: 'order-3 lg:order-3',
    elevationClass: 'lg:mt-6',
    cardGlowClass: 'hof-card-bronze',
    cardSurfaceClass:
      'bg-gradient-to-b from-orange-50/80 via-white to-white dark:from-[#24160D]/90 dark:via-[#111E33] dark:to-[#0D1C30] border-orange-300/75 dark:border-orange-400/40',
    ambientGlowStyle:
      'radial-gradient(circle, rgba(251,146,60,0.44) 0%, rgba(217,119,6,0.2) 48%, rgba(234,88,12,0) 74%)',
    conicRingStyle:
      'conic-gradient(from 90deg, rgba(251,146,60,0.9), rgba(180,83,9,0.22), rgba(253,186,116,0.92), rgba(234,88,12,0.2), rgba(251,146,60,0.9))',
    spinClass: 'hof-aura-spin-bronze',
    breatheClass: 'hof-aura-breathe-bronze',
    avatarSurfaceClass:
      'bg-gradient-to-br from-orange-100 via-amber-50 to-orange-200 dark:from-orange-950 dark:via-[#2A180D] dark:to-amber-950 text-orange-900 dark:text-orange-200 border-orange-400/75 dark:border-orange-400/60',
    rankNumberClass: 'text-orange-700 dark:text-orange-300',
    metricTextClass: 'text-orange-700 dark:text-orange-300',
    pedestalBarClass: 'from-orange-400 via-amber-500 to-orange-300',
  },
};

export function PilotHallOfFame({
  onNavigate,
  hideViewAllButton = false,
}: PilotHallOfFameProps) {
  const {
    leaderboard,
    leaderboardLoading,
    refreshLeaderboard,
    profile,
    lessons,
    progressMap,
    gemBreakdown,
    expBreakdown,
    hangarState,
  } = useApp();

  const [activeFilter, setActiveFilter] = useState<HonorBoardFilter>('all');
  const [selectedPilot, setSelectedPilot] = useState<RankedLeaderboardEntry | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const currentUserEarnedBadgeIds = useMemo(
    () => computeEarnedLevelBadgeIds({ lessons, progressMap }),
    [lessons, progressMap]
  );

  const boardsData = useMemo(() => {
    const publishedLessons = lessons.filter((l) => l.isPublished !== false);
    const canonicalTotalLessons = Math.max(1, publishedLessons.length);
    const canonicalTotalVocab = Math.max(
      1,
      publishedLessons.reduce((sum, l) => sum + l.vocabulary.length, 0)
    );

    const enriched = leaderboard.map((entry: LeaderboardEntryDoc) => {
      const totalLessons = Math.max(canonicalTotalLessons, entry.completedLessons);
      const lessonRatio = Math.min(1, entry.completedLessons / totalLessons);
      const vocabRatio = Math.min(1, entry.learnedVocabCount / canonicalTotalVocab);
      const completionPercent = Math.min(
        100,
        Math.max(0, Math.round((lessonRatio * 0.6 + vocabRatio * 0.4) * 100))
      );
      const isCurrentUser = Boolean(profile?.uid && entry.uid === profile.uid);
      const gemsCount = isCurrentUser
        ? Math.max(0, Math.floor(gemBreakdown.availableGems))
        : resolveLeaderboardCurrentGems(entry);
      const effectiveAccessSeconds = isCurrentUser
        ? Math.max(
            0,
            Math.floor(entry.totalAccessSeconds ?? 0),
            Math.floor(profile?.totalAccessSeconds ?? 0)
          )
        : Math.max(0, Math.floor(entry.totalAccessSeconds ?? 0));
      const effectiveExp = isCurrentUser
        ? Math.max(0, Math.floor(expBreakdown.totalExp))
        : resolveLeaderboardExp(entry);
      const effectiveEarnedBadges = isCurrentUser
        ? currentUserEarnedBadgeIds
        : entry.earnedBadges;
      const badges = resolveLeaderboardBadges({
        earnedBadges: effectiveEarnedBadges,
        currentLevel: entry.currentLevel,
        completedLessons: entry.completedLessons,
      });

      const avatarUrl = isCurrentUser ? (profile?.avatarUrl ?? entry.avatarUrl) : entry.avatarUrl;

      return {
        ...entry,
        avatarUrl,
        totalAccessSeconds: effectiveAccessSeconds,
        effectiveAccessSeconds,
        expPoints: effectiveExp,
        effectiveExp,
        earnedBadges: effectiveEarnedBadges,
        badges,
        totalLessons,
        completionPercent,
        gemsCount,
      };
    });

    const rankBy = (
      comparator: (a: (typeof enriched)[number], b: (typeof enriched)[number]) => number
    ) => {
      const sorted = [...enriched].sort(comparator);
      const ranked: HallOfFamePilot[] = sorted.map((item, idx) => ({
        ...item,
        globalRank: idx + 1,
        rank: idx + 1,
      }));
      const me = profile?.uid ? ranked.find((r) => r.uid === profile.uid) ?? null : null;
      return {
        topThree: ranked.slice(0, 3),
        currentUserRankInfo: me,
      };
    };

    const knowledge = rankBy((a, b) => {
      if (b.completionPercent !== a.completionPercent) {
        return b.completionPercent - a.completionPercent;
      }
      if (b.completedLessons !== a.completedLessons) {
        return b.completedLessons - a.completedLessons;
      }
      if (b.learnedVocabCount !== a.learnedVocabCount) {
        return b.learnedVocabCount - a.learnedVocabCount;
      }
      if (b.averageQuizScore !== a.averageQuizScore) {
        return b.averageQuizScore - a.averageQuizScore;
      }
      return b.gemsCount - a.gemsCount;
    });

    const wealth = rankBy((a, b) => {
      if (b.gemsCount !== a.gemsCount) {
        return b.gemsCount - a.gemsCount;
      }
      if (b.completionPercent !== a.completionPercent) {
        return b.completionPercent - a.completionPercent;
      }
      if (b.completedLessons !== a.completedLessons) {
        return b.completedLessons - a.completedLessons;
      }
      if (b.learnedVocabCount !== a.learnedVocabCount) {
        return b.learnedVocabCount - a.learnedVocabCount;
      }
      return b.streakDays - a.streakDays;
    });

    const diligence = rankBy((a, b) => {
      if (b.effectiveExp !== a.effectiveExp) {
        return b.effectiveExp - a.effectiveExp;
      }
      if (b.completedLessons !== a.completedLessons) {
        return b.completedLessons - a.completedLessons;
      }
      if (b.learnedVocabCount !== a.learnedVocabCount) {
        return b.learnedVocabCount - a.learnedVocabCount;
      }
      if (b.streakDays !== a.streakDays) {
        return b.streakDays - a.streakDays;
      }
      return b.gemsCount - a.gemsCount;
    });

    return {
      knowledge,
      wealth,
      diligence,
    };
  }, [
    leaderboard,
    lessons,
    profile?.uid,
    profile?.avatarUrl,
    profile?.totalAccessSeconds,
    gemBreakdown.availableGems,
    expBreakdown.totalExp,
    currentUserEarnedBadgeIds,
  ]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshLeaderboard(true);
    } finally {
      setRefreshing(false);
    }
  };

  const visibleBoards =
    activeFilter === 'all'
      ? HONOR_BOARDS
      : HONOR_BOARDS.filter((board) => board.id === activeFilter);

  const hasAnyPilot = boardsData.knowledge.topThree.length > 0;

  return (
    <section
      aria-labelledby="pilot-hall-of-fame-heading"
      className="relative overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-7 space-y-5 sm:space-y-6"
    >
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 sm:gap-4 pb-4 sm:pb-5 border-b border-slate-100 dark:border-slate-800/80">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span>Bảng vinh danh 3 hạng mục</span>
            </span>
            <span className="text-slate-400 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-medium hidden sm:inline">
              Trí thức · Phú hộ · Cần mẫn
            </span>
          </div>
          <h3
            id="pilot-hall-of-fame-heading"
            className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight"
          >
            Bảng vinh danh Phi công
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Vinh danh Top 3 xuất sắc nhất ở 3 bảng: Tam đại Trí thức, Tam đại Phú hộ và Tam đại Cần mẫn. Nhấn vào từng phi công để ngắm mô hình 3D.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing || leaderboardLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Cập nhật
          </button>
          {!hideViewAllButton && (
            <button
              type="button"
              onClick={() => onNavigate('leaderboard')}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#D94E00] dark:text-[#FF8524] hover:underline whitespace-nowrap cursor-pointer"
            >
              Xem bảng xếp hạng
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Board Filter Switcher (2x2 balanced grid on mobile, inline bar on sm+) */}
      <div className="grid grid-cols-2 sm:inline-flex sm:flex-wrap sm:items-center gap-1.5 p-1.5 sm:p-1 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 rounded-xl w-full sm:w-fit max-w-full">
        <button
          type="button"
          onClick={() => setActiveFilter('all')}
          className={`min-w-0 inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            activeFilter === 'all'
              ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Tất cả 3 bảng</span>
        </button>
        {HONOR_BOARDS.map((board) => {
          const BoardIcon = board.icon;
          const active = activeFilter === board.id;
          return (
            <button
              key={board.id}
              type="button"
              onClick={() => setActiveFilter(board.id)}
              className={`min-w-0 inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-300/70 dark:ring-slate-600'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BoardIcon className={`w-3.5 h-3.5 shrink-0 ${active ? board.headerAccentClass : ''}`} />
              <span className="truncate">{board.title}</span>
            </button>
          );
        })}
      </div>

      {/* Loading Skeleton State */}
      {leaderboardLoading && !hasAnyPilot ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2 items-end">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-6 flex flex-col items-center gap-4 animate-pulse"
            >
              <div className="w-20 h-20 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-8 w-28 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : !hasAnyPilot ? (
        /* Empty State */
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 px-6 py-10 text-center">
          <Trophy className="w-8 h-8 text-amber-500 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Chưa có phi công nào ghi danh Bảng vinh danh
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-md mx-auto">
            Hãy điểm danh mỗi ngày, học từ vựng và hoàn thành bài học để ghi danh vào Tam đại Trí thức, Tam đại Phú hộ và Tam đại Cần mẫn!
          </p>
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Bắt đầu hành trình học tập
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        /* 3 Honor Boards */
        <div className="space-y-8">
          {visibleBoards.map((board, boardIndex) => {
            const BoardIcon = board.icon;
            const { topThree, currentUserRankInfo } = boardsData[board.id];
            const thirdPilot = topThree[2];

            return (
              <div
                key={board.id}
                className={
                  boardIndex > 0
                    ? 'pt-7 border-t border-slate-200/80 dark:border-slate-800/80 space-y-5'
                    : 'space-y-5'
                }
              >
                {/* Individual Board Title Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${board.badgeBgClass}`}
                    >
                      <BoardIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                        {board.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {board.subtitle}
                      </p>
                    </div>
                  </div>

                  {currentUserRankInfo && (
                    <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums sm:text-right">
                      <span className="font-bold text-slate-900 dark:text-white">
                        Hạng của bạn: #{currentUserRankInfo.rank}
                      </span>
                      <span className="mx-1.5 text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      {board.id === 'knowledge' && (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {currentUserRankInfo.completionPercent}% hoàn thiện
                        </span>
                      )}
                      {board.id === 'wealth' && (
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {currentUserRankInfo.gemsCount.toLocaleString('vi-VN')} Ngọc
                        </span>
                      )}
                      {board.id === 'diligence' && (
                        <span className="font-semibold text-[#D94E00] dark:text-[#FF8524]">
                          Lv.{getPilotExpLevel(currentUserRankInfo.effectiveExp).level} ·{' '}
                          {currentUserRankInfo.effectiveExp.toLocaleString('vi-VN')} Exp
                        </span>
                      )}
                      {currentUserRankInfo.rank > 3 && thirdPilot && board.id === 'wealth' && (
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          Cần thêm{' '}
                          <strong className="text-[#D94E00] dark:text-[#FF8524]">
                            {Math.max(
                              1,
                              thirdPilot.gemsCount - currentUserRankInfo.gemsCount + 1
                            ).toLocaleString('vi-VN')}{' '}
                            Ngọc
                          </strong>{' '}
                          để vào Top 3
                        </span>
                      )}
                      {currentUserRankInfo.rank > 3 && thirdPilot && board.id === 'diligence' && (
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          Cần thêm{' '}
                          <strong className="text-[#D94E00] dark:text-[#FF8524]">
                            {Math.max(
                              1,
                              thirdPilot.effectiveExp - currentUserRankInfo.effectiveExp + 1
                            ).toLocaleString('vi-VN')}{' '}
                            Exp
                          </strong>{' '}
                          để vào Top 3
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Podium Showcase with Radiant Position Auras */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-5 pt-2 items-end">
                  {topThree.map((pilot) => {
                    const rankPos = (pilot.rank <= 3 ? pilot.rank : 3) as 1 | 2 | 3;
                    const visual = TIER_VISUALS[rankPos];
                    const MedalIcon = visual.medalIcon;
                    const pilotRankMeta = PILOT_RANKS[pilot.currentLevel] || PILOT_RANKS.A1;
                    const isCurrentUser = Boolean(profile?.uid && pilot.uid === profile.uid);
                    const safeAvatar = sanitizeAvatarUrl(pilot.avatarUrl);

                    return (
                      <button
                        key={`${board.id}-${pilot.uid}`}
                        type="button"
                        onClick={() => setSelectedPilot(pilot)}
                        className={`group relative text-center rounded-2xl border p-4 sm:p-6 transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] cursor-pointer overflow-hidden ${visual.orderClass} ${visual.elevationClass} ${visual.cardSurfaceClass} ${visual.cardGlowClass}`}
                      >
                        {/* Top Radiant Rim Line */}
                        <div
                          aria-hidden="true"
                          className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${visual.pedestalBarClass}`}
                        />

                        {/* Soft Ambient Aura Spotlight Behind Podium Header */}
                        <div
                          aria-hidden="true"
                          className={`pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full blur-2xl ${visual.breatheClass}`}
                          style={{ background: visual.ambientGlowStyle }}
                        />

                        {/* Content Layer */}
                        <div className="relative z-10 flex flex-col items-center">
                          {/* Rank Label Row */}
                          <div
                            className={`inline-flex items-center gap-1.5 text-xs font-bold tracking-tight ${visual.rankNumberClass}`}
                          >
                            <MedalIcon className="w-4 h-4 shrink-0" />
                            <span>{board.rankLabels[rankPos]}</span>
                          </div>

                          {/* Radiant Aura Avatar Medallion */}
                          <div className="relative my-4 flex items-center justify-center">
                            <div
                              aria-hidden="true"
                              className={`pointer-events-none absolute -inset-4 rounded-full blur-md ${visual.breatheClass}`}
                              style={{ background: visual.ambientGlowStyle }}
                            />
                            <div
                              aria-hidden="true"
                              className={`pointer-events-none absolute -inset-1.5 rounded-full opacity-90 ${visual.spinClass}`}
                              style={{ background: visual.conicRingStyle }}
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -inset-[3px] rounded-full bg-white dark:bg-slate-900"
                            />
                            <div
                              className={`relative overflow-hidden flex items-center justify-center rounded-full border-2 font-extrabold tracking-tight shadow-inner ${
                                rankPos === 1 ? 'w-20 h-20 text-2xl' : 'w-16 h-16 text-xl'
                              } ${visual.avatarSurfaceClass}`}
                            >
                              {safeAvatar ? (
                                <img
                                  src={safeAvatar}
                                  alt={pilot.displayName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                getInitials(pilot.displayName)
                              )}
                            </div>

                            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 min-w-[26px] h-6 px-1.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-extrabold flex items-center justify-center tabular-nums shadow-sm">
                              #{rankPos}
                            </span>
                          </div>

                          {/* Pilot Name & Quiet Metadata */}
                          <h5
                            title={pilot.displayName}
                            className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white max-w-full truncate px-1"
                          >
                            {pilot.displayName}
                            {isCurrentUser && (
                              <span className="ml-1.5 text-xs font-bold text-[#D94E00] dark:text-[#FF8524]">
                                (Bạn)
                              </span>
                            )}
                          </h5>

                          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                            <span>{pilotRankMeta.rankVi}</span>
                            <span aria-hidden="true">·</span>
                            <span>CEFR {pilot.currentLevel}</span>
                          </div>

                          {pilot.badges.length > 0 && (
                            <div className="mt-2 flex justify-center max-w-full">
                              <LevelBadgeStrip badges={pilot.badges} size="xs" showHighestTitle />
                            </div>
                          )}

                          {/* Board-Specific Metric Highlight */}
                          <div className="mt-4 pt-3.5 w-full border-t border-slate-200/70 dark:border-slate-700/60 flex flex-col items-center">
                            {board.id === 'knowledge' && (
                              <>
                                <div
                                  className={`inline-flex items-center gap-1.5 font-extrabold tabular-nums ${
                                    rankPos === 1 ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'
                                  } ${visual.metricTextClass}`}
                                >
                                  <GraduationCap
                                    className={rankPos === 1 ? 'w-5 h-5 shrink-0' : 'w-4 h-4 shrink-0'}
                                  />
                                  <span>{pilot.completionPercent}%</span>
                                </div>
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                  {pilot.completedLessons}/{pilot.totalLessons} bài ·{' '}
                                  {pilot.learnedVocabCount} từ vựng
                                </span>
                              </>
                            )}

                            {board.id === 'wealth' && (
                              <>
                                <div
                                  className={`inline-flex items-center gap-1.5 font-extrabold tabular-nums ${
                                    rankPos === 1 ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'
                                  } ${visual.metricTextClass}`}
                                >
                                  <Gem
                                    className={rankPos === 1 ? 'w-5 h-5 shrink-0' : 'w-4 h-4 shrink-0'}
                                  />
                                  <span>{pilot.gemsCount.toLocaleString('vi-VN')}</span>
                                </div>
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                                  Ngọc hiện có
                                </span>
                              </>
                            )}

                            {board.id === 'diligence' && (
                              <>
                                <div
                                  className={`inline-flex items-center gap-1.5 font-extrabold tabular-nums ${
                                    rankPos === 1 ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl'
                                  } ${visual.metricTextClass}`}
                                >
                                  <Zap
                                    className={rankPos === 1 ? 'w-5 h-5 shrink-0' : 'w-4 h-4 shrink-0'}
                                  />
                                  <span>{pilot.effectiveExp.toLocaleString('vi-VN')} Exp</span>
                                </div>
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                  Lv.{getPilotExpLevel(pilot.effectiveExp).level} · Mở app:{' '}
                                  {formatAccessDurationVi(pilot.effectiveAccessSeconds)}
                                </span>
                              </>
                            )}

                            <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 group-hover:text-[#D94E00] dark:group-hover:text-[#FF8524] transition-colors">
                              <Eye className="w-3.5 h-3.5" />
                              Xem Phi công 3D
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive 3D Pilot Showcase Modal */}
      <LeaderboardPilotModal
        entry={selectedPilot}
        isCurrentUser={Boolean(selectedPilot && profile?.uid && selectedPilot.uid === profile.uid)}
        liveOwnEquipped={hangarState.equipped}
        onMessagePeer={
          profile?.uid
            ? (entry) =>
                openDirectMessageWithPeer({
                  uid: entry.uid,
                  displayName: entry.displayName,
                  avatarUrl: entry.avatarUrl,
                  currentLevel: entry.currentLevel,
                })
            : undefined
        }
        onClose={() => setSelectedPilot(null)}
      />
    </section>
  );
}
