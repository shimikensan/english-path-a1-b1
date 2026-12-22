import type { SpeechAccent } from './speech';
import {
  beginAudioSessionRecord,
  endAudioSessionRecord,
  getSharedAudioContext,
} from './mobileAudio';
import { parseApiJsonResponse } from './safeJsonResponse';

export type PronunciationGrade = 'excellent' | 'good' | 'fair' | 'needs_practice';

export type WordMatchStatus = 'exact' | 'close' | 'missed';

export interface WordComparisonItem {
  target: string;
  spoken: string | null;
  status: WordMatchStatus;
  similarity: number;
}

export interface PronunciationEvaluation {
  score: number; // 0 - 100
  grade: PronunciationGrade;
  gradeLabelVi: string;
  feedbackVi: string;
  phoneticTipVi: string;
  transcript: string;
  bestAlternative: string;
  confidence: number; // 0 - 1
  wordBreakdown: WordComparisonItem[];
  passed: boolean; // score >= 80
  accent: SpeechAccent;
  timestamp: number;
}

export interface StoredPronunciationRecord {
  vocabId: string;
  word: string;
  bestScore: number;
  lastScore: number;
  attempts: number;
  lastTranscript: string;
  accent: SpeechAccent;
  expAwarded: boolean;
  updatedAt: number;
}

export interface PronunciationHistoryStats {
  practicedCount: number;
  masteredCount: number; // bestScore >= 80
  totalAttempts: number;
  averageBestScore: number;
}

export type SpeechRecognitionErrorCode =
  | 'not-supported'
  | 'not-allowed'
  | 'service-not-allowed'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'aborted'
  | 'unknown';

interface BrowserSpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface BrowserSpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): BrowserSpeechRecognitionAlternative;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  readonly length: number;
  item(index: number): BrowserSpeechRecognitionResult;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent {
  readonly resultIndex: number;
  readonly results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent {
  readonly error: string;
  readonly message?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

interface SpeechWindow extends Window {
  SpeechRecognition?: BrowserSpeechRecognitionConstructor;
  webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
}

const STORAGE_PREFIX = 'pilot_vocab_pronunciation_v1';

const UK_TO_US_MAP: Record<string, string> = {
  colour: 'color',
  colours: 'colors',
  favourite: 'favorite',
  favourites: 'favorites',
  centre: 'center',
  centres: 'centers',
  theatre: 'theater',
  metre: 'meter',
  kilometre: 'kilometer',
  litre: 'liter',
  organise: 'organize',
  organised: 'organized',
  organising: 'organizing',
  realise: 'realize',
  realised: 'realized',
  recognise: 'recognize',
  analyse: 'analyze',
  apologise: 'apologize',
  behaviour: 'behavior',
  neighbour: 'neighbor',
  neighbourhood: 'neighborhood',
  humour: 'humor',
  flavour: 'flavor',
  honour: 'honor',
  labour: 'labor',
  programme: 'program',
  travelling: 'traveling',
  travelled: 'traveled',
  traveller: 'traveler',
  cancelled: 'canceled',
  cancelling: 'canceling',
  defence: 'defense',
  offence: 'offense',
  licence: 'license',
  practise: 'practice',
  catalogue: 'catalog',
  dialogue: 'dialog',
  grey: 'gray',
  cheque: 'check',
  tyre: 'tire',
  aeroplane: 'airplane',
  manoeuvre: 'maneuver',
};

const NUMBER_WORDS: Record<string, string> = {
  '0': 'zero',
  '1': 'one',
  '2': 'two',
  '3': 'three',
  '4': 'four',
  '5': 'five',
  '6': 'six',
  '7': 'seven',
  '8': 'eight',
  '9': 'nine',
  '10': 'ten',
  '11': 'eleven',
  '12': 'twelve',
  '13': 'thirteen',
  '14': 'fourteen',
  '15': 'fifteen',
  '16': 'sixteen',
  '17': 'seventeen',
  '18': 'eighteen',
  '19': 'nineteen',
  '20': 'twenty',
  '30': 'thirty',
  '40': 'forty',
  '50': 'fifty',
  '60': 'sixty',
  '70': 'seventy',
  '80': 'eighty',
  '90': 'ninety',
  '100': 'hundred',
};

const CONTRACTION_MAP: Array<[RegExp, string]> = [
  [/\bi'm\b/g, 'i am'],
  [/\byou're\b/g, 'you are'],
  [/\bwe're\b/g, 'we are'],
  [/\bthey're\b/g, 'they are'],
  [/\bhe's\b/g, 'he is'],
  [/\bshe's\b/g, 'she is'],
  [/\bit's\b/g, 'it is'],
  [/\bthat's\b/g, 'that is'],
  [/\bthere's\b/g, 'there is'],
  [/\bwhat's\b/g, 'what is'],
  [/\bdon't\b/g, 'do not'],
  [/\bdoesn't\b/g, 'does not'],
  [/\bdidn't\b/g, 'did not'],
  [/\bcan't\b/g, 'cannot'],
  [/\bwon't\b/g, 'will not'],
  [/\bisn't\b/g, 'is not'],
  [/\baren't\b/g, 'are not'],
  [/\bwasn't\b/g, 'was not'],
  [/\bweren't\b/g, 'were not'],
  [/\bhaven't\b/g, 'have not'],
  [/\bhasn't\b/g, 'has not'],
  [/\bhadn't\b/g, 'had not'],
  [/\bwouldn't\b/g, 'would not'],
  [/\bshouldn't\b/g, 'should not'],
  [/\bcouldn't\b/g, 'could not'],
  [/\bi've\b/g, 'i have'],
  [/\byou've\b/g, 'you have'],
  [/\bwe've\b/g, 'we have'],
  [/\bthey've\b/g, 'they have'],
  [/\bi'll\b/g, 'i will'],
  [/\byou'll\b/g, 'you will'],
  [/\bwe'll\b/g, 'we will'],
  [/\bthey'll\b/g, 'they will'],
  [/\bi'd\b/g, 'i would'],
  [/\blet's\b/g, 'let us'],
];

const HOMOPHONE_GROUPS: string[][] = [
  ['sea', 'see'],
  ['two', 'to', 'too'],
  ['their', 'there', 'theyre'],
  ['right', 'write'],
  ['know', 'no'],
  ['knew', 'new'],
  ['here', 'hear'],
  ['hour', 'our'],
  ['sun', 'son'],
  ['one', 'won'],
  ['four', 'for', 'fore'],
  ['eight', 'ate'],
  ['meet', 'meat'],
  ['week', 'weak'],
  ['peace', 'piece'],
  ['brake', 'break'],
  ['weather', 'whether'],
  ['plane', 'plain'],
  ['wait', 'weight'],
  ['buy', 'by', 'bye'],
  ['flower', 'flour'],
  ['pair', 'pear'],
  ['bare', 'bear'],
  ['steal', 'steel'],
  ['mail', 'male'],
  ['sail', 'sale'],
  ['tail', 'tale'],
  ['read', 'red'],
  ['lead', 'led'],
  ['blue', 'blew'],
  ['through', 'threw'],
  ['whole', 'hole'],
  ['road', 'rode'],
  ['board', 'bored'],
  ['course', 'coarse'],
  ['flight', 'flite'],
  ['sight', 'site', 'cite'],
  ['air', 'heir'],
  ['night', 'knight'],
  ['wood', 'would'],
  ['eye', 'i'],
  ['son', 'sun'],
  ['principal', 'principle'],
  ['stationary', 'stationery'],
  ['accept', 'except'],
  ['affect', 'effect'],
  ['allowed', 'aloud'],
  ['waist', 'waste'],
  ['warn', 'worn'],
  ['guest', 'guessed'],
  ['passed', 'past'],
  ['patience', 'patients'],
  ['scene', 'seen'],
  ['way', 'weigh'],
];

const HOMOPHONE_INDEX: Record<string, string> = {};
HOMOPHONE_GROUPS.forEach((group, groupIdx) => {
  const key = `h${groupIdx}`;
  group.forEach((w) => {
    HOMOPHONE_INDEX[w] = key;
  });
});

function getRecognitionConstructor(): BrowserSpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as SpeechWindow;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getRecognitionConstructor() !== null;
}

export function isMediaRecorderSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return Boolean(
    typeof MediaRecorder !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

export function isPronunciationCaptureSupported(): boolean {
  return isSpeechRecognitionSupported() || isMediaRecorderSupported();
}

export function getSpeechErrorMessageVi(code: SpeechRecognitionErrorCode): string {
  switch (code) {
    case 'not-supported':
      return 'Trình duyệt hiện tại chưa hỗ trợ ghi âm nhận diện giọng nói. Hãy mở bằng Chrome, Edge hoặc Safari phiên bản mới để luyện phát âm.';
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Trình duyệt chưa được cấp quyền micro. Hãy nhấn biểu tượng ổ khóa hoặc micro trên thanh địa chỉ, chọn "Cho phép Micro" rồi tải lại trang.';
    case 'no-speech':
      return 'Chưa nghe thấy giọng nói. Hãy đưa micro lại gần và đọc to, rõ ràng hơn một chút nhé.';
    case 'audio-capture':
      return 'Không thể mở micro lúc này. Hãy kiểm tra quyền micro, đóng ứng dụng khác đang dùng micro (ghi âm/gọi điện) rồi nhấn thử lại.';
    case 'network':
      return 'Lỗi kết nối dịch vụ nhận diện giọng nói. Kiểm tra kết nối Internet rồi thử lại.';
    case 'aborted':
      return 'Đã dừng ghi âm.';
    default:
      return 'Không thể nhận diện giọng nói lúc này. Hãy thử nhấn nút Micro và đọc lại.';
  }
}

export function normalizeEnglishText(input: string): string {
  let text = input
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\([^)]*\)/g, ' ') // strip parenthetical hints like "(n.)" or "(US)"
    .replace(/[/\\—–-]/g, ' ');

  for (const [pattern, replacement] of CONTRACTION_MAP) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(/[^a-z0-9'\s]/g, ' ').replace(/\s+/g, ' ').trim();

  const words = text
    .split(' ')
    .filter(Boolean)
    .map((w) => {
      const cleaned = w.replace(/^'+|'+$/g, '');
      if (NUMBER_WORDS[cleaned]) return NUMBER_WORDS[cleaned];
      if (UK_TO_US_MAP[cleaned]) return UK_TO_US_MAP[cleaned];
      return cleaned;
    })
    .filter(Boolean);

  return words.join(' ');
}

function toPhoneticKey(word: string): string {
  const cleaned = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!cleaned) return '';
  if (HOMOPHONE_INDEX[cleaned]) return HOMOPHONE_INDEX[cleaned];

  let s = cleaned;
  // Common English phonetic simplifications
  s = s
    .replace(/^kn/, 'n')
    .replace(/^gn/, 'n')
    .replace(/^wr/, 'r')
    .replace(/^ps/, 's')
    .replace(/^wh/, 'w')
    .replace(/mb$/, 'm')
    .replace(/tion/g, 'shun')
    .replace(/sion/g, 'shun')
    .replace(/cious/g, 'shus')
    .replace(/tious/g, 'shus')
    .replace(/igh/g, 'i')
    .replace(/eigh/g, 'a')
    .replace(/ough/g, 'o')
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/dge/g, 'j')
    .replace(/tch/g, 'ch')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/dg/g, 'j')
    .replace(/g(?=[eiy])/g, 'j')
    .replace(/([a-z])\1+/g, '$1');

  // Soften trailing silent 'e' on longer words
  if (s.length > 3 && s.endsWith('e')) {
    s = s.slice(0, -1);
  }

  // Collapse vowel clusters slightly so minor vowel transcription shifts stay close
  s = s.replace(/[aeiouy]+/g, (v) => v[0]);

  return s;
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

function normalizedSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  const dist = levenshteinDistance(a, b);
  return Math.max(0, 1 - dist / maxLen);
}

function computeWordSimilarity(targetWord: string, spokenWord: string): number {
  if (!targetWord || !spokenWord) return 0;
  if (targetWord === spokenWord) return 1;

  // Homophones count as exact pronunciation matches!
  if (
    HOMOPHONE_INDEX[targetWord] &&
    HOMOPHONE_INDEX[targetWord] === HOMOPHONE_INDEX[spokenWord]
  ) {
    return 0.98;
  }

  const lexicalSim = normalizedSimilarity(targetWord, spokenWord);
  const phoneticSim = normalizedSimilarity(toPhoneticKey(targetWord), toPhoneticKey(spokenWord));

  // If phonetic keys match completely (e.g. slight spelling variant)
  if (phoneticSim === 1) {
    return Math.max(0.92, lexicalSim);
  }

  return Math.min(1, lexicalSim * 0.48 + phoneticSim * 0.52);
}

function alignWords(targetWords: string[], spokenWords: string[]): WordComparisonItem[] {
  if (targetWords.length === 0) return [];
  const usedSpoken = new Set<number>();
  const breakdown: WordComparisonItem[] = [];

  targetWords.forEach((targetWord, tIdx) => {
    let bestScore = -1;
    let bestSpokenIdx = -1;

    spokenWords.forEach((spokenWord, sIdx) => {
      if (usedSpoken.has(sIdx)) return;
      const sim = computeWordSimilarity(targetWord, spokenWord);
      // Slight preference for words near the expected position
      const posPenalty = Math.min(0.08, Math.abs(tIdx - sIdx) * 0.02);
      const effective = sim - posPenalty;
      if (effective > bestScore) {
        bestScore = effective;
        bestSpokenIdx = sIdx;
      }
    });

    if (bestSpokenIdx >= 0) {
      const rawSim = computeWordSimilarity(targetWord, spokenWords[bestSpokenIdx]);
      if (rawSim >= 0.45) {
        usedSpoken.add(bestSpokenIdx);
        breakdown.push({
          target: targetWord,
          spoken: spokenWords[bestSpokenIdx],
          status: rawSim >= 0.88 ? 'exact' : rawSim >= 0.62 ? 'close' : 'missed',
          similarity: rawSim,
        });
        return;
      }
    }

    breakdown.push({
      target: targetWord,
      spoken: null,
      status: 'missed',
      similarity: 0,
    });
  });

  return breakdown;
}

export function generatePhoneticTipVi(targetText: string, ipa?: string, score?: number): string {
  const cleanWord = normalizeEnglishText(targetText);
  const ipaStr = ipa || '';

  if (score !== undefined && score >= 92) {
    return 'Âm sắc rõ ràng, nhấn trọng âm tự nhiên và bật âm cuối rất tốt. Bạn có thể chuyển sang đọc cả câu ví dụ để luyện ngữ điệu!';
  }

  if (ipaStr.includes('θ') || ipaStr.includes('ð') || /\bth|\wth/.test(cleanWord)) {
    return 'Mẹo ngữ âm: Chú ý âm /θ/ hoặc /ð/ (chữ "th") — đặt nhẹ đầu lưỡi giữa hai hàm răng rồi thổi hơi ra, tránh đọc thành "t" hay "d".';
  }

  if (ipaStr.includes('ʃ') || ipaStr.includes('tʃ') || ipaStr.includes('dʒ')) {
    return 'Mẹo ngữ âm: Với nhóm âm /ʃ/, /tʃ/, /dʒ/ (sh, ch, j/ge), hãy hơi tròn và chu môi về phía trước để âm phát ra dày và chuẩn hơn.';
  }

  if (ipaStr.includes('ŋ') || cleanWord.endsWith('ing')) {
    return 'Mẹo ngữ âm: Đuôi "-ing" phát âm là âm mũi /ŋ/ ở cuống họng, không bật rõ chữ "g" ở cuối.';
  }

  if (cleanWord.endsWith('ed') && cleanWord.length > 3) {
    return 'Mẹo ngữ âm: Lưu ý quy tắc bật đuôi "-ed" (/t/, /d/ hoặc /ɪd/) dứt khoát ở cuối từ để máy nhận diện chính xác.';
  }

  if (/[tkpdsz]$/.test(cleanWord)) {
    const ending = cleanWord.slice(-1).toUpperCase();
    return `Mẹo ngữ âm: Bật rõ phụ âm cuối "${ending}" (ending sound) — người học Việt Nam thường dễ nuốt âm cuối này khi đọc nhanh.`;
  }

  if (ipaStr.includes('ˈ')) {
    return `Mẹo ngữ âm: Chú ý dấu trọng âm (ˈ) trong phiên âm ${ipaStr} — đọc âm tiết ngay sau dấu ˈ cao hơn và dài hơi hơn một chút.`;
  }

  if (cleanWord.includes(' ')) {
    return 'Mẹo ngữ âm: Đọc liền mạch với nhịp đều, nhấn rõ các từ khóa chính và không ngắt quãng quá lâu giữa các từ.';
  }

  return 'Mẹo ngữ âm: Nhấn nút "Nghe chậm 0.7x" để tách rõ từng âm tiết, sau đó mở khẩu hình rõ và đọc lại dứt khoát.';
}

export function evaluatePronunciation(params: {
  targetText: string;
  alternatives: Array<{ transcript: string; confidence: number }>;
  ipa?: string;
  accent: SpeechAccent;
}): PronunciationEvaluation {
  const { targetText, alternatives, ipa, accent } = params;
  const normalizedTarget = normalizeEnglishText(targetText);
  const targetWords = normalizedTarget ? normalizedTarget.split(' ') : [];

  const validAlts = alternatives.filter((a) => a.transcript && a.transcript.trim().length > 0);
  const primaryTranscript = validAlts[0]?.transcript.trim() || '';

  let bestScore = 0;
  let bestAltText = primaryTranscript;
  let bestConfidence = validAlts[0]?.confidence ?? 0;
  let bestBreakdown: WordComparisonItem[] = alignWords(targetWords, []);

  for (const alt of validAlts) {
    const altText = alt.transcript.trim();
    const normalizedSpoken = normalizeEnglishText(altText);
    const spokenWords = normalizedSpoken ? normalizedSpoken.split(' ') : [];
    const breakdown = alignWords(targetWords, spokenWords);

    let candidateScore = 0;

    if (normalizedTarget && normalizedSpoken === normalizedTarget) {
      // Exact lexical match: scale between 90 and 100 using engine confidence
      const conf = alt.confidence > 0 ? alt.confidence : 0.92;
      candidateScore = Math.round(88 + Math.min(1, conf) * 12);
    } else if (targetWords.length === 1 && spokenWords.length >= 1) {
      // Single target word: compare against best spoken token (plus slight penalty if extra unrelated words spoken)
      let topTokenSim = 0;
      for (const sw of spokenWords) {
        topTokenSim = Math.max(topTokenSim, computeWordSimilarity(targetWords[0], sw));
      }
      // Also check full string similarity in case ASR split a compound word (e.g. "air port" vs "airport")
      const joinedSim = computeWordSimilarity(targetWords[0], spokenWords.join(''));
      const sim = Math.max(topTokenSim, joinedSim);
      const extraWordsPenalty =
        spokenWords.length > 2 && joinedSim < 0.9 ? Math.min(18, (spokenWords.length - 1) * 6) : 0;
      const confBoost = alt.confidence > 0 ? (alt.confidence - 0.75) * 6 : 0;
      candidateScore = Math.round(Math.max(0, Math.min(99, sim * 98 - extraWordsPenalty + confBoost)));
    } else if (targetWords.length > 1) {
      // Phrase or example sentence
      const avgWordSim =
        breakdown.length > 0
          ? breakdown.reduce((sum, item) => sum + item.similarity, 0) / breakdown.length
          : 0;
      const fullStrSim = normalizedSimilarity(normalizedTarget, normalizedSpoken);
      const lengthRatio =
        spokenWords.length > 0
          ? Math.min(targetWords.length, spokenWords.length) /
            Math.max(targetWords.length, spokenWords.length)
          : 0;
      const combined = avgWordSim * 0.65 + fullStrSim * 0.25 + lengthRatio * 0.1;
      const confBoost = alt.confidence > 0 ? (alt.confidence - 0.75) * 5 : 0;
      candidateScore = Math.round(Math.max(0, Math.min(99, combined * 100 + confBoost)));
    }

    if (candidateScore >= bestScore) {
      bestScore = candidateScore;
      bestAltText = altText;
      bestConfidence = alt.confidence > 0 ? alt.confidence : 0.85;
      bestBreakdown = breakdown;
    }
  }

  const finalScore = Math.max(0, Math.min(100, bestScore));

  let grade: PronunciationGrade;
  let gradeLabelVi: string;
  let feedbackVi: string;

  if (finalScore >= 90) {
    grade = 'excellent';
    gradeLabelVi = 'Xuất sắc';
    feedbackVi = 'Phát âm rất chuẩn xác và rõ ràng! Giữ vững phong độ nhé.';
  } else if (finalScore >= 75) {
    grade = 'good';
    gradeLabelVi = 'Tốt';
    feedbackVi = 'Phát âm rõ ràng, dễ hiểu. Đọc thêm 1 lần để đạt mốc 90+ chuẩn bản xứ.';
  } else if (finalScore >= 55) {
    grade = 'fair';
    gradeLabelVi = 'Khá';
    feedbackVi = 'Khá sát rồi! Hãy chú ý âm nhấn và bật rõ phụ âm cuối rồi đọc lại nhé.';
  } else {
    grade = 'needs_practice';
    gradeLabelVi = 'Cần luyện thêm';
    feedbackVi = 'Chưa khớp lắm với từ mẫu. Hãy bấm "Nghe chậm 0.7x", nhìn phiên âm IPA và thử lại.';
  }

  return {
    score: finalScore,
    grade,
    gradeLabelVi,
    feedbackVi,
    phoneticTipVi: generatePhoneticTipVi(targetText, ipa, finalScore),
    transcript: bestAltText || primaryTranscript,
    bestAlternative: bestAltText,
    confidence: bestConfidence,
    wordBreakdown: bestBreakdown,
    passed: finalScore >= 80,
    accent,
    timestamp: Date.now(),
  };
}

export interface PronunciationSessionController {
  stop: () => void;
  abort: () => void;
}

export interface PronunciationCaptureOptions {
  accent: SpeechAccent;
  onAudioStart?: () => void;
  onSoundStart?: () => void;
  onInterimTranscript?: (text: string) => void;
  onProcessingStart?: () => void;
  onFinalResult: (alternatives: Array<{ transcript: string; confidence: number }>) => void;
  onError: (code: SpeechRecognitionErrorCode, messageVi: string) => void;
  onEnd?: () => void;
  timeoutMs?: number;
  enginePreference?: 'auto' | 'ai-audio';
}

let activePronunciationAbort: (() => void) | null = null;

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function pickPreferredRecordingMimeType(preferMp4: boolean): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = preferMp4
    ? [
        'audio/mp4;codecs=mp4a.40.2',
        'audio/mp4',
        'audio/aac',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ]
    : [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore unsupported probe
    }
  }
  return '';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, Array.from(slice));
  }
  return window.btoa(binary);
}

async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof blob.arrayBuffer === 'function') {
    try {
      const buffer = await blob.arrayBuffer();
      if (buffer.byteLength > 0) {
        return arrayBufferToBase64(buffer);
      }
    } catch {
      // Fall through to FileReader fallback
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx >= 0) {
        resolve(result.slice(commaIdx + 1));
      } else {
        resolve(result);
      }
    };
    reader.onerror = () => reject(new Error('BLOB_READ_FAILED'));
    reader.readAsDataURL(blob);
  });
}

function getErrorName(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'name' in err) {
    return String((err as { name?: unknown }).name || '');
  }
  return '';
}

function mapGetUserMediaError(err: unknown): {
  code: SpeechRecognitionErrorCode;
  messageVi: string;
} {
  const name = getErrorName(err);
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      code: 'not-allowed',
      messageVi:
        'Chưa được cấp quyền Micro. Trên iPhone: vào Cài đặt → Safari → Micro → chọn "Cho phép", sau đó tải lại trang rồi thử lại.',
    };
  }
  if (
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    name === 'NotReadableError' ||
    name === 'TrackStartError' ||
    name === 'OverconstrainedError' ||
    name === 'AbortError' ||
    name === 'InvalidStateError'
  ) {
    return {
      code: 'audio-capture',
      messageVi: getSpeechErrorMessageVi('audio-capture'),
    };
  }
  return {
    code: 'audio-capture',
    messageVi: getSpeechErrorMessageVi('audio-capture'),
  };
}

function requestMicrophoneStream(): Promise<MediaStream> {
  const firstAttempt = navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  return firstAttempt.catch((err: unknown) => {
    const name = getErrorName(err);
    // Permission denials cannot be resolved by loosening constraints
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      throw err;
    }
    // Retry with minimal constraints for iOS Safari, Bluetooth/AirPods routes, or strict WebViews
    return navigator.mediaDevices.getUserMedia({ audio: true });
  });
}

function startMediaRecorderCapture(
  options: PronunciationCaptureOptions,
  onReleaseGlobal?: () => void,
  onRecorderInitFallback?: () => PronunciationSessionController | null
): PronunciationSessionController {
  const isIOS = isIOSDevice();
  let aborted = false;
  let stopped = false;
  let finished = false;
  let sessionReleased = false;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let vadSource: MediaStreamAudioSourceNode | null = null;
  let vadAnalyser: AnalyserNode | null = null;
  let rafId: number | null = null;
  let maxTimer: number | null = null;
  let stopWatchdogTimer: number | null = null;
  let abortFetchController: AbortController | null = null;
  let fallbackController: PronunciationSessionController | null = null;
  const chunks: BlobPart[] = [];
  const preferredMime = pickPreferredRecordingMimeType(isIOS);

  // Switch iOS 17+ AudioSession away from 'playback' BEFORE calling getUserMedia
  beginAudioSessionRecord();

  const releaseSession = () => {
    if (sessionReleased) return;
    sessionReleased = true;
    endAudioSessionRecord();
  };

  const cleanupMedia = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (stopWatchdogTimer !== null) {
      window.clearTimeout(stopWatchdogTimer);
      stopWatchdogTimer = null;
    }
    if (vadSource) {
      try {
        vadSource.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      vadSource = null;
    }
    if (vadAnalyser) {
      try {
        vadAnalyser.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      vadAnalyser = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      stream = null;
    }
    releaseSession();
  };

  const finishOnce = (cb: () => void) => {
    if (finished) return;
    finished = true;
    cleanupMedia();
    onReleaseGlobal?.();
    cb();
    options.onEnd?.();
  };

  const stopRecording = () => {
    if (fallbackController) {
      fallbackController.stop();
      return;
    }
    if (aborted || stopped || finished) return;
    stopped = true;
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    options.onProcessingStart?.();
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        finishOnce(() => {
          options.onError('audio-capture', getSpeechErrorMessageVi('audio-capture'));
        });
        return;
      }
      // Guard against rare iOS WebKit bug where onstop never fires after tab/route switch
      stopWatchdogTimer = window.setTimeout(() => {
        if (!finished && !aborted) {
          finishOnce(() => {
            options.onError('no-speech', getSpeechErrorMessageVi('no-speech'));
          });
        }
      }, 2600);
    } else if (!recorder) {
      // User tapped stop before getUserMedia resolved; let cleanup happen cleanly
      finishOnce(() => {
        options.onError('aborted', getSpeechErrorMessageVi('aborted'));
      });
    }
  };

  const handleRecorderInitFailure = () => {
    cleanupMedia();
    if (aborted || finished) return;
    if (onRecorderInitFallback) {
      const next = onRecorderInitFallback();
      if (next) {
        fallbackController = next;
        return;
      }
    }
    finishOnce(() => {
      options.onError('not-supported', getSpeechErrorMessageVi('not-supported'));
    });
  };

  void requestMicrophoneStream()
    .then((mediaStream) => {
      if (aborted || finished) {
        mediaStream.getTracks().forEach((t) => t.stop());
        releaseSession();
        return;
      }

      stream = mediaStream;
      try {
        recorder = preferredMime
          ? new MediaRecorder(mediaStream, { mimeType: preferredMime })
          : new MediaRecorder(mediaStream);
      } catch {
        try {
          recorder = new MediaRecorder(mediaStream);
        } catch {
          handleRecorderInitFailure();
          return;
        }
      }

      const initialMime = recorder.mimeType || preferredMime || (isIOS ? 'audio/mp4' : 'audio/webm');
      const recordingStartedAt = performance.now();
      let speechDetected = false;
      let lastSpeechAt = recordingStartedAt;

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        if (aborted) return;
        finishOnce(() => {
          options.onError('audio-capture', getSpeechErrorMessageVi('audio-capture'));
        });
      };

      recorder.onstop = () => {
        cleanupMedia();
        if (aborted || finished) return;

        const firstChunkType = chunks[0] instanceof Blob ? chunks[0].type : '';
        const resolvedMime =
          recorder?.mimeType || firstChunkType || initialMime || (isIOS ? 'audio/mp4' : 'audio/webm');
        const blob = new Blob(chunks, { type: resolvedMime });
        if (blob.size < 400) {
          finishOnce(() => {
            options.onError('no-speech', getSpeechErrorMessageVi('no-speech'));
          });
          return;
        }

        options.onProcessingStart?.();

        const postAudioForTranscription = async (
          audioBase64: string,
          mimeType: string
        ): Promise<{ transcript?: string }> => {
          let lastError: unknown = null;
          for (let attempt = 0; attempt < 2; attempt += 1) {
            if (aborted || finished) {
              throw new DOMException('Aborted', 'AbortError');
            }
            const reqController = new AbortController();
            abortFetchController = reqController;
            let timedOut = false;
            const reqTimer = window.setTimeout(() => {
              timedOut = true;
              reqController.abort();
            }, 22000);

            try {
              const response = await fetch('/api/ai/transcribe-pronunciation', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                  audioBase64,
                  mimeType,
                  accent: options.accent,
                }),
                signal: reqController.signal,
              });
              window.clearTimeout(reqTimer);

              if (
                !response.ok &&
                (response.status === 502 || response.status === 503 || response.status === 504) &&
                attempt === 0 &&
                !aborted &&
                !finished
              ) {
                await new Promise((r) => window.setTimeout(r, 450));
                continue;
              }

              return await parseApiJsonResponse<{ transcript?: string }>(
                response,
                getSpeechErrorMessageVi('network')
              );
            } catch (err: unknown) {
              window.clearTimeout(reqTimer);
              if (aborted || finished) {
                throw err;
              }
              if (timedOut) {
                lastError = new Error('REQUEST_TIMEOUT');
                if (attempt === 0) {
                  await new Promise((r) => window.setTimeout(r, 350));
                  continue;
                }
                throw lastError;
              }
              const errName = getErrorName(err);
              const errMsg = err instanceof Error ? err.message : '';
              // Retry once on transient network drop (e.g., iOS Safari "Load failed")
              if (
                attempt === 0 &&
                (errName === 'TypeError' ||
                  /load failed|failed to fetch|network/i.test(errMsg))
              ) {
                lastError = err;
                await new Promise((r) => window.setTimeout(r, 450));
                continue;
              }
              throw err;
            }
          }
          throw lastError ?? new Error('NETWORK_FAILED');
        };

        void blobToBase64(blob)
          .then(async (audioBase64) => {
            if (aborted || finished) return;
            const payload = await postAudioForTranscription(audioBase64, resolvedMime);
            if (aborted || finished) return;

            const transcript = typeof payload.transcript === 'string' ? payload.transcript.trim() : '';
            if (!transcript) {
              finishOnce(() => {
                options.onError('no-speech', getSpeechErrorMessageVi('no-speech'));
              });
              return;
            }

            finishOnce(() => {
              options.onFinalResult([{ transcript, confidence: 0.92 }]);
            });
          })
          .catch((err: unknown) => {
            if (aborted || finished) return;
            if (getErrorName(err) === 'AbortError') return;
            const rawMsg = err instanceof Error ? err.message.trim() : '';
            let friendlyMessage = getSpeechErrorMessageVi('network');
            if (rawMsg === 'BLOB_READ_FAILED') {
              friendlyMessage = 'Không thể đọc dữ liệu ghi âm trên thiết bị. Hãy nhấn Micro và đọc lại nhé.';
            } else if (rawMsg === 'REQUEST_TIMEOUT') {
              friendlyMessage = 'Kết nối chấm phát âm mất quá lâu. Hãy kiểm tra mạng và thử đọc lại.';
            } else if (
              rawMsg &&
              !/^(load failed|failed to fetch|network request failed|network error)$/i.test(rawMsg)
            ) {
              friendlyMessage = rawMsg;
            } else if (rawMsg) {
              friendlyMessage = `Không thể kết nối máy chủ chấm phát âm (${rawMsg}). Vui lòng kiểm tra mạng hoặc tải lại trang.`;
            }
            finishOnce(() => {
              options.onError('network', friendlyMessage);
            });
          });
      };

      // Voice activity detection using the shared AudioContext (never spawns a competing
      // AudioContext on iOS, preventing Safari's concurrent context limit / route resets).
      try {
        const sharedCtx = getSharedAudioContext();
        if (sharedCtx && sharedCtx.state === 'running') {
          vadSource = sharedCtx.createMediaStreamSource(mediaStream);
          vadAnalyser = sharedCtx.createAnalyser();
          vadAnalyser.fftSize = 1024;
          vadSource.connect(vadAnalyser);
          const analyserRef = vadAnalyser;
          const timeData = new Uint8Array(analyserRef.fftSize);

          const monitorLevel = () => {
            if (aborted || stopped || finished) return;
            analyserRef.getByteTimeDomainData(timeData);
            let sumSquares = 0;
            for (let i = 0; i < timeData.length; i += 1) {
              const normalized = (timeData[i] - 128) / 128;
              sumSquares += normalized * normalized;
            }
            const rms = Math.sqrt(sumSquares / timeData.length);
            const now = performance.now();

            if (rms > 0.024) {
              if (!speechDetected) {
                speechDetected = true;
                options.onSoundStart?.();
              }
              lastSpeechAt = now;
            } else if (
              speechDetected &&
              now - recordingStartedAt >= 1100 &&
              now - lastSpeechAt >= 1350
            ) {
              stopRecording();
              return;
            }

            rafId = window.requestAnimationFrame(monitorLevel);
          };

          rafId = window.requestAnimationFrame(monitorLevel);
        }
      } catch {
        // AudioContext VAD is optional; manual stop and timeout still work cleanly
      }

      try {
        // Avoid timeslice on iOS so Safari/WebKit produces a single valid MP4 container on stop()
        if (isIOS) {
          recorder.start();
        } else {
          recorder.start(200);
        }
      } catch {
        try {
          recorder.start();
        } catch {
          handleRecorderInitFailure();
          return;
        }
      }
      options.onAudioStart?.();

      if (stopped) {
        stopRecording();
        return;
      }

      const maxWait = options.timeoutMs ?? 7500;
      maxTimer = window.setTimeout(() => {
        stopRecording();
      }, maxWait);
    })
    .catch((err) => {
      if (aborted || finished) return;
      const mapped = mapGetUserMediaError(err);
      finishOnce(() => {
        options.onError(mapped.code, mapped.messageVi);
      });
    });

  return {
    stop: () => {
      stopRecording();
    },
    abort: () => {
      if (aborted) return;
      aborted = true;
      if (fallbackController) {
        const fb = fallbackController;
        fallbackController = null;
        fb.abort();
        return;
      }
      finished = true;
      try {
        abortFetchController?.abort();
      } catch {
        // Ignore
      }
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
      cleanupMedia();
      onReleaseGlobal?.();
      options.onEnd?.();
    },
  };
}

function startSpeechRecognitionSession(
  options: PronunciationCaptureOptions,
  Ctor: BrowserSpeechRecognitionConstructor,
  canRecord: boolean,
  releaseGlobal: () => void,
  allowMediaFallback: boolean
): PronunciationSessionController {
  beginAudioSessionRecord();
  let audioSessionReleased = false;
  const releaseAudioSession = () => {
    if (audioSessionReleased) return;
    audioSessionReleased = true;
    endAudioSessionRecord();
  };

  const recognition = new Ctor();
  recognition.lang = options.accent;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;

  let finished = false;
  let aborted = false;
  let userStopped = false;
  let receivedFinal = false;
  let audioStarted = false;
  let switchedToFallback = false;
  let latestInterim = '';
  let timeoutId: number | null = null;
  let stopWatchdogId: number | null = null;
  let fallbackController: PronunciationSessionController | null = null;
  const startedAt = Date.now();

  const clearTimers = () => {
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (stopWatchdogId !== null) {
      window.clearTimeout(stopWatchdogId);
      stopWatchdogId = null;
    }
  };

  const mapErrorCode = (raw: string): SpeechRecognitionErrorCode => {
    switch (raw) {
      case 'not-allowed':
        return 'not-allowed';
      case 'service-not-allowed':
        return 'service-not-allowed';
      case 'language-not-supported':
        return 'not-supported';
      case 'no-speech':
        return 'no-speech';
      case 'audio-capture':
        return 'audio-capture';
      case 'network':
        return 'network';
      case 'aborted':
        return 'aborted';
      default:
        return 'unknown';
    }
  };

  const switchToMediaFallback = (): boolean => {
    if (!allowMediaFallback || !canRecord || switchedToFallback || aborted || userStopped) {
      return false;
    }
    switchedToFallback = true;
    finished = true;
    clearTimers();
    try {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
    } catch {
      // Ignore
    }
    fallbackController = startMediaRecorderCapture(options, releaseGlobal);
    releaseAudioSession();
    return true;
  };

  const finalizeWithoutResult = () => {
    if (finished || switchedToFallback) return;
    finished = true;
    clearTimers();
    releaseAudioSession();
    releaseGlobal();
    if (!receivedFinal && latestInterim.trim()) {
      options.onFinalResult([{ transcript: latestInterim.trim(), confidence: 0.78 }]);
    } else if (!receivedFinal) {
      options.onError('no-speech', getSpeechErrorMessageVi('no-speech'));
    }
    options.onEnd?.();
  };

  recognition.onaudiostart = () => {
    if (switchedToFallback || aborted) return;
    audioStarted = true;
    options.onAudioStart?.();
  };

  recognition.onsoundstart = () => {
    if (switchedToFallback || aborted) return;
    options.onSoundStart?.();
  };

  recognition.onspeechstart = () => {
    if (switchedToFallback || aborted) return;
    options.onSoundStart?.();
  };

  recognition.onresult = (event) => {
    if (finished || switchedToFallback) return;
    const interimParts: string[] = [];
    const finalAlternatives: Array<{ transcript: string; confidence: number }> = [];

    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (!result || result.length === 0) continue;

      if (result.isFinal) {
        for (let a = 0; a < result.length; a += 1) {
          const alt = result[a];
          if (alt?.transcript) {
            finalAlternatives.push({
              transcript: alt.transcript.trim(),
              confidence: typeof alt.confidence === 'number' ? alt.confidence : 0,
            });
          }
        }
      } else {
        const interimText = result[0]?.transcript?.trim();
        if (interimText) interimParts.push(interimText);
      }
    }

    if (interimParts.length > 0) {
      latestInterim = interimParts.join(' ');
      options.onInterimTranscript?.(latestInterim);
    }

    if (finalAlternatives.length > 0) {
      receivedFinal = true;
      finished = true;
      clearTimers();
      releaseAudioSession();
      releaseGlobal();
      options.onFinalResult(finalAlternatives);
      try {
        recognition.stop();
      } catch {
        // Ignore stop after finish
      }
    }
  };

  recognition.onerror = (event) => {
    if (finished || switchedToFallback) return;
    const code = mapErrorCode(event.error || 'unknown');

    // Seamlessly switch to MediaRecorder + AI transcription when browser SpeechRecognition
    // service fails due to network/sandbox restrictions or emits an unknown/capture error
    // before capturing audio.
    if (
      (code === 'network' ||
        code === 'service-not-allowed' ||
        code === 'not-supported' ||
        code === 'unknown' ||
        (code === 'audio-capture' && !audioStarted)) &&
      switchToMediaFallback()
    ) {
      return;
    }

    finished = true;
    clearTimers();
    releaseAudioSession();
    releaseGlobal();
    options.onError(code, getSpeechErrorMessageVi(code));
  };

  recognition.onend = () => {
    if (switchedToFallback) return;
    clearTimers();
    // If SpeechRecognition exited instantly without ever activating audio (common in embedded
    // iframes or restricted webviews), switch seamlessly to MediaRecorder fallback.
    if (
      !finished &&
      !aborted &&
      !userStopped &&
      !audioStarted &&
      !receivedFinal &&
      !latestInterim.trim() &&
      Date.now() - startedAt < 450 &&
      switchToMediaFallback()
    ) {
      return;
    }

    if (!finished) {
      finalizeWithoutResult();
      return;
    }
    releaseAudioSession();
    releaseGlobal();
    options.onEnd?.();
  };

  const maxWait = options.timeoutMs ?? 8000;
  timeoutId = window.setTimeout(() => {
    if (!finished && !switchedToFallback) {
      userStopped = true;
      options.onProcessingStart?.();
      try {
        recognition.stop();
      } catch {
        finalizeWithoutResult();
        return;
      }
      stopWatchdogId = window.setTimeout(() => {
        finalizeWithoutResult();
      }, 1800);
    }
  }, maxWait);

  try {
    recognition.start();
  } catch {
    if (!switchToMediaFallback()) {
      finished = true;
      clearTimers();
      releaseAudioSession();
      releaseGlobal();
      options.onError('audio-capture', getSpeechErrorMessageVi('audio-capture'));
      options.onEnd?.();
    }
  }

  return {
    stop: () => {
      if (fallbackController) {
        fallbackController.stop();
        return;
      }
      if (finished) return;
      userStopped = true;
      clearTimers();
      options.onProcessingStart?.();
      try {
        recognition.stop();
      } catch {
        finalizeWithoutResult();
        return;
      }
      // Mobile browsers sometimes fail to fire onend after manual stop(); guard with watchdog.
      stopWatchdogId = window.setTimeout(() => {
        finalizeWithoutResult();
      }, 1800);
    },
    abort: () => {
      aborted = true;
      if (fallbackController) {
        fallbackController.abort();
        return;
      }
      finished = true;
      clearTimers();
      releaseAudioSession();
      releaseGlobal();
      try {
        recognition.abort();
      } catch {
        // Ignore
      }
      options.onEnd?.();
    },
  };
}

export function startPronunciationCapture(
  options: PronunciationCaptureOptions
): PronunciationSessionController {
  // Always abort any lingering session to avoid browser InvalidStateError
  if (activePronunciationAbort) {
    const prevAbort = activePronunciationAbort;
    activePronunciationAbort = null;
    try {
      prevAbort();
    } catch {
      // Ignore cleanup errors from previous session
    }
  }

  const Ctor = getRecognitionConstructor();
  const canRecord = isMediaRecorderSupported();
  const isIOS = isIOSDevice();
  const isFirefox = typeof navigator !== 'undefined' && /Firefox/i.test(navigator.userAgent);

  let selfAbortRef: (() => void) | null = null;
  const releaseGlobal = () => {
    if (activePronunciationAbort === selfAbortRef) {
      activePronunciationAbort = null;
    }
  };

  // Prefer AI audio recording engine on iOS/Firefox/unsupported browsers where SpeechRecognition
  // is missing or routinely stalls inside mobile webviews and embedded iframes.
  if (
    options.enginePreference === 'ai-audio' ||
    (!Ctor && canRecord) ||
    (isIOS && canRecord) ||
    (isFirefox && canRecord)
  ) {
    if (!canRecord) {
      options.onError('not-supported', getSpeechErrorMessageVi('not-supported'));
      options.onEnd?.();
      return { stop: () => undefined, abort: () => undefined };
    }
    const mediaCtrl = startMediaRecorderCapture(
      options,
      releaseGlobal,
      Ctor
        ? () => {
            const srCtrl = startSpeechRecognitionSession(options, Ctor, false, releaseGlobal, false);
            selfAbortRef = srCtrl.abort;
            activePronunciationAbort = selfAbortRef;
            return srCtrl;
          }
        : undefined
    );
    selfAbortRef = mediaCtrl.abort;
    activePronunciationAbort = selfAbortRef;
    return mediaCtrl;
  }

  if (!Ctor) {
    options.onError('not-supported', getSpeechErrorMessageVi('not-supported'));
    options.onEnd?.();
    return { stop: () => undefined, abort: () => undefined };
  }

  const controller = startSpeechRecognitionSession(options, Ctor, canRecord, releaseGlobal, true);
  selfAbortRef = controller.abort;
  activePronunciationAbort = selfAbortRef;
  return controller;
}

// -----------------------------------------------------------------------------
// Local Pronunciation Score Persistence (per user)
// -----------------------------------------------------------------------------

function getStorageKey(uid?: string | null): string {
  return uid ? `${STORAGE_PREFIX}_${uid}` : `${STORAGE_PREFIX}_guest`;
}

export function loadPronunciationHistory(
  uid?: string | null
): Record<string, StoredPronunciationRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, StoredPronunciationRecord>;
  } catch {
    return {};
  }
}

export function savePronunciationRecord(params: {
  uid?: string | null;
  vocabId: string;
  word: string;
  evaluation: PronunciationEvaluation;
}): {
  record: StoredPronunciationRecord;
  history: Record<string, StoredPronunciationRecord>;
  newlyPassedForExp: boolean;
} {
  const { uid, vocabId, word, evaluation } = params;
  const history = loadPronunciationHistory(uid);
  const existing = history[vocabId];
  const alreadyAwarded = Boolean(existing?.expAwarded);
  const newlyPassedForExp = !alreadyAwarded && evaluation.passed;

  const updated: StoredPronunciationRecord = {
    vocabId,
    word,
    bestScore: Math.max(existing?.bestScore ?? 0, evaluation.score),
    lastScore: evaluation.score,
    attempts: (existing?.attempts ?? 0) + 1,
    lastTranscript: evaluation.transcript,
    accent: evaluation.accent,
    expAwarded: alreadyAwarded || newlyPassedForExp,
    updatedAt: Date.now(),
  };

  const nextHistory = {
    ...history,
    [vocabId]: updated,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getStorageKey(uid), JSON.stringify(nextHistory));
    } catch {
      // Ignore quota errors
    }
  }

  return {
    record: updated,
    history: nextHistory,
    newlyPassedForExp,
  };
}

export function computePronunciationStats(
  history: Record<string, StoredPronunciationRecord>,
  restrictIds?: Set<string>
): PronunciationHistoryStats {
  const records = Object.values(history).filter((r) =>
    restrictIds ? restrictIds.has(r.vocabId) : true
  );
  if (records.length === 0) {
    return {
      practicedCount: 0,
      masteredCount: 0,
      totalAttempts: 0,
      averageBestScore: 0,
    };
  }

  let masteredCount = 0;
  let totalAttempts = 0;
  let scoreSum = 0;

  for (const r of records) {
    if (r.bestScore >= 80) masteredCount += 1;
    totalAttempts += r.attempts;
    scoreSum += r.bestScore;
  }

  return {
    practicedCount: records.length,
    masteredCount,
    totalAttempts,
    averageBestScore: Math.round(scoreSum / records.length),
  };
}

export interface ContinuousSpeechController {
  stop: () => void;
  abort: () => void;
}

/**
 * Continuous multi-sentence English speech recognition helper for 2-way AI voice chat
 * and Mock Speaking exams. Automatically accumulates finalized segments, reports live
 * interim text + average engine confidence, and handles browser silence restarts smoothly
 * until the user stops or maxDurationMs elapses.
 */
export function startContinuousSpeechCapture(options: {
  accent: SpeechAccent;
  autoRestartOnSilence?: boolean;
  maxDurationMs?: number;
  onStart?: () => void;
  onSound?: () => void;
  onTranscriptChange: (payload: {
    finalText: string;
    interimText: string;
    combinedText: string;
    avgConfidence: number;
  }) => void;
  onComplete?: (payload: {
    transcript: string;
    avgConfidence: number;
    durationSec: number;
  }) => void;
  onError: (code: SpeechRecognitionErrorCode, messageVi: string) => void;
}): ContinuousSpeechController {
  const Ctor = getRecognitionConstructor();
  if (!Ctor) {
    options.onError('not-supported', getSpeechErrorMessageVi('not-supported'));
    return { stop: () => undefined, abort: () => undefined };
  }

  let stoppedByUser = false;
  let aborted = false;
  let activeRecognition: BrowserSpeechRecognition | null = null;
  let committedParts: string[] = [];
  let latestInterim = '';
  let confidenceSum = 0;
  let confidenceCount = 0;
  const startedAt = Date.now();
  let maxTimer: number | null = null;

  const clearMaxTimer = () => {
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
  };

  const getCombined = () => {
    const finalText = committedParts.join(' ').replace(/\s+/g, ' ').trim();
    const interimText = latestInterim.trim();
    const combinedText = [finalText, interimText].filter(Boolean).join(' ').trim();
    const avgConfidence =
      confidenceCount > 0 ? Math.round((confidenceSum / confidenceCount) * 100) / 100 : 0.85;
    return { finalText, interimText, combinedText, avgConfidence };
  };

  const mapErr = (raw: string): SpeechRecognitionErrorCode => {
    switch (raw) {
      case 'not-allowed':
        return 'not-allowed';
      case 'service-not-allowed':
        return 'service-not-allowed';
      case 'language-not-supported':
        return 'not-supported';
      case 'no-speech':
        return 'no-speech';
      case 'audio-capture':
        return 'audio-capture';
      case 'network':
        return 'network';
      case 'aborted':
        return 'aborted';
      default:
        return 'unknown';
    }
  };

  const finishNormally = () => {
    clearMaxTimer();
    if (aborted) return;
    const { combinedText, avgConfidence } = getCombined();
    const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    options.onComplete?.({
      transcript: combinedText,
      avgConfidence,
      durationSec,
    });
  };

  const launchInstance = () => {
    if (stoppedByUser || aborted) return;
    const rec = new Ctor();
    activeRecognition = rec;
    rec.lang = options.accent;
    rec.continuous = Boolean(options.autoRestartOnSilence);
    rec.interimResults = true;
    rec.maxAlternatives = 2;

    rec.onaudiostart = () => {
      options.onStart?.();
    };
    rec.onsoundstart = () => {
      options.onSound?.();
    };
    rec.onspeechstart = () => {
      options.onSound?.();
    };

    rec.onresult = (event) => {
      if (aborted) return;
      const interimBatch: string[] = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (!result || result.length === 0) continue;
        const alt = result[0];
        if (!alt?.transcript) continue;
        if (result.isFinal) {
          const piece = alt.transcript.trim();
          if (piece) {
            committedParts.push(piece);
            if (typeof alt.confidence === 'number' && alt.confidence > 0) {
              confidenceSum += alt.confidence;
              confidenceCount += 1;
            }
          }
        } else {
          const piece = alt.transcript.trim();
          if (piece) interimBatch.push(piece);
        }
      }
      latestInterim = interimBatch.join(' ');
      options.onTranscriptChange(getCombined());
    };

    rec.onerror = (event) => {
      if (aborted) return;
      const code = mapErr(event.error || 'unknown');
      if (code === 'no-speech' && options.autoRestartOnSilence && !stoppedByUser) {
        // Keep listening during brief thinking pauses in Speaking Mock Exams
        return;
      }
      stoppedByUser = true;
      clearMaxTimer();
      if (code !== 'aborted') {
        options.onError(code, getSpeechErrorMessageVi(code));
      }
    };

    rec.onend = () => {
      if (aborted) return;
      if (!stoppedByUser && options.autoRestartOnSilence) {
        // Commit any trailing interim text before restarting smoothly
        if (latestInterim.trim()) {
          committedParts.push(latestInterim.trim());
          latestInterim = '';
          options.onTranscriptChange(getCombined());
        }
        try {
          launchInstance();
          return;
        } catch {
          // Fall through to complete if browser blocks restart
        }
      }
      finishNormally();
    };

    try {
      rec.start();
    } catch {
      stoppedByUser = true;
      clearMaxTimer();
      options.onError('unknown', getSpeechErrorMessageVi('unknown'));
    }
  };

  if (options.maxDurationMs && options.maxDurationMs > 0) {
    maxTimer = window.setTimeout(() => {
      stoppedByUser = true;
      try {
        activeRecognition?.stop();
      } catch {
        finishNormally();
      }
    }, options.maxDurationMs);
  }

  launchInstance();

  return {
    stop: () => {
      stoppedByUser = true;
      clearMaxTimer();
      try {
        activeRecognition?.stop();
      } catch {
        finishNormally();
      }
    },
    abort: () => {
      aborted = true;
      stoppedByUser = true;
      clearMaxTimer();
      try {
        activeRecognition?.abort();
      } catch {
        // Ignore
      }
    },
  };
}

