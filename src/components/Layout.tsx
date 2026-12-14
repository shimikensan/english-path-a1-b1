import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { TAB_INDICATOR_SPRING, TAB_PANEL_EASE } from './MotionTabTransition';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  BookOpenText,
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Dumbbell,
  Feather,
  Flame,
  Flower2,
  Focus,
  Gamepad2,
  Gem,
  GraduationCap,
  Home,
  Loader2,
  LogOut,
  Maximize2,
  Menu,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  MessageSquareQuote,
  Minimize2,
  Mountain,
  Phone,
  Plane,
  Radar,
  RotateCw,
  Shield,
  ShieldCheck,
  Sprout,
  Swords,
  Trophy,
  UserCircle,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { FocusStudyTimer } from './FocusStudyTimer';
import { LEADERBOARD_GEM_IMPACT_EVENT } from './GemLeaderboardFlight';
import { HudOverlay } from './HudOverlay';
import { PWAInstallButton } from './PWAInstallButton';
import { useApp } from '../context/AppContext';
import { APP_BRAND, PILOT_RANKS } from '../data';
import {
  DAILY_CHECKIN_REWARD_EXP,
  DAILY_CHECKIN_REWARD_GEMS,
  hasCheckedInToday,
} from '../data/dailyCheckIn';
import {
  openDirectMessageInbox,
  subscribeDirectMessageUnreadCount,
} from '../services/directMessageService';
import {
  openMountainClimbLobby,
} from '../services/mountainClimbService';
import {
  openRpsDuelHub,
  subscribeRpsIncomingPendingCount,
} from '../services/rpsService';
import type { AppRoute } from '../types';
import { forceAppUpdateAndReload } from '../utils/appReload';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import { useCockpitAudio } from '../utils/cockpitAudio';
import { toTimestampMillis } from '../utils/helpers';

const HEADER_ONLINE_THRESHOLD_MS = 5 * 60 * 1000;

interface LayoutProps {
  currentRoute: AppRoute;
  activeLessonLevelId?: string;
  onNavigate: (route: AppRoute) => void;
  pageTitle: string;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  onExitFocusMode?: () => void;
  children: React.ReactNode;
}

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MAIN_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Trang chủ', icon: Home },
  { id: 'pilot-hangar', label: 'Phi công 3D', icon: Gem },
  { id: 'roadmap', label: 'Lộ trình học', icon: Compass },
  { id: 'ipa-chart', label: 'Bảng phiên âm IPA', icon: Volume2 },
  { id: 'specialized', label: 'Chuyên ngành', icon: Radar },
  { id: 'toeic', label: 'Tiếng Anh TOEIC', icon: Briefcase },
  { id: 'ielts', label: 'Tiếng Anh IELTS', icon: GraduationCap },
  { id: 'ai-tutor', label: 'Nhắn tin AI', icon: MessageSquare },
  { id: 'english-club', label: 'Câu lạc bộ 3D', icon: Users },
  { id: 'private-clubs', label: 'Club riêng', icon: Shield },
  { id: 'vocabulary', label: 'Từ vựng', icon: BookOpen },
  { id: 'patterns', label: 'Mẫu câu', icon: MessageSquareQuote },
  { id: 'reading', label: 'Bài viết cuộc sống', icon: BookOpenText },
  { id: 'stories', label: 'Học qua truyện', icon: Feather },
  { id: 'games', label: 'Game từ vựng', icon: Gamepad2 },
  { id: 'sunflower-farm', label: 'Nông trại vui vẻ', icon: Sprout },
  { id: 'mountain-climb', label: 'Leo Núi 3D (2P)', icon: Mountain },
  { id: 'eden-garden', label: 'Vườn địa đàng', icon: Flower2 },
  { id: 'practice', label: 'Luyện tập', icon: Dumbbell },
  { id: 'quizzes', label: 'Kiểm tra', icon: ClipboardCheck },
  { id: 'saved', label: 'Từ đã lưu', icon: BookMarked },
  { id: 'progress', label: 'Tiến độ học tập', icon: BarChart3 },
  { id: 'leaderboard', label: 'Bảng xếp hạng', icon: Trophy },
  { id: 'feedback', label: 'Góp ý cải thiện', icon: MessageSquarePlus },
  { id: 'account', label: 'Tài khoản cá nhân', icon: UserCircle },
];

export function Layout({
  currentRoute,
  activeLessonLevelId,
  onNavigate,
  pageTitle,
  focusMode = false,
  onToggleFocusMode,
  onExitFocusMode,
  children,
}: LayoutProps) {
  const {
    profile,
    isAdmin,
    signOutUser,
    gemBreakdown,
    expBreakdown,
    pilotExpLevel,
    hangarState,
    hangarHydrated,
    claimDailyCheckIn,
    pendingMountainInvitesCount,
    pendingEdenInvitesCount,
    leaderboard,
    addToast,
  } = useApp();
  const { audioEnabled, toggleAudio } = useCockpitAudio();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rpsPendingCount, setRpsPendingCount] = useState(0);
  const [dmUnreadCount, setDmUnreadCount] = useState(0);
  const [claimingCheckIn, setClaimingCheckIn] = useState(false);
  const [reloadingApp, setReloadingApp] = useState(false);
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  const [leaderboardImpact, setLeaderboardImpact] = useState<{
    key: number;
    amount: number;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPresenceNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const onlineUsersCount = useMemo(() => {
    let count = 0;
    let countedMe = false;
    const myUid = profile?.uid;

    for (const entry of leaderboard) {
      if (myUid && entry.uid === myUid) {
        countedMe = true;
        count += 1;
        continue;
      }
      const updatedMs = toTimestampMillis(entry.updatedAt);
      const lastLoginMs = toTimestampMillis(entry.lastLoginAt);
      const lastActiveMs =
        updatedMs !== null && lastLoginMs !== null
          ? Math.max(updatedMs, lastLoginMs)
          : updatedMs ?? lastLoginMs;
      if (lastActiveMs !== null && Math.max(0, presenceNowMs - lastActiveMs) <= HEADER_ONLINE_THRESHOLD_MS) {
        count += 1;
      }
    }

    if (myUid && !countedMe) {
      count += 1;
    }
    return count;
  }, [leaderboard, profile?.uid, presenceNowMs]);

  const checkedInToday = hasCheckedInToday(hangarState.dailyCheckIn);

  const handleQuickCheckIn = async () => {
    if (claimingCheckIn || !hangarHydrated || checkedInToday) return;
    setClaimingCheckIn(true);
    try {
      await claimDailyCheckIn();
    } finally {
      setClaimingCheckIn(false);
    }
  };

  const handleAppReload = async () => {
    if (reloadingApp) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      addToast('info', 'Bạn đang ngoại tuyến — vui lòng kết nối mạng để tải phiên bản mới.');
      return;
    }
    setReloadingApp(true);
    try {
      await forceAppUpdateAndReload();
    } finally {
      setReloadingApp(false);
    }
  };

  useEffect(() => subscribeRpsIncomingPendingCount(setRpsPendingCount), []);
  useEffect(() => subscribeDirectMessageUnreadCount(setDmUnreadCount), []);

  useEffect(() => {
    if (focusMode) {
      setMobileMenuOpen(false);
    }
  }, [focusMode]);

  useEffect(() => {
    let resetTimer: number | undefined;
    const handleImpact = (event: Event) => {
      const custom = event as CustomEvent<{ amount?: number; key?: number }>;
      const amount = custom.detail?.amount ?? 0;
      const key = custom.detail?.key ?? Date.now();
      setLeaderboardImpact({ key, amount });
      if (resetTimer !== undefined) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        setLeaderboardImpact(null);
      }, 1500);
    };
    window.addEventListener(LEADERBOARD_GEM_IMPACT_EVENT, handleImpact);
    return () => {
      window.removeEventListener(LEADERBOARD_GEM_IMPACT_EVENT, handleImpact);
      if (resetTimer !== undefined) window.clearTimeout(resetTimer);
    };
  }, []);

  const handleSelectRoute = (route: AppRoute) => {
    if (route === 'mountain-climb' && currentRoute === 'mountain-climb') {
      openMountainClimbLobby();
    }
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = (variant: 'desktop' | 'mobile') => {
    const navIndicatorId = `sidebar-active-nav-${variant}`;
    return (
    <div className="flex flex-col h-full">
      {/* Brand mark */}
      <div className="px-5 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleSelectRoute('dashboard')}
          className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] rounded-lg"
        >
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#FF6B00] to-[#D94E00] text-white flex items-center justify-center shrink-0 ring-1 ring-[#FF8C2E]/50 shadow-[0_0_16px_rgba(255,107,0,0.28)]">
            <Plane className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              {APP_BRAND.shortName}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              A1–C1 & Chuyên ngành
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Đóng thanh điều hướng"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Mobile Quick Cockpit Controls Strip inside Drawer */}
      <div className="lg:hidden px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
          <span>Tiện ích buồng lái</span>
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 tabular-nums normal-case">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {onlineUsersCount} online
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleSelectRoute('pilot-hangar')}
            title={`Kinh nghiệm thực: ${expBreakdown.totalExp.toLocaleString('vi-VN')} Exp · ${pilotExpLevel.titleVi}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300 text-xs font-extrabold tabular-nums"
          >
            <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>
              Lv.{pilotExpLevel.level} · {expBreakdown.totalExp.toLocaleString('vi-VN')} Exp
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectRoute('leaderboard')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <Trophy className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
            <span>BXH</span>
          </button>

          <button
            type="button"
            onClick={toggleAudio}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
              audioEnabled
                ? 'border-[#FF6B00]/45 bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524]'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
            }`}
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 shrink-0" />}
            <span>{audioEnabled ? 'Bíp: Bật' : 'Bíp: Tắt'}</span>
          </button>

          {onToggleFocusMode && (currentRoute === 'dashboard' || currentRoute === 'lesson') && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onToggleFocusMode();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] text-xs font-bold"
            >
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
              <span>Tập trung</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleAppReload()}
            disabled={reloadingApp}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold disabled:opacity-60"
          >
            <RotateCw className={`w-3.5 h-3.5 shrink-0 ${reloadingApp ? 'animate-spin' : ''}`} />
            <span>{reloadingApp ? 'Đang tải...' : 'Cập nhật'}</span>
          </button>

          <PWAInstallButton compact />
        </div>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Điều hướng chính">
        {MAIN_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            currentRoute === item.id ||
            (currentRoute === 'lesson' &&
              ((activeLessonLevelId === 'ESP' && item.id === 'specialized') ||
                (activeLessonLevelId === 'TOEIC' && item.id === 'toeic') ||
                (activeLessonLevelId === 'IELTS' && item.id === 'ielts') ||
                (activeLessonLevelId !== 'ESP' &&
                  activeLessonLevelId !== 'TOEIC' &&
                  activeLessonLevelId !== 'IELTS' &&
                  item.id === 'roadmap')));
          const isLeaderboardItem = item.id === 'leaderboard';
          const isMountainItem = item.id === 'mountain-climb';
          const isEdenItem = item.id === 'eden-garden';
          const isImpacted = isLeaderboardItem && Boolean(leaderboardImpact);
          return (
            <motion.button
              key={item.id}
              type="button"
              data-gem-target={isLeaderboardItem ? 'leaderboard' : undefined}
              onClick={() => handleSelectRoute(item.id)}
              whileTap={{ scale: 0.985 }}
              animate={
                isImpacted
                  ? { scale: [1, 1.045, 0.99, 1.02, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className={`relative w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isImpacted
                  ? 'bg-sky-500/15 dark:bg-sky-400/20 text-sky-700 dark:text-sky-300 font-bold ring-2 ring-sky-400/70 shadow-[0_0_18px_rgba(56,189,248,0.35)]'
                  : active
                    ? 'text-[#D94E00] dark:text-[#FF8524] font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {active && !isImpacted && (
                <motion.span
                  layoutId={navIndicatorId}
                  aria-hidden="true"
                  transition={TAB_INDICATOR_SPRING}
                  className="pointer-events-none absolute inset-0 rounded-lg bg-[#FF6B00]/12 dark:bg-[#FF6B00]/16 ring-1 ring-[#FF6B00]/30"
                />
              )}
              <span className="relative z-10 flex items-center gap-3 min-w-0">
                <motion.span
                  animate={
                    isImpacted
                      ? { rotate: [0, -14, 14, -8, 0], scale: [1, 1.28, 1] }
                      : { rotate: 0, scale: 1 }
                  }
                  transition={{ duration: 0.55 }}
                  className="inline-flex shrink-0"
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors duration-200 ${
                      isImpacted
                        ? 'text-amber-500 dark:text-amber-300'
                        : active
                          ? 'text-[#FF6B00] dark:text-[#FF8524]'
                          : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </motion.span>
                <span className="truncate">{item.label}</span>
              </span>
              {isImpacted && leaderboardImpact && leaderboardImpact.amount > 0 ? (
                <span className="relative z-10 text-[11px] font-extrabold text-sky-600 dark:text-sky-300 tabular-nums shrink-0">
                  +{leaderboardImpact.amount}
                </span>
              ) : isLeaderboardItem && rpsPendingCount > 0 ? (
                <span
                  title={`Có ${rpsPendingCount} lời mời thách đấu Oẳn Tù Tì đang chờ`}
                  className="relative z-10 min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF6B00] text-white text-[11px] font-extrabold inline-flex items-center justify-center tabular-nums shadow-[0_0_10px_rgba(255,107,0,0.45)] shrink-0"
                >
                  {rpsPendingCount > 99 ? '99+' : rpsPendingCount}
                </span>
              ) : isMountainItem && pendingMountainInvitesCount > 0 ? (
                <span
                  title={`Có ${pendingMountainInvitesCount} lời mời Leo Núi 3D đang chờ`}
                  className="relative z-10 min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold inline-flex items-center justify-center tabular-nums shrink-0"
                >
                  {pendingMountainInvitesCount > 99 ? '99+' : pendingMountainInvitesCount}
                </span>
              ) : isEdenItem && pendingEdenInvitesCount > 0 ? (
                <span
                  title={`Có ${pendingEdenInvitesCount} lời mời Vườn địa đàng đang chờ`}
                  className="relative z-10 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-extrabold inline-flex items-center justify-center tabular-nums shrink-0"
                >
                  {pendingEdenInvitesCount > 99 ? '99+' : pendingEdenInvitesCount}
                </span>
              ) : null}
            </motion.button>
          );
        })}

        {/* Software Author Card directly below "Tài khoản cá nhân" */}
        <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80 p-3 space-y-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#D94E00] dark:text-[#FF8524]">
              Tác giả phần mềm
            </div>
            <div className="flex items-start gap-2.5">
              <img
                src="/assets/aistudio/Capture_73767794.JPG"
                alt="Đại úy Nguyễn Văn Biên"
                className="w-12 h-14 rounded-lg object-cover object-top border border-slate-200 dark:border-slate-700 shrink-0 shadow-xs bg-white"
              />
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  Đại úy Nguyễn Văn Biên
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  Đội Tham mưu Tổng hợp
                  <br />
                  Phòng Kỹ Thuật bảo vệ
                  <br />
                  Bộ Tư lệnh Cảnh vệ
                </p>
              </div>
            </div>
            <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-700/70 flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <Phone className="w-3.5 h-3.5 text-[#FF6B00] dark:text-[#FF8524] shrink-0" />
              <span className="text-slate-500 dark:text-slate-400">SĐT/Zalo:</span>
              <a
                href="https://zalo.me/0349007041"
                target="_blank"
                rel="noopener noreferrer"
                title="Nhắn Zalo trực tiếp với tác giả"
                className="font-semibold text-slate-900 dark:text-white hover:text-[#D94E00] dark:hover:text-[#FF8524] tabular-nums transition-colors inline-flex items-center gap-1"
              >
                0349007041
              </a>
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => handleSelectRoute('admin')}
              className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                currentRoute === 'admin'
                  ? 'text-[#D94E00] dark:text-[#FF8524] font-semibold'
                  : 'text-amber-700 dark:text-[#FF8524] hover:bg-[#FF6B00]/10'
              }`}
            >
              {currentRoute === 'admin' && (
                <motion.span
                  layoutId={navIndicatorId}
                  aria-hidden="true"
                  transition={TAB_INDICATOR_SPRING}
                  className="pointer-events-none absolute inset-0 rounded-lg bg-[#FF6B00]/15 dark:bg-[#FF6B00]/18 ring-1 ring-[#FF6B00]/40"
                />
              )}
              <ShieldCheck className="relative z-10 w-4 h-4 shrink-0" />
              <span className="relative z-10 truncate">Quản trị Admin</span>
            </motion.button>
          </div>
        )}
      </nav>

      {/* Bottom learner summary + sign out */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <button
          type="button"
          onClick={() => handleSelectRoute('account')}
          title="Xem tài khoản & đổi ảnh đại diện"
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 border border-[#FF6B00]/40 bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center text-xs font-extrabold">
            {sanitizeAvatarUrl(profile?.avatarUrl) ? (
              <img
                src={sanitizeAvatarUrl(profile?.avatarUrl)}
                alt={profile?.fullName || 'Ảnh đại diện'}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>
                {(profile?.fullName || 'P')
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')
                  .toUpperCase() || 'P'}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {profile?.fullName || 'Phi công tập sự'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {PILOT_RANKS[profile?.currentLevel || 'A1']?.rankVi || 'Học viên Phi công'} · CEFR{' '}
              {profile?.currentLevel || 'A1'}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => void signOutUser()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Đăng xuất
        </button>
        <p className="text-[11px] text-center text-slate-400 dark:text-slate-500">
          {APP_BRAND.copyright}
        </p>
      </div>
    </div>
  );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar (hidden in Focus Mode) */}
      {!focusMode && (
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30">
          {renderSidebarContent('desktop')}
        </aside>
      )}

      {/* Mobile Drawer (hidden in Focus Mode) */}
      <AnimatePresence>
        {!focusMode && mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: TAB_PANEL_EASE }}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
              className="relative w-72 max-w-[82vw] bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 z-50"
            >
              {renderSidebarContent('mobile')}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Wrapper */}
      <div className={`flex-1 flex flex-col min-w-0 ${focusMode ? '' : 'lg:pl-64'}`}>
        {/* Top Bar: Minimal Focus Header vs Standard Workspace Header */}
        {focusMode ? (
          <header className="sticky top-0 z-20 h-14 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-[#FF6B00]/30 px-2.5 sm:px-6 lg:px-10 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <Focus className="w-4 h-4 text-[#FF6B00] dark:text-[#FF8524] shrink-0" />
              <span className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] whitespace-nowrap shrink-0">
                Focus
                <span className="hidden sm:inline"> Mode</span>
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate hidden sm:block">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {dmUnreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => openDirectMessageInbox()}
                  title={`Bạn có ${dmUnreadCount} cuộc trò chuyện có tin nhắn mới`}
                  aria-label={`Mở hộp thư tin nhắn (${dmUnreadCount} tin chưa đọc)`}
                  className="relative inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 text-xs font-extrabold transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                    {dmUnreadCount > 99 ? '99+' : dmUnreadCount}
                  </span>
                </button>
              )}
              {rpsPendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => openRpsDuelHub()}
                  title={`Bạn có ${rpsPendingCount} lời mời thách đấu Oẳn Tù Tì đang chờ`}
                  aria-label={`Mở hộp kèo Oẳn Tù Tì (${rpsPendingCount} lời mời mới)`}
                  className="relative inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/25 text-xs font-extrabold transition-colors cursor-pointer"
                >
                  <Swords className="w-3.5 h-3.5 shrink-0" />
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                    {rpsPendingCount > 99 ? '99+' : rpsPendingCount}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleAudio}
                title={audioEnabled ? 'Tắt tiếng bíp buồng lái' : 'Bật tiếng bíp buồng lái'}
                className={`p-2 rounded-lg border text-xs font-semibold transition-colors ${
                  audioEnabled
                    ? 'border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524]'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                aria-label={audioEnabled ? 'Tắt âm thanh phản hồi buồng lái' : 'Bật âm thanh phản hồi buồng lái'}
                aria-pressed={audioEnabled}
              >
                {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => void handleAppReload()}
                disabled={reloadingApp}
                title="Tải lại ứng dụng & cập nhật phiên bản mới"
                aria-label="Tải lại để cập nhật phiên bản mới"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RotateCw className={`w-3.5 h-3.5 shrink-0 ${reloadingApp ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{reloadingApp ? 'Đang tải...' : 'Reload'}</span>
              </button>

              {onExitFocusMode && (
                <button
                  type="button"
                  onClick={onExitFocusMode}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Thoát</span>
                  <span className="hidden sm:inline">tập trung</span>
                </button>
              )}
            </div>
          </header>
        ) : (
          <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden shrink-0 w-10 h-10 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
                aria-label="Mở menu điều hướng"
              >
                <Menu className="w-5 h-5" />
              </button>
              <AnimatePresence mode="wait" initial={false}>
                <motion.h1
                  key={pageTitle}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: TAB_PANEL_EASE }}
                  className="text-[13px] sm:text-base lg:text-lg font-bold text-slate-900 dark:text-white truncate"
                >
                  {pageTitle}
                </motion.h1>
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleQuickCheckIn()}
                disabled={!hangarHydrated || claimingCheckIn || checkedInToday}
                title={
                  checkedInToday
                    ? `Bạn đã điểm danh hôm nay (+${DAILY_CHECKIN_REWARD_GEMS} Ngọc & +${DAILY_CHECKIN_REWARD_EXP} Exp). Quay lại vào ngày mai nhé!`
                    : `Điểm danh mỗi ngày để nhận ngay +${DAILY_CHECKIN_REWARD_GEMS} Ngọc & +${DAILY_CHECKIN_REWARD_EXP} Exp`
                }
                aria-label={
                  checkedInToday
                    ? 'Đã điểm danh hôm nay'
                    : `Điểm danh hôm nay nhận ${DAILY_CHECKIN_REWARD_GEMS} Ngọc và ${DAILY_CHECKIN_REWARD_EXP} Exp`
                }
                className={`relative items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border text-[11px] sm:text-xs font-extrabold transition-colors whitespace-nowrap ${
                  checkedInToday
                    ? 'hidden sm:inline-flex border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 cursor-default'
                    : 'inline-flex border-amber-500/60 bg-gradient-to-r from-[#FF6B00] to-amber-500 text-white hover:from-[#FF7A1A] hover:to-amber-400 shadow-[0_0_14px_rgba(255,107,0,0.3)] cursor-pointer disabled:opacity-60'
                }`}
              >
                {claimingCheckIn ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : checkedInToday ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden lg:inline">
                  {checkedInToday
                    ? 'Đã điểm danh'
                    : `Điểm danh +${DAILY_CHECKIN_REWARD_GEMS}`}
                </span>
                <span className="lg:hidden">
                  {checkedInToday ? 'Đã điểm' : `+${DAILY_CHECKIN_REWARD_GEMS}`}
                </span>
                {!checkedInToday && hangarHydrated && (
                  <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 pointer-events-none">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-80" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-200 ring-1 ring-[#FF6B00]" />
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectRoute('leaderboard')}
                title={`${onlineUsersCount} học viên đang online — nhấn để xem trên Bảng xếp hạng`}
                aria-label={`${onlineUsersCount} người đang online`}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span>{onlineUsersCount}</span>
                <span className="hidden xl:inline font-semibold">đang online</span>
                <span className="hidden sm:inline xl:hidden font-semibold">online</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectRoute('leaderboard')}
                title="Mở Bảng xếp hạng học viên"
                aria-label="Mở Bảng xếp hạng"
                aria-current={currentRoute === 'leaderboard' ? 'page' : undefined}
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  currentRoute === 'leaderboard'
                    ? 'border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF9B42] shadow-[0_0_14px_rgba(255,107,0,0.2)]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#FF6B00]/45 hover:text-[#D94E00] dark:hover:text-[#FF8524] hover:bg-[#FF6B00]/5'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline font-semibold">Bảng xếp hạng</span>
                <span className="hidden sm:inline xl:hidden font-semibold">BXH</span>
              </button>

              <button
                type="button"
                onClick={() => openDirectMessageInbox()}
                title={
                  dmUnreadCount > 0
                    ? `Bạn có ${dmUnreadCount} cuộc trò chuyện có tin nhắn chưa đọc`
                    : 'Mở Hộp thư tin nhắn với bạn học trên Bảng xếp hạng'
                }
                aria-label={
                  dmUnreadCount > 0
                    ? `Hộp thư tin nhắn: ${dmUnreadCount} chưa đọc`
                    : 'Mở hộp thư tin nhắn'
                }
                className={`relative inline-flex items-center justify-center gap-1 sm:gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-lg border text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  dmUnreadCount > 0
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 shadow-[0_0_14px_rgba(14,165,233,0.22)]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-500/45 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-500/5'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline font-semibold">Tin nhắn</span>
                {dmUnreadCount > 0 && (
                  <span className="relative inline-flex items-center justify-center min-w-[18px] sm:min-w-[20px] h-[18px] sm:h-5 px-1 sm:px-1.5 rounded-full bg-rose-600 text-white text-[10px] sm:text-[11px] font-extrabold tabular-nums shadow-xs">
                    <span className="absolute -inset-0.5 rounded-full bg-rose-500/60 animate-ping pointer-events-none" />
                    <span className="relative">
                      {dmUnreadCount > 99 ? '99+' : dmUnreadCount}
                    </span>
                  </span>
                )}
              </button>

              <motion.button
                type="button"
                onClick={() => openRpsDuelHub()}
                title={
                  rpsPendingCount > 0
                    ? `Bạn có ${rpsPendingCount} lời mời thách đấu Oẳn Tù Tì đang chờ — nhấn để mở hộp kèo`
                    : 'Mở hộp kèo & lịch sử đấu Oẳn Tù Tì cược Ngọc'
                }
                aria-label={
                  rpsPendingCount > 0
                    ? `Hộp kèo Oẳn Tù Tì: ${rpsPendingCount} lời mời đang chờ`
                    : 'Mở hộp kèo Oẳn Tù Tì'
                }
                animate={rpsPendingCount > 0 ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className={`relative inline-flex items-center justify-center gap-1 sm:gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-lg border text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  rpsPendingCount > 0
                    ? 'border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF9B42] hover:bg-[#FF6B00]/25 shadow-[0_0_14px_rgba(255,107,0,0.22)]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#FF6B00]/45 hover:text-[#D94E00] dark:hover:text-[#FF8524] hover:bg-[#FF6B00]/5'
                }`}
              >
                <Swords className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline font-semibold">Oẳn Tù Tì</span>
                {rpsPendingCount > 0 && (
                  <span className="relative inline-flex items-center justify-center min-w-[18px] sm:min-w-[20px] h-[18px] sm:h-5 px-1 sm:px-1.5 rounded-full bg-rose-600 text-white text-[10px] sm:text-[11px] font-extrabold tabular-nums shadow-xs">
                    <span className="absolute -inset-0.5 rounded-full bg-rose-500/60 animate-ping pointer-events-none" />
                    <span className="relative">
                      {rpsPendingCount > 99 ? '99+' : rpsPendingCount}
                    </span>
                  </span>
                )}
              </motion.button>

              <motion.button
                type="button"
                onClick={() => handleSelectRoute('pilot-hangar')}
                title="Mở Hangar Phi công 3D & Đổi Ngọc lấy trang bị"
                animate={
                  leaderboardImpact
                    ? { scale: [1, 1.12, 1] }
                    : { scale: 1 }
                }
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/15 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors whitespace-nowrap cursor-pointer"
              >
                <Gem className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400 shrink-0" />
                <span>{gemBreakdown.availableGems.toLocaleString('vi-VN')}</span>
                <span className="hidden xl:inline font-semibold">Ngọc</span>
              </motion.button>

              <button
                type="button"
                onClick={() => handleSelectRoute('pilot-hangar')}
                title={`Điểm kinh nghiệm (Exp): ${expBreakdown.totalExp.toLocaleString('vi-VN')} · Cấp ${pilotExpLevel.level} (${pilotExpLevel.titleVi}) — Chỉ tính tương tác học tập thực, không tính thời gian treo máy`}
                aria-label={`Kinh nghiệm cấp ${pilotExpLevel.level}: ${expBreakdown.totalExp} Exp`}
                className="hidden md:inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors whitespace-nowrap cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                <span>Lv.{pilotExpLevel.level}</span>
                <span className="text-amber-500/60" aria-hidden="true">·</span>
                <span>{expBreakdown.totalExp.toLocaleString('vi-VN')}</span>
                <span className="hidden xl:inline font-semibold">Exp</span>
              </button>

              <div className="hidden 2xl:flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums mr-1">
                <Flame className="w-4 h-4 text-[#FF6B00] dark:text-[#FF8524]" />
                <span>{profile?.streakDays ?? 1} ngày bay</span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-[#D94E00] dark:text-[#FF8524]">
                  {PILOT_RANKS[profile?.currentLevel || 'A1']?.rankVi || 'Học viên Phi công'} ({profile?.currentLevel || 'A1'})
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 sm:gap-2">
                <PWAInstallButton />

                <button
                  type="button"
                  onClick={() => void handleAppReload()}
                  disabled={reloadingApp}
                  title="Tải lại ứng dụng & cập nhật phiên bản mới nhất"
                  aria-label="Tải lại để cập nhật phiên bản mới"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <RotateCw className={`w-3.5 h-3.5 shrink-0 ${reloadingApp ? 'animate-spin' : ''}`} />
                  <span className="hidden md:inline">{reloadingApp ? 'Đang tải...' : 'Reload'}</span>
                </button>

                {onToggleFocusMode && (currentRoute === 'dashboard' || currentRoute === 'lesson') && (
                  <button
                    type="button"
                    onClick={onToggleFocusMode}
                    title="Bật chế độ Focus Mode (ẩn thanh điều hướng và mở bài học hiện tại toàn màn hình)"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/15 text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden xl:inline">Focus Mode</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleAudio}
                  title={
                    audioEnabled
                      ? 'Đang bật tiếng bíp buồng lái (nhấn để tắt)'
                      : 'Đang tắt tiếng bíp buồng lái (nhấn để bật)'
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                    audioEnabled
                      ? 'border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/15'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  aria-label={audioEnabled ? 'Tắt âm thanh phản hồi buồng lái' : 'Bật âm thanh phản hồi buồng lái'}
                  aria-pressed={audioEnabled}
                >
                  {audioEnabled ? (
                    <>
                      <Volume2 className="w-4 h-4 text-[#FF6B00] dark:text-[#FF8524] shrink-0" />
                      <span className="hidden xl:inline">Bíp buồng lái</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4 shrink-0" />
                      <span className="hidden xl:inline">Tắt bíp</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </header>
        )}

        {/* Subtle Cockpit Heads-Up Display (HUD) Overlay */}
        <HudOverlay variant="workspace" />

        {/* Main Workspace Canvas */}
        <main
          className={`relative z-10 flex-1 w-full mx-auto px-3 sm:px-6 lg:px-8 ${
            focusMode ? 'max-w-5xl pt-4 sm:pt-8 pb-24' : 'max-w-7xl py-4 pb-24 sm:py-8'
          }`}
        >
          {children}
        </main>

        {focusMode && (
          <FocusStudyTimer dailyGoalMinutes={profile?.dailyGoalMinutes ?? 20} />
        )}

        {!focusMode && (
          <footer className="relative z-10 border-t border-slate-200/80 dark:border-slate-800/80 py-4 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {APP_BRAND.fullName} · {APP_BRAND.tagline}
              </span>
              <span className="font-mono">{APP_BRAND.copyright}</span>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
