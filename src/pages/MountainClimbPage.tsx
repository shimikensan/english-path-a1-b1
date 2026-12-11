import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  Gem,
  Mountain,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { MountainClimb3DScene } from '../components/mountain/MountainClimb3DScene';
import { useApp } from '../context/AppContext';
import {
  formatMountainCountdown,
  getMountainPeakConfig,
  MOUNTAIN_PEAKS,
} from '../data/mountainClimb';
import {
  cancelActiveMountainClimbTx,
  cancelMountainClimbInvite,
  consumePendingMountainSessionTarget,
  ensureMountainClimbStartedAtTx,
  formatMountainClimbError,
  getEntitledGemsForMountainClimb,
  openMountainInviteComposer,
  respondMountainClimbInvite,
  retryMountainClimbTx,
  setSuppressMountainAutoOpen,
  shouldSuppressMountainAutoOpen,
  submitMountainAnswerTx,
  subscribeActiveMountainOpen,
  timeoutMountainClimbTx,
} from '../services/mountainClimbService';
import type { AppRoute, MountainClimbDoc } from '../types';

interface MountainClimbPageProps {
  onNavigate: (route: AppRoute) => void;
}

function playClimbSound(kind: 'pick' | 'pass' | 'fail' | 'summit') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'triangle', gainVal = 0.08) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };

    if (kind === 'pick') {
      tone(520, now, 0.09, 'sine', 0.06);
    } else if (kind === 'pass') {
      tone(523.25, now, 0.14, 'triangle', 0.09);
      tone(659.25, now + 0.09, 0.16, 'triangle', 0.09);
      tone(783.99, now + 0.18, 0.24, 'triangle', 0.1);
    } else if (kind === 'fail') {
      tone(330, now, 0.18, 'sawtooth', 0.07);
      tone(246.94, now + 0.15, 0.28, 'sawtooth', 0.07);
    } else if (kind === 'summit') {
      tone(523.25, now, 0.14, 'triangle', 0.1);
      tone(659.25, now + 0.1, 0.14, 'triangle', 0.1);
      tone(783.99, now + 0.2, 0.14, 'triangle', 0.1);
      tone(1046.5, now + 0.32, 0.45, 'triangle', 0.12);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1000);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export const MountainClimbPage: React.FC<MountainClimbPageProps> = ({ onNavigate }) => {
  const {
    profile,
    firebaseUser,
    leaderboard,
    lessons,
    myMountainClimbs,
    addToast,
  } = useApp();

  const uid = firebaseUser?.uid || profile?.uid || '';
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

  const resolvedMountainClimbs = useMemo(
    () =>
      myMountainClimbs.map((m) => ({
        ...m,
        hostName: liveNameByUid.get(m.hostUid) || m.hostName,
        partnerName: liveNameByUid.get(m.partnerUid) || m.partnerName,
      })),
    [myMountainClimbs, liveNameByUid]
  );

  const initialPendingTargetRef = useRef<string | null | undefined>(
    consumePendingMountainSessionTarget()
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(() =>
    typeof initialPendingTargetRef.current === 'string' ? initialPendingTargetRef.current : null
  );
  const [partnerSearch, setPartnerSearch] = useState('');
  const [submittingOption, setSubmittingOption] = useState<number | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [confirmGiveUpOpen, setConfirmGiveUpOpen] = useState(false);
  const [givingUp, setGivingUp] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const prevStageSigRef = useRef<string>('');
  const initStartSentRef = useRef<Set<string>>(new Set());
  const timeoutSentRef = useRef<Set<string>>(new Set());
  const hasAutoSelectedRef = useRef<boolean>(
    initialPendingTargetRef.current !== undefined || shouldSuppressMountainAutoOpen()
  );

  const returnToLobby = () => {
    hasAutoSelectedRef.current = true;
    setSuppressMountainAutoOpen(true);
    setConfirmGiveUpOpen(false);
    setSelectedSessionId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectSession = (sessionId: string) => {
    hasAutoSelectedRef.current = true;
    setSuppressMountainAutoOpen(false);
    setConfirmGiveUpOpen(false);
    setSelectedSessionId(sessionId);
  };

  // Open specific session (or explicitly return to lobby) when triggered from invite / hub / sidebar
  useEffect(() => {
    const unsub = subscribeActiveMountainOpen((sessionId) => {
      consumePendingMountainSessionTarget();
      hasAutoSelectedRef.current = true;
      setSuppressMountainAutoOpen(sessionId === null);
      setSelectedSessionId(sessionId);
      if (sessionId === null) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
    return () => unsub();
  }, []);

  // Auto-select latest active climb once on initial load if user hasn't picked/exited to lobby
  useEffect(() => {
    if (selectedSessionId) {
      const stillExists = resolvedMountainClimbs.some((m) => m.sessionId === selectedSessionId);
      if (stillExists) return;
      setSelectedSessionId(null);
      return;
    }
    if (hasAutoSelectedRef.current || shouldSuppressMountainAutoOpen()) return;
    const autoActive = resolvedMountainClimbs.find((m) => m.status === 'active');
    if (autoActive) {
      hasAutoSelectedRef.current = true;
      setSelectedSessionId(autoActive.sessionId);
    }
  }, [resolvedMountainClimbs, selectedSessionId]);

  const activeSession: MountainClimbDoc | null = useMemo(() => {
    if (!selectedSessionId) return null;
    return resolvedMountainClimbs.find((m) => m.sessionId === selectedSessionId) || null;
  }, [resolvedMountainClimbs, selectedSessionId]);

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') {
      setConfirmGiveUpOpen(false);
    }
  }, [activeSession]);

  // Initialize missing startedAtMs on active climbs and tick live countdown every second
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    if (
      uid &&
      !activeSession.startedAtMs &&
      !initStartSentRef.current.has(activeSession.sessionId)
    ) {
      initStartSentRef.current.add(activeSession.sessionId);
      void ensureMountainClimbStartedAtTx({
        sessionId: activeSession.sessionId,
        uid,
      });
    }
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSession, uid]);

  // Trigger timed_out failure state once countdown reaches 0
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active' || !uid) return;
    if (!activeSession.startedAtMs) return;
    const peak = getMountainPeakConfig(activeSession.totalQuestions);
    const remainingMs = activeSession.startedAtMs + peak.timeLimitMs - nowMs;
    if (remainingMs > 0) return;
    if (timeoutSentRef.current.has(activeSession.sessionId)) return;

    timeoutSentRef.current.add(activeSession.sessionId);
    void timeoutMountainClimbTx({
      sessionId: activeSession.sessionId,
      uid,
    })
      .then(() => {
        playClimbSound('fail');
      })
      .catch(() => {
        timeoutSentRef.current.delete(activeSession.sessionId);
      });
  }, [activeSession, nowMs, uid]);

  // Play co-op resolution sound effects whenever state transitions smoothly
  useEffect(() => {
    if (!activeSession) {
      prevStageSigRef.current = '';
      return;
    }
    const sig = `${activeSession.sessionId}|${activeSession.status}|${activeSession.stageStatus}|${activeSession.currentStepIndex}|${activeSession.lastClearedStep}`;
    if (prevStageSigRef.current && prevStageSigRef.current !== sig) {
      if (activeSession.status === 'summited') {
        playClimbSound('summit');
      } else if (
        activeSession.status === 'timed_out' ||
        activeSession.stageStatus === 'failed'
      ) {
        playClimbSound('fail');
      } else if (activeSession.lastClearedStep > 0 && activeSession.currentStepIndex > 0) {
        playClimbSound('pass');
      }
    }
    prevStageSigRef.current = sig;
  }, [activeSession]);

  const incomingInvites = useMemo(
    () => resolvedMountainClimbs.filter((m) => m.status === 'pending' && m.partnerUid === uid),
    [resolvedMountainClimbs, uid]
  );

  const outgoingInvites = useMemo(
    () => resolvedMountainClimbs.filter((m) => m.status === 'pending' && m.hostUid === uid),
    [resolvedMountainClimbs, uid]
  );

  const activeOrRecentSessions = useMemo(
    () =>
      resolvedMountainClimbs.filter(
        (m) =>
          m.status === 'active' ||
          m.status === 'summited' ||
          m.status === 'timed_out'
      ),
    [resolvedMountainClimbs]
  );

  const leaderboardCompanions = useMemo(() => {
    const queryLower = partnerSearch.trim().toLowerCase();
    return leaderboard
      .filter((entry) => entry.uid !== uid)
      .filter((entry) =>
        !queryLower
          ? true
          : entry.displayName.toLowerCase().includes(queryLower) ||
            entry.currentLevel.toLowerCase().includes(queryLower)
      )
      .slice(0, 24);
  }, [leaderboard, uid, partnerSearch]);

  const handleAcceptOrDecline = async (session: MountainClimbDoc, decision: 'active' | 'declined') => {
    if (!uid || respondingId) return;
    setRespondingId(session.sessionId);
    try {
      await respondMountainClimbInvite({
        sessionId: session.sessionId,
        partnerUid: uid,
        decision,
      });
      if (decision === 'active') {
        selectSession(session.sessionId);
        addToast('success', `Bắt đầu Leo Núi cùng ${session.hostName}!`);
      } else {
        addToast('info', `Đã từ chối lời mời của ${session.hostName}.`);
      }
    } catch (err) {
      const { message } = formatMountainClimbError(
        err,
        'Không thể xử lý lời mời Leo Núi.'
      );
      addToast('error', message);
    } finally {
      setRespondingId(null);
    }
  };

  const handleCancelPending = async (session: MountainClimbDoc) => {
    if (!uid || respondingId) return;
    setRespondingId(session.sessionId);
    try {
      await cancelMountainClimbInvite({ sessionId: session.sessionId, hostUid: uid });
      if (selectedSessionId === session.sessionId) {
        setSelectedSessionId(null);
      }
      addToast('info', 'Đã hủy lời mời Leo Núi.');
    } catch (err) {
      const { message } = formatMountainClimbError(
        err,
        'Không thể hủy lời mời lúc này.'
      );
      addToast('error', message);
    } finally {
      setRespondingId(null);
    }
  };

  const handlePickOption = async (optionIdx: number) => {
    if (!activeSession || !uid || submittingOption !== null) return;
    if (activeSession.status !== 'active' || activeSession.stageStatus !== 'answering') return;

    const isHost = activeSession.hostUid === uid;
    const myPick = isHost ? activeSession.hostAnswerIndex : activeSession.partnerAnswerIndex;
    if (myPick !== -1) return;

    playClimbSound('pick');
    setSubmittingOption(optionIdx);
    try {
      await submitMountainAnswerTx({
        sessionId: activeSession.sessionId,
        uid,
        optionIndex: optionIdx,
      });
    } catch (err) {
      const { message } = formatMountainClimbError(
        err,
        'Không thể gửi đáp án lúc này. Vui lòng thử lại.'
      );
      addToast('error', message);
    } finally {
      setSubmittingOption(null);
    }
  };

  const handleRetryClimb = async () => {
    if (!activeSession || !uid || retrying) return;
    setRetrying(true);
    try {
      await retryMountainClimbTx({
        sessionId: activeSession.sessionId,
        uid,
        lessons,
      });
      addToast('info', 'Cả hai đã quay lại chân núi — bắt đầu lại từ Câu 1 với bộ câu hỏi mới!');
    } catch (err) {
      const { message } = formatMountainClimbError(
        err,
        'Không thể khởi động lại chuyến Leo Núi.'
      );
      addToast('error', message);
    } finally {
      setRetrying(false);
    }
  };

  const handleConfirmGiveUp = async () => {
    if (!activeSession || !uid || givingUp) return;
    if (activeSession.status !== 'active') {
      setConfirmGiveUpOpen(false);
      returnToLobby();
      return;
    }
    const companionName =
      activeSession.hostUid === uid ? activeSession.partnerName : activeSession.hostName;
    setGivingUp(true);
    try {
      await cancelActiveMountainClimbTx({
        sessionId: activeSession.sessionId,
        uid,
      });
      setConfirmGiveUpOpen(false);
      addToast('info', `Đã bỏ cuộc và hủy chuyến Leo Núi cùng ${companionName}.`);
      returnToLobby();
    } catch (err) {
      const { message } = formatMountainClimbError(
        err,
        'Không thể bỏ cuộc và hủy chuyến Leo Núi lúc này.'
      );
      addToast('error', message);
    } finally {
      setGivingUp(false);
    }
  };

  // --- ACTIVE / PENDING / SUMMITED SESSION WORKSPACE ---
  if (activeSession) {
    const peak = getMountainPeakConfig(activeSession.totalQuestions);
    const isHost = activeSession.hostUid === uid;
    const companionName = isHost ? activeSession.partnerName : activeSession.hostName;
    const myAnswer = isHost ? activeSession.hostAnswerIndex : activeSession.partnerAnswerIndex;
    const companionAnswer = isHost
      ? activeSession.partnerAnswerIndex
      : activeSession.hostAnswerIndex;
    const currentQ = activeSession.questions[activeSession.currentStepIndex];
    const entitledGems = getEntitledGemsForMountainClimb(activeSession);
    const grossStageGems = activeSession.rewardedStepsCount * activeSession.perQuestionGems;
    const timeoutPenaltyGems = Math.floor(grossStageGems / 2);
    const remainingMs =
      activeSession.status === 'active'
        ? activeSession.startedAtMs
          ? Math.max(0, activeSession.startedAtMs + peak.timeLimitMs - nowMs)
          : peak.timeLimitMs
        : 0;
    const isCriticalTime = activeSession.status === 'active' && remainingMs <= 60_000;
    const isWarningTime =
      activeSession.status === 'active' && !isCriticalTime && remainingMs <= 5 * 60_000;
    const optionLetters = ['A', 'B', 'C', 'D'] as const;

    const recentlyPassedJustNow =
      activeSession.status === 'active' &&
      activeSession.stageStatus === 'answering' &&
      activeSession.lastClearedStep > 0 &&
      activeSession.currentStepIndex > 0 &&
      activeSession.lastClearedStep === activeSession.currentStepIndex;

    const reClimbingAlreadyRewarded =
      activeSession.status === 'active' &&
      activeSession.stageStatus === 'answering' &&
      activeSession.currentStepIndex < activeSession.rewardedStepsCount;

    return (
      <div className="space-y-4">
        {/* Top Expedition Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={returnToLobby}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Sảnh Leo Núi
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">
                  {peak.nameVi}
                </h2>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Lượt #{activeSession.attemptNumber}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Đồng hành cùng <strong className="text-emerald-600 dark:text-emerald-400">{companionName}</strong> · +{activeSession.perQuestionGems} Ngọc/câu · Đỉnh +{activeSession.summitBonusGems.toLocaleString('vi-VN')} Ngọc · Giới hạn {peak.timeLimitMinutes} phút
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeSession.status === 'active' && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                  isCriticalTime
                    ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                    : isWarningTime
                      ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span className="tabular-nums">
                  {formatMountainCountdown(remainingMs)} / {peak.timeLimitMinutes}p
                </span>
              </div>
            )}
            {activeSession.status === 'timed_out' && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
                <Clock className="h-4 w-4" />
                <span>Hết giờ ({peak.timeLimitMinutes}p)</span>
              </div>
            )}
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300">
              <Gem className="h-4 w-4" />
              <span className="tabular-nums">
                Đã nhận: {entitledGems.toLocaleString('vi-VN')} Ngọc
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Flag className="h-4 w-4" />
              <span className="tabular-nums">
                {activeSession.status === 'summited'
                  ? `${activeSession.totalQuestions}/${activeSession.totalQuestions}`
                  : `${activeSession.currentStepIndex + 1}/${activeSession.totalQuestions}`}
              </span>
            </div>
            {activeSession.status === 'active' && (
              <button
                type="button"
                disabled={givingUp}
                onClick={() => setConfirmGiveUpOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
              >
                <XCircle className="h-4 w-4" />
                Bỏ cuộc
              </button>
            )}
          </div>
        </div>

        {/* Pending Outgoing Invite State */}
        {activeSession.status === 'pending' && (
          <div className="rounded-2xl border border-amber-300/60 bg-amber-50 p-5 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Clock className="h-6 w-6 shrink-0 text-amber-500" />
                <div>
                  <p className="text-sm font-extrabold">
                    Đang chờ {companionName} chấp nhận lời mời Leo Núi...
                  </p>
                  <p className="text-xs opacity-85">
                    Ngay khi {companionName} đồng ý, cả hai nhân vật 3D sẽ cùng xuất phát tại chân núi!
                  </p>
                </div>
              </div>
              {isHost ? (
                <button
                  type="button"
                  disabled={respondingId === activeSession.sessionId}
                  onClick={() => handleCancelPending(activeSession)}
                  className="rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-300"
                >
                  Hủy lời mời
                </button>
              ) : (
                <button
                  type="button"
                  disabled={respondingId === activeSession.sessionId}
                  onClick={() => handleAcceptOrDecline(activeSession, 'active')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-400"
                >
                  <Check className="h-4 w-4" />
                  Chấp nhận &amp; Leo ngay
                </button>
              )}
            </div>
          </div>
        )}

        {/* Prominent 3D Mountain + Dual 3D Pilot Avatars */}
        <div className="h-[340px] w-full sm:h-[420px] lg:h-[460px]">
          <MountainClimb3DScene session={activeSession} currentUid={uid} />
        </div>

        {/* Summit Victory Card */}
        {activeSession.status === 'summited' && (
          <div className="rounded-3xl border border-amber-400/50 bg-gradient-to-br from-amber-500/20 via-emerald-500/15 to-sky-500/15 p-6 text-center shadow-lg">
            <Trophy className="mx-auto h-12 w-12 text-amber-400" />
            <h3 className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
              CHINH PHỤC ĐỈNH {peak.shortNameVi.toUpperCase()} THÀNH CÔNG!
            </h3>
            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200">
              Bạn và <strong>{companionName}</strong> đã cùng nhau vượt qua trọn vẹn{' '}
              <strong>{activeSession.totalQuestions}</strong> chặng câu hỏi tiếng Anh!
            </p>
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-400/40 bg-white/80 px-5 py-3 text-sm font-extrabold text-slate-900 dark:bg-slate-900/90 dark:text-white">
              <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-300">
                <Gem className="h-4 w-4" />
                {activeSession.totalQuestions} × 100 Ngọc ={' '}
                {(activeSession.totalQuestions * 100).toLocaleString('vi-VN')} Ngọc
              </span>
              <span className="text-slate-400">+</span>
              <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-300">
                <Sparkles className="h-4 w-4" />
                Thưởng đỉnh +{activeSession.summitBonusGems.toLocaleString('vi-VN')} Ngọc
              </span>
              <span className="text-slate-400">=</span>
              <span className="text-emerald-600 dark:text-emerald-300">
                {peak.maxTotalGems.toLocaleString('vi-VN')} Ngọc / người
              </span>
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={returnToLobby}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-400"
              >
                <Users className="h-4 w-4" />
                Rủ bạn đồng hành chinh phục núi mới
              </button>
            </div>
          </div>
        )}

        {/* Cancelled / Forfeited Card (visible if partner or self cancelled) */}
        {(activeSession.status === 'cancelled' || activeSession.status === 'declined') && (
          <div className="rounded-3xl border border-rose-300/60 bg-rose-50 p-6 text-center shadow-sm dark:border-rose-500/30 dark:bg-rose-500/10">
            <XCircle className="mx-auto h-11 w-11 text-rose-500" />
            <h3 className="mt-2 text-xl font-black text-slate-900 dark:text-white">
              {activeSession.status === 'declined'
                ? `${companionName} đã từ chối lời mời Leo Núi`
                : 'Chuyến Leo Núi 2 người đã bị hủy'}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              {activeSession.status === 'declined'
                ? 'Bạn có thể quay lại Sảnh Leo Núi để mời một phi công khác.'
                : 'Chuyến leo núi cùng đồng đội đã kết thúc do bỏ cuộc. Toàn bộ Ngọc đã nhận ở các chặng trước vẫn được giữ nguyên.'}
            </p>
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={returnToLobby}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
              >
                <ArrowLeft className="h-4 w-4" />
                Quay lại Sảnh Leo Núi
              </button>
            </div>
          </div>
        )}

        {/* Timed Out Failure Card */}
        {activeSession.status === 'timed_out' && (
          <div className="rounded-3xl border border-rose-400/50 bg-gradient-to-br from-rose-500/15 via-slate-900/5 to-amber-500/10 p-6 text-center shadow-lg dark:bg-rose-950/30">
            <Clock className="mx-auto h-12 w-12 text-rose-500" />
            <h3 className="mt-2 text-2xl font-black text-rose-700 dark:text-rose-300">
              HẾT GIỜ, BẠN ĐÃ THẤT BẠI!
            </h3>
            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200">
              Bạn và <strong>{companionName}</strong> đã hết thời gian giới hạn{' '}
              <strong>{peak.timeLimitMinutes} phút</strong> của {peak.nameVi}.
            </p>
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-rose-400/40 bg-white/90 px-5 py-3 text-sm font-extrabold text-slate-900 dark:bg-slate-900/90 dark:text-white">
              <span className="text-sky-600 dark:text-sky-300">
                Kiếm được: {grossStageGems.toLocaleString('vi-VN')} Ngọc
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-rose-600 dark:text-rose-400">
                Phạt hết giờ (-50%): -{timeoutPenaltyGems.toLocaleString('vi-VN')} Ngọc
              </span>
              <span className="text-slate-400">=</span>
              <span className="text-emerald-600 dark:text-emerald-300">
                Giữ lại: {(grossStageGems - timeoutPenaltyGems).toLocaleString('vi-VN')} Ngọc
              </span>
            </div>
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={returnToLobby}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-rose-500"
              >
                <ArrowLeft className="h-4 w-4" />
                Quay lại Sảnh Leo Núi
              </button>
            </div>
          </div>
        )}

        {/* Active Stage Co-op Question Card */}
        {activeSession.status === 'active' && currentQ && (
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            {/* Partner Live Status Row */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  Câu {activeSession.currentStepIndex + 1}/{activeSession.totalQuestions}
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Trình độ {currentQ.levelId}
                </span>
                {activeSession.currentStepIndex + 1 === activeSession.totalQuestions && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-extrabold text-amber-700 dark:text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Câu cuối · Thưởng đỉnh +{activeSession.summitBonusGems.toLocaleString('vi-VN')} Ngọc!
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                    myAnswer >= 0
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                  }`}
                >
                  {myAnswer >= 0 ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Bạn: Đã chọn{' '}
                      {optionLetters[myAnswer]}
                    </>
                  ) : (
                    'Bạn: Chưa chọn'
                  )}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                    companionAnswer >= 0
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {companionAnswer >= 0 ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> {companionName}: Đã chọn{' '}
                      {activeSession.stageStatus === 'failed'
                        ? optionLetters[companionAnswer]
                        : '✓'}
                    </>
                  ) : (
                    `${companionName}: Đang suy nghĩ...`
                  )}
                </span>
              </div>
            </div>

            {recentlyPassedJustNow && (
              <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-300/60 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>
                  Tuyệt vời! Cả hai vừa vượt qua Chặng {activeSession.lastClearedStep}!{' '}
                  {reClimbingAlreadyRewarded
                    ? `(Chặng 1–${activeSession.rewardedStepsCount} đã nhận thưởng ở lượt trước · Vượt qua chặng mới để nhận tiếp +100 Ngọc)`
                    : 'Cả hai nhận +100 Ngọc và đang leo lên độ cao tiếp theo!'}
                </span>
              </div>
            )}

            {!recentlyPassedJustNow && reClimbingAlreadyRewarded && (
              <div className="mb-4 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                Bạn đang leo lại các chặng đã nhận thưởng (1–{activeSession.rewardedStepsCount}).
                Vượt qua chặng {activeSession.rewardedStepsCount + 1} trở đi sẽ nhận tiếp +100 Ngọc/câu!
              </div>
            )}

            {/* Question Prompt */}
            <h3 className="text-lg font-extrabold leading-snug text-slate-900 dark:text-white sm:text-xl">
              {currentQ.prompt}
            </h3>

            {/* 4 Options */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {currentQ.options.map((optText, idx) => {
                const isMyChoice = myAnswer === idx;
                const isCorrectOpt = currentQ.correctIndex === idx;
                const isFailedState = activeSession.stageStatus === 'failed';

                let btnClass =
                  'border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-400 hover:bg-emerald-50/60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:border-emerald-400';
                if (isFailedState) {
                  if (isCorrectOpt) {
                    btnClass =
                      'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200';
                  } else if (
                    activeSession.hostAnswerIndex === idx ||
                    activeSession.partnerAnswerIndex === idx
                  ) {
                    btnClass =
                      'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200';
                  } else {
                    btnClass =
                      'border-slate-200 bg-slate-50/50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500';
                  }
                } else if (isMyChoice) {
                  btnClass =
                    'border-emerald-500 bg-emerald-500/15 text-emerald-900 ring-2 ring-emerald-500/30 dark:text-emerald-100';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={
                      isFailedState || myAnswer !== -1 || submittingOption !== null
                    }
                    onClick={() => handlePickOption(idx)}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition disabled:cursor-default ${btnClass}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-sm font-black text-slate-800 shadow-sm dark:bg-slate-950 dark:text-slate-100">
                        {optionLetters[idx]}
                      </span>
                      <span className="text-sm font-semibold">{optText}</span>
                    </div>

                    {isFailedState && (
                      <div className="flex shrink-0 items-center gap-1 text-[11px] font-bold">
                        {isCorrectOpt && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        )}
                        {!isCorrectOpt &&
                          (activeSession.hostAnswerIndex === idx ||
                            activeSession.partnerAnswerIndex === idx) && (
                            <XCircle className="h-4 w-4 text-rose-500" />
                          )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Stage Failed -> Must Restart from Question 1 */}
            {activeSession.stageStatus === 'failed' && (
              <div className="mt-5 rounded-2xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-500/40 dark:bg-rose-500/10">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="h-5 w-5 shrink-0" />
                      <h4 className="text-sm font-extrabold">
                        Một trong hai người trả lời sai — Phải chơi lại từ Câu 1!
                      </h4>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200">
                      {activeSession.hostName} chọn{' '}
                      <strong>{optionLetters[activeSession.hostAnswerIndex]}</strong> ·{' '}
                      {activeSession.partnerName} chọn{' '}
                      <strong>{optionLetters[activeSession.partnerAnswerIndex]}</strong> · Đáp án đúng:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        {optionLetters[currentQ.correctIndex]} ({currentQ.options[currentQ.correctIndex]})
                      </strong>
                    </p>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      <strong>Giải thích:</strong> {currentQ.explanationVi}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={retrying}
                    onClick={handleRetryClimb}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-extrabold text-white shadow hover:bg-rose-500 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
                    {retrying ? 'Đang đưa về chân núi...' : 'Chơi lại từ Câu 1'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* In-app Confirmation Modal for Giving Up 2-Player Climb */}
        {confirmGiveUpOpen && activeSession.status === 'active' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
            <div className="w-full max-w-md rounded-3xl border border-rose-400/40 bg-white p-6 shadow-2xl dark:bg-slate-900">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Xác nhận bỏ cuộc Leo Núi?
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Bỏ cuộc sẽ hủy chuyến Leo Núi 2 người hiện tại của cả bạn và{' '}
                    <strong className="text-slate-900 dark:text-white">{companionName}</strong>.
                    Toàn bộ Ngọc đã nhận từ các chặng vượt qua trước đó vẫn được giữ nguyên.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={givingUp}
                  onClick={() => setConfirmGiveUpOpen(false)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Tiếp tục leo
                </button>
                <button
                  type="button"
                  disabled={givingUp}
                  onClick={handleConfirmGiveUp}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white shadow hover:bg-rose-500 disabled:opacity-60"
                >
                  <XCircle className="h-4 w-4" />
                  {givingUp ? 'Đang hủy chuyến leo...' : 'Xác nhận bỏ cuộc'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- LOBBY VIEW (Invite from Leaderboard / Pending / Active Sessions) ---
  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-slate-900 via-emerald-950/90 to-sky-950 p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
              <Mountain className="h-4 w-4" />
              GAME HỢP TÁC 2 NGƯỜI · MÔ HÌNH NÚI 3D THREE.JS
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              Leo Núi Tiếng Anh 3D
            </h1>
            <p className="text-sm leading-relaxed text-slate-200">
              Hãy vào <strong>Bảng xếp hạng</strong> hoặc chọn ngay bên dưới để rủ{' '}
              <strong>1 bạn đồng hành</strong> cùng leo lên đỉnh núi 3D! Tại mỗi chặng,
              cả 2 phi công 3D phải <strong>cùng trả lời đúng</strong> câu hỏi tiếng Anh
              mới leo tiếp. Nếu 1 trong 2 trả lời sai sẽ phải chơi lại từ Câu 1!{' '}
              Mỗi đỉnh núi có giới hạn thời gian (<strong>60 / 120 / 180 phút</strong>) — hết giờ sẽ thất bại và bị trừ{' '}
              <strong>50% số Ngọc kiếm được</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('leaderboard')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-emerald-400"
          >
            <Trophy className="h-4 w-4" />
            Vào Bảng xếp hạng rủ bạn
          </button>
        </div>

        {/* 3 Mountain Peak Cards */}
        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
          {MOUNTAIN_PEAKS.map((peak) => (
            <div
              key={peak.tier}
              className="rounded-2xl border border-white/15 bg-slate-950/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-white">{peak.nameVi}</h3>
                <span
                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${peak.badgeClass}`}
                >
                  {peak.elevationMeters}m
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">{peak.subtitleVi}</p>
              <div className="mt-3 space-y-1 text-xs">
                <p className="flex items-center justify-between text-indigo-300">
                  <span>Giới hạn thời gian:</span>
                  <strong className="tabular-nums">{peak.timeLimitMinutes} phút</strong>
                </p>
                <p className="flex items-center justify-between text-sky-300">
                  <span>Mỗi câu đúng:</span>
                  <strong className="tabular-nums">+{peak.perQuestionGems} Ngọc</strong>
                </p>
                <p className="flex items-center justify-between text-amber-300">
                  <span>Thưởng câu {peak.tier} (Đỉnh):</span>
                  <strong className="tabular-nums">
                    +{peak.summitBonusGems.toLocaleString('vi-VN')} Ngọc
                  </strong>
                </p>
                <p className="flex items-center justify-between border-t border-white/10 pt-1 text-emerald-300">
                  <span>Tổng tối đa/người:</span>
                  <strong className="tabular-nums">
                    {peak.maxTotalGems.toLocaleString('vi-VN')} Ngọc
                  </strong>
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Incoming & Active Sessions */}
      {(incomingInvites.length > 0 ||
        outgoingInvites.length > 0 ||
        activeOrRecentSessions.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Invites Card */}
          {(incomingInvites.length > 0 || outgoingInvites.length > 0) && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Lời mời Leo Núi đang chờ
              </h2>
              <div className="mt-3 space-y-2.5">
                {incomingInvites.map((inv) => (
                  <div
                    key={inv.sessionId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300/60 bg-emerald-50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {inv.hostName} rủ bạn leo{' '}
                        {getMountainPeakConfig(inv.totalQuestions).shortNameVi}
                      </p>
                      <p className="text-xs text-emerald-700 dark:text-emerald-300">
                        Thưởng đỉnh +{inv.summitBonusGems.toLocaleString('vi-VN')} Ngọc
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={respondingId === inv.sessionId}
                        onClick={() => handleAcceptOrDecline(inv, 'active')}
                        className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-400"
                      >
                        Chấp nhận &amp; Leo
                      </button>
                      <button
                        type="button"
                        disabled={respondingId === inv.sessionId}
                        onClick={() => handleAcceptOrDecline(inv, 'declined')}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        Từ chối
                      </button>
                    </div>
                  </div>
                ))}

                {outgoingInvites.map((inv) => (
                  <div
                    key={inv.sessionId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        Đang chờ {inv.partnerName} (
                        {getMountainPeakConfig(inv.totalQuestions).shortNameVi})
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Bấm Xem để vào phòng chờ 3D hoặc Hủy lời mời
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectSession(inv.sessionId)}
                        className="rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-400"
                      >
                        Xem phòng chờ
                      </button>
                      <button
                        type="button"
                        disabled={respondingId === inv.sessionId}
                        onClick={() => handleCancelPending(inv)}
                        className="rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-300"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active & Completed Expeditions */}
          {activeOrRecentSessions.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Chuyến Leo Núi của bạn
              </h2>
              <div className="mt-3 space-y-2.5">
                {activeOrRecentSessions.slice(0, 6).map((climb) => {
                  const companionName =
                    climb.hostUid === uid ? climb.partnerName : climb.hostName;
                  const summited = climb.status === 'summited';
                  const timedOut = climb.status === 'timed_out';
                  const grossGems = climb.rewardedStepsCount * climb.perQuestionGems;
                  const displayGems = timedOut
                    ? grossGems - Math.floor(grossGems / 2)
                    : getEntitledGemsForMountainClimb(climb);
                  return (
                    <div
                      key={climb.sessionId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          Cùng {companionName} ·{' '}
                          {getMountainPeakConfig(climb.totalQuestions).shortNameVi}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {summited
                            ? 'Đã chạm đỉnh núi thành công!'
                            : timedOut
                              ? 'Hết giờ · Thất bại (trừ 50% Ngọc)'
                              : `Đang ở Chặng ${climb.currentStepIndex + 1}/${climb.totalQuestions}`}
                          {' · '}Còn{' '}
                          {displayGems.toLocaleString('vi-VN')} Ngọc
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectSession(climb.sessionId)}
                        className={`rounded-xl px-3.5 py-1.5 text-xs font-bold text-white ${
                          summited
                            ? 'bg-amber-500 hover:bg-amber-400'
                            : timedOut
                              ? 'bg-rose-600 hover:bg-rose-500'
                              : 'bg-emerald-500 hover:bg-emerald-400'
                        }`}
                      >
                        {summited ? 'Xem đỉnh 3D' : timedOut ? 'Xem kết quả' : 'Leo tiếp'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Companion Picker From Leaderboard (Strict 2-Player Requirement) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Chọn bạn đồng hành từ Bảng xếp hạng
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bắt buộc có 2 người chơi mới có thể khởi hành Leo Núi 3D
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={partnerSearch}
              onChange={(e) => setPartnerSearch(e.target.value)}
              placeholder="Tìm tên phi công..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        {leaderboardCompanions.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Không tìm thấy phi công phù hợp trên Bảng xếp hạng.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {leaderboardCompanions.map((entry) => (
              <div
                key={entry.uid}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {entry.displayName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    CEFR {entry.currentLevel} · {entry.completionPercent}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openMountainInviteComposer({
                      partnerUid: entry.uid,
                      partnerName: entry.displayName,
                      partnerEquipped: entry.pilotEquipped,
                    })
                  }
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-400"
                >
                  <Mountain className="h-3.5 w-3.5" />
                  Rủ Leo Núi
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
