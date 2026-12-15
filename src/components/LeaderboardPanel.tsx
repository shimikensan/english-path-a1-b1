import { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Flame,
  Gem,
  Grid3X3,
  Heart,
  HeartHandshake,
  LogIn,
  Medal,
  MessageCircle,
  Mountain,
  Plane,
  RefreshCw,
  Search,
  Sparkles,
  Sprout,
  Store,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PILOT_RANKS } from '../data';
import { resolveLeaderboardCurrentGems } from '../data/pilotGearCatalog';
import { FIRESTORE_PRICING_URL, FIRESTORE_UPGRADE_URL } from '../firebase';
import {
  openDirectMessageInbox,
  openDirectMessageWithPeer,
  subscribeDirectMessageUnreadCount,
} from '../services/directMessageService';
import {
  openMarriageHub,
  openProposalComposer,
  PROPOSAL_MIN_GEMS_REQUIRED,
} from '../services/marriageService';
import {
  openRpsChallengeComposer,
  openRpsDuelHub,
  subscribeRpsIncomingPendingCount,
} from '../services/rpsService';
import {
  openCaroChallengeComposer,
  openCaroDuelHub,
  subscribeCaroIncomingPendingCount,
} from '../services/caroService';
import {
  openMountainClimbHub,
  openMountainInviteComposer,
} from '../services/mountainClimbService';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import { getPilotExpLevel, resolveLeaderboardExp } from '../utils/experiencePoints';
import { formatAccessDurationVi, formatTimestampVi, toTimestampMillis } from '../utils/helpers';
import {
  LeaderboardPilotModal,
  type PilotModalProposalAction,
  type RankedLeaderboardEntry,
} from './pilot3d/LeaderboardPilotModal';
import type { PilotAvatarPreset } from '../data/pilotAvatarCatalog';
import { PilotAvatarPickerModal } from './PilotAvatarGallery';
import { PlayerStallModal } from './pilot3d/PlayerStallModal';
import { VisitPlayerFarmModal, type FarmVisitTarget } from './farm/VisitPlayerFarmModal';

interface LeaderboardPanelProps {
  compact?: boolean;
  maxRows?: number;
  onViewAll?: () => void;
  onRequireLogin?: () => void;
}

type LevelFilter = 'ALL' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
type LeaderboardSortBy = 'completion' | 'exp' | 'gems';

const NEW_LEARNER_WINDOW_MS = 24 * 60 * 60 * 1000;
const ONLINE_THRESHOLD_MS = 5 * 60 * 1000;

interface OnlinePresenceStatus {
  isOnline: boolean;
  label: string;
  detail: string;
  lastActiveMs: number | null;
}

function getOnlinePresenceStatus(
  entry: { updatedAt?: unknown; lastLoginAt?: unknown },
  isMe: boolean,
  nowMs: number
): OnlinePresenceStatus {
  const updatedMs = toTimestampMillis(entry.updatedAt);
  const lastLoginMs = toTimestampMillis(entry.lastLoginAt);
  const lastActiveMs =
    updatedMs !== null && lastLoginMs !== null
      ? Math.max(updatedMs, lastLoginMs)
      : updatedMs ?? lastLoginMs;

  if (isMe) {
    return {
      isOnline: true,
      label: 'Đang online',
      detail: 'Đang hoạt động',
      lastActiveMs: lastActiveMs ?? nowMs,
    };
  }

  if (lastActiveMs === null) {
    return {
      isOnline: false,
      label: 'Ngoại tuyến',
      detail: 'Chưa ghi nhận',
      lastActiveMs: null,
    };
  }

  const diffMs = Math.max(0, nowMs - lastActiveMs);
  if (diffMs <= ONLINE_THRESHOLD_MS) {
    const mins = Math.floor(diffMs / 60_000);
    return {
      isOnline: true,
      label: 'Đang online',
      detail: mins < 1 ? 'Vừa hoạt động' : `Hoạt động ${mins} phút trước`,
      lastActiveMs,
    };
  }

  if (diffMs < 60 * 60 * 1000) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return {
      isOnline: false,
      label: 'Ngoại tuyến',
      detail: `${mins} phút trước`,
      lastActiveMs,
    };
  }

  if (diffMs < 24 * 60 * 60 * 1000) {
    const hours = Math.max(1, Math.floor(diffMs / (60 * 60 * 1000)));
    return {
      isOnline: false,
      label: 'Ngoại tuyến',
      detail: `${hours} giờ trước`,
      lastActiveMs,
    };
  }

  const days = Math.max(1, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
  return {
    isOnline: false,
    label: 'Ngoại tuyến',
    detail: `${days} ngày trước`,
    lastActiveMs,
  };
}

function getNewLearnerStatus(
  firstLoginAt: unknown,
  nowMs: number
): { isNew: boolean; remainingHours: number } {
  const registeredMs = toTimestampMillis(firstLoginAt);
  if (registeredMs === null) {
    return { isNew: false, remainingHours: 0 };
  }
  const ageMs = nowMs - registeredMs;
  if (ageMs >= NEW_LEARNER_WINDOW_MS) {
    return { isNew: false, remainingHours: 0 };
  }
  const remainingHours = Math.min(
    24,
    Math.max(1, Math.ceil((NEW_LEARNER_WINDOW_MS - Math.max(0, ageMs)) / (60 * 60 * 1000)))
  );
  return { isNew: true, remainingHours };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface LeaderboardAvatarProps {
  displayName: string;
  avatarUrl?: string;
  avatarBg: string;
  size: 'sm' | 'md';
  spouseName?: string | null;
  isOnline?: boolean;
}

function LeaderboardAvatar({
  displayName,
  avatarUrl,
  avatarBg,
  size,
  spouseName,
  isOnline = false,
}: LeaderboardAvatarProps) {
  const gradId = useId();
  const [imgFailed, setImgFailed] = useState(false);
  const safeAvatarUrl = sanitizeAvatarUrl(avatarUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [safeAvatarUrl]);

  const isMarried = Boolean(spouseName);
  const sizeClass =
    size === 'md' ? 'w-11 h-11 text-sm font-extrabold' : 'w-9 h-9 text-xs font-bold';
  const ringPosClass =
    size === 'md' ? '-top-3.5 w-9 h-[18px]' : '-top-3 w-8 h-4';

  return (
    <div
      className={`relative shrink-0 ${isMarried ? 'mt-2' : 'mt-0.5'}`}
      title={spouseName ? `Đã kết hôn cùng ${spouseName}` : undefined}
    >
      {isMarried && (
        <span
          aria-hidden="true"
          className={`pointer-events-none select-none absolute left-1/2 -translate-x-1/2 z-10 ${ringPosClass}`}
        >
          <svg
            viewBox="0 0 36 18"
            fill="none"
            className="w-full h-full overflow-visible married-ring-float"
          >
            <defs>
              <linearGradient
                id={`${gradId}-band`}
                x1="3"
                y1="5"
                x2="33"
                y2="15"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="28%" stopColor="#FACC15" />
                <stop offset="56%" stopColor="#F59E0B" />
                <stop offset="82%" stopColor="#D97706" />
                <stop offset="100%" stopColor="#FDE68A" />
              </linearGradient>
              <linearGradient
                id={`${gradId}-shine`}
                x1="8"
                y1="6"
                x2="28"
                y2="14"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#FEF9C3" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.15" />
              </linearGradient>
              <linearGradient
                id={`${gradId}-gem`}
                x1="15"
                y1="1"
                x2="21"
                y2="7"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#E0F2FE" />
                <stop offset="100%" stopColor="#7DD3FC" />
              </linearGradient>
            </defs>

            {/* Golden Ring Halo Band */}
            <ellipse
              cx="18"
              cy="10.5"
              rx="13.5"
              ry="4.8"
              stroke={`url(#${gradId}-band)`}
              strokeWidth="2.8"
            />
            {/* Crisp Specular Rim Highlight */}
            <ellipse
              cx="18"
              cy="10.1"
              rx="13.1"
              ry="4.3"
              stroke={`url(#${gradId}-shine)`}
              strokeWidth="0.9"
            />
            {/* Mounted Wedding Diamond Accent */}
            <polygon
              points="18,1.4 20.8,4.1 18,6.7 15.2,4.1"
              fill={`url(#${gradId}-gem)`}
              stroke="#F59E0B"
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
            {/* Gentle Twinkling Glint Star */}
            <path
              d="M25.5 2.5 L26.1 4.1 L27.7 4.7 L26.1 5.3 L25.5 6.9 L24.9 5.3 L23.3 4.7 L24.9 4.1 Z"
              fill="#FEF9C3"
              className="married-ring-glint"
            />
          </svg>
        </span>
      )}
      <div
        className={`rounded-full border overflow-hidden flex items-center justify-center ${sizeClass} ${avatarBg} ${
          isMarried
            ? 'ring-2 ring-amber-400/80 dark:ring-amber-300/80 ring-offset-1 ring-offset-white dark:ring-offset-slate-900'
            : ''
        }`}
      >
        {safeAvatarUrl && !imgFailed ? (
          <img
            src={safeAvatarUrl}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          getInitials(displayName)
        )}
      </div>
      {isOnline && (
        <span
          aria-label="Đang online"
          title="Đang online"
          className={`absolute -bottom-0.5 -right-0.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900 ${
            size === 'md' ? 'w-3 h-3' : 'w-2.5 h-2.5'
          }`}
        />
      )}
    </div>
  );
}

function getRankVisual(rank: number) {
  if (rank === 1) {
    return {
      icon: Trophy,
      iconColor: 'text-[#FF6B00] dark:text-[#FF8524]',
      numberColor: 'text-[#D94E00] dark:text-[#FF8524]',
      avatarBg: 'bg-[#FF6B00]/15 dark:bg-[#FF6B00]/20 text-[#D94E00] dark:text-[#FF8524] border-[#FF6B00]/50',
      barClass: 'bg-gradient-to-r from-[#FF6B00] to-[#FF9A3C]',
      cardAccent: 'border-[#FF6B00]/50 dark:border-[#FF6B00]/45 bg-[#FF6B00]/[0.05] dark:bg-[#FF6B00]/[0.07]',
      label: 'Hạng 1 · Cơ trưởng dẫn đầu',
    };
  }
  if (rank === 2) {
    return {
      icon: Medal,
      iconColor: 'text-slate-500 dark:text-slate-300',
      numberColor: 'text-slate-700 dark:text-slate-200',
      avatarBg: 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-600',
      barClass: 'bg-gradient-to-r from-[#1E62B8] to-[#5AA3F8]',
      cardAccent: 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900',
      label: 'Hạng 2 · Á quân đường bay',
    };
  }
  if (rank === 3) {
    return {
      icon: Medal,
      iconColor: 'text-amber-600 dark:text-amber-300',
      numberColor: 'text-amber-700 dark:text-amber-300',
      avatarBg: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700',
      barClass: 'bg-gradient-to-r from-[#FF6B00]/85 to-[#5AA3F8]',
      cardAccent: 'border-slate-300 dark:border-slate-700/90 bg-white dark:bg-slate-900',
      label: 'Hạng 3 · Phi công xuất sắc',
    };
  }
  return {
    icon: null,
    iconColor: 'text-slate-400',
    numberColor: 'text-slate-600 dark:text-slate-400',
    avatarBg: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
    barClass: 'bg-[#FF6B00] dark:bg-[#FF7E1F]',
    cardAccent: 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900',
    label: `Hạng ${rank}`,
  };
}

export function LeaderboardPanel({
  compact = false,
  maxRows,
  onViewAll,
  onRequireLogin,
}: LeaderboardPanelProps) {
  const {
    leaderboard,
    leaderboardLoading,
    leaderboardError,
    quotaExceeded,
    refreshLeaderboard,
    isAdmin,
    profile,
    lessons,
    gemBreakdown,
    expBreakdown,
    hangarState,
    activeMarketListings,
    myProposals,
    activeMarriages,
    myActiveEngagement,
    myMarriage,
    pendingIncomingProposalsCount,
    pendingMountainInvitesCount,
    addToast,
    updateUserAvatar,
  } = useApp();
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('ALL');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [sortBy, setSortBy] = useState<LeaderboardSortBy>('completion');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedPilotEntry, setSelectedPilotEntry] = useState<RankedLeaderboardEntry | null>(null);
  const [selectedStallEntry, setSelectedStallEntry] = useState<RankedLeaderboardEntry | null>(null);
  const [selectedFarmTarget, setSelectedFarmTarget] = useState<FarmVisitTarget | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [savingPresetAvatarUrl, setSavingPresetAvatarUrl] = useState<string | null>(null);
  const [rpsPendingCount, setRpsPendingCount] = useState(0);
  const [caroPendingCount, setCaroPendingCount] = useState(0);
  const [dmUnreadCount, setDmUnreadCount] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (compact) return;
    void refreshLeaderboard(false);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshLeaderboard(false);
      }
    }, 3 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [compact, refreshLeaderboard]);

  const handleSelectPresetAvatar = async (preset: PilotAvatarPreset) => {
    if (savingPresetAvatarUrl) return;
    setSavingPresetAvatarUrl(preset.url);
    try {
      const ok = await updateUserAvatar(preset.url);
      if (ok) {
        setAvatarPickerOpen(false);
      }
    } finally {
      setSavingPresetAvatarUrl(null);
    }
  };

  const handleResetAvatarDefault = async () => {
    if (savingPresetAvatarUrl) return;
    setSavingPresetAvatarUrl('__reset__');
    try {
      const ok = await updateUserAvatar('');
      if (ok) {
        setAvatarPickerOpen(false);
      }
    } finally {
      setSavingPresetAvatarUrl(null);
    }
  };

  const stallCountByUid = useMemo(() => {
    const counts = new Map<string, number>();
    activeMarketListings.forEach((listing) => {
      if (listing.status === 'active') {
        counts.set(listing.sellerUid, (counts.get(listing.sellerUid) ?? 0) + 1);
      }
    });
    return counts;
  }, [activeMarketListings]);

  const spouseByUid = useMemo(() => {
    const liveNameByUid = new Map<string, string>();
    leaderboard.forEach((e) => {
      if (e.uid && e.displayName?.trim()) {
        liveNameByUid.set(e.uid, e.displayName.trim());
      }
    });
    if (profile?.uid && profile.fullName?.trim()) {
      liveNameByUid.set(profile.uid, profile.fullName.trim());
    }

    const map = new Map<string, { spouseUid: string; spouseName: string }>();
    activeMarriages.forEach((m) => {
      if (m.status !== 'married') return;
      const liveGroomName = liveNameByUid.get(m.groomUid) || m.groomName;
      const liveBrideName = liveNameByUid.get(m.brideUid) || m.brideName;
      map.set(m.groomUid, { spouseUid: m.brideUid, spouseName: liveBrideName });
      map.set(m.brideUid, { spouseUid: m.groomUid, spouseName: liveGroomName });
    });
    return map;
  }, [activeMarriages, leaderboard, profile?.uid, profile?.fullName]);

  const getProposalActionForEntry = (
    entry: RankedLeaderboardEntry | null
  ): PilotModalProposalAction | null => {
    if (!entry || !profile?.uid || entry.uid === profile.uid) return null;
    const myGender = hangarState.pilotGender;
    const rawTargetGender = entry.pilotEquipped?.gender;
    const targetGender =
      rawTargetGender === 'male' || rawTargetGender === 'female' ? rawTargetGender : null;

    // Require BOTH players to have chosen their Pilot gender AND be opposite genders
    if (!myGender || !targetGender || myGender === targetGender) return null;

    // Already married (either current user or target)
    if (myMarriage || spouseByUid.has(entry.uid)) return null;

    // Already engaged
    if (myActiveEngagement) {
      const isEngagedWithEntry =
        myActiveEngagement.proposerUid === entry.uid ||
        myActiveEngagement.recipientUid === entry.uid;
      if (isEngagedWithEntry) {
        return {
          kind: 'engaged_with',
          lit: true,
          missingGems: 0,
          onClick: () => openMarriageHub('status'),
        };
      }
      return null;
    }

    // Pending proposal between current user and target
    const pendingReceived = myProposals.find(
      (p) =>
        p.status === 'pending' &&
        p.proposerUid === entry.uid &&
        p.recipientUid === profile.uid
    );
    if (pendingReceived) {
      return {
        kind: 'pending_received',
        lit: true,
        missingGems: 0,
        onClick: () => openMarriageHub('incoming'),
      };
    }

    const pendingSent = myProposals.find(
      (p) =>
        p.status === 'pending' &&
        p.proposerUid === profile.uid &&
        p.recipientUid === entry.uid
    );
    if (pendingSent) {
      return {
        kind: 'pending_sent',
        lit: true,
        missingGems: 0,
        onClick: () => openMarriageHub('sent'),
      };
    }

    const available = Math.max(0, Math.floor(gemBreakdown.availableGems));
    const lit = available >= PROPOSAL_MIN_GEMS_REQUIRED;
    const missingGems = Math.max(0, PROPOSAL_MIN_GEMS_REQUIRED - available);

    return {
      kind: 'propose',
      lit,
      missingGems,
      onClick: () => {
        if (!lit) {
          addToast(
            'info',
            `Cần có ít nhất ${PROPOSAL_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc thì nút "Cầu hôn" mới sáng lên (bạn còn thiếu ${missingGems.toLocaleString('vi-VN')} Ngọc).`
          );
          return;
        }
        openProposalComposer({
          recipientUid: entry.uid,
          recipientName: entry.displayName,
          recipientGender: targetGender,
        });
      },
    };
  };

  const renderProposalButton = (entry: RankedLeaderboardEntry, size: 'sm' | 'md') => {
    const action = getProposalActionForEntry(entry);
    if (!action) return null;

    const sizingClass =
      size === 'md' ? 'px-2.5 py-1.5 text-xs' : 'px-2.5 py-1 text-[11px]';
    const iconClass = size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3';

    const styleClass =
      action.kind === 'pending_received'
        ? 'bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-extrabold shadow-xs'
        : action.kind === 'engaged_with'
          ? 'border border-rose-300 dark:border-rose-700/80 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 font-bold'
          : action.kind === 'pending_sent'
            ? 'border border-pink-300 dark:border-pink-700/80 bg-pink-50 dark:bg-pink-950/40 hover:bg-pink-100 dark:hover:bg-pink-900/50 text-pink-700 dark:text-pink-300 font-bold'
            : action.lit
              ? 'bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-extrabold shadow-[0_3px_10px_rgba(244,63,94,0.32)]'
              : 'border border-slate-200 dark:border-slate-700/80 bg-slate-100/80 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 font-semibold';

    const label =
      action.kind === 'pending_received'
        ? 'Đồng ý cầu hôn'
        : action.kind === 'pending_sent'
          ? 'Đã cầu hôn'
          : action.kind === 'engaged_with'
            ? 'Đã đính hôn'
            : 'Cầu hôn';

    const title =
      action.kind === 'propose'
        ? action.lit
          ? `Cầu hôn ${entry.displayName} (Phí 2.000 Ngọc)`
          : `Cần ít nhất ${PROPOSAL_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc để sáng nút Cầu hôn (còn thiếu ${action.missingGems.toLocaleString('vi-VN')} Ngọc)`
        : action.kind === 'pending_received'
          ? `${entry.displayName} đã gửi lời cầu hôn cho bạn`
          : action.kind === 'pending_sent'
            ? `Đã gửi lời cầu hôn cho ${entry.displayName}`
            : `Đang đính hôn cùng ${entry.displayName}`;

    return (
      <button
        type="button"
        onClick={action.onClick}
        title={title}
        className={`inline-flex items-center justify-center gap-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${sizingClass} ${styleClass}`}
      >
        {action.kind === 'engaged_with' ? (
          <HeartHandshake className={iconClass} />
        ) : (
          <Heart
            className={`${iconClass} ${
              action.lit || action.kind === 'pending_received' ? 'fill-current' : ''
            }`}
          />
        )}
        <span>{label}</span>
      </button>
    );
  };

  useEffect(() => subscribeRpsIncomingPendingCount(setRpsPendingCount), []);
  useEffect(() => subscribeCaroIncomingPendingCount(setCaroPendingCount), []);
  useEffect(() => subscribeDirectMessageUnreadCount(setDmUnreadCount), []);

  // Normalize all learners against the same canonical published curriculum (e.g. 51 lessons / 765 vocab)
  const normalizedEntries = useMemo(() => {
    const publishedLessons = lessons.filter((l) => l.isPublished !== false);
    const canonicalTotalLessons = Math.max(1, publishedLessons.length);
    const canonicalTotalVocab = Math.max(
      1,
      publishedLessons.reduce((sum, l) => sum + l.vocabulary.length, 0)
    );

    return leaderboard
      .map((entry) => {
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
        const expPoints = isCurrentUser
          ? Math.max(0, Math.floor(expBreakdown.totalExp))
          : resolveLeaderboardExp(entry);
        const avatarUrl = isCurrentUser ? (profile?.avatarUrl ?? entry.avatarUrl) : entry.avatarUrl;
        const lastLoginAt = isCurrentUser
          ? (profile?.lastLogin ?? entry.lastLoginAt ?? entry.updatedAt)
          : (entry.lastLoginAt ?? entry.updatedAt);
        return {
          ...entry,
          avatarUrl,
          lastLoginAt,
          totalLessons,
          completionPercent,
          gemsCount,
          expPoints,
        };
      })
      .sort((a, b) => {
        if (sortBy === 'exp' && b.expPoints !== a.expPoints) {
          return b.expPoints - a.expPoints;
        }
        if (sortBy === 'gems' && b.gemsCount !== a.gemsCount) {
          return b.gemsCount - a.gemsCount;
        }
        if (b.completionPercent !== a.completionPercent) {
          return b.completionPercent - a.completionPercent;
        }
        if (b.expPoints !== a.expPoints) {
          return b.expPoints - a.expPoints;
        }
        if (b.gemsCount !== a.gemsCount) {
          return b.gemsCount - a.gemsCount;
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
        return b.streakDays - a.streakDays;
      });
  }, [
    leaderboard,
    lessons,
    profile?.uid,
    profile?.avatarUrl,
    profile?.lastLogin,
    gemBreakdown.availableGems,
    expBreakdown.totalExp,
    sortBy,
  ]);

  // Assign global rank (1-based) to every entry in the full sorted leaderboard
  const rankedAll = useMemo(() => {
    return normalizedEntries.map((entry, idx) => ({
      ...entry,
      globalRank: idx + 1,
    }));
  }, [normalizedEntries]);

  const currentUserRanked = useMemo(() => {
    if (!profile) return null;
    return rankedAll.find((e) => e.uid === profile.uid) ?? null;
  }, [rankedAll, profile]);

  const avgCompletion = useMemo(() => {
    if (normalizedEntries.length === 0) return 0;
    const sum = normalizedEntries.reduce((acc, e) => acc + e.completionPercent, 0);
    return Math.round(sum / normalizedEntries.length);
  }, [normalizedEntries]);

  const levelCounts = useMemo(() => {
    return {
      ALL: normalizedEntries.length,
      A1: normalizedEntries.filter((e) => e.currentLevel === 'A1').length,
      A2: normalizedEntries.filter((e) => e.currentLevel === 'A2').length,
      B1: normalizedEntries.filter((e) => e.currentLevel === 'B1').length,
      B2: normalizedEntries.filter((e) => e.currentLevel === 'B2').length,
      C1: normalizedEntries.filter((e) => e.currentLevel === 'C1').length,
    };
  }, [normalizedEntries]);

  const presenceByUid = useMemo(() => {
    const map = new Map<string, OnlinePresenceStatus>();
    rankedAll.forEach((entry) => {
      const isMe = Boolean(profile?.uid && entry.uid === profile.uid);
      map.set(entry.uid, getOnlinePresenceStatus(entry, isMe, nowMs));
    });
    return map;
  }, [rankedAll, profile?.uid, nowMs]);

  const onlineCount = useMemo(() => {
    let count = 0;
    presenceByUid.forEach((status) => {
      if (status.isOnline) count += 1;
    });
    return count;
  }, [presenceByUid]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rankedAll.filter((entry) => {
      if (levelFilter !== 'ALL' && entry.currentLevel !== levelFilter) return false;
      if (onlineOnly && !presenceByUid.get(entry.uid)?.isOnline) return false;
      if (q && !entry.displayName.toLowerCase().includes(q)) return false;
      return true;
    });
    return maxRows ? list.slice(0, maxRows) : list;
  }, [rankedAll, levelFilter, onlineOnly, presenceByUid, searchQuery, maxRows]);

  const topThree = useMemo(() => {
    if (compact || onlineOnly || searchQuery.trim() !== '') return [];
    return filteredList.slice(0, 3);
  }, [compact, onlineOnly, searchQuery, filteredList]);

  // --- Compact Dashboard Widget ---
  if (compact) {
    return (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#FF6B00] dark:text-[#FF8524]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Bảng xếp hạng học viên · Top {maxRows ?? 5}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {currentUserRanked ? (
                <>
                  Thứ hạng hiện tại của bạn:{' '}
                  <span className="font-semibold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                    #{currentUserRanked.globalRank}/{rankedAll.length}
                  </span>{' '}
                  ·{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {currentUserRanked.completionPercent}% hoàn thiện
                  </span>
                </>
              ) : (
                'Xếp hạng theo tỷ lệ hoàn thiện tổng hợp (60% bài học + 40% từ vựng)'
              )}
            </p>
          </div>
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] hover:underline whitespace-nowrap self-start sm:self-center"
            >
              Xem toàn bộ bảng xếp hạng
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {leaderboardLoading && filteredList.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : leaderboardError && filteredList.length === 0 ? (
          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/30 space-y-2">
            <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <p>{leaderboardError}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pl-6">
              <button
                type="button"
                onClick={() => void refreshLeaderboard(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] hover:underline"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử tải lại
              </button>
              {quotaExceeded && isAdmin && (
                <a
                  href={FIRESTORE_UPGRADE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Nâng cấp hạn mức Firestore
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Chưa có học viên nào trên bảng xếp hạng
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Hoàn thành từ vựng hoặc bài kiểm tra đầu tiên để ghi danh lên đường bay.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredList.map((entry) => {
              const visual = getRankVisual(entry.globalRank);
              const RankIcon = visual.icon;
              const isMe = profile?.uid === entry.uid;
              const pilotRank = PILOT_RANKS[entry.currentLevel] || PILOT_RANKS.A1;
              const presence = presenceByUid.get(entry.uid) ?? getOnlinePresenceStatus(entry, isMe, nowMs);
              return (
                <div
                  key={entry.uid}
                  className={`py-3 px-3 -mx-3 rounded-xl flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4 transition-colors ${
                    isMe ? 'bg-[#FF6B00]/10 dark:bg-[#FF6B00]/12' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    <div className="w-7 sm:w-8 pt-1.5 flex items-center justify-center shrink-0 tabular-nums">
                      {RankIcon ? (
                        <RankIcon className={`w-4 h-4 ${visual.iconColor}`} />
                      ) : (
                        <span className={`text-xs sm:text-sm font-bold ${visual.numberColor}`}>
                          #{entry.globalRank}
                        </span>
                      )}
                    </div>

                    <LeaderboardAvatar
                      displayName={entry.displayName}
                      avatarUrl={entry.avatarUrl}
                      avatarBg={visual.avatarBg}
                      size="sm"
                      spouseName={spouseByUid.get(entry.uid)?.spouseName}
                      isOnline={presence.isOnline}
                    />

                    <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {entry.displayName}
                      </span>
                      {isMe && (
                        <span className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] shrink-0">
                          (Bạn)
                        </span>
                      )}
                      {presence.isOnline && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>Đang online</span>
                        </span>
                      )}
                      {(() => {
                        const spouse = spouseByUid.get(entry.uid);
                        if (!spouse) return null;
                        return (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 shrink-0">
                            <Heart className="w-3 h-3 fill-current" />
                            <span>Vợ chồng · {spouse.spouseName}</span>
                          </span>
                        );
                      })()}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {profile?.uid && !isMe && (
                        <button
                          type="button"
                          onClick={() =>
                            openDirectMessageWithPeer({
                              uid: entry.uid,
                              displayName: entry.displayName,
                              avatarUrl: entry.avatarUrl,
                              currentLevel: entry.currentLevel,
                            })
                          }
                          title={`Nhắn tin trực tiếp với ${entry.displayName}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Nhắn tin</span>
                        </button>
                      )}
                      {profile?.uid && !isMe && (
                        <button
                          type="button"
                          onClick={() =>
                            openRpsChallengeComposer({
                              opponentUid: entry.uid,
                              opponentName: entry.displayName,
                              opponentGems: entry.gemsCount,
                              source: 'leaderboard',
                            })
                          }
                          title={`Gạ ${entry.displayName} chơi Oẳn Tù Tì cược Ngọc`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#FF6B00] to-[#E55800] hover:from-[#FF7E1F] hover:to-[#FF6B00] text-white text-[11px] font-extrabold shadow-xs transition-all whitespace-nowrap cursor-pointer"
                        >
                          <Swords className="w-3 h-3" />
                          <span>Oẳn Tù Tì</span>
                        </button>
                      )}
                      {profile?.uid && !isMe && (
                        <button
                          type="button"
                          onClick={() =>
                            openCaroChallengeComposer({
                              opponentUid: entry.uid,
                              opponentName: entry.displayName,
                              opponentGems: entry.gemsCount,
                              source: 'leaderboard',
                            })
                          }
                          title={`Gạ ${entry.displayName} chơi Cờ Ca Rô trắc nghiệm A1–A2 cược Ngọc`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-[11px] font-extrabold shadow-xs transition-all whitespace-nowrap cursor-pointer"
                        >
                          <Grid3X3 className="w-3 h-3" />
                          <span>Cờ Ca Rô</span>
                        </button>
                      )}
                      {profile?.uid && !isMe && (
                        <button
                          type="button"
                          onClick={() =>
                            openMountainInviteComposer({
                              partnerUid: entry.uid,
                              partnerName: entry.displayName,
                              partnerEquipped: entry.pilotEquipped,
                            })
                          }
                          title={`Rủ ${entry.displayName} cùng chơi Leo Núi 3D (2 người)`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Mountain className="w-3 h-3" />
                          <span>Leo Núi</span>
                        </button>
                      )}
                      {renderProposalButton(entry, 'sm')}
                      <button
                        type="button"
                        onClick={() => setSelectedPilotEntry(entry)}
                        title={`Xem Phi công 3D của ${entry.displayName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>My Pilot</span>
                      </button>
                      {(() => {
                        const stallCount = stallCountByUid.get(entry.uid) ?? 0;
                        return (
                          <button
                            type="button"
                            onClick={() => setSelectedStallEntry(entry)}
                            title={
                              stallCount > 0
                                ? `Xem Gian hàng của ${entry.displayName} (${stallCount} vật phẩm đang bán)`
                                : `Xem Gian hàng của ${entry.displayName}`
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                              stallCount > 0
                                ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                                : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Store className="w-3 h-3" />
                            <span>Gian hàng{stallCount > 0 ? ` (${stallCount})` : ''}</span>
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFarmTarget({
                            uid: entry.uid,
                            displayName: entry.displayName,
                            currentLevel: entry.currentLevel,
                            globalRank: entry.globalRank,
                          })
                        }
                        title={
                          isMe
                            ? 'Xem trước Nông trại 3D của bạn'
                            : `Ghé thăm Nông trại 3D của ${entry.displayName} để xem & thu hoạch trộm cây chín`
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Sprout className="w-3 h-3" />
                        <span>Nông trại</span>
                      </button>
                    </div>
                    <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1.5">
                      <span>
                        {pilotRank.rankVi} · CEFR {entry.currentLevel} · {entry.completedLessons}/
                        {entry.totalLessons} bài · {entry.learnedVocabCount} từ
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-bold text-sky-600 dark:text-sky-400">
                        <Gem className="w-3 h-3" />
                        {entry.gemsCount.toLocaleString('vi-VN')} Ngọc
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        title="Điểm kinh nghiệm tương tác thực (không tính treo máy)"
                        className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400"
                      >
                        <Zap className="w-3 h-3" />
                        Lv.{getPilotExpLevel(entry.expPoints).level} · {entry.expPoints.toLocaleString('vi-VN')} Exp
                      </span>
                    </div>
                    </div>
                  </div>

                  <div className="w-full sm:w-32 shrink-0 space-y-1 pt-0.5 pl-9 sm:pl-0">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">Hoàn thiện</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {entry.completionPercent}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${visual.barClass}`}
                        style={{ width: `${Math.max(3, entry.completionPercent)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <LeaderboardPilotModal
          entry={selectedPilotEntry}
          liveOwnEquipped={hangarState.equipped}
          isCurrentUser={Boolean(selectedPilotEntry && profile?.uid === selectedPilotEntry.uid)}
          stallCount={selectedPilotEntry ? stallCountByUid.get(selectedPilotEntry.uid) ?? 0 : 0}
          spouseName={
            selectedPilotEntry ? spouseByUid.get(selectedPilotEntry.uid)?.spouseName ?? null : null
          }
          proposalAction={getProposalActionForEntry(selectedPilotEntry)}
          onOpenStall={(entry) => setSelectedStallEntry(entry)}
          onOpenFarm={(entry) =>
            setSelectedFarmTarget({
              uid: entry.uid,
              displayName: entry.displayName,
              currentLevel: entry.currentLevel,
              globalRank: entry.globalRank,
            })
          }
          onInviteMountainClimb={
            profile?.uid
              ? (entry) =>
                  openMountainInviteComposer({
                    partnerUid: entry.uid,
                    partnerName: entry.displayName,
                    partnerEquipped: entry.pilotEquipped,
                  })
              : undefined
          }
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
          onClose={() => setSelectedPilotEntry(null)}
        />

        <PlayerStallModal
          seller={selectedStallEntry}
          onRequireLogin={onRequireLogin}
          onOpenPilot3D={(entry) => setSelectedPilotEntry(entry)}
          onClose={() => setSelectedStallEntry(null)}
        />

        <VisitPlayerFarmModal
          owner={selectedFarmTarget}
          onRequireLogin={onRequireLogin}
          onClose={() => setSelectedFarmTarget(null)}
        />
      </section>
    );
  }

  // --- Full Leaderboard View (Public on AuthPage & Authenticated LeaderboardPage) ---
  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Aviation Header & Live Summary */}
      <section className="bg-gradient-to-br from-[#07111F] via-[#0D1F38] to-[#132B4D] cockpit-grid border border-slate-700/80 rounded-2xl p-4 sm:p-8 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 sm:gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#FF8524]">
              <Plane className="w-3.5 h-3.5 shrink-0" />
              <span>Bảng xếp hạng trực tuyến · Đồng bộ Cloud Firestore</span>
            </div>
            <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white">
              Bảng xếp hạng Phi công học tập
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Tỷ lệ hoàn thiện tổng hợp của từng học viên trên lộ trình CEFR A1–C1 & Chuyên ngành (tính theo 60% bài học đã hoàn thành + 40% từ vựng đã thuộc). Ai cũng có thể theo dõi trước và sau khi đăng nhập.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-700/70 shrink-0 tabular-nums">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <Users className="w-3.5 h-3.5" />
                <span>Học viên tham gia</span>
              </div>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="text-2xl font-extrabold text-white">{rankedAll.length}</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>{onlineCount} đang online</span>
                </span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Hoàn thiện TB</span>
              </div>
              <div className="text-2xl font-extrabold text-[#FF8524]">{avgCompletion}%</div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                <Trophy className="w-3.5 h-3.5" />
                <span>{profile ? 'Thứ hạng của bạn' : 'Tham gia ngay'}</span>
              </div>
              {profile && currentUserRanked ? (
                <div className="text-2xl font-extrabold text-white">
                  #{currentUserRanked.globalRank}
                  <span className="text-sm font-semibold text-[#FF8524] ml-1.5">
                    ({currentUserRanked.completionPercent}%)
                  </span>
                </div>
              ) : profile ? (
                <div className="text-sm font-semibold text-slate-300 mt-1.5">Đang đồng bộ...</div>
              ) : onRequireLogin ? (
                <button
                  type="button"
                  onClick={onRequireLogin}
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] text-white text-xs font-bold hover:bg-[#FF7E1F] transition-colors shadow-[0_0_16px_rgba(255,107,0,0.28)]"
                >
                  Đăng nhập ghi danh
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <div className="text-sm font-semibold text-slate-300 mt-1.5">Khách tham quan</div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Top 3 Podium Cards */}
      {!leaderboardLoading && topThree.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((entry, idx) => {
            const rankInView = levelFilter === 'ALL' ? entry.globalRank : idx + 1;
            const visual = getRankVisual(rankInView);
            const RankIcon = visual.icon;
            const isMe = profile?.uid === entry.uid;
            const pilotRank = PILOT_RANKS[entry.currentLevel] || PILOT_RANKS.A1;
            const presence = presenceByUid.get(entry.uid) ?? getOnlinePresenceStatus(entry, isMe, nowMs);
            return (
              <div
                key={entry.uid}
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3.5 sm:gap-4 ${visual.cardAccent}`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <LeaderboardAvatar
                        displayName={entry.displayName}
                        avatarUrl={entry.avatarUrl}
                        avatarBg={visual.avatarBg}
                        size="md"
                        spouseName={spouseByUid.get(entry.uid)?.spouseName}
                        isOnline={presence.isOnline}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className={`text-xs font-bold ${visual.numberColor}`}>{visual.label}</p>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                              presence.isOnline
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                presence.isOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <span>{presence.label}</span>
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                          {entry.displayName}
                          {isMe && (
                            <span className="ml-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                              (Bạn)
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {pilotRank.rankVi} · CEFR {entry.currentLevel}
                        </p>
                        {(() => {
                          const spouse = spouseByUid.get(entry.uid);
                          if (!spouse) return null;
                          return (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                              <Heart className="w-3 h-3 fill-current shrink-0" />
                              <span className="truncate">Vợ chồng · {spouse.spouseName}</span>
                            </p>
                          );
                        })()}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {profile?.uid && !isMe && (
                            <button
                              type="button"
                              onClick={() =>
                                openDirectMessageWithPeer({
                                  uid: entry.uid,
                                  displayName: entry.displayName,
                                  avatarUrl: entry.avatarUrl,
                                  currentLevel: entry.currentLevel,
                                })
                              }
                              title={`Nhắn tin trực tiếp với ${entry.displayName}`}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/90 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Nhắn tin</span>
                            </button>
                          )}
                          {profile?.uid && !isMe && (
                            <button
                              type="button"
                              onClick={() =>
                                openRpsChallengeComposer({
                                  opponentUid: entry.uid,
                                  opponentName: entry.displayName,
                                  opponentGems: entry.gemsCount,
                                  source: 'leaderboard',
                                })
                              }
                              title={`Gạ ${entry.displayName} chơi Oẳn Tù Tì cược Ngọc`}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF6B00] to-[#E55800] hover:from-[#FF7E1F] hover:to-[#FF6B00] text-white text-xs font-extrabold shadow-xs transition-all whitespace-nowrap cursor-pointer"
                            >
                              <Swords className="w-3.5 h-3.5" />
                              <span>Oẳn Tù Tì</span>
                            </button>
                          )}
                          {profile?.uid && !isMe && (
                            <button
                              type="button"
                              onClick={() =>
                                openMountainInviteComposer({
                                  partnerUid: entry.uid,
                                  partnerName: entry.displayName,
                                  partnerEquipped: entry.pilotEquipped,
                                })
                              }
                              title={`Rủ ${entry.displayName} cùng chơi Leo Núi 3D (2 người)`}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Mountain className="w-3.5 h-3.5" />
                              <span>Leo Núi</span>
                            </button>
                          )}
                          {renderProposalButton(entry, 'md')}
                          <button
                            type="button"
                            onClick={() => setSelectedPilotEntry(entry)}
                            title={`Xem Phi công 3D của ${entry.displayName}`}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50/90 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>My Pilot</span>
                          </button>
                          {(() => {
                            const stallCount = stallCountByUid.get(entry.uid) ?? 0;
                            return (
                              <button
                                type="button"
                                onClick={() => setSelectedStallEntry(entry)}
                                title={
                                  stallCount > 0
                                    ? `Xem Gian hàng của ${entry.displayName} (${stallCount} vật phẩm đang bán)`
                                    : `Xem Gian hàng của ${entry.displayName}`
                                }
                                className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                                  stallCount > 0
                                    ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/90 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                    : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <Store className="w-3.5 h-3.5" />
                                <span>Gian hàng{stallCount > 0 ? ` (${stallCount})` : ''}</span>
                              </button>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedFarmTarget({
                                uid: entry.uid,
                                displayName: entry.displayName,
                                currentLevel: entry.currentLevel,
                                globalRank: entry.globalRank,
                              })
                            }
                            title={
                              isMe
                                ? 'Xem trước Nông trại 3D của bạn'
                                : `Ghé thăm Nông trại 3D của ${entry.displayName} để xem & thu hoạch trộm cây chín`
                            }
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50/90 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Sprout className="w-3.5 h-3.5" />
                            <span>Nông trại</span>
                          </button>
                        </div>
                      </div>
                    </div>
                    {RankIcon && <RankIcon className={`w-5 h-5 shrink-0 ${visual.iconColor}`} />}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="inline-flex items-center gap-1 text-sm font-extrabold text-sky-600 dark:text-sky-400">
                        <Gem className="w-4 h-4 shrink-0" />
                        {entry.gemsCount.toLocaleString('vi-VN')} Ngọc
                      </span>
                      <span
                        title="Điểm kinh nghiệm tương tác học tập thực (không tính thời gian treo máy)"
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-600 dark:text-amber-400"
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        Lv.{getPilotExpLevel(entry.expPoints).level} · {entry.expPoints.toLocaleString('vi-VN')} Exp
                      </span>
                    </div>
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-white shrink-0">
                      {entry.completionPercent}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${visual.barClass}`}
                      style={{ width: `${Math.max(4, entry.completionPercent)}%` }}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      {entry.completedLessons}/{entry.totalLessons} bài
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      {entry.learnedVocabCount} từ
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-amber-500" />
                      {entry.streakDays} ngày
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/70 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1 truncate"
                        title="Tổng thời gian đã truy cập ứng dụng"
                      >
                        <Clock className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span>{formatAccessDurationVi(entry.totalAccessSeconds)}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1 truncate"
                        title="Thời gian đăng nhập lần đầu tiên"
                      >
                        <CalendarClock className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span>{formatTimestampVi(entry.firstLoginAt)}</span>
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between gap-2"
                      title="Thời gian đăng nhập gần nhất"
                    >
                      <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                        <LogIn className="w-3 h-3 text-emerald-500 dark:text-emerald-400 shrink-0" />
                        <span>Gần nhất</span>
                      </span>
                      <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                        {formatTimestampVi(entry.lastLoginAt)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Filter Toolbar & Full Ranking Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-3.5 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          {/* Segmented Level Filter + Online Filter */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto self-start">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70 rounded-xl overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap w-full sm:w-auto">
              {(['ALL', 'A1', 'A2', 'B1', 'B2', 'C1'] as const).map((lvl) => {
                const active = levelFilter === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {lvl === 'ALL' ? 'Tất cả' : lvl} ({levelCounts[lvl]})
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setOnlineOnly((prev) => !prev)}
              aria-pressed={onlineOnly}
              title="Lọc chỉ hiển thị các học viên đang online"
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap tabular-nums cursor-pointer self-start ${
                onlineOnly
                  ? 'border-emerald-500 bg-emerald-600 text-white shadow-xs'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  onlineOnly ? 'bg-white' : 'bg-emerald-500'
                }`}
              />
              <span>Đang online ({onlineCount})</span>
            </button>
          </div>

          {/* Search input, Sort Toggle & Manual Refresh */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
            <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSortBy('completion')}
                className={`px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  sortBy === 'completion'
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Theo % học
              </button>
              <button
                type="button"
                onClick={() => setSortBy('exp')}
                title="Xếp hạng theo Điểm kinh nghiệm (Exp) tương tác thực — không tính thời gian treo máy"
                className={`inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  sortBy === 'exp'
                    ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Zap className="w-3 h-3" />
                Theo Exp
              </button>
              <button
                type="button"
                onClick={() => setSortBy('gems')}
                className={`inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  sortBy === 'gems'
                    ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Gem className="w-3 h-3" />
                Theo Ngọc
              </button>
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên học viên..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              />
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap w-full sm:w-auto pb-0.5 sm:pb-0">
            {profile?.uid && (
              <>
                <button
                  type="button"
                  onClick={() => setAvatarPickerOpen(true)}
                  title="Chọn ảnh đại diện phi công minh họa cho bảng xếp hạng"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500 text-amber-700 dark:text-amber-300 hover:text-white text-xs font-extrabold transition-colors shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Avatar Phi công</span>
                </button>
                <button
                  type="button"
                  onClick={() => openDirectMessageInbox()}
                  title={
                    dmUnreadCount > 0
                      ? `Bạn có ${dmUnreadCount} cuộc trò chuyện có tin nhắn mới`
                      : 'Mở Hộp thư tin nhắn với bạn học'
                  }
                  className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors shrink-0 cursor-pointer ${
                    dmUnreadCount > 0
                      ? 'bg-sky-600 hover:bg-sky-700 border-sky-600 text-white shadow-[0_6px_16px_rgba(2,132,199,0.32)]'
                      : 'bg-sky-500/10 hover:bg-sky-600 border-sky-500/35 text-sky-700 dark:text-sky-300 hover:text-white'
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Tin nhắn</span>
                  {dmUnreadCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-white text-sky-700 text-[11px] font-extrabold inline-flex items-center justify-center tabular-nums">
                      {dmUnreadCount > 99 ? '99+' : dmUnreadCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openMarriageHub(
                      pendingIncomingProposalsCount > 0
                        ? 'incoming'
                        : myMarriage || myActiveEngagement
                          ? 'status'
                          : 'incoming'
                    )
                  }
                  title={
                    pendingIncomingProposalsCount > 0
                      ? `Bạn có ${pendingIncomingProposalsCount} lời cầu hôn đang chờ phản hồi`
                      : 'Mở Hộp Cầu hôn & Tình trạng Hôn nhân'
                  }
                  className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors shrink-0 cursor-pointer ${
                    pendingIncomingProposalsCount > 0
                      ? 'bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 border-rose-500 text-white shadow-[0_6px_16px_rgba(244,63,94,0.32)]'
                      : 'bg-rose-500/10 hover:bg-rose-500 border-rose-500/35 text-rose-600 dark:text-rose-400 hover:text-white'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      pendingIncomingProposalsCount > 0 || myMarriage ? 'fill-current' : ''
                    }`}
                  />
                  <span>{myMarriage ? 'Vợ Chồng' : 'Hộp Cầu hôn'}</span>
                  {pendingIncomingProposalsCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-white text-rose-600 text-[11px] font-extrabold inline-flex items-center justify-center tabular-nums">
                      {pendingIncomingProposalsCount > 99 ? '99+' : pendingIncomingProposalsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openRpsDuelHub()}
                  title={
                    rpsPendingCount > 0
                      ? `Bạn có ${rpsPendingCount} lời mời Oẳn Tù Tì đang chờ phản hồi`
                      : 'Mở hộp kèo & lịch sử đấu Oẳn Tù Tì cược Ngọc'
                  }
                  className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors shrink-0 cursor-pointer ${
                    rpsPendingCount > 0
                      ? 'bg-[#FF6B00] hover:bg-[#E55800] border-[#FF6B00] text-white shadow-[0_6px_16px_rgba(255,107,0,0.32)]'
                      : 'bg-[#FF6B00]/12 hover:bg-[#FF6B00] border-[#FF6B00]/35 text-[#D94E00] dark:text-[#FF8524] hover:text-white'
                  }`}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>Hộp kèo Oẳn Tù Tì</span>
                  {rpsPendingCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold inline-flex items-center justify-center tabular-nums ring-2 ring-white/80">
                      {rpsPendingCount > 99 ? '99+' : rpsPendingCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openCaroDuelHub()}
                  title={
                    caroPendingCount > 0
                      ? `Bạn có ${caroPendingCount} lời mời hoặc lượt đấu Cờ Ca Rô A1–A2 đang chờ`
                      : 'Mở hộp kèo & bàn đấu Cờ Ca Rô A1–A2 cược Ngọc'
                  }
                  className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors shrink-0 cursor-pointer ${
                    caroPendingCount > 0
                      ? 'bg-sky-600 hover:bg-sky-500 border-sky-600 text-white shadow-[0_6px_16px_rgba(14,165,233,0.32)]'
                      : 'bg-sky-500/12 hover:bg-sky-600 border-sky-500/35 text-sky-700 dark:text-sky-300 hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>Hộp kèo Cờ Ca Rô</span>
                  {caroPendingCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold inline-flex items-center justify-center tabular-nums ring-2 ring-white/80">
                      {caroPendingCount > 99 ? '99+' : caroPendingCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openMountainClimbHub()}
                  title={
                    pendingMountainInvitesCount > 0
                      ? `Bạn có ${pendingMountainInvitesCount} lời mời Leo Núi 3D đang chờ`
                      : 'Mở Hộp Leo Núi 3D (2 người)'
                  }
                  className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors shrink-0 cursor-pointer ${
                    pendingMountainInvitesCount > 0
                      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white shadow-[0_6px_16px_rgba(16,185,129,0.32)]'
                      : 'bg-emerald-500/12 hover:bg-emerald-600 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:text-white'
                  }`}
                >
                  <Mountain className="w-3.5 h-3.5" />
                  <span>Hộp Leo Núi</span>
                  {pendingMountainInvitesCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-white text-emerald-700 text-[11px] font-extrabold inline-flex items-center justify-center tabular-nums">
                      {pendingMountainInvitesCount > 99 ? '99+' : pendingMountainInvitesCount}
                    </span>
                  )}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void refreshLeaderboard(true)}
              disabled={leaderboardLoading}
              title="Làm mới bảng xếp hạng"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00]/50 hover:text-[#D94E00] dark:hover:text-[#FF8524] transition-colors disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${leaderboardLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
            </div>
          </div>
        </div>

        {leaderboardError && filteredList.length > 0 && (
          <div className="px-4 sm:px-5 py-3 border-b border-amber-500/25 bg-amber-50/70 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
              Đang hiển thị dữ liệu lưu đệm gần nhất. {leaderboardError}
            </span>
            {quotaExceeded && isAdmin && (
              <a
                href={FIRESTORE_UPGRADE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#D94E00] dark:text-[#FF8524] hover:underline"
              >
                Mở cấu hình Firestore
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {leaderboardLoading && filteredList.length === 0 ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((k) => (
              <div
                key={k}
                className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : leaderboardError && filteredList.length === 0 ? (
          <div className="p-8 text-center space-y-3 max-w-xl mx-auto">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {leaderboardError}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Hệ thống đã tối ưu bộ nhớ đệm cục bộ để giảm tối đa lượt đọc Firestore. Bạn vẫn có thể học toàn bộ 51 bài học bình thường trong thời gian chờ hạn mức tự động đặt lại vào ngày mai.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void refreshLeaderboard(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử tải lại
              </button>
              {quotaExceeded && isAdmin && (
                <>
                  <a
                    href={FIRESTORE_UPGRADE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00]/50"
                  >
                    Nâng cấp hạn mức Firestore
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={FIRESTORE_PRICING_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:underline"
                  >
                    Xem biểu phí Spark / Enterprise
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Trophy className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {rankedAll.length === 0
                ? 'Chưa có học viên nào được ghi nhận trên bảng xếp hạng'
                : 'Không tìm thấy học viên phù hợp với bộ lọc hiện tại'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {rankedAll.length === 0
                ? 'Hãy đăng nhập và bắt đầu học từ vựng hoặc làm bài kiểm tra để trở thành phi công đầu tiên dẫn đầu bảng xếp hạng!'
                : onlineOnly
                  ? 'Hiện không có học viên nào khớp bộ lọc đang online. Thử tắt bộ lọc "Đang online" để xem toàn bộ danh sách.'
                  : 'Thử chọn lại cấp độ "Tất cả" hoặc xóa từ khóa tìm kiếm.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List View (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredList.map((entry, idx) => {
                const displayRank =
                  levelFilter === 'ALL' && !onlineOnly && !searchQuery.trim()
                    ? entry.globalRank
                    : idx + 1;
                const visual = getRankVisual(displayRank);
                const RankIcon = visual.icon;
                const isMe = profile?.uid === entry.uid;
                const pilotRank = PILOT_RANKS[entry.currentLevel] || PILOT_RANKS.A1;
                const newLearnerStatus = getNewLearnerStatus(entry.firstLoginAt, nowMs);
                const presence =
                  presenceByUid.get(entry.uid) ?? getOnlinePresenceStatus(entry, isMe, nowMs);
                const stallCount = stallCountByUid.get(entry.uid) ?? 0;

                return (
                  <div
                    key={entry.uid}
                    className={`p-3.5 space-y-2.5 ${
                      isMe ? 'bg-[#FF6B00]/10 dark:bg-[#FF6B00]/12' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div className="w-7 pt-1 flex items-center justify-center shrink-0 tabular-nums">
                          {RankIcon ? (
                            <RankIcon className={`w-4 h-4 ${visual.iconColor}`} />
                          ) : (
                            <span className={`text-xs font-bold ${visual.numberColor}`}>
                              #{displayRank}
                            </span>
                          )}
                        </div>
                        <LeaderboardAvatar
                          displayName={entry.displayName}
                          avatarUrl={entry.avatarUrl}
                          avatarBg={visual.avatarBg}
                          size="sm"
                          spouseName={spouseByUid.get(entry.uid)?.spouseName}
                          isOnline={presence.isOnline}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {entry.displayName}
                            </span>
                            {isMe && (
                              <span className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
                                (Bạn)
                              </span>
                            )}
                            {newLearnerStatus.isNew && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                <Sparkles className="w-3 h-3" />
                                Mới
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {pilotRank.rankVi} · CEFR {entry.currentLevel}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[11px]">
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                presence.isOnline
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  presence.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                              {presence.isOnline ? 'Online' : presence.detail}
                            </span>
                            {(() => {
                              const spouse = spouseByUid.get(entry.uid);
                              if (!spouse) return null;
                              return (
                                <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                                  <Heart className="w-3 h-3 fill-current" />
                                  {spouse.spouseName}
                                </span>
                              );
                            })()}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums space-y-0.5">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {entry.completionPercent}%
                        </div>
                        <div className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          <Zap className="w-3 h-3" />
                          Lv.{getPilotExpLevel(entry.expPoints).level} · {entry.expPoints.toLocaleString('vi-VN')} Exp
                        </div>
                        <div className="flex items-center justify-end gap-0.5 text-[11px] font-bold text-sky-600 dark:text-sky-400">
                          <Gem className="w-3 h-3" />
                          {entry.gemsCount.toLocaleString('vi-VN')}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${visual.barClass}`}
                          style={{ width: `${Math.max(3, entry.completionPercent)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {entry.completedLessons}/{entry.totalLessons} bài · {entry.learnedVocabCount} từ
                        </span>
                        <span>{formatAccessDurationVi(entry.totalAccessSeconds)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {profile?.uid && !isMe && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              openDirectMessageWithPeer({
                                uid: entry.uid,
                                displayName: entry.displayName,
                                avatarUrl: entry.avatarUrl,
                                currentLevel: entry.currentLevel,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Nhắn tin</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openRpsChallengeComposer({
                                opponentUid: entry.uid,
                                opponentName: entry.displayName,
                                opponentGems: entry.gemsCount,
                                source: 'leaderboard',
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF6B00] to-[#E55800] text-white text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
                          >
                            <Swords className="w-3 h-3" />
                            <span>Oẳn Tù Tì</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openCaroChallengeComposer({
                                opponentUid: entry.uid,
                                opponentName: entry.displayName,
                                opponentGems: entry.gemsCount,
                                source: 'leaderboard',
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 text-white text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
                          >
                            <Grid3X3 className="w-3 h-3" />
                            <span>Cờ Ca Rô</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openMountainInviteComposer({
                                partnerUid: entry.uid,
                                partnerName: entry.displayName,
                                partnerEquipped: entry.pilotEquipped,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
                          >
                            <Mountain className="w-3 h-3" />
                            <span>Leo Núi</span>
                          </button>
                        </>
                      )}
                      {renderProposalButton(entry, 'sm')}
                      <button
                        type="button"
                        onClick={() => setSelectedPilotEntry(entry)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>My Pilot</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedStallEntry(entry)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap cursor-pointer tabular-nums ${
                          stallCount > 0
                            ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Store className="w-3 h-3" />
                        <span>Gian hàng{stallCount > 0 ? ` (${stallCount})` : ''}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFarmTarget({
                            uid: entry.uid,
                            displayName: entry.displayName,
                            currentLevel: entry.currentLevel,
                            globalRank: entry.globalRank,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                      >
                        <Sprout className="w-3 h-3" />
                        <span>Nông trại</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 w-16">Hạng</th>
                  <th className="py-3 px-4 min-w-[240px]">Học viên</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tình trạng</th>
                  <th className="py-3 px-4 whitespace-nowrap">Học viên mới</th>
                  <th className="py-3 px-4 min-w-[210px]">Hoàn thành, Ngọc & Bài học</th>
                  <th className="py-3 px-4 whitespace-nowrap">Kinh nghiệm (Exp) & Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredList.map((entry, idx) => {
                  const displayRank =
                    levelFilter === 'ALL' && !onlineOnly && !searchQuery.trim()
                      ? entry.globalRank
                      : idx + 1;
                  const visual = getRankVisual(displayRank);
                  const RankIcon = visual.icon;
                  const isMe = profile?.uid === entry.uid;
                  const pilotRank = PILOT_RANKS[entry.currentLevel] || PILOT_RANKS.A1;
                  const newLearnerStatus = getNewLearnerStatus(entry.firstLoginAt, nowMs);
                  const presence =
                    presenceByUid.get(entry.uid) ?? getOnlinePresenceStatus(entry, isMe, nowMs);

                  return (
                    <tr
                      key={entry.uid}
                      className={`transition-colors ${
                        isMe
                          ? 'bg-[#FF6B00]/10 dark:bg-[#FF6B00]/12'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3.5 px-4 tabular-nums">
                        <div className="flex items-center gap-1.5">
                          {RankIcon ? (
                            <RankIcon className={`w-4 h-4 ${visual.iconColor}`} />
                          ) : null}
                          <span className={`font-bold ${visual.numberColor}`}>
                            #{displayRank}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <LeaderboardAvatar
                            displayName={entry.displayName}
                            avatarUrl={entry.avatarUrl}
                            avatarBg={visual.avatarBg}
                            size="sm"
                            spouseName={spouseByUid.get(entry.uid)?.spouseName}
                            isOnline={presence.isOnline}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-semibold text-slate-900 dark:text-white truncate">
                                {entry.displayName}
                              </span>
                              {isMe && (
                                <span className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
                                  (Bạn)
                                </span>
                              )}
                              {(() => {
                                const spouse = spouseByUid.get(entry.uid);
                                if (!spouse) return null;
                                return (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                                    <Heart className="w-3 h-3 fill-current" />
                                    <span>Vợ chồng · {spouse.spouseName}</span>
                                  </span>
                                );
                              })()}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {pilotRank.rankVi} · CEFR {entry.currentLevel}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {profile?.uid && !isMe && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openDirectMessageWithPeer({
                                      uid: entry.uid,
                                      displayName: entry.displayName,
                                      avatarUrl: entry.avatarUrl,
                                      currentLevel: entry.currentLevel,
                                    })
                                  }
                                  title={`Nhắn tin trực tiếp với ${entry.displayName}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>Nhắn tin</span>
                                </button>
                              )}
                              {profile?.uid && !isMe && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openRpsChallengeComposer({
                                      opponentUid: entry.uid,
                                      opponentName: entry.displayName,
                                      opponentGems: entry.gemsCount,
                                      source: 'leaderboard',
                                    })
                                  }
                                  title={`Gạ ${entry.displayName} chơi Oẳn Tù Tì cược Ngọc`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#FF6B00] to-[#E55800] hover:from-[#FF7E1F] hover:to-[#FF6B00] text-white text-[11px] font-extrabold shadow-xs transition-all whitespace-nowrap cursor-pointer"
                                >
                                  <Swords className="w-3 h-3" />
                                  <span>Oẳn Tù Tì</span>
                                </button>
                              )}
                              {profile?.uid && !isMe && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCaroChallengeComposer({
                                      opponentUid: entry.uid,
                                      opponentName: entry.displayName,
                                      opponentGems: entry.gemsCount,
                                      source: 'leaderboard',
                                    })
                                  }
                                  title={`Gạ ${entry.displayName} chơi Cờ Ca Rô trắc nghiệm A1–A2 cược Ngọc`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-[11px] font-extrabold shadow-xs transition-all whitespace-nowrap cursor-pointer"
                                >
                                  <Grid3X3 className="w-3 h-3" />
                                  <span>Cờ Ca Rô</span>
                                </button>
                              )}
                              {profile?.uid && !isMe && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openMountainInviteComposer({
                                      partnerUid: entry.uid,
                                      partnerName: entry.displayName,
                                      partnerEquipped: entry.pilotEquipped,
                                    })
                                  }
                                  title={`Rủ ${entry.displayName} cùng chơi Leo Núi 3D (2 người)`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Mountain className="w-3 h-3" />
                                  <span>Leo Núi</span>
                                </button>
                              )}
                              {renderProposalButton(entry, 'sm')}
                              <button
                                type="button"
                                onClick={() => setSelectedPilotEntry(entry)}
                                title={`Xem Phi công 3D của ${entry.displayName}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>My Pilot</span>
                              </button>
                              {(() => {
                                const stallCount = stallCountByUid.get(entry.uid) ?? 0;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedStallEntry(entry)}
                                    title={
                                      stallCount > 0
                                        ? `Xem Gian hàng của ${entry.displayName} (${stallCount} vật phẩm đang bán)`
                                        : `Xem Gian hàng của ${entry.displayName}`
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                                      stallCount > 0
                                        ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                        : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    <Store className="w-3 h-3" />
                                    <span>Gian hàng{stallCount > 0 ? ` (${stallCount})` : ''}</span>
                                  </button>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedFarmTarget({
                                    uid: entry.uid,
                                    displayName: entry.displayName,
                                    currentLevel: entry.currentLevel,
                                    globalRank: entry.globalRank,
                                  })
                                }
                                title={
                                  isMe
                                    ? 'Xem trước Nông trại 3D của bạn'
                                    : `Ghé thăm Nông trại 3D của ${entry.displayName} để xem & thu hoạch trộm cây chín`
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <Sprout className="w-3 h-3" />
                                <span>Nông trại</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          {presence.isOnline ? (
                            <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              <span className="relative flex h-2.5 w-2.5 shrink-0">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                              </span>
                              <span>{presence.label}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                              <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0 ml-[1px]" />
                              <span>{presence.label}</span>
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 pl-[18px] tabular-nums">
                            {presence.detail}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {newLearnerStatus.isNew ? (
                          <span
                            title={`Mới đăng ký dưới 24 giờ (còn khoảng ${newLearnerStatus.remainingHours} giờ)`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
                          >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>Học viên mới</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="space-y-2 max-w-[220px]">
                          <div className="flex items-center justify-between text-xs tabular-nums gap-2">
                            <span className="font-extrabold text-slate-900 dark:text-white">
                              {entry.completionPercent}% ({entry.completedLessons}/{entry.totalLessons} bài)
                            </span>
                            <span className="inline-flex items-center gap-1 font-extrabold text-sky-600 dark:text-sky-400">
                              <Gem className="w-3.5 h-3.5 shrink-0" />
                              {entry.gemsCount.toLocaleString('vi-VN')} Ngọc
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${visual.barClass}`}
                              style={{ width: `${Math.max(3, entry.completionPercent)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                        <div className="flex flex-col gap-1 text-xs text-slate-700 dark:text-slate-200">
                          <span
                            title="Điểm kinh nghiệm (Exp) chỉ tính tương tác học tập thực — không tăng khi treo máy"
                            className="inline-flex items-center gap-1.5 font-extrabold text-amber-600 dark:text-amber-400"
                          >
                            <Zap className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Lv.{getPilotExpLevel(entry.expPoints).level} ·{' '}
                              {entry.expPoints.toLocaleString('vi-VN')} Exp
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-medium text-sky-600 dark:text-sky-400">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Mở app: {formatAccessDurationVi(entry.totalAccessSeconds)}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                            <CalendarClock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                            <span>Đăng nhập lần đầu: {formatTimestampVi(entry.firstLoginAt)}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
                            <LogIn className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>Đăng nhập gần nhất: {formatTimestampVi(entry.lastLoginAt)}</span>
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>

      <LeaderboardPilotModal
        entry={selectedPilotEntry}
        liveOwnEquipped={hangarState.equipped}
        isCurrentUser={Boolean(selectedPilotEntry && profile?.uid === selectedPilotEntry.uid)}
        stallCount={selectedPilotEntry ? stallCountByUid.get(selectedPilotEntry.uid) ?? 0 : 0}
        spouseName={
          selectedPilotEntry ? spouseByUid.get(selectedPilotEntry.uid)?.spouseName ?? null : null
        }
        proposalAction={getProposalActionForEntry(selectedPilotEntry)}
        onOpenStall={(entry) => setSelectedStallEntry(entry)}
        onOpenFarm={(entry) =>
          setSelectedFarmTarget({
            uid: entry.uid,
            displayName: entry.displayName,
            currentLevel: entry.currentLevel,
            globalRank: entry.globalRank,
          })
        }
        onInviteMountainClimb={
          profile?.uid
            ? (entry) =>
                openMountainInviteComposer({
                  partnerUid: entry.uid,
                  partnerName: entry.displayName,
                  partnerEquipped: entry.pilotEquipped,
                })
            : undefined
        }
        onChallengeCaro={
          profile?.uid
            ? (entry) =>
                openCaroChallengeComposer({
                  opponentUid: entry.uid,
                  opponentName: entry.displayName,
                  opponentGems: entry.gemsCount,
                  source: 'leaderboard',
                })
            : undefined
        }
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
        onClose={() => setSelectedPilotEntry(null)}
      />

      <PlayerStallModal
        seller={selectedStallEntry}
        onRequireLogin={onRequireLogin}
        onOpenPilot3D={(entry) => setSelectedPilotEntry(entry)}
        onClose={() => setSelectedStallEntry(null)}
      />

      <VisitPlayerFarmModal
        owner={selectedFarmTarget}
        onRequireLogin={onRequireLogin}
        onClose={() => setSelectedFarmTarget(null)}
      />

      <PilotAvatarPickerModal
        open={avatarPickerOpen}
        currentAvatarUrl={sanitizeAvatarUrl(profile?.avatarUrl)}
        savingUrl={savingPresetAvatarUrl}
        onSelect={handleSelectPresetAvatar}
        onResetDefault={handleResetAvatarDefault}
        onClose={() => setAvatarPickerOpen(false)}
      />
    </div>
  );
}
