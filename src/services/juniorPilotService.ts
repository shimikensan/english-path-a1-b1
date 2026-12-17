import {
  collection,
  doc,
  limit,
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
  JuniorPilotAvatarId,
  JuniorPilotPlaneColor,
  JuniorPilotProfileDoc,
} from '../types';

const COLLECTION_NAME = 'junior_pilot_profiles';

const VALID_AVATARS: readonly JuniorPilotAvatarId[] = [
  'bear',
  'cat',
  'dog',
  'fox',
  'bunny',
  'astronaut',
];

const VALID_COLORS: readonly JuniorPilotPlaneColor[] = [
  'orange',
  'sky',
  'emerald',
  'violet',
  'rose',
  'gold',
];

export function normalizeCompareName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

export function validateJuniorPilotName(
  rawKidName: string,
  blockedMainNames: string[]
): { ok: true; cleanName: string } | { ok: false; errorVi: string } {
  const cleanName = rawKidName.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (cleanName.length < 2) {
    return {
      ok: false,
      errorVi: 'Tên Phi Công Nhí cần ít nhất 2 ký tự (ví dụ: Bé Bơ, Miu Miu, Bo Phi Công).',
    };
  }
  if (cleanName.length > 40) {
    return {
      ok: false,
      errorVi: 'Tên Phi Công Nhí tối đa 40 ký tự.',
    };
  }

  const normalizedKid = normalizeCompareName(cleanName);
  const blockedSet = new Set(
    blockedMainNames
      .map((n) => normalizeCompareName(n))
      .filter((n) => n.length >= 2)
  );

  if (blockedSet.has(normalizedKid)) {
    return {
      ok: false,
      errorVi:
        'Tên Phi Công Nhí bắt buộc phải KHÁC tên tài khoản chính để xếp hạng riêng cho bé!',
    };
  }

  return { ok: true, cleanName };
}

function parseJuniorPilotDoc(id: string, raw: Record<string, unknown>): JuniorPilotProfileDoc {
  const avatarId = VALID_AVATARS.includes(raw.avatarId as JuniorPilotAvatarId)
    ? (raw.avatarId as JuniorPilotAvatarId)
    : 'bear';
  const planeColor = VALID_COLORS.includes(raw.planeColor as JuniorPilotPlaneColor)
    ? (raw.planeColor as JuniorPilotPlaneColor)
    : 'orange';
  const unlockedWordIds = Array.isArray(raw.unlockedWordIds)
    ? raw.unlockedWordIds
        .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 24)
        .slice(0, 250)
    : [];

  return {
    uid: typeof raw.uid === 'string' && raw.uid ? raw.uid : id,
    kidName: typeof raw.kidName === 'string' ? raw.kidName : 'Phi Công Nhí',
    avatarId,
    planeColor,
    stars: typeof raw.stars === 'number' && Number.isFinite(raw.stars) ? Math.max(0, Math.floor(raw.stars)) : 0,
    unlockedWordIds,
    quizCorrectCount:
      typeof raw.quizCorrectCount === 'number' && Number.isFinite(raw.quizCorrectCount)
        ? Math.max(0, Math.floor(raw.quizCorrectCount))
        : 0,
    spellCompletedCount:
      typeof raw.spellCompletedCount === 'number' && Number.isFinite(raw.spellCompletedCount)
        ? Math.max(0, Math.floor(raw.spellCompletedCount))
        : 0,
    bestStreak:
      typeof raw.bestStreak === 'number' && Number.isFinite(raw.bestStreak)
        ? Math.max(0, Math.floor(raw.bestStreak))
        : 0,
    isPublic: raw.isPublic !== false,
    createdAt: raw.createdAt as JuniorPilotProfileDoc['createdAt'],
    updatedAt: raw.updatedAt as JuniorPilotProfileDoc['updatedAt'],
  };
}

export function subscribeMyJuniorPilotProfile(
  uid: string,
  onData: (profile: JuniorPilotProfileDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `${COLLECTION_NAME}/${uid}`;
  const docRef = doc(db, COLLECTION_NAME, uid);
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(parseJuniorPilotDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Handled via callback
      }
    }
  );
}

export function subscribeJuniorPilotLeaderboard(
  onData: (entries: JuniorPilotProfileDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION_NAME),
    where('isPublic', '==', true),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) =>
        parseJuniorPilotDoc(d.id, d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        if (b.stars !== a.stars) return b.stars - a.stars;
        if (b.unlockedWordIds.length !== a.unlockedWordIds.length) {
          return b.unlockedWordIds.length - a.unlockedWordIds.length;
        }
        const aTotal = a.quizCorrectCount + a.spellCompletedCount;
        const bTotal = b.quizCorrectCount + b.spellCompletedCount;
        if (bTotal !== aTotal) return bTotal - aTotal;
        return a.kidName.localeCompare(b.kidName, 'vi');
      });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch {
        // Handled via callback
      }
    }
  );
}

export async function createJuniorPilotProfile(params: {
  uid: string;
  kidName: string;
  avatarId: JuniorPilotAvatarId;
  planeColor: JuniorPilotPlaneColor;
}): Promise<void> {
  const path = `${COLLECTION_NAME}/${params.uid}`;
  const docRef = doc(db, COLLECTION_NAME, params.uid);
  const cleanName = params.kidName.trim().replace(/\s+/g, ' ').slice(0, 40);

  try {
    await setDoc(docRef, {
      uid: params.uid,
      kidName: cleanName,
      avatarId: params.avatarId,
      planeColor: params.planeColor,
      stars: 0,
      unlockedWordIds: [],
      quizCorrectCount: 0,
      spellCompletedCount: 0,
      bestStreak: 0,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateJuniorPilotIdentity(params: {
  uid: string;
  kidName: string;
  avatarId: JuniorPilotAvatarId;
  planeColor: JuniorPilotPlaneColor;
}): Promise<void> {
  const path = `${COLLECTION_NAME}/${params.uid}`;
  const docRef = doc(db, COLLECTION_NAME, params.uid);
  const cleanName = params.kidName.trim().replace(/\s+/g, ' ').slice(0, 40);

  try {
    await updateDoc(docRef, {
      kidName: cleanName,
      avatarId: params.avatarId,
      planeColor: params.planeColor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordJuniorPilotReward(params: {
  current: JuniorPilotProfileDoc;
  addStars: number;
  unlockWordId?: string;
  incrementQuiz?: boolean;
  incrementSpell?: boolean;
  currentStreak?: number;
}): Promise<void> {
  const { current, unlockWordId, incrementQuiz, incrementSpell, currentStreak } = params;
  const safeAddStars = Math.max(0, Math.min(50, Math.floor(params.addStars)));
  const nextStars = Math.min(1000000, current.stars + safeAddStars);

  const nextUnlocked = new Set(current.unlockedWordIds);
  if (unlockWordId && unlockWordId.length <= 24) {
    nextUnlocked.add(unlockWordId);
  }
  const unlockedList = Array.from(nextUnlocked).slice(0, 250);

  const nextQuiz = incrementQuiz
    ? Math.min(1000000, current.quizCorrectCount + 1)
    : current.quizCorrectCount;
  const nextSpell = incrementSpell
    ? Math.min(1000000, current.spellCompletedCount + 1)
    : current.spellCompletedCount;
  const nextStreak = Math.min(
    10000,
    Math.max(current.bestStreak, Math.floor(currentStreak ?? 0))
  );

  const path = `${COLLECTION_NAME}/${current.uid}`;
  const docRef = doc(db, COLLECTION_NAME, current.uid);
  try {
    await updateDoc(docRef, {
      stars: nextStars,
      unlockedWordIds: unlockedList,
      quizCorrectCount: nextQuiz,
      spellCompletedCount: nextSpell,
      bestStreak: nextStreak,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
