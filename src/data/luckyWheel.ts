import type { LuckyWheelState } from '../types';
import { getVietnamDateString } from '../utils/helpers';

export type LuckyWheelSegmentTier = 'jackpot' | 'big_gem' | 'gem' | 'extra_spin' | 'miss';

export interface LuckyWheelSegment {
  id: string;
  label: string;
  shortTop: string;
  shortBottom: string;
  gems: number;
  extraSpins: number;
  tier: LuckyWheelSegmentTier;
  weight: number;
  colorStart: string;
  colorEnd: string;
  accentColor: string;
  textColor: string;
  celebrationTitle: string;
  celebrationMessage: string;
}

/**
 * Exactly 10 segments (36 degrees each), covering:
 * - 7 Gem tiers spanning 100 Ngọc -> 1.000 Ngọc (100, 200, 300, 400, 500, 750, 1.000)
 * - "Chúc may mắn lần sau"
 * - "Bạn được quay thêm 2 lượt"
 * - "Bạn được quay thêm 3 lượt"
 */
export const LUCKY_WHEEL_SEGMENTS: LuckyWheelSegment[] = [
  {
    id: 'gems_1000',
    label: '1.000 Ngọc',
    shortTop: '1.000',
    shortBottom: 'NGỌC',
    gems: 1000,
    extraSpins: 0,
    tier: 'jackpot',
    weight: 4,
    colorStart: '#F59E0B',
    colorEnd: '#B45309',
    accentColor: '#FEF3C7',
    textColor: '#FFFFFF',
    celebrationTitle: 'NỔ HŨ SIÊU CẤP! +1.000 NGỌC',
    celebrationMessage:
      'Tuyệt đỉnh Phi công! Bạn vừa trúng giải thưởng lớn nhất 1.000 Ngọc kiến thức — sẵn sàng mở khóa máy bay hạng nặng trong Hangar 3D!',
  },
  {
    id: 'gems_100',
    label: '100 Ngọc',
    shortTop: '100',
    shortBottom: 'NGỌC',
    gems: 100,
    extraSpins: 0,
    tier: 'gem',
    weight: 18,
    colorStart: '#0284C7',
    colorEnd: '#0369A1',
    accentColor: '#E0F2FE',
    textColor: '#FFFFFF',
    celebrationTitle: 'Chúc mừng! +100 Ngọc',
    celebrationMessage:
      'Khởi đầu ngày học đầy năng lượng! 100 Ngọc kiến thức đã được cộng thẳng vào kho của bạn.',
  },
  {
    id: 'extra_2',
    label: 'Thêm 2 lượt quay',
    shortTop: '+2 LƯỢT',
    shortBottom: 'QUAY THÊM',
    gems: 0,
    extraSpins: 2,
    tier: 'extra_spin',
    weight: 11,
    colorStart: '#10B981',
    colorEnd: '#047857',
    accentColor: '#D1FAE5',
    textColor: '#FFFFFF',
    celebrationTitle: 'Tuyệt vời! Bạn được quay thêm 2 lượt',
    celebrationMessage:
      'Vận may đang mỉm cười! 2 lượt quay miễn phí đã được cộng ngay để bạn tiếp tục săn 1.000 Ngọc.',
  },
  {
    id: 'gems_300',
    label: '300 Ngọc',
    shortTop: '300',
    shortBottom: 'NGỌC',
    gems: 300,
    extraSpins: 0,
    tier: 'gem',
    weight: 13,
    colorStart: '#4F46E5',
    colorEnd: '#3730A3',
    accentColor: '#E0E7FF',
    textColor: '#FFFFFF',
    celebrationTitle: 'Chúc mừng! +300 Ngọc',
    celebrationMessage:
      'Quá ấn tượng! 300 Ngọc kiến thức đã vào tài khoản — tiến gần hơn tới trang bị và phi đội 3D yêu thích.',
  },
  {
    id: 'try_again',
    label: 'Chúc may mắn lần sau',
    shortTop: 'MAY MẮN',
    shortBottom: 'LẦN SAU',
    gems: 0,
    extraSpins: 0,
    tier: 'miss',
    weight: 13,
    colorStart: '#475569',
    colorEnd: '#1E293B',
    accentColor: '#CBD5E1',
    textColor: '#F8FAFC',
    celebrationTitle: 'Chúc may mắn lần sau!',
    celebrationMessage:
      'Đừng buồn nhé Phi công! Ngày mai quay lại học bạn lại có 1 lượt quay miễn phí mới — và học bài hôm nay vẫn nhận Ngọc đều tay!',
  },
  {
    id: 'gems_500',
    label: '500 Ngọc',
    shortTop: '500',
    shortBottom: 'NGỌC',
    gems: 500,
    extraSpins: 0,
    tier: 'big_gem',
    weight: 9,
    colorStart: '#7C3AED',
    colorEnd: '#5B21B6',
    accentColor: '#EDE9FE',
    textColor: '#FFFFFF',
    celebrationTitle: 'Giải lớn! +500 Ngọc',
    celebrationMessage:
      'Xuất sắc! 500 Ngọc kiến thức đã được nạp vào kho và tự động cập nhật trên Bảng xếp hạng Phi công.',
  },
  {
    id: 'gems_200',
    label: '200 Ngọc',
    shortTop: '200',
    shortBottom: 'NGỌC',
    gems: 200,
    extraSpins: 0,
    tier: 'gem',
    weight: 15,
    colorStart: '#0D9488',
    colorEnd: '#0F766E',
    accentColor: '#CCFBF1',
    textColor: '#FFFFFF',
    celebrationTitle: 'Chúc mừng! +200 Ngọc',
    celebrationMessage:
      'Nhẹ nhàng bỏ túi 200 Ngọc kiến thức! Chúc bạn có buổi học tiếng Anh thật hiệu quả hôm nay.',
  },
  {
    id: 'extra_3',
    label: 'Thêm 3 lượt quay',
    shortTop: '+3 LƯỢT',
    shortBottom: 'QUAY THÊM',
    gems: 0,
    extraSpins: 3,
    tier: 'extra_spin',
    weight: 6,
    colorStart: '#F97316',
    colorEnd: '#C2410C',
    accentColor: '#FFEDD5',
    textColor: '#FFFFFF',
    celebrationTitle: 'Cực đỉnh! Bạn được quay thêm 3 lượt',
    celebrationMessage:
      'Combo bùng nổ! 3 lượt quay miễn phí vừa được nạp tức thì — hãy quay tiếp để rinh mưa Ngọc về Hangar!',
  },
  {
    id: 'gems_750',
    label: '750 Ngọc',
    shortTop: '750',
    shortBottom: 'NGỌC',
    gems: 750,
    extraSpins: 0,
    tier: 'big_gem',
    weight: 4,
    colorStart: '#E11D48',
    colorEnd: '#9F1239',
    accentColor: '#FFE4E6',
    textColor: '#FFFFFF',
    celebrationTitle: 'Giải thưởng khủng! +750 Ngọc',
    celebrationMessage:
      'Cú hạ cánh hoàn hảo! 750 Ngọc kiến thức đã thuộc về bạn — một bước nhảy vọt trên Bảng vàng Phi công!',
  },
  {
    id: 'gems_400',
    label: '400 Ngọc',
    shortTop: '400',
    shortBottom: 'NGỌC',
    gems: 400,
    extraSpins: 0,
    tier: 'gem',
    weight: 7,
    colorStart: '#2563EB',
    colorEnd: '#1D4ED8',
    accentColor: '#DBEAFE',
    textColor: '#FFFFFF',
    celebrationTitle: 'Chúc mừng! +400 Ngọc',
    celebrationMessage:
      'Rất mát tay! 400 Ngọc kiến thức vừa được cộng thẳng vào tài khoản học tập của bạn.',
  },
];

export const LUCKY_WHEEL_SEGMENT_COUNT = LUCKY_WHEEL_SEGMENTS.length; // 10
export const LUCKY_WHEEL_SLICE_DEG = 360 / LUCKY_WHEEL_SEGMENT_COUNT; // 36°
export const LUCKY_WHEEL_EXTRA_SPIN_COST_GEMS = 300;
export const LUCKY_WHEEL_SPIN_EXP = 10;

export function pickWeightedWheelSegment(): { segment: LuckyWheelSegment; index: number } {
  const totalWeight = LUCKY_WHEEL_SEGMENTS.reduce((sum, s) => sum + s.weight, 0);
  let cursor = Math.random() * totalWeight;
  for (let i = 0; i < LUCKY_WHEEL_SEGMENTS.length; i++) {
    cursor -= LUCKY_WHEEL_SEGMENTS[i].weight;
    if (cursor <= 0) {
      return { segment: LUCKY_WHEEL_SEGMENTS[i], index: i };
    }
  }
  return { segment: LUCKY_WHEEL_SEGMENTS[1], index: 1 };
}

export interface LuckyWheelAvailability {
  todayKey: string;
  hasDailyFreeSpin: boolean;
  extraSpins: number;
  totalAvailableSpins: number;
}

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function getLuckyWheelAvailability(
  state: LuckyWheelState | undefined,
  now = new Date()
): LuckyWheelAvailability {
  const todayKey = getVietnamDateString(now);
  const rawLastDate = typeof state?.lastDailySpinDate === 'string' ? state.lastDailySpinDate.trim() : '';
  const safeLastDate = DATE_KEY_PATTERN.test(rawLastDate) ? rawLastDate : '';
  const hasDailyFreeSpin = !safeLastDate || safeLastDate < todayKey;
  const extraSpins = Math.max(0, Math.floor(Number(state?.extraSpins ?? 0) || 0));
  return {
    todayKey,
    hasDailyFreeSpin,
    extraSpins,
    totalAvailableSpins: (hasDailyFreeSpin ? 1 : 0) + extraSpins,
  };
}

export function getTimeUntilNextDaySpinVi(now = new Date()): string {
  const vnOffsetMs = 7 * 60 * 60 * 1000;
  const msPerDay = 24 * 60 * 60 * 1000;
  const vnNowMs = now.getTime() + vnOffsetMs;
  const msIntoDay = ((vnNowMs % msPerDay) + msPerDay) % msPerDay;
  const diffMs = Math.max(0, msPerDay - msIntoDay);
  const totalMinutes = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes} phút`;
  if (minutes === 0) return `${hours} giờ`;
  return `${hours} giờ ${minutes} phút`;
}
