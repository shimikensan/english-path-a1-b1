import { LESSONS_A1 } from './lessonsA1';
import { LESSONS_A2 } from './lessonsA2';
import type { CaroQuizFilter, CaroQuizQuestion, LessonDoc, VocabularyItem } from '../types';

export const CARO_BOARD_SIZE = 10;
export const CARO_CELL_COUNT = CARO_BOARD_SIZE * CARO_BOARD_SIZE;
export const CARO_WIN_LENGTH = 5;
export const CARO_EMPTY_BOARD = '0'.repeat(CARO_CELL_COUNT);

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
  pool: { item: VocabularyItem; levelId: 'A1' | 'A2' }[],
  field: 'meaningVi' | 'word',
  count = 3
): string[] {
  const targetNorm = normalizeText(target[field]);
  const used = new Set<string>([targetNorm]);
  const out: string[] = [];

  const candidates = shuffleArray(pool);
  for (const candidate of candidates) {
    const raw = candidate.item[field]?.trim();
    if (!raw) continue;
    const norm = normalizeText(raw);
    if (used.has(norm)) continue;
    used.add(norm);
    out.push(raw);
    if (out.length >= count) break;
  }

  return out;
}

function buildA1A2CaroQuestionBank(): CaroQuizQuestion[] {
  const lessons: { lesson: LessonDoc; levelId: 'A1' | 'A2' }[] = [
    ...LESSONS_A1.map((lesson) => ({ lesson, levelId: 'A1' as const })),
    ...LESSONS_A2.map((lesson) => ({ lesson, levelId: 'A2' as const })),
  ];

  const questions: CaroQuizQuestion[] = [];
  const seenPrompts = new Set<string>();

  const vocabPool: { item: VocabularyItem; levelId: 'A1' | 'A2'; topicTitle: string }[] = [];

  for (const { lesson, levelId } of lessons) {
    const topicTitle = lesson.topic || lesson.title;

    // 1. Snappy Lesson Quiz Questions (exclude multi-paragraph reading comprehension)
    for (const q of lesson.quiz || []) {
      if (q.type === 'reading_comprehension' || q.passage) continue;
      if (!q.options || q.options.length !== 4) continue;
      if (q.correctIndex < 0 || q.correctIndex > 3) continue;
      const cleanPrompt = q.question.trim();
      if (!cleanPrompt || seenPrompts.has(cleanPrompt.toLowerCase())) continue;
      seenPrompts.add(cleanPrompt.toLowerCase());
      questions.push({
        id: `caro_q_${q.id}`,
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

    // 2. Grammar Mini-Practice Questions (A1 & A2)
    for (const g of lesson.grammar?.miniPractice || []) {
      if (!g.options || g.options.length !== 4) continue;
      if (g.correctIndex < 0 || g.correctIndex > 3) continue;
      const cleanPrompt = g.prompt.trim();
      if (!cleanPrompt || seenPrompts.has(cleanPrompt.toLowerCase())) continue;
      seenPrompts.add(cleanPrompt.toLowerCase());
      questions.push({
        id: `caro_gr_${g.id}`,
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

    // Collect vocab for En->Vi & Vi->En MCQs
    for (const v of lesson.vocabulary || []) {
      if (!v.word?.trim() || !v.meaningVi?.trim()) continue;
      vocabPool.push({ item: v, levelId, topicTitle });
    }
  }

  // 3. Vocabulary Meanings (En -> Vi and Vi -> En)
  vocabPool.forEach(({ item, levelId, topicTitle }, idx) => {
    const meaningDistractors = pickDistinctDistractors(item, vocabPool, 'meaningVi', 3);
    if (meaningDistractors.length === 3) {
      const tagged = shuffleArray([
        { text: item.meaningVi.trim(), isCorrect: true },
        ...meaningDistractors.map((text) => ({ text, isCorrect: false })),
      ]);
      const correctIndex = tagged.findIndex((o) => o.isCorrect);
      questions.push({
        id: `caro_v_en_${item.id || idx}`,
        levelId,
        category: 'vocabulary',
        prompt: `Từ "${item.word.trim()}" ${item.ipa ? `(${item.ipa}) ` : ''}có nghĩa tiếng Việt là gì?`,
        promptViHint: item.partOfSpeech ? `Từ loại: ${item.partOfSpeech}` : undefined,
        speakTextEn: item.word.trim(),
        options: [tagged[0].text, tagged[1].text, tagged[2].text, tagged[3].text],
        correctIndex,
        explanationVi: `"${item.word.trim()}" nghĩa là "${item.meaningVi.trim()}". Ví dụ: "${item.exampleEn}" (${item.exampleVi})`,
        topicTitle,
      });
    }

    const wordDistractors = pickDistinctDistractors(item, vocabPool, 'word', 3);
    if (wordDistractors.length === 3) {
      const tagged = shuffleArray([
        { text: item.word.trim(), isCorrect: true },
        ...wordDistractors.map((text) => ({ text, isCorrect: false })),
      ]);
      const correctIndex = tagged.findIndex((o) => o.isCorrect);
      questions.push({
        id: `caro_v_vi_${item.id || idx}`,
        levelId,
        category: 'vocabulary',
        prompt: `Từ tiếng Anh nào có nghĩa là "${item.meaningVi.trim()}"?`,
        promptViHint: item.exampleVi ? `Gợi ý câu ví dụ: ${item.exampleVi}` : undefined,
        options: [tagged[0].text, tagged[1].text, tagged[2].text, tagged[3].text],
        correctIndex,
        explanationVi: `"${item.word.trim()}" (${item.ipa || 'A1–A2'}) nghĩa là "${item.meaningVi.trim()}". Ví dụ: "${item.exampleEn}"`,
        topicTitle,
      });
    }
  });

  return questions;
}

let cachedBank: CaroQuizQuestion[] | null = null;

export function getCaroQuizBank(): CaroQuizQuestion[] {
  if (!cachedBank) {
    cachedBank = buildA1A2CaroQuestionBank();
  }
  return cachedBank;
}

export function getCaroQuestionCountByFilter(filter: CaroQuizFilter): number {
  const bank = getCaroQuizBank();
  if (filter === 'mixed') return bank.length;
  return bank.filter((q) => q.levelId === filter).length;
}

/**
 * Draw one A1/A2 multiple-choice question with shuffled options, preferring unseen IDs.
 */
export function drawCaroQuestion(params: {
  filter: CaroQuizFilter;
  usedIds?: ReadonlySet<string>;
}): CaroQuizQuestion {
  const bank = getCaroQuizBank();
  const filtered =
    params.filter === 'mixed' ? bank : bank.filter((q) => q.levelId === params.filter);
  const candidates = filtered.length > 0 ? filtered : bank;
  const unseen = params.usedIds
    ? candidates.filter((q) => !params.usedIds?.has(q.id))
    : candidates;
  const pool = unseen.length > 0 ? unseen : candidates;
  const picked = pool[Math.floor(Math.random() * pool.length)];

  // Re-shuffle answer positions every turn so muscle memory never works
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

export interface CaroBoardEvaluation {
  winnerMark: '1' | '2' | null;
  winningLine: number[];
  isFull: boolean;
}

const DIRECTIONS: readonly [number, number][] = [
  [0, 1], // horizontal
  [1, 0], // vertical
  [1, 1], // diagonal down-right
  [1, -1], // diagonal down-left
];

/**
 * Evaluate a 100-character serialized 10x10 Caro board for 5-in-a-row win or full-board draw.
 */
export function evaluateCaroBoard(boardStr: string): CaroBoardEvaluation {
  if (boardStr.length !== CARO_CELL_COUNT) {
    return { winnerMark: null, winningLine: [], isFull: false };
  }

  for (let row = 0; row < CARO_BOARD_SIZE; row++) {
    for (let col = 0; col < CARO_BOARD_SIZE; col++) {
      const idx = row * CARO_BOARD_SIZE + col;
      const mark = boardStr[idx];
      if (mark !== '1' && mark !== '2') continue;

      for (const [dr, dc] of DIRECTIONS) {
        const line: number[] = [idx];
        let matched = true;
        for (let step = 1; step < CARO_WIN_LENGTH; step++) {
          const nr = row + dr * step;
          const nc = col + dc * step;
          if (nr < 0 || nr >= CARO_BOARD_SIZE || nc < 0 || nc >= CARO_BOARD_SIZE) {
            matched = false;
            break;
          }
          const nextIdx = nr * CARO_BOARD_SIZE + nc;
          if (boardStr[nextIdx] !== mark) {
            matched = false;
            break;
          }
          line.push(nextIdx);
        }
        if (matched && line.length === CARO_WIN_LENGTH) {
          return {
            winnerMark: mark,
            winningLine: line,
            isFull: !boardStr.includes('0'),
          };
        }
      }
    }
  }

  return {
    winnerMark: null,
    winningLine: [],
    isFull: !boardStr.includes('0'),
  };
}

export function setCaroBoardCell(
  boardStr: string,
  cellIndex: number,
  mark: '1' | '2'
): string {
  if (cellIndex < 0 || cellIndex >= CARO_CELL_COUNT) return boardStr;
  return `${boardStr.slice(0, cellIndex)}${mark}${boardStr.slice(cellIndex + 1)}`;
}
