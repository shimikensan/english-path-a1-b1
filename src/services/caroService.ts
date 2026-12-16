import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  CARO_CELL_COUNT,
  CARO_EMPTY_BOARD,
  evaluateCaroBoard,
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
  CaroDuelTarget,
  CaroMatchDoc,
  CaroMatchOutcome,
  CaroMatchSource,
  CaroQuizFilter,
} from '../types';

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
    code === 'failed-precondition'
  );
}

async function refreshCaroAuthToken(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  try {
    await user.reload();
  } catch {
    // Ignore network errors during reload
  }
  try {
    await user.getIdToken(true);
    const tokenRes = await user.getIdTokenResult();
    return tokenRes.claims?.email_verified === true;
  } catch {
    return user.emailVerified;
  }
}

async function runCaroMutationWithRetry<T>(
  operationType: OperationType,
  path: string,
  fn: () => Promise<T>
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
  await runCaroMutationWithRetry(OperationType.UPDATE, path, async () => {
    await updateDoc(doc(db, 'caro_matches', cleanId), {
      status: 'active',
      turnUid: match.challengerUid,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function declineCaroChallenge(matchId: string): Promise<void> {
  const cleanId = sanitizeId(matchId);
  const path = `caro_matches/${cleanId}`;
  await runCaroMutationWithRetry(OperationType.UPDATE, path, async () => {
    await updateDoc(doc(db, 'caro_matches', cleanId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  });
}

export async function cancelCaroChallenge(matchId: string): Promise<void> {
  const cleanId = sanitizeId(matchId);
  const path = `caro_matches/${cleanId}`;
  await runCaroMutationWithRetry(OperationType.UPDATE, path, async () => {
    await updateDoc(doc(db, 'caro_matches', cleanId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  });
}

/**
 * Submit a player's A1/A2 quiz outcome for a target cell:
 * - If answeredCorrect === true: places X ('1') or O ('2') at cellIndex, checks 5-in-a-row win or 100-cell draw, passes turn.
 * - If answeredCorrect === false: keeps board unchanged, increments player's wrong count, passes turn to opponent.
 */
export async function submitCaroTurn(params: {
  matchId: string;
  playerUid: string;
  cellIndex: number;
  answeredCorrect: boolean;
  questionSummary: string;
}): Promise<{
  status: 'active' | 'finished';
  outcome: CaroMatchOutcome;
  winnerUid: string;
}> {
  const cleanId = sanitizeId(params.matchId);
  const path = `caro_matches/${cleanId}`;
  const docRef = doc(db, 'caro_matches', cleanId);
  const safeCellIndex = Math.floor(Number(params.cellIndex));

  return runCaroMutationWithRetry(OperationType.UPDATE, path, () =>
    runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) {
        throw new Error('Không tìm thấy ván Cờ Ca Rô.');
      }

      const current = snap.data() as CaroMatchDoc;
      if (current.status !== 'active') {
        throw new Error('Ván Cờ Ca Rô này đã kết thúc.');
      }
      if (current.turnUid !== params.playerUid) {
        throw new Error('Chưa đến lượt của bạn.');
      }

      const isChallenger = params.playerUid === current.challengerUid;
      const isOpponent = params.playerUid === current.opponentUid;
      if (!isChallenger && !isOpponent) {
        throw new Error('Bạn không thuộc ván Cờ Ca Rô này.');
      }

      const nextTurnUid = isChallenger ? current.opponentUid : current.challengerUid;
      const playerMark: '1' | '2' = isChallenger ? '1' : '2';

      const safeBoard =
        typeof current.board === 'string' && /^[012]{100}$/.test(current.board)
          ? current.board
          : CARO_EMPTY_BOARD;

      if (
        !Number.isInteger(safeCellIndex) ||
        safeCellIndex < 0 ||
        safeCellIndex >= CARO_CELL_COUNT ||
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

      if (params.answeredCorrect) {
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
        } else if (evaluation.isFull || nextPlacedCount >= CARO_CELL_COUNT) {
          nextStatus = 'finished';
          nextOutcome = 'draw';
          nextWinnerUid = '';
          nextWinningLine = [];
        }
      }

      const summary = params.questionSummary.trim().slice(0, 240);

      tx.update(docRef, {
        board: nextBoard,
        turnUid: nextTurnUid,
        status: nextStatus,
        outcome: nextOutcome,
        winnerUid: nextWinnerUid,
        winningLine: nextWinningLine,
        moveCount: baseMoveCount + 1,
        placedCount: nextPlacedCount,
        lastMoveByUid: params.playerUid,
        lastMoveIndex: safeCellIndex,
        lastAnsweredCorrect: Boolean(params.answeredCorrect),
        lastQuestionSummary: summary,
        challengerWrongCount:
          baseChallengerWrong + (!params.answeredCorrect && isChallenger ? 1 : 0),
        opponentWrongCount:
          baseOpponentWrong + (!params.answeredCorrect && !isChallenger ? 1 : 0),
        updatedAt: serverTimestamp(),
      });

      return {
        status: nextStatus,
        outcome: nextOutcome,
        winnerUid: nextWinnerUid,
      };
    })
  );
}

export async function surrenderCaroMatch(params: {
  match: CaroMatchDoc;
  playerUid: string;
  playerName: string;
}): Promise<void> {
  const cleanId = sanitizeId(params.match.matchId);
  const path = `caro_matches/${cleanId}`;
  const isChallenger = params.playerUid === params.match.challengerUid;
  const outcome: CaroMatchOutcome = isChallenger ? 'opponent_win' : 'challenger_win';
  const winnerUid = isChallenger ? params.match.opponentUid : params.match.challengerUid;

  await runCaroMutationWithRetry(OperationType.UPDATE, path, async () => {
    await updateDoc(doc(db, 'caro_matches', cleanId), {
      status: 'finished',
      outcome,
      winnerUid,
      lastMoveByUid: params.playerUid,
      lastQuestionSummary: `${sanitizeName(params.playerName)} đã xin đầu hàng.`,
      updatedAt: serverTimestamp(),
    });
  });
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
