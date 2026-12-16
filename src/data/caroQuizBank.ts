import { LESSONS_A1 } from './lessonsA1';
import { LESSONS_A2 } from './lessonsA2';
import type { CaroQuizFilter, CaroQuizQuestion, LessonDoc, VocabularyItem } from '../types';

export const CARO_BOARD_SIZE = 10;
export const CARO_MIN_BOARD_SIZE = 10;
export const CARO_MAX_BOARD_SIZE = 24;
export const CARO_EXPAND_STEP = 2;
export const CARO_CELL_COUNT = CARO_BOARD_SIZE * CARO_BOARD_SIZE;
export const CARO_WIN_LENGTH = 5;
export const CARO_EMPTY_BOARD = '0'.repeat(CARO_CELL_COUNT);

export const CARO_VALID_BOARD_SIZES = [10, 12, 14, 16, 18, 20, 22, 24] as const;

export function getCaroBoardSize(boardStr: string | undefined | null): number {
  if (typeof boardStr !== 'string') return CARO_BOARD_SIZE;
  const n = Math.round(Math.sqrt(boardStr.length));
  if (
    n * n === boardStr.length &&
    n >= CARO_MIN_BOARD_SIZE &&
    n <= CARO_MAX_BOARD_SIZE &&
    (n - CARO_MIN_BOARD_SIZE) % CARO_EXPAND_STEP === 0
  ) {
    return n;
  }
  return CARO_BOARD_SIZE;
}

export function isValidCaroBoardString(boardStr: unknown): boardStr is string {
  if (typeof boardStr !== 'string') return false;
  const n = Math.round(Math.sqrt(boardStr.length));
  if (
    n * n !== boardStr.length ||
    n < CARO_MIN_BOARD_SIZE ||
    n > CARO_MAX_BOARD_SIZE ||
    (n - CARO_MIN_BOARD_SIZE) % CARO_EXPAND_STEP !== 0
  ) {
    return false;
  }
  return /^[012]+$/.test(boardStr);
}

export function isCaroEdgeCell(cellIndex: number, boardSize: number): boolean {
  if (cellIndex < 0 || cellIndex >= boardSize * boardSize) return false;
  const row = Math.floor(cellIndex / boardSize);
  const col = cellIndex % boardSize;
  return row === 0 || row === boardSize - 1 || col === 0 || col === boardSize - 1;
}

export function remapCaroIndexAfterExpand(
  cellIndex: number,
  oldSize: number,
  ringPad = 1
): number {
  if (cellIndex < 0 || cellIndex >= oldSize * oldSize) return -1;
  const newSize = oldSize + ringPad * 2;
  const row = Math.floor(cellIndex / oldSize);
  const col = cellIndex % oldSize;
  return (row + ringPad) * newSize + (col + ringPad);
}

/**
 * Expand an N x N board by adding 1 empty ring on all 4 sides -> (N + 2) x (N + 2),
 * preserving every existing mark at (r + 1, c + 1).
 */
export function expandCaroBoardByRing(boardStr: string): {
  board: string;
  newSize: number;
  expanded: boolean;
} {
  const oldSize = getCaroBoardSize(boardStr);
  if (oldSize >= CARO_MAX_BOARD_SIZE || boardStr.length !== oldSize * oldSize) {
    return { board: boardStr, newSize: oldSize, expanded: false };
  }
  const newSize = oldSize + CARO_EXPAND_STEP;
  const emptyRow = '0'.repeat(newSize);
  const rows: string[] = [emptyRow];
  for (let r = 0; r < oldSize; r++) {
    rows.push(`0${boardStr.slice(r * oldSize, (r + 1) * oldSize)}0`);
  }
  rows.push(emptyRow);
  return {
    board: rows.join(''),
    newSize,
    expanded: true,
  };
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
 * Evaluate a serialized N x N Caro board (10x10 up to 24x24) for 5-in-a-row win or full-board draw.
 */
export function evaluateCaroBoard(boardStr: string): CaroBoardEvaluation {
  if (!isValidCaroBoardString(boardStr)) {
    return { winnerMark: null, winningLine: [], isFull: false };
  }
  const boardSize = getCaroBoardSize(boardStr);

  for (let row = 0; row < boardSize; row++) {
    for (let col = 0; col < boardSize; col++) {
      const idx = row * boardSize + col;
      const mark = boardStr[idx];
      if (mark !== '1' && mark !== '2') continue;

      for (const [dr, dc] of DIRECTIONS) {
        const line: number[] = [idx];
        let matched = true;
        for (let step = 1; step < CARO_WIN_LENGTH; step++) {
          const nr = row + dr * step;
          const nc = col + dc * step;
          if (nr < 0 || nr >= boardSize || nc < 0 || nc >= boardSize) {
            matched = false;
            break;
          }
          const nextIdx = nr * boardSize + nc;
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
  if (cellIndex < 0 || cellIndex >= boardStr.length) return boardStr;
  return `${boardStr.slice(0, cellIndex)}${mark}${boardStr.slice(cellIndex + 1)}`;
}
