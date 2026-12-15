import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  RpsChallengeDoc,
  RpsChallengeOutcome,
  RpsChallengeSource,
  RpsDuelTarget,
  RpsMove,
} from '../types';

export const RPS_BET_STEP = 20;
export const RPS_MIN_BET = 20;
export const RPS_MAX_BET = 2000;
export const RPS_PRESET_BETS = [20, 40, 60, 100, 200, 500] as const;
export const RPS_WIN_EXP = 10;
export const RPS_LOSS_EXP = 5;

export interface RpsMoveMeta {
  id: RpsMove;
  labelVi: string;
  labelEn: string;
  emoji: string;
  beatsLabelVi: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

export const RPS_MOVES: readonly RpsMoveMeta[] = [
  {
    id: 'rock',
    labelVi: 'Búa',
    labelEn: 'Rock',
    emoji: '✊',
    beatsLabelVi: 'Thắng Kéo',
    accentBg: 'from-amber-500/20 to-orange-600/20',
    accentBorder: 'border-amber-400/70',
    accentText: 'text-amber-300',
  },
  {
    id: 'paper',
    labelVi: 'Giấy',
    labelEn: 'Paper',
    emoji: '✋',
    beatsLabelVi: 'Thắng Búa',
    accentBg: 'from-sky-500/20 to-blue-600/20',
    accentBorder: 'border-sky-400/70',
    accentText: 'text-sky-300',
  },
  {
    id: 'scissors',
    labelVi: 'Kéo',
    labelEn: 'Scissors',
    emoji: '✌️',
    beatsLabelVi: 'Thắng Giấy',
    accentBg: 'from-emerald-500/20 to-teal-600/20',
    accentBorder: 'border-emerald-400/70',
    accentText: 'text-emerald-300',
  },
] as const;

export function getRpsMoveMeta(move: RpsMove | '' | undefined): RpsMoveMeta | null {
  if (!move) return null;
  return RPS_MOVES.find((m) => m.id === move) ?? null;
}

/**
 * Clamp and snap any numeric bet to a valid multiple of 20 Gems in [20, 2000].
 */
export function normalizeRpsBetGems(raw: number): number {
  const safe = Number.isFinite(raw) ? Math.floor(raw) : RPS_MIN_BET;
  const snapped = Math.round(safe / RPS_BET_STEP) * RPS_BET_STEP;
  return Math.max(RPS_MIN_BET, Math.min(RPS_MAX_BET, snapped));
}

/**
 * Deterministic Rock-Paper-Scissors referee matching Firestore Security Rules verbatim.
 */
export function resolveRpsOutcome(
  challengerMove: RpsMove,
  opponentMove: RpsMove,
  challengerUid: string,
  opponentUid: string
): { outcome: Exclude<RpsChallengeOutcome, ''>; winnerUid: string } {
  if (challengerMove === opponentMove) {
    return { outcome: 'draw', winnerUid: '' };
  }
  const challengerWins =
    (challengerMove === 'rock' && opponentMove === 'scissors') ||
    (challengerMove === 'paper' && opponentMove === 'rock') ||
    (challengerMove === 'scissors' && opponentMove === 'paper');
  if (challengerWins) {
    return { outcome: 'challenger_win', winnerUid: challengerUid };
  }
  return { outcome: 'opponent_win', winnerUid: opponentUid };
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
}

function sanitizeName(raw: string): string {
  const clean = raw.trim().slice(0, 100);
  return clean.length > 0 ? clean : 'Phi công';
}

function buildChallengeId(challengerUid: string): string {
  const shortUid = sanitizeId(challengerUid).slice(0, 12) || 'pilot';
  const rand = Math.random().toString(36).slice(2, 8);
  return `rps_${shortUid}_${Date.now()}_${rand}`.slice(0, 80);
}

/**
 * Create a new pending Rock-Paper-Scissors challenge in Firestore.
 * The challenger's move is stored securely and hidden from the opponent in the UI until accepted.
 */
export async function createRpsChallenge(params: {
  challengerUid: string;
  challengerName: string;
  opponentUid: string;
  opponentName: string;
  source: RpsChallengeSource;
  betGems: number;
  challengerMove: RpsMove;
}): Promise<RpsChallengeDoc> {
  const challengerUid = sanitizeId(params.challengerUid);
  const opponentUid = sanitizeId(params.opponentUid);
  if (!challengerUid || !opponentUid || challengerUid === opponentUid) {
    throw new Error('Không thể gửi lời gạ Oẳn Tù Tì cho chính mình.');
  }

  const betGems = normalizeRpsBetGems(params.betGems);
  const challengeId = buildChallengeId(challengerUid);
  const createdAtMs = Date.now();
  const path = `rps_challenges/${challengeId}`;

  const docData: RpsChallengeDoc = {
    challengeId,
    participants: [challengerUid, opponentUid],
    challengerUid,
    challengerName: sanitizeName(params.challengerName),
    opponentUid,
    opponentName: sanitizeName(params.opponentName),
    source: params.source,
    betGems,
    challengerMove: params.challengerMove,
    opponentMove: '',
    status: 'pending',
    outcome: '',
    winnerUid: '',
    challengerSettled: false,
    opponentSettled: false,
    createdAtMs,
  };

  try {
    await setDoc(doc(db, 'rps_challenges', challengeId), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Opponent accepts a pending challenge, submits their move (Búa / Giấy / Kéo),
 * and resolves the match atomically (validated by Firestore Rules referee).
 */
export async function acceptAndResolveRpsChallenge(
  challenge: RpsChallengeDoc,
  opponentMove: RpsMove,
  opponentSettled = false
): Promise<{ outcome: Exclude<RpsChallengeOutcome, ''>; winnerUid: string }> {
  const path = `rps_challenges/${challenge.challengeId}`;
  const { outcome, winnerUid } = resolveRpsOutcome(
    challenge.challengerMove,
    opponentMove,
    challenge.challengerUid,
    challenge.opponentUid
  );

  try {
    await updateDoc(doc(db, 'rps_challenges', challenge.challengeId), {
      opponentMove,
      status: 'resolved',
      outcome,
      winnerUid,
      opponentSettled,
      updatedAt: serverTimestamp(),
    });
    return { outcome, winnerUid };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function declineRpsChallenge(challengeId: string): Promise<void> {
  const cleanId = sanitizeId(challengeId);
  const path = `rps_challenges/${cleanId}`;
  try {
    await updateDoc(doc(db, 'rps_challenges', cleanId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelRpsChallenge(challengeId: string): Promise<void> {
  const cleanId = sanitizeId(challengeId);
  const path = `rps_challenges/${cleanId}`;
  try {
    await updateDoc(doc(db, 'rps_challenges', cleanId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markRpsChallengeSettled(
  challengeId: string,
  role: 'challenger' | 'opponent'
): Promise<void> {
  const cleanId = sanitizeId(challengeId);
  const path = `rps_challenges/${cleanId}`;
  try {
    await updateDoc(doc(db, 'rps_challenges', cleanId), {
      ...(role === 'challenger' ? { challengerSettled: true } : { opponentSettled: true }),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if already marked settled or offline; localStorage idempotency protects ledger
  }
}

/**
 * Subscribe in real time to all RPS challenges involving the signed-in user.
 * Uses a single-field array-contains filter (zero composite index required) and sorts client-side.
 */
export function subscribeMyRpsChallenges(
  uid: string,
  onData: (challenges: RpsChallengeDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'rps_challenges'), where('participants', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: RpsChallengeDoc[] = snap.docs.map((d) => d.data() as RpsChallengeDoc);
      list.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, 'rps_challenges');
      }
    }
  );
}

// --- Lightweight UI Event Bus so Leaderboard & 3D Club open the RPS Composer cleanly ---

const RPS_COMPOSER_EVENT = 'pilot:open-rps-composer';
const RPS_HUB_EVENT = 'pilot:open-rps-hub';
const RPS_CHALLENGE_SENT_EVENT = 'pilot:rps-challenge-sent';
const RPS_INCOMING_COUNT_EVENT = 'pilot:rps-incoming-count';

let latestRpsIncomingPendingCount = 0;

export function getRpsIncomingPendingCount(): number {
  return latestRpsIncomingPendingCount;
}

export function publishRpsIncomingPendingCount(count: number): void {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  if (safeCount === latestRpsIncomingPendingCount) return;
  latestRpsIncomingPendingCount = safeCount;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<number>(RPS_INCOMING_COUNT_EVENT, { detail: safeCount })
  );
}

export function subscribeRpsIncomingPendingCount(
  listener: (count: number) => void
): () => void {
  listener(latestRpsIncomingPendingCount);
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<number>;
    const count =
      typeof custom.detail === 'number' && Number.isFinite(custom.detail)
        ? Math.max(0, Math.floor(custom.detail))
        : latestRpsIncomingPendingCount;
    listener(count);
  };
  window.addEventListener(RPS_INCOMING_COUNT_EVENT, handler);
  return () => window.removeEventListener(RPS_INCOMING_COUNT_EVENT, handler);
}

export function openRpsChallengeComposer(target: RpsDuelTarget): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<RpsDuelTarget>(RPS_COMPOSER_EVENT, { detail: target }));
}

export function subscribeRpsComposerOpen(listener: (target: RpsDuelTarget) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<RpsDuelTarget>;
    if (custom.detail?.opponentUid) {
      listener(custom.detail);
    }
  };
  window.addEventListener(RPS_COMPOSER_EVENT, handler);
  return () => window.removeEventListener(RPS_COMPOSER_EVENT, handler);
}

export function openRpsDuelHub(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(RPS_HUB_EVENT));
}

export function subscribeRpsDuelHubOpen(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(RPS_HUB_EVENT, listener);
  return () => window.removeEventListener(RPS_HUB_EVENT, listener);
}

export function notifyRpsChallengeSent(challenge: RpsChallengeDoc): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<RpsChallengeDoc>(RPS_CHALLENGE_SENT_EVENT, { detail: challenge }));
}

export function subscribeRpsChallengeSent(listener: (challenge: RpsChallengeDoc) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => {
    const custom = event as CustomEvent<RpsChallengeDoc>;
    if (custom.detail?.challengeId) {
      listener(custom.detail);
    }
  };
  window.addEventListener(RPS_CHALLENGE_SENT_EVENT, handler);
  return () => window.removeEventListener(RPS_CHALLENGE_SENT_EVENT, handler);
}
