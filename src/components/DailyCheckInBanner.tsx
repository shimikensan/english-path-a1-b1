import { useMemo, useState } from 'react';
import confetti from '../utils/safeConfetti';
import { CalendarCheck2, Check, CheckCircle2, Flame, Gem, Loader2, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DAILY_CHECKIN_REWARD_EXP,
  DAILY_CHECKIN_REWARD_GEMS,
  getLast7CheckInDays,
  hasCheckedInToday,
  normalizeDailyCheckInState,
} from '../data/dailyCheckIn';

export function DailyCheckInBanner() {
  const { profile, hangarState, hangarHydrated, claimDailyCheckIn } = useApp();
  const [claiming, setClaiming] = useState(false);

  const checkInState = useMemo(
    () => normalizeDailyCheckInState(hangarState.dailyCheckIn),
    [hangarState.dailyCheckIn]
  );
  const checkedToday = hasCheckedInToday(checkInState);
  const last7Days = useMemo(() => getLast7CheckInDays(checkInState), [checkInState]);

  if (!profile) return null;

  const handleCheckIn = async () => {
    if (claiming || checkedToday) return;
    setClaiming(true);
    try {
      const result = await claimDailyCheckIn();
      if (result.claimed) {
        void confetti({
          disableForReducedMotion: true,
          zIndex: 120,
          particleCount: 70,
          spread: 72,
          startVelocity: 40,
          origin: { x: 0.5, y: 0.52 },
          colors: ['#10B981', '#38BDF8', '#F59E0B', '#FF6B00', '#FDE047'],
        });
      }
    } finally {
      setClaiming(false);
    }
  };

  return (
    <section
      aria-label="Điểm danh mỗi ngày nhận 500 Ngọc"
      className={`relative overflow-hidden rounded-2xl border p-4 sm:p-6 transition-colors ${
        checkedToday
          ? 'bg-gradient-to-r from-emerald-50/90 via-white to-sky-50/70 dark:from-emerald-950/35 dark:via-slate-900 dark:to-sky-950/25 border-emerald-200/90 dark:border-emerald-800/60'
          : 'bg-gradient-to-r from-amber-50/95 via-white to-orange-50/85 dark:from-[#26190A]/85 dark:via-slate-900 dark:to-[#10213A]/90 border-amber-300/80 dark:border-amber-500/45 shadow-xs'
      }`}
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 sm:gap-5">
        {/* Left: Copy + Stats */}
        <div className="flex items-start gap-3 sm:gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 border shadow-xs ${
              checkedToday
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-600 dark:text-emerald-400'
                : 'bg-gradient-to-br from-[#FF6B00] to-amber-500 border-amber-300/60 text-white'
            }`}
          >
            {checkedToday ? (
              <CheckCircle2 className="w-6 h-6" />
            ) : (
              <CalendarCheck2 className="w-6 h-6" />
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider ${
                  checkedToday
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-[#D94E00] dark:text-[#FF8524]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{checkedToday ? 'Đã hoàn thành hôm nay' : 'Quà điểm danh mỗi ngày'}</span>
              </span>
              {checkInState.streakDays > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  <Flame className="w-3.5 h-3.5 text-[#FF6B00]" />
                  Chuỗi {checkInState.streakDays} ngày
                </span>
              )}
            </div>

            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              {checkedToday
                ? `Bạn đã nhận +${DAILY_CHECKIN_REWARD_GEMS.toLocaleString('vi-VN')} Ngọc & +${DAILY_CHECKIN_REWARD_EXP} Exp điểm danh hôm nay!`
                : `Điểm danh hôm nay nhận +${DAILY_CHECKIN_REWARD_GEMS.toLocaleString('vi-VN')} Ngọc & +${DAILY_CHECKIN_REWARD_EXP} Exp`}
            </h3>

            <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {checkedToday
                ? `Tổng đã điểm danh ${checkInState.totalCheckIns} lần · Tích lũy ${checkInState.totalGemsEarned.toLocaleString('vi-VN')} Ngọc từ điểm danh. Quay lại ngày mai để nhận tiếp nhé!`
                : `Mỗi ngày đăng nhập và nhấn Điểm danh nhận miễn phí ${DAILY_CHECKIN_REWARD_GEMS.toLocaleString('vi-VN')} Ngọc và ${DAILY_CHECKIN_REWARD_EXP} điểm kinh nghiệm (Exp).`}
            </p>
          </div>
        </div>

        {/* Middle/Right: 7-Day Calendar Strip + Action Button */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 shrink-0">
          {/* 7-day check-in indicator */}
          <div className="grid grid-cols-7 gap-1 sm:flex sm:items-center sm:gap-1.5" aria-label="Lịch sử điểm danh 7 ngày gần nhất">
            {last7Days.map((day) => (
              <div
                key={day.dateStr}
                title={`${day.weekdayLabel} (${day.dateStr})${day.checked ? ' — Đã điểm danh (+500 Ngọc)' : day.isToday ? ' — Hôm nay' : ''}`}
                className={`flex flex-col items-center justify-center h-11 sm:w-9 sm:h-12 rounded-xl border text-[10px] font-bold tabular-nums transition-colors ${
                  day.checked
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : day.isToday
                      ? 'border-[#FF6B00] bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] ring-2 ring-[#FF6B00]/25'
                      : 'border-slate-200/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500'
                }`}
              >
                <span className="leading-none">{day.isToday ? 'Nay' : day.weekdayLabel}</span>
                <span className="mt-1 flex items-center justify-center">
                  {day.checked ? (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  ) : (
                    <span>{day.dayNumber}</span>
                  )}
                </span>
              </div>
            ))}
          </div>

          {/* Primary Claim Button */}
          {checkedToday ? (
            <div className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-extrabold text-center sm:whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Đã điểm danh (+{DAILY_CHECKIN_REWARD_GEMS} Ngọc · +{DAILY_CHECKIN_REWARD_EXP} Exp)</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={claiming || !hangarHydrated}
              onClick={() => void handleCheckIn()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 sm:px-5 py-3 min-h-[44px] rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:from-[#FF7E1F] hover:to-amber-400 text-white text-xs sm:text-sm font-extrabold shadow-[0_8px_20px_rgba(255,107,0,0.3)] transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer text-center sm:whitespace-nowrap"
            >
              {claiming ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Gem className="w-4 h-4 shrink-0" />
              )}
              <span>
                {claiming
                  ? 'Đang điểm danh...'
                  : `Điểm danh (+${DAILY_CHECKIN_REWARD_GEMS} Ngọc · +${DAILY_CHECKIN_REWARD_EXP} Exp)`}
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
