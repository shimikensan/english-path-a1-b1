import type { DailyCheckInState } from '../types';
import { getLocalDateString, getVietnamDateString } from '../utils/helpers';

export const DAILY_CHECKIN_REWARD_GEMS = 500;
export const DAILY_CHECKIN_REWARD_EXP = 30;

export const DEFAULT_DAILY_CHECKIN_STATE: DailyCheckInState = {
  lastCheckInDate: '',
  streakDays: 0,
  totalCheckIns: 0,
  totalGemsEarned: 0,
  recentDates: [],
};

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY_REGEX.test(value);
}

export function getPreviousDateString(dateStr: string): string {
  if (!isValidDateKey(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateString(dt);
}

export function normalizeDailyCheckInState(raw: unknown): DailyCheckInState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DAILY_CHECKIN_STATE, recentDates: [] };
  }
  const obj = raw as Partial<DailyCheckInState>;
  const lastCheckInDate = isValidDateKey(obj.lastCheckInDate) ? obj.lastCheckInDate : '';
  const streakDays = Math.max(0, Math.min(10000, Math.floor(Number(obj.streakDays ?? 0) || 0)));
  const totalCheckIns = Math.max(
    0,
    Math.min(100000, Math.floor(Number(obj.totalCheckIns ?? 0) || 0))
  );
  const totalGemsEarned = Math.max(
    0,
    Math.min(100000000, Math.floor(Number(obj.totalGemsEarned ?? 0) || 0))
  );
  const rawRecent = Array.isArray(obj.recentDates) ? obj.recentDates : [];
  const validRecent = Array.from(
    new Set(
      [...rawRecent, ...(lastCheckInDate ? [lastCheckInDate] : [])].filter(isValidDateKey)
    )
  )
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 7);

  return {
    lastCheckInDate,
    streakDays,
    totalCheckIns,
    totalGemsEarned,
    recentDates: validRecent,
  };
}

export function mergeDailyCheckInStates(
  a: DailyCheckInState | undefined,
  b: DailyCheckInState | undefined
): DailyCheckInState {
  const na = normalizeDailyCheckInState(a);
  const nb = normalizeDailyCheckInState(b);
  const lastCheckInDate =
    na.lastCheckInDate >= nb.lastCheckInDate ? na.lastCheckInDate : nb.lastCheckInDate;
  const recentDates = Array.from(new Set([...na.recentDates, ...nb.recentDates]))
    .filter(isValidDateKey)
    .sort((x, y) => y.localeCompare(x))
    .slice(0, 7);
  const streakDays =
    na.lastCheckInDate === nb.lastCheckInDate
      ? Math.max(na.streakDays, nb.streakDays)
      : na.lastCheckInDate > nb.lastCheckInDate
        ? na.streakDays
        : nb.streakDays;

  return {
    lastCheckInDate,
    streakDays,
    totalCheckIns: Math.max(na.totalCheckIns, nb.totalCheckIns),
    totalGemsEarned: Math.max(na.totalGemsEarned, nb.totalGemsEarned),
    recentDates,
  };
}

export function hasCheckedInToday(
  state: DailyCheckInState | undefined,
  todayStr: string = getVietnamDateString()
): boolean {
  const safe = normalizeDailyCheckInState(state);
  if (safe.lastCheckInDate && safe.lastCheckInDate >= todayStr) {
    return true;
  }
  return safe.recentDates.includes(todayStr);
}

export function buildNextDailyCheckInState(
  current: DailyCheckInState | undefined,
  todayStr: string = getVietnamDateString()
): DailyCheckInState {
  const safe = normalizeDailyCheckInState(current);
  if (hasCheckedInToday(safe, todayStr)) {
    return safe;
  }

  const yesterdayStr = getPreviousDateString(todayStr);
  const nextStreak =
    safe.lastCheckInDate === yesterdayStr ? Math.min(10000, safe.streakDays + 1) : 1;

  const nextRecent = Array.from(new Set([todayStr, ...safe.recentDates]))
    .filter(isValidDateKey)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 7);

  return {
    lastCheckInDate: todayStr,
    streakDays: nextStreak,
    totalCheckIns: Math.min(100000, safe.totalCheckIns + 1),
    totalGemsEarned: Math.min(100000000, safe.totalGemsEarned + DAILY_CHECKIN_REWARD_GEMS),
    recentDates: nextRecent,
  };
}

const WEEKDAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export interface DailyCheckInCalendarDay {
  dateStr: string;
  weekdayLabel: string;
  dayNumber: number;
  isToday: boolean;
  checked: boolean;
}

export function getLast7CheckInDays(
  state: DailyCheckInState | undefined,
  todayStr: string = getVietnamDateString()
): DailyCheckInCalendarDay[] {
  const safe = normalizeDailyCheckInState(state);
  const checkedSet = new Set(safe.recentDates);
  if (safe.lastCheckInDate) {
    checkedSet.add(safe.lastCheckInDate);
  }
  const checkedToday = hasCheckedInToday(safe, todayStr);

  const [y, m, d] = todayStr.split('-').map(Number);
  const baseDate = new Date(y, m - 1, d);
  const days: DailyCheckInCalendarDay[] = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(baseDate);
    dt.setDate(baseDate.getDate() - offset);
    const dateStr = getLocalDateString(dt);
    days.push({
      dateStr,
      weekdayLabel: WEEKDAY_SHORT_VI[dt.getDay()] ?? 'T2',
      dayNumber: dt.getDate(),
      isToday: offset === 0,
      checked: offset === 0 ? checkedToday : checkedSet.has(dateStr),
    });
  }

  return days;
}
