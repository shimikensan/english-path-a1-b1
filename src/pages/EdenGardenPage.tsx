import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Flower2,
  Gem,
  Heart,
  HeartHandshake,
  Lock,
  Send,
  Sparkles,
  Trees,
  Trophy,
  X,
} from 'lucide-react';
import { EdenGarden3DScene } from '../components/eden/EdenGarden3DScene';
import { useApp } from '../context/AppContext';
import {
  EDEN_GARDEN_DURATION_MS,
  EDEN_HARVEST_NODES,
  EDEN_MAX_VISITS_PER_DAY,
  EDEN_REWARD_PER_ITEM_GEMS,
  formatEdenCooldownClock,
  formatEdenCountdown,
  formatEdenTimeOfDay,
  getEdenEntryQuotaState,
  getEligibleEdenPartner,
} from '../data/edenGardenCatalog';
import {
  cancelEdenGardenInvite,
  consumePendingEdenSessionTarget,
  createEdenGardenInvite,
  endEdenGardenSession,
  formatEdenGardenError,
  openEdenGardenLobby,
  pickEdenGardenItemTx,
  respondEdenGardenInvite,
  setSuppressEdenAutoOpen,
  shouldSuppressEdenAutoOpen,
  subscribeEdenSessionOpen,
} from '../services/edenGardenService';
import { openMarriageHub } from '../services/marriageService';
import type { AppRoute, EdenGardenDoc } from '../types';
import { playLevelFanfare, playTileClick } from '../utils/gameSfx';
import { formatTimestampVi } from '../utils/helpers';

interface EdenGardenPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const EdenGardenPage: React.FC<EdenGardenPageProps> = ({ onNavigate }) => {
  const {
    profile,
    firebaseUser,
    leaderboard,
    hangarState,
    lessons,
    myMarriage,
    myActiveEngagement,
    myEdenGardens,
    addToast,
  } = useApp();

  const uid = firebaseUser?.uid || profile?.uid || '';
  const myName =
    profile?.fullName?.trim() ||
    firebaseUser?.displayName?.trim() ||
    firebaseUser?.email?.split('@')[0] ||
    'Phi công';

  const liveNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    leaderboard.forEach((e) => {
      if (e.uid && e.displayName?.trim()) {
        map.set(e.uid, e.displayName.trim());
      }
    });
    if (uid && myName) {
      map.set(uid, myName);
    }
    return map;
  }, [leaderboard, uid, myName]);

  const resolvedEdenGardens = useMemo(
    () =>
      myEdenGardens.map((g) => ({
        ...g,
        hostName: liveNameByUid.get(g.hostUid) || g.hostName,
        partnerName: liveNameByUid.get(g.partnerUid) || g.partnerName,
      })),
    [myEdenGardens, liveNameByUid]
  );

  const eligiblePartner = useMemo(
    () => getEligibleEdenPartner(uid, myMarriage, myActiveEngagement),
    [uid, myMarriage, myActiveEngagement]
  );

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(() => {
    const initial = consumePendingEdenSessionTarget();
    return initial ?? null;
  });
  const [optimisticSession, setOptimisticSession] = useState<EdenGardenDoc | null>(null);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [pickingNodeId, setPickingNodeId] = useState<string | null>(null);
  const [summarySession, setSummarySession] = useState<EdenGardenDoc | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const autoClosingExpiredIdsRef = useRef<Set<string>>(new Set());
  const prevOutgoingPendingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const unsub = subscribeEdenSessionOpen((sessionId) => {
      setSelectedSessionId(sessionId);
    });
    return unsub;
  }, []);

  const expiredActiveSessions = useMemo(
    () =>
      resolvedEdenGardens.filter(
        (s) => s.status === 'active' && s.endsAtMs > 0 && s.endsAtMs <= nowMs
      ),
    [resolvedEdenGardens, nowMs]
  );

  // Settle any expired 30-minute active sessions automatically so they never block creating a new visit
  useEffect(() => {
    if (!uid || expiredActiveSessions.length === 0) return;
    for (const s of expiredActiveSessions) {
      if (autoClosingExpiredIdsRef.current.has(s.sessionId)) continue;
      autoClosingExpiredIdsRef.current.add(s.sessionId);
      void endEdenGardenSession({ sessionId: s.sessionId, uid }).catch(() => {
        autoClosingExpiredIdsRef.current.delete(s.sessionId);
      });
    }
  }, [expiredActiveSessions, uid]);

  const activeSessions = useMemo(
    () =>
      resolvedEdenGardens.filter(
        (s) => s.status === 'active' && (!s.endsAtMs || s.endsAtMs > nowMs)
      ),
    [resolvedEdenGardens, nowMs]
  );
  const incomingInvites = useMemo(
    () => resolvedEdenGardens.filter((s) => s.status === 'pending' && s.partnerUid === uid),
    [resolvedEdenGardens, uid]
  );
  const outgoingInvites = useMemo(
    () => resolvedEdenGardens.filter((s) => s.status === 'pending' && s.hostUid === uid),
    [resolvedEdenGardens, uid]
  );
  const recentEndedSessions = useMemo(
    () => resolvedEdenGardens.filter((s) => s.status === 'ended').slice(0, 6),
    [resolvedEdenGardens]
  );

  const quotaState = useMemo(
    () => getEdenEntryQuotaState(resolvedEdenGardens, nowMs),
    [resolvedEdenGardens, nowMs]
  );

  // Detect when partner accepts one of our outgoing pending invites so host auto-enters with a toast
  useEffect(() => {
    const prevPending = prevOutgoingPendingIdsRef.current;
    const newlyAccepted = activeSessions.find(
      (s) => s.hostUid === uid && prevPending.has(s.sessionId)
    );
    prevOutgoingPendingIdsRef.current = new Set(outgoingInvites.map((s) => s.sessionId));
    if (newlyAccepted) {
      playLevelFanfare();
      setSuppressEdenAutoOpen(false);
      setSelectedSessionId(newlyAccepted.sessionId);
      addToast(
        'success',
        `${newlyAccepted.partnerName} đã đồng ý! Chào mừng hai bạn cùng vào Vườn địa đàng (30 phút)!`
      );
    }
  }, [activeSessions, outgoingInvites, uid, addToast]);

  // Auto-open active garden session unless learner explicitly returned to lobby
  useEffect(() => {
    if (shouldSuppressEdenAutoOpen()) return;
    if (!selectedSessionId && activeSessions.length > 0) {
      setSelectedSessionId(activeSessions[0].sessionId);
    }
  }, [activeSessions, selectedSessionId]);

  const liveSelectedSession: EdenGardenDoc | null = useMemo(
    () => resolvedEdenGardens.find((s) => s.sessionId === selectedSessionId) || null,
    [resolvedEdenGardens, selectedSessionId]
  );

  // Clear optimistic fallback once Firestore live listener catches up or user returns to lobby
  useEffect(() => {
    if (!selectedSessionId) {
      setOptimisticSession(null);
      return;
    }
    if (liveSelectedSession && optimisticSession?.sessionId === liveSelectedSession.sessionId) {
      if (liveSelectedSession.status === 'active' || liveSelectedSession.status === 'ended') {
        setOptimisticSession(null);
      }
    }
  }, [liveSelectedSession, optimisticSession, selectedSessionId]);

  const currentSession: EdenGardenDoc | null = useMemo(() => {
    if (liveSelectedSession) return liveSelectedSession;
    if (optimisticSession && optimisticSession.sessionId === selectedSessionId) {
      return optimisticSession;
    }
    return null;
  }, [liveSelectedSession, optimisticSession, selectedSessionId]);

  // If the current session flips to 'ended' or expired, show completion summary modal
  useEffect(() => {
    if (!currentSession) return;
    const isExpiredActive =
      currentSession.status === 'active' &&
      currentSession.endsAtMs > 0 &&
      currentSession.endsAtMs <= nowMs;
    if (currentSession.status === 'ended' || isExpiredActive) {
      if (isExpiredActive && uid) {
        void endEdenGardenSession({ sessionId: currentSession.sessionId, uid }).catch(() => undefined);
      }
      setSummarySession(currentSession);
      setSuppressEdenAutoOpen(true);
      setSelectedSessionId(null);
      setOptimisticSession(null);
    }
  }, [currentSession, nowMs, uid]);

  const handleSendInvite = async () => {
    if (!uid || !eligiblePartner || sendingInvite) return;
    if (!quotaState.canStartNewVisit) {
      addToast(
        'info',
        quotaState.blockMessageVi ||
          'Bạn đã đạt giới hạn lượt vào Vườn địa đàng hoặc đang trong thời gian chờ 5 giờ.'
      );
      return;
    }
    setSendingInvite(true);
    try {
      await createEdenGardenInvite({
        hostUid: uid,
        hostName: myName,
        hostEquipped: {
          ...hangarState.equipped,
          gender: hangarState.pilotGender ?? hangarState.equipped.gender ?? 'male',
        },
        partner: eligiblePartner,
      });
      playTileClick();
      setSuppressEdenAutoOpen(false);
      addToast(
        'success',
        `Đã gửi lời mời tới ${eligiblePartner.partnerName}. Khi ${eligiblePartner.partnerName} đồng ý, cả hai sẽ cùng bước vào Vườn địa đàng!`
      );
    } catch (err) {
      addToast(
        'error',
        formatEdenGardenError(err, 'Không thể gửi lời mời vào Vườn địa đàng.')
      );
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRespondInvite = async (
    session: EdenGardenDoc,
    decision: 'active' | 'declined'
  ) => {
    if (!uid || busyActionId) return;
    setBusyActionId(session.sessionId);
    try {
      await respondEdenGardenInvite({
        sessionId: session.sessionId,
        partnerUid: uid,
        decision,
      });
      if (decision === 'active') {
        const startedAtMs = Date.now();
        playLevelFanfare();
        setOptimisticSession({
          ...session,
          status: 'active',
          startedAtMs,
          endsAtMs: startedAtMs + EDEN_GARDEN_DURATION_MS,
        });
        setSuppressEdenAutoOpen(false);
        setSelectedSessionId(session.sessionId);
        addToast('success', `Chào mừng hai bạn vào Vườn địa đàng (30 phút)!`);
      } else {
        playTileClick();
        addToast('info', 'Đã từ chối lời mời Vườn địa đàng.');
      }
    } catch (err) {
      addToast('error', formatEdenGardenError(err, 'Không thể phản hồi lời mời.'));
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCancelInvite = async (session: EdenGardenDoc) => {
    if (!uid || busyActionId) return;
    setBusyActionId(session.sessionId);
    try {
      await cancelEdenGardenInvite({ sessionId: session.sessionId, hostUid: uid });
      playTileClick();
      if (selectedSessionId === session.sessionId) {
        setSelectedSessionId(null);
      }
      addToast('info', 'Đã thu hồi lời mời Vườn địa đàng.');
    } catch (err) {
      addToast('error', formatEdenGardenError(err, 'Không thể hủy lời mời.'));
    } finally {
      setBusyActionId(null);
    }
  };

  const handlePickNode = useCallback(
    async (nodeId: string): Promise<boolean> => {
      if (!currentSession || currentSession.status !== 'active' || !uid) return false;
      setPickingNodeId(nodeId);
      try {
        await pickEdenGardenItemTx({
          sessionId: currentSession.sessionId,
          uid,
          nodeId,
          localHangar: hangarState,
        });
        setOptimisticSession((prev) => {
          if (!prev || prev.sessionId !== currentSession.sessionId) return prev;
          if (prev.harvestedNodeIds.includes(nodeId)) return prev;
          const isHost = prev.hostUid === uid;
          return {
            ...prev,
            harvestedNodeIds: [...prev.harvestedNodeIds, nodeId],
            hostPickedCount: isHost ? prev.hostPickedCount + 1 : prev.hostPickedCount,
            partnerPickedCount: isHost ? prev.partnerPickedCount : prev.partnerPickedCount + 1,
            hostClaimedGems: isHost
              ? prev.hostClaimedGems + EDEN_REWARD_PER_ITEM_GEMS
              : prev.hostClaimedGems,
            partnerClaimedGems: isHost
              ? prev.partnerClaimedGems
              : prev.partnerClaimedGems + EDEN_REWARD_PER_ITEM_GEMS,
          };
        });
        return true;
      } catch (err) {
        addToast('error', formatEdenGardenError(err, 'Chưa thể hái vật phẩm này.'));
        return false;
      } finally {
        setPickingNodeId(null);
      }
    },
    [currentSession, uid, hangarState, addToast]
  );

  const handleEndSession = useCallback(async () => {
    if (!currentSession || !uid) {
      setOptimisticSession(null);
      openEdenGardenLobby();
      return;
    }
    try {
      await endEdenGardenSession({ sessionId: currentSession.sessionId, uid });
      setSummarySession(currentSession);
      setOptimisticSession(null);
      setSelectedSessionId(null);
    } catch {
      setOptimisticSession(null);
      openEdenGardenLobby();
    }
  }, [currentSession, uid]);

  // Active 3D Garden Play Mode
  if (
    currentSession &&
    currentSession.status === 'active' &&
    (!currentSession.endsAtMs || currentSession.endsAtMs > nowMs)
  ) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playTileClick();
                setOptimisticSession(null);
                openEdenGardenLobby();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại sảnh</span>
            </button>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Flower2 className="w-5 h-5 text-rose-500" />
              <span>Vườn địa đàng 3D</span>
            </h2>
          </div>

          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Trả lời đúng 1 câu trắc nghiệm tiếng Anh cho mỗi hoa/quả để nhận ngay{' '}
            <strong className="text-amber-600 dark:text-amber-400">
              +{EDEN_REWARD_PER_ITEM_GEMS} Ngọc & +15 Exp
            </strong>
          </div>
        </div>

        <EdenGarden3DScene
          session={currentSession}
          currentUid={uid}
          lessons={lessons}
          pickingNodeId={pickingNodeId}
          onPickNode={handlePickNode}
          onTimeExpired={() => {
            addToast('info', 'Đã hết 30 phút dạo Vườn địa đàng!');
            void handleEndSession();
          }}
          onLeaveGarden={() => void handleEndSession()}
        />
      </div>
    );
  }

  const hasOpenInviteOrActiveWithPartner =
    Boolean(eligiblePartner) &&
    (activeSessions.length > 0 || outgoingInvites.length > 0 || incomingInvites.length > 0);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl border border-rose-300/60 dark:border-rose-800/60 bg-gradient-to-br from-sky-50 via-rose-50/70 to-amber-50/80 dark:from-slate-900 dark:via-rose-950/30 dark:to-sky-950/30 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <Sparkles className="w-4 h-4" />
              <span>Thế giới 3D Three.js & GSAP · Dành riêng cho cặp đôi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              <Flower2 className="w-7 h-7 text-rose-500 shrink-0" />
              <span>Vườn địa đàng</span>
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Dạo bước bên nhau giữa thảm hoa rực rỡ, cây ăn trái sum suê, dòng suối xanh mát bắc cầu gỗ, cột đá thành cổ châu Âu và ánh nắng chan hòa. Cần đối phương đồng ý lời mời để cả hai cùng vào vườn, tối đa{' '}
              <strong className="text-rose-600 dark:text-rose-300">{EDEN_MAX_VISITS_PER_DAY} lần/ngày</strong>{' '}
              (mỗi lần cách nhau <strong className="text-sky-600 dark:text-sky-300">5 giờ</strong>) và nhận ngay{' '}
              <strong className="text-amber-600 dark:text-amber-300">+50 Ngọc & +15 Exp/món</strong> trong{' '}
              <strong className="text-sky-600 dark:text-sky-300">
                {Math.round(EDEN_GARDEN_DURATION_MS / 60000)} phút
              </strong>
              .
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0 text-center">
            <div className="rounded-xl border border-white/70 dark:border-slate-700/70 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Thưởng hái
              </div>
              <div className="text-sm sm:text-base font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                +50 Ngọc
              </div>
            </div>
            <div className="rounded-xl border border-white/70 dark:border-slate-700/70 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Lượt hôm nay
              </div>
              <div className="text-sm sm:text-base font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                {quotaState.remainingToday}/{EDEN_MAX_VISITS_PER_DAY} lượt
              </div>
            </div>
            <div className="rounded-xl border border-white/70 dark:border-slate-700/70 bg-white/85 dark:bg-slate-900/80 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Giãn cách
              </div>
              <div className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                5 giờ / lần
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Strict Eligibility Gate: Married or Engaged Only */}
      {!eligiblePartner ? (
        <div className="rounded-2xl border border-amber-300/70 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              Chỉ dành cho cặp đôi đã kết hôn hoặc đã cầu hôn thành công
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Vườn địa đàng chỉ mở cổng cho hai phi công đang đính hôn (đồng ý lời cầu hôn) hoặc đã chính thức kết hôn. Hãy vào Bảng xếp hạng để gửi lời cầu hôn hoặc kiểm tra Hộp Cầu hôn & Hôn nhân nhé!
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => openMarriageHub('incoming')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-400 hover:to-pink-400 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4" />
              <span>Mở Hộp Cầu hôn & Hôn nhân</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('leaderboard')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Xem Bảng xếp hạng</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Couple Invite Card */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-md">
                  <Heart className="w-6 h-6 fill-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    {eligiblePartner.statusLabelVi}
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white truncate">
                    {myName} ❤️ {eligiblePartner.partnerName}
                  </h2>
                </div>
              </div>

              {!hasOpenInviteOrActiveWithPartner && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={sendingInvite || !quotaState.canStartNewVisit}
                    onClick={() => void handleSendInvite()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white text-xs sm:text-sm font-extrabold shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {sendingInvite
                        ? 'Đang gửi lời mời...'
                        : `Gửi lời mời vào Vườn tới ${eligiblePartner.partnerName}`}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Daily Limit & 5-Hour Cooldown Status */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-sky-500 shrink-0" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Quy tắc vào vườn: Tối đa {EDEN_MAX_VISITS_PER_DAY} lần/ngày · Cách nhau 5 giờ · Cần cả 2 đồng ý
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Hôm nay đã vào {quotaState.todayVisitsCount}/{EDEN_MAX_VISITS_PER_DAY} lượt
                    {quotaState.cooldownRemainingMs > 0 &&
                      quotaState.blockReason === 'cooldown' &&
                      ` · Chờ thêm ${formatEdenCooldownClock(quotaState.cooldownRemainingMs)} (mở lúc ${formatEdenTimeOfDay(quotaState.nextAllowedAtMs)})`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {[0, 1].map((idx) => {
                  const used = idx < quotaState.todayVisitsCount;
                  return (
                    <span
                      key={idx}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border tabular-nums ${
                        used
                          ? 'bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 line-through'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      Lần {idx + 1}
                    </span>
                  );
                })}
              </div>
            </div>

            {quotaState.blockReason === 'daily_limit' && (
              <div className="rounded-xl border border-amber-400/60 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
                {quotaState.blockMessageVi}
              </div>
            )}
            {quotaState.blockReason === 'cooldown' && (
              <div className="rounded-xl border border-sky-400/60 bg-sky-500/10 px-4 py-3 text-xs font-semibold text-sky-800 dark:text-sky-200 tabular-nums">
                {quotaState.blockMessageVi}
              </div>
            )}

            {/* Active Session Banner */}
            {activeSessions.map((session) => (
              <div
                key={session.sessionId}
                className="rounded-xl border border-emerald-400/60 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Trees className="w-4 h-4" />
                    <span>
                      Vườn địa đàng đang mở cửa!{' '}
                      {session.endsAtMs > 0 &&
                        `(${formatEdenCountdown(Math.max(0, session.endsAtMs - nowMs))})`}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    Đã hái {session.harvestedNodeIds.length}/{EDEN_HARVEST_NODES.length} hoa & quả cùng{' '}
                    {session.hostUid === uid ? session.partnerName : session.hostName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playTileClick();
                    setSuppressEdenAutoOpen(false);
                    setSelectedSessionId(session.sessionId);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  <Flower2 className="w-4 h-4" />
                  <span>Vào Vườn 3D ngay</span>
                </button>
              </div>
            ))}

            {/* Incoming Invites */}
            {incomingInvites.map((inv) => (
              <div
                key={inv.sessionId}
                className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                    Lời mời từ {inv.hostName}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200">
                    Bấm chấp nhận để cả hai cùng vào Vườn địa đàng và bắt đầu 30 phút hái hoa & quả (+50 Ngọc/món).
                  </p>
                  {!quotaState.canStartNewVisit && quotaState.blockMessageVi && (
                    <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      {quotaState.blockMessageVi}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyActionId === inv.sessionId || !quotaState.canStartNewVisit}
                    onClick={() => void handleRespondInvite(inv, 'active')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Chấp nhận & Vào vườn</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyActionId === inv.sessionId}
                    onClick={() => void handleRespondInvite(inv, 'declined')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Từ chối</span>
                  </button>
                </div>
              </div>
            ))}

            {/* Outgoing Pending Invites */}
            {outgoingInvites.map((inv) => (
              <div
                key={inv.sessionId}
                className="rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-extrabold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Đang chờ {inv.partnerName} đồng ý vào Vườn địa đàng...</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Theo quy tắc mới, chỉ khi {inv.partnerName} bấm Chấp nhận lời mời thì cả hai bạn mới cùng bước vào Vườn địa đàng (30 phút).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyActionId === inv.sessionId}
                    onClick={() => void handleCancelInvite(inv)}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Hủy lời mời
                  </button>
                </div>
              </div>
            ))}

            {/* Garden Guide Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">
                  Cùng đồng ý · Tối đa 2 lần/ngày
                </div>
                <p>
                  Hai bạn chỉ vào được khi đối phương chấp nhận lời mời. Mỗi ngày vào tối đa {EDEN_MAX_VISITS_PER_DAY} lần và mỗi lần cách nhau ít nhất 5 giờ đồng hồ.
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">
                  Trả lời tiếng Anh · Hái hoa & bứt quả +50 Ngọc
                </div>
                <p>
                  Nhấn vào hoa hồng, tulip, hướng dương, bách hợp, oải hương hoặc trái cây trên cây và vượt qua 1 câu trắc nghiệm tiếng Anh để thu hoạch +50 Ngọc mỗi món trong 30 phút.
                </p>
              </div>
            </div>
          </div>

          {/* Recent Visits History */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-500" />
              <span>Nhật ký dạo vườn gần đây</span>
            </h3>
            {recentEndedSessions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                Chưa có chuyến dạo Vườn địa đàng nào hoàn thành. Hãy mời người thương vào hái hoa & quả ngay!
              </p>
            ) : (
              <div className="space-y-2.5">
                {recentEndedSessions.map((item) => {
                  const isHost = item.hostUid === uid;
                  const mine = isHost ? item.hostPickedCount : item.partnerPickedCount;
                  const theirs = isHost ? item.partnerPickedCount : item.hostPickedCount;
                  const partner = isHost ? item.partnerName : item.hostName;
                  return (
                    <div
                      key={item.sessionId}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
                        <span className="truncate">Cùng {partner}</span>
                        <span className="text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                          +{(mine * EDEN_REWARD_PER_ITEM_GEMS).toLocaleString('vi-VN')} Ngọc
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          Bạn: {mine} · {partner}: {theirs}
                        </span>
                        <span>{formatTimestampVi(item.endedAtMs || item.createdAtMs)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Session Completed Modal */}
      {summarySession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-white dark:bg-slate-900 p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center mx-auto shadow-lg">
              <Flower2 className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-rose-500">
                Hoàn thành chuyến dạo vườn
              </div>
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Tạm biệt Vườn địa đàng!
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Cảm ơn hai bạn đã cùng nhau tận hưởng những phút giây thật đẹp.
              </p>
            </div>

            {(() => {
              const isHost = summarySession.hostUid === uid;
              const mine = isHost
                ? summarySession.hostPickedCount
                : summarySession.partnerPickedCount;
              const theirs = isHost
                ? summarySession.partnerPickedCount
                : summarySession.hostPickedCount;
              const partner = isHost
                ? liveNameByUid.get(summarySession.partnerUid) || summarySession.partnerName
                : liveNameByUid.get(summarySession.hostUid) || summarySession.hostName;
              const gems = mine * EDEN_REWARD_PER_ITEM_GEMS;
              return (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Số hoa & quả bạn hái</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      {mine} món
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      {partner} đã hái
                    </span>
                    <span className="font-extrabold text-sky-600 dark:text-sky-400">
                      {theirs} món
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      Tổng Ngọc bạn nhận được
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-extrabold text-amber-600 dark:text-amber-400">
                      <Gem className="w-4 h-4" />+{gems.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                </div>
              );
            })()}

            <button
              type="button"
              onClick={() => setSummarySession(null)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
