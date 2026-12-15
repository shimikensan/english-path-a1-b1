import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Crown,
  Filter,
  Medal,
  RotateCcw,
  Shield,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PrivateClubRole } from '../types';
import type { RankedLeaderboardEntry } from './pilot3d/LeaderboardPilotModal';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import {
  formatMonthKeyShortVi,
  getMonthInfoFromKey,
  getPreviousMonthKey,
  getRecentMonthKeys,
} from '../utils/helpers';
import { resolveLeaderboardMonthlyExpForMonth } from '../utils/experiencePoints';

export interface MonthlyHonorMemberInput extends RankedLeaderboardEntry {
  clubRole: PrivateClubRole;
  totalExp: number;
  expLevel: number;
  expTitleVi: string;
  isMe: boolean;
  isOnline: boolean;
  unsyncedExpDelta: number;
}

type RoleFilter = 'all' | 'officers' | 'members';
type ThresholdFilter = 'all' | 'active' | 'elite500' | 'top5';

interface PrivateClubMonthlyHallOfFameProps {
  clubName: string;
  members: MonthlyHonorMemberInput[];
  currentMonthKey: string;
  selectedMonthKey: string;
  onSelectMonthKey: (monthKey: string) => void;
  onInspectPilot: (member: MonthlyHonorMemberInput) => void;
}

interface MonthTrendPoint {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  totalExp: number;
  activeCount: number;
  avgExp: number;
  championName: string;
  championExp: number;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function roleLabelVi(role: PrivateClubRole): string {
  if (role === 'leader') return 'Trưởng nhóm';
  if (role === 'deputy') return 'Phó nhóm';
  return 'Thành viên';
}

function resolveMemberMonthExp(
  member: MonthlyHonorMemberInput,
  monthKey: string,
  currentMonthKey: string
): number {
  const base = resolveLeaderboardMonthlyExpForMonth(member, monthKey);
  return monthKey === currentMonthKey ? base + member.unsyncedExpDelta : base;
}

export function PrivateClubMonthlyHallOfFame({
  clubName,
  members,
  currentMonthKey,
  selectedMonthKey,
  onSelectMonthKey,
  onInspectPilot,
}: PrivateClubMonthlyHallOfFameProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [thresholdFilter, setThresholdFilter] = useState<ThresholdFilter>('all');

  // Collect all selectable month keys: last 12 calendar months + any older keys present in member histories
  const availableMonthKeys = useMemo(() => {
    const keySet = new Set<string>(getRecentMonthKeys(12));
    keySet.add(currentMonthKey);
    keySet.add(selectedMonthKey);
    for (const m of members) {
      if (m.monthlyExpMonthKey && /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(m.monthlyExpMonthKey)) {
        keySet.add(m.monthlyExpMonthKey);
      }
      if (m.monthlyExpHistory) {
        for (const k of Object.keys(m.monthlyExpHistory)) {
          if (/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(k)) {
            keySet.add(k);
          }
        }
      }
    }
    return Array.from(keySet).sort((a, b) => b.localeCompare(a));
  }, [members, currentMonthKey, selectedMonthKey]);

  const selectedMonthInfo = useMemo(
    () => getMonthInfoFromKey(selectedMonthKey),
    [selectedMonthKey]
  );
  const previousMonthKey = useMemo(
    () => getPreviousMonthKey(selectedMonthKey),
    [selectedMonthKey]
  );
  const previousMonthInfo = useMemo(
    () => getMonthInfoFromKey(previousMonthKey),
    [previousMonthKey]
  );

  const selectedIndexInList = availableMonthKeys.indexOf(selectedMonthKey);
  const canGoNewer = selectedIndexInList > 0;
  const canGoOlder =
    selectedIndexInList >= 0 && selectedIndexInList < availableMonthKeys.length - 1;

  // Quick summary of member active count per selectable month for dropdown labels
  const monthMetaMap = useMemo(() => {
    const map = new Map<string, { totalExp: number; activeCount: number }>();
    for (const mk of availableMonthKeys) {
      let total = 0;
      let active = 0;
      for (const m of members) {
        const val = resolveMemberMonthExp(m, mk, currentMonthKey);
        total += val;
        if (val > 0) active += 1;
      }
      map.set(mk, { totalExp: total, activeCount: active });
    }
    return map;
  }, [availableMonthKeys, members, currentMonthKey]);

  // 6-month trend series ending at the current month (or centered around selectedMonthKey if older)
  const sixMonthSeries = useMemo<MonthTrendPoint[]>(() => {
    const recentSix = getRecentMonthKeys(6).reverse();
    const keys = recentSix.includes(selectedMonthKey)
      ? recentSix
      : [...recentSix.slice(1), selectedMonthKey].sort((a, b) => a.localeCompare(b));

    return keys.map((mk) => {
      const info = getMonthInfoFromKey(mk);
      let totalExp = 0;
      let activeCount = 0;
      let championName = '—';
      let championExp = 0;
      for (const m of members) {
        const exp = resolveMemberMonthExp(m, mk, currentMonthKey);
        totalExp += exp;
        if (exp > 0) activeCount += 1;
        if (exp > championExp) {
          championExp = exp;
          championName = m.displayName;
        }
      }
      return {
        monthKey: mk,
        shortLabel: formatMonthKeyShortVi(mk),
        fullLabel: info.labelVi,
        totalExp,
        activeCount,
        avgExp: members.length > 0 ? Math.round(totalExp / members.length) : 0,
        championName: championExp > 0 ? championName : '—',
        championExp,
      };
    });
  }, [members, currentMonthKey, selectedMonthKey]);

  // Apply role filter first, then rank by selected month's EXP
  const rankedForMonth = useMemo(() => {
    const roleFiltered = members.filter((m) => {
      if (roleFilter === 'officers') return m.clubRole === 'leader' || m.clubRole === 'deputy';
      if (roleFilter === 'members') return m.clubRole === 'member';
      return true;
    });

    const enriched = roleFiltered.map((m) => {
      const monthExp = resolveMemberMonthExp(m, selectedMonthKey, currentMonthKey);
      const prevMonthExp = resolveMemberMonthExp(m, previousMonthKey, currentMonthKey);
      const momDelta = monthExp - prevMonthExp;
      return {
        member: m,
        monthExp,
        prevMonthExp,
        momDelta,
      };
    });

    enriched.sort((a, b) => {
      if (b.monthExp !== a.monthExp) return b.monthExp - a.monthExp;
      if (b.member.totalExp !== a.member.totalExp) return b.member.totalExp - a.member.totalExp;
      return b.member.completionPercent - a.member.completionPercent;
    });

    return enriched;
  }, [members, roleFilter, selectedMonthKey, previousMonthKey, currentMonthKey]);

  // Monthly KPI summary (computed over role-filtered cohort)
  const monthlyStats = useMemo(() => {
    let totalExp = 0;
    let prevTotalExp = 0;
    let activeCount = 0;
    let elite500Count = 0;
    for (const row of rankedForMonth) {
      totalExp += row.monthExp;
      prevTotalExp += row.prevMonthExp;
      if (row.monthExp > 0) activeCount += 1;
      if (row.monthExp >= 500) elite500Count += 1;
    }
    const memberCount = rankedForMonth.length;
    const avgExp = memberCount > 0 ? Math.round(totalExp / memberCount) : 0;
    const participationPct = memberCount > 0 ? Math.round((activeCount / memberCount) * 100) : 0;
    const champion = rankedForMonth[0] && rankedForMonth[0].monthExp > 0 ? rankedForMonth[0] : null;
    const championSharePct =
      champion && totalExp > 0 ? Math.round((champion.monthExp / totalExp) * 100) : 0;
    const momDiff = totalExp - prevTotalExp;
    const momPct =
      prevTotalExp > 0 ? Math.round(((totalExp - prevTotalExp) / prevTotalExp) * 100) : null;

    return {
      totalExp,
      prevTotalExp,
      momDiff,
      momPct,
      activeCount,
      elite500Count,
      memberCount,
      avgExp,
      participationPct,
      champion,
      championSharePct,
    };
  }, [rankedForMonth]);

  // Apply threshold / top-N display filter to the Hall of Fame list
  const visibleBoardRows = useMemo(() => {
    const withRank = rankedForMonth.map((row, idx) => ({ ...row, rank: idx + 1 }));
    if (thresholdFilter === 'active') {
      return withRank.filter((r) => r.monthExp > 0);
    }
    if (thresholdFilter === 'elite500') {
      return withRank.filter((r) => r.monthExp >= 500);
    }
    if (thresholdFilter === 'top5') {
      return withRank.slice(0, 5);
    }
    return withRank;
  }, [rankedForMonth, thresholdFilter]);

  const isViewingCurrentMonth = selectedMonthKey === currentMonthKey;
  const hasAnyFilterActive =
    !isViewingCurrentMonth || roleFilter !== 'all' || thresholdFilter !== 'all';

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-5">
      {/* Header + Month & Hall of Fame Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500/20 to-[#FF6B00]/15 text-[#D94E00] dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-400/30">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Thống Kê &amp; Bảng Vàng EXP Theo Tháng
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold tabular-nums">
                <Calendar className="w-3 h-3" />
                {selectedMonthInfo.labelVi}
                {isViewingCurrentMonth ? ' · Hiện tại' : ''}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Lọc vinh danh theo từng tháng, theo dõi xu hướng 6 tháng và mức đóng góp EXP của thành viên trong{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">{clubName}</span>.
            </p>
          </div>
        </div>

        {/* Month Selector Control */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 p-0.5">
            <button
              type="button"
              disabled={!canGoOlder}
              onClick={() => {
                if (canGoOlder) onSelectMonthKey(availableMonthKeys[selectedIndexInList + 1]);
              }}
              title="Tháng trước"
              aria-label="Xem tháng trước"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <label className="sr-only" htmlFor="club-monthly-hof-select">
              Chọn tháng vinh danh EXP
            </label>
            <select
              id="club-monthly-hof-select"
              value={selectedMonthKey}
              onChange={(e) => onSelectMonthKey(e.target.value)}
              className="bg-transparent px-2 py-1 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white focus:outline-none cursor-pointer tabular-nums"
            >
              {availableMonthKeys.map((mk) => {
                const info = getMonthInfoFromKey(mk);
                const meta = monthMetaMap.get(mk);
                const suffix =
                  mk === currentMonthKey
                    ? ' (Tháng này)'
                    : meta && meta.totalExp > 0
                      ? ` · +${meta.totalExp.toLocaleString('vi-VN')} Exp`
                      : '';
                return (
                  <option
                    key={mk}
                    value={mk}
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    {info.labelVi}
                    {suffix}
                  </option>
                );
              })}
            </select>

            <button
              type="button"
              disabled={!canGoNewer}
              onClick={() => {
                if (canGoNewer) onSelectMonthKey(availableMonthKeys[selectedIndexInList - 1]);
              }}
              title="Tháng sau"
              aria-label="Xem tháng sau"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {hasAnyFilterActive && (
            <button
              type="button"
              onClick={() => {
                onSelectMonthKey(currentMonthKey);
                setRoleFilter('all');
                setThresholdFilter('all');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Mặc định</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar: Role + Honor Threshold */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            <Filter className="w-3 h-3" />
            Vai trò:
          </span>
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'officers', label: 'Trưởng & Phó nhóm' },
              { id: 'members', label: 'Thành viên' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRoleFilter(opt.id)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                roleFilter === opt.id
                  ? 'border-[#FF6B00] bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524]'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Vinh danh:
          </span>
          {(
            [
              { id: 'all', label: `Tất cả (${rankedForMonth.length})` },
              { id: 'active', label: `Có EXP (${monthlyStats.activeCount})` },
              { id: 'elite500', label: `≥ 500 Exp (${monthlyStats.elite500Count})` },
              { id: 'top5', label: 'Top 5' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setThresholdFilter(opt.id)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                thresholdFilter === opt.id
                  ? 'border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Monthly Statistics KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Tổng EXP {selectedMonthInfo.labelVi}
          </div>
          <div className="mt-1 text-lg sm:text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
            +{monthlyStats.totalExp.toLocaleString('vi-VN')} Exp
          </div>
          <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold tabular-nums">
            {monthlyStats.momPct !== null ? (
              monthlyStats.momDiff >= 0 ? (
                <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                  <TrendingUp className="w-3.5 h-3.5" />+{monthlyStats.momPct}% so với{' '}
                  {formatMonthKeyShortVi(previousMonthKey)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                  <TrendingDown className="w-3.5 h-3.5" />
                  {monthlyStats.momPct}% so với {formatMonthKeyShortVi(previousMonthKey)}
                </span>
              )
            ) : (
              <span className="text-slate-400 dark:text-slate-500">
                {previousMonthInfo.labelVi}: 0 Exp
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Tỷ lệ tích cực trong tháng
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg sm:text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {monthlyStats.participationPct}%
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              ({monthlyStats.activeCount}/{monthlyStats.memberCount})
            </span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${monthlyStats.participationPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-3.5">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Trung bình / thành viên
          </div>
          <div className="mt-1 text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {monthlyStats.avgExp.toLocaleString('vi-VN')} Exp
          </div>
          <div className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            Đạt mốc ≥500 Exp: <strong className="text-slate-700 dark:text-slate-200">{monthlyStats.elite500Count}</strong> người
          </div>
        </div>

        <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/50 bg-amber-50/60 dark:bg-amber-950/20 p-3.5">
          <div className="flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400">
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>Quán quân {formatMonthKeyShortVi(selectedMonthKey)}</span>
          </div>
          <div className="mt-1 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
            {monthlyStats.champion ? monthlyStats.champion.member.displayName : 'Chưa có dữ liệu'}
          </div>
          <div className="mt-0.5 text-[11px] font-bold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
            {monthlyStats.champion
              ? `+${monthlyStats.champion.monthExp.toLocaleString('vi-VN')} Exp (${monthlyStats.championSharePct}% nhóm)`
              : 'Hãy học để mở bảng vàng'}
          </div>
        </div>
      </div>

      {/* 2-Column Content: 6-Month Trend Bar Chart + Monthly Hall of Fame Ranking */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: 6-Month Club EXP Trend Chart (Interactive Click-to-Filter) */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Xu hướng EXP nhóm 6 tháng
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Nhấn vào cột tháng để lọc nhanh Bảng vàng
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
              {selectedMonthInfo.labelVi}
            </span>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sixMonthSeries}
                margin={{ top: 8, right: 6, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(148, 163, 184, 0.22)"
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fontWeight: 700, fill: '#94A3B8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 107, 0, 0.08)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0].payload as MonthTrendPoint;
                    return (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3 py-2 shadow-lg text-xs space-y-1 tabular-nums">
                        <div className="font-extrabold text-slate-900 dark:text-white">
                          {item.fullLabel}
                        </div>
                        <div className="text-amber-600 dark:text-amber-400 font-extrabold">
                          Tổng nhóm: +{item.totalExp.toLocaleString('vi-VN')} Exp
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">
                          Tích cực: {item.activeCount}/{members.length} · TB: {item.avgExp.toLocaleString('vi-VN')} Exp
                        </div>
                        {item.championExp > 0 && (
                          <div className="text-[#D94E00] dark:text-[#FF8524] font-bold">
                            #1: {item.championName} (+{item.championExp.toLocaleString('vi-VN')})
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="totalExp"
                  radius={[8, 8, 2, 2]}
                  maxBarSize={40}
                  onClick={(barData) => {
                    const mk = (barData as unknown as { monthKey?: string })?.monthKey;
                    if (mk) onSelectMonthKey(mk);
                  }}
                  className="cursor-pointer"
                >
                  {sixMonthSeries.map((entry) => {
                    const isSelected = entry.monthKey === selectedMonthKey;
                    return (
                      <Cell
                        key={entry.monthKey}
                        fill={isSelected ? '#FF6B00' : 'rgba(245, 158, 11, 0.45)'}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* 6-Month Quick Switcher Chips */}
          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800">
            {sixMonthSeries.map((pt) => {
              const active = pt.monthKey === selectedMonthKey;
              return (
                <button
                  key={pt.monthKey}
                  type="button"
                  onClick={() => onSelectMonthKey(pt.monthKey)}
                  className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'border-[#FF6B00] bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524]'
                      : 'border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="text-[11px] font-extrabold leading-tight">{pt.shortLabel}</div>
                  <div className="text-[10px] font-semibold opacity-80 truncate">
                    {pt.totalExp > 0 ? `+${pt.totalExp.toLocaleString('vi-VN')}` : '0 Exp'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Monthly Gold Hall of Fame Board */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Award className="w-4 h-4 text-amber-500 shrink-0" />
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                Bảng Vàng Vinh Danh · {selectedMonthInfo.labelVi}
              </h4>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              <Users className="w-3.5 h-3.5" />
              {visibleBoardRows.length} thành viên
            </span>
          </div>

          {visibleBoardRows.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-1.5">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                Chưa có thành viên nào khớp bộ lọc trong {selectedMonthInfo.labelVi}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Thử đổi tháng khác hoặc đặt lại bộ lọc vai trò / mức EXP để xem toàn bộ thành viên.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[372px] overflow-y-auto">
              {visibleBoardRows.map(({ member, rank, monthExp, prevMonthExp, momDelta }) => {
                const safeAvatar = sanitizeAvatarUrl(member.avatarUrl);
                const sharePct =
                  monthlyStats.totalExp > 0 && monthExp > 0
                    ? Math.max(2, Math.round((monthExp / monthlyStats.totalExp) * 100))
                    : 0;
                const exactSharePct =
                  monthlyStats.totalExp > 0 && monthExp > 0
                    ? Math.round((monthExp / monthlyStats.totalExp) * 100)
                    : 0;

                const isTop1 = rank === 1 && monthExp > 0;
                const isTop2 = rank === 2 && monthExp > 0;
                const isTop3 = rank === 3 && monthExp > 0;

                return (
                  <button
                    key={member.uid}
                    type="button"
                    onClick={() => onInspectPilot(member)}
                    className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                      isTop1
                        ? 'bg-amber-50/70 dark:bg-amber-950/20 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                        : member.isMe
                          ? 'bg-[#FF6B00]/5 dark:bg-[#FF6B00]/8 hover:bg-[#FF6B00]/10'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {/* Medal / Rank */}
                    <div className="w-8 flex items-center justify-center shrink-0">
                      {isTop1 ? (
                        <span className="w-7 h-7 rounded-lg bg-amber-400/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                          <Trophy className="w-4 h-4" />
                        </span>
                      ) : isTop2 ? (
                        <span className="w-7 h-7 rounded-lg bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-200 flex items-center justify-center">
                          <Medal className="w-4 h-4" />
                        </span>
                      ) : isTop3 ? (
                        <span className="w-7 h-7 rounded-lg bg-orange-200/70 dark:bg-orange-950/60 text-orange-700 dark:text-orange-400 flex items-center justify-center">
                          <Medal className="w-4 h-4" />
                        </span>
                      ) : (
                        <span className="text-xs font-extrabold text-slate-400 tabular-nums">
                          #{rank}
                        </span>
                      )}
                    </div>

                    {/* Avatar */}
                    <div className="relative shrink-0">
                      <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center text-xs font-extrabold">
                        {safeAvatar ? (
                          <img
                            src={safeAvatar}
                            alt={member.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          getInitials(member.displayName)
                        )}
                      </div>
                      {member.isOnline && (
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                      )}
                    </div>

                    {/* Member Info + Contribution Share Bar */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {member.displayName}
                        </span>
                        {member.isMe && (
                          <span className="text-[10px] font-extrabold text-[#D94E00] dark:text-[#FF8524]">
                            (Bạn)
                          </span>
                        )}
                        {member.clubRole === 'leader' && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            <Crown className="w-3 h-3" />
                            {roleLabelVi(member.clubRole)}
                          </span>
                        )}
                        {member.clubRole === 'deputy' && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-400">
                            <Shield className="w-3 h-3" />
                            {roleLabelVi(member.clubRole)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden max-w-[180px]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isTop1
                                ? 'bg-amber-500'
                                : isTop2
                                  ? 'bg-slate-400'
                                  : isTop3
                                    ? 'bg-orange-500'
                                    : 'bg-[#FF6B00]/75'
                            }`}
                            style={{ width: `${sharePct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {exactSharePct}% nhóm · Lv.{member.expLevel}
                        </span>
                      </div>
                    </div>

                    {/* Monthly EXP + MoM Delta */}
                    <div className="text-right shrink-0 tabular-nums">
                      <div
                        className={`inline-flex items-center gap-1 text-sm font-extrabold ${
                          monthExp > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>+{monthExp.toLocaleString('vi-VN')}</span>
                      </div>
                      <div className="text-[10px] font-bold mt-0.5">
                        {prevMonthExp > 0 ? (
                          momDelta >= 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              +{momDelta.toLocaleString('vi-VN')} vs {formatMonthKeyShortVi(previousMonthKey)}
                            </span>
                          ) : (
                            <span className="text-rose-500 dark:text-rose-400">
                              {momDelta.toLocaleString('vi-VN')} vs {formatMonthKeyShortVi(previousMonthKey)}
                            </span>
                          )
                        ) : monthExp > 0 ? (
                          <span className="text-sky-600 dark:text-sky-400">Mới ghi nhận</span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">Chưa có Exp</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
