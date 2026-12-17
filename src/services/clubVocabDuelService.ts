import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import { LESSONS_A1 } from '../data/lessonsA1';
import { LESSONS_A2 } from '../data/lessonsA2';
import { LESSONS_B1 } from '../data/lessonsB1';
import { LESSONS_B2 } from '../data/lessonsB2';
import { LESSONS_C1 } from '../data/lessonsC1';
import type {
  ClubVocabDuelDoc,
  ClubVocabDuelLevel,
  ClubVocabDuelQuestion,
  LessonDoc,
  VocabularyItem,
} from '../types';

export const CLUB_DUEL_STAKE_OPTIONS = [50, 100, 200, 500, 1000, 2000] as const;

export const CLUB_DUEL_LEVEL_OPTIONS: readonly {
  id: ClubVocabDuelLevel;
  label: string;
  desc: string;
}[] = [
  { id: 'A1', label: 'A1 · Căn bản', desc: 'Từ vựng nền tảng giao tiếp' },
  { id: 'A2', label: 'A2 · Sơ cấp', desc: 'Từ vựng đời sống & du lịch' },
  { id: 'B1', label: 'B1 · Trung cấp', desc: 'Từ vựng công sở & TOEIC' },
  { id: 'B2', label: 'B2 · Trung cao', desc: 'Từ vựng học thuật & kinh doanh' },
  { id: 'C1', label: 'C1 · Cao cấp', desc: 'Từ vựng chuyên sâu IELTS/C1' },
  { id: 'MIX', label: 'Tổng hợp A1–C1', desc: 'Trộn ngẫu nhiên mọi trình độ' },
] as const;

export const CLUB_DUEL_TARGET_OPTIONS = [8, 10, 12] as const;
export const CLUB_DUEL_DURATION_OPTIONS = [60, 90, 120] as const;

export const CLUB_DUEL_COUNTDOWN_MS = 4000;
export const CLUB_DUEL_WIN_EXP = 45;
export const CLUB_DUEL_DRAW_EXP = 20;
export const CLUB_DUEL_LOSS_EXP = 12;

interface TaggedVocab {
  word: string;
  ipa: string;
  meaningVi: string;
  levelId: string;
}

const LESSONS_BY_LEVEL: Record<'A1' | 'A2' | 'B1' | 'B2' | 'C1', readonly LessonDoc[]> = {
  A1: LESSONS_A1,
  A2: LESSONS_A2,
  B1: LESSONS_B1,
  B2: LESSONS_B2,
  C1: LESSONS_C1,
};

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function extractVocabForLevels(levels: readonly ('A1' | 'A2' | 'B1' | 'B2' | 'C1')[]): TaggedVocab[] {
  const seen = new Set<string>();
  const out: TaggedVocab[] = [];
  for (const levelId of levels) {
    const lessons = LESSONS_BY_LEVEL[levelId] || [];
    for (const lesson of lessons) {
      for (const item of lesson.vocabulary as readonly VocabularyItem[]) {
        const word = (item.word || '').trim();
        const meaningVi = (item.meaningVi || '').trim();
        if (!word || !meaningVi || word.length > 40 || meaningVi.length > 72) continue;
        const key = normalizeText(word);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          word,
          ipa: (item.ipa || '').trim(),
          meaningVi,
          levelId,
        });
      }
    }
  }
  return out;
}

const ALL_VOCAB_POOL: TaggedVocab[] = extractVocabForLevels(['A1', 'A2', 'B1', 'B2', 'C1']);

function pickDistractors(
  target: TaggedVocab,
  primaryPool: readonly TaggedVocab[],
  field: 'meaningVi' | 'word',
  count = 3
): string[] {
  const used = new Set<string>([normalizeText(target[field])]);
  const distractors: string[] = [];

  for (const candidate of shuffleArray(primaryPool)) {
    const val = candidate[field].trim();
    const norm = normalizeText(val);
    if (!val || used.has(norm)) continue;
    used.add(norm);
    distractors.push(val);
    if (distractors.length >= count) return distractors;
  }

  for (const candidate of shuffleArray(ALL_VOCAB_POOL)) {
    const val = candidate[field].trim();
    const norm = normalizeText(val);
    if (!val || used.has(norm)) continue;
    used.add(norm);
    distractors.push(val);
    if (distractors.length >= count) return distractors;
  }

  while (distractors.length < count) {
    distractors.push(field === 'word' ? `flight_${distractors.length + 1}` : `Nghĩa khác ${distractors.length + 1}`);
  }
  return distractors;
}

export function generateClubDuelQuestions(
  levelId: ClubVocabDuelLevel,
  count = 26
): ClubVocabDuelQuestion[] {
  const clampedCount = Math.max(12, Math.min(30, count));
  const pool =
    levelId === 'MIX'
      ? ALL_VOCAB_POOL
      : extractVocabForLevels([levelId]);
  const effectivePool = pool.length >= 16 ? pool : ALL_VOCAB_POOL;
  const picked = shuffleArray(effectivePool).slice(0, clampedCount);

  return picked.map((item, idx) => {
    // 65% English -> Vietnamese meaning, 35% Vietnamese meaning -> English word
    const askMeaning = idx % 3 !== 2;
    const field: 'meaningVi' | 'word' = askMeaning ? 'meaningVi' : 'word';
    const correctAnswer = item[field];
    const distractors = pickDistractors(item, effectivePool, field, 3);
    const shuffledOptions = shuffleArray([correctAnswer, ...distractors]);
    const correctIndex = shuffledOptions.findIndex(
      (opt) => normalizeText(opt) === normalizeText(correctAnswer)
    );

    return {
      id: `q_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
      word: item.word,
      ipa: item.ipa,
      levelId: item.levelId,
      prompt: askMeaning
        ? `Chọn nghĩa tiếng Việt đúng của "${item.word}"`
        : `Từ tiếng Anh nào có nghĩa "${item.meaningVi}"?`,
      options: [
        shuffledOptions[0] || '',
        shuffledOptions[1] || '',
        shuffledOptions[2] || '',
        shuffledOptions[3] || '',
      ],
      correctIndex: correctIndex >= 0 ? correctIndex : 0,
    };
  });
}

function clubVocabDuelsCol(clubId: string) {
  return collection(db, 'private_clubs', clubId, 'vocab_duels');
}

function clubVocabDuelRef(clubId: string, duelId: string) {
  return doc(db, 'private_clubs', clubId, 'vocab_duels', duelId);
}

export function subscribeClubVocabDuels(
  clubId: string,
  onUpdate: (duels: ClubVocabDuelDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(clubVocabDuelsCol(clubId), orderBy('createdAtMs', 'desc'), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const list: ClubVocabDuelDoc[] = snap.docs.map((d) => d.data() as ClubVocabDuelDoc);
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function createClubVocabDuel(params: {
  clubId: string;
  clubName: string;
  challengerUid: string;
  challengerName: string;
  opponentUid: string;
  opponentName: string;
  stakeGems: number;
  levelId: ClubVocabDuelLevel;
  targetCorrect: number;
  durationSeconds: number;
}): Promise<ClubVocabDuelDoc> {
  const duelId = `vduel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const stake = Math.max(50, Math.min(2000, Math.round(params.stakeGems)));
  const targetCorrect = Math.max(6, Math.min(15, Math.round(params.targetCorrect)));
  const durationSeconds = Math.max(45, Math.min(180, Math.round(params.durationSeconds)));
  const questions = generateClubDuelQuestions(params.levelId, 26);
  const nowMs = Date.now();

  const payload: Omit<ClubVocabDuelDoc, 'createdAt' | 'updatedAt'> & {
    createdAt: ReturnType<typeof serverTimestamp>;
    updatedAt: ReturnType<typeof serverTimestamp>;
  } = {
    duelId,
    clubId: params.clubId,
    clubName: params.clubName.trim().slice(0, 100) || 'Club riêng',
    challengerUid: params.challengerUid,
    challengerName: params.challengerName.trim().slice(0, 100) || 'Phi công 1',
    opponentUid: params.opponentUid,
    opponentName: params.opponentName.trim().slice(0, 100) || 'Phi công 2',
    participantUids: [params.challengerUid, params.opponentUid],
    stakeGems: stake,
    levelId: params.levelId,
    targetCorrect,
    durationSeconds,
    status: 'pending',
    questions,
    challengerScore: 0,
    challengerWrong: 0,
    challengerStreak: 0,
    challengerAnswered: 0,
    challengerFinishedAtMs: 0,
    opponentScore: 0,
    opponentWrong: 0,
    opponentStreak: 0,
    opponentAnswered: 0,
    opponentFinishedAtMs: 0,
    countdownStartMs: 0,
    raceStartMs: 0,
    raceEndMs: 0,
    winnerUid: '',
    finishReason: '',
    challengerSettled: false,
    opponentSettled: false,
    createdAtMs: nowMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(clubVocabDuelRef(params.clubId, duelId), payload);
  return {
    ...payload,
    createdAt: new Date(nowMs),
    updatedAt: new Date(nowMs),
  };
}

export async function cancelClubVocabDuel(clubId: string, duelId: string): Promise<void> {
  await updateDoc(clubVocabDuelRef(clubId, duelId), {
    status: 'cancelled',
    updatedAt: serverTimestamp(),
  });
}

export async function declineClubVocabDuel(clubId: string, duelId: string): Promise<void> {
  await updateDoc(clubVocabDuelRef(clubId, duelId), {
    status: 'declined',
    updatedAt: serverTimestamp(),
  });
}

export async function acceptClubVocabDuel(clubId: string, duelId: string): Promise<void> {
  const ref = clubVocabDuelRef(clubId, duelId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      throw new Error('Không tìm thấy trận đấu này.');
    }
    const data = snap.data() as ClubVocabDuelDoc;
    if (data.status !== 'pending') {
      throw new Error('Lời mời thách đấu đã thay đổi trạng thái.');
    }
    const now = Date.now();
    const raceStartMs = now + CLUB_DUEL_COUNTDOWN_MS;
    const raceEndMs = raceStartMs + data.durationSeconds * 1000;
    tx.update(ref, {
      status: 'active',
      countdownStartMs: now,
      raceStartMs,
      raceEndMs,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function submitClubDuelAnswerTx(params: {
  clubId: string;
  duelId: string;
  uid: string;
  isCorrect: boolean;
}): Promise<{
  applied: boolean;
  finished: boolean;
  winnerUid: string;
  nextScore: number;
  nextStreak: number;
}> {
  const ref = clubVocabDuelRef(params.clubId, params.duelId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      return { applied: false, finished: false, winnerUid: '', nextScore: 0, nextStreak: 0 };
    }
    const data = snap.data() as ClubVocabDuelDoc;
    if (data.status !== 'active') {
      return {
        applied: false,
        finished: data.status === 'finished',
        winnerUid: data.winnerUid,
        nextScore:
          params.uid === data.challengerUid ? data.challengerScore : data.opponentScore,
        nextStreak:
          params.uid === data.challengerUid ? data.challengerStreak : data.opponentStreak,
      };
    }

    const isChallenger = params.uid === data.challengerUid;
    const isOpponent = params.uid === data.opponentUid;
    if (!isChallenger && !isOpponent) {
      return { applied: false, finished: false, winnerUid: '', nextScore: 0, nextStreak: 0 };
    }

    const prevScore = isChallenger ? data.challengerScore : data.opponentScore;
    const prevWrong = isChallenger ? data.challengerWrong : data.opponentWrong;
    const prevStreak = isChallenger ? data.challengerStreak : data.opponentStreak;
    const prevAnswered = isChallenger ? data.challengerAnswered : data.opponentAnswered;

    const nextScore = params.isCorrect
      ? Math.min(data.targetCorrect, prevScore + 1)
      : prevScore;
    const nextWrong = params.isCorrect ? prevWrong : Math.min(200, prevWrong + 1);
    const nextStreak = params.isCorrect ? Math.min(50, prevStreak + 1) : 0;
    const nextAnswered = Math.min(250, prevAnswered + 1);
    const reachedFinish = nextScore >= data.targetCorrect;
    const nowMs = Date.now();

    if (isChallenger) {
      tx.update(ref, {
        challengerScore: nextScore,
        challengerWrong: nextWrong,
        challengerStreak: nextStreak,
        challengerAnswered: nextAnswered,
        challengerFinishedAtMs: reachedFinish ? nowMs : data.challengerFinishedAtMs,
        status: reachedFinish ? 'finished' : 'active',
        winnerUid: reachedFinish ? params.uid : '',
        finishReason: reachedFinish ? 'finished_first' : '',
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.update(ref, {
        opponentScore: nextScore,
        opponentWrong: nextWrong,
        opponentStreak: nextStreak,
        opponentAnswered: nextAnswered,
        opponentFinishedAtMs: reachedFinish ? nowMs : data.opponentFinishedAtMs,
        status: reachedFinish ? 'finished' : 'active',
        winnerUid: reachedFinish ? params.uid : '',
        finishReason: reachedFinish ? 'finished_first' : '',
        updatedAt: serverTimestamp(),
      });
    }

    return {
      applied: true,
      finished: reachedFinish,
      winnerUid: reachedFinish ? params.uid : '',
      nextScore,
      nextStreak,
    };
  });
}

export async function finalizeClubDuelOnTimeoutTx(params: {
  clubId: string;
  duelId: string;
}): Promise<void> {
  const ref = clubVocabDuelRef(params.clubId, params.duelId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data() as ClubVocabDuelDoc;
    if (data.status !== 'active') return;

    if (data.challengerScore === data.opponentScore) {
      tx.update(ref, {
        status: 'finished',
        winnerUid: '',
        finishReason: 'draw',
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const winnerUid =
      data.challengerScore > data.opponentScore ? data.challengerUid : data.opponentUid;
    tx.update(ref, {
      status: 'finished',
      winnerUid,
      finishReason: 'time_up',
      updatedAt: serverTimestamp(),
    });
  });
}

export async function forfeitClubDuelTx(params: {
  clubId: string;
  duelId: string;
  uid: string;
}): Promise<void> {
  const ref = clubVocabDuelRef(params.clubId, params.duelId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data() as ClubVocabDuelDoc;
    if (data.status !== 'active') return;
    if (params.uid !== data.challengerUid && params.uid !== data.opponentUid) return;

    const winnerUid =
      params.uid === data.challengerUid ? data.opponentUid : data.challengerUid;
    tx.update(ref, {
      status: 'finished',
      winnerUid,
      finishReason: 'forfeit',
      updatedAt: serverTimestamp(),
    });
  });
}

export async function markClubDuelSettled(
  clubId: string,
  duelId: string,
  role: 'challenger' | 'opponent'
): Promise<void> {
  const ref = clubVocabDuelRef(clubId, duelId);
  if (role === 'challenger') {
    await updateDoc(ref, {
      challengerSettled: true,
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      opponentSettled: true,
      updatedAt: serverTimestamp(),
    });
  }
}
