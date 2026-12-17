import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  GraduationCap,
  Layers,
  Lock,
  Pencil,
  Play,
  RotateCcw,
  Sparkles,
  SpellCheck,
  Star,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ALL_JUNIOR_PILOT_WORDS,
  getJuniorAvatarMeta,
  getJuniorPilotRank,
  JUNIOR_PILOT_TOPICS,
  JUNIOR_PRAISE_MESSAGES,
  type JuniorLessonTrack,
  type JuniorPilotTopic,
  type JuniorPilotWordItem,
} from '../data/juniorPilotCurriculum';
import type {
  JuniorPilotAvatarId,
  JuniorPilotPlaneColor,
  JuniorPilotProfileDoc,
} from '../types';
import {
  createJuniorPilotProfile,
  recordJuniorPilotReward,
  subscribeJuniorPilotLeaderboard,
  subscribeMyJuniorPilotProfile,
  updateJuniorPilotIdentity,
} from '../services/juniorPilotService';
import {
  JuniorPilotWorld3D,
  type JuniorPilotWorld3DHandle,
} from '../components/juniorPilot/JuniorPilotWorld3D';
import { JuniorPilotSetupGate } from '../components/juniorPilot/JuniorPilotSetupGate';
import { JuniorPilotLeaderboard } from '../components/juniorPilot/JuniorPilotLeaderboard';
import {
  playKidBoing,
  playKidOops,
  playKidPop,
  playKidWin,
  setJuniorPilotMuted,
  speakKidEnglish,
  speakKidLetter,
  speakKidSlow,
  stopKidSpeech,
} from '../utils/juniorPilotAudio';

type JuniorTabMode = 'lessons' | 'explore' | 'quiz' | 'spell' | 'stickers' | 'leaderboard';
type TrackFilter = 'all' | JuniorLessonTrack;

interface SpellTile {
  uid: string;
  char: string;
  used: boolean;
}

interface PraiseToast {
  id: number;
  en: string;
  vi: string;
  starsAdded: number;
}

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuizRound(
  topicWords: JuniorPilotWordItem[],
  excludeWordId?: string
): { target: JuniorPilotWordItem; choices: JuniorPilotWordItem[] } {
  const candidates =
    topicWords.length > 1 && excludeWordId
      ? topicWords.filter((w) => w.id !== excludeWordId)
      : topicWords;
  const target = candidates[Math.floor(Math.random() * candidates.length)] ?? topicWords[0];
  const distractors = shuffleArray(topicWords.filter((w) => w.id !== target.id)).slice(0, 2);
  const choices = shuffleArray([target, ...distractors]);
  return { target, choices };
}

function getSpellTargetString(wordItem: JuniorPilotWordItem): string {
  return (wordItem.spellWord || wordItem.word).toUpperCase().replace(/[^A-Z]/g, '');
}

function buildSpellTiles(cleanLetters: string): SpellTile[] {
  const letters = cleanLetters.split('');
  let tiles: SpellTile[] = letters.map((char, idx) => ({
    uid: `${idx}-${char}-${Math.random().toString(36).slice(2, 6)}`,
    char,
    used: false,
  }));
  const hasDistinct = new Set(letters).size > 1;
  if (hasDistinct) {
    for (let attempt = 0; attempt < 6; attempt++) {
      tiles = shuffleArray(tiles);
      if (tiles.map((t) => t.char).join('') !== cleanLetters) break;
    }
  }
  return tiles;
}

function getQuizPromptSpeech(item: JuniorPilotWordItem): string {
  if (item.kind === 'letter') {
    return `Find letter ${item.letterChar || item.word}! ${item.letterChar || item.word} is for ${item.phonicsKeyword || ''}!`;
  }
  if (item.kind === 'number') {
    return `Find number ${item.countValue ?? item.word}! ${item.word}!`;
  }
  return `Find ${item.displayLabel || item.word}!`;
}

export const JuniorPilotPage: React.FC = () => {
  const { firebaseUser, profile, addToast } = useApp();
  const uid = firebaseUser?.uid ?? '';
  const isVerifiedUser = Boolean(firebaseUser?.emailVerified && uid);

  const [juniorProfile, setJuniorProfile] = useState<JuniorPilotProfileDoc | null | undefined>(
    undefined
  );
  const [kidsLeaderboard, setKidsLeaderboard] = useState<JuniorPilotProfileDoc[]>([]);
  const [lbLoading, setLbLoading] = useState(true);

  const [submittingIdentity, setSubmittingIdentity] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  const [activeTab, setActiveTab] = useState<JuniorTabMode>('explore');
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [stickerFilter, setStickerFilter] = useState<TrackFilter>('all');
  const [topicIdx, setTopicIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [muted, setMuted] = useState(false);
  const [praise, setPraise] = useState<PraiseToast | null>(null);

  // Quiz state
  const [quizTarget, setQuizTarget] = useState<JuniorPilotWordItem | null>(null);
  const [quizChoices, setQuizChoices] = useState<JuniorPilotWordItem[]>([]);
  const [quizLocked, setQuizLocked] = useState(false);
  const [quizFeedbackId, setQuizFeedbackId] = useState<{ id: string; ok: boolean } | null>(null);
  const [quizStreak, setQuizStreak] = useState(0);

  // Spell state
  const [spellTiles, setSpellTiles] = useState<SpellTile[]>([]);
  const [spellAnswer, setSpellAnswer] = useState<(SpellTile | null)[]>([]);
  const [spellShowHint, setSpellShowHint] = useState(true);
  const [spellShakeUid, setSpellShakeUid] = useState<string | null>(null);
  const [spellCompleted, setSpellCompleted] = useState(false);

  const worldRef = useRef<JuniorPilotWorld3DHandle | null>(null);
  const timerRef = useRef<number | null>(null);

  const activeTopic = JUNIOR_PILOT_TOPICS[topicIdx] ?? JUNIOR_PILOT_TOPICS[0];
  const activeWord = activeTopic.words[wordIdx] ?? activeTopic.words[0];

  const foundationTopics = useMemo(
    () =>
      JUNIOR_PILOT_TOPICS.map((topic, idx) => ({ topic, idx })).filter(
        ({ topic }) => topic.track === 'foundation'
      ),
    []
  );
  const deepTopics = useMemo(
    () =>
      JUNIOR_PILOT_TOPICS.map((topic, idx) => ({ topic, idx })).filter(
        ({ topic }) => topic.track === 'deep'
      ),
    []
  );

  const visibleStripTopics = useMemo(() => {
    if (trackFilter === 'foundation') return foundationTopics;
    if (trackFilter === 'deep') return deepTopics;
    return JUNIOR_PILOT_TOPICS.map((topic, idx) => ({ topic, idx }));
  }, [trackFilter, foundationTopics, deepTopics]);

  const mainAccountName =
    profile?.fullName?.trim() ||
    firebaseUser?.displayName?.trim() ||
    firebaseUser?.email?.split('@')[0] ||
    'Tài khoản chính';

  const blockedMainNames = useMemo(
    () =>
      [
        profile?.fullName ?? '',
        firebaseUser?.displayName ?? '',
        firebaseUser?.email?.split('@')[0] ?? '',
      ].filter((n) => n.trim().length > 0),
    [profile?.fullName, firebaseUser?.displayName, firebaseUser?.email]
  );

  // Cleanup pending timers & speech on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      stopKidSpeech();
    };
  }, []);

  // Subscribe to current user's Junior Pilot profile
  useEffect(() => {
    if (!isVerifiedUser) {
      setJuniorProfile(null);
      return;
    }
    setJuniorProfile(undefined);
    const unsub = subscribeMyJuniorPilotProfile(
      uid,
      (docData) => {
        setJuniorProfile(docData);
      },
      () => {
        setJuniorProfile(null);
      }
    );
    return () => unsub();
  }, [isVerifiedUser, uid]);

  // Subscribe to separate Junior Pilot leaderboard
  useEffect(() => {
    if (!isVerifiedUser) {
      setKidsLeaderboard([]);
      setLbLoading(false);
      return;
    }
    setLbLoading(true);
    const unsub = subscribeJuniorPilotLeaderboard(
      (list) => {
        setKidsLeaderboard(list);
        setLbLoading(false);
      },
      () => {
        setLbLoading(false);
      }
    );
    return () => unsub();
  }, [isVerifiedUser]);

  const showPraiseToast = useCallback((starsAdded: number) => {
    const pick =
      JUNIOR_PRAISE_MESSAGES[Math.floor(Math.random() * JUNIOR_PRAISE_MESSAGES.length)];
    const id = Date.now();
    setPraise({ id, en: pick.en, vi: pick.vi, starsAdded });
    window.setTimeout(() => {
      setPraise((prev) => (prev && prev.id === id ? null : prev));
    }, 1700);
  }, []);

  const clearPendingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Initialize a quiz round
  const startQuizRound = useCallback(
    (topicWords: JuniorPilotWordItem[], excludeId?: string, autoSpeak = true) => {
      clearPendingTimer();
      const round = buildQuizRound(topicWords, excludeId);
      setQuizTarget(round.target);
      setQuizChoices(round.choices);
      setQuizLocked(false);
      setQuizFeedbackId(null);
      if (autoSpeak) {
        window.setTimeout(() => {
          speakKidEnglish(getQuizPromptSpeech(round.target));
        }, 260);
      }
    },
    [clearPendingTimer]
  );

  // Initialize a spell word
  const resetSpellForWord = useCallback(
    (wordItem: JuniorPilotWordItem, autoSpeak = true) => {
      clearPendingTimer();
      const cleanLetters = getSpellTargetString(wordItem);
      setSpellTiles(buildSpellTiles(cleanLetters));
      setSpellAnswer(Array.from({ length: cleanLetters.length }, () => null));
      setSpellCompleted(false);
      setSpellShakeUid(null);
      if (autoSpeak) {
        window.setTimeout(() => {
          speakKidEnglish(
            wordItem.kind === 'letter' && wordItem.phonicsKeyword
              ? `${wordItem.letterChar}! ${wordItem.phonicsKeyword}`
              : wordItem.displayLabel || wordItem.word
          );
        }, 220);
      }
    },
    [clearPendingTimer]
  );

  // Sync mode transitions
  useEffect(() => {
    if (!juniorProfile) return;
    if (activeTab === 'quiz') {
      startQuizRound(activeTopic.words, undefined, true);
    } else if (activeTab === 'spell') {
      resetSpellForWord(activeWord, true);
    }
  }, [activeTab, topicIdx, juniorProfile?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-sync spell word when wordIdx changes inside spell tab
  useEffect(() => {
    if (!juniorProfile || activeTab !== 'spell') return;
    resetSpellForWord(activeWord, true);
  }, [wordIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setJuniorPilotMuted(next);
    if (!next) {
      playKidPop();
    }
  };

  const handleCreateJuniorPilot = async (payload: {
    kidName: string;
    avatarId: JuniorPilotAvatarId;
    planeColor: JuniorPilotPlaneColor;
  }) => {
    if (!uid) return;
    setSubmittingIdentity(true);
    try {
      await createJuniorPilotProfile({
        uid,
        kidName: payload.kidName,
        avatarId: payload.avatarId,
        planeColor: payload.planeColor,
      });
      playKidWin();
      addToast(
        'success',
        `Chào mừng Phi Công Nhí "${payload.kidName}" gia nhập Đảo Tiếng Anh 3D!`
      );
      window.setTimeout(() => {
        speakKidEnglish(`Welcome Junior Pilot! Let's play!`);
      }, 300);
    } catch {
      addToast('error', 'Không thể tạo hồ sơ Phi Công Nhí lúc này. Vui lòng thử lại.');
    } finally {
      setSubmittingIdentity(false);
    }
  };

  const handleUpdateJuniorPilot = async (payload: {
    kidName: string;
    avatarId: JuniorPilotAvatarId;
    planeColor: JuniorPilotPlaneColor;
  }) => {
    if (!uid) return;
    setSubmittingIdentity(true);
    try {
      await updateJuniorPilotIdentity({
        uid,
        kidName: payload.kidName,
        avatarId: payload.avatarId,
        planeColor: payload.planeColor,
      });
      setShowEditModal(false);
      playKidPop();
      addToast('success', `Đã cập nhật tên Phi Công Nhí thành "${payload.kidName}"!`);
    } catch {
      addToast('error', 'Không thể cập nhật hồ sơ Phi Công Nhí. Vui lòng thử lại.');
    } finally {
      setSubmittingIdentity(false);
    }
  };

  const openLessonInMode = (idx: number, targetMode: 'explore' | 'quiz' | 'spell', startWordIdx = 0) => {
    playKidPop();
    setTopicIdx(idx);
    setWordIdx(startWordIdx);
    setActiveTab(targetMode);
    const nextTopic = JUNIOR_PILOT_TOPICS[idx];
    if (targetMode === 'explore' && nextTopic?.words[startWordIdx]) {
      const w = nextTopic.words[startWordIdx];
      window.setTimeout(() => {
        speakKidEnglish(w.soundText || w.word);
      }, 220);
    }
  };

  const handleSelectTopic = (idx: number) => {
    playKidPop();
    setTopicIdx(idx);
    setWordIdx(0);
    const nextTopic = JUNIOR_PILOT_TOPICS[idx];
    if (activeTab === 'explore' && nextTopic?.words[0]) {
      speakKidEnglish(nextTopic.words[0].soundText || nextTopic.words[0].word);
    }
  };

  const handlePrevWord = useCallback(() => {
    playKidPop();
    const len = activeTopic.words.length;
    const nextIdx = (wordIdx - 1 + len) % len;
    setWordIdx(nextIdx);
    if (activeTab === 'explore') {
      const w = activeTopic.words[nextIdx];
      speakKidEnglish(w.soundText || w.word);
    }
  }, [activeTopic.words, wordIdx, activeTab]);

  const handleNextWord = useCallback(() => {
    playKidPop();
    const len = activeTopic.words.length;
    const nextIdx = (wordIdx + 1) % len;
    setWordIdx(nextIdx);
    if (activeTab === 'explore') {
      const w = activeTopic.words[nextIdx];
      speakKidEnglish(w.soundText || w.word);
    }
  }, [activeTopic.words, wordIdx, activeTab]);

  const handleModelTap = useCallback(() => {
    playKidBoing();
    if (activeTab === 'explore') {
      speakKidEnglish(activeWord.soundText || activeWord.word);
      if (juniorProfile && !juniorProfile.unlockedWordIds.includes(activeWord.id)) {
        void recordJuniorPilotReward({
          current: juniorProfile,
          addStars: 1,
          unlockWordId: activeWord.id,
        }).catch(() => {});
        showPraiseToast(1);
      }
    } else if (activeTab === 'spell') {
      speakKidEnglish(
        activeWord.kind === 'letter' && activeWord.phonicsKeyword
          ? activeWord.phonicsKeyword
          : activeWord.displayLabel || activeWord.word
      );
    }
  }, [activeTab, activeWord, juniorProfile, showPraiseToast]);

  const handleQuizPick = useCallback(
    (pickedWordId: string) => {
      if (quizLocked || !quizTarget || !juniorProfile) return;
      const isCorrect = pickedWordId === quizTarget.id;
      worldRef.current?.animateQuizResult(pickedWordId, isCorrect);
      setQuizFeedbackId({ id: pickedWordId, ok: isCorrect });

      if (isCorrect) {
        setQuizLocked(true);
        const nextStreak = quizStreak + 1;
        setQuizStreak(nextStreak);
        playKidWin();
        speakKidEnglish(`Yay! ${quizTarget.soundText || quizTarget.word}`);
        showPraiseToast(1);

        void recordJuniorPilotReward({
          current: juniorProfile,
          addStars: 1,
          unlockWordId: quizTarget.id,
          incrementQuiz: true,
          currentStreak: nextStreak,
        }).catch(() => {});

        clearPendingTimer();
        timerRef.current = window.setTimeout(() => {
          startQuizRound(activeTopic.words, quizTarget.id, true);
        }, 1650);
      } else {
        setQuizStreak(0);
        playKidOops();
        speakKidEnglish(`Oops! Try again! ${getQuizPromptSpeech(quizTarget)}`);
      }
    },
    [
      quizLocked,
      quizTarget,
      juniorProfile,
      quizStreak,
      showPraiseToast,
      clearPendingTimer,
      startQuizRound,
      activeTopic.words,
    ]
  );

  const handleSpellTilePick = useCallback(
    (tile: SpellTile) => {
      if (spellCompleted || tile.used || !juniorProfile) return;
      const cleanWord = getSpellTargetString(activeWord);
      const nextEmptyIdx = spellAnswer.findIndex((slot) => slot === null);
      if (nextEmptyIdx < 0) return;

      const expectedChar = cleanWord[nextEmptyIdx];
      if (tile.char === expectedChar) {
        playKidPop();
        speakKidLetter(tile.char);

        const nextAnswer = [...spellAnswer];
        nextAnswer[nextEmptyIdx] = tile;
        const nextTiles = spellTiles.map((t) =>
          t.uid === tile.uid ? { ...t, used: true } : t
        );
        setSpellAnswer(nextAnswer);
        setSpellTiles(nextTiles);

        if (nextAnswer.every((slot) => slot !== null)) {
          setSpellCompleted(true);
          const nextStreak = quizStreak + 1;
          setQuizStreak(nextStreak);

          window.setTimeout(() => {
            playKidWin();
            speakKidEnglish(`${activeWord.phonicsKeyword || activeWord.displayLabel || activeWord.word}! Great job!`);
            worldRef.current?.triggerHeroBounce(true);
            showPraiseToast(2);
          }, 180);

          void recordJuniorPilotReward({
            current: juniorProfile,
            addStars: 2,
            unlockWordId: activeWord.id,
            incrementSpell: true,
            currentStreak: nextStreak,
          }).catch(() => {});

          clearPendingTimer();
          timerRef.current = window.setTimeout(() => {
            const len = activeTopic.words.length;
            setWordIdx((prev) => (prev + 1) % len);
          }, 2100);
        }
      } else {
        playKidOops();
        setSpellShakeUid(tile.uid);
        window.setTimeout(() => {
          setSpellShakeUid((prev) => (prev === tile.uid ? null : prev));
        }, 420);
      }
    },
    [
      spellCompleted,
      juniorProfile,
      activeWord,
      spellAnswer,
      spellTiles,
      quizStreak,
      showPraiseToast,
      clearPendingTimer,
      activeTopic.words.length,
    ]
  );

  const handleUndoSpellSlot = useCallback(
    (slotIdx: number) => {
      if (spellCompleted) return;
      const tile = spellAnswer[slotIdx];
      if (!tile) return;
      playKidPop();
      const removedUids = new Set<string>();
      const nextAnswer = spellAnswer.map((slot, idx) => {
        if (idx >= slotIdx && slot) {
          removedUids.add(slot.uid);
          return null;
        }
        return slot;
      });
      setSpellAnswer(nextAnswer);
      setSpellTiles((prev) =>
        prev.map((t) => (removedUids.has(t.uid) ? { ...t, used: false } : t))
      );
    },
    [spellCompleted, spellAnswer]
  );

  // Keyboard shortcuts for explore & spell
  useEffect(() => {
    if (!juniorProfile || showEditModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (activeTab === 'explore') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handlePrevWord();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNextWord();
        } else if (e.key === ' ') {
          e.preventDefault();
          worldRef.current?.triggerHeroBounce(false);
          playKidBoing();
          speakKidEnglish(activeWord.soundText || activeWord.word);
        }
      } else if (activeTab === 'spell' && !spellCompleted) {
        if (/^[a-zA-Z]$/.test(e.key)) {
          const upper = e.key.toUpperCase();
          const matchTile = spellTiles.find((t) => !t.used && t.char === upper);
          if (matchTile) {
            e.preventDefault();
            handleSpellTilePick(matchTile);
          }
        } else if (e.key === 'Backspace') {
          const lastFilled = [...spellAnswer].reduce(
            (acc, item, idx) => (item ? idx : acc),
            -1
          );
          if (lastFilled >= 0) {
            e.preventDefault();
            handleUndoSpellSlot(lastFilled);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    juniorProfile,
    showEditModal,
    activeTab,
    handlePrevWord,
    handleNextWord,
    activeWord,
    spellCompleted,
    spellTiles,
    spellAnswer,
    handleSpellTilePick,
    handleUndoSpellSlot,
  ]);

  const handleJumpToStickerWord = (wordId: string) => {
    for (let t = 0; t < JUNIOR_PILOT_TOPICS.length; t++) {
      const wIdx = JUNIOR_PILOT_TOPICS[t].words.findIndex((w) => w.id === wordId);
      if (wIdx >= 0) {
        openLessonInMode(t, 'explore', wIdx);
        return;
      }
    }
  };

  // Gate 1: Must be signed-in verified user
  if (!isVerifiedUser) {
    return (
      <div className="max-w-xl mx-auto my-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4 shadow-sm">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-3xl flex items-center justify-center mx-auto shadow-md">
          ✈️
        </div>
        <h2 className="text-xl font-black text-slate-900 dark:text-white">
          Tiếng Anh cho Phi Công Nhí 3D
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Vui lòng đăng nhập và xác thực tài khoản để tạo hồ sơ Phi Công Nhí riêng cho bé và lưu sao, sticker lên Bảng Xếp Hạng Phi Công Nhí.
        </p>
      </div>
    );
  }

  // Gate 2: Loading Junior Pilot profile from Firestore
  if (juniorProfile === undefined) {
    return (
      <div className="max-w-2xl mx-auto my-10 rounded-3xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-slate-800 p-10 text-center space-y-3">
        <div className="text-4xl animate-bounce">🛩️</div>
        <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
          Đang mở đường băng Đảo Phi Công Nhí 3D...
        </p>
      </div>
    );
  }

  // Gate 3: Mandatory distinct Junior Pilot Name Registration
  if (juniorProfile === null) {
    return (
      <div className="py-2 sm:py-4">
        <JuniorPilotSetupGate
          mode="create"
          mainAccountName={mainAccountName}
          blockedMainNames={blockedMainNames}
          submitting={submittingIdentity}
          onSubmit={handleCreateJuniorPilot}
        />
      </div>
    );
  }

  const avatarMeta = getJuniorAvatarMeta(juniorProfile.avatarId);
  const rankMeta = getJuniorPilotRank(juniorProfile.stars);
  const unlockedSet = new Set(juniorProfile.unlockedWordIds);
  const totalStickers = ALL_JUNIOR_PILOT_WORDS.length;
  const stickerPercent = Math.round((juniorProfile.unlockedWordIds.length / totalStickers) * 100);
  const cleanSpellChars = getSpellTargetString(activeWord).split('');

  const foundationCount = foundationTopics.reduce((acc, x) => acc + x.topic.words.length, 0);
  const deepCount = deepTopics.reduce((acc, x) => acc + x.topic.words.length, 0);
  const foundationUnlocked = foundationTopics.reduce(
    (acc, x) => acc + x.topic.words.filter((w) => unlockedSet.has(w.id)).length,
    0
  );
  const deepUnlocked = deepTopics.reduce(
    (acc, x) => acc + x.topic.words.filter((w) => unlockedSet.has(w.id)).length,
    0
  );

  const modeTabs: {
    id: JuniorTabMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'lessons', label: `Bài học (${JUNIOR_PILOT_TOPICS.length})`, icon: Layers },
    { id: 'explore', label: 'Khám Phá 3D', icon: BookOpen },
    { id: 'quiz', label: 'Chạm 3D', icon: Gamepad2 },
    { id: 'spell', label: 'Ghép Chữ', icon: SpellCheck },
    { id: 'stickers', label: `Sticker (${juniorProfile.unlockedWordIds.length}/${totalStickers})`, icon: Award },
    { id: 'leaderboard', label: 'BXH Phi Công Nhí', icon: Trophy },
  ];

  const isWorldVisible = activeTab === 'explore' || activeTab === 'quiz' || activeTab === 'spell';

  const renderLessonCard = ({ topic, idx }: { topic: JuniorPilotTopic; idx: number }) => {
    const doneCount = topic.words.filter((w) => unlockedSet.has(w.id)).length;
    const total = topic.words.length;
    const pct = Math.round((doneCount / total) * 100);
    const isSelected = idx === topicIdx;

    return (
      <div
        key={topic.id}
        className={`rounded-2xl bg-white dark:bg-slate-900 border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
          isSelected
            ? 'border-sky-400 dark:border-sky-500 shadow-md'
            : 'border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-slate-700'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                style={{ backgroundColor: `${topic.color}20`, color: topic.color }}
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
              >
                {topic.icon}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                  Bài {String(topic.lessonNumber).padStart(2, '0')} · {topic.levelTagVi}
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                  {topic.name}
                </h3>
              </div>
            </div>
            <div className="text-right shrink-0 tabular-nums">
              <div className="text-sm font-black text-slate-900 dark:text-white">
                {doneCount}/{total}
              </div>
              <div className="text-[11px] font-semibold text-slate-500">{pct}%</div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {topic.descriptionVi}
          </p>

          {/* Compact preview of lesson items */}
          <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {topic.words
              .slice(0, 7)
              .map((w) => (w.kind === 'letter' ? w.word : w.kind === 'number' ? String(w.countValue) : w.displayLabel || w.word))
              .join(' · ')}
            {topic.words.length > 7 ? ` · +${topic.words.length - 7} mục` : ''}
          </div>

          {/* Progress bar */}
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${pct}%`, backgroundColor: topic.color }}
            />
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => openLessonInMode(idx, 'explore', 0)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Học 3D
          </button>
          <button
            type="button"
            onClick={() => openLessonInMode(idx, 'quiz', 0)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            Chạm 3D
          </button>
          <button
            type="button"
            onClick={() => openLessonInMode(idx, 'spell', 0)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer"
          >
            <SpellCheck className="w-3.5 h-3.5" />
            Ghép chữ
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-6">
      {/* Top Junior Pilot Header Bar */}
      <div className="rounded-3xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 p-4 sm:p-5 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${avatarMeta.bgClass} flex items-center justify-center text-3xl shadow-md border-2 border-white/70 shrink-0`}
            >
              {avatarMeta.emoji}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight truncate">
                  {juniorProfile.kidName}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    playKidPop();
                    setShowEditModal(true);
                  }}
                  title="Đổi tên / nhân vật / màu máy bay Phi Công Nhí"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Đổi tên bé
                </button>
              </div>
              <p className="text-xs sm:text-sm text-sky-100 font-semibold mt-0.5">
                {rankMeta.badgeEmoji} {rankMeta.titleVi} · {JUNIOR_PILOT_TOPICS.length} bài học · {totalStickers} mục 3D cơ bản & chuyên sâu
              </p>
            </div>
          </div>

          {/* Right counters & audio */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-amber-400/25 border border-amber-200/40 font-black text-sm tabular-nums">
              <Star className="w-4 h-4 fill-amber-300 text-amber-200" />
              <span>{juniorProfile.stars}</span>
              <span className="text-xs font-bold text-amber-100">Sao</span>
            </div>
            <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/15 border border-white/25 font-black text-sm tabular-nums">
              <Award className="w-4 h-4 text-emerald-200" />
              <span>
                {juniorProfile.unlockedWordIds.length}/{totalStickers}
              </span>
            </div>
            {quizStreak >= 2 && (
              <div className="flex items-center gap-1 px-3 py-2 rounded-2xl bg-orange-500/35 border border-orange-200/40 font-black text-sm tabular-nums">
                <Flame className="w-4 h-4 text-orange-200" />
                <span>x{quizStreak}</span>
              </div>
            )}
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="p-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mode Tabs — wrap cleanly so all tabs display fully with no horizontal scrollbar */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {modeTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playKidPop();
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-blue-700 shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 0: FULL LESSON ROADMAP (14 LESSONS: FOUNDATION + DEEP VOCAB) */}
      {activeTab === 'lessons' && (
        <div className="space-y-6">
          {/* Overview Strip */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-bold text-sky-600 dark:text-sky-400">
                Lộ trình Tiếng Anh Phi Công Nhí 3D
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                14 Bài Học Từ Cơ Bản Đến Chuyên Sâu
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Bé bắt đầu từ bảng chữ cái A–Z và chữ số 0–20, sau đó chinh phục 10 chủ đề từ vựng 3D phong phú.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-sm tabular-nums shrink-0">
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Cơ bản (A–Z, 0–20)
                </div>
                <div className="text-lg font-black text-sky-600 dark:text-sky-400">
                  {foundationUnlocked} / {foundationCount}
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Từ vựng chuyên sâu
                </div>
                <div className="text-lg font-black text-orange-600 dark:text-orange-400">
                  {deepUnlocked} / {deepCount}
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Tổng tiến độ
                </div>
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {stickerPercent}%
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Foundation Track */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-sky-500" />
                  Phần 1 · Nền Tảng Cơ Bản (Chữ Cái & Chữ Số)
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  4 bài học · 26 chữ cái A–Z kèm từ khóa Phonics và 21 chữ số 0–20 với khối đếm 3D
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {foundationTopics.map(renderLessonCard)}
            </div>
          </section>

          {/* Section 2: Deep Vocabulary Track */}
          <section className="space-y-3.5">
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-orange-500" />
                Phần 2 · Từ Vựng Chuyên Sâu Theo Chủ Đề
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                10 bài học · 65 mô hình 3D xoay 360° về Màu sắc, Hình khối, Động vật, Ẩm thực, Trường lớp, Gia đình và Hàng không
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {deepTopics.map(renderLessonCard)}
            </div>
          </section>
        </div>
      )}

      {/* Track Filter + Topic Selector Strip (Explore / Quiz / Spell) */}
      {isWorldVisible && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: 'all', label: `Tất cả (${JUNIOR_PILOT_TOPICS.length})` },
                  { id: 'foundation', label: 'Chữ cái & Số (4)' },
                  { id: 'deep', label: 'Chuyên sâu (10)' },
                ] as { id: TrackFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    playKidPop();
                    setTrackFilter(f.id);
                    const nextList =
                      f.id === 'foundation'
                        ? foundationTopics
                        : f.id === 'deep'
                          ? deepTopics
                          : JUNIOR_PILOT_TOPICS.map((topic, idx) => ({ topic, idx }));
                    if (nextList.length > 0 && !nextList.some((item) => item.idx === topicIdx)) {
                      handleSelectTopic(nextList[0].idx);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                    trackFilter === f.id
                      ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                playKidPop();
                setActiveTab('lessons');
              }}
              className="text-xs font-extrabold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              Xem toàn bộ lộ trình 14 bài học →
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {visibleStripTopics.map(({ topic, idx }) => {
              const active = idx === topicIdx;
              const topicUnlocked = topic.words.filter((w) => unlockedSet.has(w.id)).length;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => handleSelectTopic(idx)}
                  style={active ? { backgroundColor: topic.color } : undefined}
                  className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-2xl border-2 text-xs sm:text-sm font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'border-transparent text-white shadow-md'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-sky-300 dark:hover:border-sky-700'
                  }`}
                >
                  <span className="text-lg leading-none">{topic.icon}</span>
                  <span>
                    {String(topic.lessonNumber).padStart(2, '0')}. {topic.name}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded-lg tabular-nums ${
                      active
                        ? 'bg-black/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {topicUnlocked}/{topic.words.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3D Interactive Stage + Learning Deck */}
      {isWorldVisible && (
        <div className="space-y-4">
          {/* 3D Canvas Container */}
          <div className="relative h-[320px] sm:h-[380px] lg:h-[430px] w-full rounded-3xl overflow-hidden border-2 border-sky-200 dark:border-slate-700 shadow-lg bg-sky-100 dark:bg-slate-900">
            <JuniorPilotWorld3D
              ref={worldRef}
              mode={activeTab}
              topic={activeTopic}
              activeWordId={activeWord.id}
              quizChoices={quizChoices}
              planeColor={juniorProfile.planeColor}
              onModelTap={handleModelTap}
              onQuizPick={handleQuizPick}
            />

            {/* Solid rgba labels (no backdrop-blur over WebGL canvas) */}
            <div className="pointer-events-none absolute top-3 left-3 px-3 py-1.5 rounded-xl bg-slate-900/75 text-white text-xs font-bold">
              {activeTab === 'quiz'
                ? 'Chạm trực tiếp vào đồ chơi 3D đúng!'
                : 'Kéo xoay 360° · Chạm mô hình 3D để nghe!'}
            </div>

            <div className="pointer-events-none absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/85 text-slate-800 dark:text-slate-100 text-xs font-extrabold shadow-sm">
              Bài {String(activeTopic.lessonNumber).padStart(2, '0')} · {activeTopic.name}
            </div>

            {/* Animated Floating Praise Toast */}
            <AnimatePresence>
              {praise && (
                <motion.div
                  key={praise.id}
                  initial={{ opacity: 0, scale: 0.7, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.85, y: -18 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center px-4"
                >
                  <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-white shadow-xl border-2 border-white/80">
                    <Sparkles className="w-5 h-5 shrink-0" />
                    <div>
                      <div className="text-base font-black leading-tight">
                        {praise.en} +{praise.starsAdded} ⭐
                      </div>
                      <div className="text-xs font-bold text-amber-50">{praise.vi}</div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* MODE 1: EXPLORE 3D */}
          {activeTab === 'explore' && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handlePrevWord}
                  aria-label="Mục trước"
                  className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>

                <div className="flex-1 text-center space-y-1.5 min-w-0">
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    <span className="text-3xl sm:text-4xl">{activeWord.emoji}</span>
                    <span className="text-3xl sm:text-4xl font-black tracking-wide text-slate-900 dark:text-white">
                      {activeWord.displayLabel || activeWord.word}
                    </span>
                  </div>
                  <div className="text-sm sm:text-base font-bold text-sky-600 dark:text-sky-400">
                    {activeWord.phonetic} ·{' '}
                    <span className="text-slate-700 dark:text-slate-200">{activeWord.vi}</span>
                    {unlockedSet.has(activeWord.id) && (
                      <span className="text-amber-600 dark:text-amber-400"> · Đã thu thập ⭐</span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 italic">
                    “{activeWord.example}”
                  </p>

                  {/* Visual counting stars helper for Number lessons */}
                  {activeWord.kind === 'number' && typeof activeWord.countValue === 'number' && (
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-1.5 max-w-md mx-auto">
                      {activeWord.countValue === 0 ? (
                        <span className="text-xs font-bold text-slate-400">
                          Số 0 · Chưa có ngôi sao nào (Zero stars)
                        </span>
                      ) : activeWord.countValue <= 10 ? (
                        Array.from({ length: activeWord.countValue }).map((_, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm"
                          >
                            ⭐
                          </span>
                        ))
                      ) : (
                        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                          <span className="px-2.5 py-1 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 text-cyan-700 dark:text-cyan-300 tabular-nums">
                            {Math.floor(activeWord.countValue / 10)} thanh chục (= {Math.floor(activeWord.countValue / 10) * 10})
                          </span>
                          {activeWord.countValue % 10 > 0 && (
                            <>
                              <span>+</span>
                              <span className="inline-flex items-center gap-0.5">
                                {Array.from({ length: activeWord.countValue % 10 }).map((_, i) => (
                                  <span key={i}>⭐</span>
                                ))}
                                <span className="ml-1 tabular-nums">({activeWord.countValue % 10})</span>
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNextWord}
                  aria-label="Mục tiếp theo"
                  className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playKidPop();
                    speakKidEnglish(activeWord.soundText || activeWord.word);
                    worldRef.current?.triggerHeroBounce(false);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white font-extrabold text-sm whitespace-nowrap shadow-sm transition-colors cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  Đọc chuẩn
                </button>
                {activeWord.kind === 'letter' && (
                  <button
                    type="button"
                    onClick={() => {
                      playKidPop();
                      speakKidLetter(activeWord.letterChar || activeWord.word);
                      worldRef.current?.triggerHeroBounce(false);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-500 hover:bg-indigo-600 text-white font-extrabold text-sm whitespace-nowrap shadow-sm transition-colors cursor-pointer"
                  >
                    🔤 Đọc chữ cái
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playKidPop();
                    speakKidSlow(activeWord.phonicsKeyword || activeWord.displayLabel || activeWord.word);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm whitespace-nowrap shadow-sm transition-colors cursor-pointer"
                >
                  🐢 Đọc chậm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playKidBoing();
                    speakKidEnglish(activeWord.soundText || activeWord.example);
                    worldRef.current?.triggerHeroBounce(true);
                    if (!unlockedSet.has(activeWord.id)) {
                      void recordJuniorPilotReward({
                        current: juniorProfile,
                        addStars: 1,
                        unlockWordId: activeWord.id,
                      }).catch(() => {});
                      showPraiseToast(1);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white font-extrabold text-sm whitespace-nowrap shadow-sm transition-all cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Nhảy múa!
                </button>
              </div>

              {/* Direct Item Selector Grid (super handy for Alphabet A-Z & Numbers 0-20!) */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                {activeTopic.words.map((w, idx) => {
                  const isCurrent = idx === wordIdx;
                  const done = unlockedSet.has(w.id);
                  const chipLabel =
                    w.kind === 'letter'
                      ? w.word
                      : w.kind === 'number'
                        ? String(w.countValue)
                        : `${w.emoji} ${w.displayLabel || w.word}`;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        playKidPop();
                        setWordIdx(idx);
                        speakKidEnglish(w.soundText || w.word);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all tabular-nums cursor-pointer ${
                        isCurrent
                          ? 'bg-sky-500 text-white shadow-sm'
                          : done
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:border-amber-400'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {chipLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODE 2: TOUCH 3D QUIZ */}
          {activeTab === 'quiz' && quizTarget && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-sky-600 dark:text-sky-400">
                    Thử thách Chạm 3D · +1 ⭐ mỗi câu đúng
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-0.5">
                    Bé hãy tìm:{' '}
                    <span className="text-orange-600 dark:text-orange-400">
                      {quizTarget.displayLabel || quizTarget.word}
                    </span>{' '}
                    <span className="text-base font-bold text-slate-500 dark:text-slate-400">
                      ({quizTarget.vi})
                    </span>
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playKidPop();
                      speakKidEnglish(getQuizPromptSpeech(quizTarget));
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white text-sm font-extrabold whitespace-nowrap shadow-sm transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    Nghe lại
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playKidPop();
                      startQuizRound(activeTopic.words, quizTarget.id, true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Câu khác
                  </button>
                </div>
              </div>

              {/* 3 Accessible Choice Buttons synchronized with 3D islands */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {quizChoices.map((choice) => {
                  const isPicked = quizFeedbackId?.id === choice.id;
                  const stateClass = isPicked
                    ? quizFeedbackId.ok
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-sky-400 text-slate-800 dark:text-slate-100';

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={quizLocked}
                      onClick={() => handleQuizPick(choice.id)}
                      className={`flex items-center justify-center gap-3 p-3.5 rounded-2xl border-2 font-extrabold transition-all cursor-pointer disabled:cursor-default ${stateClass}`}
                    >
                      <span className="text-3xl shrink-0">{choice.emoji}</span>
                      <div className="text-left min-w-0">
                        <div className="text-sm font-black truncate">{choice.vi}</div>
                        <div className="text-xs font-semibold opacity-75">
                          Chạm chọn hoặc bấm hình 3D
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODE 3: SPELL (GHÉP CHỮ) */}
          {activeTab === 'spell' && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-4xl">{activeWord.emoji}</span>
                  <div>
                    <div className="text-xs font-bold text-orange-600 dark:text-orange-400">
                      {activeWord.kind === 'letter'
                        ? `Ghép từ Phonics của chữ ${activeWord.letterChar} · +2 ⭐`
                        : activeWord.kind === 'number'
                          ? `Ghép chữ tiếng Anh của số ${activeWord.countValue} · +2 ⭐`
                          : 'Ghép Chữ Tiếng Anh · +2 ⭐ mỗi từ đúng'}
                    </div>
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                      {activeWord.vi}{' '}
                      <span className="text-sm font-bold text-slate-400">
                        ({activeWord.phonetic})
                      </span>
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playKidPop();
                      speakKidEnglish(
                        activeWord.phonicsKeyword || activeWord.displayLabel || activeWord.word
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs sm:text-sm font-extrabold whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    Nghe từ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playKidPop();
                      setSpellShowHint((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                  >
                    {spellShowHint ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    {spellShowHint ? 'Ẩn gợi ý' : 'Hiện gợi ý'}
                  </button>
                  <button
                    type="button"
                    onClick={handleNextWord}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
                  >
                    Đổi từ
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Answer Slots */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {cleanSpellChars.map((expectedChar, idx) => {
                  const filled = spellAnswer[idx];
                  return (
                    <button
                      key={`${activeWord.id}-slot-${idx}`}
                      type="button"
                      disabled={!filled || spellCompleted}
                      onClick={() => handleUndoSpellSlot(idx)}
                      className={`w-11 h-13 sm:w-14 sm:h-16 rounded-2xl border-2 text-2xl sm:text-3xl font-black flex items-center justify-center transition-all ${
                        filled
                          ? spellCompleted
                            ? 'border-emerald-500 bg-emerald-500 text-white shadow-md scale-105'
                            : 'border-sky-500 bg-sky-500 text-white shadow-sm hover:bg-sky-600 cursor-pointer'
                          : 'border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/60 text-slate-300 dark:text-slate-600'
                      }`}
                    >
                      {filled ? filled.char : spellShowHint ? expectedChar : ''}
                    </button>
                  );
                })}
              </div>

              {/* Scrambled Letter Tiles */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {spellTiles.map((tile) => {
                  const shaking = spellShakeUid === tile.uid;
                  return (
                    <motion.button
                      key={tile.uid}
                      type="button"
                      disabled={tile.used || spellCompleted}
                      animate={shaking ? { x: [-6, 6, -5, 5, 0] } : { x: 0 }}
                      transition={{ duration: 0.32 }}
                      onClick={() => handleSpellTilePick(tile)}
                      className={`w-11 h-13 sm:w-14 sm:h-16 rounded-2xl border-2 text-2xl sm:text-3xl font-black transition-all ${
                        tile.used
                          ? 'opacity-25 scale-90 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-default'
                          : shaking
                            ? 'border-rose-500 bg-rose-100 dark:bg-rose-950/60 text-rose-600'
                            : 'border-amber-300 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 shadow-sm hover:-translate-y-0.5 cursor-pointer'
                      }`}
                    >
                      {tile.char}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 4: STICKER BOOK */}
      {activeTab === 'stickers' && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                  Sổ Sticker Bé Ngoan của {juniorProfile.kidName}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Thu thập đủ {totalStickers} sticker chữ cái, chữ số và đồ chơi từ vựng 3D. Nhấn vào bất kỳ sticker nào để học ngay!
                </p>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-2xl font-black text-amber-500">
                  {juniorProfile.unlockedWordIds.length} / {totalStickers}
                </div>
                <div className="text-xs font-bold text-slate-500">{stickerPercent}% bộ sưu tập</div>
              </div>
            </div>

            <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-all duration-500"
                style={{ width: `${stickerPercent}%` }}
              />
            </div>

            {/* Filter tabs */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: 'all', label: `Tất cả (${totalStickers})` },
                  { id: 'foundation', label: `Chữ cái & Số (${foundationCount})` },
                  { id: 'deep', label: `Từ vựng chuyên sâu (${deepCount})` },
                ] as { id: TrackFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    playKidPop();
                    setStickerFilter(f.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                    stickerFilter === f.id
                      ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            {JUNIOR_PILOT_TOPICS.filter(
              (t) => stickerFilter === 'all' || t.track === stickerFilter
            ).map((topic) => (
              <div
                key={topic.id}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm"
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
                    <span className="text-xl">{topic.icon}</span>
                    Bài {String(topic.lessonNumber).padStart(2, '0')} · {topic.name}{' '}
                    <span className="text-xs font-bold text-slate-400">({topic.enName})</span>
                  </h3>
                  <span className="text-xs font-extrabold text-slate-500 tabular-nums">
                    {topic.words.filter((w) => unlockedSet.has(w.id)).length}/{topic.words.length}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                  {topic.words.map((w) => {
                    const unlocked = unlockedSet.has(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => handleJumpToStickerWord(w.id)}
                        className={`p-3 rounded-2xl border-2 text-center transition-all cursor-pointer ${
                          unlocked
                            ? 'border-amber-300 dark:border-amber-600/70 bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/30 dark:to-slate-900 shadow-sm hover:-translate-y-0.5'
                            : 'border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-sky-300'
                        }`}
                      >
                        <div
                          className={`text-3xl mb-1.5 ${unlocked ? '' : 'opacity-30 grayscale'}`}
                        >
                          {unlocked ? w.emoji : '🎁'}
                        </div>
                        <div className="text-xs sm:text-sm font-black text-slate-800 dark:text-white truncate">
                          {w.displayLabel || w.word}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1 mt-0.5 truncate">
                          {unlocked ? (
                            <span className="truncate">{w.vi}</span>
                          ) : (
                            <>
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>Chưa mở</span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODE 5: SEPARATE JUNIOR PILOT LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <JuniorPilotLeaderboard
          entries={kidsLeaderboard}
          myUid={uid}
          loading={lbLoading}
        />
      )}

      {/* Edit Junior Pilot Identity Modal */}
      {showEditModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => {
            if (!submittingIdentity) setShowEditModal(false);
          }}
        >
          <div className="w-full max-w-2xl my-auto" onClick={(e) => e.stopPropagation()}>
            <JuniorPilotSetupGate
              mode="edit"
              mainAccountName={mainAccountName}
              blockedMainNames={blockedMainNames}
              initialKidName={juniorProfile.kidName}
              initialAvatarId={juniorProfile.avatarId}
              initialPlaneColor={juniorProfile.planeColor}
              submitting={submittingIdentity}
              onSubmit={handleUpdateJuniorPilot}
              onCancel={() => setShowEditModal(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
