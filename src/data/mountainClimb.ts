import { ALL_DEFAULT_LESSONS } from './index';
import { DEFAULT_EQUIPPED_GEAR } from './pilotGearCatalog';
import type {
  LeaderboardPilotEquipped,
  LessonDoc,
  MountainClimbQuestion,
  MountainPeakTier,
  MountainPilotSnapshot,
  PilotGender,
} from '../types';

export interface MountainPeakConfig {
  tier: MountainPeakTier;
  nameVi: string;
  shortNameVi: string;
  subtitleVi: string;
  elevationMeters: number;
  perQuestionGems: number;
  summitBonusGems: number;
  maxTotalGems: number;
  difficultyVi: string;
  timeLimitMinutes: number;
  timeLimitMs: number;
  accentHex: string;
  badgeClass: string;
}

export const MOUNTAIN_PER_QUESTION_GEMS = 100;

export const MOUNTAIN_PEAKS: MountainPeakConfig[] = [
  {
    tier: 15,
    nameVi: 'Núi Đá Mây · 15 Câu',
    shortNameVi: 'Núi 15 câu',
    subtitleVi: 'Cung đường khởi đầu cho 2 phi công phối hợp ăn ý',
    elevationMeters: 1500,
    perQuestionGems: 100,
    summitBonusGems: 500,
    maxTotalGems: 15 * 100 + 500,
    difficultyVi: 'Vừa phải',
    timeLimitMinutes: 60,
    timeLimitMs: 60 * 60 * 1000,
    accentHex: '#10b981',
    badgeClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
  },
  {
    tier: 20,
    nameVi: 'Đỉnh Bạch Vân · 20 Câu',
    shortNameVi: 'Núi 20 câu',
    subtitleVi: 'Vách đá cao mù sương với thưởng đỉnh gấp đôi',
    elevationMeters: 2400,
    perQuestionGems: 100,
    summitBonusGems: 1000,
    maxTotalGems: 20 * 100 + 1000,
    difficultyVi: 'Thử thách',
    timeLimitMinutes: 120,
    timeLimitMs: 120 * 60 * 1000,
    accentHex: '#f59e0b',
    badgeClass: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
  },
  {
    tier: 30,
    nameVi: 'Đỉnh Thiên Sơn · 30 Câu',
    shortNameVi: 'Núi 30 câu',
    subtitleVi: 'Nóc nhà tuyết phủ dành cho cặp đôi huyền thoại',
    elevationMeters: 3800,
    perQuestionGems: 100,
    summitBonusGems: 1500,
    maxTotalGems: 30 * 100 + 1500,
    difficultyVi: 'Huyền thoại',
    timeLimitMinutes: 180,
    timeLimitMs: 180 * 60 * 1000,
    accentHex: '#8b5cf6',
    badgeClass: 'border-violet-400/35 bg-violet-500/15 text-violet-300',
  },
];

export function getMountainPeakConfig(tier: number): MountainPeakConfig {
  return (
    MOUNTAIN_PEAKS.find((p) => p.tier === tier) || MOUNTAIN_PEAKS[0]
  );
}

export function formatMountainCountdown(ms: number): string {
  const safeSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function sanitizeGearId(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function normalizeMountainPilotSnapshot(
  partial?: Partial<LeaderboardPilotEquipped> | null,
  fallbackGender: PilotGender = 'male'
): MountainPilotSnapshot {
  const gender: PilotGender =
    partial?.gender === 'female' || partial?.gender === 'male'
      ? partial.gender
      : fallbackGender === 'female'
        ? 'female'
        : 'male';
  return {
    gender,
    helmet: sanitizeGearId(partial?.helmet, DEFAULT_EQUIPPED_GEAR.helmet),
    goggles: sanitizeGearId(partial?.goggles, DEFAULT_EQUIPPED_GEAR.goggles),
    suit: sanitizeGearId(partial?.suit, DEFAULT_EQUIPPED_GEAR.suit),
    scarf: sanitizeGearId(partial?.scarf, DEFAULT_EQUIPPED_GEAR.scarf),
    backpack: sanitizeGearId(partial?.backpack, DEFAULT_EQUIPPED_GEAR.backpack),
    companion: sanitizeGearId(partial?.companion, DEFAULT_EQUIPPED_GEAR.companion),
  };
}

function clampText(text: unknown, maxLen: number): string {
  const raw = typeof text === 'string' ? text : text == null ? '' : String(text);
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

function sanitizeQuestionId(raw: unknown, fallbackIdx: number): string {
  const text = typeof raw === 'string' ? raw : raw == null ? '' : String(raw);
  const cleaned = text.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `mq_${fallbackIdx}_${Date.now().toString(36)}`;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const FALLBACK_MOUNTAIN_QUESTIONS: MountainClimbQuestion[] = [
  {
    id: 'fb_q1',
    prompt: 'Choose the correct English word for "sân bay":',
    options: ['Airport', 'Harbor', 'Station', 'Runway'],
    correctIndex: 0,
    explanationVi: '"Airport" nghĩa là sân bay, nơi máy bay cất và hạ cánh.',
    levelId: 'A1',
  },
  {
    id: 'fb_q2',
    prompt: 'She ___ to work by bus every morning.',
    options: ['go', 'goes', 'going', 'went'],
    correctIndex: 1,
    explanationVi: 'Thì hiện tại đơn với chủ ngữ số ít "She" chia động từ thêm "-es" -> "goes".',
    levelId: 'A1',
  },
  {
    id: 'fb_q3',
    prompt: 'What does "accomplish" mean in Vietnamese?',
    options: ['Từ bỏ', 'Hoàn thành xuất sắc', 'Trì hoãn', 'Phản đối'],
    correctIndex: 1,
    explanationVi: '"Accomplish" (v) có nghĩa là hoàn thành, đạt được mục tiêu.',
    levelId: 'B1',
  },
  {
    id: 'fb_q4',
    prompt: 'If it rains tomorrow, we ___ the climb.',
    options: ['postpone', 'will postpone', 'postponed', 'would postpone'],
    correctIndex: 1,
    explanationVi: 'Câu điều kiện loại 1 diễn tả khả năng có thật ở tương lai dùng "will + V".',
    levelId: 'A2',
  },
  {
    id: 'fb_q5',
    prompt: 'Choose the closest synonym of "courageous":',
    options: ['Brave', 'Timid', 'Fragile', 'Careless'],
    correctIndex: 0,
    explanationVi: '"Courageous" và "Brave" đều có nghĩa là dũng cảm, can đảm.',
    levelId: 'B1',
  },
  {
    id: 'fb_q6',
    prompt: 'We have been studying English ___ five years.',
    options: ['since', 'for', 'during', 'from'],
    correctIndex: 1,
    explanationVi: 'Dùng "for + khoảng thời gian" (five years) trong thì hiện tại hoàn thành tiếp diễn.',
    levelId: 'A2',
  },
  {
    id: 'fb_q7',
    prompt: 'Nghĩa tiếng Việt của cụm từ "teamwork" là gì?',
    options: ['Làm việc nhóm', 'Làm việc độc lập', 'Quản lý thời gian', 'Nghỉ phép'],
    correctIndex: 0,
    explanationVi: '"Teamwork" nghĩa là tinh thần hợp tác / làm việc nhóm.',
    levelId: 'A2',
  },
  {
    id: 'fb_q8',
    prompt: 'The summit was higher ___ we had expected.',
    options: ['as', 'than', 'that', 'from'],
    correctIndex: 1,
    explanationVi: 'So sánh hơn dùng cấu trúc "adj-er / more adj + than".',
    levelId: 'A2',
  },
  {
    id: 'fb_q9',
    prompt: 'What is the opposite of "ascend" (leo lên)?',
    options: ['Descend', 'Expand', 'Attempt', 'Protect'],
    correctIndex: 0,
    explanationVi: '"Ascend" (đi lên, leo lên) trái nghĩa với "Descend" (đi xuống, hạ xuống).',
    levelId: 'B2',
  },
  {
    id: 'fb_q10',
    prompt: 'Neither Minh nor Lan ___ ready for the expedition yet.',
    options: ['are', 'is', 'were', 'be'],
    correctIndex: 1,
    explanationVi: 'Với "Neither A nor B", động từ chia theo chủ ngữ gần nhất (Lan -> số ít -> is).',
    levelId: 'B1',
  },
  {
    id: 'fb_q11',
    prompt: 'Choose the correct word: "Please fasten your ___ before takeoff."',
    options: ['seatbelt', 'helmet', 'luggage', 'compass'],
    correctIndex: 0,
    explanationVi: '"Fasten your seatbelt" nghĩa là thắt dây an toàn trước khi cất cánh.',
    levelId: 'A2',
  },
  {
    id: 'fb_q12',
    prompt: 'Which word means "kiên trì, bền bỉ"?',
    options: ['Perseverance', 'Hesitation', 'Compliment', 'Distraction'],
    correctIndex: 0,
    explanationVi: '"Perseverance" (n) nghĩa là sự kiên trì, nhẫn nại vượt khó.',
    levelId: 'B2',
  },
  {
    id: 'fb_q13',
    prompt: 'By the time they arrived at base camp, the sun ___.',
    options: ['sets', 'has set', 'had set', 'will set'],
    correctIndex: 2,
    explanationVi: 'Hành động xảy ra trước một mốc quá khứ dùng thì quá khứ hoàn thành ("had set").',
    levelId: 'B1',
  },
  {
    id: 'fb_q14',
    prompt: 'What does "collaborate" mean?',
    options: ['Cộng tác, hợp tác', 'Tranh cãi', 'Phân tán', 'Từ chối'],
    correctIndex: 0,
    explanationVi: '"Collaborate" (v) nghĩa là hợp tác, cùng làm việc hướng tới mục tiêu chung.',
    levelId: 'B1',
  },
  {
    id: 'fb_q15',
    prompt: 'Choose the right preposition: "We succeeded ___ reaching the peak."',
    options: ['on', 'at', 'in', 'with'],
    correctIndex: 2,
    explanationVi: 'Cấu trúc cố định: "succeed in + V-ing" (thành công trong việc gì).',
    levelId: 'B1',
  },
  {
    id: 'fb_q16',
    prompt: 'Nghĩa tiếng Việt của "altitude" là gì?',
    options: ['Độ cao (so với mực nước biển)', 'Vận tốc gió', 'Nhiệt độ phòng', 'Áp suất lốp'],
    correctIndex: 0,
    explanationVi: '"Altitude" (n) chỉ độ cao của máy bay hoặc đỉnh núi so với mực nước biển.',
    levelId: 'B2',
  },
  {
    id: 'fb_q17',
    prompt: 'I look forward to ___ the summit with you!',
    options: ['reach', 'reaching', 'reached', 'be reach'],
    correctIndex: 1,
    explanationVi: 'Cấu trúc "look forward to + V-ing" (mong đợi điều gì).',
    levelId: 'B1',
  },
  {
    id: 'fb_q18',
    prompt: 'Which adjective best describes "phong cảnh ngoạn mục"?',
    options: ['Breathtaking', 'Ordinary', 'Crowded', 'Exhausted'],
    correctIndex: 0,
    explanationVi: '"Breathtaking" nghĩa là đẹp ngoạn mục, khiến người xem choáng ngợp.',
    levelId: 'B2',
  },
  {
    id: 'fb_q19',
    prompt: 'She speaks English ___ than anyone else in the club.',
    options: ['more fluent', 'most fluently', 'more fluently', 'fluenter'],
    correctIndex: 2,
    explanationVi: 'So sánh hơn của trạng từ dài "fluently" dùng "more fluently".',
    levelId: 'A2',
  },
  {
    id: 'fb_q20',
    prompt: 'What does "milestone" refer to?',
    options: ['Cột mốc quan trọng', 'Đá cuội nhỏ', 'Biển báo giao thông', 'Hành lý xách tay'],
    correctIndex: 0,
    explanationVi: '"Milestone" nghĩa là cột mốc đánh dấu một thành tựu hoặc giai đoạn quan trọng.',
    levelId: 'B2',
  },
  {
    id: 'fb_q21',
    prompt: 'Choose the correct form: "They are keen ___ learning aviation English."',
    options: ['on', 'at', 'with', 'for'],
    correctIndex: 0,
    explanationVi: 'Cụm tính từ cố định "be keen on + V-ing/Noun" nghĩa là yêu thích, hào hứng.',
    levelId: 'B1',
  },
  {
    id: 'fb_q22',
    prompt: 'What is the English word for "la bàn"?',
    options: ['Compass', 'Helmet', 'Runway', 'Anchor'],
    correctIndex: 0,
    explanationVi: '"Compass" là chiếc la bàn dùng để xác định phương hướng.',
    levelId: 'A2',
  },
  {
    id: 'fb_q23',
    prompt: 'Hardly ___ reached the ridge when the clouds cleared.',
    options: ['they had', 'had they', 'did they', 'they have'],
    correctIndex: 1,
    explanationVi: 'Đảo ngữ với "Hardly + had + S + V3/ed + when..." diễn tả việc vừa mới xảy ra.',
    levelId: 'C1',
  },
  {
    id: 'fb_q24',
    prompt: 'Choose the closest meaning to "resilient":',
    options: ['Kiên cường, phục hồi nhanh', 'Dễ nản lòng', 'Thiếu kinh nghiệm', 'Nóng vội'],
    correctIndex: 0,
    explanationVi: '"Resilient" miêu tả sự kiên cường, bền bỉ trước thử thách.',
    levelId: 'B2',
  },
  {
    id: 'fb_q25',
    prompt: 'The captain advised us ___ calm during turbulence.',
    options: ['stay', 'staying', 'to stay', 'stayed'],
    correctIndex: 2,
    explanationVi: 'Cấu trúc "advise + someone + to V" (khuyên ai làm gì).',
    levelId: 'A2',
  },
  {
    id: 'fb_q26',
    prompt: 'Which word means "tầm nhìn xa"?',
    options: ['Visibility', 'Velocity', 'Gravity', 'Humidity'],
    correctIndex: 0,
    explanationVi: '"Visibility" (n) trong hàng không và leo núi chỉ tầm nhìn xa.',
    levelId: 'B2',
  },
  {
    id: 'fb_q27',
    prompt: 'Not only the pilot ___ the co-pilot checked the instruments.',
    options: ['and also', 'but also', 'or else', 'as well'],
    correctIndex: 1,
    explanationVi: 'Cấu trúc song hành "Not only ... but also ..." (không những ... mà còn ...).',
    levelId: 'B1',
  },
  {
    id: 'fb_q28',
    prompt: 'What does "itinerary" mean?',
    options: ['Lịch trình chuyến đi', 'Vé khứ hồi', 'Hộ chiếu', 'Thẻ lên máy bay'],
    correctIndex: 0,
    explanationVi: '"Itinerary" (n) là kế hoạch / lịch trình chi tiết cho chuyến đi.',
    levelId: 'B1',
  },
  {
    id: 'fb_q29',
    prompt: 'We must ___ safety checks before starting the ascent.',
    options: ['carry out', 'give up', 'put off', 'turn down'],
    correctIndex: 0,
    explanationVi: '"Carry out" (phrasal verb) nghĩa là tiến hành, thực hiện.',
    levelId: 'B1',
  },
  {
    id: 'fb_q30',
    prompt: 'Choose the right word: "Success requires both skill and ___."',
    options: ['dedication', 'hesitation', 'confusion', 'negligence'],
    correctIndex: 0,
    explanationVi: '"Dedication" (n) là sự tận tâm, cống hiến.',
    levelId: 'B2',
  },
];

export function buildEnglishQuizPool(
  sourceLessons: LessonDoc[],
  count = 120
): MountainClimbQuestion[] {
  const lessonsPool = sourceLessons.length > 0 ? sourceLessons : ALL_DEFAULT_LESSONS;
  const activeLessons = lessonsPool.filter((l) => l && l.isPublished !== false);
  const candidates: MountainClimbQuestion[] = [];
  const seenPrompts = new Set<string>();

  // 1. Collect authentic lesson quiz questions (without long reading passages)
  for (const lesson of activeLessons) {
    const levelId = clampText(lesson.levelId || 'A1', 32) || 'A1';
    for (const q of lesson.quiz || []) {
      if (!q || q.passage || !Array.isArray(q.options) || q.options.length !== 4) continue;
      const numericCorrect =
        typeof q.correctIndex === 'number'
          ? q.correctIndex
          : typeof q.correctIndex === 'string'
            ? Number(q.correctIndex)
            : Number.NaN;
      if (!Number.isInteger(numericCorrect) || numericCorrect < 0 || numericCorrect > 3) continue;
      const prompt = clampText(q.question, 300);
      if (prompt.length < 4) continue;
      const key = prompt.toLowerCase();
      if (seenPrompts.has(key)) continue;

      const cleanOptions = q.options.map((o) => clampText(o, 170));
      if (cleanOptions.some((o) => !o) || new Set(cleanOptions).size < 4) continue;

      seenPrompts.add(key);
      candidates.push({
        id: sanitizeQuestionId(q.id || `${lesson.lessonId}_${candidates.length}`, candidates.length),
        prompt,
        options: [cleanOptions[0], cleanOptions[1], cleanOptions[2], cleanOptions[3]],
        correctIndex: numericCorrect,
        explanationVi:
          clampText(q.explanationVi || 'Hãy ghi nhớ cấu trúc và nghĩa từ vựng trong câu này.', 300) ||
          'Đáp án chính xác theo ngữ pháp và từ vựng chuẩn.',
        levelId,
      });
    }
  }

  // 2. Generate crisp vocabulary MCQs from curriculum vocabulary to guarantee huge variety
  const allVocab = activeLessons.flatMap((lesson) =>
    (lesson.vocabulary || []).map((v) => ({
      ...v,
      levelId: clampText(lesson.levelId || 'A1', 32) || 'A1',
    }))
  );

  const uniqueMeaningPool = Array.from(
    new Set(
      allVocab
        .map((v) => clampText(v.meaningVi || '', 160))
        .filter((m) => m.length >= 2)
    )
  );
  const uniqueWordPool = Array.from(
    new Set(
      allVocab
        .map((v) => clampText(v.word || '', 120))
        .filter((w) => w.length >= 2)
    )
  );

  if (uniqueMeaningPool.length >= 8 && uniqueWordPool.length >= 8) {
    const shuffledVocab = shuffleArray(allVocab).slice(0, 140);
    for (let i = 0; i < shuffledVocab.length; i++) {
      const v = shuffledVocab[i];
      const word = clampText(v.word || '', 120);
      const meaning = clampText(v.meaningVi || '', 160);
      if (!word || !meaning) continue;

      const askEnToVi = i % 2 === 0;
      if (askEnToVi) {
        const prompt = clampText(
          `Nghĩa tiếng Việt của "${word}"${v.ipa ? ` (${v.ipa})` : ''} là gì?`,
          300
        );
        const key = prompt.toLowerCase();
        if (seenPrompts.has(key)) continue;

        const distractors = shuffleArray(
          uniqueMeaningPool.filter((m) => m.toLowerCase() !== meaning.toLowerCase())
        ).slice(0, 3);
        if (distractors.length < 3) continue;

        const mixed = shuffleArray([meaning, ...distractors]);
        const correctIndex = mixed.indexOf(meaning);
        if (correctIndex < 0) continue;

        seenPrompts.add(key);
        candidates.push({
          id: sanitizeQuestionId(`voc_ev_${v.id}_${i}`, candidates.length),
          prompt,
          options: [mixed[0], mixed[1], mixed[2], mixed[3]],
          correctIndex,
          explanationVi: clampText(
            `"${word}" (${v.partOfSpeech || 'từ vựng'}) có nghĩa là "${meaning}".${
              v.exampleEn ? ` Ví dụ: ${v.exampleEn}` : ''
            }`,
            300
          ),
          levelId: v.levelId,
        });
      } else {
        const prompt = clampText(
          `Từ tiếng Anh nào có nghĩa là "${meaning}"?`,
          300
        );
        const key = prompt.toLowerCase();
        if (seenPrompts.has(key)) continue;

        const distractors = shuffleArray(
          uniqueWordPool.filter((w) => w.toLowerCase() !== word.toLowerCase())
        ).slice(0, 3);
        if (distractors.length < 3) continue;

        const mixed = shuffleArray([word, ...distractors]);
        const correctIndex = mixed.indexOf(word);
        if (correctIndex < 0) continue;

        seenPrompts.add(key);
        candidates.push({
          id: sanitizeQuestionId(`voc_ve_${v.id}_${i}`, candidates.length),
          prompt,
          options: [mixed[0], mixed[1], mixed[2], mixed[3]],
          correctIndex,
          explanationVi: clampText(
            `Đáp án đúng là "${word}"${v.ipa ? ` (${v.ipa})` : ''} — nghĩa là "${meaning}".`,
            300
          ),
          levelId: v.levelId,
        });
      }
    }
  }

  const picked = shuffleArray(candidates).slice(0, count);
  if (picked.length < count) {
    for (const fb of shuffleArray(FALLBACK_MOUNTAIN_QUESTIONS)) {
      if (picked.length >= count) break;
      if (!seenPrompts.has(fb.prompt.toLowerCase())) {
        seenPrompts.add(fb.prompt.toLowerCase());
        picked.push(fb);
      }
    }
  }
  return picked.slice(0, count);
}

export function buildMountainQuestionDeck(
  sourceLessons: LessonDoc[],
  count: MountainPeakTier
): MountainClimbQuestion[] {
  return buildEnglishQuizPool(sourceLessons, count);
}
