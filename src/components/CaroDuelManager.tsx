import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import confetti, { type ConfettiOptions } from '../utils/safeConfetti';
import {
  BellRing,
  BookOpen,
  CheckCircle2,
  Clock,
  Crown,
  Flag,
  Gem,
  Grid3X3,
  Handshake,
  History,
  Lock,
  Maximize2,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatedTabPanel, TabActiveIndicator } from './MotionTabTransition';
import { CaroChatPanel } from './CaroChatPanel';
import { useApp } from '../context/AppContext';
import {
  CARO_BOARD_SIZE,
  CARO_MAX_BOARD_SIZE,
  drawCaroQuestion,
  getCaroBoardSize,
  getCaroQuestionCountByFilter,
} from '../data/caroQuizBank';
import {
  acceptCaroChallenge,
  cancelCaroChallenge,
  CARO_BET_STEP,
  CARO_DRAW_EXP,
  CARO_EMOTIONS,
  CARO_EMOTION_BY_ID,
  CARO_LOSS_EXP,
  CARO_MAX_BET,
  CARO_MIN_BET,
  CARO_PRESET_BETS,
  CARO_WIN_EXP,
  createCaroChallenge,
  declineCaroChallenge,
  expandCaroBoard,
  markCaroMatchSettled,
  normalizeCaroBetGems,
  publishCaroIncomingPendingCount,
  sendCaroChatMessage,
  submitCaroTurn,
  subscribeCaroChatMessages,
  subscribeCaroComposerOpen,
  subscribeCaroDuelHubOpen,
  subscribeMyCaroMatches,
  surrenderCaroMatch,
} from '../services/caroService';
import type {
  CaroChatMessageDoc,
  CaroDuelTarget,
  CaroEmotionId,
  CaroMatchDoc,
  CaroQuizFilter,
  CaroQuizQuestion,
} from '../types';
import {
  playCardFlipBeep,
  playChallengeAcceptedSfx,
  playChallengeDeclinedSfx,
  playChallengeInviteChime,
  playCorrectBeep,
  playWrongTone,
} from '../utils/cockpitAudio';
import {
  playLuckyWheelDisappointedSfx,
  playLuckyWheelGemTingTing,
  prepareLuckyWheelSoundLib,
} from '../utils/luckyWheelSoundLib';
import { speakEnglish } from '../utils/speech';

type ActiveCaroModal =
  | { kind: 'none' }
  | { kind: 'composer'; target: CaroDuelTarget }
  | { kind: 'hub'; tab: 'incoming' | 'active' | 'history' }
  | { kind: 'board'; matchId: string };

interface ActiveQuizGate {
  matchId: string;
  moveCount: number;
  boardSize: number;
  cellIndex: number;
  question: CaroQuizQuestion;
  selectedOptionIndex: number | null;
  submitting: boolean;
}

const COL_LABELS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L',
  'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X',
] as const;

const CARO_GRID_COLS_CLASS: Record<number, string> = {
  10: 'grid-cols-10',
  12: 'grid-cols-12',
  14: 'grid-cols-[repeat(14,minmax(0,1fr))]',
  16: 'grid-cols-[repeat(16,minmax(0,1fr))]',
  18: 'grid-cols-[repeat(18,minmax(0,1fr))]',
  20: 'grid-cols-[repeat(20,minmax(0,1fr))]',
  22: 'grid-cols-[repeat(22,minmax(0,1fr))]',
  24: 'grid-cols-[repeat(24,minmax(0,1fr))]',
};

const CARO_GRID_ROWS_CLASS: Record<number, string> = {
  10: 'grid-rows-10',
  12: 'grid-rows-12',
  14: 'grid-rows-[repeat(14,minmax(0,1fr))]',
  16: 'grid-rows-[repeat(16,minmax(0,1fr))]',
  18: 'grid-rows-[repeat(18,minmax(0,1fr))]',
  20: 'grid-rows-[repeat(20,minmax(0,1fr))]',
  22: 'grid-rows-[repeat(22,minmax(0,1fr))]',
  24: 'grid-rows-[repeat(24,minmax(0,1fr))]',
};

const CARO_BOARD_WIDTH_CLASS: Record<number, string> = {
  10: 'w-full max-w-[440px]',
  12: 'w-[460px] sm:w-[500px]',
  14: 'w-[520px] sm:w-[560px]',
  16: 'w-[580px] sm:w-[620px]',
  18: 'w-[640px] sm:w-[680px]',
  20: 'w-[700px] sm:w-[740px]',
  22: 'w-[760px] sm:w-[800px]',
  24: 'w-[820px] sm:w-[860px]',
};

function formatCellCoord(cellIndex: number, boardSize = CARO_BOARD_SIZE): string {
  if (cellIndex < 0 || cellIndex >= boardSize * boardSize) return '';
  const row = Math.floor(cellIndex / boardSize) + 1;
  const col = COL_LABELS[cellIndex % boardSize] || '';
  return `${col}${row}`;
}

function readSettledCaroIds(uid: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(`caro_settled_v1_${uid}`);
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

function writeSettledCaroIds(uid: string, ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const recent = Array.from(ids).slice(-120);
    window.localStorage.setItem(`caro_settled_v1_${uid}`, JSON.stringify(recent));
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

function sourceLabelVi(source: CaroMatchDoc['source']): string {
  if (source === 'club_3d') return 'Phòng chat 3D';
  if (source === 'games') return 'Khu trò chơi';
  return 'Bảng xếp hạng';
}

function quizFilterLabelVi(filter: CaroQuizFilter): string {
  if (filter === 'A1') return 'Trình độ A1';
  if (filter === 'A2') return 'Trình độ A2';
  return 'A1 + A2';
}

function formatCaroErrorVi(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message.trim() : String(err ?? '').trim();
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (raw.startsWith('{')) {
    if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
      return 'Không đủ quyền cập nhật ván Cờ Ca Rô. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.';
    }
    if (lower.includes('resource-exhausted') || lower.includes('quota')) {
      return 'Firestore tạm chạm hạn mức hôm nay. Vui lòng thử lại sau.';
    }
    if (lower.includes('unavailable') || lower.includes('offline')) {
      return 'Kết nối mạng tạm gián đoạn. Vui lòng kiểm tra kết nối và thử lại.';
    }
    return fallback;
  }
  return raw;
}

const CARO_WIN_CONFETTI_COLORS = [
  '#FF6B00',
  '#0EA5E9',
  '#F59E0B',
  '#10B981',
  '#FDE047',
  '#FFFFFF',
];

function scheduleCaroVictoryFireworks(
  betGems: number,
  timersRef: { current: number[] }
): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  timersRef.current.forEach((id) => window.clearTimeout(id));
  timersRef.current = [];

  const isHighStakesWin = betGems >= 200;

  const queueBurst = (delayMs: number, options: ConfettiOptions) => {
    const id = window.setTimeout(() => {
      try {
        void confetti({
          disableForReducedMotion: true,
          zIndex: 130,
          colors: CARO_WIN_CONFETTI_COLORS,
          ...options,
        });
      } catch {
        // Ignore confetti failures
      }
    }, delayMs);
    timersRef.current.push(id);
  };

  queueBurst(0, {
    particleCount: isHighStakesWin ? 110 : 80,
    spread: 85,
    startVelocity: 44,
    origin: { x: 0.5, y: 0.54 },
  });
  queueBurst(220, {
    particleCount: 55,
    angle: 60,
    spread: 60,
    startVelocity: 46,
    origin: { x: 0.1, y: 0.72 },
  });
  queueBurst(220, {
    particleCount: 55,
    angle: 120,
    spread: 60,
    startVelocity: 46,
    origin: { x: 0.9, y: 0.72 },
  });
}

function CaroMarkSvg({
  mark,
  sizeClass = 'w-5 h-5 sm:w-6 sm:h-6',
  faint = false,
}: {
  mark: '1' | '2';
  sizeClass?: string;
  faint?: boolean;
}) {
  if (mark === '1') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`${sizeClass} ${faint ? 'opacity-30' : ''} text-[#FF6B00]`}
      >
        <path
          d="M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5"
          stroke="currentColor"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${sizeClass} ${faint ? 'opacity-30' : ''} text-sky-500 dark:text-sky-400`}
    >
      <circle
        cx="12"
        cy="12"
        r="7.2"
        stroke="currentColor"
        strokeWidth="3.2"
      />
    </svg>
  );
}

export function CaroDuelManager() {
  const { firebaseUser, profile, leaderboard, gemBreakdown, addToast, settleCaroDuelGems } = useApp();
  const uid = firebaseUser?.emailVerified && profile?.uid ? profile.uid : null;
  const myDisplayName =
    profile?.fullName?.trim() || firebaseUser?.displayName?.trim() || 'Phi công tập sự';
  const availableGems = Math.max(0, Math.floor(gemBreakdown.availableGems));

  const [rawMatches, setRawMatches] = useState<CaroMatchDoc[]>([]);
  const [hasLoadedMatches, setHasLoadedMatches] = useState(false);
  const [modal, setModal] = useState<ActiveCaroModal>({ kind: 'none' });
  const [snoozedIds, setSnoozedIds] = useState<Set<string>>(() => new Set());

  // Composer state
  const [betGems, setBetGems] = useState<number>(20);
  const [betInputText, setBetInputText] = useState<string>('20');
  const [quizFilter, setQuizFilter] = useState<CaroQuizFilter>('mixed');
  const [submittingComposer, setSubmittingComposer] = useState(false);

  // Action busy states
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [confirmSurrenderId, setConfirmSurrenderId] = useState<string | null>(null);
  const boardScrollRef = useRef<HTMLDivElement | null>(null);
  const prevBoardSizeRef = useRef<{ matchId: string; size: number } | null>(null);

  // In-match direct chat & live floating emotion state
  const [rawChatMessages, setRawChatMessages] = useState<CaroChatMessageDoc[]>([]);
  const [sendingChat, setSendingChat] = useState(false);
  const [emotionCooldown, setEmotionCooldown] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [floatingEmotions, setFloatingEmotions] = useState<{
    challenger?: { id: string; emotionId: CaroEmotionId; text: string };
    opponent?: { id: string; emotionId: CaroEmotionId; text: string };
  }>({});
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const chatHydratedMatchRef = useRef<string | null>(null);
  const emotionClearTimersRef = useRef<{ challenger?: number; opponent?: number }>({});
  const mobileChatOpenRef = useRef(false);
  mobileChatOpenRef.current = mobileChatOpen;

  // In-board A1/A2 quiz gate state
  const [quizGate, setQuizGate] = useState<ActiveQuizGate | null>(null);
  const pinnedTurnQuestionRef = useRef<{
    key: string;
    question: CaroQuizQuestion;
  } | null>(null);
  const usedQuestionIdsRef = useRef<Set<string>>(new Set());
  const quizAutoSubmitTimerRef = useRef<number | null>(null);

  // Lifecycle refs
  const alertedIncomingRef = useRef<Set<string>>(new Set());
  const initialHydratedRef = useRef<boolean>(false);
  const settlingIdsRef = useRef<Set<string>>(new Set());
  const confettiTimersRef = useRef<number[]>([]);
  const celebratedFinishedIdsRef = useRef<Set<string>>(new Set());
  const prevBoardMoveRef = useRef<{ matchId: string; moveCount: number; status: string } | null>(null);

  const clearTimers = useCallback(() => {
    confettiTimersRef.current.forEach((id) => window.clearTimeout(id));
    confettiTimersRef.current = [];
    if (quizAutoSubmitTimerRef.current !== null) {
      window.clearTimeout(quizAutoSubmitTimerRef.current);
      quizAutoSubmitTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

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

  const matches = useMemo(
    () =>
      rawMatches.map((m) => {
        const liveChallenger = liveNameByUid.get(m.challengerUid);
        const liveOpponent = liveNameByUid.get(m.opponentUid);
        if (
          (!liveChallenger || liveChallenger === m.challengerName) &&
          (!liveOpponent || liveOpponent === m.opponentName)
        ) {
          return m;
        }
        return {
          ...m,
          challengerName: liveChallenger || m.challengerName,
          opponentName: liveOpponent || m.opponentName,
        };
      }),
    [rawMatches, liveNameByUid]
  );

  const chatMessages = useMemo(
    () =>
      rawChatMessages.map((msg) => {
        const liveSender = liveNameByUid.get(msg.senderUid);
        if (!liveSender || liveSender === msg.senderName) return msg;
        return { ...msg, senderName: liveSender };
      }),
    [rawChatMessages, liveNameByUid]
  );

  // 1. Subscribe to all Caro matches involving current user
  useEffect(() => {
    if (!uid) {
      setRawMatches([]);
      setHasLoadedMatches(false);
      setModal({ kind: 'none' });
      setSnoozedIds(new Set());
      setQuizGate(null);
      pinnedTurnQuestionRef.current = null;
      usedQuestionIdsRef.current.clear();
      alertedIncomingRef.current.clear();
      initialHydratedRef.current = false;
      settlingIdsRef.current.clear();
      celebratedFinishedIdsRef.current.clear();
      publishCaroIncomingPendingCount(0);
      return;
    }

    const unsub = subscribeMyCaroMatches(
      uid,
      (list) => {
        setRawMatches(list);
        setHasLoadedMatches(true);
      },
      () => {
        // Degrade silently on offline/transient permission errors
      }
    );

    return () => {
      unsub();
      publishCaroIncomingPendingCount(0);
    };
  }, [uid]);

  const maxAllowedBet = useMemo(() => {
    const floored = Math.floor(availableGems / CARO_BET_STEP) * CARO_BET_STEP;
    return Math.min(CARO_MAX_BET, floored);
  }, [availableGems]);

  // 2. Listen to global UI event bus (Leaderboard, Club, Header, Games Hub)
  useEffect(() => {
    const unsubComposer = subscribeCaroComposerOpen((target) => {
      if (!uid) {
        addToast('info', 'Hãy đăng nhập và xác minh email để gạ chơi Cờ Ca Rô cược Ngọc.');
        return;
      }
      if (target.opponentUid === uid) {
        addToast('info', 'Bạn không thể tự thách đấu chính mình.');
        return;
      }
      if (availableGems < CARO_MIN_BET) {
        addToast(
          'info',
          `Bạn cần có ít nhất ${CARO_MIN_BET} Ngọc để gạ kèo Cờ Ca Rô (hiện có ${availableGems} Ngọc).`
        );
        return;
      }
      setBetGems(CARO_MIN_BET);
      setBetInputText(String(CARO_MIN_BET));
      setQuizFilter('mixed');
      setModal({ kind: 'composer', target });
    });

    const unsubHub = subscribeCaroDuelHubOpen((requestedTab) => {
      if (!uid) {
        addToast('info', 'Hãy đăng nhập để xem hộp kèo Cờ Ca Rô A1–A2.');
        return;
      }
      setModal({ kind: 'hub', tab: requestedTab || 'incoming' });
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
        ? matches.filter((m) => m.status === 'pending' && m.opponentUid === uid)
        : [],
    [matches, uid]
  );

  const outgoingPending = useMemo(
    () =>
      uid
        ? matches.filter((m) => m.status === 'pending' && m.challengerUid === uid)
        : [],
    [matches, uid]
  );

  const activeMatches = useMemo(
    () => matches.filter((m) => m.status === 'active'),
    [matches]
  );

  const activeMyTurnMatches = useMemo(
    () => (uid ? activeMatches.filter((m) => m.turnUid === uid) : []),
    [activeMatches, uid]
  );

  const historyMatches = useMemo(
    () =>
      matches.filter(
        (m) => m.status === 'finished' || m.status === 'declined' || m.status === 'cancelled'
      ),
    [matches]
  );

  const visibleIncomingToasts = useMemo(
    () => incomingPending.filter((m) => !snoozedIds.has(m.matchId)),
    [incomingPending, snoozedIds]
  );

  // Broadcast live badge count (incoming invites + active matches waiting for MY turn)
  useEffect(() => {
    publishCaroIncomingPendingCount(incomingPending.length + activeMyTurnMatches.length);
  }, [incomingPending.length, activeMyTurnMatches.length]);

  // Alert on brand-new incoming Caro challenges
  useEffect(() => {
    if (!uid || !hasLoadedMatches) return;

    if (!initialHydratedRef.current) {
      incomingPending.forEach((m) => alertedIncomingRef.current.add(m.matchId));
      initialHydratedRef.current = true;
      return;
    }

    let hasNewInvite = false;
    incomingPending.forEach((m) => {
      if (!alertedIncomingRef.current.has(m.matchId)) {
        alertedIncomingRef.current.add(m.matchId);
        hasNewInvite = true;
      }
    });

    if (hasNewInvite) {
      playChallengeInviteChime();
    }
  }, [uid, hasLoadedMatches, incomingPending]);

  // Settle finished Caro matches idempotently (both challenger & opponent)
  useEffect(() => {
    if (!uid || matches.length === 0) return;

    const settledLocal = readSettledCaroIds(uid);

    for (const m of matches) {
      if (m.status !== 'finished') continue;

      const isChallenger = m.challengerUid === uid;
      const isOpponent = m.opponentUid === uid;
      if (!isChallenger && !isOpponent) continue;

      const alreadyRemote = isChallenger ? m.challengerSettled : m.opponentSettled;
      const alreadyLocal = settledLocal.has(m.matchId);

      if (alreadyRemote || alreadyLocal || settlingIdsRef.current.has(m.matchId)) {
        continue;
      }

      settlingIdsRef.current.add(m.matchId);

      const opponentName = isChallenger ? m.opponentName : m.challengerName;
      const role = isChallenger ? 'challenger' : 'opponent';
      const settleOutcome: 'win' | 'loss' | 'draw' =
        m.outcome === 'draw'
          ? 'draw'
          : m.winnerUid === uid
            ? 'win'
            : 'loss';
      const deltaGems =
        settleOutcome === 'draw'
          ? 0
          : settleOutcome === 'win'
            ? m.betGems
            : -m.betGems;

      void (async () => {
        try {
          await settleCaroDuelGems({
            deltaGems,
            outcome: settleOutcome,
            opponentName,
          });
          const latestSettled = readSettledCaroIds(uid);
          latestSettled.add(m.matchId);
          writeSettledCaroIds(uid, latestSettled);
          await markCaroMatchSettled(m.matchId, role);
        } catch {
          // Will retry safely on next snapshot if settlement did not complete
        } finally {
          settlingIdsRef.current.delete(m.matchId);
        }
      })();
    }
  }, [uid, matches, settleCaroDuelGems]);

  // Active match currently open in Board Modal
  const boardMatch = useMemo(() => {
    if (modal.kind !== 'board') return null;
    return matches.find((m) => m.matchId === modal.matchId) ?? null;
  }, [modal, matches]);

  const activeBoardMatchId = boardMatch?.matchId ?? null;
  const activeChallengerUid = boardMatch?.challengerUid ?? '';

  // Subscribe to real-time in-match chat & live emotion reactions
  useEffect(() => {
    if (!activeBoardMatchId || !uid) {
      setRawChatMessages([]);
      setUnreadChatCount(0);
      setFloatingEmotions({});
      setMobileChatOpen(false);
      seenChatIdsRef.current.clear();
      chatHydratedMatchRef.current = null;
      return;
    }

    seenChatIdsRef.current.clear();
    chatHydratedMatchRef.current = null;
    setUnreadChatCount(0);
    setFloatingEmotions({});

    const unsub = subscribeCaroChatMessages(activeBoardMatchId, (list) => {
      setRawChatMessages(list);

      if (chatHydratedMatchRef.current !== activeBoardMatchId) {
        chatHydratedMatchRef.current = activeBoardMatchId;
        seenChatIdsRef.current = new Set(list.map((m) => m.messageId));
        return;
      }

      let newlyReceivedFromPeer = 0;
      for (const msg of list) {
        if (seenChatIdsRef.current.has(msg.messageId)) continue;
        seenChatIdsRef.current.add(msg.messageId);

        if (msg.senderUid !== uid) {
          newlyReceivedFromPeer += 1;
          playCardFlipBeep();
        }

        if (msg.kind === 'emotion' && msg.emotionId) {
          const slot: 'challenger' | 'opponent' =
            msg.senderUid === activeChallengerUid ? 'challenger' : 'opponent';
          const emo = CARO_EMOTION_BY_ID[msg.emotionId];
          setFloatingEmotions((prev) => ({
            ...prev,
            [slot]: {
              id: msg.messageId,
              emotionId: msg.emotionId as CaroEmotionId,
              text: emo?.labelVi || msg.text,
            },
          }));
          if (emotionClearTimersRef.current[slot]) {
            window.clearTimeout(emotionClearTimersRef.current[slot]);
          }
          emotionClearTimersRef.current[slot] = window.setTimeout(() => {
            setFloatingEmotions((prev) => {
              if (prev[slot]?.id !== msg.messageId) return prev;
              const next = { ...prev };
              delete next[slot];
              return next;
            });
          }, 3200);
        }
      }

      if (newlyReceivedFromPeer > 0 && !mobileChatOpenRef.current) {
        setUnreadChatCount((prev) => prev + newlyReceivedFromPeer);
      }
    });

    return () => {
      unsub();
      if (emotionClearTimersRef.current.challenger) {
        window.clearTimeout(emotionClearTimersRef.current.challenger);
      }
      if (emotionClearTimersRef.current.opponent) {
        window.clearTimeout(emotionClearTimersRef.current.opponent);
      }
    };
  }, [activeBoardMatchId, activeChallengerUid, uid]);

  const handleSendCaroText = useCallback(
    async (text: string) => {
      if (!activeBoardMatchId || !uid || sendingChat) return;
      setSendingChat(true);
      try {
        await sendCaroChatMessage({
          matchId: activeBoardMatchId,
          senderUid: uid,
          senderName: myDisplayName,
          kind: 'text',
          text,
        });
      } catch (err) {
        addToast('error', formatCaroErrorVi(err, 'Không thể gửi tin nhắn lúc này.'));
      } finally {
        setSendingChat(false);
      }
    },
    [activeBoardMatchId, uid, sendingChat, myDisplayName, addToast]
  );

  const handleSendCaroEmotion = useCallback(
    async (emotionId: CaroEmotionId) => {
      if (!activeBoardMatchId || !uid || emotionCooldown) return;
      setEmotionCooldown(true);
      playCardFlipBeep();
      window.setTimeout(() => setEmotionCooldown(false), 1100);
      try {
        await sendCaroChatMessage({
          matchId: activeBoardMatchId,
          senderUid: uid,
          senderName: myDisplayName,
          kind: 'emotion',
          emotionId,
        });
      } catch (err) {
        addToast('error', formatCaroErrorVi(err, 'Không thể gửi biểu tượng cảm xúc lúc này.'));
      }
    },
    [activeBoardMatchId, uid, emotionCooldown, myDisplayName, addToast]
  );

  // Auto-open newly accepted outgoing match so challenger doesn't have to hunt for it
  const prevWaitingIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!uid || !hasLoadedMatches) return;
    const prevWaiting = prevWaitingIdsRef.current;
    const newlyStarted = activeMatches.find(
      (m) => m.challengerUid === uid && prevWaiting.has(m.matchId)
    );
    prevWaitingIdsRef.current = new Set(outgoingPending.map((m) => m.matchId));

    if (newlyStarted && modal.kind !== 'board') {
      playChallengeAcceptedSfx();
      addToast(
        'success',
        `${newlyStarted.opponentName} đã nhận kèo Cờ Ca Rô! Tới lượt bạn đánh quân X.`
      );
      setModal({ kind: 'board', matchId: newlyStarted.matchId });
    }
  }, [uid, hasLoadedMatches, activeMatches, outgoingPending, modal.kind, addToast]);

  // Sound + Confetti feedback inside active Board Modal
  useEffect(() => {
    if (!boardMatch || !uid) {
      prevBoardMoveRef.current = null;
      return;
    }

    const prev = prevBoardMoveRef.current;
    if (prev && prev.matchId === boardMatch.matchId) {
      if (
        boardMatch.moveCount > prev.moveCount &&
        boardMatch.lastMoveByUid &&
        boardMatch.lastMoveByUid !== uid &&
        boardMatch.status === 'active'
      ) {
        playCardFlipBeep();
      }
      if (
        prev.status !== 'finished' &&
        boardMatch.status === 'finished' &&
        !celebratedFinishedIdsRef.current.has(boardMatch.matchId)
      ) {
        celebratedFinishedIdsRef.current.add(boardMatch.matchId);
        prepareLuckyWheelSoundLib();
        if (boardMatch.outcome === 'draw') {
          playChallengeAcceptedSfx();
        } else if (boardMatch.winnerUid === uid) {
          playLuckyWheelGemTingTing(boardMatch.betGems);
          scheduleCaroVictoryFireworks(boardMatch.betGems, confettiTimersRef);
        } else {
          playLuckyWheelDisappointedSfx();
        }
      }
    }

    prevBoardMoveRef.current = {
      matchId: boardMatch.matchId,
      moveCount: boardMatch.moveCount ?? 0,
      status: boardMatch.status,
    };
  }, [boardMatch, uid]);

  // Reset surrender confirm when switching matches
  useEffect(() => {
    setConfirmSurrenderId(null);
  }, [boardMatch?.matchId, modal.kind]);

  // Keep viewport centered smoothly whenever the board expands beyond 10x10
  useEffect(() => {
    if (!boardMatch) {
      prevBoardSizeRef.current = null;
      return;
    }
    const size = getCaroBoardSize(boardMatch.board);
    const prev = prevBoardSizeRef.current;
    const expanded =
      prev !== null && prev.matchId === boardMatch.matchId && size > prev.size;
    const openedExpanded =
      (prev === null || prev.matchId !== boardMatch.matchId) && size > CARO_BOARD_SIZE;
    prevBoardSizeRef.current = { matchId: boardMatch.matchId, size };

    if ((expanded || openedExpanded) && boardScrollRef.current) {
      const container = boardScrollRef.current;
      window.requestAnimationFrame(() => {
        const targetLeft = Math.max(0, (container.scrollWidth - container.clientWidth) / 2);
        const targetTop = Math.max(0, (container.scrollHeight - container.clientHeight) / 2);
        container.scrollTo({
          left: targetLeft,
          top: targetTop,
          behavior: expanded ? 'smooth' : 'auto',
        });
      });
    }
  }, [boardMatch]);

  // Close stale quiz gate if match finishes or turn changes externally
  useEffect(() => {
    if (!quizGate) return;
    if (
      !boardMatch ||
      boardMatch.matchId !== quizGate.matchId ||
      boardMatch.status !== 'active' ||
      boardMatch.turnUid !== uid
    ) {
      if (!quizGate.submitting) {
        if (quizAutoSubmitTimerRef.current !== null) {
          window.clearTimeout(quizAutoSubmitTimerRef.current);
          quizAutoSubmitTimerRef.current = null;
        }
        setQuizGate(null);
      }
    }
  }, [boardMatch, quizGate, uid]);

  // --- Bet Controls ---
  const applyBetGems = (nextRaw: number) => {
    const clampedMax = Math.max(CARO_MIN_BET, maxAllowedBet);
    const normalized = Math.min(clampedMax, normalizeCaroBetGems(nextRaw));
    setBetGems(normalized);
    setBetInputText(String(normalized));
  };

  const handleBetInputChange = (val: string) => {
    const digitsOnly = val.replace(/[^0-9]/g, '');
    setBetInputText(digitsOnly);
    if (!digitsOnly) return;
    const num = parseInt(digitsOnly, 10);
    if (Number.isFinite(num) && num >= CARO_MIN_BET) {
      const capped = Math.min(maxAllowedBet || CARO_MIN_BET, Math.min(CARO_MAX_BET, num));
      setBetGems(Math.floor(capped / CARO_BET_STEP) * CARO_BET_STEP || CARO_MIN_BET);
    }
  };

  const commitBetInputBlur = () => {
    const parsed = parseInt(betInputText, 10);
    applyBetGems(Number.isFinite(parsed) ? parsed : CARO_MIN_BET);
  };

  // --- Actions ---
  const handleSendChallenge = async () => {
    if (modal.kind !== 'composer' || !uid || submittingComposer) return;
    const normalizedBet = normalizeCaroBetGems(betGems);
    if (availableGems < normalizedBet) {
      addToast(
        'info',
        `Bạn cần ít nhất ${normalizedBet.toLocaleString('vi-VN')} Ngọc để cược kèo này.`
      );
      return;
    }

    setSubmittingComposer(true);
    try {
      await createCaroChallenge({
        challengerUid: uid,
        challengerName: myDisplayName,
        opponentUid: modal.target.opponentUid,
        opponentName: modal.target.opponentName,
        source: modal.target.source,
        betGems: normalizedBet,
        quizFilter,
      });
      playChallengeAcceptedSfx();
      addToast(
        'success',
        `Đã gửi kèo Cờ Ca Rô ${normalizedBet.toLocaleString('vi-VN')} Ngọc tới ${modal.target.opponentName}!`
      );
      setModal({ kind: 'hub', tab: 'active' });
    } catch (err) {
      addToast(
        'error',
        formatCaroErrorVi(err, 'Không thể gửi kèo Cờ Ca Rô lúc này.')
      );
    } finally {
      setSubmittingComposer(false);
    }
  };

  const handleAcceptMatch = async (match: CaroMatchDoc) => {
    if (!uid || busyMatchId) return;
    if (match.status !== 'pending') {
      setModal({ kind: 'hub', tab: 'active' });
      return;
    }
    if (availableGems < match.betGems) {
      addToast(
        'info',
        `Bạn cần ít nhất ${match.betGems.toLocaleString('vi-VN')} Ngọc để nhận kèo này.`
      );
      return;
    }
    setBusyMatchId(match.matchId);
    prepareLuckyWheelSoundLib();
    try {
      await acceptCaroChallenge(match);
      playChallengeAcceptedSfx();
      setModal({ kind: 'board', matchId: match.matchId });
    } catch (err) {
      addToast(
        'error',
        formatCaroErrorVi(err, 'Không thể nhận kèo Cờ Ca Rô lúc này.')
      );
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleDeclineMatch = async (match: CaroMatchDoc) => {
    if (busyMatchId) return;
    setBusyMatchId(match.matchId);
    try {
      await declineCaroChallenge(match.matchId);
      playChallengeDeclinedSfx();
      addToast('info', `Đã từ chối kèo Cờ Ca Rô từ ${match.challengerName}.`);
    } catch (err) {
      addToast(
        'error',
        formatCaroErrorVi(err, 'Không thể từ chối kèo lúc này.')
      );
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleCancelMatch = async (match: CaroMatchDoc) => {
    if (busyMatchId) return;
    setBusyMatchId(match.matchId);
    try {
      await cancelCaroChallenge(match.matchId);
      addToast('info', `Đã hủy kèo Cờ Ca Rô gửi tới ${match.opponentName}.`);
    } catch (err) {
      addToast(
        'error',
        formatCaroErrorVi(err, 'Không thể hủy kèo lúc này.')
      );
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleRematch = (m: CaroMatchDoc) => {
    if (!uid) return;
    const isChallenger = m.challengerUid === uid;
    const target: CaroDuelTarget = {
      opponentUid: isChallenger ? m.opponentUid : m.challengerUid,
      opponentName: isChallenger ? m.opponentName : m.challengerName,
      source: m.source,
    };
    const nextBet = Math.max(
      CARO_MIN_BET,
      Math.min(
        normalizeCaroBetGems(m.betGems),
        maxAllowedBet >= CARO_MIN_BET ? maxAllowedBet : CARO_MIN_BET
      )
    );
    setBetGems(nextBet);
    setBetInputText(String(nextBet));
    setQuizFilter(m.quizFilter || 'mixed');
    setModal({ kind: 'composer', target });
  };

  // --- Board Cell Click -> Open A1/A2 Question Gate ---
  const handleCellClick = (cellIndex: number) => {
    if (!boardMatch || !uid) return;
    if (boardMatch.status !== 'active') return;
    if (boardMatch.turnUid !== uid) {
      addToast('info', 'Đang đợi đối thủ hoàn thành nước đi của họ.');
      return;
    }
    if (boardMatch.board[cellIndex] !== '0') return;
    if (quizGate) return;

    const currentBoardSize = getCaroBoardSize(boardMatch.board);
    const turnKey = `${boardMatch.matchId}:${boardMatch.moveCount ?? 0}`;
    let question: CaroQuizQuestion;
    if (pinnedTurnQuestionRef.current?.key === turnKey) {
      question = pinnedTurnQuestionRef.current.question;
    } else {
      question = drawCaroQuestion({
        filter: boardMatch.quizFilter || 'mixed',
        usedIds: usedQuestionIdsRef.current,
      });
      pinnedTurnQuestionRef.current = { key: turnKey, question };
    }

    setQuizGate({
      matchId: boardMatch.matchId,
      moveCount: boardMatch.moveCount ?? 0,
      boardSize: currentBoardSize,
      cellIndex,
      question,
      selectedOptionIndex: null,
      submitting: false,
    });
  };

  const commitQuizGateToFirestore = useCallback(
    async (gate: ActiveQuizGate, optionIdx: number) => {
      if (!uid) return;
      const isCorrect = optionIdx === gate.question.correctIndex;
      const coord = formatCellCoord(gate.cellIndex, gate.boardSize);
      const summary = isCorrect
        ? `[${gate.question.levelId}] ${myDisplayName} trả lời đúng & đánh vào ô ${coord}.`
        : `[${gate.question.levelId}] ${myDisplayName} trả lời sai ở ô ${coord} — mất lượt!`;

      setQuizGate((prev) => (prev ? { ...prev, submitting: true } : null));
      try {
        await submitCaroTurn({
          matchId: gate.matchId,
          playerUid: uid,
          cellIndex: gate.cellIndex,
          answeredCorrect: isCorrect,
          questionSummary: summary,
          expectedBoardSize: gate.boardSize,
        });
        usedQuestionIdsRef.current.add(gate.question.id);
        pinnedTurnQuestionRef.current = null;
        setQuizGate(null);
      } catch (err) {
        addToast(
          'error',
          formatCaroErrorVi(err, 'Không thể gửi nước đi Cờ Ca Rô lúc này.')
        );
        setQuizGate(null);
      }
    },
    [uid, myDisplayName, addToast]
  );

  const handleSelectQuizOption = (optionIndex: number) => {
    if (!quizGate || quizGate.selectedOptionIndex !== null || quizGate.submitting) return;
    const isCorrect = optionIndex === quizGate.question.correctIndex;
    if (isCorrect) {
      playCorrectBeep();
    } else {
      playWrongTone();
    }
    const updatedGate: ActiveQuizGate = {
      ...quizGate,
      selectedOptionIndex: optionIndex,
    };
    setQuizGate(updatedGate);

    if (quizAutoSubmitTimerRef.current !== null) {
      window.clearTimeout(quizAutoSubmitTimerRef.current);
    }
    const delayMs = isCorrect ? 850 : 1450;
    quizAutoSubmitTimerRef.current = window.setTimeout(() => {
      quizAutoSubmitTimerRef.current = null;
      void commitQuizGateToFirestore(updatedGate, optionIndex);
    }, delayMs);
  };

  const handleExpandBoard = async () => {
    if (!boardMatch || !uid || busyMatchId) return;
    const currentSize = getCaroBoardSize(boardMatch.board);
    if (boardMatch.status !== 'active' || currentSize >= CARO_MAX_BOARD_SIZE) return;
    setBusyMatchId(boardMatch.matchId);
    try {
      const { newSize } = await expandCaroBoard({
        matchId: boardMatch.matchId,
        playerName: myDisplayName,
      });
      playCardFlipBeep();
      addToast('success', `Đã mở rộng bàn cờ lên ${newSize}×${newSize}!`);
    } catch (err) {
      addToast(
        'error',
        formatCaroErrorVi(err, 'Không thể mở rộng bàn cờ lúc này.')
      );
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleConfirmSurrender = async () => {
    if (!boardMatch || !uid || busyMatchId) return;
    setBusyMatchId(boardMatch.matchId);
    try {
      await surrenderCaroMatch({
        match: boardMatch,
        playerUid: uid,
        playerName: myDisplayName,
      });
      setConfirmSurrenderId(null);
    } catch (err) {
      addToast(
        'error',
        formatCaroErrorVi(err, 'Không thể đầu hàng lúc này.')
      );
    } finally {
      setBusyMatchId(null);
    }
  };

  if (!uid || typeof document === 'undefined') return null;

  // --- Floating Dock Card (Incoming Pending OR Active My-Turn Match) ---
  const primaryIncoming = visibleIncomingToasts[0] ?? null;
  const primaryMyTurn = !primaryIncoming
    ? activeMyTurnMatches.find((m) => !snoozedIds.has(m.matchId)) ?? null
    : null;

  const floatingDockNode =
    modal.kind === 'none' && (primaryIncoming || primaryMyTurn) ? (
      <div
        className="fixed bottom-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.5rem))] left-4 sm:left-6 z-[83] w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-sky-400/60 bg-[#0B172A]/98 text-white shadow-[0_18px_45px_rgba(0,0,0,0.48)] overflow-hidden"
        role="region"
        aria-label={primaryIncoming ? 'Lời mời Cờ Ca Rô mới' : 'Đến lượt đánh Cờ Ca Rô'}
      >
        <div className="px-4 py-3 bg-gradient-to-r from-sky-500/25 via-[#0F2340] to-[#0B172A] border-b border-slate-700/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-sky-500/25 text-sky-300 flex items-center justify-center shrink-0">
              <Grid3X3 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1">
                <BellRing className="w-3 h-3 animate-pulse" />
                <span>
                  {primaryIncoming
                    ? 'Lời gạ Cờ Ca Rô A1–A2'
                    : 'Đến lượt bạn đi Cờ Ca Rô'}
                </span>
              </div>
              <div className="text-xs font-extrabold text-white truncate">
                {primaryIncoming
                  ? `${primaryIncoming.challengerName} muốn đấu Ca Rô!`
                  : `Đang đấu với ${
                      primaryMyTurn!.challengerUid === uid
                        ? primaryMyTurn!.opponentName
                        : primaryMyTurn!.challengerName
                    }`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const targetId = primaryIncoming?.matchId || primaryMyTurn?.matchId;
              if (!targetId) return;
              setSnoozedIds((prev) => {
                const next = new Set(prev);
                next.add(targetId);
                return next;
              });
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            title="Ẩn tạm"
            aria-label="Ẩn thông báo Cờ Ca Rô"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-3">
          {primaryIncoming ? (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">
                  Câu hỏi: <strong className="text-white">{quizFilterLabelVi(primaryIncoming.quizFilter)}</strong>
                </span>
                <span className="inline-flex items-center gap-1 font-extrabold text-sky-300 tabular-nums">
                  <Gem className="w-3.5 h-3.5" />
                  <span>Cược {primaryIncoming.betGems.toLocaleString('vi-VN')} Ngọc</span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyMatchId === primaryIncoming.matchId}
                  onClick={() => void handleAcceptMatch(primaryIncoming)}
                  className="px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-extrabold transition-all cursor-pointer disabled:opacity-60"
                >
                  Nhận kèo & Vào bàn
                </button>
                <button
                  type="button"
                  disabled={busyMatchId === primaryIncoming.matchId}
                  onClick={() => void handleDeclineMatch(primaryIncoming)}
                  className="px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Từ chối
                </button>
              </div>
            </>
          ) : (
            primaryMyTurn && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-300 tabular-nums">
                  Cược <strong className="text-sky-300">{primaryMyTurn.betGems.toLocaleString('vi-VN')} Ngọc</strong> · {primaryMyTurn.placedCount}/100 ô
                </span>
                <button
                  type="button"
                  onClick={() => setModal({ kind: 'board', matchId: primaryMyTurn.matchId })}
                  className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#E55800] hover:from-[#FF7E1F] hover:to-[#FF6B00] text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Mở bàn cờ
                </button>
              </div>
            )
          )}
        </div>
      </div>
    ) : null;

  // --- Composer Modal ---
  const composerModalNode =
    modal.kind === 'composer' ? (
      <div
        className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        onClick={() => !submittingComposer && setModal({ kind: 'none' })}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] shadow-2xl overflow-hidden my-auto"
        >
          <div className="px-5 py-4 bg-gradient-to-r from-sky-500/15 via-slate-50 dark:via-[#0F2340] to-[#FF6B00]/15 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Grid3X3 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                  Gạ Cờ Ca Rô A1–A2 · {modal.target.opponentName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Bàn 10×10 (5 quân thắng) · Mỗi nước đi = 1 câu trắc nghiệm
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => !submittingComposer && setModal({ kind: 'none' })}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-5">
            {/* Gem Balance Strip */}
            <div className="rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-sky-800 dark:text-sky-200">
                <Gem className="w-4 h-4 text-sky-500" />
                <span>Ngọc khả dụng của bạn:</span>
                <strong className="tabular-nums">{availableGems.toLocaleString('vi-VN')}</strong>
              </div>
              {typeof modal.target.opponentGems === 'number' && (
                <div className="text-slate-600 dark:text-slate-300 tabular-nums">
                  {modal.target.opponentName}:{' '}
                  <strong>{modal.target.opponentGems.toLocaleString('vi-VN')} Ngọc</strong>
                </div>
              )}
            </div>

            {/* Bet Amount Picker */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="caro-bet-input"
                  className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Mức cược Ngọc (bội số của 20 · tối đa 2.000)
                </label>
                <span className="text-xs font-extrabold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                  {betGems.toLocaleString('vi-VN')} Ngọc
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {CARO_PRESET_BETS.map((preset) => {
                  const disabled = preset > maxAllowedBet;
                  const active = betGems === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={disabled}
                      onClick={() => applyBetGems(preset)}
                      className={`py-2 px-2 rounded-xl border text-xs font-extrabold tabular-nums transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'border-sky-500 bg-sky-500 text-white shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-sky-400'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyBetGems(betGems - CARO_BET_STEP)}
                  disabled={betGems <= CARO_MIN_BET}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                  aria-label="Giảm 20 Ngọc"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="caro-bet-input"
                  type="text"
                  inputMode="numeric"
                  value={betInputText}
                  onChange={(e) => handleBetInputChange(e.target.value)}
                  onBlur={commitBetInputBlur}
                  className="flex-1 text-center py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-extrabold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  onClick={() => applyBetGems(betGems + CARO_BET_STEP)}
                  disabled={betGems >= Math.max(CARO_MIN_BET, maxAllowedBet)}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                  aria-label="Tăng 20 Ngọc"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* A1/A2 Question Level Picker */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Bộ câu hỏi trắc nghiệm mỗi nước đi
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['mixed', 'A1', 'A2'] as const).map((levelOpt) => {
                  const selected = quizFilter === levelOpt;
                  const count = getCaroQuestionCountByFilter(levelOpt);
                  return (
                    <button
                      key={levelOpt}
                      type="button"
                      onClick={() => setQuizFilter(levelOpt)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#FF6B00] bg-[#FF6B00]/10 ring-1 ring-[#FF6B00]/40'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {quizFilterLabelVi(levelOpt)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {count} câu hỏi
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rules Summary */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1 leading-relaxed">
              <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>Luật Cờ Ca Rô Trắc Nghiệm:</span>
              </div>
              <p>
                • Bạn cầm quân <strong className="text-[#FF6B00]">X</strong> đi trước, đối thủ cầm{' '}
                <strong className="text-sky-500">O</strong>. Ai xếp được{' '}
                <strong>5 quân thẳng hàng</strong> trước sẽ thắng toàn bộ cược.
              </p>
              <p>
                • Mỗi lần chọn 1 ô trống phải trả lời đúng <strong>1 câu trắc nghiệm A1–A2</strong> mới đặt được quân — trả lời sai sẽ <strong>mất lượt</strong>!
              </p>
              <p>
                • Thắng nhận <strong>+{betGems} Ngọc & +{CARO_WIN_EXP} Exp</strong> · Thua nhận{' '}
                <strong>+{CARO_LOSS_EXP} Exp</strong> · Hòa hoàn cược & nhận{' '}
                <strong>+{CARO_DRAW_EXP} Exp</strong>.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={submittingComposer}
                onClick={() => setModal({ kind: 'none' })}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={submittingComposer || availableGems < betGems}
                onClick={() => void handleSendChallenge()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-extrabold shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {submittingComposer
                    ? 'Đang gửi kèo...'
                    : `Gửi kèo (${betGems.toLocaleString('vi-VN')} Ngọc)`}
                </span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    ) : null;

  // --- Hub Modal ---
  const hubModalNode =
    modal.kind === 'hub' ? (
      <div
        className="fixed inset-0 z-[94] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        onClick={() => setModal({ kind: 'none' })}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] shadow-2xl overflow-hidden my-auto flex flex-col max-h-[86vh]"
        >
          <div className="px-5 py-4 bg-gradient-to-r from-sky-500/15 via-slate-50 dark:via-[#0F2340] to-[#FF6B00]/15 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0">
                <Grid3X3 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Hộp Kèo Cờ Ca Rô A1–A2
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mỗi nước đi = 1 câu trắc nghiệm A1–A2 · Thắng nhận 100% Ngọc cược
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setModal({ kind: 'none' })}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Hub Tabs */}
          <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0">
            {(
              [
                {
                  id: 'incoming' as const,
                  label: `Lời mời đến (${incomingPending.length})`,
                  badge: incomingPending.length,
                },
                {
                  id: 'active' as const,
                  label: `Đang đấu / Chờ (${activeMatches.length + outgoingPending.length})`,
                  badge: activeMyTurnMatches.length,
                },
                {
                  id: 'history' as const,
                  label: `Lịch sử (${historyMatches.length})`,
                  badge: 0,
                },
              ] as const
            ).map((tab) => {
              const selected = modal.tab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModal({ kind: 'hub', tab: tab.id })}
                  className={`relative pb-2.5 px-3 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    selected
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>{tab.label}</span>
                    {tab.badge > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                        {tab.badge}
                      </span>
                    )}
                  </span>
                  {selected && (
                    <TabActiveIndicator
                      layoutId="caro-hub-tab-indicator"
                      className="bg-sky-500"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="p-5 overflow-y-auto space-y-3 flex-1">
            <AnimatedTabPanel activeKey={modal.tab} direction={1}>
              {modal.tab === 'incoming' && (
                <div className="space-y-3">
                  {incomingPending.length === 0 ? (
                    <div className="text-center py-10 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                      <Grid3X3 className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                      <p>Hiện chưa có lời gạ Cờ Ca Rô nào đang chờ bạn.</p>
                      <p className="text-[11px]">
                        Vào <strong>Bảng xếp hạng</strong> hoặc <strong>Phòng chat 3D</strong> và nhấn nút <strong>Cờ Ca Rô</strong> để gạ bạn bè!
                      </p>
                    </div>
                  ) : (
                    incomingPending.map((m) => (
                      <div
                        key={m.matchId}
                        className="rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/50 dark:bg-sky-950/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {m.challengerName} gạ bạn chơi Cờ Ca Rô!
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1 font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                              <Gem className="w-3.5 h-3.5" />
                              {m.betGems.toLocaleString('vi-VN')} Ngọc
                            </span>
                            <span>·</span>
                            <span>{quizFilterLabelVi(m.quizFilter)}</span>
                            <span>·</span>
                            <span>{sourceLabelVi(m.source)}</span>
                            <span>·</span>
                            <span>{formatTimeShort(m.createdAtMs)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyMatchId === m.matchId}
                            onClick={() => void handleAcceptMatch(m)}
                            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            Nhận kèo & Chơi
                          </button>
                          <button
                            type="button"
                            disabled={busyMatchId === m.matchId}
                            onClick={() => void handleDeclineMatch(m)}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            Từ chối
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {modal.tab === 'active' && (
                <div className="space-y-3">
                  {activeMatches.length === 0 && outgoingPending.length === 0 ? (
                    <div className="text-center py-10 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                      <Clock className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                      <p>Chưa có ván Cờ Ca Rô nào đang diễn ra hoặc đang chờ phản hồi.</p>
                    </div>
                  ) : (
                    <>
                      {activeMatches.map((m) => {
                        const isChallenger = m.challengerUid === uid;
                        const peerName = isChallenger ? m.opponentName : m.challengerName;
                        const isMyTurn = m.turnUid === uid;
                        return (
                          <div
                            key={m.matchId}
                            className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isMyTurn
                                ? 'border-[#FF6B00]/50 bg-[#FF6B00]/8 dark:bg-[#FF6B00]/10'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60'
                            }`}
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                  Đấu với {peerName}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                    isMyTurn
                                      ? 'bg-[#FF6B00] text-white'
                                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {isMyTurn ? 'Đến lượt bạn!' : 'Đợi đối thủ'}
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                                Cược <strong>{m.betGems.toLocaleString('vi-VN')} Ngọc</strong> · {quizFilterLabelVi(m.quizFilter)} · Đã đánh {m.placedCount}/100 ô
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setModal({ kind: 'board', matchId: m.matchId })}
                              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer shrink-0"
                            >
                              Vào bàn cờ
                            </button>
                          </div>
                        );
                      })}

                      {outgoingPending.map((m) => (
                        <div
                          key={m.matchId}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              Đang chờ {m.opponentName} nhận kèo...
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Cược {m.betGems.toLocaleString('vi-VN')} Ngọc · {quizFilterLabelVi(m.quizFilter)} · Gửi lúc {formatTimeShort(m.createdAtMs)}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyMatchId === m.matchId}
                            onClick={() => void handleCancelMatch(m)}
                            className="px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            Hủy kèo
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}

              {modal.tab === 'history' && (
                <div className="space-y-3">
                  {historyMatches.length === 0 ? (
                    <div className="text-center py-10 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                      <History className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                      <p>Bạn chưa có lịch sử đấu Cờ Ca Rô nào.</p>
                    </div>
                  ) : (
                    historyMatches.map((m) => {
                      const isChallenger = m.challengerUid === uid;
                      const peerName = isChallenger ? m.opponentName : m.challengerName;
                      const didWin = m.status === 'finished' && m.winnerUid === uid;
                      const isDraw = m.status === 'finished' && m.outcome === 'draw';
                      const statusLabel =
                        m.status === 'cancelled'
                          ? 'Đã hủy'
                          : m.status === 'declined'
                            ? 'Bị từ chối'
                            : isDraw
                              ? 'Hòa'
                              : didWin
                                ? 'Thắng'
                                : 'Thua';
                      return (
                        <div
                          key={m.matchId}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                  didWin
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : isDraw
                                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                      : m.status === 'finished'
                                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {statusLabel}
                              </span>
                              <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                vs {peerName}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Cược {m.betGems.toLocaleString('vi-VN')} Ngọc · {quizFilterLabelVi(m.quizFilter)} · {formatTimeShort(m.createdAtMs)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {m.status === 'finished' && (
                              <button
                                type="button"
                                onClick={() => setModal({ kind: 'board', matchId: m.matchId })}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Xem bàn
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRematch(m)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#E55800] text-white text-xs font-extrabold cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Đấu lại</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </AnimatedTabPanel>
          </div>
        </motion.div>
      </div>
    ) : null;

  // --- Active Interactive Expandable Board Modal (10x10 up to 24x24) ---
  let boardModalNode: React.ReactNode = null;
  if (modal.kind === 'board' && boardMatch) {
    const isChallenger = boardMatch.challengerUid === uid;
    const myMark: '1' | '2' = isChallenger ? '1' : '2';
    const isMyTurn = boardMatch.status === 'active' && boardMatch.turnUid === uid;
    const isFinished = boardMatch.status === 'finished';
    const didWin = isFinished && boardMatch.winnerUid === uid;
    const isDraw = isFinished && boardMatch.outcome === 'draw';
    const winSet = new Set(boardMatch.winningLine || []);
    const boardSize = getCaroBoardSize(boardMatch.board);
    const totalCells = boardSize * boardSize;
    const canExpandBoard =
      boardMatch.status === 'active' && boardSize < CARO_MAX_BOARD_SIZE;
    const colLabelsForBoard = COL_LABELS.slice(0, boardSize);
    const gridColsClass = CARO_GRID_COLS_CLASS[boardSize] || 'grid-cols-10';
    const gridRowsClass = CARO_GRID_ROWS_CLASS[boardSize] || 'grid-rows-10';
    const boardWidthClass = CARO_BOARD_WIDTH_CLASS[boardSize] || 'w-full max-w-[440px]';

    boardModalNode = (
      <div className="fixed inset-0 z-[96] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="relative w-full max-w-5xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] shadow-2xl overflow-hidden my-auto"
        >
          {/* Board Header */}
          <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#FF6B00]/15 via-slate-50 dark:via-[#0F2340] to-sky-500/15 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF6B00] to-sky-500 text-white flex items-center justify-center shrink-0">
                <Grid3X3 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  Cờ Ca Rô Trắc Nghiệm · {quizFilterLabelVi(boardMatch.quizFilter)}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span className="inline-flex items-center gap-1 font-extrabold text-sky-600 dark:text-sky-400">
                    <Gem className="w-3.5 h-3.5" />
                    Cược {boardMatch.betGems.toLocaleString('vi-VN')} Ngọc
                  </span>
                  <span>·</span>
                  <span>Bàn {boardSize}×{boardSize}</span>
                  <span>·</span>
                  <span>Nước đi: {boardMatch.moveCount}</span>
                  <span>·</span>
                  <span>Ô đã đánh: {boardMatch.placedCount}/{totalCells}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canExpandBoard && (
                <button
                  type="button"
                  disabled={busyMatchId === boardMatch.matchId}
                  onClick={() => void handleExpandBoard()}
                  title={`Mở rộng bàn cờ thêm 2 ô mỗi chiều (lên ${boardSize + 2}×${boardSize + 2})`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-sky-300 dark:border-sky-700/80 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Mở rộng (+2)</span>
                </button>
              )}

              {boardMatch.status === 'active' && (
                confirmSurrenderId === boardMatch.matchId ? (
                  <div className="inline-flex items-center gap-1.5 bg-rose-500/15 border border-rose-400/50 rounded-xl px-2.5 py-1">
                    <span className="text-[11px] font-bold text-rose-600 dark:text-rose-300">
                      Chấp nhận thua?
                    </span>
                    <button
                      type="button"
                      disabled={busyMatchId === boardMatch.matchId}
                      onClick={() => void handleConfirmSurrender()}
                      className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      Đầu hàng
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSurrenderId(null)}
                      className="px-1.5 py-0.5 text-[11px] font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Không
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSurrenderId(boardMatch.matchId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800/80 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Đầu hàng</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileChatOpen((prev) => {
                    const next = !prev;
                    if (next) setUnreadChatCount(0);
                    return next;
                  });
                }}
                className={`lg:hidden relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  mobileChatOpen
                    ? 'border-[#FF6B00] bg-[#FF6B00]/12 text-[#FF6B00]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#FF6B00]'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat</span>
                {unreadChatCount > 0 && !mobileChatOpen && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums">
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (quizAutoSubmitTimerRef.current !== null) {
                    window.clearTimeout(quizAutoSubmitTimerRef.current);
                    quizAutoSubmitTimerRef.current = null;
                  }
                  setQuizGate(null);
                  setModal({ kind: 'none' });
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Thu gọn</span>
              </button>
            </div>
          </div>

          <div className="p-3.5 sm:p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
            <div className="space-y-4 min-w-0">
            {/* Player Cards Row */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              {/* Challenger (X) */}
              <div
                className={`relative rounded-xl border p-2.5 sm:p-3 flex items-center justify-between gap-2 transition-all ${
                  boardMatch.status === 'active' &&
                  boardMatch.turnUid === boardMatch.challengerUid
                    ? 'border-[#FF6B00] bg-[#FF6B00]/10 ring-2 ring-[#FF6B00]/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60'
                }`}
              >
                <AnimatePresence>
                  {floatingEmotions.challenger && (
                    <motion.div
                      key={floatingEmotions.challenger.id}
                      initial={{ opacity: 0, y: 8, scale: 0.7 }}
                      animate={{ opacity: 1, y: -14, scale: 1 }}
                      exit={{ opacity: 0, y: -26, scale: 0.85 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                      className="pointer-events-none absolute -top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border-2 border-[#FF6B00] shadow-lg"
                    >
                      <span className="text-lg leading-none">
                        {CARO_EMOTION_BY_ID[floatingEmotions.challenger.emotionId]?.emoji}
                      </span>
                      <span className="text-[11px] font-black text-slate-900 dark:text-white whitespace-nowrap">
                        {floatingEmotions.challenger.text}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#FF6B00]/15 border border-[#FF6B00]/40 flex items-center justify-center shrink-0">
                    <CaroMarkSvg mark="1" sizeClass="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {boardMatch.challengerName} {isChallenger ? '(Bạn)' : ''}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Quân X · Sai {boardMatch.challengerWrongCount} câu
                    </div>
                  </div>
                </div>
                {boardMatch.status === 'active' &&
                  boardMatch.turnUid === boardMatch.challengerUid && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FF6B00] text-white text-[10px] font-extrabold shrink-0">
                      Đang đi
                    </span>
                  )}
              </div>

              {/* Opponent (O) */}
              <div
                className={`relative rounded-xl border p-2.5 sm:p-3 flex items-center justify-between gap-2 transition-all ${
                  boardMatch.status === 'active' &&
                  boardMatch.turnUid === boardMatch.opponentUid
                    ? 'border-sky-500 bg-sky-500/10 ring-2 ring-sky-500/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60'
                }`}
              >
                <AnimatePresence>
                  {floatingEmotions.opponent && (
                    <motion.div
                      key={floatingEmotions.opponent.id}
                      initial={{ opacity: 0, y: 8, scale: 0.7 }}
                      animate={{ opacity: 1, y: -14, scale: 1 }}
                      exit={{ opacity: 0, y: -26, scale: 0.85 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                      className="pointer-events-none absolute -top-3 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border-2 border-sky-500 shadow-lg"
                    >
                      <span className="text-lg leading-none">
                        {CARO_EMOTION_BY_ID[floatingEmotions.opponent.emotionId]?.emoji}
                      </span>
                      <span className="text-[11px] font-black text-slate-900 dark:text-white whitespace-nowrap">
                        {floatingEmotions.opponent.text}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center shrink-0">
                    <CaroMarkSvg mark="2" sizeClass="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {boardMatch.opponentName} {!isChallenger ? '(Bạn)' : ''}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Quân O · Sai {boardMatch.opponentWrongCount} câu
                    </div>
                  </div>
                </div>
                {boardMatch.status === 'active' &&
                  boardMatch.turnUid === boardMatch.opponentUid && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-500 text-white text-[10px] font-extrabold shrink-0">
                      Đang đi
                    </span>
                  )}
              </div>
            </div>

            {/* Status / Last Event Strip */}
            {!isFinished ? (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 border ${
                  isMyTurn
                    ? 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="font-bold flex items-center gap-2">
                  {isMyTurn ? (
                    <>
                      <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        Lượt của bạn! Nhấn vào 1 ô trống để trả lời câu {quizFilterLabelVi(boardMatch.quizFilter)} và đặt quân {myMark === '1' ? 'X' : 'O'}.
                      </span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-4 h-4 text-slate-400 animate-pulse shrink-0" />
                      <span>
                        Đang đợi{' '}
                        <strong>
                          {isChallenger ? boardMatch.opponentName : boardMatch.challengerName}
                        </strong>{' '}
                        trả lời câu hỏi và đánh cờ...
                      </span>
                    </>
                  )}
                </div>
                {boardMatch.lastQuestionSummary && (
                  <span
                    className={`text-[11px] font-semibold ${
                      boardMatch.lastAnsweredCorrect
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {boardMatch.lastQuestionSummary}
                  </span>
                )}
              </div>
            ) : (
              <div
                className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  didWin
                    ? 'border-emerald-400 bg-gradient-to-r from-emerald-500/15 via-amber-500/10 to-sky-500/15'
                    : isDraw
                      ? 'border-sky-400 bg-sky-500/10'
                      : 'border-rose-400/60 bg-rose-500/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      didWin
                        ? 'bg-emerald-500 text-white'
                        : isDraw
                          ? 'bg-sky-500 text-white'
                          : 'bg-rose-500 text-white'
                    }`}
                  >
                    {didWin ? (
                      <Trophy className="w-6 h-6" />
                    ) : isDraw ? (
                      <Handshake className="w-6 h-6" />
                    ) : (
                      <Crown className="w-6 h-6" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                      {didWin
                        ? `CHIẾN THẮNG! +${boardMatch.betGems.toLocaleString('vi-VN')} Ngọc & +${CARO_WIN_EXP} Exp`
                        : isDraw
                          ? `HÒA NHAU! Hoàn cược & +${CARO_DRAW_EXP} Exp`
                          : `BẠN ĐÃ THUA (-${boardMatch.betGems.toLocaleString('vi-VN')} Ngọc, nhận +${CARO_LOSS_EXP} Exp)`}
                    </div>
                    {boardMatch.lastQuestionSummary && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {boardMatch.lastQuestionSummary}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRematch(boardMatch)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55800] text-white text-xs font-extrabold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Đấu lại</span>
                  </button>
                </div>
              </div>
            )}

            {/* Dynamic Expandable Caro Grid (10x10 up to 24x24) */}
            <div className="flex flex-col items-center space-y-2">
              <div
                ref={boardScrollRef}
                className={
                  boardSize > CARO_BOARD_SIZE
                    ? 'w-full max-h-[58vh] overflow-auto rounded-xl border border-slate-200/80 dark:border-slate-800/80 p-2 bg-slate-50/40 dark:bg-slate-950/30'
                    : 'w-full flex justify-center'
                }
              >
                <div className={`${boardWidthClass} mx-auto`}>
                  {/* Column header */}
                  <div className="grid grid-cols-[22px_1fr] gap-1 mb-1">
                    <div />
                    <div className={`grid ${gridColsClass} gap-0.5 sm:gap-1`}>
                      {colLabelsForBoard.map((c) => (
                        <div
                          key={c}
                          className="text-center text-[10px] font-bold text-slate-400 dark:text-slate-500 select-none"
                        >
                          {c}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Row headers + Cells */}
                  <div className="grid grid-cols-[22px_1fr] gap-1 items-stretch">
                    <div className={`grid ${gridRowsClass} gap-0.5 sm:gap-1`}>
                      {Array.from({ length: boardSize }, (_, r) => (
                        <div
                          key={r}
                          className="flex items-center justify-center text-[10px] font-bold text-slate-400 dark:text-slate-500 tabular-nums select-none"
                        >
                          {r + 1}
                        </div>
                      ))}
                    </div>

                    <div
                      role="grid"
                      aria-label={`Bàn cờ Ca Rô ${boardSize} nhân ${boardSize}`}
                      className={`grid ${gridColsClass} gap-0.5 sm:gap-1 p-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-200/80 dark:bg-slate-800/80 shadow-inner`}
                    >
                      {Array.from({ length: totalCells }, (_, idx) => {
                        const cell = boardMatch.board[idx] || '0';
                        const isWinCell = winSet.has(idx);
                        const isLastMove =
                          boardMatch.lastMoveIndex === idx && boardMatch.lastAnsweredCorrect;
                        const canClick =
                          cell === '0' && isMyTurn && !isFinished && !quizGate;
                        const coord = formatCellCoord(idx, boardSize);
                        const markSizeClass =
                          boardSize >= 18
                            ? 'w-3.5 h-3.5 sm:w-4 sm:h-4'
                            : 'w-4 h-4 sm:w-5 sm:h-5';

                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={!canClick}
                            onClick={() => handleCellClick(idx)}
                            title={coord}
                            aria-label={`Ô ${coord} ${
                              cell === '1'
                                ? 'quân X'
                                : cell === '2'
                                  ? 'quân O'
                                  : 'trống'
                            }`}
                            className={`group aspect-square rounded-md flex items-center justify-center transition-all select-none relative ${
                              isWinCell
                                ? 'bg-amber-200 dark:bg-amber-500/35 ring-2 ring-amber-400 shadow-sm scale-[1.03]'
                                : isLastMove
                                  ? 'bg-white dark:bg-slate-900 ring-2 ring-amber-400/85'
                                  : cell === '0'
                                    ? canClick
                                      ? 'bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer active:scale-95'
                                      : 'bg-white/90 dark:bg-slate-900/90 cursor-default'
                                    : 'bg-white dark:bg-slate-900 cursor-default'
                            }`}
                          >
                            {cell === '1' || cell === '2' ? (
                              <CaroMarkSvg mark={cell} sizeClass={markSizeClass} />
                            ) : canClick ? (
                              <span className="hidden group-hover:flex items-center justify-center pointer-events-none">
                                <CaroMarkSvg
                                  mark={myMark}
                                  sizeClass={markSizeClass}
                                  faint
                                />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                {boardSize > CARO_BOARD_SIZE
                  ? `Bàn cờ đã mở rộng (${boardSize}×${boardSize}) — kéo/cuộn để di chuyển. `
                  : ''}
                {boardSize < CARO_MAX_BOARD_SIZE
                  ? `Đánh vào viền ngoài sẽ tự động mở rộng bàn cờ (+2 ô mỗi chiều, tối đa ${CARO_MAX_BOARD_SIZE}×${CARO_MAX_BOARD_SIZE}).`
                  : `Bàn cờ đang ở kích thước tối đa ${CARO_MAX_BOARD_SIZE}×${CARO_MAX_BOARD_SIZE}.`}
              </div>

              {/* Mobile Quick Emotion Bar right below board when chat drawer is collapsed */}
              {!mobileChatOpen && (
                <div className="lg:hidden w-full pt-1">
                  <div className="flex items-center gap-1 overflow-x-auto pb-1 justify-start sm:justify-center">
                    {CARO_EMOTIONS.map((em) => (
                      <button
                        key={em.id}
                        type="button"
                        disabled={emotionCooldown}
                        onClick={() => void handleSendCaroEmotion(em.id)}
                        title={em.labelVi}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 active:scale-95 cursor-pointer disabled:opacity-50"
                      >
                        <span className="text-base leading-none">{em.emoji}</span>
                        <span className="text-[10px]">{em.labelVi}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            </div>

            {/* Real-Time Direct Chat & Emotion Panel (Always visible on Desktop; toggleable on Mobile) */}
            <div className={`${mobileChatOpen ? 'block' : 'hidden'} lg:block`}>
              <CaroChatPanel
                messages={chatMessages}
                myUid={uid || ''}
                challengerUid={boardMatch.challengerUid}
                opponentName={
                  isChallenger ? boardMatch.opponentName : boardMatch.challengerName
                }
                sending={sendingChat}
                emotionCooldown={emotionCooldown}
                onSendText={handleSendCaroText}
                onSendEmotion={handleSendCaroEmotion}
              />
            </div>
          </div>

          {/* In-Board A1/A2 Question Gate Overlay */}
          {quizGate && quizGate.matchId === boardMatch.matchId && (
            <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1E36] shadow-2xl overflow-hidden"
              >
                <div className="px-4 py-3 bg-gradient-to-r from-[#FF6B00]/15 to-sky-500/15 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-[#FF6B00] text-white text-[11px] font-extrabold shrink-0">
                      CEFR {quizGate.question.levelId}
                    </span>
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      Ô {formatCellCoord(quizGate.cellIndex, quizGate.boardSize)} · {quizGate.question.topicTitle}
                    </span>
                  </div>
                  {quizGate.selectedOptionIndex === null && !quizGate.submitting && (
                    <button
                      type="button"
                      onClick={() => setQuizGate(null)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
                    >
                      Đổi ô
                    </button>
                  )}
                </div>

                <div className="p-4 space-y-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                        {quizGate.question.prompt}
                      </p>
                      {quizGate.question.speakTextEn && (
                        <button
                          type="button"
                          onClick={() => speakEnglish(quizGate.question.speakTextEn!)}
                          title="Nghe phát âm tiếng Anh"
                          className="p-1.5 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300 hover:bg-sky-500/25 shrink-0 cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {quizGate.question.promptViHint && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {quizGate.question.promptViHint}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    {quizGate.question.options.map((opt, oIdx) => {
                      const answered = quizGate.selectedOptionIndex !== null;
                      const isSelected = quizGate.selectedOptionIndex === oIdx;
                      const isCorrectOpt = quizGate.question.correctIndex === oIdx;
                      const letter = ['A', 'B', 'C', 'D'][oIdx];

                      let styleClass =
                        'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-sky-400 hover:bg-sky-50/60 dark:hover:bg-sky-950/30';
                      if (answered) {
                        if (isCorrectOpt) {
                          styleClass =
                            'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 ring-1 ring-emerald-500';
                        } else if (isSelected && !isCorrectOpt) {
                          styleClass =
                            'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200 ring-1 ring-rose-500';
                        } else {
                          styleClass =
                            'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-400';
                        }
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          disabled={answered || quizGate.submitting}
                          onClick={() => handleSelectQuizOption(oIdx)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer disabled:cursor-default ${styleClass}`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-lg bg-white/80 dark:bg-slate-800 border border-slate-300/70 dark:border-slate-600 text-[11px] font-extrabold flex items-center justify-center shrink-0">
                              {letter}
                            </span>
                            <span className="break-words">{opt}</span>
                          </span>
                          {answered && isCorrectOpt && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          )}
                          {answered && isSelected && !isCorrectOpt && (
                            <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {quizGate.selectedOptionIndex !== null && (
                    <div
                      className={`rounded-xl p-3 text-xs space-y-2 border ${
                        quizGate.selectedOptionIndex === quizGate.question.correctIndex
                          ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
                          : 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-100'
                      }`}
                    >
                      <div className="font-extrabold flex items-center justify-between gap-2">
                        <span>
                          {quizGate.selectedOptionIndex === quizGate.question.correctIndex
                            ? `Chính xác! Đang đặt quân ${myMark === '1' ? 'X' : 'O'} vào ô ${formatCellCoord(quizGate.cellIndex, quizGate.boardSize)}...`
                            : 'Chưa đúng rồi! Bạn bị mất lượt này.'}
                        </span>
                        {!quizGate.submitting && (
                          <button
                            type="button"
                            onClick={() => {
                              if (quizAutoSubmitTimerRef.current !== null) {
                                window.clearTimeout(quizAutoSubmitTimerRef.current);
                                quizAutoSubmitTimerRef.current = null;
                              }
                              void commitQuizGateToFirestore(
                                quizGate,
                                quizGate.selectedOptionIndex!
                              );
                            }}
                            className="underline font-extrabold cursor-pointer shrink-0"
                          >
                            Tiếp tục ngay
                          </button>
                        )}
                      </div>
                      <p className="leading-relaxed opacity-90">
                        {quizGate.question.explanationVi}
                      </p>
                    </div>
                  )}

                  {quizGate.selectedOptionIndex === null && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span>
                        Trả lời đúng để đặt quân vào ô {formatCellCoord(quizGate.cellIndex, quizGate.boardSize)}. Trả lời sai sẽ chuyển lượt sang đối thủ.
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  return createPortal(
    <>
      {floatingDockNode}
      {composerModalNode}
      {hubModalNode}
      {boardModalNode}
    </>,
    document.body
  );
}
