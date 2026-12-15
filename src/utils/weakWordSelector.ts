import type {
  LearnerCEFRLevel,
  LessonDoc,
  QuizResultDoc,
  UserProgressDoc,
  UserVocabularyDoc,
  VocabularyItem,
} from '../types';
import type { StoredPronunciationRecord } from './pronunciationScorer';

export type WeakWordSource =
  | 'pronunciation'
  | 'favorite'
  | 'quiz_weak'
  | 'unlearned'
  | 'custom';

export interface WeakWordCandidate {
  id: string;
  word: string;
  ipa: string;
  meaningVi: string;
  levelId: string;
  lessonId?: string;
  vocabItem?: VocabularyItem;
  lessonDoc?: LessonDoc;
  source: WeakWordSource;
  reasonVi: string;
  priorityScore: number;
  pronunciationBestScore?: number;
}

export interface AdaptiveWeakWordsResult {
  candidates: WeakWordCandidate[];
  counts: {
    all: number;
    pronunciation: number;
    favorite: number;
    quiz_weak: number;
    unlearned: number;
  };
}

/**
 * Aggregates real learner weak-word signals across the app:
 * 1. Low pronunciation recognition scores (< 82%)
 * 2. Saved/favorited words not yet marked learned (and favorited words in general)
 * 3. Vocabulary from lessons where the learner struggled on quizzes (< 75% or wrong answers)
 * 4. Unlearned vocabulary matching the learner's current CEFR level
 */
export function collectLearnerWeakWords(params: {
  lessons: LessonDoc[];
  vocabMap: Record<string, UserVocabularyDoc>;
  progressMap: Record<string, UserProgressDoc>;
  quizResults: QuizResultDoc[];
  pronunciationHistory: Record<string, StoredPronunciationRecord>;
  currentLevel: LearnerCEFRLevel;
}): AdaptiveWeakWordsResult {
  const {
    lessons,
    vocabMap,
    progressMap,
    quizResults,
    pronunciationHistory,
    currentLevel,
  } = params;

  // Build quick lookup from vocabId -> { vocab, lesson }
  const vocabLookup = new Map<string, { vocab: VocabularyItem; lesson: LessonDoc }>();
  const wordKeyLookup = new Map<string, { vocab: VocabularyItem; lesson: LessonDoc }>();
  for (const lesson of lessons) {
    if (lesson.isPublished === false) continue;
    for (const vocab of lesson.vocabulary) {
      vocabLookup.set(vocab.id, { vocab, lesson });
      const key = vocab.word.trim().toLowerCase();
      if (key && !wordKeyLookup.has(key)) {
        wordKeyLookup.set(key, { vocab, lesson });
      }
    }
  }

  // Identify lessons with weak quiz performance
  const weakLessonScores = new Map<string, number>();
  for (const prog of Object.values(progressMap)) {
    if (prog.quizAttempts > 0 && prog.quizBestScore < 75) {
      weakLessonScores.set(prog.lessonId, prog.quizBestScore);
    }
  }
  for (const qr of quizResults) {
    if (qr.score < 75 || qr.wrongAnswers >= 2) {
      const prev = weakLessonScores.get(qr.lessonId);
      if (prev === undefined || qr.score < prev) {
        weakLessonScores.set(qr.lessonId, qr.score);
      }
    }
  }

  const byWordKey = new Map<string, WeakWordCandidate>();

  const upsertCandidate = (cand: WeakWordCandidate) => {
    const key = cand.word.trim().toLowerCase();
    if (!key) return;
    const existing = byWordKey.get(key);
    if (!existing || cand.priorityScore > existing.priorityScore) {
      byWordKey.set(key, cand);
    }
  };

  // Signal 1: Pronunciation weak words (bestScore < 82)
  for (const [vocabId, rec] of Object.entries(pronunciationHistory)) {
    if (!rec || typeof rec.bestScore !== 'number' || rec.bestScore >= 82) continue;
    const found =
      vocabLookup.get(vocabId) || wordKeyLookup.get((rec.word || '').trim().toLowerCase());
    const userState = vocabMap[vocabId];
    const scorePenalty = Math.max(0, 100 - rec.bestScore);
    const priority = 90 + Math.round(scorePenalty * 0.5) + (userState?.isFavorite ? 12 : 0);

    upsertCandidate({
      id: found?.vocab.id || vocabId,
      word: found?.vocab.word || rec.word,
      ipa: found?.vocab.ipa || userState?.ipa || '',
      meaningVi: found?.vocab.meaningVi || userState?.meaningVi || 'Từ cần luyện phát âm lại',
      levelId: found?.lesson.levelId || userState?.levelId || currentLevel,
      lessonId: found?.lesson.lessonId || userState?.lessonId,
      vocabItem: found?.vocab,
      lessonDoc: found?.lesson,
      source: 'pronunciation',
      reasonVi: `Phát âm ${Math.round(rec.bestScore)}/100 · ${rec.attempts} lần thử`,
      priorityScore: priority,
      pronunciationBestScore: Math.round(rec.bestScore),
    });
  }

  // Signal 2: Favorited / Saved words (especially those not yet learned)
  for (const uv of Object.values(vocabMap)) {
    if (!uv.isFavorite) continue;
    const found =
      vocabLookup.get(uv.vocabularyId) || wordKeyLookup.get(uv.word.trim().toLowerCase());
    const unlearnedBoost = uv.isLearned ? 0 : 22;
    upsertCandidate({
      id: uv.vocabularyId,
      word: uv.word,
      ipa: uv.ipa || found?.vocab.ipa || '',
      meaningVi: uv.meaningVi || found?.vocab.meaningVi || '',
      levelId: uv.levelId || found?.lesson.levelId || currentLevel,
      lessonId: uv.lessonId || found?.lesson.lessonId,
      vocabItem: found?.vocab,
      lessonDoc: found?.lesson,
      source: 'favorite',
      reasonVi: uv.isLearned ? 'Từ đã lưu để ôn lại' : 'Đã lưu · Chưa thuộc',
      priorityScore: 72 + unlearnedBoost,
    });
  }

  // Signal 3: Vocabulary from lessons with low quiz scores
  for (const [lessonId, score] of weakLessonScores.entries()) {
    const lesson = lessons.find((l) => l.lessonId === lessonId && l.isPublished !== false);
    if (!lesson) continue;
    for (const vocab of lesson.vocabulary) {
      const uv = vocabMap[vocab.id];
      if (uv?.isLearned) continue;
      upsertCandidate({
        id: vocab.id,
        word: vocab.word,
        ipa: vocab.ipa,
        meaningVi: vocab.meaningVi,
        levelId: lesson.levelId,
        lessonId: lesson.lessonId,
        vocabItem: vocab,
        lessonDoc: lesson,
        source: 'quiz_weak',
        reasonVi: `Bài kiểm tra ${Math.round(score)}% · Cần ôn`,
        priorityScore: 76 + Math.max(0, Math.round((75 - score) * 0.3)),
      });
    }
  }

  // Signal 4: Unlearned words from learner's current CEFR level (and adjacent lessons if needed)
  const levelLessons = lessons.filter(
    (l) => l.isPublished !== false && l.levelId === currentLevel
  );
  const fallbackLessons =
    levelLessons.length > 0 ? levelLessons : lessons.filter((l) => l.isPublished !== false);

  let unlearnedAdded = 0;
  for (const lesson of fallbackLessons) {
    for (const vocab of lesson.vocabulary) {
      const uv = vocabMap[vocab.id];
      if (uv?.isLearned) continue;
      if (byWordKey.has(vocab.word.trim().toLowerCase())) continue;
      upsertCandidate({
        id: vocab.id,
        word: vocab.word,
        ipa: vocab.ipa,
        meaningVi: vocab.meaningVi,
        levelId: lesson.levelId,
        lessonId: lesson.lessonId,
        vocabItem: vocab,
        lessonDoc: lesson,
        source: 'unlearned',
        reasonVi: `Chưa thuộc · ${lesson.levelId}`,
        priorityScore: 45,
      });
      unlearnedAdded += 1;
      if (unlearnedAdded >= 30) break;
    }
    if (unlearnedAdded >= 30) break;
  }

  const candidates = Array.from(byWordKey.values()).sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    return a.word.localeCompare(b.word);
  });

  const counts = {
    all: candidates.length,
    pronunciation: candidates.filter((c) => c.source === 'pronunciation').length,
    favorite: candidates.filter((c) => c.source === 'favorite').length,
    quiz_weak: candidates.filter((c) => c.source === 'quiz_weak').length,
    unlearned: candidates.filter((c) => c.source === 'unlearned').length,
  };

  return { candidates, counts };
}
