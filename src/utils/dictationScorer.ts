export type DictationTokenStatus = 'correct' | 'near' | 'missed' | 'extra';

export interface DictationDiffToken {
  status: DictationTokenStatus;
  expected?: string;
  typed?: string;
}

export interface DictationScoreResult {
  accuracyPercent: number;
  correctWords: number;
  nearWords: number;
  missedWords: number;
  extraWords: number;
  totalExpectedWords: number;
  tokens: DictationDiffToken[];
  verdictVi: string;
}

const CONTRACTION_EXPANSIONS: Record<string, string[]> = {
  "don't": ['do', 'not'],
  "doesn't": ['does', 'not'],
  "didn't": ['did', 'not'],
  "can't": ['can', 'not'],
  "cannot": ['can', 'not'],
  "won't": ['will', 'not'],
  "wouldn't": ['would', 'not'],
  "shouldn't": ['should', 'not'],
  "couldn't": ['could', 'not'],
  "isn't": ['is', 'not'],
  "aren't": ['are', 'not'],
  "wasn't": ['was', 'not'],
  "weren't": ['were', 'not'],
  "haven't": ['have', 'not'],
  "hasn't": ['has', 'not'],
  "hadn't": ['had', 'not'],
  "i'm": ['i', 'am'],
  "you're": ['you', 'are'],
  "we're": ['we', 'are'],
  "they're": ['they', 'are'],
  "he's": ['he', 'is'],
  "she's": ['she', 'is'],
  "it's": ['it', 'is'],
  "that's": ['that', 'is'],
  "there's": ['there', 'is'],
  "let's": ['let', 'us'],
  "i've": ['i', 'have'],
  "we've": ['we', 'have'],
  "they've": ['they', 'have'],
  "you've": ['you', 'have'],
  "i'll": ['i', 'will'],
  "you'll": ['you', 'will'],
  "we'll": ['we', 'will'],
  "they'll": ['they', 'will'],
  "he'll": ['he', 'will'],
  "she'll": ['she', 'will'],
  "i'd": ['i', 'would'],
  "you'd": ['you', 'would'],
  "we'd": ['we', 'would'],
  "they'd": ['they', 'would'],
};

function normalizeWord(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
}

function tokenizeDisplayAndNorm(text: string): Array<{ display: string; norm: string }> {
  const rawTokens = text
    .trim()
    .replace(/[—–]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const result: Array<{ display: string; norm: string }> = [];
  for (const raw of rawTokens) {
    const norm = normalizeWord(raw);
    if (!norm) continue;
    const expanded = CONTRACTION_EXPANSIONS[norm];
    if (expanded) {
      // Keep display compact on first token or split cleanly for alignment fairness
      result.push({ display: raw.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, ''), norm: expanded.join('') });
    } else {
      result.push({ display: raw.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, ''), norm });
    }
  }
  return result;
}

function normalizeSentenceForContractions(text: string): Array<{ display: string; norm: string }> {
  // Collapse expanded forms like "do not" when matching against "don't" by normalizing individual words
  const tokens = tokenizeDisplayAndNorm(text);
  // Also normalize pairs like ["do", "not"] -> "donot" only when needed? Better: keep simple word-level comparison
  // while expanding contractions on BOTH sides into 2 words so "don't" === "do not" cleanly!
  const out: Array<{ display: string; norm: string }> = [];
  const rawTokens = text
    .trim()
    .replace(/[—–]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const raw of rawTokens) {
    const displayClean = raw.replace(/^[^A-Za-z0-9'’-]+|[^A-Za-z0-9'’-]+$/g, '') || raw;
    const norm = normalizeWord(raw);
    if (!norm) continue;
    const expanded = CONTRACTION_EXPANSIONS[norm];
    if (expanded) {
      out.push({ display: displayClean, norm: expanded[0] });
      out.push({ display: `(${expanded[1]})`, norm: expanded[1] });
    } else {
      out.push({ display: displayClean, norm });
    }
  }
  // Fallback if tokens empty
  return out.length > 0 ? out : tokens;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function isNearSpellingMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen <= 2) return false;
  const dist = levenshtein(a, b);
  if (maxLen <= 4) return dist <= 1;
  return dist <= 2;
}

/**
 * Computes word-level alignment (Needleman-Wunsch / edit alignment) between
 * expected transcript and learner's typed dictation, distinguishing exact hits,
 * minor spelling/homophone slips, missed words, and extra inserted words.
 */
export function evaluateDictation(expectedText: string, typedText: string): DictationScoreResult {
  const exp = normalizeSentenceForContractions(expectedText);
  const typ = normalizeSentenceForContractions(typedText);

  const m = exp.length;
  const n = typ.length;

  if (m === 0) {
    return {
      accuracyPercent: 100,
      correctWords: 0,
      nearWords: 0,
      missedWords: 0,
      extraWords: 0,
      totalExpectedWords: 0,
      tokens: [],
      verdictVi: 'Hoàn hảo!',
    };
  }

  // Dynamic programming alignment maximizing match score
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  const trace: Array<Array<'diag' | 'up' | 'left'>> = Array.from({ length: m + 1 }, () =>
    new Array<'diag' | 'up' | 'left'>(n + 1).fill('up')
  );

  for (let i = 1; i <= m; i += 1) {
    dp[i][0] = -i * 2;
    trace[i][0] = 'up';
  }
  for (let j = 1; j <= n; j += 1) {
    dp[0][j] = -j * 2;
    trace[0][j] = 'left';
  }

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const eNorm = exp[i - 1].norm;
      const tNorm = typ[j - 1].norm;
      const matchScore =
        eNorm === tNorm ? 4 : isNearSpellingMatch(eNorm, tNorm) ? 2 : -3;

      const diag = dp[i - 1][j - 1] + matchScore;
      const up = dp[i - 1][j] - 2; // missed expected word
      const left = dp[i][j - 1] - 2; // extra typed word

      if (diag >= up && diag >= left) {
        dp[i][j] = diag;
        trace[i][j] = 'diag';
      } else if (up >= left) {
        dp[i][j] = up;
        trace[i][j] = 'up';
      } else {
        dp[i][j] = left;
        trace[i][j] = 'left';
      }
    }
  }

  const reversed: DictationDiffToken[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const dir = trace[i][j];
    if (i > 0 && j > 0 && dir === 'diag') {
      const eItem = exp[i - 1];
      const tItem = typ[j - 1];
      if (eItem.norm === tItem.norm) {
        reversed.push({ status: 'correct', expected: eItem.display, typed: tItem.display });
      } else if (isNearSpellingMatch(eItem.norm, tItem.norm)) {
        reversed.push({ status: 'near', expected: eItem.display, typed: tItem.display });
      } else {
        // Distinct substitution: show as missed + extra for crystal-clear feedback
        reversed.push({ status: 'extra', typed: tItem.display });
        reversed.push({ status: 'missed', expected: eItem.display });
      }
      i -= 1;
      j -= 1;
    } else if (i > 0 && (j === 0 || dir === 'up')) {
      reversed.push({ status: 'missed', expected: exp[i - 1].display });
      i -= 1;
    } else {
      reversed.push({ status: 'extra', typed: typ[j - 1].display });
      j -= 1;
    }
  }

  const tokens = reversed.reverse().filter((t) => {
    // Hide synthetic second-half contraction marker "(not)" when it was an exact match
    if (t.status === 'correct' && t.expected?.startsWith('(') && t.expected.endsWith(')')) {
      return false;
    }
    return true;
  });

  // Compute counts on meaningful displayed expected tokens
  let correctWords = 0;
  let nearWords = 0;
  let missedWords = 0;
  let extraWords = 0;

  for (const tok of tokens) {
    if (tok.status === 'correct') correctWords += 1;
    else if (tok.status === 'near') nearWords += 1;
    else if (tok.status === 'missed') missedWords += 1;
    else if (tok.status === 'extra') extraWords += 1;
  }

  const totalExpectedWords = correctWords + nearWords + missedWords;
  const rawScore =
    totalExpectedWords > 0
      ? ((correctWords + nearWords * 0.6 - extraWords * 0.25) / totalExpectedWords) * 100
      : 0;
  const accuracyPercent = Math.max(0, Math.min(100, Math.round(rawScore)));

  let verdictVi = 'Cần nghe lại chậm hơn (0.85x) và chú ý các từ bị nối âm.';
  if (accuracyPercent >= 95) {
    verdictVi = 'Tuyệt vời! Bạn bắt trọn gần như toàn bộ câu tự nhiên.';
  } else if (accuracyPercent >= 80) {
    verdictVi = 'Khá chắc tai! Chỉ sót vài âm nhẹ hoặc lỗi chính tả nhỏ.';
  } else if (accuracyPercent >= 60) {
    verdictVi = 'Khá tốt! Hãy xem các từ bị bỏ sót bên dưới và nghe lại 1 lượt nữa.';
  }

  return {
    accuracyPercent,
    correctWords,
    nearWords,
    missedWords,
    extraWords,
    totalExpectedWords,
    tokens,
    verdictVi,
  };
}

/**
 * Generates a progressive first-letter masked hint string, e.g.
 * "We're gonna check it out." -> "W____ g____ c____ i_ o__."
 */
export function buildFirstLetterHint(sentence: string): string {
  return sentence
    .split(/\s+/)
    .map((tok) => {
      const m = tok.match(/^([^A-Za-z0-9]*)([A-Za-z0-9'’]+)([^A-Za-z0-9]*)$/);
      if (!m) return tok;
      const [, prefix, core, suffix] = m;
      if (core.length <= 1) return `${prefix}${core}${suffix}`;
      const masked = core[0] + '_'.repeat(Math.min(7, core.length - 1));
      return `${prefix}${masked}${suffix}`;
    })
    .join(' ');
}
