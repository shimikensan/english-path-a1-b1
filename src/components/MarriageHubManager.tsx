import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import confetti from '../utils/safeConfetti';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Flower2,
  Gem,
  Heart,
  HeartCrack,
  HeartHandshake,
  Lock,
  Send,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  AnimatedTabPanel,
  TabActiveIndicator,
  useTabDirection,
} from './MotionTabTransition';
import { useApp } from '../context/AppContext';
import {
  DIVORCE_COST_GEMS,
  openMarriageHub,
  PROPOSAL_FEE_GEMS,
  PROPOSAL_MIN_GEMS_REQUIRED,
  subscribeMarriageUiEvents,
  WEDDING_MIN_GEMS_REQUIRED,
} from '../services/marriageService';
import type { PilotMarriageDoc, ProposalTarget } from '../types';
import { formatTimestampVi } from '../utils/helpers';
import { playCorrectChime, playLevelFanfare, playTileClick } from '../utils/gameSfx';

const QUICK_PROPOSAL_MESSAGES = [
  'Cùng bay qua mọi chân trời tiếng Anh cùng anh/em nhé!',
  'Làm bạn đồng hành suốt chặng đường cùng mình nha!',
  'Đồng ý làm vợ/chồng của mình nhé!',
] as const;

const MAX_WEDDING_CELEBRATION_SHOWS = 10;
const WEDDING_CELEBRATION_COUNT_KEY_PREFIX = 'pilot_wedding_celebration_counts_v1_';
const sessionShownCelebrationKeys = new Set<string>();

function readWeddingCelebrationCounts(uid: string): Record<string, number> {
  if (typeof window === 'undefined' || !uid) return {};
  try {
    const raw = window.localStorage.getItem(`${WEDDING_CELEBRATION_COUNT_KEY_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        result[key] = Math.floor(val);
      }
    }
    return result;
  } catch {
    return {};
  }
}

function consumeWeddingCelebrationQuota(uid: string, marriageId: string): boolean {
  if (!uid || !marriageId) return false;
  const sessionKey = `${uid}:${marriageId}`;
  if (sessionShownCelebrationKeys.has(sessionKey)) {
    return false;
  }
  const counts = readWeddingCelebrationCounts(uid);
  const currentCount = counts[marriageId] ?? 0;
  if (currentCount >= MAX_WEDDING_CELEBRATION_SHOWS) {
    sessionShownCelebrationKeys.add(sessionKey);
    return false;
  }
  const nextCount = currentCount + 1;
  sessionShownCelebrationKeys.add(sessionKey);
  if (typeof window !== 'undefined') {
    try {
      const entries = Object.entries({ ...counts, [marriageId]: nextCount }).slice(-30);
      window.localStorage.setItem(
        `${WEDDING_CELEBRATION_COUNT_KEY_PREFIX}${uid}`,
        JSON.stringify(Object.fromEntries(entries))
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
  return true;
}

function fireWeddingConfetti(): void {
  try {
    const colors = ['#F43F5E', '#EC4899', '#F59E0B', '#FDE047', '#FFFFFF'];
    void confetti({
      particleCount: 85,
      spread: 75,
      origin: { y: 0.58 },
      colors,
    });
    window.setTimeout(() => {
      void confetti({
        particleCount: 55,
        angle: 60,
        spread: 60,
        origin: { x: 0.12, y: 0.65 },
        colors,
      });
      void confetti({
        particleCount: 55,
        angle: 120,
        spread: 60,
        origin: { x: 0.88, y: 0.65 },
        colors,
      });
    }, 240);
  } catch {
    // Ignore confetti failures in restricted canvases
  }
}

interface MarriageHubManagerProps {
  onNavigateToPilotHangar?: () => void;
  onOpenEdenGarden?: () => void;
}

export function MarriageHubManager({
  onNavigateToPilotHangar,
  onOpenEdenGarden,
}: MarriageHubManagerProps) {
  const {
    profile,
    firebaseUser,
    leaderboard,
    hangarState,
    gemBreakdown,
    myProposals,
    myActiveEngagement,
    myMarriage,
    proposeMarriage,
    respondProposal,
    divorceCurrentMarriage,
    addToast,
  } = useApp();

  const currentUid = profile?.uid || firebaseUser?.uid || '';
  const myGender = hangarState.pilotGender;

  const liveNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    leaderboard.forEach((e) => {
      if (e.uid && e.displayName?.trim()) {
        map.set(e.uid, e.displayName.trim());
      }
    });
    if (profile?.uid && profile.fullName?.trim()) {
      map.set(profile.uid, profile.fullName.trim());
    }
    return map;
  }, [leaderboard, profile?.uid, profile?.fullName]);

  const resolveDisplayName = (uid: string | undefined, fallback: string): string =>
    (uid && liveNameByUid.get(uid)) || fallback;

  const [proposeTarget, setProposeTarget] = useState<ProposalTarget | null>(null);
  const [proposalMessage, setProposalMessage] = useState('');
  const [submittingProposal, setSubmittingProposal] = useState(false);

  const [hubOpen, setHubOpen] = useState(false);
  const [hubTab, setHubTab] = useState<'incoming' | 'sent' | 'status'>('incoming');
  const hubTabDirection = useTabDirection(hubTab, ['incoming', 'sent', 'status'] as const);
  const [actingProposalId, setActingProposalId] = useState<string | null>(null);

  const [divorceConfirmOpen, setDivorceConfirmOpen] = useState(false);
  const [submittingDivorce, setSubmittingDivorce] = useState(false);

  const [celebratingMarriage, setCelebratingMarriage] = useState<PilotMarriageDoc | null>(null);

  const seenIncomingIdsRef = useRef<Set<string>>(new Set());
  const seenMarriageIdRef = useRef<string | null>(null);
  const initializedRef = useRef(false);
  const currentUidRef = useRef(currentUid);
  currentUidRef.current = currentUid;

  // Listen to global UI events from Leaderboard / PilotHangarPage
  useEffect(() => {
    return subscribeMarriageUiEvents((event) => {
      if (event.type === 'open-propose') {
        setProposalMessage('');
        setProposeTarget(event.target);
      } else if (event.type === 'open-hub') {
        setHubTab(event.tab ?? 'incoming');
        setHubOpen(true);
      } else if (event.type === 'open-divorce') {
        setDivorceConfirmOpen(true);
      } else if (event.type === 'celebrate-marriage') {
        const uid = currentUidRef.current;
        if (
          event.marriage.status === 'married' &&
          event.marriage.marriageId &&
          (!uid || consumeWeddingCelebrationQuota(uid, event.marriage.marriageId))
        ) {
          seenMarriageIdRef.current = event.marriage.marriageId;
          setCelebratingMarriage(event.marriage);
          playLevelFanfare();
          fireWeddingConfetti();
        }
      }
    });
  }, []);

  // Reset tracking when user changes
  useEffect(() => {
    seenIncomingIdsRef.current.clear();
    seenMarriageIdRef.current = null;
    initializedRef.current = false;
    if (!currentUid) {
      sessionShownCelebrationKeys.clear();
    }
  }, [currentUid]);

  // Live toast notification when a new proposal arrives
  useEffect(() => {
    if (!currentUid) return;

    const incomingPending = myProposals.filter(
      (p) => p.status === 'pending' && p.recipientUid === currentUid
    );

    if (!initializedRef.current) {
      incomingPending.forEach((p) => seenIncomingIdsRef.current.add(p.proposalId));
      initializedRef.current = true;
      return;
    }

    for (const p of incomingPending) {
      if (!seenIncomingIdsRef.current.has(p.proposalId)) {
        seenIncomingIdsRef.current.add(p.proposalId);
        playCorrectChime();
        const liveProposerName = resolveDisplayName(p.proposerUid, p.proposerName);
        addToast('info', `${liveProposerName} vừa gửi lời cầu hôn đến bạn!`, {
          title: 'Lời cầu hôn mới',
          durationMs: 9000,
          action: {
            label: 'Xem ngay',
            onClick: () => openMarriageHub('incoming'),
          },
        });
      }
    }
  }, [currentUid, myProposals, liveNameByUid, addToast]);

  // Show wedding celebration modal at most 10 times after getting married
  useEffect(() => {
    if (
      !currentUid ||
      !myMarriage ||
      myMarriage.status !== 'married' ||
      !myMarriage.marriageId
    ) {
      return;
    }
    if (seenMarriageIdRef.current === myMarriage.marriageId) {
      return;
    }
    seenMarriageIdRef.current = myMarriage.marriageId;
    if (!consumeWeddingCelebrationQuota(currentUid, myMarriage.marriageId)) {
      return;
    }
    setCelebratingMarriage(myMarriage);
    playLevelFanfare();
    fireWeddingConfetti();
  }, [currentUid, myMarriage]);

  const incomingProposals = useMemo(
    () => myProposals.filter((p) => p.recipientUid === currentUid),
    [myProposals, currentUid]
  );

  const sentProposals = useMemo(
    () => myProposals.filter((p) => p.proposerUid === currentUid),
    [myProposals, currentUid]
  );

  const pendingIncoming = useMemo(
    () => incomingProposals.filter((p) => p.status === 'pending'),
    [incomingProposals]
  );

  const handleConfirmProposal = async () => {
    if (!proposeTarget || submittingProposal) return;
    setSubmittingProposal(true);
    try {
      const ok = await proposeMarriage({
        recipientUid: proposeTarget.recipientUid,
        recipientName: proposeTarget.recipientName,
        recipientGender: proposeTarget.recipientGender,
        message: proposalMessage,
      });
      if (ok) {
        playCorrectChime();
        setProposeTarget(null);
        setProposalMessage('');
      }
    } finally {
      setSubmittingProposal(false);
    }
  };

  const handleRespond = async (
    proposalId: string,
    action: 'accepted' | 'declined' | 'cancelled'
  ) => {
    if (actingProposalId) return;
    setActingProposalId(proposalId);
    try {
      playTileClick();
      const ok = await respondProposal(proposalId, action);
      if (ok && action === 'accepted') {
        playLevelFanfare();
        fireWeddingConfetti();
        setHubTab('status');
      }
    } finally {
      setActingProposalId(null);
    }
  };

  const handleConfirmDivorce = async () => {
    if (!myMarriage || submittingDivorce) return;
    setSubmittingDivorce(true);
    try {
      const ok = await divorceCurrentMarriage();
      if (ok) {
        seenMarriageIdRef.current = null;
        setDivorceConfirmOpen(false);
      }
    } finally {
      setSubmittingDivorce(false);
    }
  };

  if (typeof document === 'undefined') return null;

  const meetsProposalThreshold = gemBreakdown.availableGems >= PROPOSAL_MIN_GEMS_REQUIRED;
  const missingForProposal = Math.max(0, PROPOSAL_MIN_GEMS_REQUIRED - gemBreakdown.availableGems);
  const canAffordDivorce = gemBreakdown.availableGems >= DIVORCE_COST_GEMS;
  const missingForDivorce = Math.max(0, DIVORCE_COST_GEMS - gemBreakdown.availableGems);
  const resolvedCelebratingMarriage = useMemo(() => {
    if (!celebratingMarriage) return null;
    const base =
      myMarriage && myMarriage.marriageId === celebratingMarriage.marriageId
        ? myMarriage
        : celebratingMarriage;
    return {
      ...base,
      groomName: resolveDisplayName(base.groomUid, base.groomName),
      brideName: resolveDisplayName(base.brideUid, base.brideName),
    };
  }, [celebratingMarriage, myMarriage, liveNameByUid]);

  const resolvedProposeTarget = useMemo(() => {
    if (!proposeTarget) return null;
    return {
      ...proposeTarget,
      recipientName: resolveDisplayName(proposeTarget.recipientUid, proposeTarget.recipientName),
    };
  }, [proposeTarget, liveNameByUid]);

  const currentSpouseName = myMarriage
    ? myMarriage.groomUid === currentUid
      ? resolveDisplayName(myMarriage.brideUid, myMarriage.brideName)
      : resolveDisplayName(myMarriage.groomUid, myMarriage.groomName)
    : '';
  const currentSpouseGenderLabel = myMarriage
    ? myMarriage.groomUid === currentUid
      ? '♀ Phi Công Nữ'
      : '♂ Phi Công Nam'
    : '';

  return (
    <>
      {/* 1. Proposal Composer Modal */}
      {resolvedProposeTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/80 px-4 py-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="propose-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !submittingProposal) {
                setProposeTarget(null);
              }
            }}
          >
            <div className="w-full max-w-md rounded-2xl border border-rose-300/60 dark:border-rose-800/70 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-rose-100 dark:border-rose-900/60 bg-gradient-to-r from-rose-50 via-pink-50 to-amber-50/70 dark:from-rose-950/50 dark:via-pink-950/40 dark:to-slate-900 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-pink-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Heart className="w-4 h-4 fill-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Gửi lời cầu hôn
                    </div>
                    <h3
                      id="propose-modal-title"
                      className="text-base font-extrabold text-slate-900 dark:text-white truncate"
                    >
                      Cầu hôn {resolvedProposeTarget.recipientName}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submittingProposal}
                  onClick={() => setProposeTarget(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-2 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Người được cầu hôn</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {resolvedProposeTarget.recipientName}{' '}
                      <span
                        className={
                          resolvedProposeTarget.recipientGender === 'female'
                            ? 'text-pink-600 dark:text-pink-400'
                            : 'text-sky-600 dark:text-sky-400'
                        }
                      >
                        ({resolvedProposeTarget.recipientGender === 'female' ? '♀ Phi Công Nữ' : '♂ Phi Công Nam'})
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Điều kiện số dư</span>
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        meetsProposalThreshold
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {meetsProposalThreshold ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      Tối thiểu {PROPOSAL_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Ngọc hiện có của bạn</span>
                    <span className="inline-flex items-center gap-1 font-extrabold text-sky-600 dark:text-sky-400">
                      <Gem className="w-3.5 h-3.5" />
                      {gemBreakdown.availableGems.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Phí cầu hôn
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-extrabold text-rose-600 dark:text-rose-400">
                      <Gem className="w-3.5 h-3.5" />
                      {PROPOSAL_FEE_GEMS.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="proposal-message-input"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Lời nhắn gửi kèm (tùy chọn)
                  </label>
                  <textarea
                    id="proposal-message-input"
                    rows={2}
                    maxLength={200}
                    value={proposalMessage}
                    onChange={(e) => setProposalMessage(e.target.value)}
                    placeholder="Viết vài lời ngọt ngào gửi tới đối phương..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500 resize-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROPOSAL_MESSAGES.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setProposalMessage(preset)}
                        className="text-[11px] px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer text-left"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Sau khi đối phương đồng ý, nhân vật <strong>Phi Công Nam</strong> có thể vào mục{' '}
                  <strong>Phi Công 3D</strong> và chuẩn bị đủ{' '}
                  <strong>{WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc</strong> để tổ chức đám cưới chính thức trở thành vợ chồng.
                </p>

                {!meetsProposalThreshold && (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                    Bạn cần thêm {missingForProposal.toLocaleString('vi-VN')} Ngọc để đạt mốc{' '}
                    {PROPOSAL_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc mới có thể cầu hôn.
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={submittingProposal}
                    onClick={() => setProposeTarget(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={!meetsProposalThreshold || submittingProposal}
                    onClick={() => void handleConfirmProposal()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {submittingProposal
                        ? 'Đang gửi...'
                        : `Xác nhận cầu hôn (-${PROPOSAL_FEE_GEMS.toLocaleString('vi-VN')} Ngọc)`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 2. Marriage & Proposal Hub Modal */}
      {hubOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/80 px-3 sm:px-5 py-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="marriage-hub-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setHubOpen(false);
              }
            }}
          >
            <div className="w-full max-w-xl max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
              <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-rose-50/90 via-pink-50/70 to-amber-50/60 dark:from-rose-950/40 dark:via-slate-900 dark:to-slate-900 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <HeartHandshake className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Kết đôi Phi Công 3D
                    </div>
                    <h3
                      id="marriage-hub-title"
                      className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate"
                    >
                      Hộp Cầu hôn & Hôn nhân
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHubOpen(false)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Đóng hộp cầu hôn"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="shrink-0 px-5 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto">
                {(
                  [
                    { id: 'incoming' as const, label: `Lời cầu hôn đến (${pendingIncoming.length})` },
                    { id: 'sent' as const, label: `Đã gửi (${sentProposals.length})` },
                    { id: 'status' as const, label: 'Tình trạng hôn nhân' },
                  ] as const
                ).map((t) => {
                  const active = hubTab === t.id;
                  return (
                    <motion.button
                      key={t.id}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setHubTab(t.id)}
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {active && (
                        <TabActiveIndicator
                          layoutId="marriage-hub-active-tab"
                          className="absolute inset-0 rounded-xl bg-rose-500 shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{t.label}</span>
                    </motion.button>
                  );
                })}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                <AnimatedTabPanel activeKey={hubTab} direction={hubTabDirection} className="space-y-3">
                {hubTab === 'incoming' && (
                  <>
                    {incomingProposals.length === 0 ? (
                      <div className="py-10 text-center space-y-2">
                        <Heart className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                          Chưa có lời cầu hôn nào gửi đến bạn
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Khi người chơi khác giới tính có ít nhất 10.000 Ngọc cầu hôn bạn từ Bảng xếp hạng, lời mời sẽ hiện ngay tại đây.
                        </p>
                      </div>
                    ) : (
                      incomingProposals.map((p) => {
                        const isPending = p.status === 'pending';
                        const busy = actingProposalId === p.proposalId;
                        return (
                          <div
                            key={p.proposalId}
                            className={`rounded-xl border p-4 space-y-3 ${
                              isPending
                                ? 'border-rose-300 dark:border-rose-800/80 bg-rose-50/50 dark:bg-rose-950/20'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                                    {resolveDisplayName(p.proposerUid, p.proposerName)}
                                  </span>
                                  <span
                                    className={`text-[11px] font-bold ${
                                      p.proposerGender === 'female'
                                        ? 'text-pink-600 dark:text-pink-400'
                                        : 'text-sky-600 dark:text-sky-400'
                                    }`}
                                  >
                                    {p.proposerGender === 'female' ? '♀ Phi Công Nữ' : '♂ Phi Công Nam'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                                  <Clock className="w-3 h-3" />
                                  {formatTimestampVi(p.createdAtMs)}
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                                  p.status === 'pending'
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                    : p.status === 'accepted'
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                      : p.status === 'married'
                                        ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {p.status === 'pending'
                                  ? 'Chờ phản hồi'
                                  : p.status === 'accepted'
                                    ? 'Đã đồng ý'
                                    : p.status === 'married'
                                      ? 'Đã kết hôn'
                                      : p.status === 'declined'
                                        ? 'Đã từ chối'
                                        : 'Đã hủy'}
                              </span>
                            </div>

                            {p.message && (
                              <p className="text-xs italic text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-900/80 rounded-lg px-3 py-2 border border-slate-200/70 dark:border-slate-800">
                                “{p.message}”
                              </p>
                            )}

                            {isPending && (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={busy || Boolean(myMarriage) || Boolean(myActiveEngagement)}
                                  onClick={() => void handleRespond(p.proposalId, 'accepted')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{busy ? 'Đang xử lý...' : 'Đồng ý cầu hôn'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleRespond(p.proposalId, 'declined')}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Từ chối</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </>
                )}

                {hubTab === 'sent' && (
                  <>
                    {sentProposals.length === 0 ? (
                      <div className="py-10 text-center space-y-2">
                        <Send className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                          Bạn chưa gửi lời cầu hôn nào
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Vào Bảng xếp hạng để chọn người chơi khác giới tính và gửi lời cầu hôn (cần tối thiểu 10.000 Ngọc, phí 2.000 Ngọc).
                        </p>
                      </div>
                    ) : (
                      sentProposals.map((p) => {
                        const busy = actingProposalId === p.proposalId;
                        return (
                          <div
                            key={p.proposalId}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                                  Gửi tới {resolveDisplayName(p.recipientUid, p.recipientName)}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                  Phí đã dùng: {p.feeGems.toLocaleString('vi-VN')} Ngọc ·{' '}
                                  {formatTimestampVi(p.createdAtMs)}
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                                  p.status === 'pending'
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                    : p.status === 'accepted'
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                      : p.status === 'married'
                                        ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {p.status === 'pending'
                                  ? 'Đang chờ đồng ý'
                                  : p.status === 'accepted'
                                    ? 'Đã đồng ý · Đính hôn'
                                    : p.status === 'married'
                                      ? 'Đã kết hôn'
                                      : p.status === 'declined'
                                        ? 'Đã từ chối'
                                        : 'Đã hủy'}
                              </span>
                            </div>

                            {p.message && (
                              <p className="text-xs italic text-slate-600 dark:text-slate-300">
                                “{p.message}”
                              </p>
                            )}

                            {p.status === 'pending' && (
                              <div className="pt-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleRespond(p.proposalId, 'cancelled')}
                                  className="text-xs font-bold text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                >
                                  {busy ? 'Đang hủy...' : 'Hủy lời cầu hôn'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </>
                )}

                {hubTab === 'status' && (
                  <div className="space-y-4">
                    {myMarriage ? (
                      <div className="rounded-2xl border border-rose-300/70 dark:border-rose-800/70 bg-gradient-to-br from-rose-50 via-pink-50/70 to-amber-50/60 dark:from-rose-950/40 dark:via-pink-950/25 dark:to-amber-950/20 p-5 text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center mx-auto shadow-md">
                          <Crown className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <div className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                            Chứng nhận Vợ Chồng Phi Công 3D
                          </div>
                          <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
                            {myMarriage.groomName} ❤️ {myMarriage.brideName}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            Hai bạn đã chính thức tổ chức đám cưới và trở thành vợ chồng vào{' '}
                            <span className="font-semibold">
                              {formatTimestampVi(myMarriage.marriedAtMs)}
                            </span>
                            .
                          </p>
                        </div>
                        {onOpenEdenGarden && (
                          <div className="pt-1 flex justify-center">
                            <button
                              type="button"
                              onClick={() => {
                                playTileClick();
                                setHubOpen(false);
                                onOpenEdenGarden();
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white text-xs font-extrabold shadow-sm cursor-pointer"
                            >
                              <Flower2 className="w-3.5 h-3.5" />
                              <span>Mời vợ/chồng vào Vườn địa đàng (30 phút)</span>
                            </button>
                          </div>
                        )}
                        <div className="pt-2 border-t border-rose-200/70 dark:border-rose-800/50 flex flex-col items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              playTileClick();
                              setDivorceConfirmOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300/80 dark:border-rose-700/80 bg-white/90 dark:bg-slate-900/80 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-bold transition-colors cursor-pointer"
                          >
                            <HeartCrack className="w-3.5 h-3.5" />
                            <span>
                              Ly hôn ({DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc)
                            </span>
                          </button>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Bên yêu cầu ly hôn thanh toán phí {DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc.
                          </p>
                        </div>
                      </div>
                    ) : myActiveEngagement ? (
                      <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/60 dark:bg-amber-950/25 p-5 space-y-3">
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                          <Sparkles className="w-4 h-4" />
                          <span>Đang đính hôn · Sẵn sàng tổ chức đám cưới</span>
                        </div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          Chú rể: {myActiveEngagement.groomName} & Cô dâu:{' '}
                          {myActiveEngagement.brideName}
                        </p>
                        {myGender === 'male' && myActiveEngagement.groomUid === currentUid ? (
                          <div className="space-y-2.5">
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              Đối phương đã đồng ý lời cầu hôn! Hãy vào mục <strong>Phi Công 3D</strong> để bấm nút <strong>Tổ chức đám cưới</strong> khi bạn có đủ{' '}
                              <strong>{WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc</strong>.
                            </p>
                            {onNavigateToPilotHangar && (
                              <button
                                type="button"
                                onClick={() => {
                                  setHubOpen(false);
                                  onNavigateToPilotHangar();
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white text-xs font-extrabold cursor-pointer"
                              >
                                <Heart className="w-3.5 h-3.5 fill-white" />
                                <span>Đi tới Phi Công 3D để tổ chức đám cưới</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            Hai bạn đã đính hôn thành công! Đang chờ nhân vật Nam ({myActiveEngagement.groomName}) chuẩn bị đủ{' '}
                            <strong>{WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc</strong> trong mục <strong>Phi Công 3D</strong> để tổ chức đám cưới.
                          </p>
                        )}
                        {onOpenEdenGarden && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                playTileClick();
                                setHubOpen(false);
                                onOpenEdenGarden();
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-200 text-xs font-extrabold cursor-pointer"
                            >
                              <Flower2 className="w-3.5 h-3.5" />
                              <span>Mời vào Vườn địa đàng (+50 Ngọc/hoa & quả)</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="py-10 text-center space-y-2">
                        <HeartHandshake className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                          Bạn hiện đang độc thân
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                          Vào Bảng xếp hạng để xem các phi công khác giới tính và gửi lời cầu hôn khi bạn có ít nhất 10.000 Ngọc.
                        </p>
                      </div>
                    )}
                  </div>
                )}
                </AnimatedTabPanel>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 3. Wedding Celebration Modal */}
      {resolvedCelebratingMarriage &&
        createPortal(
          <div
            className="fixed inset-0 z-[99] flex items-center justify-center bg-slate-950/85 px-4 py-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wedding-celebration-title"
          >
            <div className="w-full max-w-md rounded-2xl border border-amber-400/60 bg-gradient-to-b from-[#1E1028] via-[#170C20] to-[#0E0A16] text-white shadow-2xl overflow-hidden text-center p-6 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-amber-400 flex items-center justify-center mx-auto shadow-[0_0_32px_rgba(244,63,94,0.5)]">
                <Heart className="w-8 h-8 text-white fill-white" />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  Đám cưới thành công · Trăm năm hạnh phúc
                </div>
                <h3
                  id="wedding-celebration-title"
                  className="text-2xl font-extrabold tracking-tight text-white"
                >
                  Chính thức trở thành Vợ Chồng!
                </h3>
                <p className="text-base font-bold text-rose-300 pt-1">
                  ♂ {resolvedCelebratingMarriage.groomName} ❤️ ♀ {resolvedCelebratingMarriage.brideName}
                </p>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Xin chúc mừng hai phi công đã chính thức về chung một nhà! Danh hiệu Vợ Chồng đã được hiển thị trên Phi Công 3D và Bảng xếp hạng học viên.
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => fireWeddingConfetti()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Tung pháo hoa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCelebratingMarriage(null)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white text-xs font-extrabold cursor-pointer"
                >
                  <span>Tuyệt vời!</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      {/* 4. Divorce Confirmation Modal */}
      {divorceConfirmOpen &&
        myMarriage &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 px-4 py-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="divorce-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !submittingDivorce) {
                setDivorceConfirmOpen(false);
              }
            }}
          >
            <div className="w-full max-w-md rounded-2xl border border-rose-300/70 dark:border-rose-800/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-rose-100 dark:border-rose-900/60 bg-gradient-to-r from-rose-50 via-red-50/70 to-amber-50/40 dark:from-rose-950/60 dark:via-red-950/40 dark:to-slate-900 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-600 to-red-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <HeartCrack className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Ly hôn · Phí {DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc
                    </div>
                    <h3
                      id="divorce-modal-title"
                      className="text-base font-extrabold text-slate-900 dark:text-white truncate"
                    >
                      Xác nhận ly hôn
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submittingDivorce}
                  onClick={() => setDivorceConfirmOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Vợ / Chồng hiện tại</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {currentSpouseName}{' '}
                      <span className="text-rose-500 dark:text-rose-400">
                        ({currentSpouseGenderLabel})
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Ngọc hiện có của bạn</span>
                    <span className="inline-flex items-center gap-1 font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                      <Gem className="w-3.5 h-3.5" />
                      {gemBreakdown.availableGems.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Phí ly hôn (bên yêu cầu chịu)</span>
                    <span className="inline-flex items-center gap-1 font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                      -{DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      Số Ngọc còn lại
                    </span>
                    {canAffordDivorce ? (
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {(gemBreakdown.availableGems - DIVORCE_COST_GEMS).toLocaleString('vi-VN')} Ngọc
                      </span>
                    ) : (
                      <span className="font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                        Thiếu {missingForDivorce.toLocaleString('vi-VN')} Ngọc
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <p>
                    Sau khi xác nhận ly hôn, tài khoản của bạn sẽ bị trừ{' '}
                    <strong>{DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc</strong>. Danh hiệu Vợ Chồng sẽ được gỡ khỏi Bảng xếp hạng và Phi Công 3D, cả hai sẽ trở lại trạng thái độc thân.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={submittingDivorce}
                    onClick={() => setDivorceConfirmOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={submittingDivorce || !canAffordDivorce}
                    onClick={() => void handleConfirmDivorce()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
                  >
                    <HeartCrack className="w-3.5 h-3.5" />
                    <span>
                      {submittingDivorce
                        ? 'Đang xử lý...'
                        : `Xác nhận ly hôn (-${DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc)`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
