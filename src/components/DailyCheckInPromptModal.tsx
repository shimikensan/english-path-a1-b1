import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import confetti from '../utils/safeConfetti';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarCheck2,
  Check,
  CheckCircle2,
  Flame,
  Gem,
  Loader2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DAILY_CHECKIN_REWARD_EXP,
  DAILY_CHECKIN_REWARD_GEMS,
  getLast7CheckInDays,
  hasCheckedInToday,
  normalizeDailyCheckInState,
} from '../data/dailyCheckIn';
import { getVietnamDateString } from '../utils/helpers';

const PROMPT_SEEN_KEY_PREFIX = 'pilot_daily_checkin_prompt_seen_v1_';

function readPromptSeenDate(uid: string): string {
  try {
    return window.localStorage.getItem(`${PROMPT_SEEN_KEY_PREFIX}${uid}`) || '';
  } catch {
    return '';
  }
}

function writePromptSeenDate(uid: string, dateStr: string): void {
  try {
    window.localStorage.setItem(`${PROMPT_SEEN_KEY_PREFIX}${uid}`, dateStr);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Compact modal displayed once per calendar day when the learner opens the app
 * for the first time that day and has not yet claimed their +500 Ngọc daily check-in.
 */
export function DailyCheckInPromptModal() {
  const {
    firebaseUser,
    profile,
    hangarState,
    hangarHydrated,
    claimDailyCheckIn,
  } = useApp();

  const [todayStr, setTodayStr] = useState<string>(() => getVietnamDateString());
  const [isOpen, setIsOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [justClaimed, setJustClaimed] = useState(false);

  const checkInState = useMemo(
    () => normalizeDailyCheckInState(hangarState.dailyCheckIn),
    [hangarState.dailyCheckIn]
  );
  const checkedToday = hasCheckedInToday(checkInState, todayStr);
  const last7Days = useMemo(
    () => getLast7CheckInDays(checkInState, todayStr),
    [checkInState, todayStr]
  );

  // Refresh calendar day if the tab stays open across midnight
  useEffect(() => {
    const syncDate = () => {
      const current = getVietnamDateString();
      setTodayStr((prev) => (prev === current ? prev : current));
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncDate();
      }
    };
    const intervalId = window.setInterval(syncDate, 60_000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Open automatically once on the first visit of the day if the user hasn't checked in yet
  useEffect(() => {
    const uid = profile?.uid || firebaseUser?.uid;
    if (!uid || !firebaseUser?.emailVerified || !hangarHydrated) return;
    // Wait for first-time mandatory Pilot Gender selection to finish so modals never overlap
    if (hangarState.pilotGender === null) return;
    if (checkedToday) {
      if (!justClaimed) {
        setIsOpen(false);
      }
      return;
    }

    const lastPrompted = readPromptSeenDate(uid);
    if (lastPrompted === todayStr) return;

    const timer = window.setTimeout(() => {
      if (document.visibilityState === 'hidden') return;
      if (readPromptSeenDate(uid) === todayStr) return;
      writePromptSeenDate(uid, todayStr);
      setJustClaimed(false);
      setIsOpen(true);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    profile?.uid,
    hangarHydrated,
    hangarState.pilotGender,
    checkedToday,
    todayStr,
    justClaimed,
  ]);

  // Allow Esc key to dismiss the modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !claiming) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, claiming]);

  const handleDismiss = () => {
    if (claiming) return;
    const uid = profile?.uid || firebaseUser?.uid;
    if (uid) {
      writePromptSeenDate(uid, todayStr);
    }
    setIsOpen(false);
  };

  const handleClaim = async () => {
    if (claiming || checkedToday) return;
    setClaiming(true);
    try {
      const result = await claimDailyCheckIn();
      if (result.claimed) {
        setJustClaimed(true);
        void confetti({
          disableForReducedMotion: true,
          zIndex: 140,
          particleCount: 80,
          spread: 76,
          startVelocity: 42,
          origin: { x: 0.5, y: 0.5 },
          colors: ['#10B981', '#38BDF8', '#F59E0B', '#FF6B00', '#FDE047'],
        });
      } else if (result.alreadyClaimed) {
        setJustClaimed(true);
      }
    } finally {
      setClaiming(false);
    }
  };

  if (typeof document === 'undefined') return null;

  const displayName = (profile?.fullName || 'Phi công').trim().split(/\s+/).slice(-2).join(' ');

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="daily-checkin-prompt-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          onClick={handleDismiss}
          role="dialog"
          aria-modal="true"
          aria-labelledby="daily-checkin-modal-title"
        >
          <motion.div
            key="daily-checkin-prompt-card"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-2xl border border-slate-700/80 bg-gradient-to-b from-slate-900 via-[#0C182B] to-slate-950 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden"
          >
            {/* Top cockpit accent bar */}
            <div
              className={`h-1.5 w-full ${
                justClaimed
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-400'
                  : 'bg-gradient-to-r from-[#FF6B00] via-amber-400 to-[#FF8524]'
              }`}
            />

            {/* Close button */}
            <button
              type="button"
              onClick={handleDismiss}
              disabled={claiming}
              aria-label="Đóng cửa sổ điểm danh"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 space-y-5">
              {/* Header badge + title */}
              <div className="flex items-start gap-3.5 pr-6">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border shadow-sm ${
                    justClaimed
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-400'
                      : 'bg-gradient-to-br from-[#FF6B00] to-amber-500 border-amber-300/60 text-white shadow-[0_0_24px_rgba(255,107,0,0.3)]'
                  }`}
                >
                  {justClaimed ? (
                    <CheckCircle2 className="w-6 h-6" />
                  ) : (
                    <CalendarCheck2 className="w-6 h-6" />
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider ${
                        justClaimed ? 'text-emerald-400' : 'text-[#FF8524]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {justClaimed ? 'Điểm danh thành công' : 'Nhắc nhở điểm danh hôm nay'}
                      </span>
                    </span>
                  </div>
                  <h2
                    id="daily-checkin-modal-title"
                    className="text-lg font-extrabold text-white leading-snug tracking-tight"
                  >
                    {justClaimed
                      ? `Đã nhận +${DAILY_CHECKIN_REWARD_GEMS.toLocaleString('vi-VN')} Ngọc vào kho!`
                      : `Chào ${displayName}! Đừng quên nhận +${DAILY_CHECKIN_REWARD_GEMS.toLocaleString('vi-VN')} Ngọc`}
                  </h2>
                </div>
              </div>

              {/* Reward highlight box */}
              <div
                className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
                  justClaimed
                    ? 'border-emerald-500/35 bg-emerald-500/10'
                    : 'border-amber-500/30 bg-[#1B1610]/80'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Phần thưởng hôm nay
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg sm:text-xl font-black tabular-nums text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <Gem className="w-5 h-5 text-sky-400 shrink-0" />
                      <span>+{DAILY_CHECKIN_REWARD_GEMS.toLocaleString('vi-VN')} Ngọc</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Zap className="w-4 h-4 shrink-0" />
                      <span>+{DAILY_CHECKIN_REWARD_EXP} Exp</span>
                    </span>
                  </div>
                </div>

                <div className="text-right space-y-0.5 shrink-0">
                  <div className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 tabular-nums">
                    <Flame className="w-3.5 h-3.5 text-[#FF6B00]" />
                    <span>Chuỗi {checkInState.streakDays} ngày</span>
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    Tổng: {checkInState.totalCheckIns} lần điểm danh
                  </div>
                </div>
              </div>

              {/* 7-day strip */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <span>Lịch sử 7 ngày gần nhất</span>
                  <span className="tabular-nums text-slate-500">{todayStr}</span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {last7Days.map((day) => (
                    <div
                      key={day.dateStr}
                      className={`flex flex-col items-center justify-center h-12 rounded-xl border text-[10px] font-bold tabular-nums transition-colors ${
                        day.checked
                          ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300'
                          : day.isToday
                            ? 'border-[#FF6B00] bg-[#FF6B00]/15 text-[#FF8524] ring-2 ring-[#FF6B00]/30'
                            : 'border-slate-800 bg-slate-900/80 text-slate-500'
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
              </div>

              {/* Actions */}
              {justClaimed ? (
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold shadow-[0_8px_20px_rgba(16,185,129,0.28)] transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Tuyệt vời, vào học ngay</span>
                </button>
              ) : (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={claiming}
                    onClick={() => void handleClaim()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:from-[#FF7E1F] hover:to-amber-400 text-white text-sm font-extrabold shadow-[0_10px_24px_rgba(255,107,0,0.35)] transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {claiming ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Gem className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {claiming
                        ? 'Đang cộng thưởng vào kho...'
                        : `Điểm danh (+${DAILY_CHECKIN_REWARD_GEMS} Ngọc · +${DAILY_CHECKIN_REWARD_EXP} Exp)`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={claiming}
                    onClick={handleDismiss}
                    className="w-full px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Để sau (vẫn có thể điểm danh trên Trang chủ)
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
