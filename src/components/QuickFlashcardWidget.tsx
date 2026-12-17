import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Mic,
  RotateCcw,
  Shuffle,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LearnerCEFRLevel, LessonDoc, PartOfSpeech, VocabularyItem } from '../types';
import { playCorrectBeep } from '../utils/cockpitAudio';
import { speakEnglish } from '../utils/speech';
import { PronunciationCoachModal } from './PronunciationCoachModal';

interface QuickFlashcardWidgetProps {
  onOpenLesson: (lessonId: string) => void;
  onOpenPractice: () => void;
}

type DeckMode = 'random' | 'level' | 'unlearned' | 'saved';

interface FlashcardEntry {
  lesson: LessonDoc;
  vocab: VocabularyItem;
}

const SPRINT_DECK_SIZE = 12;

const POS_SHORT_VI: Record<PartOfSpeech, string> = {
  noun: 'Danh từ (n.)',
  verb: 'Động từ (v.)',
  adjective: 'Tính từ (adj.)',
  adverb: 'Trạng từ (adv.)',
  phrase: 'Cụm từ',
  preposition: 'Giới từ (prep.)',
  conjunction: 'Liên từ (conj.)',
  pronoun: 'Đại từ (pron.)',
};

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function QuickFlashcardWidget({
  onOpenLesson,
  onOpenPractice,
}: QuickFlashcardWidgetProps) {
  const { profile, lessons, vocabMap, toggleVocabState, addToast } = useApp();
  const currentLevel: LearnerCEFRLevel = profile?.currentLevel || 'A1';

  const [deckMode, setDeckMode] = useState<DeckMode>('random');
  const [shuffleNonce, setShuffleNonce] = useState(0);
  const [deck, setDeck] = useState<FlashcardEntry[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sprintCompleted, setSprintCompleted] = useState(false);
  const [speakingTarget, setSpeakingTarget] = useState<'word' | 'example' | null>(null);
  const [savingAction, setSavingAction] = useState<'learned' | 'favorite' | null>(null);
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  const [rememberedIds, setRememberedIds] = useState<string[]>([]);
  const [coachOpen, setCoachOpen] = useState(false);

  // Ref to read latest vocabMap during deck generation without reshuffling on every mark-learned click
  const vocabMapRef = useRef(vocabMap);
  vocabMapRef.current = vocabMap;

  const allPublishedEntries = useMemo<FlashcardEntry[]>(() => {
    const list: FlashcardEntry[] = [];
    for (const lesson of lessons) {
      if (lesson.isPublished === false || !lesson.vocabulary.length) continue;
      for (const vocab of lesson.vocabulary) {
        list.push({ lesson, vocab });
      }
    }
    return list;
  }, [lessons]);

  const savedCount = useMemo(
    () => allPublishedEntries.filter((e) => Boolean(vocabMap[e.vocab.id]?.isFavorite)).length,
    [allPublishedEntries, vocabMap]
  );

  const unlearnedCount = useMemo(
    () => allPublishedEntries.filter((e) => !vocabMap[e.vocab.id]?.isLearned).length,
    [allPublishedEntries, vocabMap]
  );

  // Build a fresh randomized deck on mount, mode change, or manual reshuffle
  useEffect(() => {
    if (allPublishedEntries.length === 0) {
      setDeck([]);
      return;
    }

    const latestVocabMap = vocabMapRef.current;
    let pool: FlashcardEntry[] = [];

    if (deckMode === 'level') {
      pool = allPublishedEntries.filter((e) => e.lesson.levelId === currentLevel);
    } else if (deckMode === 'unlearned') {
      pool = allPublishedEntries.filter((e) => !latestVocabMap[e.vocab.id]?.isLearned);
    } else if (deckMode === 'saved') {
      pool = allPublishedEntries.filter((e) => Boolean(latestVocabMap[e.vocab.id]?.isFavorite));
    } else {
      // 'random': smart blend prioritizing current level & unlearned words with variety across levels
      const currentLevelUnlearned = shuffleArray(
        allPublishedEntries.filter(
          (e) => e.lesson.levelId === currentLevel && !latestVocabMap[e.vocab.id]?.isLearned
        )
      );
      const otherRandom = shuffleArray(
        allPublishedEntries.filter(
          (e) => e.lesson.levelId !== currentLevel || Boolean(latestVocabMap[e.vocab.id]?.isLearned)
        )
      );
      const targetLocalCount = Math.min(7, currentLevelUnlearned.length);
      pool = shuffleArray([
        ...currentLevelUnlearned.slice(0, targetLocalCount),
        ...otherRandom.slice(0, SPRINT_DECK_SIZE - targetLocalCount),
      ]);
    }

    const selected =
      deckMode === 'random'
        ? pool.slice(0, SPRINT_DECK_SIZE)
        : shuffleArray(pool).slice(0, SPRINT_DECK_SIZE);

    setDeck(selected);
    setCurrentIndex(0);
    setIsFlipped(false);
    setSprintCompleted(false);
  }, [allPublishedEntries, deckMode, currentLevel, shuffleNonce]);

  const currentEntry = deck[currentIndex] ?? null;

  const handleSpeak = useCallback((text: string, target: 'word' | 'example') => {
    setSpeakingTarget(target);
    speakEnglish(text, {
      accent: 'en-US',
      rate: target === 'word' ? 0.88 : 0.94,
      onEnd: () => setSpeakingTarget(null),
    });
  }, []);

  const advanceCard = useCallback(() => {
    setIsFlipped(false);
    setSpeakingTarget(null);
    if (currentIndex + 1 >= deck.length) {
      setSprintCompleted(true);
    } else {
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentIndex, deck.length]);

  const handlePrevCard = useCallback(() => {
    if (deck.length <= 1) return;
    setSprintCompleted(false);
    setIsFlipped(false);
    setSpeakingTarget(null);
    setCurrentIndex((prev) => (prev === 0 ? deck.length - 1 : prev - 1));
  }, [deck.length]);

  const handleNextCard = useCallback(() => {
    if (deck.length <= 1) return;
    setSprintCompleted(false);
    setIsFlipped(false);
    setSpeakingTarget(null);
    setCurrentIndex((prev) => (prev + 1) % deck.length);
  }, [deck.length]);

  const handleReshuffle = useCallback(() => {
    setSpeakingTarget(null);
    setShuffleNonce((prev) => prev + 1);
  }, []);

  const handleReviewAgain = useCallback(() => {
    if (!currentEntry) return;
    const vocabId = currentEntry.vocab.id;
    setReviewedIds((prev) => (prev.includes(vocabId) ? prev : [...prev, vocabId]));

    // Re-queue this card a few positions ahead if it isn't already the last card
    if (deck.length > 2 && currentIndex < deck.length - 1) {
      setDeck((prev) => {
        const copy = [...prev];
        const insertAt = Math.min(copy.length, currentIndex + 4);
        copy.splice(insertAt, 0, currentEntry);
        return copy.slice(0, SPRINT_DECK_SIZE + 4);
      });
    }
    advanceCard();
  }, [currentEntry, deck.length, currentIndex, advanceCard]);

  const handleMarkRemembered = async () => {
    if (!currentEntry || savingAction !== null) return;
    const { lesson, vocab } = currentEntry;
    const alreadyLearned = Boolean(vocabMap[vocab.id]?.isLearned);

    setReviewedIds((prev) => (prev.includes(vocab.id) ? prev : [...prev, vocab.id]));
    setRememberedIds((prev) => (prev.includes(vocab.id) ? prev : [...prev, vocab.id]));

    if (!alreadyLearned) {
      setSavingAction('learned');
      try {
        await toggleVocabState(lesson, vocab, { isLearned: true });
        playCorrectBeep();
      } catch {
        addToast('error', 'Không thể lưu trạng thái đã thuộc lúc này.');
      } finally {
        setSavingAction(null);
      }
    } else {
      playCorrectBeep();
    }

    advanceCard();
  };

  const handleToggleFavorite = async () => {
    if (!currentEntry || savingAction !== null) return;
    const { lesson, vocab } = currentEntry;
    const nextFav = !Boolean(vocabMap[vocab.id]?.isFavorite);
    setSavingAction('favorite');
    try {
      await toggleVocabState(lesson, vocab, { isFavorite: nextFav });
      addToast(
        'info',
        nextFav
          ? `Đã lưu "${vocab.word}" vào danh sách Từ đã lưu.`
          : `Đã bỏ lưu "${vocab.word}".`
      );
    } catch {
      addToast('error', 'Không thể cập nhật trạng thái lưu từ lúc này.');
    } finally {
      setSavingAction(null);
    }
  };

  if (allPublishedEntries.length === 0) return null;

  const isCurrentLearned = currentEntry ? Boolean(vocabMap[currentEntry.vocab.id]?.isLearned) : false;
  const isCurrentFavorite = currentEntry ? Boolean(vocabMap[currentEntry.vocab.id]?.isFavorite) : false;
  const posLabel = currentEntry
    ? POS_SHORT_VI[currentEntry.vocab.partOfSpeech] || currentEntry.vocab.partOfSpeech
    : '';
  const deckProgressPct =
    deck.length > 0
      ? sprintCompleted
        ? 100
        : Math.round(((currentIndex + 1) / deck.length) * 100)
      : 0;

  const modeTabs: Array<{ id: DeckMode; label: string }> = [
    { id: 'random', label: 'Ngẫu nhiên' },
    { id: 'level', label: `CEFR ${currentLevel}` },
    { id: 'unlearned', label: `Chưa thuộc (${unlearnedCount})` },
    { id: 'saved', label: `Đã lưu (${savedCount})` },
  ];

  return (
    <section
      aria-label="Flashcard lật nhanh ôn tập từ vựng"
      className="bg-white dark:bg-slate-900 cockpit-radar-panel p-4 sm:p-6 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#FF6B00]/12 border border-[#FF6B00]/35 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
              Flashcard lật nhanh ôn từ vựng
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Mỗi lần mở ứng dụng sẽ trộn bộ {SPRINT_DECK_SIZE} từ ngẫu nhiên · Phiên này đã ôn{' '}
              <strong className="font-semibold text-slate-800 dark:text-slate-200">
                {reviewedIds.length}
              </strong>{' '}
              từ
              {rememberedIds.length > 0 && (
                <>
                  {' '}
                  · Nhớ tốt{' '}
                  <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {rememberedIds.length}
                  </strong>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Deck Mode Segmented Controls */}
        <div className="grid grid-cols-2 sm:inline-flex sm:flex-wrap sm:items-center gap-1.5 sm:gap-1 p-1.5 sm:p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl w-full sm:w-auto shrink-0">
          {modeTabs.map((tab) => {
            const active = deckMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDeckMode(tab.id)}
                className={`min-w-0 inline-flex items-center justify-center text-center min-h-[38px] sm:min-h-0 px-2.5 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate cursor-pointer tabular-nums ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Thin Sprint Progress Indicator */}
      {deck.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FF6B00] to-[#FF9A3C] rounded-full transition-all duration-300"
              style={{ width: `${deckProgressPct}%` }}
            />
          </div>
          <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            {sprintCompleted ? deck.length : currentIndex + 1}/{deck.length}
          </span>
        </div>
      )}

      {/* Body: Empty State vs Sprint Completed vs 3D Flip Flashcard */}
      {deck.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 sm:p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {deckMode === 'saved'
              ? 'Bạn chưa lưu từ vựng nào vào danh sách yêu thích.'
              : deckMode === 'unlearned'
                ? 'Tuyệt vời! Bạn đã đánh dấu thuộc toàn bộ từ vựng hiện có.'
                : 'Chưa có từ vựng trong mục này.'}
          </p>
          <button
            type="button"
            onClick={() => setDeckMode('random')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Chuyển sang bộ từ ngẫu nhiên
          </button>
        </div>
      ) : sprintCompleted ? (
        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-6 sm:p-8 text-center space-y-3.5">
          <div className="w-11 h-11 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Hoàn thành lượt lật nhanh {deck.length} từ vựng!
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
              Phiên này bạn đã ôn {reviewedIds.length} từ và ghi nhớ tốt {rememberedIds.length} từ.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleReshuffle}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" />
              Trộn bộ {SPRINT_DECK_SIZE} từ mới
            </button>
            <button
              type="button"
              onClick={onOpenPractice}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Vào khu Luyện tập đầy đủ
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : currentEntry ? (
        <div className="space-y-3.5">
          {/* 3D Flip Card Stage */}
          <div className="[perspective:1200px]">
            <div
              role="button"
              tabIndex={0}
              aria-pressed={isFlipped}
              aria-label={
                isFlipped
                  ? `Mặt sau thẻ ${currentEntry.vocab.word}: ${currentEntry.vocab.meaningVi}. Nhấn để lật lại mặt trước`
                  : `Mặt trước thẻ ${currentEntry.vocab.word}. Nhấn để lật xem nghĩa tiếng Việt`
              }
              onClick={() => setIsFlipped((prev) => !prev)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  setIsFlipped((prev) => !prev);
                }
              }}
              className={`relative w-full min-h-[228px] sm:min-h-[244px] cursor-pointer select-none rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] [transform-style:preserve-3d] transition-transform duration-300 ease-out motion-reduce:transition-none ${
                isFlipped ? '[transform:rotateY(180deg)]' : '[transform:rotateY(0deg)]'
              }`}
            >
              {/* FRONT FACE: English Word + IPA + Audio */}
              <div className="absolute inset-0 [backface-visibility:hidden] rounded-2xl border border-slate-200 dark:border-slate-700/90 bg-gradient-to-br from-slate-50 via-white to-orange-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-[#132238] p-4 sm:p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <span className="font-bold text-[#D94E00] dark:text-[#FF8524] shrink-0">
                      {currentEntry.lesson.levelId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{posLabel}</span>
                    <span className="hidden sm:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="hidden sm:inline truncate">{currentEntry.lesson.topic}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isCurrentLearned && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã thuộc
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleFavorite();
                      }}
                      disabled={savingAction !== null}
                      aria-label={isCurrentFavorite ? 'Bỏ lưu từ này' : 'Lưu từ này để ôn tập'}
                      title={isCurrentFavorite ? 'Đã lưu' : 'Lưu ôn tập'}
                      className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                        isCurrentFavorite
                          ? 'border-[#FF6B00]/50 bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isCurrentFavorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>

                <div className="text-center space-y-2 my-auto py-3">
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    <h4 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight break-words">
                      {currentEntry.vocab.word}
                    </h4>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSpeak(currentEntry.vocab.word, 'word');
                      }}
                      aria-label={`Nghe phát âm ${currentEntry.vocab.word}`}
                      title="Nghe phát âm tiếng Anh"
                      className={`p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                        speakingTarget === 'word'
                          ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                          : 'border-[#FF6B00]/35 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/20'
                      }`}
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCoachOpen(true);
                      }}
                      aria-label={`Chấm phát âm ${currentEntry.vocab.word}`}
                      title="Chấm điểm phát âm bằng giọng nói"
                      className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:border-[#FF6B00]/50 hover:text-[#D94E00] dark:hover:text-[#FF8524] transition-colors cursor-pointer shrink-0"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  </div>
                  {currentEntry.vocab.ipa && (
                    <p className="text-sm sm:text-base font-mono font-semibold text-[#D94E00] dark:text-[#FF8524]">
                      {currentEntry.vocab.ipa}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Nhấn vào thẻ để lật xem nghĩa tiếng Việt &amp; ví dụ</span>
                </div>
              </div>

              {/* BACK FACE: Vietnamese Meaning + Example Sentence */}
              <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] rounded-2xl border border-[#FF6B00]/45 bg-gradient-to-br from-orange-50/70 via-white to-slate-50 dark:from-[#16263D] dark:via-slate-900 dark:to-slate-950 p-4 sm:p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#D94E00] dark:text-[#FF8524] truncate">
                    {currentEntry.vocab.word}
                    {currentEntry.vocab.ipa ? ` · ${currentEntry.vocab.ipa}` : ''}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {currentEntry.vocab.exampleEn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSpeak(currentEntry.vocab.exampleEn, 'example');
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          speakingTarget === 'example'
                            ? 'bg-[#FF6B00] text-white'
                            : 'text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/12'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Nghe ví dụ
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenLesson(currentEntry.lesson.lessonId);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Mở bài
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 my-auto py-2">
                  <p className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug text-center">
                    {currentEntry.vocab.meaningVi}
                  </p>
                  {currentEntry.vocab.exampleEn && (
                    <div className="rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-center space-y-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                        &ldquo;{currentEntry.vocab.exampleEn}&rdquo;
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {currentEntry.vocab.exampleVi}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Nhấn thẻ để lật lại mặt tiếng Anh</span>
                </div>
              </div>
            </div>
          </div>

          {/* Controls Bar: Recall Feedback + Navigation */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            {/* Left: Prev / Next / Shuffle */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevCard}
                disabled={deck.length <= 1}
                aria-label="Thẻ trước"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextCard}
                disabled={deck.length <= 1}
                aria-label="Thẻ tiếp theo"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReshuffle}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00]/50 hover:text-[#D94E00] dark:hover:text-[#FF8524] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Trộn ngẫu nhiên
              </button>
            </div>

            {/* Right: Self-Assessment Recall Buttons */}
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={handleReviewAgain}
                disabled={savingAction !== null}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/18 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                Cần ôn lại
              </button>
              <button
                type="button"
                onClick={() => void handleMarkRemembered()}
                disabled={savingAction !== null}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap shadow-xs cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {isCurrentLearned ? 'Đã nhớ · Tiếp' : 'Đã nhớ (+Thuộc)'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <PronunciationCoachModal
        isOpen={coachOpen && Boolean(currentEntry)}
        onClose={() => setCoachOpen(false)}
        vocab={currentEntry?.vocab ?? null}
        lesson={currentEntry?.lesson ?? null}
      />
    </section>
  );
}
