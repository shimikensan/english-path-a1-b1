import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { TAB_INDICATOR_SPRING, TAB_PANEL_EASE } from './MotionTabTransition';
import {
  Baby,
  BarChart3,
  BookMarked,
  BookOpen,
  BookOpenText,
  Briefcase,
  CalendarCheck2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Compass,
  Dices,
  Dumbbell,
  Feather,
  Flame,
  Flower2,
  Focus,
  Gamepad2,
  Gem,
  GraduationCap,
  Grid3X3,
  Headphones,
  Home,
  ListChecks,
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
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Phone,
  Plane,
  Radar,
  RotateCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Sprout,
  Swords,
  Trophy,
  UserCircle,
  Users,
  Volume2,
  VolumeX,
  Wand2,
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
import {
  openCaroDuelHub,
  subscribeCaroIncomingPendingCount,
} from '../services/caroService';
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
  keywords?: string;
}

type NavGroupId = 'ai-suite' | 'courses' | 'library' | 'games' | 'community' | 'personal';

interface NavGroup {
  id: NavGroupId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
}

const PINNED_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Trang chủ', icon: Home, keywords: 'home dashboard tong quan' },
];

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'ai-suite',
    label: 'Phòng luyện AI',
    icon: Sparkles,
    items: [
      {
        id: 'ai-tutor',
        label: 'Hội thoại & Nói AI',
        icon: MessageSquare,
        keywords: 'ai tutor tro ly chat hoi dap noi speaking luyen noi thi thu ielts voice',
      },
      {
        id: 'ai-writing',
        label: 'Chấm bài viết AI',
        icon: PenTool,
        keywords: 'ai writing cham bai viet sua loi ielts toeic email luan van',
      },
      {
        id: 'ai-story',
        label: 'Truyện AI từ yếu',
        icon: Wand2,
        keywords: 'ai story adaptive truyen sang tao tu hay quen tu yeu bai tap dien tu',
      },
      {
        id: 'ai-listening',
        label: 'Nghe & Chép AI',
        icon: Headphones,
        keywords: 'ai listening dictation luyen nghe chep chinh ta noi am giong ai studio ielts toeic',
      },
      {
        id: 'ai-visual',
        label: 'Học qua Ảnh AI',
        icon: Camera,
        keywords: 'ai visual snap hinh anh chup anh mo ta anh toeic speaking ielts picture description',
      },
      {
        id: 'ai-vocab-quiz',
        label: 'AI Tạo đề Từ vựng',
        icon: ListChecks,
        keywords: 'ai quiz tao de trac nghiem tu vung chu de bat ky speed test topic',
      },
    ],
  },
  {
    id: 'courses',
    label: 'Chương trình học',
    icon: Compass,
    items: [
      { id: 'roadmap', label: 'Lộ trình học', icon: Compass, keywords: 'cefr a1 a2 b1 b2 c1 bai hoc' },
      {
        id: 'junior-pilot',
        label: 'Tiếng Anh Phi Công Nhí',
        icon: Baby,
        keywords: 'tre em phi cong nhi kids 3d do choi sticker bang xep hang rieng be hoc tieng anh',
      },
      { id: 'ipa-chart', label: 'Bảng phiên âm IPA', icon: Volume2, keywords: 'phat am ipa 44 am' },
      { id: 'specialized', label: 'Chuyên ngành', icon: Radar, keywords: 'esp nghe nghiep chuyen nganh' },
      { id: 'toeic', label: 'Tiếng Anh TOEIC', icon: Briefcase, keywords: 'luyen thi toeic' },
      { id: 'ielts', label: 'Tiếng Anh IELTS', icon: GraduationCap, keywords: 'luyen thi ielts' },
    ],
  },
  {
    id: 'library',
    label: 'Học liệu & Luyện tập',
    icon: BookOpen,
    items: [
      { id: 'vocabulary', label: 'Từ vựng', icon: BookOpen, keywords: 'tu vung flashcard vocab' },
      { id: 'patterns', label: 'Mẫu câu', icon: MessageSquareQuote, keywords: 'giao tiep mau cau' },
      {
        id: 'dialogues',
        label: 'Hội thoại hình ảnh',
        icon: MessageCircle,
        keywords: 'hoi thoai hinh anh chu de giao tiep best friends coffee airport interview prep',
      },
      { id: 'reading', label: 'Bài viết cuộc sống', icon: BookOpenText, keywords: 'doc hieu song ngu reading' },
      { id: 'stories', label: 'Học qua truyện', icon: Feather, keywords: 'truyen song ngu story' },
      { id: 'practice', label: 'Luyện tập', icon: Dumbbell, keywords: 'on tap practice' },
      { id: 'quizzes', label: 'Kiểm tra', icon: ClipboardCheck, keywords: 'trac nghiem quiz de thi' },
      { id: 'saved', label: 'Từ đã lưu', icon: BookMarked, keywords: 'so tay tu da luu' },
    ],
  },
  {
    id: 'games',
    label: 'Trò chơi & Giải trí',
    icon: Gamepad2,
    items: [
      { id: 'games', label: 'Game từ vựng', icon: Gamepad2, keywords: 'tro choi khu vui choi' },
      { id: 'aviation-adventure', label: 'Phiêu lưu Hàng không 3D', icon: Plane, keywords: 'aviation 3d flight map san bay luyen go word rain speed typing boss pilot' },
      { id: 'dice-quiz', label: 'Lắc Xúc Xắc 3D', icon: Dices, keywords: 'xuc xac 3d dice cuoc ngoc a1 a2 b1 b2 c1' },
      { id: 'sunflower-farm', label: 'Nông trại vui vẻ', icon: Sprout, keywords: 'nong trai trong hoa thu hoach' },
      { id: 'mountain-climb', label: 'Leo Núi 3D (2P)', icon: Mountain, keywords: 'leo nui 3d 2 nguoi' },
      { id: 'eden-garden', label: 'Vườn địa đàng', icon: Flower2, keywords: 'vuon dia dang 3d hai hoa' },
    ],
  },
  {
    id: 'community',
    label: 'Cộng đồng & 3D',
    icon: Users,
    items: [
      { id: 'pilot-hangar', label: 'Phi công 3D', icon: Gem, keywords: 'hangar 3d ngoc trang bi' },
      { id: 'english-club', label: 'Câu lạc bộ 3D', icon: Users, keywords: 'clb 3d phong giao luu' },
      { id: 'private-clubs', label: 'Club riêng', icon: Shield, keywords: 'nhom rieng nhom hoc vinh danh' },
      { id: 'leaderboard', label: 'Bảng xếp hạng', icon: Trophy, keywords: 'bxh top hang oan tu ti' },
    ],
  },
  {
    id: 'personal',
    label: 'Tiến độ & Cá nhân',
    icon: BarChart3,
    items: [
      { id: 'progress', label: 'Tiến độ học tập', icon: BarChart3, keywords: 'bieu do exp bao cao chung chi cefr' },
      { id: 'account', label: 'Tài khoản cá nhân', icon: UserCircle, keywords: 'ho so mat khau anh dai dien chung chi' },
      { id: 'feedback', label: 'Góp ý cải thiện', icon: MessageSquarePlus, keywords: 'phan hoi ho tro gop y' },
    ],
  },
];

const SIDEBAR_COLLAPSED_KEY = 'pilot_sidebar_collapsed_v1';
const SIDEBAR_OPEN_GROUP_KEY = 'pilot_sidebar_open_group_v1';

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function getEffectiveNavRoute(currentRoute: AppRoute, activeLessonLevelId?: string): AppRoute {
  if (currentRoute !== 'lesson') return currentRoute;
  if (activeLessonLevelId === 'ESP') return 'specialized';
  if (activeLessonLevelId === 'TOEIC') return 'toeic';
  if (activeLessonLevelId === 'IELTS') return 'ielts';
  return 'roadmap';
}

function findGroupForRoute(route: AppRoute): NavGroupId | null {
  if (route === 'admin') return 'personal';
  for (const group of NAV_GROUPS) {
    if (group.items.some((item) => item.id === route)) {
      return group.id;
    }
  }
  return null;
}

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
    isAiFeatureEnabled,
    addToast,
  } = useApp();
  const { audioEnabled, toggleAudio } = useCockpitAudio();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [openGroups, setOpenGroups] = useState<Record<NavGroupId, boolean>>(() => {
    const activeGroup = findGroupForRoute(getEffectiveNavRoute(currentRoute, activeLessonLevelId));
    let savedGroup: NavGroupId | null = null;
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(SIDEBAR_OPEN_GROUP_KEY) as NavGroupId | null;
        if (raw && ['ai-suite', 'courses', 'library', 'games', 'community', 'personal'].includes(raw)) {
          savedGroup = raw;
        }
      } catch {
        savedGroup = null;
      }
    }
    const defaultOpen: NavGroupId = activeGroup ?? savedGroup ?? 'ai-suite';
    return {
      'ai-suite': defaultOpen === 'ai-suite',
      courses: defaultOpen === 'courses',
      library: defaultOpen === 'library',
      games: defaultOpen === 'games',
      community: defaultOpen === 'community',
      personal: defaultOpen === 'personal',
    };
  });
  const [navSearchQuery, setNavSearchQuery] = useState('');
  const [rpsPendingCount, setRpsPendingCount] = useState(0);
  const [caroPendingCount, setCaroPendingCount] = useState(0);
  const [dmUnreadCount, setDmUnreadCount] = useState(0);
  const [claimingCheckIn, setClaimingCheckIn] = useState(false);
  const [reloadingApp, setReloadingApp] = useState(false);
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  const [leaderboardImpact, setLeaderboardImpact] = useState<{
    key: number;
    amount: number;
  } | null>(null);

  const effectiveRoute = getEffectiveNavRoute(currentRoute, activeLessonLevelId);

  // Auto-open the category containing the currently active route and keep sibling groups compact
  useEffect(() => {
    const activeGroup = findGroupForRoute(effectiveRoute);
    if (!activeGroup) return;
    setOpenGroups({
      'ai-suite': activeGroup === 'ai-suite',
      courses: activeGroup === 'courses',
      library: activeGroup === 'library',
      games: activeGroup === 'games',
      community: activeGroup === 'community',
      personal: activeGroup === 'personal',
    });
    try {
      window.localStorage.setItem(SIDEBAR_OPEN_GROUP_KEY, activeGroup);
    } catch {
      // ignore storage errors
    }
  }, [effectiveRoute]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const toggleNavGroup = (groupId: NavGroupId) => {
    setOpenGroups((prev) => {
      const willOpen = !prev[groupId];
      if (willOpen) {
        try {
          window.localStorage.setItem(SIDEBAR_OPEN_GROUP_KEY, groupId);
        } catch {
          // ignore storage errors
        }
      }
      // Keep sidebar crisp: opening a group collapses sibling groups automatically
      return {
        'ai-suite': groupId === 'ai-suite' ? willOpen : false,
        courses: groupId === 'courses' ? willOpen : false,
        library: groupId === 'library' ? willOpen : false,
        games: groupId === 'games' ? willOpen : false,
        community: groupId === 'community' ? willOpen : false,
        personal: groupId === 'personal' ? willOpen : false,
      };
    });
  };

  const allSearchableItems = useMemo(() => {
    const base: Array<NavItem & { groupLabel: string }> = [
      ...PINNED_NAV.map((item) => ({ ...item, groupLabel: 'Chính' })),
      ...NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, groupLabel: g.label }))),
    ];
    if (isAdmin) {
      base.push({
        id: 'admin',
        label: 'Quản trị Admin',
        icon: ShieldCheck,
        keywords: 'admin quan tri he thong',
        groupLabel: 'Quản trị',
      });
    }
    return base;
  }, [isAdmin]);

  const filteredNavItems = useMemo(() => {
    const q = normalizeSearchText(navSearchQuery);
    if (!q) return [];
    return allSearchableItems.filter((item) => {
      const haystack = normalizeSearchText(`${item.label} ${item.keywords || ''} ${item.groupLabel}`);
      return haystack.includes(q);
    });
  }, [navSearchQuery, allSearchableItems]);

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
  useEffect(() => subscribeCaroIncomingPendingCount(setCaroPendingCount), []);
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
    const isCompactRail = variant === 'desktop' && sidebarCollapsed;
    const hasSearchQuery = !isCompactRail && navSearchQuery.trim().length > 0;

    const renderNavButton = (
      item: NavItem,
      options?: { nested?: boolean; subtitle?: string }
    ) => {
      const Icon = item.icon;
      const active = effectiveRoute === item.id;
      const isLeaderboardItem = item.id === 'leaderboard';
      const isMountainItem = item.id === 'mountain-climb';
      const isEdenItem = item.id === 'eden-garden';
      const isImpacted = isLeaderboardItem && Boolean(leaderboardImpact);
      const isAdminItem = item.id === 'admin';
      const isAiPaused =
        (item.id === 'ai-tutor' &&
          !isAiFeatureEnabled('aiChat') &&
          !isAiFeatureEnabled('aiSpeakingMock')) ||
        (item.id === 'ai-writing' && !isAiFeatureEnabled('aiWriting')) ||
        (item.id === 'ai-story' && !isAiFeatureEnabled('aiAdaptiveStory')) ||
        (item.id === 'ai-listening' && !isAiFeatureEnabled('aiListeningLab')) ||
        (item.id === 'ai-visual' && !isAiFeatureEnabled('aiVisualSnap')) ||
        (item.id === 'ai-vocab-quiz' && !isAiFeatureEnabled('aiTopicQuiz'));

      return (
        <motion.button
          key={item.id}
          type="button"
          title={isAiPaused ? `${item.label} (Đang tạm tắt bởi Admin)` : item.label}
          data-gem-target={isLeaderboardItem ? 'leaderboard' : undefined}
          onClick={() => {
            handleSelectRoute(item.id);
            if (hasSearchQuery) setNavSearchQuery('');
          }}
          whileTap={{ scale: 0.985 }}
          animate={
            isImpacted
              ? { scale: [1, 1.045, 0.99, 1.02, 1] }
              : { scale: 1 }
          }
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className={`relative w-full flex items-center ${
            isCompactRail ? 'justify-center px-0 py-2.5' : 'justify-between gap-2'
          } ${
            !isCompactRail
              ? options?.nested
                ? 'px-2.5 py-1.5 text-[13px]'
                : 'px-3 py-2 text-[13.5px]'
              : ''
          } rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
            isImpacted
              ? 'bg-sky-500/15 dark:bg-sky-400/20 text-sky-700 dark:text-sky-300 font-bold ring-2 ring-sky-400/70 shadow-[0_0_18px_rgba(56,189,248,0.35)]'
              : active
                ? 'text-[#D94E00] dark:text-[#FF8524] font-semibold'
                : isAdminItem
                  ? 'text-amber-700 dark:text-[#FF8524] hover:bg-[#FF6B00]/10'
                  : isAiPaused
                    ? 'text-slate-400 dark:text-slate-500 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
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
          <span
            className={`relative z-10 flex items-center ${
              isCompactRail ? 'justify-center' : 'gap-2.5 min-w-0'
            }`}
          >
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
                      : isAdminItem
                        ? 'text-amber-600 dark:text-[#FF8524]'
                        : 'text-slate-400 dark:text-slate-500'
                }`}
              />
            </motion.span>
            {!isCompactRail && (
              <span className="truncate flex items-center gap-1.5 min-w-0">
                <span className="truncate">{item.label}</span>
                {options?.subtitle && (
                  <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500 truncate">
                    · {options.subtitle}
                  </span>
                )}
              </span>
            )}
          </span>
          {!isCompactRail && (
            <>
              {isImpacted && leaderboardImpact && leaderboardImpact.amount > 0 ? (
                <span className="relative z-10 text-[11px] font-extrabold text-sky-600 dark:text-sky-300 tabular-nums shrink-0">
                  +{leaderboardImpact.amount}
                </span>
              ) : isLeaderboardItem && rpsPendingCount + caroPendingCount > 0 ? (
                <span
                  title={`Có ${rpsPendingCount + caroPendingCount} lời mời/lượt đấu Oẳn Tù Tì & Cờ Ca Rô đang chờ`}
                  className="relative z-10 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF6B00] text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums shrink-0"
                >
                  {rpsPendingCount + caroPendingCount > 99 ? '99+' : rpsPendingCount + caroPendingCount}
                </span>
              ) : isMountainItem && pendingMountainInvitesCount > 0 ? (
                <span
                  title={`Có ${pendingMountainInvitesCount} lời mời Leo Núi 3D đang chờ`}
                  className="relative z-10 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums shrink-0"
                >
                  {pendingMountainInvitesCount > 99 ? '99+' : pendingMountainInvitesCount}
                </span>
              ) : isEdenItem && pendingEdenInvitesCount > 0 ? (
                <span
                  title={`Có ${pendingEdenInvitesCount} lời mời Vườn địa đàng đang chờ`}
                  className="relative z-10 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums shrink-0"
                >
                  {pendingEdenInvitesCount > 99 ? '99+' : pendingEdenInvitesCount}
                </span>
              ) : isAiPaused ? (
                <span className="relative z-10 text-[10px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                  Tắt
                </span>
              ) : null}
            </>
          )}
        </motion.button>
      );
    };

    return (
    <div className="flex flex-col h-full">
      {/* Brand mark + Compact Collapse Toggle */}
      <div
        className={`${
          isCompactRail ? 'px-2 py-3.5 flex-col gap-2' : 'px-4 py-3.5 justify-between'
        } border-b border-slate-200 dark:border-slate-800 flex items-center shrink-0`}
      >
        <button
          type="button"
          onClick={() => handleSelectRoute('dashboard')}
          title={APP_BRAND.fullName}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] rounded-lg min-w-0 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#FF6B00] to-[#D94E00] text-white flex items-center justify-center shrink-0 ring-1 ring-[#FF8C2E]/50 shadow-[0_0_14px_rgba(255,107,0,0.26)]">
            <Plane className="w-4 h-4" />
          </div>
          {!isCompactRail && (
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
                {APP_BRAND.shortName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                A1–C1 &amp; Chuyên ngành
              </div>
            </div>
          )}
        </button>

        {variant === 'desktop' ? (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={isCompactRail ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
            aria-label={isCompactRail ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            {isCompactRail ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Đóng thanh điều hướng"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Mobile Quick Cockpit Controls Strip inside Drawer */}
      <div className="lg:hidden px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 space-y-2 shrink-0">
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
            onClick={() => {
              setMobileMenuOpen(false);
              openDirectMessageInbox();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
              dmUnreadCount > 0
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span>Tin nhắn</span>
            {dmUnreadCount > 0 && (
              <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                {dmUnreadCount > 99 ? '99+' : dmUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              openRpsDuelHub();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
              rpsPendingCount > 0
                ? 'border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF9B42]'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Swords className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
            <span>Oẳn Tù Tì</span>
            {rpsPendingCount > 0 && (
              <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                {rpsPendingCount > 99 ? '99+' : rpsPendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              openCaroDuelHub();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
              caroPendingCount > 0
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span>Cờ Ca Rô</span>
            {caroPendingCount > 0 && (
              <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                {caroPendingCount > 99 ? '99+' : caroPendingCount}
              </span>
            )}
          </button>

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

      {/* Quick Menu Search Input (hidden in collapsed icon-rail) */}
      {!isCompactRail && (
        <div className="px-3 pt-3 pb-1.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={navSearchQuery}
              onChange={(e) => setNavSearchQuery(e.target.value)}
              placeholder="Tìm nhanh mục..."
              aria-label="Tìm nhanh mục trong menu"
              className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/70 focus:border-[#FF6B00]"
            />
            {navSearchQuery && (
              <button
                type="button"
                onClick={() => setNavSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm menu"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation items */}
      <nav
        className={`flex-1 overflow-y-auto ${
          isCompactRail ? 'px-2 py-2.5 space-y-1.5' : 'px-3 py-2 space-y-1'
        }`}
        aria-label="Điều hướng chính"
      >
        {hasSearchQuery ? (
          <div className="space-y-1">
            {filteredNavItems.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Không tìm thấy mục phù hợp.
              </p>
            ) : (
              filteredNavItems.map((item) =>
                renderNavButton(item, { subtitle: item.groupLabel })
              )
            )}
          </div>
        ) : isCompactRail ? (
          /* Collapsed Desktop Icon Rail */
          <div className="space-y-1.5">
            {PINNED_NAV.map((item) => renderNavButton(item))}
            <div className="my-2 border-t border-slate-200 dark:border-slate-800" />
            {NAV_GROUPS.map((group) => {
              const GroupIcon = group.icon;
              const groupHasActive =
                group.items.some((i) => i.id === effectiveRoute) ||
                (group.id === 'personal' && isAdmin && effectiveRoute === 'admin');
              const groupBadgeCount =
                group.id === 'games'
                  ? pendingMountainInvitesCount + pendingEdenInvitesCount
                  : group.id === 'community'
                    ? rpsPendingCount + caroPendingCount
                    : 0;
              return (
                <button
                  key={group.id}
                  type="button"
                  title={`${group.label} (${group.items.length})`}
                  data-gem-target={group.id === 'community' ? 'leaderboard' : undefined}
                  onClick={() => {
                    setSidebarCollapsed(false);
                    try {
                      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, '0');
                      window.localStorage.setItem(SIDEBAR_OPEN_GROUP_KEY, group.id);
                    } catch {
                      // ignore storage errors
                    }
                    setOpenGroups({
                      'ai-suite': group.id === 'ai-suite',
                      courses: group.id === 'courses',
                      library: group.id === 'library',
                      games: group.id === 'games',
                      community: group.id === 'community',
                      personal: group.id === 'personal',
                    });
                  }}
                  className={`relative w-full flex items-center justify-center py-2.5 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                    groupHasActive
                      ? 'bg-[#FF6B00]/14 text-[#D94E00] dark:text-[#FF8524] ring-1 ring-[#FF6B00]/30'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <GroupIcon className="w-4 h-4 shrink-0" />
                  {groupBadgeCount > 0 && (
                    <span className="absolute top-1 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF6B00] text-white text-[9px] font-extrabold inline-flex items-center justify-center tabular-nums">
                      {groupBadgeCount > 9 ? '9+' : groupBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          /* Expanded Compact Grouped Accordion Navigation */
          <>
            {/* Pinned Core Items */}
            <div className="space-y-0.5 pb-1.5">
              {PINNED_NAV.map((item) => renderNavButton(item))}
            </div>

            <div className="border-t border-slate-200/80 dark:border-slate-800/80 my-1" />

            {/* Collapsible Category Groups */}
            <div className="space-y-1">
              {NAV_GROUPS.map((group) => {
                const GroupIcon = group.icon;
                const isOpen = openGroups[group.id];
                const items =
                  group.id === 'personal' && isAdmin
                    ? [
                        ...group.items,
                        {
                          id: 'admin' as AppRoute,
                          label: 'Quản trị Admin',
                          icon: ShieldCheck,
                        },
                      ]
                    : group.items;
                const groupHasActive = items.some((i) => i.id === effectiveRoute);
                const groupBadgeCount =
                  group.id === 'games'
                    ? pendingMountainInvitesCount + pendingEdenInvitesCount
                    : group.id === 'community'
                      ? rpsPendingCount + caroPendingCount
                      : 0;
                const isCommunityImpacted =
                  group.id === 'community' && !isOpen && Boolean(leaderboardImpact);

                return (
                  <div key={group.id} className="space-y-0.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      data-gem-target={
                        group.id === 'community' && !isOpen ? 'leaderboard' : undefined
                      }
                      onClick={() => toggleNavGroup(group.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                        isCommunityImpacted
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-1 ring-sky-400/60'
                          : groupHasActive && !isOpen
                            ? 'bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524]'
                            : isOpen
                              ? 'text-slate-900 dark:text-white bg-slate-100/70 dark:bg-slate-800/50'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <GroupIcon
                          className={`w-4 h-4 shrink-0 ${
                            groupHasActive
                              ? 'text-[#FF6B00] dark:text-[#FF8524]'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        <span className="truncate">{group.label}</span>
                      </span>

                      <span className="flex items-center gap-1.5 shrink-0">
                        {groupBadgeCount > 0 && !isOpen ? (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF6B00] text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                            {groupBadgeCount > 99 ? '99+' : groupBadgeCount}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                            {items.length}
                          </span>
                        )}
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-500 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </button>

                    {isOpen && (
                      <div className="pl-2.5 ml-4 border-l border-slate-200/80 dark:border-slate-800 space-y-0.5 py-0.5">
                        {items.map((item) => renderNavButton(item, { nested: true }))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Software Author Card (always expanded) */}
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
          </>
        )}
      </nav>

      {/* Compact Bottom Learner Summary + Sign Out */}
      <div
        className={`${
          isCompactRail
            ? 'p-2 space-y-2'
            : 'px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] space-y-1.5'
        } border-t border-slate-200 dark:border-slate-800 shrink-0`}
      >
        <div
          className={`flex items-center ${
            isCompactRail ? 'flex-col gap-2' : 'justify-between gap-1.5'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelectRoute('account')}
            title={`${profile?.fullName || 'Phi công tập sự'} · CEFR ${profile?.currentLevel || 'A1'} — Xem tài khoản`}
            className={`flex items-center gap-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-left cursor-pointer ${
              isCompactRail ? 'p-1 justify-center' : 'flex-1 min-w-0 px-1.5 py-1'
            }`}
          >
            <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-[#FF6B00]/40 bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center text-xs font-extrabold">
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
            {!isCompactRail && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {profile?.fullName || 'Phi công tập sự'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {PILOT_RANKS[profile?.currentLevel || 'A1']?.rankVi || 'Học viên'} · CEFR{' '}
                  {profile?.currentLevel || 'A1'}
                </p>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => void signOutUser()}
            title="Đăng xuất"
            aria-label="Đăng xuất"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>

        {!isCompactRail && (
          <p className="text-[10px] text-center text-slate-400 dark:text-slate-500">
            {APP_BRAND.copyright}
          </p>
        )}
      </div>
    </div>
  );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar (hidden in Focus Mode) */}
      {!focusMode && (
        <aside
          className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30 transition-[width] duration-200 ${
            sidebarCollapsed ? 'lg:w-[70px]' : 'lg:w-64'
          }`}
        >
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
              className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-[100dvh] pt-[env(safe-area-inset-top)] border-r border-slate-200 dark:border-slate-800 z-50"
            >
              {renderSidebarContent('mobile')}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Wrapper */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ${
          focusMode ? '' : sidebarCollapsed ? 'lg:pl-[70px]' : 'lg:pl-64'
        }`}
      >
        {/* Top Bar: Minimal Focus Header vs Standard Workspace Header */}
        {focusMode ? (
          <header className="sticky top-0 z-20 pt-[env(safe-area-inset-top)] bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-[#FF6B00]/30">
            <div className="h-14 px-2.5 sm:px-6 lg:px-10 flex items-center justify-between gap-2 sm:gap-4">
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
              {caroPendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => openCaroDuelHub()}
                  title={`Bạn có ${caroPendingCount} lời mời hoặc lượt đấu Cờ Ca Rô đang chờ`}
                  aria-label={`Mở hộp kèo Cờ Ca Rô (${caroPendingCount} thông báo)`}
                  className="relative inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 text-xs font-extrabold transition-colors cursor-pointer"
                >
                  <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                    {caroPendingCount > 99 ? '99+' : caroPendingCount}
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
            </div>
          </header>
        ) : (
          <header className="sticky top-0 z-20 pt-[env(safe-area-inset-top)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
            <div className="h-14 sm:h-16 px-2.5 sm:px-4 lg:px-5 flex items-center justify-between gap-2 sm:gap-3 overflow-x-clip">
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
                  className="text-[13px] sm:text-base font-bold text-slate-900 dark:text-white truncate"
                >
                  {pageTitle}
                </motion.h1>
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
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
                className={`relative items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border text-[11px] sm:text-xs font-extrabold transition-colors whitespace-nowrap ${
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
                <span className="hidden xl:inline">
                  {checkedInToday
                    ? 'Đã điểm danh'
                    : `Điểm danh +${DAILY_CHECKIN_REWARD_GEMS}`}
                </span>
                <span className="xl:hidden">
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
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 text-xs font-extrabold tabular-nums transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span>{onlineUsersCount}</span>
                <span className="hidden sm:inline font-semibold">online</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectRoute('leaderboard')}
                title="Mở Bảng xếp hạng học viên"
                aria-label="Mở Bảng xếp hạng"
                aria-current={currentRoute === 'leaderboard' ? 'page' : undefined}
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  currentRoute === 'leaderboard'
                    ? 'border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF9B42] shadow-[0_0_14px_rgba(255,107,0,0.2)]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#FF6B00]/45 hover:text-[#D94E00] dark:hover:text-[#FF8524] hover:bg-[#FF6B00]/5'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden min-[1680px]:inline font-semibold">Bảng xếp hạng</span>
                <span className="min-[1680px]:hidden font-semibold">BXH</span>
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
                className={`relative items-center justify-center gap-1.5 p-2 min-[1560px]:px-2.5 min-[1560px]:py-1.5 rounded-lg border text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  dmUnreadCount > 0
                    ? 'inline-flex border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 shadow-[0_0_14px_rgba(14,165,233,0.22)]'
                    : 'hidden sm:inline-flex border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-500/45 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-500/5'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden min-[1560px]:inline font-semibold">Tin nhắn</span>
                {dmUnreadCount > 0 && (
                  <span className="relative inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums shadow-xs">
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
                className={`relative items-center justify-center gap-1.5 p-2 min-[1560px]:px-2.5 min-[1560px]:py-1.5 rounded-lg border text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  rpsPendingCount > 0
                    ? 'inline-flex border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF9B42] hover:bg-[#FF6B00]/25 shadow-[0_0_14px_rgba(255,107,0,0.22)]'
                    : 'hidden sm:inline-flex border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#FF6B00]/45 hover:text-[#D94E00] dark:hover:text-[#FF8524] hover:bg-[#FF6B00]/5'
                }`}
              >
                <Swords className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden min-[1560px]:inline font-semibold">Oẳn Tù Tì</span>
                {rpsPendingCount > 0 && (
                  <span className="relative inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums shadow-xs">
                    <span className="absolute -inset-0.5 rounded-full bg-rose-500/60 animate-ping pointer-events-none" />
                    <span className="relative">
                      {rpsPendingCount > 99 ? '99+' : rpsPendingCount}
                    </span>
                  </span>
                )}
              </motion.button>

              <motion.button
                type="button"
                onClick={() => openCaroDuelHub()}
                title={
                  caroPendingCount > 0
                    ? `Bạn có ${caroPendingCount} lời mời hoặc lượt đấu Cờ Ca Rô A1–A2 đang chờ`
                    : 'Mở hộp kèo & bàn đấu Cờ Ca Rô A1–A2 cược Ngọc'
                }
                aria-label={
                  caroPendingCount > 0
                    ? `Hộp kèo Cờ Ca Rô: ${caroPendingCount} thông báo`
                    : 'Mở hộp kèo Cờ Ca Rô'
                }
                animate={caroPendingCount > 0 ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className={`relative items-center justify-center gap-1.5 p-2 min-[1560px]:px-2.5 min-[1560px]:py-1.5 rounded-lg border text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  caroPendingCount > 0
                    ? 'inline-flex border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 shadow-[0_0_14px_rgba(14,165,233,0.22)]'
                    : 'hidden sm:inline-flex border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-500/45 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-500/5'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden min-[1560px]:inline font-semibold">Cờ Ca Rô</span>
                {caroPendingCount > 0 && (
                  <span className="relative inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums shadow-xs">
                    <span className="absolute -inset-0.5 rounded-full bg-rose-500/60 animate-ping pointer-events-none" />
                    <span className="relative">
                      {caroPendingCount > 99 ? '99+' : caroPendingCount}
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
                <span className="hidden 2xl:inline font-semibold">Exp</span>
              </button>

              <div className="hidden min-[1820px]:flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums mx-0.5">
                <Flame className="w-4 h-4 text-[#FF6B00] dark:text-[#FF8524]" />
                <span>{profile?.streakDays ?? 1} ngày</span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-[#D94E00] dark:text-[#FF8524]">
                  {PILOT_RANKS[profile?.currentLevel || 'A1']?.rankVi || 'Học viên'} ({profile?.currentLevel || 'A1'})
                </span>
              </div>

              <PWAInstallButton iconOnlyOnMobile />

              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleAppReload()}
                  disabled={reloadingApp}
                  title="Tải lại ứng dụng & cập nhật phiên bản mới nhất"
                  aria-label="Tải lại để cập nhật phiên bản mới"
                  className="inline-flex items-center justify-center gap-1.5 p-2 min-[1560px]:px-2.5 min-[1560px]:py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <RotateCw className={`w-3.5 h-3.5 shrink-0 ${reloadingApp ? 'animate-spin' : ''}`} />
                  <span className="hidden min-[1560px]:inline">
                    {reloadingApp ? 'Đang tải...' : 'Reload'}
                  </span>
                </button>

                {onToggleFocusMode && (currentRoute === 'dashboard' || currentRoute === 'lesson') && (
                  <button
                    type="button"
                    onClick={onToggleFocusMode}
                    title="Bật chế độ Focus Mode (ẩn thanh điều hướng và mở bài học hiện tại toàn màn hình)"
                    aria-label="Bật chế độ Focus Mode"
                    className="inline-flex items-center justify-center gap-1.5 p-2 min-[1440px]:px-2.5 min-[1440px]:py-1.5 rounded-lg border border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/15 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden min-[1440px]:inline">Focus</span>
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
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    audioEnabled
                      ? 'border-[#FF6B00]/45 bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/20'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  aria-label={audioEnabled ? 'Tắt âm thanh phản hồi buồng lái' : 'Bật âm thanh phản hồi buồng lái'}
                  aria-pressed={audioEnabled}
                >
                  {audioEnabled ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-[#FF6B00] dark:text-[#FF8524] shrink-0" />
                      <span className="hidden min-[1440px]:inline">Bíp buồng lái</span>
                      <span className="hidden md:inline min-[1440px]:hidden">Bíp</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden min-[1440px]:inline">Tắt bíp</span>
                      <span className="hidden md:inline min-[1440px]:hidden">Tắt</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            </div>
          </header>
        )}

        {/* Subtle Cockpit Heads-Up Display (HUD) Overlay */}
        <HudOverlay
          variant="workspace"
          sidebarCollapsed={sidebarCollapsed}
          focusMode={focusMode}
        />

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
