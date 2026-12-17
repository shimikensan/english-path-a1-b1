import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import confetti, { type ConfettiOptions } from '../utils/safeConfetti';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Crown,
  Gem,
  Handshake,
  History,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import {
  AnimatedTabPanel,
  TabActiveIndicator,
} from './MotionTabTransition';
import { useApp } from '../context/AppContext';
import {
  acceptAndResolveRpsChallenge,
  cancelRpsChallenge,
  createRpsChallenge,
  declineRpsChallenge,
  getRpsMoveMeta,
  markRpsChallengeSettled,
  normalizeRpsBetGems,
  notifyRpsChallengeSent,
  publishRpsIncomingPendingCount,
  RPS_BET_STEP,
  RPS_LOSS_EXP,
  RPS_MAX_BET,
  RPS_MIN_BET,
  RPS_MOVES,
  RPS_PRESET_BETS,
  RPS_WIN_EXP,
  subscribeMyRpsChallenges,
  subscribeRpsComposerOpen,
  subscribeRpsDuelHubOpen,
} from '../services/rpsService';
import type { RpsChallengeDoc, RpsDuelTarget, RpsMove } from '../types';
import {
  playChallengeAcceptedSfx,
  playChallengeDeclinedSfx,
  playChallengeInviteChime,
} from '../utils/cockpitAudio';
import {
  playLuckyWheelDisappointedSfx,
  playLuckyWheelGemTingTing,
  prepareLuckyWheelSoundLib,
} from '../utils/luckyWheelSoundLib';

type ActiveModalState =
  | { kind: 'none' }
  | { kind: 'composer'; target: RpsDuelTarget }
  | { kind: 'accept'; challengeId: string }
  | { kind: 'result'; challenge: RpsChallengeDoc }
  | { kind: 'hub'; tab: 'incoming' | 'outgoing' | 'history' };

function readSettledIds(uid: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(`rps_settled_v1_${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // Ignore storage read errors
  }
  return new Set();
}

function writeSettledIds(uid: string, ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const recent = Array.from(ids).slice(-120);
    window.localStorage.setItem(`rps_settled_v1_${uid}`, JSON.stringify(recent));
  } catch {
    // Ignore storage write errors
  }
}

function formatTimeShort(ms: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function sourceLabelVi(source: RpsChallengeDoc['source']): string {
  return source === 'club_3d' ? 'Phòng chat 3D' : 'Bảng xếp hạng';
}

const RPS_WIN_CONFETTI_COLORS = [
  '#FF6B00',
  '#F59E0B',
  '#FDE047',
  '#38BDF8',
  '#10B981',
  '#F43F5E',
  '#FFFFFF',
];

function scheduleRpsVictoryFireworks(
  betGems: number,
  timersRef: { current: number[] }
): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  // Cancel any in-flight fireworks before launching a fresh victory salvo
  timersRef.current.forEach((id) => window.clearTimeout(id));
  timersRef.current = [];

  const isHighStakesWin = betGems >= 200;

  const queueBurst = (delayMs: number, options: ConfettiOptions) => {
    const id = window.setTimeout(() => {
      try {
        void confetti({
          disableForReducedMotion: true,
          zIndex: 130,
          colors: RPS_WIN_CONFETTI_COLORS,
          ...options,
        });
      } catch {
        // Never crash UI on confetti error
      }
    }, delayMs);
    timersRef.current.push(id);
  };

  // Wave 1: Explosive center victory burst
  queueBurst(0, {
    particleCount: isHighStakesWin ? 115 : 85,
    spread: isHighStakesWin ? 92 : 80,
    startVelocity: isHighStakesWin ? 48 : 42,
    origin: { x: 0.5, y: 0.54 },
    scalar: isHighStakesWin ? 1.15 : 1.05,
  });

  // Wave 2: Twin side cannons blasting inward
  queueBurst(200, {
    particleCount: isHighStakesWin ? 65 : 48,
    angle: 60,
    spread: 60,
    startVelocity: 48,
    origin: { x: 0.08, y: 0.72 },
  });
  queueBurst(200, {
    particleCount: isHighStakesWin ? 65 : 48,
    angle: 120,
    spread: 60,
    startVelocity: 48,
    origin: { x: 0.92, y: 0.72 },
  });

  // Wave 3: Overhead celebratory star & circle shower
  queueBurst(480, {
    particleCount: isHighStakesWin ? 85 : 58,
    spread: 115,
    startVelocity: 36,
    ticks: 220,
    gravity: 0.85,
    shapes: ['star', 'circle'],
    origin: { x: 0.5, y: 0.3 },
    scalar: 1.05,
  });

  // Wave 4: Extra grand twin finale for high-stakes wins (>= 200 Ngọc)
  if (isHighStakesWin) {
    queueBurst(780, {
      particleCount: 55,
      angle: 70,
      spread: 58,
      startVelocity: 46,
      origin: { x: 0.18, y: 0.65 },
    });
    queueBurst(780, {
      particleCount: 55,
      angle: 110,
      spread: 58,
      startVelocity: 46,
      origin: { x: 0.82, y: 0.65 },
    });
  }
}

export function RpsDuelManager() {
  const { firebaseUser, profile, leaderboard, gemBreakdown, addToast, settleRpsDuelGems } = useApp();
  const uid = firebaseUser?.emailVerified && profile?.uid ? profile.uid : null;
  const myDisplayName =
    profile?.fullName?.trim() || firebaseUser?.displayName?.trim() || 'Phi công tập sự';
  const availableGems = Math.max(0, Math.floor(gemBreakdown.availableGems));

  const [rawChallenges, setRawChallenges] = useState<RpsChallengeDoc[]>([]);
  const [hasLoadedChallenges, setHasLoadedChallenges] = useState(false);
  const [modal, setModal] = useState<ActiveModalState>({ kind: 'none' });
  const [snoozedIds, setSnoozedIds] = useState<Set<string>>(() => new Set());

  // Composer form state
  const [betGems, setBetGems] = useState<number>(20);
  const [betInputText, setBetInputText] = useState<string>('20');
  const [composerMove, setComposerMove] = useState<RpsMove>('rock');
  const [submittingComposer, setSubmittingComposer] = useState(false);

  // Accept form state
  const [acceptMove, setAcceptMove] = useState<RpsMove | null>(null);
  const [acceptBusy, setAcceptBusy] = useState<'accept' | 'decline' | null>(null);
  const [clashCountdown, setClashCountdown] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const alertedIncomingRef = useRef<Set<string>>(new Set());
  const initialIncomingHydratedRef = useRef<boolean>(false);
  const seenResolvedRef = useRef<Set<string>>(new Set());
  const hydratedInitialSnapRef = useRef<boolean>(false);
  const settlingIdsRef = useRef<Set<string>>(new Set());
  const confettiTimersRef = useRef<number[]>([]);
  const lastCelebratedResultIdRef = useRef<string | null>(null);

  // Clean up any queued confetti timers on unmount
  useEffect(() => {
    return () => {
      confettiTimersRef.current.forEach((id) => window.clearTimeout(id));
      confettiTimersRef.current = [];
    };
  }, []);

  const liveNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of leaderboard) {
      if (entry.uid && entry.displayName?.trim()) {
        map.set(entry.uid, entry.displayName.trim());
      }
    }
    if (uid && myDisplayName) {
      map.set(uid, myDisplayName);
    }
    return map;
  }, [leaderboard, uid, myDisplayName]);

  const challenges = useMemo(
    () =>
      rawChallenges.map((ch) => {
        const liveChallenger = liveNameByUid.get(ch.challengerUid);
        const liveOpponent = liveNameByUid.get(ch.opponentUid);
        if (
          (!liveChallenger || liveChallenger === ch.challengerName) &&
          (!liveOpponent || liveOpponent === ch.opponentName)
        ) {
          return ch;
        }
        return {
          ...ch,
          challengerName: liveChallenger || ch.challengerName,
          opponentName: liveOpponent || ch.opponentName,
        };
      }),
    [rawChallenges, liveNameByUid]
  );

  // 1. Subscribe to all real-time RPS challenges involving the current user
  useEffect(() => {
    if (!uid) {
      setRawChallenges([]);
      setHasLoadedChallenges(false);
      setModal({ kind: 'none' });
      setSnoozedIds(new Set());
      alertedIncomingRef.current.clear();
      initialIncomingHydratedRef.current = false;
      seenResolvedRef.current.clear();
      hydratedInitialSnapRef.current = false;
      settlingIdsRef.current.clear();
      publishRpsIncomingPendingCount(0);
      return;
    }

    const unsub = subscribeMyRpsChallenges(
      uid,
      (list) => {
        setRawChallenges(list);
        setHasLoadedChallenges(true);
      },
      () => {
        // Silently degrade if offline or quota temporarily hit
      }
    );

    return () => {
      unsub();
      publishRpsIncomingPendingCount(0);
    };
  }, [uid]);

  // 2. Listen to global UI event bus (Leaderboard & 3D Club buttons)
  useEffect(() => {
    const unsubComposer = subscribeRpsComposerOpen((target) => {
      if (!uid) {
        addToast('info', 'Hãy đăng nhập để gạ chơi Oẳn Tù Tì cược Ngọc!');
        return;
      }
      if (target.opponentUid === uid) {
        addToast('info', 'Bạn không thể gạ Oẳn Tù Tì với chính mình.');
        return;
      }
      prepareLuckyWheelSoundLib();
      const initialBet =
        availableGems >= RPS_MIN_BET
          ? Math.min(normalizeRpsBetGems(Math.min(40, availableGems)), availableGems)
          : RPS_MIN_BET;
      const snappedInitial = Math.max(
        RPS_MIN_BET,
        Math.floor(initialBet / RPS_BET_STEP) * RPS_BET_STEP
      );
      setBetGems(snappedInitial);
      setBetInputText(String(snappedInitial));
      setComposerMove('rock');
      setModal({ kind: 'composer', target });
    });

    const unsubHub = subscribeRpsDuelHubOpen(() => {
      if (!uid) {
        addToast('info', 'Hãy đăng nhập để xem hộp kèo Oẳn Tù Tì.');
        return;
      }
      prepareLuckyWheelSoundLib();
      setModal({ kind: 'hub', tab: 'incoming' });
    });

    return () => {
      unsubComposer();
      unsubHub();
    };
  }, [uid, availableGems, addToast]);

  // Derived lists
  const incomingPending = useMemo(
    () =>
      uid
        ? challenges.filter((c) => c.status === 'pending' && c.opponentUid === uid)
        : [],
    [challenges, uid]
  );

  const outgoingPending = useMemo(
    () =>
      uid
        ? challenges.filter((c) => c.status === 'pending' && c.challengerUid === uid)
        : [],
    [challenges, uid]
  );

  const recentHistory = useMemo(
    () => challenges.filter((c) => c.status !== 'pending').slice(0, 20),
    [challenges]
  );

  const visibleIncomingToasts = useMemo(
    () => incomingPending.filter((c) => !snoozedIds.has(c.challengeId)),
    [incomingPending, snoozedIds]
  );

  const openAcceptModal = useCallback((challenge: RpsChallengeDoc) => {
    prepareLuckyWheelSoundLib();
    setAcceptMove(null);
    setClashCountdown(null);
    setModal({ kind: 'accept', challengeId: challenge.challengeId });
  }, []);

  // Broadcast live incoming pending count to global badges (Header, Sidebar, Leaderboard, 3D Club)
  useEffect(() => {
    publishRpsIncomingPendingCount(uid ? incomingPending.length : 0);
  }, [uid, incomingPending.length]);

  // 3. Play radar chime + fire interactive toast once per newly arriving incoming challenge
  useEffect(() => {
    if (!uid || !hasLoadedChallenges) return;
    const isInitialLoad = !initialIncomingHydratedRef.current;
    initialIncomingHydratedRef.current = true;

    const freshList: RpsChallengeDoc[] = [];
    incomingPending.forEach((ch) => {
      if (!alertedIncomingRef.current.has(ch.challengeId)) {
        alertedIncomingRef.current.add(ch.challengeId);
        freshList.push(ch);
      }
    });

    if (freshList.length === 0) return;

    const newest = freshList[0];
    playChallengeInviteChime({ challengeId: `rps_${newest.challengeId}` });

    if (isInitialLoad && freshList.length > 1) {
      addToast(
        'reminder',
        `Bạn đang có ${freshList.length} lời mời thách đấu Oẳn Tù Tì đang chờ phản hồi!`,
        {
          title: 'Lời mời Oẳn Tù Tì đang chờ',
          durationMs: 9000,
          action: {
            label: `Mở hộp kèo (${freshList.length})`,
            onClick: () => setModal({ kind: 'hub', tab: 'incoming' }),
          },
        }
      );
    } else {
      freshList.slice(0, 3).forEach((ch) => {
        addToast(
          'reminder',
          `${ch.challengerName} vừa gửi lời mời Oẳn Tù Tì cược ${ch.betGems.toLocaleString('vi-VN')} Ngọc!`,
          {
            title: `Thách đấu Oẳn Tù Tì · ${sourceLabelVi(ch.source)}`,
            durationMs: 9000,
            action: {
              label: 'Nhận kèo ngay',
              onClick: () => openAcceptModal(ch),
            },
          }
        );
      });
    }
  }, [uid, hasLoadedChallenges, incomingPending, addToast, openAcceptModal]);

  // 4. Automatically & idempotently settle resolved challenges and reveal results in real time
  useEffect(() => {
    if (!uid || challenges.length === 0) return;

    const settledLocal = readSettledIds(uid);
    const isInitialHydration = !hydratedInitialSnapRef.current;
    hydratedInitialSnapRef.current = true;

    let newestReveal: RpsChallengeDoc | null = null;

    challenges.forEach((ch) => {
      if (ch.status !== 'resolved') return;

      const isChallenger = ch.challengerUid === uid;
      const isOpponent = ch.opponentUid === uid;
      if (!isChallenger && !isOpponent) return;

      const role: 'challenger' | 'opponent' = isChallenger ? 'challenger' : 'opponent';
      const remoteSettled = isChallenger ? Boolean(ch.challengerSettled) : Boolean(ch.opponentSettled);
      const alreadyLocalSettled = settledLocal.has(ch.challengeId);

      const needsSettlement = !remoteSettled && !alreadyLocalSettled && !settlingIdsRef.current.has(ch.challengeId);
      const isFreshUnseen = !seenResolvedRef.current.has(ch.challengeId);
      seenResolvedRef.current.add(ch.challengeId);

      if (needsSettlement) {
        settlingIdsRef.current.add(ch.challengeId);
        settledLocal.add(ch.challengeId);
        writeSettledIds(uid, settledLocal);

        const opponentName = isChallenger ? ch.opponentName : ch.challengerName;
        const deltaGems =
          ch.outcome === 'draw' ? 0 : ch.winnerUid === uid ? ch.betGems : -ch.betGems;

        void (async () => {
          try {
            if (deltaGems !== 0) {
              await settleRpsDuelGems({ deltaGems, opponentName });
            }
            await markRpsChallengeSettled(ch.challengeId, role);
          } finally {
            settlingIdsRef.current.delete(ch.challengeId);
          }
        })();

        if (!newestReveal) {
          newestReveal = ch;
        }
      } else if (!isInitialHydration && isFreshUnseen && !newestReveal) {
        // Also reveal live if the match just finished during this session
        newestReveal = ch;
      }
    });

    if (newestReveal) {
      const target = newestReveal as RpsChallengeDoc;
      setModal((prev) => {
        // Don't interrupt an active accept suspense animation; it opens result itself
        if (prev.kind === 'accept' && prev.challengeId === target.challengeId) {
          return prev;
        }
        return { kind: 'result', challenge: target };
      });
      if (target.outcome === 'draw') {
        playChallengeAcceptedSfx();
      } else if (target.winnerUid === uid) {
        playLuckyWheelGemTingTing(target.betGems);
      } else {
        playLuckyWheelDisappointedSfx();
      }
    }
  }, [uid, challenges, settleRpsDuelGems]);

  // 5. Launch multi-wave canvas-confetti fireworks whenever the Victory Result modal opens
  useEffect(() => {
    if (!uid || modal.kind !== 'result') {
      lastCelebratedResultIdRef.current = null;
      return;
    }
    const ch = modal.challenge;
    const isWin = ch.outcome !== 'draw' && ch.winnerUid === uid;
    if (!isWin) return;
    if (lastCelebratedResultIdRef.current === ch.challengeId) return;
    lastCelebratedResultIdRef.current = ch.challengeId;
    scheduleRpsVictoryFireworks(ch.betGems, confettiTimersRef);
  }, [uid, modal]);

  // Body scroll lock & Escape key when any RPS modal is open
  const isModalOpen = modal.kind !== 'none';
  useEffect(() => {
    if (!isModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submittingComposer && !acceptBusy) {
        setModal({ kind: 'none' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isModalOpen, submittingComposer, acceptBusy]);

  const closeModal = useCallback(() => {
    if (submittingComposer || acceptBusy) return;
    setModal({ kind: 'none' });
    setClashCountdown(null);
  }, [submittingComposer, acceptBusy]);

  // Composer helpers
  const maxAllowedBet = useMemo(() => {
    const capped = Math.min(RPS_MAX_BET, availableGems);
    return Math.floor(capped / RPS_BET_STEP) * RPS_BET_STEP;
  }, [availableGems]);

  const applyBetValue = useCallback((raw: number) => {
    const normalized = normalizeRpsBetGems(raw);
    setBetGems(normalized);
    setBetInputText(String(normalized));
  }, []);

  const handleStepBet = (delta: number) => {
    applyBetValue(betGems + delta);
  };

  const handleComposerSubmit = async () => {
    if (!uid || modal.kind !== 'composer' || submittingComposer) return;
    const normalized = normalizeRpsBetGems(Number(betInputText) || betGems);
    setBetGems(normalized);
    setBetInputText(String(normalized));

    if (normalized % RPS_BET_STEP !== 0 || normalized < RPS_MIN_BET) {
      addToast('error', 'Số Ngọc cược phải là bội số của 20 (tối thiểu 20 Ngọc).');
      return;
    }
    if (availableGems < normalized) {
      addToast(
        'info',
        `Bạn hiện có ${availableGems.toLocaleString('vi-VN')} Ngọc, không đủ để cược ${normalized.toLocaleString('vi-VN')} Ngọc.`
      );
      return;
    }

    setSubmittingComposer(true);
    try {
      const created = await createRpsChallenge({
        challengerUid: uid,
        challengerName: myDisplayName,
        opponentUid: modal.target.opponentUid,
        opponentName: modal.target.opponentName,
        source: modal.target.source,
        betGems: normalized,
        challengerMove: composerMove,
      });
      notifyRpsChallengeSent(created);
      playChallengeAcceptedSfx();
      addToast(
        'success',
        `Đã gửi lời gạ Oẳn Tù Tì cược ${normalized.toLocaleString('vi-VN')} Ngọc tới ${modal.target.opponentName}!`
      );
      setModal({ kind: 'hub', tab: 'outgoing' });
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Chưa thể gửi lời gạ Oẳn Tù Tì lúc này.'
      );
    } finally {
      setSubmittingComposer(false);
    }
  };

  // Accept modal helpers
  const activeAcceptChallenge = useMemo(() => {
    if (modal.kind !== 'accept') return null;
    return challenges.find((c) => c.challengeId === modal.challengeId) ?? null;
  }, [modal, challenges]);

  const handleConfirmAccept = async () => {
    if (!uid || !activeAcceptChallenge || !acceptMove || acceptBusy) return;
    if (activeAcceptChallenge.status !== 'pending') {
      addToast('info', 'Kèo này đã kết thúc hoặc đã bị hủy.');
      setModal({ kind: 'hub', tab: 'history' });
      return;
    }
    if (availableGems < activeAcceptChallenge.betGems) {
      addToast(
        'info',
        `Bạn cần ít nhất ${activeAcceptChallenge.betGems.toLocaleString('vi-VN')} Ngọc để nhận kèo này.`
      );
      return;
    }

    setAcceptBusy('accept');
    prepareLuckyWheelSoundLib();

    try {
      // Short dramatic 1-2-3 beat before locking & revealing
      setClashCountdown('Oẳn...');
      await new Promise((r) => window.setTimeout(r, 260));
      setClashCountdown('Tù...');
      await new Promise((r) => window.setTimeout(r, 260));
      setClashCountdown('Tì!!');

      // Pre-mark locally so our own snapshot listener doesn't double-settle
      const settledLocal = readSettledIds(uid);
      const alreadySettled = settledLocal.has(activeAcceptChallenge.challengeId);
      settledLocal.add(activeAcceptChallenge.challengeId);
      writeSettledIds(uid, settledLocal);
      settlingIdsRef.current.add(activeAcceptChallenge.challengeId);

      const { outcome, winnerUid } = await acceptAndResolveRpsChallenge(
        activeAcceptChallenge,
        acceptMove,
        true
      );

      const resolvedDoc: RpsChallengeDoc = {
        ...activeAcceptChallenge,
        opponentMove: acceptMove,
        status: 'resolved',
        outcome,
        winnerUid,
        opponentSettled: true,
      };
      seenResolvedRef.current.add(resolvedDoc.challengeId);

      if (!alreadySettled) {
        const deltaGems =
          outcome === 'draw'
            ? 0
            : winnerUid === uid
              ? activeAcceptChallenge.betGems
              : -activeAcceptChallenge.betGems;
        if (deltaGems !== 0) {
          await settleRpsDuelGems({
            deltaGems,
            opponentName: activeAcceptChallenge.challengerName,
          });
        }
      }
      settlingIdsRef.current.delete(activeAcceptChallenge.challengeId);

      setClashCountdown(null);
      setModal({ kind: 'result', challenge: resolvedDoc });

      if (outcome === 'draw') {
        playChallengeAcceptedSfx();
      } else if (winnerUid === uid) {
        playLuckyWheelGemTingTing(activeAcceptChallenge.betGems);
      } else {
        playLuckyWheelDisappointedSfx();
      }
    } catch (err) {
      settlingIdsRef.current.delete(activeAcceptChallenge.challengeId);
      setClashCountdown(null);
      addToast(
        'error',
        err instanceof Error ? err.message : 'Không thể xác nhận kèo Oẳn Tù Tì lúc này.'
      );
    } finally {
      setAcceptBusy(null);
    }
  };

  const handleDeclineChallenge = async (challenge: RpsChallengeDoc) => {
    if (acceptBusy) return;
    setAcceptBusy('decline');
    try {
      await declineRpsChallenge(challenge.challengeId);
      playChallengeDeclinedSfx();
      addToast('info', `Đã từ chối kèo Oẳn Tù Tì từ ${challenge.challengerName}.`);
      if (modal.kind === 'accept' && modal.challengeId === challenge.challengeId) {
        setModal({ kind: 'none' });
      }
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Không thể từ chối kèo lúc này.'
      );
    } finally {
      setAcceptBusy(null);
    }
  };

  const handleCancelOutgoing = async (challenge: RpsChallengeDoc) => {
    if (cancellingId) return;
    setCancellingId(challenge.challengeId);
    try {
      await cancelRpsChallenge(challenge.challengeId);
      addToast('info', `Đã hủy kèo Oẳn Tù Tì gửi tới ${challenge.opponentName}.`);
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Không thể hủy kèo lúc này.'
      );
    } finally {
      setCancellingId(null);
    }
  };

  const handleRematch = (ch: RpsChallengeDoc) => {
    if (!uid) return;
    const isChallenger = ch.challengerUid === uid;
    const target: RpsDuelTarget = {
      opponentUid: isChallenger ? ch.opponentUid : ch.challengerUid,
      opponentName: isChallenger ? ch.opponentName : ch.challengerName,
      source: ch.source,
    };
    const nextBet = Math.max(
      RPS_MIN_BET,
      Math.min(
        normalizeRpsBetGems(ch.betGems),
        maxAllowedBet >= RPS_MIN_BET ? maxAllowedBet : RPS_MIN_BET
      )
    );
    setBetGems(nextBet);
    setBetInputText(String(nextBet));
    setComposerMove('rock');
    setModal({ kind: 'composer', target });
  };

  if (!uid || typeof document === 'undefined') return null;

  // --- Floating Incoming Invite Card (when no RPS modal is currently open) ---
  const primaryIncoming = visibleIncomingToasts[0] ?? null;
  const snoozedIncomingCount = incomingPending.length - visibleIncomingToasts.length;

  const floatingDockNode =
    modal.kind === 'none' && primaryIncoming ? (
      <div
        className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 sm:left-6 z-[84] w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-[#FF6B00]/60 bg-[#0B172A]/98 text-white shadow-[0_18px_45px_rgba(0,0,0,0.48)] overflow-hidden"
        role="region"
        aria-label="Lời gạ Oẳn Tù Tì mới"
      >
        <div className="px-4 py-3 bg-gradient-to-r from-[#FF6B00]/25 via-[#0F2340] to-[#0B172A] border-b border-slate-700/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF6B00] to-[#D94E00] flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(255,107,0,0.45)]">
              <BellRing className="w-4 h-4 text-white animate-bounce" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF9B42]">
                Gạ Oẳn Tù Tì · {sourceLabelVi(primaryIncoming.source)}
              </div>
              <div className="text-xs font-extrabold text-white truncate">
                {primaryIncoming.challengerName} muốn đấu với bạn!
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setSnoozedIds((prev) => {
                const next = new Set(prev);
                next.add(primaryIncoming.challengeId);
                return next;
              })
            }
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Thu gọn lời gạ Oẳn Tù Tì"
            title="Thu gọn tạm thời"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-sky-300 tabular-nums">
              <Gem className="w-3.5 h-3.5 text-sky-400" />
              Cược: {primaryIncoming.betGems.toLocaleString('vi-VN')} Ngọc
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
              <Lock className="w-3 h-3" />
              Đã chọn chiêu ẩn ✊✋✌️
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openAcceptModal(primaryIncoming)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#E55800] hover:from-[#FF7E1F] hover:to-[#FF6B00] text-white text-xs font-extrabold shadow-[0_6px_16px_rgba(255,107,0,0.35)] cursor-pointer transition-all"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Nhận kèo ngay</span>
            </button>
            <button
              type="button"
              disabled={acceptBusy !== null}
              onClick={() => void handleDeclineChallenge(primaryIncoming)}
              className="px-3 py-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-rose-950/60 hover:border-rose-600/60 text-slate-200 hover:text-rose-200 text-xs font-bold cursor-pointer transition-colors"
            >
              Từ chối
            </button>
          </div>

          {visibleIncomingToasts.length > 1 && (
            <button
              type="button"
              onClick={() => setModal({ kind: 'hub', tab: 'incoming' })}
              className="w-full text-center text-[11px] font-semibold text-[#FF9B42] hover:underline cursor-pointer"
            >
              Xem tất cả {incomingPending.length} lời gạ Oẳn Tù Tì đang chờ →
            </button>
          )}
        </div>
      </div>
    ) : modal.kind === 'none' && snoozedIncomingCount > 0 ? (
      <button
        type="button"
        onClick={() => {
          setSnoozedIds(new Set());
          setModal({ kind: 'hub', tab: 'incoming' });
        }}
        className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 sm:left-6 z-[84] inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-[#FF6B00] to-[#D94E00] text-white shadow-[0_10px_28px_rgba(255,107,0,0.42)] border border-orange-300/40 text-xs font-extrabold cursor-pointer hover:scale-[1.02] transition-transform"
      >
        <span className="text-base leading-none">✊</span>
        <span>{snoozedIncomingCount} kèo Oẳn Tù Tì</span>
      </button>
    ) : null;

  // --- Modals ---
  let modalNode: React.ReactNode = null;

  // 1) COMPOSER MODAL
  if (modal.kind === 'composer') {
    const parsedNum = Number(betInputText);
    const isExactMultiple =
      Number.isFinite(parsedNum) &&
      parsedNum >= RPS_MIN_BET &&
      parsedNum <= RPS_MAX_BET &&
      parsedNum % RPS_BET_STEP === 0;
    const effectiveBet = isExactMultiple ? parsedNum : betGems;
    const notEnoughGems = availableGems < effectiveBet || availableGems < RPS_MIN_BET;

    modalNode = (
      <div
        className="fixed inset-0 z-[91] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs px-3.5 sm:px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rps-composer-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeModal();
        }}
      >
        <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl border border-[#FF6B00]/50 bg-white dark:bg-slate-900 shadow-[0_24px_70px_rgba(0,0,0,0.5)] overflow-hidden">
          {/* Pinned Header */}
          <div className="shrink-0 px-5 py-4 bg-gradient-to-r from-[#07111F] via-[#0F2340] to-[#1A355B] text-white border-b border-slate-700/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FF6B00] to-[#D94E00] flex items-center justify-center text-xl shadow-[0_0_18px_rgba(255,107,0,0.45)] shrink-0">
                ✊
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF9B42]">
                  Gạ đấu Oẳn Tù Tì · {sourceLabelVi(modal.target.source)}
                </div>
                <h3 id="rps-composer-title" className="text-base font-extrabold text-white truncate">
                  Thách đấu {modal.target.opponentName}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={closeModal}
              disabled={submittingComposer}
              className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              aria-label="Đóng hộp gạ Oẳn Tù Tì"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="p-5 space-y-5 overflow-y-auto">
            {/* Gems Balance Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/70">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Ngọc hiện có của bạn
              </span>
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">
                <Gem className="w-4 h-4 text-sky-500" />
                {availableGems.toLocaleString('vi-VN')} Ngọc
              </span>
            </div>

            {/* Step 1: Bet Amount (Multiple of 20) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="rps-bet-input"
                  className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200"
                >
                  1. Chọn số Ngọc cược (bội số của 20)
                </label>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {RPS_MIN_BET} – {RPS_MAX_BET.toLocaleString('vi-VN')} Ngọc
                </span>
              </div>

              {/* Quick preset pills */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 tabular-nums">
                {RPS_PRESET_BETS.map((preset) => {
                  const active = effectiveBet === preset;
                  const disabled = availableGems < preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={disabled}
                      onClick={() => applyBetValue(preset)}
                      className={`py-2 px-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-[#FF6B00] text-white border-[#FF6B00] shadow-[0_4px_14px_rgba(255,107,0,0.35)]'
                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#FF6B00]/60'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>

              {/* Stepper -20 / Input / +20 */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStepBet(-RPS_BET_STEP)}
                  disabled={effectiveBet <= RPS_MIN_BET}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                  aria-label="Giảm 20 Ngọc"
                >
                  <Minus className="w-3.5 h-3.5" />
                  20
                </button>
                <div className="relative flex-1">
                  <Gem className="w-4 h-4 text-sky-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="rps-bet-input"
                    type="number"
                    min={RPS_MIN_BET}
                    max={RPS_MAX_BET}
                    step={RPS_BET_STEP}
                    value={betInputText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBetInputText(val);
                      const n = Number(val);
                      if (Number.isFinite(n) && n >= RPS_MIN_BET && n <= RPS_MAX_BET && n % RPS_BET_STEP === 0) {
                        setBetGems(n);
                      }
                    }}
                    onBlur={() => applyBetValue(Number(betInputText) || RPS_MIN_BET)}
                    className="w-full pl-9 pr-14 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-extrabold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    Ngọc
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleStepBet(RPS_BET_STEP)}
                  disabled={effectiveBet >= Math.min(RPS_MAX_BET, Math.max(RPS_MIN_BET, maxAllowedBet))}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                  aria-label="Tăng 20 Ngọc"
                >
                  <Plus className="w-3.5 h-3.5" />
                  20
                </button>
              </div>

              {notEnoughGems && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {availableGems < RPS_MIN_BET
                    ? `Bạn cần ít nhất ${RPS_MIN_BET} Ngọc để mở kèo Oẳn Tù Tì. Hãy học bài hoặc quay vòng quay để kiếm thêm Ngọc!`
                    : `Mức cược ${effectiveBet.toLocaleString('vi-VN')} Ngọc vượt quá số Ngọc hiện có (${availableGems.toLocaleString('vi-VN')} Ngọc).`}
                </p>
              )}
            </div>

            {/* Step 2: Pick Move (Búa / Giấy / Kéo) */}
            <div className="space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                2. Chọn chiêu bí mật của bạn
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {RPS_MOVES.map((m) => {
                  const selected = composerMove === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setComposerMove(m.id)}
                      className={`p-3.5 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        selected
                          ? `bg-gradient-to-br ${m.accentBg} ${m.accentBorder} scale-[1.03] shadow-lg ring-2 ring-[#FF6B00]/30`
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <span className="text-4xl leading-none select-none">{m.emoji}</span>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                        {m.labelVi}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {m.labelEn} · {m.beatsLabelVi}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Chiêu của bạn được niêm phong ẩn kín. Đối thủ chỉ thấy kết quả sau khi bấm{' '}
                  <strong>Đồng ý &amp; chọn Búa / Giấy / Kéo</strong>. Thắng nhận{' '}
                  <strong>
                    +{effectiveBet.toLocaleString('vi-VN')} Ngọc &amp; +{RPS_WIN_EXP} Exp
                  </strong>
                  , thua vẫn nhận <strong>+{RPS_LOSS_EXP} Exp</strong>, hòa giữ nguyên Ngọc!
                </span>
              </div>
            </div>
          </div>

          {/* Pinned Footer */}
          <div className="shrink-0 px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={closeModal}
              disabled={submittingComposer}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={submittingComposer || notEnoughGems}
              onClick={() => void handleComposerSubmit()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#E55800] hover:from-[#FF7E1F] hover:to-[#FF6B00] text-white text-sm font-extrabold shadow-[0_6px_20px_rgba(255,107,0,0.35)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>
                {submittingComposer
                  ? 'Đang gửi lời gạ...'
                  : `Gửi lời gạ (${effectiveBet.toLocaleString('vi-VN')} Ngọc)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2) ACCEPT & PLAY MODAL (Opponent side)
  if (modal.kind === 'accept' && activeAcceptChallenge) {
    const ch = activeAcceptChallenge;
    const cannotAfford = availableGems < ch.betGems;

    modalNode = (
      <div
        className="fixed inset-0 z-[91] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs px-3.5 sm:px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rps-accept-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeModal();
        }}
      >
        <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl border border-[#FF6B00]/55 bg-white dark:bg-slate-900 shadow-[0_24px_70px_rgba(0,0,0,0.5)] overflow-hidden">
          {/* Header */}
          <div className="shrink-0 px-5 py-4 bg-gradient-to-r from-[#07111F] via-[#0F2340] to-[#1A355B] text-white border-b border-slate-700/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FF6B00] to-[#D94E00] flex items-center justify-center text-xl shadow-[0_0_18px_rgba(255,107,0,0.45)] shrink-0">
                ⚔️
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF9B42]">
                  Lời gạ Oẳn Tù Tì · {sourceLabelVi(ch.source)}
                </div>
                <h3 id="rps-accept-title" className="text-sm sm:text-base font-extrabold text-white leading-snug">
                  {ch.challengerName} gạ bạn cược {ch.betGems.toLocaleString('vi-VN')} Ngọc!
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={closeModal}
              disabled={acceptBusy !== null}
              className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Đóng lời gạ Oẳn Tù Tì"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-5 overflow-y-auto">
            {/* Hidden Challenger Move Card + Wager */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex flex-col items-center text-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate max-w-full">
                  {ch.challengerName}
                </span>
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-2xl font-black text-amber-500">
                  {clashCountdown ? '⚡' : '?'}
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                  <Lock className="w-3 h-3" />
                  Đã chốt chiêu ẩn
                </span>
              </div>

              <div className="rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/35 p-3.5 flex flex-col items-center justify-center text-center gap-1 tabular-nums">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Tiền cược trận đấu
                </span>
                <div className="inline-flex items-center gap-1.5 text-2xl font-extrabold text-sky-700 dark:text-sky-300">
                  <Gem className="w-5 h-5 text-sky-500" />
                  {ch.betGems.toLocaleString('vi-VN')}
                </div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Ngọc của bạn: {availableGems.toLocaleString('vi-VN')}
                </span>
              </div>
            </div>

            {clashCountdown ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[#FF6B00]/15 to-amber-500/10 border border-[#FF6B00]/40">
                <div className="text-4xl font-black text-[#FF6B00] animate-bounce">
                  {clashCountdown}
                </div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Đang mở chiêu đối đầu...
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Đồng ý nhận kèo? Hãy chọn chiêu của bạn:
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {RPS_MOVES.map((m) => {
                    const selected = acceptMove === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={cannotAfford || acceptBusy !== null}
                        onClick={() => setAcceptMove(m.id)}
                        className={`p-3.5 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          selected
                            ? `bg-gradient-to-br ${m.accentBg} ${m.accentBorder} scale-[1.03] shadow-lg ring-2 ring-[#FF6B00]/30`
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span className="text-4xl leading-none select-none">{m.emoji}</span>
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                          {m.labelVi}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {m.labelEn}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {cannotAfford && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    Bạn hiện chỉ có {availableGems.toLocaleString('vi-VN')} Ngọc, chưa đủ{' '}
                    {ch.betGems.toLocaleString('vi-VN')} Ngọc để nhận kèo này.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="shrink-0 px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={acceptBusy !== null}
              onClick={() => void handleDeclineChallenge(ch)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-300 text-slate-700 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" />
              <span>{acceptBusy === 'decline' ? 'Đang từ chối...' : 'Từ chối'}</span>
            </button>
            <button
              type="button"
              disabled={!acceptMove || cannotAfford || acceptBusy !== null}
              onClick={() => void handleConfirmAccept()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#E55800] hover:from-[#FF7E1F] hover:to-[#FF6B00] text-white text-sm font-extrabold shadow-[0_6px_20px_rgba(255,107,0,0.35)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              <span>
                {acceptBusy === 'accept' ? 'Đang mở chiêu...' : 'Đồng ý & Chốt chiêu!'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3) RESULT REVEAL MODAL
  if (modal.kind === 'result') {
    const ch = modal.challenge;
    const isChallenger = ch.challengerUid === uid;
    const myMoveMeta = getRpsMoveMeta(isChallenger ? ch.challengerMove : ch.opponentMove);
    const oppMoveMeta = getRpsMoveMeta(isChallenger ? ch.opponentMove : ch.challengerMove);
    const opponentName = isChallenger ? ch.opponentName : ch.challengerName;
    const isDraw = ch.outcome === 'draw';
    const didWin = !isDraw && ch.winnerUid === uid;

    modalNode = (
      <div
        className="fixed inset-0 z-[91] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs px-3.5 sm:px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rps-result-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeModal();
        }}
      >
        <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl border border-slate-700/80 bg-white dark:bg-slate-900 shadow-[0_24px_70px_rgba(0,0,0,0.55)] overflow-hidden">
          {/* Header */}
          <div
            className={`shrink-0 px-5 py-4 text-white flex items-center justify-between gap-3 ${
              didWin
                ? 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-amber-500'
                : isDraw
                  ? 'bg-gradient-to-r from-slate-800 via-sky-800 to-slate-800'
                  : 'bg-gradient-to-r from-slate-900 via-rose-900 to-slate-900'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {didWin ? (
                <Trophy className="w-6 h-6 text-amber-200 shrink-0" />
              ) : isDraw ? (
                <Handshake className="w-6 h-6 text-sky-200 shrink-0" />
              ) : (
                <Swords className="w-6 h-6 text-rose-300 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-white/80">
                  Kết quả Oẳn Tù Tì · {sourceLabelVi(ch.source)}
                </div>
                <h3 id="rps-result-title" className="text-lg font-black text-white truncate">
                  {didWin ? 'CHIẾN THẮNG!' : isDraw ? 'HÒA NHAU!' : 'THUA KÈO RỒI!'}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={closeModal}
              className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
              aria-label="Đóng kết quả Oẳn Tù Tì"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-5 overflow-y-auto text-center">
            {/* Clash Arena */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div
                className={`rounded-2xl border-2 p-4 flex flex-col items-center gap-1.5 ${
                  didWin
                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60'
                }`}
              >
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Bạn
                </span>
                <span className="text-5xl leading-none select-none my-1">
                  {myMoveMeta?.emoji ?? '❓'}
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {myMoveMeta?.labelVi ?? '—'}
                </span>
              </div>

              <div className="text-sm font-black text-[#FF6B00] px-1">VS</div>

              <div
                className={`rounded-2xl border-2 p-4 flex flex-col items-center gap-1.5 ${
                  !didWin && !isDraw
                    ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60'
                }`}
              >
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate max-w-full">
                  {opponentName}
                </span>
                <span className="text-5xl leading-none select-none my-1">
                  {oppMoveMeta?.emoji ?? '❓'}
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {oppMoveMeta?.labelVi ?? '—'}
                </span>
              </div>
            </div>

            {/* Gem Settlement Pill */}
            <div
              className={`rounded-2xl p-4 border tabular-nums ${
                didWin
                  ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200'
                  : isDraw
                    ? 'border-sky-300 dark:border-sky-700/80 bg-sky-50 dark:bg-sky-950/35 text-sky-800 dark:text-sky-200'
                    : 'border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xl font-black">
                <span className="inline-flex items-center gap-1.5">
                  <Gem className="w-5 h-5" />
                  <span>
                    {didWin
                      ? `+${ch.betGems.toLocaleString('vi-VN')} Ngọc`
                      : isDraw
                        ? '±0 Ngọc (Hoàn kèo)'
                        : `-${ch.betGems.toLocaleString('vi-VN')} Ngọc`}
                  </span>
                </span>
                {!isDraw && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-sm font-extrabold bg-amber-500/15 border border-amber-400/40 text-amber-700 dark:text-amber-300">
                    +{didWin ? RPS_WIN_EXP : RPS_LOSS_EXP} Exp
                  </span>
                )}
              </div>
              <p className="text-xs opacity-90 mt-1">
                {didWin
                  ? `Tuyệt vời! Bạn đã đánh bại ${opponentName}, cộng +${ch.betGems.toLocaleString('vi-VN')} Ngọc & +${RPS_WIN_EXP} Exp.`
                  : isDraw
                    ? `Cả hai đều ra ${myMoveMeta?.labelVi ?? ''}! Không ai bị trừ Ngọc.`
                    : `${opponentName} đã đoán trúng chiêu lần này. Bạn vẫn nhận +${RPS_LOSS_EXP} Exp — thử gạ tái đấu gỡ lại nhé!`}
              </p>
              {didWin && (
                <button
                  type="button"
                  onClick={() => scheduleRpsVictoryFireworks(ch.betGems, confettiTimersRef)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600/15 hover:bg-emerald-600/25 dark:bg-emerald-400/15 dark:hover:bg-emerald-400/25 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Bắn thêm pháo hoa ăn mừng!</span>
                </button>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="shrink-0 px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setModal({ kind: 'hub', tab: 'history' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>Hộp kèo</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => handleRematch(ch)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#E55800] text-white text-xs font-extrabold shadow-[0_6px_16px_rgba(255,107,0,0.35)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Gạ tái đấu</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 4) DUEL HUB MODAL (Incoming / Outgoing / History)
  if (modal.kind === 'hub') {
    const activeTab = modal.tab;

    modalNode = (
      <div
        className="fixed inset-0 z-[91] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs px-3.5 sm:px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rps-hub-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeModal();
        }}
      >
        <div className="w-full max-w-xl max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 bg-gradient-to-r from-[#07111F] via-[#0F2340] to-[#1A355B] text-white border-b border-slate-700/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FF6B00] to-[#D94E00] flex items-center justify-center text-xl shrink-0">
                ✊
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#FF9B42]">
                  Sàn đấu Oẳn Tù Tì cược Ngọc
                </div>
                <h3 id="rps-hub-title" className="text-[15px] sm:text-base font-extrabold text-white leading-snug">
                  Hộp kèo &amp; Lịch sử đấu
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={closeModal}
              className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Đóng hộp kèo Oẳn Tù Tì"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Responsive Tabs & Gem Balance Bar (no horizontal overflow) */}
          <div className="shrink-0 px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              {(
                [
                  { id: 'incoming', label: `Kèo đến (${incomingPending.length})` },
                  { id: 'outgoing', label: `Đang chờ (${outgoingPending.length})` },
                  { id: 'history', label: `Lịch sử (${recentHistory.length})` },
                ] as const
              ).map((t) => {
                const active = activeTab === t.id;
                return (
                  <motion.button
                    key={t.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setModal({ kind: 'hub', tab: t.id })}
                    className={`relative px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold whitespace-nowrap text-center transition-colors cursor-pointer tabular-nums ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800'
                    }`}
                  >
                    {active && (
                      <TabActiveIndicator
                        layoutId="rps-hub-active-tab"
                        className="absolute inset-0 rounded-lg bg-[#FF6B00] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </motion.button>
                );
              })}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/80 text-xs font-extrabold text-sky-700 dark:text-sky-300 tabular-nums shrink-0">
              <span className="sm:hidden text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Ngọc hiện có
              </span>
              <span className="inline-flex items-center gap-1">
                <Gem className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span>{availableGems.toLocaleString('vi-VN')}</span>
                <span className="sm:hidden">Ngọc</span>
              </span>
            </div>
          </div>

          {/* Scrollable List */}
          <div className="p-4 overflow-y-auto flex-1">
            <AnimatedTabPanel activeKey={activeTab} className="space-y-2.5">
            {activeTab === 'incoming' &&
              (incomingPending.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Sparkles className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Chưa có lời gạ Oẳn Tù Tì nào đang chờ
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Hãy chọn một học viên trong Bảng xếp hạng hoặc Phòng chat 3D rồi bấm{' '}
                    <strong>“Oẳn Tù Tì”</strong> để gạ cược Ngọc (bội số của 20)!
                  </p>
                </div>
              ) : (
                incomingPending.map((ch) => (
                  <div
                    key={ch.challengeId}
                    className="p-3.5 rounded-xl border border-orange-200 dark:border-orange-900/60 bg-orange-50/50 dark:bg-orange-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {ch.challengerName}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {sourceLabelVi(ch.source)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        <span className="inline-flex items-center gap-1 font-extrabold text-sky-700 dark:text-sky-400">
                          <Gem className="w-3.5 h-3.5" />
                          Cược {ch.betGems.toLocaleString('vi-VN')} Ngọc
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                          <Lock className="w-3 h-3" />
                          Đã chốt chiêu ẩn
                        </span>
                        {ch.createdAtMs > 0 && (
                          <>
                            <span>·</span>
                            <span>{formatTimeShort(ch.createdAtMs)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={acceptBusy !== null}
                        onClick={() => void handleDeclineChallenge(ch)}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-rose-600 cursor-pointer"
                      >
                        Từ chối
                      </button>
                      <button
                        type="button"
                        onClick={() => openAcceptModal(ch)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55800] text-white text-xs font-extrabold cursor-pointer"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>Nhận kèo</span>
                      </button>
                    </div>
                  </div>
                ))
              ))}

            {activeTab === 'outgoing' &&
              (outgoingPending.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Clock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Bạn chưa có kèo nào đang chờ đối thủ phản hồi
                  </p>
                </div>
              ) : (
                outgoingPending.map((ch) => {
                  const myMove = getRpsMoveMeta(ch.challengerMove);
                  return (
                    <div
                      key={ch.challengeId}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            Gạ {ch.opponentName}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                            Chờ đồng ý
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          <span className="inline-flex items-center gap-1 font-extrabold text-sky-700 dark:text-sky-400">
                            <Gem className="w-3.5 h-3.5" />
                            {ch.betGems.toLocaleString('vi-VN')} Ngọc
                          </span>
                          <span>·</span>
                          <span>
                            Chiêu của bạn: <strong>{myMove ? `${myMove.emoji} ${myMove.labelVi}` : '—'}</strong>
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={cancellingId === ch.challengeId}
                        onClick={() => void handleCancelOutgoing(ch)}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-400 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        {cancellingId === ch.challengeId ? 'Đang hủy...' : 'Hủy kèo'}
                      </button>
                    </div>
                  );
                })
              ))}

            {activeTab === 'history' &&
              (recentHistory.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <History className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Chưa có lịch sử đấu Oẳn Tù Tì
                  </p>
                </div>
              ) : (
                recentHistory.map((ch) => {
                  const isChallenger = ch.challengerUid === uid;
                  const opponentName = isChallenger ? ch.opponentName : ch.challengerName;
                  const myMove = getRpsMoveMeta(isChallenger ? ch.challengerMove : ch.opponentMove);
                  const oppMove = getRpsMoveMeta(isChallenger ? ch.opponentMove : ch.challengerMove);
                  const isResolved = ch.status === 'resolved';
                  const isWin = isResolved && ch.winnerUid === uid;
                  const isDraw = isResolved && ch.outcome === 'draw';

                  return (
                    <div
                      key={ch.challengeId}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            vs {opponentName}
                          </span>
                          {isResolved ? (
                            <span className="inline-flex flex-wrap items-center gap-1.5 tabular-nums">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                                  isWin
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                    : isDraw
                                      ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {isWin ? (
                                  <>
                                    <Crown className="w-3 h-3" />+{ch.betGems} Ngọc
                                  </>
                                ) : isDraw ? (
                                  'Hòa (±0)'
                                ) : (
                                  `-${ch.betGems} Ngọc`
                                )}
                              </span>
                              {!isDraw && (
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                                  +{isWin ? RPS_WIN_EXP : RPS_LOSS_EXP} Exp
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              {ch.status === 'declined' ? 'Đã từ chối' : 'Đã hủy'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          {isResolved && myMove && oppMove ? (
                            <span>
                              Bạn {myMove.emoji} {myMove.labelVi} — {oppMove.emoji} {oppMove.labelVi}
                            </span>
                          ) : (
                            <span>Cược {ch.betGems.toLocaleString('vi-VN')} Ngọc</span>
                          )}
                          <span>·</span>
                          <span>{sourceLabelVi(ch.source)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isResolved && (
                          <button
                            type="button"
                            onClick={() => setModal({ kind: 'result', challenge: ch })}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Chi tiết
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRematch(ch)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FF6B00]/12 hover:bg-[#FF6B00]/20 text-[#D94E00] dark:text-[#FF8524] text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Tái đấu</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              ))}
            </AnimatedTabPanel>
          </div>
        </div>
      </div>
    );
  }

  return createPortal(
    <>
      {floatingDockNode}
      {modalNode}
    </>,
    document.body
  );
}
