import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Sparkles,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import {
  buildExpGrowthDataset,
  syncAndReadDailyBonusExpMap,
  type ExpChartGranularity,
  type ExpChartMetricMode,
  type ExpGrowthPoint,
} from '../utils/expGrowthSeries';
import { resolveLeaderboardWeeklyExp } from '../utils/experiencePoints';
import { getCurrentIsoWeekInfo } from '../utils/helpers';
import { TabActiveIndicator } from './MotionTabTransition';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: ExpGrowthPoint;
  }>;
  metricMode: ExpChartMetricMode;
  isDark: boolean;
}

const SOURCE_SERIES = [
  { key: 'lessonsExp', label: 'Bài học', color: '#FF6B00' },
  { key: 'vocabExp', label: 'Từ vựng', color: '#0EA5E9' },
  { key: 'quizzesExp', label: 'Kiểm tra', color: '#10B981' },
  { key: 'bonusExp', label: 'Nhiệm vụ & Nông trại', color: '#8B5CF6' },
] as const;

function ExpTooltipContent({ active, payload, metricMode, isDark }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const breakdownRows = SOURCE_SERIES.map((s) => ({
    ...s,
    value: point[s.key],
  })).filter((row) => row.value > 0);

  return (
    <div
      className={`rounded-xl px-3.5 py-2.5 shadow-lg border text-xs min-w-[205px] ${
        isDark
          ? 'bg-[#0D1C30] border-[#2E445E] text-slate-100'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div className="font-extrabold text-[12px] mb-1.5 pb-1.5 border-b border-slate-200/70 dark:border-slate-700/80">
        {point.fullLabel}
      </div>

      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500 dark:text-slate-400">
            {metricMode === 'earned' ? 'EXP nhận được:' : 'EXP trong kỳ:'}
          </span>
          <span className="font-extrabold text-[#FF6B00]">
            +{point.earnedExp.toLocaleString('vi-VN')} Exp
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500 dark:text-slate-400">Tổng EXP tích lũy:</span>
          <span className="font-bold text-slate-900 dark:text-white">
            {point.cumulativeExp.toLocaleString('vi-VN')} Exp
          </span>
        </div>
      </div>

      {breakdownRows.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/80 space-y-1 tabular-nums">
          {breakdownRows.map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: row.color }}
                />
                {row.label}
              </span>
              <span className="font-bold">+{row.value.toLocaleString('vi-VN')}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatCompactAxisExp(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) {
    const k = value / 1_000;
    return k >= 10 ? `${Math.round(k)}k` : `${k.toFixed(1)}k`;
  }
  return String(value);
}

export function ExpGrowthChart() {
  const {
    profile,
    firebaseUser,
    lessons,
    progressMap,
    vocabMap,
    quizResults,
    expBreakdown,
    pilotExpLevel,
    hangarState,
    leaderboard,
  } = useApp();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [granularity, setGranularity] = useState<ExpChartGranularity>('daily');
  const [metricMode, setMetricMode] = useState<ExpChartMetricMode>('earned');

  const uid = profile?.uid ?? firebaseUser?.uid;

  const dailyBonusExpMap = useMemo(
    () => syncAndReadDailyBonusExpMap(uid, hangarState.bonusExp ?? 0),
    [uid, hangarState.bonusExp]
  );

  const currentWeekLeaderboardExp = useMemo(() => {
    if (!uid) return 0;
    const entry = leaderboard.find((e) => e.uid === uid);
    if (!entry) return 0;
    const weekKey = getCurrentIsoWeekInfo().weekKey;
    return resolveLeaderboardWeeklyExp(entry, weekKey);
  }, [leaderboard, uid]);

  const dataset = useMemo(
    () =>
      buildExpGrowthDataset({
        lessons,
        progressMap,
        vocabMap,
        quizResults,
        expBreakdown,
        dailyBonusExpMap,
        currentWeekLeaderboardExp,
        daysCount: 14,
        weeksCount: 8,
      }),
    [
      lessons,
      progressMap,
      vocabMap,
      quizResults,
      expBreakdown,
      dailyBonusExpMap,
      currentWeekLeaderboardExp,
    ]
  );

  const activeData = granularity === 'daily' ? dataset.dailyPoints : dataset.weeklyPoints;
  const activeAverage =
    granularity === 'daily' ? dataset.dailyAverageExp : dataset.weeklyAverageExp;
  const activePeak = granularity === 'daily' ? dataset.bestDay : dataset.bestWeek;
  const hasEarnedInWindow = activeData.some((p) => p.earnedExp > 0);

  const gridStroke = isDark ? '#2E445E' : '#94a3b8';
  const axisStroke = isDark ? '#93A8C0' : '#4C627B';

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5">
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#FF6B00]/12 text-[#FF6B00] shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              Tăng trưởng điểm kinh nghiệm (EXP)
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              <Zap className="w-3 h-3" />
              Lv.{pilotExpLevel.level} • {pilotExpLevel.titleVi}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              Tổng tích lũy:{' '}
              <strong className="text-slate-900 dark:text-white">
                {expBreakdown.totalExp.toLocaleString('vi-VN')} Exp
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>
              Còn{' '}
              <strong className="text-[#D94E00] dark:text-[#FF8524]">
                {pilotExpLevel.expToNextLevel.toLocaleString('vi-VN')} Exp
              </strong>{' '}
              lên Lv.{pilotExpLevel.level + 1} ({pilotExpLevel.progressPercent}%)
            </span>
          </div>
        </div>

        {/* Segmented Switchers */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Daily vs Weekly */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80">
            {(
              [
                { id: 'daily', label: '14 ngày' },
                { id: 'weekly', label: '8 tuần' },
              ] as const
            ).map((opt) => {
              const isActive = granularity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGranularity(opt.id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <TabActiveIndicator
                      layoutId="exp-growth-granularity-tab"
                      className="absolute inset-0 rounded-lg bg-[#FF6B00] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Earned vs Cumulative */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80">
            {(
              [
                { id: 'earned', label: 'Tăng thêm' },
                { id: 'cumulative', label: 'Tích lũy' },
              ] as const
            ).map((opt) => {
              const isActive = metricMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMetricMode(opt.id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {isActive && (
                    <TabActiveIndicator
                      layoutId="exp-growth-metric-tab"
                      className="absolute inset-0 rounded-lg bg-white dark:bg-slate-700 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>EXP Hôm nay</span>
            <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" />
          </div>
          <div className="text-lg font-extrabold text-[#D94E00] dark:text-[#FF8524] mt-0.5">
            +{dataset.todayExp.toLocaleString('vi-VN')}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {dataset.activeDaysCount}/14 ngày có hoạt động
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>EXP Tuần này</span>
            {dataset.weekDeltaExp >= 0 ? (
              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5 text-rose-500" />
            )}
          </div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
            +{dataset.thisWeekExp.toLocaleString('vi-VN')}
          </div>
          <div className="text-[11px] mt-0.5">
            {dataset.weekDeltaPercent !== null ? (
              <span
                className={
                  dataset.weekDeltaPercent >= 0
                    ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                    : 'font-semibold text-rose-600 dark:text-rose-400'
                }
              >
                {dataset.weekDeltaPercent >= 0 ? '+' : ''}
                {dataset.weekDeltaPercent}% so với tuần trước
              </span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Tuần trước: +{dataset.prevWeekExp.toLocaleString('vi-VN')} Exp
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>{granularity === 'daily' ? 'Trung bình / ngày' : 'Trung bình / tuần'}</span>
            <Calendar className="w-3.5 h-3.5 text-sky-500" />
          </div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
            {activeAverage.toLocaleString('vi-VN')} Exp
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {granularity === 'daily'
              ? 'Trong 14 ngày gần nhất'
              : `${dataset.activeWeeksCount}/8 tuần gần nhất có EXP`}
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>{granularity === 'daily' ? 'Ngày cao nhất' : 'Tuần cao nhất'}</span>
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
            +{activePeak ? activePeak.earnedExp.toLocaleString('vi-VN') : 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {activePeak ? activePeak.label : 'Chưa có dữ liệu'}
          </div>
        </div>
      </div>

      {/* Main Recharts Canvas */}
      <div className="h-64 sm:h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {metricMode === 'earned' ? (
            <BarChart
              data={activeData}
              margin={{ top: 10, right: 10, left: -14, bottom: 2 }}
              barCategoryGap={granularity === 'daily' ? '22%' : '28%'}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={gridStroke}
                strokeOpacity={isDark ? 0.45 : 0.25}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridStroke, strokeOpacity: 0.4 }}
                interval={granularity === 'daily' ? 'preserveStartEnd' : 0}
                minTickGap={10}
                stroke={axisStroke}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={formatCompactAxisExp}
                stroke={axisStroke}
              />
              <Tooltip
                cursor={{
                  fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)',
                }}
                content={<ExpTooltipContent metricMode={metricMode} isDark={isDark} />}
              />
              {activeAverage > 0 && (
                <ReferenceLine
                  y={activeAverage}
                  stroke={isDark ? '#F59E0B' : '#D97706'}
                  strokeDasharray="4 4"
                  strokeOpacity={0.75}
                />
              )}
              <Bar
                dataKey="lessonsExp"
                stackId="exp"
                name="Bài học"
                fill="#FF6B00"
                maxBarSize={36}
              />
              <Bar
                dataKey="vocabExp"
                stackId="exp"
                name="Từ vựng"
                fill="#0EA5E9"
                maxBarSize={36}
              />
              <Bar
                dataKey="quizzesExp"
                stackId="exp"
                name="Kiểm tra"
                fill="#10B981"
                maxBarSize={36}
              />
              <Bar
                dataKey="bonusExp"
                stackId="exp"
                name="Nhiệm vụ & Nông trại"
                fill="#8B5CF6"
                radius={[5, 5, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          ) : (
            <AreaChart
              data={activeData}
              margin={{ top: 10, right: 10, left: -10, bottom: 2 }}
            >
              <defs>
                <linearGradient id="pilotExpAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF6B00" stopOpacity={isDark ? 0.42 : 0.3} />
                  <stop offset="95%" stopColor="#FF6B00" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={gridStroke}
                strokeOpacity={isDark ? 0.45 : 0.25}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridStroke, strokeOpacity: 0.4 }}
                interval={granularity === 'daily' ? 'preserveStartEnd' : 0}
                minTickGap={10}
                stroke={axisStroke}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={48}
                domain={['dataMin', 'auto']}
                tickFormatter={formatCompactAxisExp}
                stroke={axisStroke}
              />
              <Tooltip
                content={<ExpTooltipContent metricMode={metricMode} isDark={isDark} />}
              />
              <Area
                type="monotone"
                dataKey="cumulativeExp"
                name="Tổng EXP tích lũy"
                stroke="#FF6B00"
                strokeWidth={2.5}
                fill="url(#pilotExpAreaFill)"
                activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2, fill: '#FF6B00' }}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Legend & Hint Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
        {metricMode === 'earned' ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-600 dark:text-slate-300">
            {SOURCE_SERIES.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1.5 font-medium">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                {s.label}
              </span>
            ))}
            {activeAverage > 0 && (
              <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                <span className="w-3 border-t-2 border-dashed border-amber-500 inline-block" />
                Mức trung bình ({activeAverage.toLocaleString('vi-VN')} Exp)
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B00]" />
              Đường tăng trưởng tổng EXP tích lũy
            </span>
          </div>
        )}

        {!hasEarnedInWindow ? (
          <span className="text-slate-500 dark:text-slate-400">
            Hãy học từ vựng, làm bài kiểm tra hoặc thu hoạch nông trại để ghi nhận cột EXP mới!
          </span>
        ) : (
          granularity === 'weekly' && (
            <span className="text-slate-400 dark:text-slate-500">
              * Tuần hiện tại (Thứ 2 – Chủ nhật)
            </span>
          )
        )}
      </div>
    </section>
  );
}
