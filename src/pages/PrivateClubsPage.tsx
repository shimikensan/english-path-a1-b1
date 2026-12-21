import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRightLeft,
  Award,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Eye,
  FileBarChart2,
  Filter,
  Gem,
  Grid3X3,
  KeyRound,
  Loader2,
  LogOut,
  Megaphone,
  MessageCircle,
  Mountain,
  Pin,
  Plane,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  Sprout,
  Store,
  Swords,
  Trash2,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  AnimatedTabPanel,
  TabActiveIndicator,
  useTabDirection,
} from '../components/MotionTabTransition';
import { useApp } from '../context/AppContext';
import { PILOT_RANKS } from '../data';
import { resolveLeaderboardCurrentGems } from '../data/pilotGearCatalog';
import {
  acceptPrivateClubInvitation,
  cancelPrivateClubInvitation,
  createPrivateClub,
  declinePrivateClubInvitation,
  deleteClubAnnouncement,
  deletePrivateClub,
  joinPrivateClubByCode,
  kickClubMember,
  leavePrivateClub,
  postClubAnnouncement,
  regeneratePrivateClubInviteCode,
  sendPrivateClubInvitation,
  setClubDeputyRole,
  subscribeClubAnnouncements,
  subscribeClubOutgoingInvitations,
  subscribeIncomingClubInvitations,
  subscribeMyPrivateClubs,
  togglePinClubAnnouncement,
  transferClubLeadership,
  updatePrivateClubSettings,
} from '../services/privateClubService';
import { openDirectMessageWithPeer } from '../services/directMessageService';
import { openMountainInviteComposer } from '../services/mountainClimbService';
import { openRpsChallengeComposer } from '../services/rpsService';
import { openCaroChallengeComposer } from '../services/caroService';
import type {
  LeaderboardEntryDoc,
  PrivateClubAnnouncementDoc,
  PrivateClubDoc,
  PrivateClubInvitationDoc,
  PrivateClubRole,
} from '../types';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import {
  getPilotExpLevel,
  resolveLeaderboardExp,
  resolveLeaderboardMonthlyExpForMonth,
  resolveLeaderboardWeeklyExpForWeek,
} from '../utils/experiencePoints';
import {
  formatAccessDurationVi,
  formatIsoWeekKeyShortVi,
  formatMonthKeyShortVi,
  formatTimestampVi,
  getCurrentIsoWeekInfo,
  getCurrentMonthInfo,
  getIsoWeekInfoFromKey,
  getMonthInfoFromKey,
  getRecentIsoWeekKeys,
  getRecentMonthKeys,
  toTimestampMillis,
} from '../utils/helpers';
import {
  LeaderboardPilotModal,
  type RankedLeaderboardEntry,
} from '../components/pilot3d/LeaderboardPilotModal';
import { PlayerStallModal } from '../components/pilot3d/PlayerStallModal';
import { ClubVocabArenaSection } from '../components/clubArena/ClubVocabArenaSection';
import {
  VisitPlayerFarmModal,
  type FarmVisitTarget,
} from '../components/farm/VisitPlayerFarmModal';
import {
  ClubAnnouncementModal,
  ConfirmClubActionModal,
  CreateClubModal,
  EditClubSettingsModal,
  InviteClubMemberModal,
  JoinClubModal,
} from '../components/PrivateClubModals';
import { PrivateClubReportModal } from '../components/PrivateClubReportModal';
import { PrivateClubMonthlyHallOfFame } from '../components/PrivateClubMonthlyHallOfFame';
import { PrivateClubWeeklyHallOfFame } from '../components/PrivateClubWeeklyHallOfFame';

type ClubSortBy = 'weeklyExp' | 'monthlyExp' | 'totalExp' | 'gems' | 'completion';
type HonorPeriod = 'week' | 'month';
type RosterWeeklyFilter = 'all' | 'active' | 'inactive' | 'officers';

const ONLINE_THRESHOLD_MS = 5 * 60 * 1000;

interface ClubMemberRow extends RankedLeaderboardEntry {
  clubRole: PrivateClubRole;
  totalExp: number;
  weeklyExpResolved: number;
  monthlyExpResolved: number;
  expLevel: number;
  expTitleVi: string;
  isMe: boolean;
  isOnline: boolean;
  presenceDetail: string;
  spouseName: string | null;
  stallCount: number;
  hasLeaderboardRecord: boolean;
  unsyncedExpDelta: number;
}

function normalizeVietnameseSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getPresenceInfo(
  entry: { updatedAt?: unknown; lastLoginAt?: unknown },
  isMe: boolean,
  nowMs: number
): { isOnline: boolean; detail: string } {
  if (isMe) return { isOnline: true, detail: 'Đang hoạt động' };
  const updatedMs = toTimestampMillis(entry.updatedAt);
  const lastLoginMs = toTimestampMillis(entry.lastLoginAt);
  const lastMs =
    updatedMs !== null && lastLoginMs !== null
      ? Math.max(updatedMs, lastLoginMs)
      : updatedMs ?? lastLoginMs;
  if (lastMs === null) return { isOnline: false, detail: 'Chưa ghi nhận' };
  const diff = Math.max(0, nowMs - lastMs);
  if (diff <= ONLINE_THRESHOLD_MS) {
    const mins = Math.floor(diff / 60_000);
    return { isOnline: true, detail: mins < 1 ? 'Vừa hoạt động' : `${mins} phút trước` };
  }
  if (diff < 3_600_000) {
    return { isOnline: false, detail: `${Math.max(1, Math.floor(diff / 60_000))} phút trước` };
  }
  if (diff < 86_400_000) {
    return { isOnline: false, detail: `${Math.max(1, Math.floor(diff / 3_600_000))} giờ trước` };
  }
  return { isOnline: false, detail: `${Math.max(1, Math.floor(diff / 86_400_000))} ngày trước` };
}

function roleLabelVi(role: PrivateClubRole): string {
  if (role === 'leader') return 'Trưởng nhóm';
  if (role === 'deputy') return 'Phó nhóm';
  return 'Thành viên';
}

export function PrivateClubsPage() {
  const {
    profile,
    firebaseUser,
    leaderboard,
    refreshLeaderboard,
    hangarState,
    gemBreakdown,
    expBreakdown,
    activeMarriages,
    activeMarketListings,
    addToast,
  } = useApp();

  const myUid = profile?.uid ?? firebaseUser?.uid ?? '';
  const myName = profile?.fullName || firebaseUser?.displayName || 'Phi công tập sự';

  const [myClubs, setMyClubs] = useState<PrivateClubDoc[]>([]);
  const [clubsLoading, setClubsLoading] = useState(true);
  const [selectedClubId, setSelectedClubId] = useState<string>('');
  const [announcements, setAnnouncements] = useState<PrivateClubAnnouncementDoc[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(false);

  const [honorPeriod, setHonorPeriod] = useState<HonorPeriod>('week');
  const honorPeriodDirection = useTabDirection(honorPeriod, ['week', 'month'] as const);
  const [selectedWeekKey, setSelectedWeekKey] = useState<string>(() => getCurrentIsoWeekInfo().weekKey);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => getCurrentMonthInfo().monthKey);
  const [rosterWeeklyFilter, setRosterWeeklyFilter] = useState<RosterWeeklyFilter>('all');
  const [sortBy, setSortBy] = useState<ClubSortBy>('weeklyExp');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [busyMemberUid, setBusyMemberUid] = useState<string | null>(null);
  const [arenaRequestedOpponentUid, setArenaRequestedOpponentUid] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [incomingInvites, setIncomingInvites] = useState<PrivateClubInvitationDoc[]>([]);
  const [outgoingInvites, setOutgoingInvites] = useState<PrivateClubInvitationDoc[]>([]);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'danger' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Leaderboard-grade interactive modals
  const [inspectedPilot, setInspectedPilot] = useState<RankedLeaderboardEntry | null>(null);
  const [stallSeller, setStallSeller] = useState<RankedLeaderboardEntry | null>(null);
  const [farmTarget, setFarmTarget] = useState<FarmVisitTarget | null>(null);

  const weekInfo = useMemo(() => getCurrentIsoWeekInfo(new Date(nowMs)), [nowMs]);
  const selectedWeekInfo = useMemo(
    () => getIsoWeekInfoFromKey(selectedWeekKey, new Date(nowMs)),
    [selectedWeekKey, nowMs]
  );
  const isViewingCurrentWeek = selectedWeekKey === weekInfo.weekKey;
  const monthInfo = useMemo(() => getCurrentMonthInfo(new Date(nowMs)), [nowMs]);
  const selectedMonthInfo = useMemo(
    () => getMonthInfoFromKey(selectedMonthKey, new Date(nowMs)),
    [selectedMonthKey, nowMs]
  );
  const isViewingCurrentMonth = selectedMonthKey === monthInfo.monthKey;
  const quickMonthKeys = useMemo(() => getRecentMonthKeys(12, new Date(nowMs)), [nowMs]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Subscribe to user's private clubs
  useEffect(() => {
    if (!myUid) {
      setMyClubs([]);
      setClubsLoading(false);
      return;
    }
    setClubsLoading(true);
    const unsub = subscribeMyPrivateClubs(
      myUid,
      (clubs) => {
        setMyClubs(clubs);
        setClubsLoading(false);
        setSelectedClubId((prev) => {
          if (prev && clubs.some((c) => c.clubId === prev)) return prev;
          return clubs[0]?.clubId ?? '';
        });
      },
      (err) => {
        console.error('Failed to subscribe private clubs:', err);
        setClubsLoading(false);
      }
    );
    return unsub;
  }, [myUid]);

  const activeClub = useMemo(
    () => myClubs.find((c) => c.clubId === selectedClubId) ?? myClubs[0] ?? null,
    [myClubs, selectedClubId]
  );

  // Subscribe to announcements of active club
  useEffect(() => {
    if (!activeClub?.clubId) {
      setAnnouncements([]);
      setAnnouncementsLoading(false);
      return;
    }
    setAnnouncementsLoading(true);
    const unsub = subscribeClubAnnouncements(
      activeClub.clubId,
      (items) => {
        setAnnouncements(items);
        setAnnouncementsLoading(false);
      },
      (err) => {
        console.error('Failed to subscribe club announcements:', err);
        setAnnouncementsLoading(false);
      }
    );
    return unsub;
  }, [activeClub?.clubId]);

  const myRole: PrivateClubRole = useMemo(() => {
    if (!activeClub || !myUid) return 'member';
    if (activeClub.leaderUid === myUid) return 'leader';
    if (activeClub.deputyUids.includes(myUid)) return 'deputy';
    return 'member';
  }, [activeClub, myUid]);

  const isLeader = myRole === 'leader';
  const isOfficer = myRole === 'leader' || myRole === 'deputy';

  // Subscribe to incoming direct club invitations for current user
  useEffect(() => {
    if (!myUid) {
      setIncomingInvites([]);
      return;
    }
    const unsub = subscribeIncomingClubInvitations(
      myUid,
      (items) => setIncomingInvites(items),
      (err) => console.error('Failed to subscribe incoming club invitations:', err)
    );
    return unsub;
  }, [myUid]);

  // Subscribe to outgoing club invitations (only officers manage invites)
  useEffect(() => {
    if (!isOfficer || !activeClub?.clubId) {
      setOutgoingInvites([]);
      return;
    }
    const unsub = subscribeClubOutgoingInvitations(
      activeClub.clubId,
      (items) => setOutgoingInvites(items),
      (err) => console.error('Failed to subscribe outgoing club invitations:', err)
    );
    return unsub;
  }, [isOfficer, activeClub?.clubId]);

  const pendingOutgoingCount = useMemo(() => {
    if (!activeClub) return 0;
    const memberSet = new Set(activeClub.memberUids);
    return outgoingInvites.filter(
      (inv) => inv.status === 'pending' && !memberSet.has(inv.inviteeUid)
    ).length;
  }, [activeClub, outgoingInvites]);

  // Lookup maps from AppContext (zero extra Firestore reads)
  const leaderboardByUid = useMemo(() => {
    const map = new Map<string, { entry: LeaderboardEntryDoc; globalRank: number }>();
    leaderboard.forEach((entry, idx) => {
      map.set(entry.uid, { entry, globalRank: idx + 1 });
    });
    return map;
  }, [leaderboard]);

  const spouseByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of activeMarriages) {
      if (m.status !== 'married') continue;
      const liveBrideName = leaderboardByUid.get(m.brideUid)?.entry.displayName || m.brideName;
      const liveGroomName = leaderboardByUid.get(m.groomUid)?.entry.displayName || m.groomName;
      map.set(m.groomUid, liveBrideName);
      map.set(m.brideUid, liveGroomName);
    }
    return map;
  }, [activeMarriages, leaderboardByUid]);

  const stallCountByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const listing of activeMarketListings) {
      if (listing.status !== 'active') continue;
      map.set(listing.sellerUid, (map.get(listing.sellerUid) ?? 0) + 1);
    }
    return map;
  }, [activeMarketListings]);

  // Build full Leaderboard-grade member roster for activeClub
  const liveMyTotalExp = Math.max(0, Math.floor(expBreakdown.totalExp));
  const liveMyAvailableGems = Math.max(0, Math.floor(gemBreakdown.availableGems));

  const clubMembers = useMemo<ClubMemberRow[]>(() => {
    if (!activeClub) return [];
    return activeClub.memberUids.map((uid) => {
      const lbMatch = leaderboardByUid.get(uid);
      const isMe = uid === myUid;
      const clubRole: PrivateClubRole =
        activeClub.leaderUid === uid
          ? 'leader'
          : activeClub.deputyUids.includes(uid)
            ? 'deputy'
            : 'member';

      if (lbMatch) {
        const entry = lbMatch.entry;
        const syncedTotalExp = resolveLeaderboardExp(entry);
        const totalExp = isMe ? Math.max(syncedTotalExp, liveMyTotalExp) : syncedTotalExp;
        const unsyncedExpDelta = isMe ? Math.max(0, liveMyTotalExp - syncedTotalExp) : 0;
        const gemsCount = isMe ? liveMyAvailableGems : resolveLeaderboardCurrentGems(entry);
        const weeklyExpResolved =
          resolveLeaderboardWeeklyExpForWeek(entry, selectedWeekKey) +
          (selectedWeekKey === weekInfo.weekKey ? unsyncedExpDelta : 0);
        const monthlyExpResolved =
          resolveLeaderboardMonthlyExpForMonth(entry, selectedMonthKey) +
          (selectedMonthKey === monthInfo.monthKey ? unsyncedExpDelta : 0);
        const expInfo = getPilotExpLevel(totalExp);
        const presence = getPresenceInfo(entry, isMe, nowMs);
        return {
          ...entry,
          displayName: isMe ? myName : entry.displayName,
          globalRank: lbMatch.globalRank,
          gemsCount,
          clubRole,
          totalExp,
          weeklyExpResolved,
          monthlyExpResolved,
          expLevel: expInfo.level,
          expTitleVi: expInfo.titleVi,
          isMe,
          isOnline: presence.isOnline,
          presenceDetail: presence.detail,
          spouseName: spouseByUid.get(uid) ?? null,
          stallCount: stallCountByUid.get(uid) ?? 0,
          hasLeaderboardRecord: true,
          unsyncedExpDelta,
        };
      }

      const fallbackName =
        uid === activeClub.leaderUid
          ? activeClub.leaderName
          : isMe
            ? myName
            : `Thành viên ${uid.slice(0, 6)}`;
      const fallbackExp = isMe ? liveMyTotalExp : 0;
      const expInfo = getPilotExpLevel(fallbackExp);
      return {
        uid,
        displayName: fallbackName,
        currentLevel: isMe ? (profile?.currentLevel ?? 'A1') : 'A1',
        completedLessons: 0,
        totalLessons: 1,
        completionPercent: 0,
        learnedVocabCount: 0,
        averageQuizScore: 0,
        streakDays: isMe ? (profile?.streakDays ?? 0) : 0,
        isPublic: true,
        globalRank: leaderboard.length + 1,
        gemsCount: isMe ? liveMyAvailableGems : 0,
        clubRole,
        totalExp: fallbackExp,
        weeklyExpResolved: 0,
        monthlyExpResolved: 0,
        expLevel: expInfo.level,
        expTitleVi: expInfo.titleVi,
        isMe,
        isOnline: isMe,
        presenceDetail: isMe ? 'Đang hoạt động' : 'Chưa đồng bộ BXH',
        spouseName: spouseByUid.get(uid) ?? null,
        stallCount: stallCountByUid.get(uid) ?? 0,
        hasLeaderboardRecord: false,
        unsyncedExpDelta: 0,
      };
    });
  }, [
    activeClub,
    leaderboardByUid,
    leaderboard.length,
    myUid,
    myName,
    liveMyTotalExp,
    liveMyAvailableGems,
    profile?.currentLevel,
    profile?.streakDays,
    weekInfo.weekKey,
    selectedWeekKey,
    monthInfo.monthKey,
    selectedMonthKey,
    nowMs,
    spouseByUid,
    stallCountByUid,
  ]);

  const quickWeekKeys = useMemo(() => {
    const keySet = new Set<string>(getRecentIsoWeekKeys(16, new Date(nowMs)));
    keySet.add(weekInfo.weekKey);
    keySet.add(selectedWeekKey);
    for (const m of clubMembers) {
      if (m.weeklyExpWeekKey && /^[0-9]{4}-W[0-5][0-9]$/.test(m.weeklyExpWeekKey)) {
        keySet.add(m.weeklyExpWeekKey);
      }
      if (m.weeklyExpHistory) {
        for (const k of Object.keys(m.weeklyExpHistory)) {
          if (/^[0-9]{4}-W[0-5][0-9]$/.test(k)) {
            keySet.add(k);
          }
        }
      }
    }
    return Array.from(keySet).sort((a, b) => b.localeCompare(a));
  }, [clubMembers, weekInfo.weekKey, selectedWeekKey, nowMs]);

  const selectedWeekIndex = quickWeekKeys.indexOf(selectedWeekKey);
  const canGoNewerWeek = selectedWeekIndex > 0;
  const canGoOlderWeek = selectedWeekIndex >= 0 && selectedWeekIndex < quickWeekKeys.length - 1;

  // Weekly / Monthly Hall of Fame Ranking
  const honorRankedMembers = useMemo(() => {
    const copy = [...clubMembers];
    copy.sort((a, b) => {
      const aPrimary = honorPeriod === 'week' ? a.weeklyExpResolved : a.monthlyExpResolved;
      const bPrimary = honorPeriod === 'week' ? b.weeklyExpResolved : b.monthlyExpResolved;
      if (bPrimary !== aPrimary) return bPrimary - aPrimary;
      if (b.totalExp !== a.totalExp) return b.totalExp - a.totalExp;
      return b.completionPercent - a.completionPercent;
    });
    return copy;
  }, [clubMembers, honorPeriod]);

  const honorSummary = useMemo(() => {
    let totalPeriodExp = 0;
    let activeContributors = 0;
    for (const m of clubMembers) {
      const val = honorPeriod === 'week' ? m.weeklyExpResolved : m.monthlyExpResolved;
      totalPeriodExp += val;
      if (val > 0) activeContributors += 1;
    }
    const avgPeriodExp = clubMembers.length > 0 ? Math.round(totalPeriodExp / clubMembers.length) : 0;
    return { totalPeriodExp, activeContributors, avgPeriodExp };
  }, [clubMembers, honorPeriod]);

  const weeklyRosterCounts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let officers = 0;
    for (const m of clubMembers) {
      if (m.weeklyExpResolved > 0) active += 1;
      else inactive += 1;
      if (m.clubRole === 'leader' || m.clubRole === 'deputy') officers += 1;
    }
    return { active, inactive, officers };
  }, [clubMembers]);

  // Filtered & Sorted Member Roster
  const displayedMembers = useMemo(() => {
    const q = normalizeVietnameseSearch(searchQuery);
    const filtered = clubMembers.filter((m) => {
      if (q && !normalizeVietnameseSearch(m.displayName).includes(q)) return false;
      if (rosterWeeklyFilter === 'active') return m.weeklyExpResolved > 0;
      if (rosterWeeklyFilter === 'inactive') return m.weeklyExpResolved === 0;
      if (rosterWeeklyFilter === 'officers') {
        return m.clubRole === 'leader' || m.clubRole === 'deputy';
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'weeklyExp') {
        if (b.weeklyExpResolved !== a.weeklyExpResolved) return b.weeklyExpResolved - a.weeklyExpResolved;
        if (b.totalExp !== a.totalExp) return b.totalExp - a.totalExp;
        return b.gemsCount - a.gemsCount;
      }
      if (sortBy === 'monthlyExp') {
        if (b.monthlyExpResolved !== a.monthlyExpResolved) return b.monthlyExpResolved - a.monthlyExpResolved;
        if (b.totalExp !== a.totalExp) return b.totalExp - a.totalExp;
        return b.gemsCount - a.gemsCount;
      }
      if (sortBy === 'totalExp') {
        if (b.totalExp !== a.totalExp) return b.totalExp - a.totalExp;
        if (b.weeklyExpResolved !== a.weeklyExpResolved) return b.weeklyExpResolved - a.weeklyExpResolved;
        return b.completionPercent - a.completionPercent;
      }
      if (sortBy === 'gems') {
        if (b.gemsCount !== a.gemsCount) return b.gemsCount - a.gemsCount;
        return b.totalExp - a.totalExp;
      }
      // completion
      if (b.completionPercent !== a.completionPercent) return b.completionPercent - a.completionPercent;
      if (b.completedLessons !== a.completedLessons) return b.completedLessons - a.completedLessons;
      return b.totalExp - a.totalExp;
    });
    return sorted;
  }, [clubMembers, searchQuery, rosterWeeklyFilter, sortBy]);

  const handleCopyCode = async () => {
    if (!activeClub?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(activeClub.inviteCode);
      setCopiedCode(true);
      addToast('success', `Đã sao chép mã Club: ${activeClub.inviteCode}`);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      addToast('info', `Mã Club của bạn là: ${activeClub.inviteCode}`);
    }
  };

  const handleRefreshStats = async () => {
    if (refreshingStats) return;
    setRefreshingStats(true);
    try {
      await refreshLeaderboard(true);
      addToast('success', 'Đã cập nhật dữ liệu kinh nghiệm & thành viên mới nhất.');
    } finally {
      setRefreshingStats(false);
    }
  };

  const handleCreateClub = async (data: {
    name: string;
    description: string;
    maxMembers: number;
  }) => {
    if (!myUid) return;
    const created = await createPrivateClub({
      ...data,
      leaderUid: myUid,
      leaderName: myName,
    });
    setSelectedClubId(created.clubId);
    setCreateOpen(false);
    addToast('success', `Tạo Club "${created.name}" thành công! Mã tham gia: ${created.inviteCode}`);
  };

  const handleJoinClub = async (code: string) => {
    if (!myUid) return;
    const result = await joinPrivateClubByCode({
      inviteCode: code,
      uid: myUid,
      existingClubIds: myClubs.map((c) => c.clubId),
    });
    setSelectedClubId(result.clubId);
    setJoinOpen(false);
    if (result.alreadyMember) {
      addToast('info', `Bạn đã là thành viên của Club "${result.clubName}".`);
    } else {
      addToast('success', `Chào mừng bạn gia nhập Club "${result.clubName}"!`);
    }
  };

  const handleSendClubInvite = async (
    learner: { uid: string; displayName: string },
    message: string
  ) => {
    if (!activeClub || !myUid || !isOfficer) return;
    try {
      await sendPrivateClubInvitation({
        clubId: activeClub.clubId,
        clubName: activeClub.name,
        inviteCode: activeClub.inviteCode,
        inviterUid: myUid,
        inviterName: myName,
        inviterRole: isLeader ? 'leader' : 'deputy',
        inviteeUid: learner.uid,
        inviteeName: learner.displayName,
        message,
      });
      addToast('success', `Đã gửi lời mời tới ${learner.displayName}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể gửi lời mời lúc này.');
    }
  };

  const handleCancelClubInvite = async (invitationId: string, inviteeName: string) => {
    try {
      await cancelPrivateClubInvitation(invitationId);
      addToast('info', `Đã thu hồi lời mời gửi tới ${inviteeName}.`);
    } catch {
      addToast('error', 'Không thể thu hồi lời mời lúc này.');
    }
  };

  const handleAcceptClubInvite = async (invitation: PrivateClubInvitationDoc) => {
    if (!myUid) return;
    setBusyInviteId(invitation.invitationId);
    try {
      const result = await acceptPrivateClubInvitation({
        invitation,
        uid: myUid,
        existingClubIds: myClubs.map((c) => c.clubId),
      });
      setSelectedClubId(result.clubId);
      if (result.alreadyMember) {
        addToast('info', `Bạn đã là thành viên của Club "${result.clubName}".`);
      } else {
        addToast('success', `Chào mừng bạn gia nhập Club "${result.clubName}"!`);
      }
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể chấp nhận lời mời lúc này.');
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleDeclineClubInvite = async (invitation: PrivateClubInvitationDoc) => {
    setBusyInviteId(invitation.invitationId);
    try {
      await declinePrivateClubInvitation(invitation.invitationId);
      addToast('info', `Đã từ chối lời mời tham gia Club "${invitation.clubName}".`);
    } catch {
      addToast('error', 'Không thể từ chối lời mời lúc này.');
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleCopyInviteMessage = async () => {
    if (!activeClub) return;
    const text = `Mời bạn tham gia Club học tiếng Anh "${activeClub.name}" trên Cậu bé Pilot! Mã số vào nhóm: ${activeClub.inviteCode}`;
    try {
      await navigator.clipboard.writeText(text);
      addToast('success', 'Đã sao chép tin nhắn mời kèm mã số Club.');
    } catch {
      addToast('info', text);
    }
  };

  const handleSaveClubSettings = async (data: {
    name: string;
    description: string;
    maxMembers: number;
  }) => {
    if (!activeClub) return;
    await updatePrivateClubSettings({
      clubId: activeClub.clubId,
      inviteCode: activeClub.inviteCode,
      currentMemberCount: activeClub.memberUids.length,
      ...data,
    });
    setSettingsOpen(false);
    addToast('success', 'Đã cập nhật thông tin Club.');
  };

  const handleRegenerateCode = () => {
    if (!activeClub || !isLeader) return;
    setConfirmState({
      title: 'Tạo mã tham gia mới?',
      message: `Mã hiện tại (${activeClub.inviteCode}) sẽ ngừng hoạt động ngay lập tức. Các thành viên đã ở trong nhóm vẫn giữ nguyên quyền truy cập.`,
      confirmLabel: 'Đổi mã mới',
      tone: 'primary',
      onConfirm: async () => {
        setRegeneratingCode(true);
        try {
          const newCode = await regeneratePrivateClubInviteCode({
            clubId: activeClub.clubId,
            oldCode: activeClub.inviteCode,
            clubName: activeClub.name,
            leaderUid: activeClub.leaderUid,
          });
          addToast('success', `Đã đổi mã tham gia mới: ${newCode}`);
        } catch (err) {
          addToast('error', err instanceof Error ? err.message : 'Không thể đổi mã Club.');
        } finally {
          setRegeneratingCode(false);
        }
      },
    });
  };

  const handlePostAnnouncement = async (data: {
    title: string;
    content: string;
    priority: 'normal' | 'important';
    pinned: boolean;
  }) => {
    if (!activeClub || !myUid || !isOfficer) return;
    await postClubAnnouncement({
      clubId: activeClub.clubId,
      title: data.title,
      content: data.content,
      priority: data.priority,
      pinned: data.pinned,
      authorUid: myUid,
      authorName: myName,
      authorRole: isLeader ? 'leader' : 'deputy',
    });
    setAnnouncementOpen(false);
    addToast('success', 'Đã gửi thông báo tới toàn bộ thành viên trong Club.');
  };

  const handleTogglePinAnnouncement = async (ann: PrivateClubAnnouncementDoc) => {
    if (!activeClub) return;
    try {
      await togglePinClubAnnouncement({
        clubId: activeClub.clubId,
        announcementId: ann.announcementId,
        pinned: !ann.pinned,
      });
      addToast('success', ann.pinned ? 'Đã bỏ ghim thông báo.' : 'Đã ghim thông báo lên đầu.');
    } catch {
      addToast('error', 'Không thể cập nhật trạng thái ghim thông báo.');
    }
  };

  const handleDeleteAnnouncement = (ann: PrivateClubAnnouncementDoc) => {
    if (!activeClub) return;
    setConfirmState({
      title: 'Xóa thông báo này?',
      message: `Thông báo "${ann.title}" sẽ bị xóa khỏi bảng tin của Club.`,
      confirmLabel: 'Xóa thông báo',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await deleteClubAnnouncement({
            clubId: activeClub.clubId,
            announcementId: ann.announcementId,
          });
          addToast('success', 'Đã xóa thông báo.');
        } catch {
          addToast('error', 'Bạn không có quyền xóa thông báo này.');
        }
      },
    });
  };

  const handleToggleDeputy = async (member: ClubMemberRow) => {
    if (!activeClub || !isLeader || member.clubRole === 'leader') return;
    const makeDeputy = member.clubRole !== 'deputy';
    if (makeDeputy && activeClub.deputyUids.length >= 20) {
      addToast('error', 'Mỗi Club chỉ được chỉ định tối đa 20 Phó nhóm.');
      return;
    }
    setBusyMemberUid(member.uid);
    try {
      await setClubDeputyRole({
        clubId: activeClub.clubId,
        targetUid: member.uid,
        makeDeputy,
      });
      addToast(
        'success',
        makeDeputy
          ? `Đã chỉ định ${member.displayName} làm Phó nhóm.`
          : `Đã gỡ vai trò Phó nhóm của ${member.displayName}.`
      );
    } catch {
      addToast('error', 'Không thể cập nhật vai trò Phó nhóm.');
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleKickMember = (member: ClubMemberRow) => {
    if (!activeClub || !isOfficer) return;
    setConfirmState({
      title: 'Mời thành viên ra khỏi nhóm?',
      message: `Bạn có chắc muốn mời ${member.displayName} (${roleLabelVi(member.clubRole)}) ra khỏi Club "${activeClub.name}"? Họ sẽ cần mã số nếu muốn tham gia lại.`,
      confirmLabel: 'Mời ra khỏi nhóm',
      tone: 'danger',
      onConfirm: async () => {
        setBusyMemberUid(member.uid);
        try {
          await kickClubMember({
            clubId: activeClub.clubId,
            targetUid: member.uid,
            actorIsLeader: isLeader,
          });
          addToast('success', `Đã mời ${member.displayName} ra khỏi Club.`);
        } catch {
          addToast('error', 'Không thể mời thành viên này ra khỏi nhóm.');
        } finally {
          setBusyMemberUid(null);
        }
      },
    });
  };

  const handleTransferLeadership = (member: ClubMemberRow) => {
    if (!activeClub || !isLeader || member.uid === myUid) return;
    setConfirmState({
      title: 'Chuyển quyền Trưởng nhóm?',
      message: `Bạn sẽ chuyển quyền Trưởng nhóm Club "${activeClub.name}" cho ${member.displayName}. Bạn vẫn ở lại nhóm với vai trò Thành viên.`,
      confirmLabel: 'Chuyển Trưởng nhóm',
      tone: 'primary',
      onConfirm: async () => {
        setBusyMemberUid(member.uid);
        try {
          await transferClubLeadership({
            clubId: activeClub.clubId,
            inviteCode: activeClub.inviteCode,
            newLeaderUid: member.uid,
            newLeaderName: member.displayName,
          });
          addToast('success', `Đã chuyển quyền Trưởng nhóm cho ${member.displayName}.`);
        } catch {
          addToast('error', 'Không thể chuyển quyền Trưởng nhóm.');
        } finally {
          setBusyMemberUid(null);
        }
      },
    });
  };

  const handleLeaveClub = () => {
    if (!activeClub || !myUid || isLeader) return;
    setConfirmState({
      title: 'Rời khỏi Club này?',
      message: `Bạn sẽ rời khỏi "${activeClub.name}" và không còn xem được thông báo hoặc bảng vinh danh của nhóm cho tới khi nhập lại mã mời.`,
      confirmLabel: 'Rời nhóm',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await leavePrivateClub({ clubId: activeClub.clubId, uid: myUid });
          addToast('info', `Bạn đã rời khỏi Club "${activeClub.name}".`);
        } catch {
          addToast('error', 'Không thể rời khỏi Club lúc này.');
        }
      },
    });
  };

  const handleDeleteClub = () => {
    if (!activeClub || !isLeader) return;
    setConfirmState({
      title: 'Giải tán & xóa vĩnh viễn Club?',
      message: `Toàn bộ thông báo và mã mời (${activeClub.inviteCode}) của "${activeClub.name}" sẽ bị xóa vĩnh viễn. Hành động này không thể hoàn tác.`,
      confirmLabel: 'Giải tán Club',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await deletePrivateClub({
            clubId: activeClub.clubId,
            inviteCode: activeClub.inviteCode,
          });
          addToast('info', `Đã giải tán Club "${activeClub.name}".`);
        } catch {
          addToast('error', 'Không thể giải tán Club lúc này.');
        }
      },
    });
  };

  const canKickTarget = (member: ClubMemberRow): boolean => {
    if (member.isMe) return false;
    if (isLeader) return member.clubRole !== 'leader';
    if (myRole === 'deputy') return member.clubRole === 'member';
    return false;
  };

  const topThree = honorRankedMembers.slice(0, 3);
  const podiumOrder = topThree.map((member, index) => ({
    member,
    rank: index + 1,
  }));

  return (
    <div className="space-y-6 pb-8">
      {/* Top Action Bar & Club Switcher */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Club riêng & Bảng Vinh danh Kinh nghiệm
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Tạo nhóm học tập riêng tư bằng mã số, theo dõi điểm Exp thực tế theo tuần và tháng để vinh danh thành viên chăm chỉ nhất.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setJoinOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#FF6B00]" />
              <span>Nhập mã vào Club</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55E00] text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo Club riêng</span>
            </button>
          </div>
        </div>

        {/* Joined Club Tabs */}
        {myClubs.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {myClubs.map((club) => {
              const selected = activeClub?.clubId === club.clubId;
              const role: PrivateClubRole =
                club.leaderUid === myUid
                  ? 'leader'
                  : club.deputyUids.includes(myUid)
                    ? 'deputy'
                    : 'member';
              return (
                <button
                  key={club.clubId}
                  type="button"
                  onClick={() => setSelectedClubId(club.clubId)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#FF6B00] bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524]'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {role === 'leader' ? (
                    <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  ) : role === 'deputy' ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  ) : (
                    <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span className="max-w-[180px] truncate">{club.name}</span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                    {club.memberUids.length}/{club.maxMembers}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Incoming Direct Club Invitations */}
      {incomingInvites.length > 0 && (
        <section className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#FF6B00] shrink-0" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Lời mời tham gia Club riêng ({incomingInvites.length})
            </h3>
          </div>
          <div className="space-y-2.5">
            {incomingInvites.map((inv) => {
              const isBusy = busyInviteId === inv.invitationId;
              return (
                <div
                  key={inv.invitationId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/60 px-4 py-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {inv.clubName}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      <strong className="text-slate-800 dark:text-slate-200">{inv.inviterName}</strong> (
                      {inv.inviterRole === 'leader' ? 'Trưởng nhóm' : 'Phó nhóm'}) mời bạn tham gia
                      {inv.createdAtMs > 0 ? ` · ${formatTimestampVi(inv.createdAtMs)}` : ''}
                    </div>
                    {inv.message && (
                      <p className="text-xs italic text-slate-700 dark:text-slate-300 pt-0.5">
                        &ldquo;{inv.message}&rdquo;
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeclineClubInvite(inv)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-rose-300 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Từ chối</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAcceptClubInvite(inv)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#E55E00] text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>Tham gia ngay</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Loading / Empty State */}
      {clubsLoading ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-[#FF6B00]" />
          <p className="text-sm font-semibold">Đang tải danh sách Club riêng của bạn...</p>
        </div>
      ) : !activeClub ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 rounded-xl bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center">
                <Shield className="w-5 h-5" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Tạo Club học tập của riêng bạn
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Khởi tạo một nhóm kín cho đơn vị, lớp học hoặc bạn bè. Hệ thống tự động cấp mã số riêng, cho phép bạn chỉ định Phó nhóm, đăng thông báo cả nhóm và vinh danh thành viên tích cực nhất theo tuần/tháng.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55E00] text-white text-xs font-extrabold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo Club riêng ngay</span>
            </button>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Đã có mã số Club? Tham gia ngay
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Nhập mã số gồm 6 – 10 ký tự từ Trưởng nhóm để vào Club. Bạn sẽ thấy đầy đủ bảng xếp hạng, tiến độ, số Ngọc và bảng vinh danh điểm kinh nghiệm (Exp) của toàn bộ thành viên trong nhóm.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setJoinOpen(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-extrabold transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#FF6B00]" />
              <span>Nhập mã tham gia Club</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Active Club Command Header */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {activeClub.name}
                  </h3>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    · Vai trò của bạn:{' '}
                    <strong className="text-[#D94E00] dark:text-[#FF8524]">
                      {roleLabelVi(myRole)}
                    </strong>
                  </span>
                </div>
                {activeClub.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                    {activeClub.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    <strong className="text-slate-800 dark:text-slate-200">
                      {activeClub.memberUids.length}
                    </strong>
                    /{activeClub.maxMembers} thành viên
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-amber-500" />
                    Trưởng nhóm:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {clubMembers.find((m) => m.uid === activeClub.leaderUid)?.displayName ??
                        activeClub.leaderName}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />
                    {activeClub.deputyUids.length} Phó nhóm
                  </span>
                </div>
              </div>

              {/* Invite Code Box + Club Controls */}
              <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Mã số vào nhóm
                    </div>
                    <div className="text-base font-extrabold tracking-[0.18em] font-mono text-slate-900 dark:text-white tabular-nums">
                      {activeClub.inviteCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      title="Sao chép mã số mời thành viên"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#FF6B00] text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedCode ? 'Đã chép' : 'Chép mã'}</span>
                    </button>
                    {isLeader && (
                      <button
                        type="button"
                        onClick={handleRegenerateCode}
                        disabled={regeneratingCode}
                        title="Tạo mã số mới (vô hiệu hóa mã cũ)"
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#FF6B00] text-slate-500 hover:text-[#FF6B00] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${regeneratingCode ? 'animate-spin' : ''}`}
                        />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleRefreshStats()}
                    disabled={refreshingStats}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingStats ? 'animate-spin' : ''}`} />
                    <span>Làm mới Exp</span>
                  </button>
                  {isOfficer && (
                    <button
                      type="button"
                      onClick={() => setInviteOpen(true)}
                      title="Mời học viên khác tham gia Club"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#E55E00] text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>
                        Mời thành viên
                        {pendingOutgoingCount > 0 ? ` (${pendingOutgoingCount})` : ''}
                      </span>
                    </button>
                  )}
                  {isOfficer && (
                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      title="Xem và tải báo cáo hoạt động Club (PDF / Excel CSV)"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/30 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors cursor-pointer"
                    >
                      <FileBarChart2 className="w-3.5 h-3.5" />
                      <span>Báo cáo</span>
                    </button>
                  )}
                  {isLeader ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        <span>Cài đặt</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteClub}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Giải tán</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLeaveClub}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Rời nhóm</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Club Period KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Tổng Exp nhóm (
                  {honorPeriod === 'week'
                    ? isViewingCurrentWeek
                      ? 'Tuần này'
                      : `Tuần ${selectedWeekInfo.weekNumber}`
                    : isViewingCurrentMonth
                      ? 'Tháng này'
                      : selectedMonthInfo.labelVi}
                  )
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  +{honorSummary.totalPeriodExp.toLocaleString('vi-VN')} Exp
                </div>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Trung bình / thành viên
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {honorSummary.avgPeriodExp.toLocaleString('vi-VN')} Exp
                </div>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Thành viên có Exp kỳ này
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  {honorSummary.activeContributors}/{clubMembers.length}
                </div>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Đang dẫn đầu ({honorPeriod === 'week' ? selectedWeekInfo.weekKey : selectedMonthInfo.monthKey})
                </div>
                <div className="text-sm sm:text-base font-extrabold text-[#D94E00] dark:text-[#FF8524] truncate mt-1">
                  {topThree[0]?.displayName ?? '—'}
                </div>
              </div>
            </div>
          </div>

          {/* Real-Time 3D Aviation Vocabulary Duel Arena (Club-Scoped) */}
          <ClubVocabArenaSection
            clubId={activeClub.clubId}
            clubName={activeClub.name}
            myUid={myUid}
            myDisplayName={myName}
            myAvailableGems={Math.max(0, gemBreakdown.totalEarned - hangarState.spentGems)}
            members={clubMembers.map((m) => ({
              uid: m.uid,
              displayName: m.displayName,
              currentLevel: m.currentLevel,
              gemsCount: m.gemsCount,
              isOnline: m.isOnline,
              isMe: m.isMe,
            }))}
            requestedOpponentUid={arenaRequestedOpponentUid}
            onClearRequestedOpponent={() => setArenaRequestedOpponentUid(null)}
          />

          {/* 2-Column Upper Workspace: Weekly/Monthly Exp Hall of Fame + Group Announcements */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Weekly & Monthly Exp Hall of Fame */}
            <section className="xl:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Bảng Vinh Danh Kinh Nghiệm
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {honorPeriod === 'week'
                        ? `Tuần ${selectedWeekInfo.weekNumber} (${selectedWeekInfo.rangeLabelVi})`
                        : selectedMonthInfo.labelVi}
                    </p>
                  </div>
                </div>

                {/* Week / Month Toggle + Week/Month Quick Filter */}
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  {honorPeriod === 'week' ? (
                    <select
                      aria-label="Lọc tuần Bảng Vinh Danh"
                      value={selectedWeekKey}
                      onChange={(e) => setSelectedWeekKey(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-extrabold text-amber-800 dark:text-amber-300 focus:outline-none cursor-pointer tabular-nums"
                    >
                      {quickWeekKeys.map((wk) => {
                        const info = getIsoWeekInfoFromKey(wk);
                        return (
                          <option
                            key={wk}
                            value={wk}
                            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          >
                            Tuần {info.weekNumber} ({info.rangeLabelVi})
                            {wk === weekInfo.weekKey ? ' (Hiện tại)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <select
                      aria-label="Lọc tháng Bảng Vinh Danh"
                      value={selectedMonthKey}
                      onChange={(e) => setSelectedMonthKey(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-extrabold text-amber-800 dark:text-amber-300 focus:outline-none cursor-pointer tabular-nums"
                    >
                      {quickMonthKeys.map((mk) => {
                        const info = getMonthInfoFromKey(mk);
                        return (
                          <option
                            key={mk}
                            value={mk}
                            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          >
                            {info.labelVi}
                            {mk === monthInfo.monthKey ? ' (Hiện tại)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  )}

                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/70">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        setHonorPeriod('week');
                        setSortBy('weeklyExp');
                      }}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                        honorPeriod === 'week'
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {honorPeriod === 'week' && (
                        <TabActiveIndicator
                          layoutId="private-club-honor-period"
                          className="absolute inset-0 rounded-lg bg-[#FF6B00] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">Theo Tuần</span>
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        setHonorPeriod('month');
                        setSortBy('monthlyExp');
                      }}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                        honorPeriod === 'month'
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {honorPeriod === 'month' && (
                        <TabActiveIndicator
                          layoutId="private-club-honor-period"
                          className="absolute inset-0 rounded-lg bg-[#FF6B00] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">Theo Tháng</span>
                    </motion.button>
                  </div>
                </div>
              </div>

              {/* Top 3 Honor Podium */}
              <AnimatedTabPanel activeKey={honorPeriod} direction={honorPeriodDirection}>
              {podiumOrder.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Chưa có dữ liệu vinh danh trong nhóm.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch pt-1">
                  {podiumOrder.map(({ member, rank }) => {
                    const periodExp =
                      honorPeriod === 'week'
                        ? member.weeklyExpResolved
                        : member.monthlyExpResolved;
                    const isFirst = rank === 1;
                    const safeAvatar = sanitizeAvatarUrl(member.avatarUrl);
                    const accentBorder =
                      rank === 1
                        ? 'border-amber-400/80 dark:border-amber-500/70 bg-gradient-to-b from-amber-50/90 to-white dark:from-amber-950/30 dark:to-slate-900'
                        : rank === 2
                          ? 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40'
                          : 'border-orange-300/80 dark:border-orange-900/60 bg-orange-50/40 dark:bg-orange-950/20';
                    const rankTitle =
                      rank === 1 ? 'Quán quân #1' : rank === 2 ? 'Á quân #2' : 'Hạng 3';

                    return (
                      <button
                        key={member.uid}
                        type="button"
                        onClick={() => setInspectedPilot(member)}
                        className={`w-full h-full flex flex-col justify-between text-left rounded-2xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${accentBorder} ${
                          isFirst ? 'ring-1 ring-amber-400/40' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span
                            className={`text-[11px] font-extrabold uppercase tracking-wider ${
                              rank === 1
                                ? 'text-amber-600 dark:text-amber-400'
                                : rank === 2
                                  ? 'text-slate-600 dark:text-slate-300'
                                  : 'text-orange-700 dark:text-orange-400'
                            }`}
                          >
                            {rankTitle}
                          </span>
                          <Trophy
                            className={`w-4 h-4 ${
                              rank === 1
                                ? 'text-amber-500'
                                : rank === 2
                                  ? 'text-slate-400'
                                  : 'text-orange-500'
                            }`}
                          />
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="relative shrink-0">
                            <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-white dark:border-slate-800 shadow-xs bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center text-sm font-extrabold">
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
                              <span
                                title="Đang online"
                                className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {member.displayName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {roleLabelVi(member.clubRole)} · CEFR {member.currentLevel}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-700/60 flex items-baseline justify-between gap-2">
                          <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-extrabold text-base tabular-nums">
                            <Zap className="w-4 h-4 shrink-0" />
                            <span>+{periodExp.toLocaleString('vi-VN')}</span>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                            Lv.{member.expLevel} · {member.completionPercent}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              </AnimatedTabPanel>

              {/* Compact Top 4–6 honorable mentions if club has >3 members */}
              {honorRankedMembers.length > 3 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Bám đuổi sát nút
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {honorRankedMembers.slice(3, 6).map((member, idx) => {
                      const periodExp =
                        honorPeriod === 'week'
                          ? member.weeklyExpResolved
                          : member.monthlyExpResolved;
                      return (
                        <div
                          key={member.uid}
                          className="py-2 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 text-center font-extrabold text-slate-400 tabular-nums">
                              #{idx + 4}
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                              {member.displayName}
                            </span>
                            <span className="text-slate-400 dark:text-slate-500 hidden sm:inline">
                              · {roleLabelVi(member.clubRole)}
                            </span>
                          </div>
                          <span className="font-extrabold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                            +{periodExp.toLocaleString('vi-VN')} Exp
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Group Announcements Feed */}
            <section className="xl:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Thông báo của Nhóm
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Trưởng nhóm & Phó nhóm gửi tới toàn bộ thành viên
                    </p>
                  </div>
                </div>

                {isOfficer && (
                  <button
                    type="button"
                    onClick={() => setAnnouncementOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55E00] text-white text-xs font-extrabold transition-colors shrink-0 cursor-pointer"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>Gửi thông báo</span>
                  </button>
                )}
              </div>

              {announcementsLoading ? (
                <div className="py-10 flex items-center justify-center text-slate-400 gap-2 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tải thông báo nhóm...</span>
                </div>
              ) : announcements.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 space-y-1.5">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    Chưa có thông báo nào trong Club
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isOfficer
                      ? 'Hãy gửi thông báo đầu tiên để phổ biến mục tiêu Exp tuần này cho cả nhóm!'
                      : 'Khi Trưởng nhóm hoặc Phó nhóm đăng thông báo, nội dung sẽ hiển thị tại đây ngay lập tức.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  {announcements.map((ann) => {
                    const canManageAnn = isLeader || (isOfficer && ann.authorUid === myUid);
                    const isImportant = ann.priority === 'important';
                    return (
                      <article
                        key={ann.announcementId}
                        className={`rounded-xl border p-3.5 space-y-2 ${
                          isImportant
                            ? 'border-[#FF6B00]/45 bg-[#FF6B00]/6 dark:bg-[#FF6B00]/10'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                              {ann.pinned && (
                                <span className="inline-flex items-center gap-0.5 text-[#D94E00] dark:text-[#FF8524]">
                                  <Pin className="w-3 h-3" />
                                  Ghim
                                </span>
                              )}
                              {isImportant && (
                                <span className="text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                                  Quan trọng
                                </span>
                              )}
                              <span className="text-slate-500 dark:text-slate-400">
                                {(ann.authorUid === myUid
                                  ? myName
                                  : leaderboardByUid.get(ann.authorUid)?.entry.displayName) ||
                                  ann.authorName}{' '}
                                ({ann.authorRole === 'leader' ? 'Trưởng nhóm' : 'Phó nhóm'})
                              </span>
                            </div>
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                              {ann.title}
                            </h4>
                          </div>

                          {canManageAnn && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleTogglePinAnnouncement(ann)}
                                title={ann.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  ann.pinned
                                    ? 'text-[#FF6B00] bg-[#FF6B00]/12'
                                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700'
                                }`}
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAnnouncement(ann)}
                                title="Xóa thông báo"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                          {ann.content}
                        </p>

                        <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                          {formatTimestampVi(ann.createdAt ?? new Date(ann.createdAtMs))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Weekly & Monthly EXP Hall of Fame Analytics & Multi-Period Filter */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Phân tích &amp; Lọc Bảng Vàng EXP
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                    setHonorPeriod('week');
                    setSortBy('weeklyExp');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    honorPeriod === 'week'
                      ? 'bg-[#FF6B00] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Thống kê Theo Tuần
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHonorPeriod('month');
                    setSortBy('monthlyExp');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    honorPeriod === 'month'
                      ? 'bg-[#FF6B00] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Thống kê Theo Tháng
                </button>
              </div>
            </div>

            {honorPeriod === 'week' ? (
              <PrivateClubWeeklyHallOfFame
                clubName={activeClub.name}
                members={clubMembers}
                currentWeekKey={weekInfo.weekKey}
                selectedWeekKey={selectedWeekKey}
                onSelectWeekKey={(wk) => {
                  setSelectedWeekKey(wk);
                  setHonorPeriod('week');
                  setSortBy('weeklyExp');
                }}
                onInspectPilot={(member) => setInspectedPilot(member)}
              />
            ) : (
              <PrivateClubMonthlyHallOfFame
                clubName={activeClub.name}
                members={clubMembers}
                currentMonthKey={monthInfo.monthKey}
                selectedMonthKey={selectedMonthKey}
                onSelectMonthKey={(mk) => {
                  setSelectedMonthKey(mk);
                  setHonorPeriod('month');
                  setSortBy('monthlyExp');
                }}
                onInspectPilot={(member) => setInspectedPilot(member)}
              />
            )}
          </div>

          {/* Full Leaderboard-Grade Member Roster with Weekly Filter, Search & Sort */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Roster Header: Search, Weekly List Filter & Sort Controls */}
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Bảng Thành Viên Club ({displayedMembers.length}/{clubMembers.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Lọc danh sách theo từng tuần ({formatIsoWeekKeyShortVi(selectedWeekKey)}: {selectedWeekInfo.rangeLabelVi}), Ngọc, Exp và tương tác trực tiếp.
                  </p>
                </div>

                {/* Search by Name */}
                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm thành viên theo tên..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00]"
                  />
                </div>
              </div>

              {/* Weekly List Filter Controls */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Calendar className="w-3.5 h-3.5" />
                    Lọc theo tuần:
                  </span>
                  <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 p-0.5">
                    <button
                      type="button"
                      disabled={!canGoOlderWeek}
                      onClick={() => {
                        if (canGoOlderWeek) {
                          setSelectedWeekKey(quickWeekKeys[selectedWeekIndex + 1]);
                          setSortBy('weeklyExp');
                        }
                      }}
                      title="Tuần trước"
                      aria-label="Lọc danh sách tuần trước"
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <select
                      aria-label="Chọn tuần lọc danh sách thành viên"
                      value={selectedWeekKey}
                      onChange={(e) => {
                        setSelectedWeekKey(e.target.value);
                        setSortBy('weeklyExp');
                      }}
                      className="bg-transparent px-2 py-1 text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none cursor-pointer tabular-nums"
                    >
                      {quickWeekKeys.map((wk) => {
                        const info = getIsoWeekInfoFromKey(wk);
                        return (
                          <option
                            key={wk}
                            value={wk}
                            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          >
                            Tuần {info.weekNumber} ({info.rangeLabelVi})
                            {wk === weekInfo.weekKey ? ' (Tuần này)' : ''}
                          </option>
                        );
                      })}
                    </select>

                    <button
                      type="button"
                      disabled={!canGoNewerWeek}
                      onClick={() => {
                        if (canGoNewerWeek) {
                          setSelectedWeekKey(quickWeekKeys[selectedWeekIndex - 1]);
                          setSortBy('weeklyExp');
                        }
                      }}
                      title="Tuần sau"
                      aria-label="Lọc danh sách tuần sau"
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {(!isViewingCurrentWeek || rosterWeeklyFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWeekKey(weekInfo.weekKey);
                        setRosterWeeklyFilter('all');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Tuần này</span>
                    </button>
                  )}
                </div>

                {/* Weekly Cohort Quick Filter Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
                    <Filter className="w-3 h-3" />
                    Trạng thái tuần:
                  </span>
                  {(
                    [
                      { id: 'all', label: `Tất cả (${clubMembers.length})` },
                      { id: 'active', label: `Có Exp (${weeklyRosterCounts.active})` },
                      { id: 'inactive', label: `Chưa học (${weeklyRosterCounts.inactive})` },
                      { id: 'officers', label: `Ban quản trị (${weeklyRosterCounts.officers})` },
                    ] as const
                  ).map((opt) => {
                    const active = rosterWeeklyFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRosterWeeklyFilter(opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                          active
                            ? 'border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sort Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                  Sắp xếp theo:
                </span>
                {(
                  [
                    {
                      id: 'weeklyExp',
                      label: isViewingCurrentWeek
                        ? 'Exp tuần này'
                        : `Exp ${formatIsoWeekKeyShortVi(selectedWeekKey)}`,
                      icon: Zap,
                    },
                    {
                      id: 'monthlyExp',
                      label: isViewingCurrentMonth
                        ? 'Exp tháng này'
                        : `Exp ${formatMonthKeyShortVi(selectedMonthKey)}`,
                      icon: Calendar,
                    },
                    { id: 'totalExp', label: 'Tổng kinh nghiệm', icon: Award },
                    { id: 'gems', label: 'Ngọc', icon: Gem },
                    { id: 'completion', label: '% hoàn thành', icon: Trophy },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = sortBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSortBy(opt.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#FF6B00] bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524]'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Empty search/filter result */}
            {displayedMembers.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {searchQuery.trim()
                    ? `Không tìm thấy thành viên nào khớp với "${searchQuery}" trong bộ lọc hiện tại.`
                    : `Không có thành viên nào khớp bộ lọc trạng thái trong ${formatIsoWeekKeyShortVi(selectedWeekKey)}.`}
                </p>
                {(searchQuery.trim() || rosterWeeklyFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setRosterWeeklyFilter('all');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Hiển thị tất cả thành viên</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 pl-5 pr-2 w-12">#</th>
                        <th className="py-3 px-3">Thành viên & Vai trò</th>
                        <th className="py-3 px-3 text-right">Exp Tuần / Tháng</th>
                        <th className="py-3 px-3 text-right">Tổng Exp</th>
                        <th className="py-3 px-3 text-right">Ngọc</th>
                        <th className="py-3 px-3 w-44">Hoàn thành</th>
                        <th className="py-3 px-3">Hoạt động</th>
                        <th className="py-3 pl-3 pr-5 text-right">Tương tác & Quản trị</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                      {displayedMembers.map((member, index) => {
                        const safeAvatar = sanitizeAvatarUrl(member.avatarUrl);
                        const isBusy = busyMemberUid === member.uid;
                        const rankInfo = PILOT_RANKS[member.currentLevel];
                        return (
                          <tr
                            key={member.uid}
                            className={`transition-colors ${
                              member.isMe
                                ? 'bg-[#FF6B00]/5 dark:bg-[#FF6B00]/8'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/35'
                            }`}
                          >
                            {/* Rank */}
                            <td className="py-3.5 pl-5 pr-2 align-top">
                              <span
                                className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-extrabold tabular-nums ${
                                  index === 0
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                    : index === 1
                                      ? 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                      : index === 2
                                        ? 'bg-orange-500/15 text-orange-700 dark:text-orange-400'
                                        : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {index + 1}
                              </span>
                            </td>

                            {/* Identity & Role */}
                            <td className="py-3.5 px-3 align-top">
                              <div className="flex items-start gap-3">
                                <button
                                  type="button"
                                  onClick={() => setInspectedPilot(member)}
                                  className="relative shrink-0 cursor-pointer"
                                  title="Xem Phi công 3D"
                                >
                                  <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center text-xs font-extrabold">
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
                                    <span
                                      title="Đang online"
                                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                                    />
                                  )}
                                </button>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => setInspectedPilot(member)}
                                      className="font-extrabold text-slate-900 dark:text-white hover:text-[#FF6B00] transition-colors truncate max-w-[180px] cursor-pointer"
                                    >
                                      {member.displayName}
                                    </button>
                                    {member.isMe && (
                                      <span className="text-[11px] font-bold text-[#D94E00] dark:text-[#FF8524]">
                                        (Bạn)
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[11px] mt-0.5 flex-wrap">
                                    <span
                                      className={`inline-flex items-center gap-1 font-bold ${
                                        member.clubRole === 'leader'
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : member.clubRole === 'deputy'
                                            ? 'text-sky-600 dark:text-sky-400'
                                            : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      {member.clubRole === 'leader' && <Crown className="w-3 h-3" />}
                                      {member.clubRole === 'deputy' && <ShieldCheck className="w-3 h-3" />}
                                      {roleLabelVi(member.clubRole)}
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-700">·</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {rankInfo?.rankVi || 'Phi công'} ({member.currentLevel})
                                    </span>
                                  </div>
                                  {member.spouseName && (
                                    <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                                      Vợ chồng cùng {member.spouseName}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Weekly / Monthly Exp */}
                            <td className="py-3.5 px-3 text-right align-top tabular-nums">
                              <div className="font-extrabold text-amber-600 dark:text-amber-400">
                                +{member.weeklyExpResolved.toLocaleString('vi-VN')}
                                <span className="text-[10px] font-semibold text-slate-400 ml-1">
                                  {isViewingCurrentWeek ? 'tuần' : formatIsoWeekKeyShortVi(selectedWeekKey)}
                                </span>
                              </div>
                              <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                                +{member.monthlyExpResolved.toLocaleString('vi-VN')}
                                <span className="text-[10px] font-semibold text-slate-400 ml-1">
                                  {isViewingCurrentMonth ? 'tháng' : formatMonthKeyShortVi(selectedMonthKey)}
                                </span>
                              </div>
                            </td>

                            {/* Total Exp */}
                            <td className="py-3.5 px-3 text-right align-top tabular-nums">
                              <div className="font-extrabold text-slate-900 dark:text-white">
                                {member.totalExp.toLocaleString('vi-VN')} Exp
                              </div>
                              <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                                Lv.{member.expLevel} · {member.expTitleVi}
                              </div>
                            </td>

                            {/* Gems */}
                            <td className="py-3.5 px-3 text-right align-top tabular-nums">
                              <div className="inline-flex items-center justify-end gap-1 font-extrabold text-sky-600 dark:text-sky-400">
                                <Gem className="w-3.5 h-3.5 shrink-0" />
                                <span>{member.gemsCount.toLocaleString('vi-VN')}</span>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {member.streakDays} ngày bay
                              </div>
                            </td>

                            {/* Completion */}
                            <td className="py-3.5 px-3 align-top tabular-nums">
                              <div className="flex items-center justify-between text-xs font-bold mb-1">
                                <span className="text-slate-900 dark:text-white">
                                  {member.completionPercent}%
                                </span>
                                <span className="text-[11px] text-slate-400 font-semibold">
                                  {member.completedLessons}/{member.totalLessons} bài
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#FF6B00]"
                                  style={{ width: `${Math.min(100, Math.max(0, member.completionPercent))}%` }}
                                />
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                                <BookOpen className="w-3 h-3" />
                                <span>{member.learnedVocabCount.toLocaleString('vi-VN')} từ vựng</span>
                              </div>
                            </td>

                            {/* Activity */}
                            <td className="py-3.5 px-3 align-top text-xs tabular-nums">
                              <div
                                className={`font-semibold ${
                                  member.isOnline
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {member.isOnline ? 'Đang online' : member.presenceDetail}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>{formatAccessDurationVi(member.totalAccessSeconds ?? 0)}</span>
                              </div>
                            </td>

                            {/* Actions & RBAC */}
                            <td className="py-3.5 pl-3 pr-5 align-top">
                              <div className="flex flex-col items-end gap-1.5">
                                <div className="flex flex-wrap items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setInspectedPilot(member)}
                                    title="Xem Phi công 3D"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00] hover:text-[#FF6B00] transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>3D</span>
                                  </button>
                                  {!member.isMe && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setArenaRequestedOpponentUid(member.uid)}
                                        title={`Gạ đấu Đua Máy Bay Từ Vựng 3D với ${member.displayName}`}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gradient-to-r from-[#FF6B00] to-amber-500 text-white text-[11px] font-extrabold hover:brightness-110 transition-all cursor-pointer"
                                      >
                                        <Plane className="w-3 h-3" />
                                        <span>Đua 3D</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openDirectMessageWithPeer({
                                            uid: member.uid,
                                            displayName: member.displayName,
                                            avatarUrl: member.avatarUrl,
                                            currentLevel: member.currentLevel,
                                          })
                                        }
                                        title={`Nhắn tin với ${member.displayName}`}
                                        className="p-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/80 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                                      >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openRpsChallengeComposer({
                                            opponentUid: member.uid,
                                            opponentName: member.displayName,
                                            opponentGems: member.gemsCount,
                                            source: 'leaderboard',
                                          })
                                        }
                                        title="Thách đấu Oẳn Tù Tì"
                                        className="p-1.5 rounded-lg border border-[#FF6B00]/40 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/10 transition-colors cursor-pointer"
                                      >
                                        <Swords className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openCaroChallengeComposer({
                                            opponentUid: member.uid,
                                            opponentName: member.displayName,
                                            opponentGems: member.gemsCount,
                                            source: 'leaderboard',
                                          })
                                        }
                                        title="Thách đấu Cờ Ca Rô A1–A2"
                                        className="p-1.5 rounded-lg border border-sky-400/50 text-sky-600 dark:text-sky-300 hover:bg-sky-500/10 transition-colors cursor-pointer"
                                      >
                                        <Grid3X3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openMountainInviteComposer({
                                            partnerUid: member.uid,
                                            partnerName: member.displayName,
                                            partnerEquipped: member.pilotEquipped,
                                          })
                                        }
                                        title="Mời Leo Núi 3D"
                                        className="p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                                      >
                                        <Mountain className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setFarmTarget({
                                            uid: member.uid,
                                            displayName: member.displayName,
                                            currentLevel: member.currentLevel,
                                            globalRank: member.globalRank,
                                          })
                                        }
                                        title="Thăm Nông trại"
                                        className="p-1.5 rounded-lg border border-amber-200 dark:border-amber-800/80 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                                      >
                                        <Sprout className="w-3.5 h-3.5" />
                                      </button>
                                      {member.stallCount > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => setStallSeller(member)}
                                          title={`Gian hàng (${member.stallCount} món)`}
                                          className="p-1.5 rounded-lg border border-sky-200 dark:border-sky-800/80 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors cursor-pointer"
                                        >
                                          <Store className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>

                                {/* RBAC Management Buttons */}
                                {!member.isMe && (isLeader || canKickTarget(member)) && (
                                  <div className="flex flex-wrap items-center justify-end gap-1 pt-0.5">
                                    {isLeader && member.clubRole !== 'leader' && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handleToggleDeputy(member)}
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-sky-200 dark:border-sky-800 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors disabled:opacity-50 cursor-pointer"
                                        >
                                          <ShieldCheck className="w-3 h-3" />
                                          <span>
                                            {member.clubRole === 'deputy' ? 'Gỡ Phó nhóm' : 'Phó nhóm'}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleTransferLeadership(member)}
                                          title="Chuyển quyền Trưởng nhóm cho thành viên này"
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-200 dark:border-amber-800 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors disabled:opacity-50 cursor-pointer"
                                        >
                                          <ArrowRightLeft className="w-3 h-3" />
                                          <span>Chuyển Trưởng</span>
                                        </button>
                                      </>
                                    )}
                                    {canKickTarget(member) && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleKickMember(member)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-50 cursor-pointer"
                                      >
                                        <UserMinus className="w-3 h-3" />
                                        <span>Mời ra</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Card Roster */}
                <div className="lg:hidden divide-y divide-slate-200 dark:divide-slate-800">
                  {displayedMembers.map((member, index) => {
                    const safeAvatar = sanitizeAvatarUrl(member.avatarUrl);
                    const isBusy = busyMemberUid === member.uid;
                    return (
                      <div
                        key={member.uid}
                        className={`p-4 space-y-3 ${
                          member.isMe ? 'bg-[#FF6B00]/5 dark:bg-[#FF6B00]/8' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-xs font-extrabold text-slate-400 w-5 text-center tabular-nums shrink-0">
                              #{index + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => setInspectedPilot(member)}
                              className="relative shrink-0 cursor-pointer"
                            >
                              <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center text-xs font-extrabold">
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
                            </button>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                  {member.displayName}
                                </span>
                                {member.isMe && (
                                  <span className="text-[11px] font-bold text-[#FF6B00]">(Bạn)</span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`font-bold ${
                                    member.clubRole === 'leader'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : member.clubRole === 'deputy'
                                        ? 'text-sky-600 dark:text-sky-400'
                                        : ''
                                  }`}
                                >
                                  {roleLabelVi(member.clubRole)}
                                </span>
                                <span>· CEFR {member.currentLevel}</span>
                                <span>· {member.isOnline ? 'Online' : member.presenceDetail}</span>
                              </div>
                            </div>
                          </div>

                          <div className="text-right tabular-nums shrink-0">
                            <div className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
                              +{member.weeklyExpResolved.toLocaleString('vi-VN')}{' '}
                              {isViewingCurrentWeek ? 'tuần' : formatIsoWeekKeyShortVi(selectedWeekKey)}
                            </div>
                            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              +{member.monthlyExpResolved.toLocaleString('vi-VN')}{' '}
                              {isViewingCurrentMonth ? 'tháng' : formatMonthKeyShortVi(selectedMonthKey)}
                            </div>
                          </div>
                        </div>

                        {/* Mobile Stats Row */}
                        <div className="grid grid-cols-3 gap-2 text-xs tabular-nums bg-slate-50 dark:bg-slate-800/50 rounded-xl p-2.5">
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold">Tổng Exp</div>
                            <div className="font-extrabold text-slate-900 dark:text-white">
                              {member.totalExp.toLocaleString('vi-VN')}
                              <span className="text-[10px] text-amber-600 dark:text-amber-400 ml-1">
                                Lv.{member.expLevel}
                              </span>
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold">Ngọc</div>
                            <div className="font-extrabold text-sky-600 dark:text-sky-400">
                              {member.gemsCount.toLocaleString('vi-VN')}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold">Hoàn thành</div>
                            <div className="font-extrabold text-slate-900 dark:text-white">
                              {member.completionPercent}% ({member.completedLessons}/{member.totalLessons})
                            </div>
                          </div>
                        </div>

                        {/* Mobile Actions */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectedPilot(member)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Phi công 3D</span>
                          </button>
                          {!member.isMe && (
                            <>
                              <button
                                type="button"
                                onClick={() => setArenaRequestedOpponentUid(member.uid)}
                                title={`Gạ đấu Đua Máy Bay Từ Vựng 3D với ${member.displayName}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF6B00] to-amber-500 text-white text-[11px] font-extrabold cursor-pointer"
                              >
                                <Plane className="w-3.5 h-3.5" />
                                <span>Đua 3D</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openDirectMessageWithPeer({
                                    uid: member.uid,
                                    displayName: member.displayName,
                                    avatarUrl: member.avatarUrl,
                                    currentLevel: member.currentLevel,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>Nhắn tin</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openRpsChallengeComposer({
                                    opponentUid: member.uid,
                                    opponentName: member.displayName,
                                    opponentGems: member.gemsCount,
                                    source: 'leaderboard',
                                  })
                                }
                                title="Thách đấu Oẳn Tù Tì"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FF6B00]/45 text-[11px] font-bold text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/10 transition-colors cursor-pointer"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                <span>Oẳn Tù Tì</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openCaroChallengeComposer({
                                    opponentUid: member.uid,
                                    opponentName: member.displayName,
                                    opponentGems: member.gemsCount,
                                    source: 'leaderboard',
                                  })
                                }
                                title="Thách đấu Cờ Ca Rô A1–A2"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-400/50 text-[11px] font-bold text-sky-600 dark:text-sky-300 hover:bg-sky-500/10 transition-colors cursor-pointer"
                              >
                                <Grid3X3 className="w-3.5 h-3.5" />
                                <span>Cờ Ca Rô</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setFarmTarget({
                                    uid: member.uid,
                                    displayName: member.displayName,
                                    currentLevel: member.currentLevel,
                                    globalRank: member.globalRank,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 text-[11px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                              >
                                <Sprout className="w-3.5 h-3.5" />
                                <span>Nông trại</span>
                              </button>
                            </>
                          )}
                          {!member.isMe && isLeader && member.clubRole !== 'leader' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleDeputy(member)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800 text-[11px] font-bold text-sky-700 dark:text-sky-300 disabled:opacity-50 cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>
                                  {member.clubRole === 'deputy' ? 'Gỡ Phó nhóm' : 'Chỉ định Phó'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTransferLeadership(member)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 text-[11px] font-bold text-amber-700 dark:text-amber-300 disabled:opacity-50 cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                <span>Chuyển Trưởng</span>
                              </button>
                            </>
                          )}
                          {canKickTarget(member) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleKickMember(member)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-[11px] font-bold text-rose-600 dark:text-rose-400 disabled:opacity-50 cursor-pointer"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>Mời ra khỏi nhóm</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </>
      )}

      {/* Modals */}
      {createOpen && (
        <CreateClubModal onClose={() => setCreateOpen(false)} onSubmit={handleCreateClub} />
      )}
      {joinOpen && (
        <JoinClubModal onClose={() => setJoinOpen(false)} onSubmit={handleJoinClub} />
      )}
      {settingsOpen && activeClub && (
        <EditClubSettingsModal
          club={activeClub}
          onClose={() => setSettingsOpen(false)}
          onSubmit={handleSaveClubSettings}
        />
      )}
      {announcementOpen && activeClub && isOfficer && (
        <ClubAnnouncementModal
          clubName={activeClub.name}
          authorRoleLabel={isLeader ? 'Trưởng nhóm' : 'Phó nhóm'}
          onClose={() => setAnnouncementOpen(false)}
          onSubmit={handlePostAnnouncement}
        />
      )}
      {inviteOpen && activeClub && isOfficer && (
        <InviteClubMemberModal
          club={activeClub}
          allLearners={leaderboard}
          outgoingInvitations={outgoingInvites}
          currentUid={myUid}
          onClose={() => setInviteOpen(false)}
          onSendInvite={handleSendClubInvite}
          onCancelInvite={handleCancelClubInvite}
          onCopyInviteMessage={handleCopyInviteMessage}
        />
      )}
      {reportOpen && activeClub && isOfficer && (
        <PrivateClubReportModal
          club={activeClub}
          members={clubMembers}
          exporterName={myName}
          exporterRoleLabel={isLeader ? 'Trưởng nhóm' : 'Phó nhóm'}
          weekInfo={selectedWeekInfo}
          monthInfo={selectedMonthInfo}
          defaultPeriod={honorPeriod}
          onClose={() => setReportOpen(false)}
          onNotify={(message, type) => addToast(type, message)}
        />
      )}
      {confirmState && (
        <ConfirmClubActionModal
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          tone={confirmState.tone}
          onClose={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}

      {/* Leaderboard-grade Interactive Modals */}
      <LeaderboardPilotModal
        entry={inspectedPilot}
        liveOwnEquipped={inspectedPilot?.uid === myUid ? hangarState.equipped : undefined}
        isCurrentUser={inspectedPilot?.uid === myUid}
        stallCount={inspectedPilot ? stallCountByUid.get(inspectedPilot.uid) ?? 0 : 0}
        spouseName={inspectedPilot ? spouseByUid.get(inspectedPilot.uid) ?? null : null}
        onOpenStall={(entry) => {
          setInspectedPilot(null);
          setStallSeller(entry);
        }}
        onOpenFarm={(entry) => {
          setInspectedPilot(null);
          setFarmTarget({
            uid: entry.uid,
            displayName: entry.displayName,
            currentLevel: entry.currentLevel,
            globalRank: entry.globalRank,
          });
        }}
        onInviteMountainClimb={
          myUid
            ? (entry) =>
                openMountainInviteComposer({
                  partnerUid: entry.uid,
                  partnerName: entry.displayName,
                  partnerEquipped: entry.pilotEquipped,
                })
            : undefined
        }
        onMessagePeer={
          myUid
            ? (entry) =>
                openDirectMessageWithPeer({
                  uid: entry.uid,
                  displayName: entry.displayName,
                  avatarUrl: entry.avatarUrl,
                  currentLevel: entry.currentLevel,
                })
            : undefined
        }
        onClose={() => setInspectedPilot(null)}
      />

      <PlayerStallModal
        seller={stallSeller}
        onClose={() => setStallSeller(null)}
        onOpenPilot3D={(entry) => {
          setStallSeller(null);
          setInspectedPilot(entry);
        }}
      />

      <VisitPlayerFarmModal owner={farmTarget} onClose={() => setFarmTarget(null)} />
    </div>
  );
}
