import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  CARO_EMPTY_BOARD,
  CARO_MAX_BOARD_SIZE,
  evaluateCaroBoard,
  expandCaroBoardByRing,
  getCaroBoardSize,
  isCaroEdgeCell,
  isValidCaroBoardString,
  remapCaroIndexAfterExpand,
  setCaroBoardCell,
} from '../data/caroQuizBank';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from '../firebase';
import type {
  CaroChatMessageDoc,
  CaroDuelTarget,
  CaroEmotionId,
  CaroMatchDoc,
  CaroMatchOutcome,
  CaroMatchSource,
  CaroQuizFilter,
} from '../types';

export interface CaroEmotionItem {
  id: CaroEmotionId;
  emoji: string;
  labelVi: string;
  captionVi: string;
}

export const CARO_EMOTIONS: readonly CaroEmotionItem[] = [
  { id: 'happy', emoji: '😄', labelVi: 'Vui vẻ', captionVi: 'Vui quá trời!' },
  { id: 'sad', emoji: '😢', labelVi: 'Buồn', captionVi: 'Buồn quá đi mất...' },
  { id: 'angry', emoji: '😡', labelVi: 'Tức giận', captionVi: 'Cay thật sự!' },
  { id: 'laugh', emoji: '😂', labelVi: 'Cười bò', captionVi: 'Hahaha!' },
  { id: 'shock', emoji: '😱', labelVi: 'Bất ngờ', captionVi: 'Nước cờ khó lường!' },
  { id: 'think', emoji: '🤔', labelVi: 'Suy nghĩ', captionVi: 'Để mình tính kỹ đã...' },
  { id: 'clap', emoji: '👏', labelVi: 'Khâm phục', captionVi: 'Nước đi cao thủ quá!' },
  { id: 'love', emoji: '😍', labelVi: 'Tuyệt vời', captionVi: 'Quá đỉnh luôn!' },
] as const;

export const CARO_EMOTION_BY_ID: Record<CaroEmotionId, CaroEmotionItem> = CARO_EMOTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CaroEmotionId, CaroEmotionItem>
);

export const CARO_QUICK_PHRASES: readonly string[] = [
  'Nước hay quá!',
  'Chờ mình chút nha!',
  'Cẩn thận nước này nhé!',
  'Chơi vui quá, GG!',
] as const;

export const CARO_BET_STEP = 20;
export const CARO_MIN_BET = 20;
export const CARO_MAX_BET = 2000;
export const CARO_PRESET_BETS = [20, 40, 60, 100, 200, 500] as const;
export const CARO_WIN_EXP = 30;
export const CARO_LOSS_EXP = 10;
export const CARO_DRAW_EXP = 15;

export function normalizeCaroBetGems(raw: number): number {
  const safe = Number.isFinite(raw) ? Math.floor(raw) : CARO_MIN_BET;
  const snapped = Math.round(safe / CARO_BET_STEP) * CARO_BET_STEP;
  return Math.max(CARO_MIN_BET, Math.min(CARO_MAX_BET, snapped));
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
}

function sanitizeName(raw: string): string {
  const clean = raw.trim().slice(0, 100);
  return clean.length > 0 ? clean : 'Phi công';
}

function buildMatchId(challengerUid: string): string {
  const shortUid = sanitizeId(challengerUid).slice(0, 12) || 'pilot';
  const rand = Math.random().toString(36).slice(2, 8);
  return `caro_${shortUid}_${Date.now()}_${rand}`.slice(0, 80);
}

function isPermissionLikeError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code || '';
  if (code === 'permission-denied' || code === 'unauthenticated') return true;
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return msg.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

function isRecoverableCaroTxError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code || '';
  return (
    code === 'aborted' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'failed-precondition' ||
    code === 'internal' ||
    code === 'unknown'
  );
}

async function getCaroDocPreferServer(docRef: DocumentReference): Promise<CaroMatchDoc | null> {
  try {
    const serverSnap = await getDocFromServer(docRef);
    return serverSnap.exists() ? (serverSnap.data() as CaroMatchDoc) : null;
  } catch {
    try {
      const snap = await getDoc(docRef);
      return snap.exists() ? (snap.data() as CaroMatchDoc) : null;
    } catch {
      return null;
    }
  }
}

interface CaroAuthContextDiag {
  emailVerified: boolean;
  provider: string;
}

async function refreshCaroAuthContext(): Promise<CaroAuthContextDiag> {
  const user = auth.currentUser;
  if (!user) return { emailVerified: false, provider: 'none' };
  try {
    await user.reload();
  } catch {
    // Ignore network errors during reload
  }
  try {
    await user.getIdToken(true);
    const tokenRes = await user.getIdTokenResult();
    const fbClaim = tokenRes.claims?.firebase as { sign_in_provider?: string } | undefined;
    return {
      emailVerified: tokenRes.claims?.email_verified === true,
      provider: fbClaim?.sign_in_provider || user.providerData?.[0]?.providerId || 'unknown',
    };
  } catch {
    return {
      emailVerified: user.emailVerified,
      provider: user.providerData?.[0]?.providerId || 'unknown',
    };
  }
}

async function refreshCaroAuthToken(): Promise<boolean> {
  const ctx = await refreshCaroAuthContext();
  return ctx.emailVerified;
}

async function runCaroMutationWithRetry<T>(
  operationType: OperationType,
  path: string,
  fn: () => Promise<T>,
  onPermissionRejected?: (err: unknown) => Promise<T | null>
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    const permErr = isPermissionLikeError(error);
    const txErr = isRecoverableCaroTxError(error);
    if (permErr || txErr) {
      const tokenVerified = await refreshCaroAuthToken();
      try {
        return await fn();
      } catch (retryErr) {
        if (isPermissionLikeError(retryErr)) {
          if (onPermissionRejected) {
            const recovered = await onPermissionRejected(retryErr);
            if (recovered !== null) {
              return recovered;
            }
          }
          if (!tokenVerified) {
            throw new Error(
              'Phiên đăng nhập chưa cập nhật xác minh email. Vui lòng đăng xuất rồi đăng nhập lại.'
            );
          }
          handleFirestoreError(retryErr, operationType, path);
        }
        if (retryErr instanceof Error && !retryErr.message.toLowerCase().includes('permission')) {
          throw retryErr;
        }
        handleFirestoreError(retryErr, operationType, path);
      }
    }
    if (error instanceof Error && !error.message.toLowerCase().includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, operationType, path);
  }
}

export async function createCaroChallenge(params: {
  challengerUid: string;
  challengerName: string;
  opponentUid: string;
  opponentName: string;
  source: CaroMatchSource;
  betGems: number;
  quizFilter: CaroQuizFilter;
}): Promise<CaroMatchDoc> {
  const challengerUid = sanitizeId(params.challengerUid);
  const opponentUid = sanitizeId(params.opponentUid);
  if (!challengerUid || !opponentUid || challengerUid === opponentUid) {
    throw new Error('Không thể gửi lời gạ Cờ Ca Rô cho chính mình.');
  }

  const betGems = normalizeCaroBetGems(params.betGems);
  const matchId = buildMatchId(challengerUid);
  const createdAtMs = Date.now();
  const path = `caro_matches/${matchId}`;

  const docData: CaroMatchDoc = {
    matchId,
    participants: [challengerUid, opponentUid],
    challengerUid,
    challengerName: sanitizeName(params.challengerName),
    opponentUid,
    opponentName: sanitizeName(params.opponentName),
    source: params.source,
    betGems,
    quizFilter: params.quizFilter,
    board: CARO_EMPTY_BOARD,
    turnUid: challengerUid,
    status: 'pending',
    outcome: '',
    winnerUid: '',
    winningLine: [],
    moveCount: 0,
    placedCount: 0,
    lastMoveByUid: '',
    lastMoveIndex: -1,
    lastAnsweredCorrect: false,
    lastQuestionSummary: '',
    challengerWrongCount: 0,
    opponentWrongCount: 0,
    challengerSettled: false,
    opponentSettled: false,
    createdAtMs,
  };

  await runCaroMutationWithRetry(OperationType.CREATE, path, async () => {
    await setDoc(doc(db, 'caro_matches', matchId), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  return docData;
}

export async function acceptCaroChallenge(match: CaroMatchDoc): Promise<void> {
  const cleanId = sanitizeId(match.matchId);
  const path = `caro_matches/${cleanId}`;
  const docRef = doc(db, 'caro_matches', cleanId);

  await runCaroMutationWithRetry(
    OperationType.UPDATE,
    path,
    async () => {
      await updateDoc(docRef, {
        status: 'active',
        turnUid: match.challengerUid,
        updatedAt: serverTimestamp(),
      });
    },
    async () => {
      const latest = await getCaroDocPreferServer(docRef);
      if (latest?.status === 'active') {
        return undefined;
      }
      if (latest?.status === 'cancelled') {
        throw new Error('Người thách đấu vừa hủy kèo Cờ Ca Rô này.');
      }
      if (latest?.status === 'declined' || latest?.status === 'finished') {
        throw new Error('Kèo Cờ Ca Rô này không còn ở trạng thái chờ.');
      }
      return null;
    }
  );
}

export async function declineCaroChallenge(matchId: string): Promise<void> {
  const cleanId = sanitizeId(matchId);
  const path = `caro_matches/${cleanId}`;
  const docRef = doc(db, 'caro_matches', cleanId);

  await runCaroMutationWithRetry(
    OperationType.UPDATE,
    path,
    async () => {
      await updateDoc(docRef, {
        status: 'declined',
        updatedAt: serverTimestamp(),
      });
    },
    async () => {
      const latest = await getCaroDocPreferServer(docRef);
      if (latest && latest.status !== 'pending') {
        return undefined;
      }
      return null;
    }
  );
}

export async function cancelCaroChallenge(matchId: string): Promise<void> {
  const cleanId = sanitizeId(matchId);
  const path = `caro_matches/${cleanId}`;
  const docRef = doc(db, 'caro_matches', cleanId);

  await runCaroMutationWithRetry(
    OperationType.UPDATE,
    path,
    async () => {
      await updateDoc(docRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    },
    async () => {
      const latest = await getCaroDocPreferServer(docRef);
      if (latest?.status === 'cancelled') {
        return undefined;
      }
      if (latest?.status === 'active') {
        throw new Error('Đối thủ vừa nhận kèo rồi — hãy vào bàn đấu nhé!');
      }
      if (latest && latest.status !== 'pending') {
        return undefined;
      }
      return null;
    }
  );
}

interface CaroTurnPatch {
  board?: string;
  turnUid: string;
  status?: 'active' | 'finished';
  outcome?: CaroMatchOutcome;
  winnerUid?: string;
  winningLine?: number[];
  moveCount: number;
  placedCount?: number;
  lastMoveByUid: string;
  lastMoveIndex: number;
  lastAnsweredCorrect: boolean;
  lastQuestionSummary: string;
  challengerWrongCount?: number;
  opponentWrongCount?: number;
  updatedAt: ReturnType<typeof serverTimestamp>;
}

interface CaroTurnPlan {
  patch: CaroTurnPatch;
  result: {
    status: 'active' | 'finished';
    outcome: CaroMatchOutcome;
    winnerUid: string;
  };
}

function buildCaroTurnPlan(
  current: CaroMatchDoc,
  playerUid: string,
  rawCellIndex: number,
  answeredCorrect: boolean,
  questionSummary: string,
  expectedBoardSize?: number
): CaroTurnPlan {
  if (current.status !== 'active') {
    throw new Error('Ván Cờ Ca Rô này đã kết thúc.');
  }
  if (current.turnUid !== playerUid) {
    throw new Error('Chưa đến lượt của bạn hoặc lượt đi vừa cập nhật.');
  }

  const isChallenger = playerUid === current.challengerUid;
  const isOpponent = playerUid === current.opponentUid;
  if (!isChallenger && !isOpponent) {
    throw new Error('Bạn không thuộc ván Cờ Ca Rô này.');
  }

  const nextTurnUid = isChallenger ? current.opponentUid : current.challengerUid;
  const playerMark: '1' | '2' = isChallenger ? '1' : '2';

  const safeBoard = isValidCaroBoardString(current.board)
    ? current.board
    : CARO_EMPTY_BOARD;
  const currentBoardSize = getCaroBoardSize(safeBoard);

  // If the board expanded while the player was answering the question, preserve the exact cell
  let safeCellIndex = rawCellIndex;
  if (
    expectedBoardSize &&
    Number.isInteger(expectedBoardSize) &&
    currentBoardSize > expectedBoardSize &&
    (currentBoardSize - expectedBoardSize) % 2 === 0
  ) {
    const ringPad = (currentBoardSize - expectedBoardSize) / 2;
    safeCellIndex = remapCaroIndexAfterExpand(rawCellIndex, expectedBoardSize, ringPad);
  }

  if (
    !Number.isInteger(safeCellIndex) ||
    safeCellIndex < 0 ||
    safeCellIndex >= safeBoard.length ||
    safeBoard[safeCellIndex] !== '0'
  ) {
    throw new Error('Ô cờ này đã được đánh hoặc không hợp lệ.');
  }

  const baseMoveCount = Math.max(0, Math.floor(Number(current.moveCount ?? 0) || 0));
  const basePlacedCount = Math.max(0, Math.floor(Number(current.placedCount ?? 0) || 0));
  const baseChallengerWrong = Math.max(
    0,
    Math.floor(Number(current.challengerWrongCount ?? 0) || 0)
  );
  const baseOpponentWrong = Math.max(
    0,
    Math.floor(Number(current.opponentWrongCount ?? 0) || 0)
  );

  let nextBoard = safeBoard;
  let nextPlacedCount = basePlacedCount;
  let nextStatus: 'active' | 'finished' = 'active';
  let nextOutcome: CaroMatchOutcome = '';
  let nextWinnerUid = '';
  let nextWinningLine: number[] = [];
  let finalMoveIndex = safeCellIndex;
  let expandedToSize: number | null = null;

  if (answeredCorrect) {
    nextBoard = setCaroBoardCell(safeBoard, safeCellIndex, playerMark);
    nextPlacedCount += 1;

    const evaluation = evaluateCaroBoard(nextBoard);
    if (evaluation.winnerMark === '1') {
      nextStatus = 'finished';
      nextOutcome = 'challenger_win';
      nextWinnerUid = current.challengerUid;
      nextWinningLine = evaluation.winningLine;
    } else if (evaluation.winnerMark === '2') {
      nextStatus = 'finished';
      nextOutcome = 'opponent_win';
      nextWinnerUid = current.opponentUid;
      nextWinningLine = evaluation.winningLine;
    } else if (
      currentBoardSize < CARO_MAX_BOARD_SIZE &&
      (isCaroEdgeCell(safeCellIndex, currentBoardSize) ||
        evaluation.isFull ||
        nextPlacedCount >= nextBoard.length)
    ) {
      // Automatically expand the board by 1 ring on all 4 sides when playing on an outer edge
      const expanded = expandCaroBoardByRing(nextBoard);
      if (expanded.expanded) {
        nextBoard = expanded.board;
        finalMoveIndex = remapCaroIndexAfterExpand(safeCellIndex, currentBoardSize, 1);
        expandedToSize = expanded.newSize;
      }
    } else if (evaluation.isFull || nextPlacedCount >= nextBoard.length) {
      nextStatus = 'finished';
      nextOutcome = 'draw';
      nextWinnerUid = '';
      nextWinningLine = [];
    }
  }

  const baseSummary = questionSummary.trim();
  const summary = (
    expandedToSize
      ? `${baseSummary} (Tự mở rộng bàn ${expandedToSize}×${expandedToSize})`
      : baseSummary
  ).slice(0, 220);

  const patch: CaroTurnPatch = {
    turnUid: nextTurnUid,
    moveCount: baseMoveCount + 1,
    lastMoveByUid: playerUid,
    lastMoveIndex: finalMoveIndex,
    lastAnsweredCorrect: Boolean(answeredCorrect),
    lastQuestionSummary: summary,
    updatedAt: serverTimestamp(),
  };

  if (answeredCorrect) {
    patch.board = nextBoard;
    patch.placedCount = nextPlacedCount;
    if (nextStatus === 'finished') {
      patch.status = nextStatus;
      patch.outcome = nextOutcome;
      patch.winnerUid = nextWinnerUid;
      patch.winningLine = nextWinningLine;
    }
  } else if (isChallenger) {
    patch.challengerWrongCount = baseChallengerWrong + 1;
  } else {
    patch.opponentWrongCount = baseOpponentWrong + 1;
  }

  return {
    patch,
    result: {
      status: nextStatus,
      outcome: nextOutcome,
      winnerUid: nextWinnerUid,
    },
  };
}

/**
 * Submit a player's A1/A2 quiz outcome for a target cell:
 * - Tier 1: Atomic Firestore transaction (`runTransaction`).
 * - Tier 2: Fresh server snapshot (`getDocFromServer`) + direct `updateDoc` fallback
 *   when `runTransaction` hits mobile/WebView permission or precondition quirks
 *   (still atomically protected by Firestore Rules `turnUid` + `moveCount + 1`).
 */
export async function submitCaroTurn(params: {
  matchId: string;
  playerUid: string;
  cellIndex: number;
  answeredCorrect: boolean;
  questionSummary: string;
  expectedBoardSize?: number;
}): Promise<{
  status: 'active' | 'finished';
  outcome: CaroMatchOutcome;
  winnerUid: string;
}> {
  const cleanId = sanitizeId(params.matchId);
  const path = `caro_matches/${cleanId}`;
  const docRef = doc(db, 'caro_matches', cleanId);
  const safeCellIndex = Math.floor(Number(params.cellIndex));

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại rồi tiếp tục ván Cờ Ca Rô.');
  }
  const activeUid = currentUser.uid;
  if (params.playerUid && params.playerUid !== activeUid) {
    throw new Error('Tài khoản đang đăng nhập không khớp với người chơi trong ván cờ.');
  }

  const runTx = () =>
    runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) {
        throw new Error('Không tìm thấy ván Cờ Ca Rô.');
      }
      const current = snap.data() as CaroMatchDoc;
      const plan = buildCaroTurnPlan(
        current,
        activeUid,
        safeCellIndex,
        params.answeredCorrect,
        params.questionSummary,
        params.expectedBoardSize
      );
      tx.update(docRef, plan.patch);
      return plan.result;
    });

  const runDirectUpdateFallback = async () => {
    const fresh = await getCaroDocPreferServer(docRef);
    if (!fresh) {
      throw new Error('Không tìm thấy ván Cờ Ca Rô.');
    }
    const plan = buildCaroTurnPlan(
      fresh,
      activeUid,
      safeCellIndex,
      params.answeredCorrect,
      params.questionSummary,
      params.expectedBoardSize
    );
    await updateDoc(docRef, plan.patch);
    return plan.result;
  };

  try {
    return await runTx();
  } catch (primaryErr) {
    if (isFirestoreQuotaError(primaryErr)) {
      throw primaryErr;
    }

    const permOrTxErr =
      isPermissionLikeError(primaryErr) || isRecoverableCaroTxError(primaryErr);

    if (!permOrTxErr) {
      if (primaryErr instanceof Error && !primaryErr.message.trim().startsWith('{')) {
        throw primaryErr;
      }
      handleFirestoreError(primaryErr, OperationType.UPDATE, path);
    }

    const authDiag = await refreshCaroAuthContext();

    // Tier 2: Direct server-backed updateDoc fallback (rules enforce turnUid & moveCount + 1 atomically)
    try {
      return await runDirectUpdateFallback();
    } catch (fallbackErr) {
      if (isFirestoreQuotaError(fallbackErr)) {
        throw fallbackErr;
      }
      if (
        fallbackErr instanceof Error &&
        !isPermissionLikeError(fallbackErr) &&
        !fallbackErr.message.trim().startsWith('{')
      ) {
        throw fallbackErr;
      }

      if (!authDiag.emailVerified) {
        throw new Error(
          'Phiên đăng nhập chưa cập nhật xác minh email. Vui lòng đăng xuất rồi đăng nhập lại.'
        );
      }

      let diagRevoked = 'unknown';
      try {
        const revSnap = await getDocFromServer(doc(db, 'revoked_users', activeUid));
        diagRevoked = String(revSnap.exists());
      } catch (revErr) {
        diagRevoked = `err:${(revErr as { code?: string } | null)?.code || 'unknown'}`;
      }
      if (diagRevoked === 'true') {
        throw new Error('Tài khoản này đã bị thu hồi quyền truy cập bởi quản trị viên.');
      }

      let latest: CaroMatchDoc | null = null;
      let diagServerFetch = 'ok';
      try {
        const serverSnap = await getDocFromServer(docRef);
        latest = serverSnap.exists() ? (serverSnap.data() as CaroMatchDoc) : null;
        if (!latest) diagServerFetch = 'missing';
      } catch (srvErr) {
        diagServerFetch = `err:${(srvErr as { code?: string } | null)?.code || 'unknown'}`;
        latest = await getCaroDocPreferServer(docRef);
      }

      if (latest) {
        if (latest.status !== 'active') {
          throw new Error('Ván Cờ Ca Rô này vừa kết thúc.');
        }
        if (latest.turnUid !== activeUid) {
          throw new Error('Lượt đi vừa chuyển sang đối thủ.');
        }
        if (latest.board?.[safeCellIndex] !== '0') {
          throw new Error('Ô cờ này vừa được đánh rồi.');
        }
      }

      const errCode =
        (fallbackErr as { code?: string } | null)?.code ||
        (primaryErr as { code?: string } | null)?.code ||
        'permission-denied';
      const diagTurnMatch = latest ? latest.turnUid === activeUid : 'na';
      const diagMove = latest ? latest.moveCount : -1;
      const diagKeys = latest ? Object.keys(latest).length : -1;
      const diagBoardLen = typeof latest?.board === 'string' ? latest.board.length : -1;
      const diagParticipant = latest ? latest.participants.includes(activeUid) : 'na';

      console.error('Caro submitCaroTurn failed after tx + fallback:', {
        matchId: cleanId,
        activeUid,
        errCode,
        authDiag,
        diagRevoked,
        diagServerFetch,
        diagTurnMatch,
        diagMove,
        diagKeys,
        diagBoardLen,
        diagParticipant,
        primaryErr,
        fallbackErr,
      });

      throw new Error(
        'Không thể lưu nước đi Cờ Ca Rô lúc này. Vui lòng tải lại trang hoặc đăng nhập lại rồi thử lại.'
      );
    }
  }
}

/**
 * Manually expand an active Caro board by +1 empty ring on all 4 sides (N x N -> (N+2) x (N+2), max 24x24).
 */
export async function expandCaroBoard(params: {
  matchId: string;
  playerName: string;
}): Promise<{ newSize: number }> {
  const cleanId = sanitizeId(params.matchId);
  const path = `caro_matches/${cleanId}`;
  const docRef = doc(db, 'caro_matches', cleanId);
  const actorName = sanitizeName(params.playerName);

  return runCaroMutationWithRetry(OperationType.UPDATE, path, async () => {
    const fresh = await getCaroDocPreferServer(docRef);
    if (!fresh) {
      throw new Error('Không tìm thấy ván Cờ Ca Rô.');
    }
    if (fresh.status !== 'active') {
      throw new Error('Ván Cờ Ca Rô này đã kết thúc.');
    }
    const safeBoard = isValidCaroBoardString(fresh.board)
      ? fresh.board
      : CARO_EMPTY_BOARD;
    const oldSize = getCaroBoardSize(safeBoard);
    if (oldSize >= CARO_MAX_BOARD_SIZE) {
      throw new Error(`Bàn cờ đã đạt kích thước tối đa ${CARO_MAX_BOARD_SIZE}×${CARO_MAX_BOARD_SIZE}.`);
    }

    const expanded = expandCaroBoardByRing(safeBoard);
    if (!expanded.expanded) {
      return { newSize: oldSize };
    }

    const remappedLastIndex =
      typeof fresh.lastMoveIndex === 'number' && fresh.lastMoveIndex >= 0
        ? remapCaroIndexAfterExpand(fresh.lastMoveIndex, oldSize, 1)
        : -1;

    await updateDoc(docRef, {
      board: expanded.board,
      lastMoveIndex: remappedLastIndex,
      lastQuestionSummary: `${actorName} đã mở rộng bàn cờ lên ${expanded.newSize}×${expanded.newSize}.`.slice(
        0,
        220
      ),
      updatedAt: serverTimestamp(),
    });

    return { newSize: expanded.newSize };
  });
}

export async function surrenderCaroMatch(params: {
  match: CaroMatchDoc;
  playerUid: string;
  playerName: string;
}): Promise<void> {
  const cleanId = sanitizeId(params.match.matchId);
  const path = `caro_matches/${cleanId}`;
  const docRef = doc(db, 'caro_matches', cleanId);
  const activeUid = auth.currentUser?.uid || params.playerUid;
  const isChallenger = activeUid === params.match.challengerUid;
  const outcome: CaroMatchOutcome = isChallenger ? 'opponent_win' : 'challenger_win';
  const winnerUid = isChallenger ? params.match.opponentUid : params.match.challengerUid;

  await runCaroMutationWithRetry(
    OperationType.UPDATE,
    path,
    async () => {
      await updateDoc(docRef, {
        status: 'finished',
        outcome,
        winnerUid,
        lastMoveByUid: activeUid,
        lastQuestionSummary: `${sanitizeName(params.playerName)} đã xin đầu hàng.`,
        updatedAt: serverTimestamp(),
      });
    },
    async () => {
      const latest = await getCaroDocPreferServer(docRef);
      if (latest?.status === 'finished') {
        return undefined;
      }
      return null;
    }
  );
}

export async function markCaroMatchSettled(
  matchId: string,
  role: 'challenger' | 'opponent'
): Promise<void> {
  const cleanId = sanitizeId(matchId);
  try {
    await updateDoc(doc(db, 'caro_matches', cleanId), {
      ...(role === 'challenger' ? { challengerSettled: true } : { opponentSettled: true }),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal; localStorage idempotency protects ledger
  }
}

export function subscribeMyCaroMatches(
  uid: string,
  onData: (matches: CaroMatchDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'caro_matches'), where('participants', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: CaroMatchDoc[] = snap.docs.map((d) => d.data() as CaroMatchDoc);
      list.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, 'caro_matches');
      }
    }
  );
}

// --- Real-Time In-Match Direct Chat & Live Emotion Reactions ---

export async function sendCaroChatMessage(params: {
  matchId: string;
  senderUid: string;
  senderName: string;
  kind: 'text' | 'emotion';
  text?: string;
  emotionId?: '' | CaroEmotionId;
}): Promise<CaroChatMessageDoc> {
  const cleanMatchId = sanitizeId(params.matchId);
  const activeUid = sanitizeId(auth.currentUser?.uid || params.senderUid);
  if (!cleanMatchId || !activeUid) {
    throw new Error('Không thể gửi tin nhắn trong ván cờ lúc này.');
  }

  const emotionId: '' | CaroEmotionId =
    params.kind === 'emotion' && params.emotionId ? params.emotionId : '';
  const rawText = (params.text ?? '').trim().slice(0, 240);
  const text =
    params.kind === 'emotion'
      ? rawText || (emotionId ? CARO_EMOTION_BY_ID[emotionId]?.captionVi || '' : '')
      : rawText;

  if (params.kind === 'text' && text.length === 0) {
    throw new Error('Vui lòng nhập nội dung tin nhắn.');
  }
  if (params.kind === 'emotion' && !emotionId) {
    throw new Error('Biểu tượng cảm xúc không hợp lệ.');
  }

  const rand = Math.random().toString(36).slice(2, 7);
  const messageId = `cmsg_${Date.now()}_${rand}`.slice(0, 80);
  const createdAtMs = Date.now();
  const path = `caro_matches/${cleanMatchId}/messages/${messageId}`;

  const docData: CaroChatMessageDoc = {
    messageId,
    matchId: cleanMatchId,
    senderUid: activeUid,
    senderName: sanitizeName(params.senderName),
    kind: params.kind,
    text,
    emotionId,
    createdAtMs,
  };

  await runCaroMutationWithRetry(OperationType.CREATE, path, async () => {
    await setDoc(doc(db, 'caro_matches', cleanMatchId, 'messages', messageId), {
      ...docData,
      createdAt: serverTimestamp(),
    });
  });

  return docData;
}

export function subscribeCaroChatMessages(
  matchId: string,
  onData: (messages: CaroChatMessageDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const cleanMatchId = sanitizeId(matchId);
  if (!cleanMatchId) {
    onData([]);
    return () => undefined;
  }
  const q = query(
    collection(db, 'caro_matches', cleanMatchId, 'messages'),
    orderBy('createdAtMs', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CaroChatMessageDoc[] = snap.docs
        .map((d) => d.data() as CaroChatMessageDoc)
        .reverse();
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      }
    }
  );
}

// --- Lightweight UI Event Bus so Leaderboard, Club, Header & Games open Caro cleanly ---

const CARO_COMPOSER_EVENT = 'pilot:open-caro-composer';
const CARO_HUB_EVENT = 'pilot:open-caro-hub';
const CARO_INCOMING_COUNT_EVENT = 'pilot:caro-incoming-count';

let latestCaroAttentionCount = 0;

export function getCaroIncomingPendingCount(): number {
  return latestCaroAttentionCount;
}

export function publishCaroIncomingPendingCount(count: number): void {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  if (safeCount === latestCaroAttentionCount) return;
  latestCaroAttentionCount = safeCount;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<number>(CARO_INCOMING_COUNT_EVENT, { detail: safeCount })
  );
}

export function subscribeCaroIncomingPendingCount(
  listener: (count: number) => void
): () => void {
  listener(latestCaroAttentionCount);
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<number>;
    const count =
      typeof custom.detail === 'number' && Number.isFinite(custom.detail)
        ? Math.max(0, Math.floor(custom.detail))
        : latestCaroAttentionCount;
    listener(count);
  };
  window.addEventListener(CARO_INCOMING_COUNT_EVENT, handler);
  return () => window.removeEventListener(CARO_INCOMING_COUNT_EVENT, handler);
}

export function openCaroChallengeComposer(target: CaroDuelTarget): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<CaroDuelTarget>(CARO_COMPOSER_EVENT, { detail: target }));
}

export function subscribeCaroComposerOpen(listener: (target: CaroDuelTarget) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<CaroDuelTarget>;
    if (custom.detail?.opponentUid) {
      listener(custom.detail);
    }
  };
  window.addEventListener(CARO_COMPOSER_EVENT, handler);
  return () => window.removeEventListener(CARO_COMPOSER_EVENT, handler);
}

export function openCaroDuelHub(tab?: 'incoming' | 'active' | 'history'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<{ tab?: 'incoming' | 'active' | 'history' }>(CARO_HUB_EVENT, {
    detail: { tab },
  }));
}

export function subscribeCaroDuelHubOpen(
  listener: (tab?: 'incoming' | 'active' | 'history') => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ tab?: 'incoming' | 'active' | 'history' }>;
    listener(custom.detail?.tab);
  };
  window.addEventListener(CARO_HUB_EVENT, handler);
  return () => window.removeEventListener(CARO_HUB_EVENT, handler);
}
