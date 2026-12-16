import { LESSONS_A1 } from './lessonsA1';
import { LESSONS_A2 } from './lessonsA2';
import { LESSONS_B1 } from './lessonsB1';
import { LESSONS_B2 } from './lessonsB2';
import { LESSONS_C1 } from './lessonsC1';
import type { LearnerCEFRLevel, LessonDoc, VocabularyItem } from '../types';

export type DiceFaceValue = 1 | 2 | 3 | 4 | 5 | 6;

export const DICE_FACE_OPTIONS: readonly DiceFaceValue[] = [1, 2, 3, 4, 5, 6] as const;

export const DICE_BET_OPTIONS = [100, 200, 500, 1000, 2000] as const;
export type DiceBetAmount = (typeof DICE_BET_OPTIONS)[number];

export const DICE_CEFR_LEVELS: readonly LearnerCEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;

export const DICE_LEVEL_BONUS_GEMS: Record<LearnerCEFRLevel, number> = {
  A1: 100,
  A2: 200,
  B1: 300,
  B2: 400,
  C1: 500,
};

export const DICE_LEVEL_LABELS: Record<LearnerCEFRLevel, { name: string; desc: string }> = {
  A1: { name: 'A1 · Căn bản', desc: 'Cộng thêm +100 Ngọc khi thắng' },
  A2: { name: 'A2 · Sơ cấp', desc: 'Cộng thêm +200 Ngọc khi thắng' },
  B1: { name: 'B1 · Trung cấp', desc: 'Cộng thêm +300 Ngọc khi thắng' },
  B2: { name: 'B2 · Trung cao cấp', desc: 'Cộng thêm +400 Ngọc khi thắng' },
  C1: { name: 'C1 · Cao cấp', desc: 'Cộng thêm +500 Ngọc khi thắng' },
};

export const DICE_WIN_MULTIPLIER = 3;
export const DICE_MAX_QUIZ_ATTEMPTS = 3;
export const DICE_WIN_EXP = 35;
export const DICE_LOSS_EXP = 5;

export function calculateDiceWinReward(
  betGems: number,
  levelId: LearnerCEFRLevel
): {
  multipliedBet: number;
  levelBonus: number;
  totalGems: number;
} {
  const multipliedBet = betGems * DICE_WIN_MULTIPLIER;
  const levelBonus = DICE_LEVEL_BONUS_GEMS[levelId] ?? 100;
  return {
    multipliedBet,
    levelBonus,
    totalGems: multipliedBet + levelBonus,
  };
}

export interface DiceQuizQuestion {
  id: string;
  levelId: LearnerCEFRLevel;
  category: 'vocabulary' | 'grammar' | 'lesson';
  prompt: string;
  promptViHint?: string;
  speakTextEn?: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
  topicTitle: string;
}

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

function pickDistinctDistractors(
  target: VocabularyItem,
  sameLevelPool: readonly VocabularyItem[],
  fallbackPool: readonly VocabularyItem[],
  field: 'meaningVi' | 'word',
  count = 3
): string[] {
  const targetNorm = normalizeText(target[field]);
  const used = new Set<string>([targetNorm]);
  const out: string[] = [];

  const drawFrom = (pool: readonly VocabularyItem[]) => {
    const candidates = shuffleArray(pool);
    for (const item of candidates) {
      const raw = item[field]?.trim();
      if (!raw) continue;
      const norm = normalizeText(raw);
      if (used.has(norm)) continue;
      used.add(norm);
      out.push(raw);
      if (out.length >= count) break;
    }
  };

  drawFrom(sameLevelPool);
  if (out.length < count) {
    drawFrom(fallbackPool);
  }
  return out;
}

function buildDiceQuestionBank(): Record<LearnerCEFRLevel, DiceQuizQuestion[]> {
  const lessonsByLevel: Record<LearnerCEFRLevel, LessonDoc[]> = {
    A1: LESSONS_A1,
    A2: LESSONS_A2,
    B1: LESSONS_B1,
    B2: LESSONS_B2,
    C1: LESSONS_C1,
  };

  const bank: Record<LearnerCEFRLevel, DiceQuizQuestion[]> = {
    A1: [],
    A2: [],
    B1: [],
    B2: [],
    C1: [],
  };

  const allVocabItems: VocabularyItem[] = [];
  const vocabByLevel: Record<LearnerCEFRLevel, { item: VocabularyItem; topicTitle: string }[]> = {
    A1: [],
    A2: [],
    B1: [],
    B2: [],
    C1: [],
  };

  for (const levelId of DICE_CEFR_LEVELS) {
    const seenPrompts = new Set<string>();
    const list = bank[levelId];

    for (const lesson of lessonsByLevel[levelId]) {
      const topicTitle = lesson.topic || lesson.title;

      // 1. Snappy Lesson Quiz Questions (exclude long reading passages)
      for (const q of lesson.quiz || []) {
        if (q.type === 'reading_comprehension' || q.passage) continue;
        if (!q.options || q.options.length !== 4) continue;
        if (q.correctIndex < 0 || q.correctIndex > 3) continue;
        const cleanPrompt = q.question.trim();
        if (!cleanPrompt || seenPrompts.has(cleanPrompt.toLowerCase())) continue;
        seenPrompts.add(cleanPrompt.toLowerCase());
        list.push({
          id: `dice_${levelId}_q_${q.id}`,
          levelId,
          category: q.type === 'grammar' ? 'grammar' : 'lesson',
          prompt: cleanPrompt,
          options: [
            q.options[0].trim(),
            q.options[1].trim(),
            q.options[2].trim(),
            q.options[3].trim(),
          ],
          correctIndex: q.correctIndex,
          explanationVi: q.explanationVi || 'Hãy ôn lại cấu trúc trong bài học tương ứng.',
          topicTitle,
        });
      }

      // 2. Grammar Mini-Practice Questions
      for (const g of lesson.grammar?.miniPractice || []) {
        if (!g.options || g.options.length !== 4) continue;
        if (g.correctIndex < 0 || g.correctIndex > 3) continue;
        const cleanPrompt = g.prompt.trim();
        if (!cleanPrompt || seenPrompts.has(cleanPrompt.toLowerCase())) continue;
        seenPrompts.add(cleanPrompt.toLowerCase());
        list.push({
          id: `dice_${levelId}_gr_${g.id}`,
          levelId,
          category: 'grammar',
          prompt: cleanPrompt,
          options: [
            g.options[0].trim(),
            g.options[1].trim(),
            g.options[2].trim(),
            g.options[3].trim(),
          ],
          correctIndex: g.correctIndex,
          explanationVi: g.explanationVi || lesson.grammar.summaryVi,
          topicTitle,
        });
      }

      // Collect vocabulary items
      for (const v of lesson.vocabulary || []) {
        if (!v.word?.trim() || !v.meaningVi?.trim()) continue;
        vocabByLevel[levelId].push({ item: v, topicTitle });
        allVocabItems.push(v);
      }
    }
  }

  // 3. Generate En -> Vi and Vi -> En vocabulary MCQs per level
  for (const levelId of DICE_CEFR_LEVELS) {
    const levelEntries = vocabByLevel[levelId];
    const sameLevelItems = levelEntries.map((entry) => entry.item);
    const list = bank[levelId];

    levelEntries.forEach(({ item, topicTitle }, idx) => {
      const meaningDistractors = pickDistinctDistractors(
        item,
        sameLevelItems,
        allVocabItems,
        'meaningVi',
        3
      );
      if (meaningDistractors.length === 3) {
        const tagged = shuffleArray([
          { text: item.meaningVi.trim(), isCorrect: true },
          ...meaningDistractors.map((text) => ({ text, isCorrect: false })),
        ]);
        const correctIndex = tagged.findIndex((o) => o.isCorrect);
        list.push({
          id: `dice_${levelId}_ven_${item.id || idx}`,
          levelId,
          category: 'vocabulary',
          prompt: `Từ "${item.word.trim()}" ${item.ipa ? `(${item.ipa}) ` : ''}có nghĩa tiếng Việt là gì?`,
          promptViHint: item.partOfSpeech ? `Từ loại: ${item.partOfSpeech}` : undefined,
          speakTextEn: item.word.trim(),
          options: [tagged[0].text, tagged[1].text, tagged[2].text, tagged[3].text],
          correctIndex: correctIndex >= 0 ? correctIndex : 0,
          explanationVi: `"${item.word.trim()}" nghĩa là "${item.meaningVi.trim()}". Ví dụ: "${item.exampleEn}" (${item.exampleVi})`,
          topicTitle,
        });
      }

      const wordDistractors = pickDistinctDistractors(
        item,
        sameLevelItems,
        allVocabItems,
        'word',
        3
      );
      if (wordDistractors.length === 3) {
        const tagged = shuffleArray([
          { text: item.word.trim(), isCorrect: true },
          ...wordDistractors.map((text) => ({ text, isCorrect: false })),
        ]);
        const correctIndex = tagged.findIndex((o) => o.isCorrect);
        list.push({
          id: `dice_${levelId}_vvi_${item.id || idx}`,
          levelId,
          category: 'vocabulary',
          prompt: `Từ tiếng Anh nào có nghĩa là "${item.meaningVi.trim()}"?`,
          promptViHint: item.exampleVi ? `Gợi ý câu ví dụ: ${item.exampleVi}` : undefined,
          options: [tagged[0].text, tagged[1].text, tagged[2].text, tagged[3].text],
          correctIndex: correctIndex >= 0 ? correctIndex : 0,
          explanationVi: `"${item.word.trim()}" (${item.ipa || levelId}) nghĩa là "${item.meaningVi.trim()}". Ví dụ: "${item.exampleEn}"`,
          topicTitle,
        });
      }
    });
  }

  return bank;
}

let cachedDiceBank: Record<LearnerCEFRLevel, DiceQuizQuestion[]> | null = null;

export function getDiceQuizBank(): Record<LearnerCEFRLevel, DiceQuizQuestion[]> {
  if (!cachedDiceBank) {
    cachedDiceBank = buildDiceQuestionBank();
  }
  return cachedDiceBank;
}

export function getDiceQuestionCount(levelId: LearnerCEFRLevel): number {
  return getDiceQuizBank()[levelId]?.length ?? 0;
}

/**
 * Draw one multiple-choice question for the requested CEFR level (A1..C1),
 * preferring unseen question IDs and freshly shuffling option order.
 */
export function drawDiceQuizQuestion(
  levelId: LearnerCEFRLevel,
  usedIds?: ReadonlySet<string>
): DiceQuizQuestion {
  const bank = getDiceQuizBank();
  const candidates = bank[levelId]?.length ? bank[levelId] : bank.A1;
  const unseen = usedIds ? candidates.filter((q) => !usedIds.has(q.id)) : candidates;
  const pool = unseen.length > 0 ? unseen : candidates;
  const picked = pool[Math.floor(Math.random() * pool.length)];

  const tagged = shuffleArray(
    picked.options.map((text, index) => ({
      text,
      isCorrect: index === picked.correctIndex,
    }))
  );
  const nextCorrectIndex = tagged.findIndex((item) => item.isCorrect);

  return {
    ...picked,
    options: [tagged[0].text, tagged[1].text, tagged[2].text, tagged[3].text],
    correctIndex: nextCorrectIndex >= 0 ? nextCorrectIndex : 0,
  };
}
