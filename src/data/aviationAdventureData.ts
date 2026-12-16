import { LESSONS_A1 } from './lessonsA1';
import { LESSONS_A2 } from './lessonsA2';
import { LESSONS_B1 } from './lessonsB1';
import { LESSONS_B2 } from './lessonsB2';
import { LESSONS_C1 } from './lessonsC1';
import type { LearnerCEFRLevel, LessonDoc } from '../types';

export type AviationGameMode =
  | 'word-rain'
  | 'speed-typing'
  | 'sentence-mission'
  | 'listening-atc'
  | 'boss-flight';

export interface AviationAirportMeta {
  levelId: LearnerCEFRLevel;
  code: string;
  nameEn: string;
  nameVi: string;
  cityTag: string;
  accentHex: string;
  position3D: [number, number, number];
  bossName: string;
  bossTitleVi: string;
  bossColorHex: string;
}

export const AVIATION_AIRPORTS: readonly AviationAirportMeta[] = [
  {
    levelId: 'A1',
    code: 'EP-A1',
    nameEn: 'A1 – BEGINNER AIRPORT',
    nameVi: 'Sân bay Khởi hành A1',
    cityTag: 'Hanoi Skyport',
    accentHex: '#38BDF8',
    position3D: [-8.5, 0.25, 3.2],
    bossName: 'Captain Cumulus',
    bossTitleVi: 'Trùm Mây Tích A1',
    bossColorHex: '#38BDF8',
  },
  {
    levelId: 'A2',
    code: 'EP-A2',
    nameEn: 'A2 – ELEMENTARY AIRPORT',
    nameVi: 'Sân bay Cất cánh A2',
    cityTag: 'Singapore Changi Hub',
    accentHex: '#34D399',
    position3D: [-4.2, 0.45, -1.8],
    bossName: 'Baron Foghorn',
    bossTitleVi: 'Trùm Sương Mù A2',
    bossColorHex: '#34D399',
  },
  {
    levelId: 'B1',
    code: 'EP-B1',
    nameEn: 'B1 – INTERMEDIATE AIRPORT',
    nameVi: 'Sân bay Xuyên mây B1',
    cityTag: 'Tokyo Haneda Bay',
    accentHex: '#F59E0B',
    position3D: [0.2, 0.65, 2.2],
    bossName: 'Professor Turbulence',
    bossTitleVi: 'Giáo sư Nhiễu động B1',
    bossColorHex: '#F59E0B',
  },
  {
    levelId: 'B2',
    code: 'EP-B2',
    nameEn: 'B2 – UPPER INTERMEDIATE AIRPORT',
    nameVi: 'Sân bay Đại dương B2',
    cityTag: 'London Heathrow Gate',
    accentHex: '#FF6B00',
    position3D: [4.6, 0.9, -2.0],
    bossName: 'Commander Cyclone',
    bossTitleVi: 'Tư lệnh Cuồng phong B2',
    bossColorHex: '#FF6B00',
  },
  {
    levelId: 'C1',
    code: 'EP-C1',
    nameEn: 'C1 – ADVANCED AIRPORT',
    nameVi: 'Sân bay Quốc tế C1',
    cityTag: 'New York JFK Summit',
    accentHex: '#A855F7',
    position3D: [8.8, 1.25, 1.4],
    bossName: 'Emperor Stratosphere',
    bossTitleVi: 'Hoàng đế Tầng Bình Lưu C1',
    bossColorHex: '#A855F7',
  },
] as const;

export interface WordRainEntry {
  word: string;
  meaningVi: string;
  ipa: string;
  levelId: LearnerCEFRLevel;
}

export interface SpeedPassageEntry {
  id: string;
  levelId: LearnerCEFRLevel;
  title: string;
  routeLabel: string;
  text: string;
  timeLimitSec: number;
}

export interface SentenceMissionDestination {
  id: string;
  titleEn: string;
  titleVi: string;
  levelId: LearnerCEFRLevel;
  cityCode: string;
  sentences: {
    en: string;
    vi: string;
  }[];
}

export interface ListeningAtcItem {
  id: string;
  levelId: LearnerCEFRLevel;
  category: 'vocab' | 'dialogue' | 'announcement' | 'atc';
  categoryLabelVi: string;
  text: string;
  viHint: string;
}

export interface AviationLocalStats {
  bestWpm: number;
  lastWpm: number;
  avgAccuracy: number;
  totalSessions: number;
  totalPracticeSec: number;
  totalWordsTyped: number;
  missionsCompleted: string[];
  defeatedBosses: LearnerCEFRLevel[];
  reduced3DMode: boolean;
}

export const DEFAULT_AVIATION_STATS: AviationLocalStats = {
  bestWpm: 0,
  lastWpm: 0,
  avgAccuracy: 0,
  totalSessions: 0,
  totalPracticeSec: 0,
  totalWordsTyped: 0,
  missionsCompleted: [],
  defeatedBosses: [],
  reduced3DMode: false,
};

export function getAviationStatsStorageKey(uid?: string): string {
  return `pilot_aviation_adventure_stats_v1_${uid || 'guest'}`;
}

export function readAviationLocalStats(uid?: string): AviationLocalStats {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  try {
    const raw = window.localStorage.getItem(getAviationStatsStorageKey(uid));
    if (!raw) {
      return { ...DEFAULT_AVIATION_STATS, reduced3DMode: Boolean(prefersReduced) };
    }
    const parsed = JSON.parse(raw) as Partial<AviationLocalStats>;
    return {
      bestWpm: typeof parsed.bestWpm === 'number' ? parsed.bestWpm : 0,
      lastWpm: typeof parsed.lastWpm === 'number' ? parsed.lastWpm : 0,
      avgAccuracy: typeof parsed.avgAccuracy === 'number' ? parsed.avgAccuracy : 0,
      totalSessions: typeof parsed.totalSessions === 'number' ? parsed.totalSessions : 0,
      totalPracticeSec: typeof parsed.totalPracticeSec === 'number' ? parsed.totalPracticeSec : 0,
      totalWordsTyped: typeof parsed.totalWordsTyped === 'number' ? parsed.totalWordsTyped : 0,
      missionsCompleted: Array.isArray(parsed.missionsCompleted)
        ? parsed.missionsCompleted.filter((x): x is string => typeof x === 'string')
        : [],
      defeatedBosses: Array.isArray(parsed.defeatedBosses)
        ? parsed.defeatedBosses.filter((x): x is LearnerCEFRLevel =>
            ['A1', 'A2', 'B1', 'B2', 'C1'].includes(String(x))
          )
        : [],
      reduced3DMode:
        typeof parsed.reduced3DMode === 'boolean'
          ? parsed.reduced3DMode
          : Boolean(prefersReduced),
    };
  } catch {
    return { ...DEFAULT_AVIATION_STATS, reduced3DMode: Boolean(prefersReduced) };
  }
}

export function writeAviationLocalStats(uid: string | undefined, next: AviationLocalStats): void {
  try {
    window.localStorage.setItem(getAviationStatsStorageKey(uid), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

const LESSONS_BY_LEVEL: Record<LearnerCEFRLevel, LessonDoc[]> = {
  A1: LESSONS_A1,
  A2: LESSONS_A2,
  B1: LESSONS_B1,
  B2: LESSONS_B2,
  C1: LESSONS_C1,
};

let cachedWordRainPools: Record<LearnerCEFRLevel, WordRainEntry[]> | null = null;

export function getWordRainPool(levelId: LearnerCEFRLevel): WordRainEntry[] {
  if (!cachedWordRainPools) {
    cachedWordRainPools = { A1: [], A2: [], B1: [], B2: [], C1: [] };
    (['A1', 'A2', 'B1', 'B2', 'C1'] as const).forEach((lvl) => {
      const seen = new Set<string>();
      for (const lesson of LESSONS_BY_LEVEL[lvl]) {
        for (const v of lesson.vocabulary || []) {
          const clean = v.word.trim();
          // Keep clean typable single words or short two-word phrases without punctuation clutter
          if (!clean || !/^[A-Za-z][A-Za-z -]{1,18}$/.test(clean)) continue;
          const key = clean.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          cachedWordRainPools![lvl].push({
            word: clean,
            meaningVi: v.meaningVi.trim(),
            ipa: v.ipa || '',
            levelId: lvl,
          });
        }
      }
    });
  }
  return cachedWordRainPools[levelId] || cachedWordRainPools.A1;
}

export const SPEED_TYPING_PASSAGES: readonly SpeedPassageEntry[] = [
  {
    id: 'spd-a1-1',
    levelId: 'A1',
    title: 'First Morning Flight',
    routeLabel: 'A1 · Runway Alpha → Clear Skies',
    timeLimitSec: 90,
    text: 'The sun is bright in the blue sky today. Our small plane is ready on the runway. The young pilot checks the map and smiles. We fly over green hills and white clouds. Learning English every day helps us travel around the world with joy.',
  },
  {
    id: 'spd-a1-2',
    levelId: 'A1',
    title: 'At the Check-In Desk',
    routeLabel: 'A1 · Beginner Terminal',
    timeLimitSec: 90,
    text: 'Good morning, I have a ticket to London. Here is my passport and one small bag. The gate number is twelve on the left side. Please enjoy your flight and have a wonderful trip with your family.',
  },
  {
    id: 'spd-a2-1',
    levelId: 'A2',
    title: 'Crossing the Clouds',
    routeLabel: 'A2 · Elementary Airway',
    timeLimitSec: 95,
    text: 'Before takeoff, the flight attendant welcomes every passenger aboard the aircraft. We fasten our seatbelts and watch the city grow smaller below the wing. Reading English signs at international airports becomes much easier when we practice every week.',
  },
  {
    id: 'spd-a2-2',
    levelId: 'A2',
    title: 'Weekend Flight to Singapore',
    routeLabel: 'A2 · Changi Approach',
    timeLimitSec: 95,
    text: 'Last weekend our team flew to Singapore for a bright cultural festival. The weather was warm and sunny when the aircraft landed smoothly. We ordered local food in English and met friendly travelers from five different countries.',
  },
  {
    id: 'spd-b1-1',
    levelId: 'B1',
    title: 'Navigating High Altitude',
    routeLabel: 'B1 · Intermediate Corridor',
    timeLimitSec: 100,
    text: 'Cruising at thirty thousand feet requires calm focus and clear communication between the cockpit and air traffic control. Whenever pilots encounter mild turbulence, they adjust altitude smoothly to keep passengers comfortable while staying right on schedule.',
  },
  {
    id: 'spd-b1-2',
    levelId: 'B1',
    title: 'Connecting Cultures Through Language',
    routeLabel: 'B1 · Pacific Crossing',
    timeLimitSec: 100,
    text: 'Developing confidence in a second language is very similar to earning a pilot license. Consistent daily practice builds steady fluency, expands practical vocabulary, and transforms unfamiliar international situations into exciting opportunities for growth.',
  },
  {
    id: 'spd-b2-1',
    levelId: 'B2',
    title: 'Transatlantic Precision',
    routeLabel: 'B2 · Atlantic Jetstream',
    timeLimitSec: 105,
    text: 'Modern aviation relies on standardized English phraseology so that crews from every continent interpret instructions without ambiguity. By combining rapid reading comprehension with accurate typing reflexes, learners reinforce both spelling accuracy and natural syntactic rhythm.',
  },
  {
    id: 'spd-c1-1',
    levelId: 'C1',
    title: 'Stratosphere Mastery',
    routeLabel: 'C1 · Global Summit Flight',
    timeLimitSec: 115,
    text: 'Achieving advanced proficiency in English demands more than memorizing isolated expressions; it entails synthesizing nuance, register, and cultural context effortlessly under pressure. Just as seasoned captains anticipate shifting weather systems well ahead of descent, articulate speakers adapt their discourse gracefully across every global forum.',
  },
];

export const SENTENCE_MISSION_DESTINATIONS: readonly SentenceMissionDestination[] = [
  {
    id: 'mission-airport',
    titleEn: 'At the Airport',
    titleVi: 'Làm thủ tục tại Sân bay',
    levelId: 'A1',
    cityCode: 'HAN',
    sentences: [
      {
        en: 'Could I have a window seat, please?',
        vi: 'Tôi có thể chọn ghế cạnh cửa sổ được không?',
      },
      {
        en: 'Where is the boarding gate for flight two zero five?',
        vi: 'Cổng lên máy bay của chuyến bay 205 ở đâu?',
      },
      {
        en: 'Here is my passport and boarding pass.',
        vi: 'Đây là hộ chiếu và thẻ lên máy bay của tôi.',
      },
      {
        en: 'Our flight will depart on time at nine thirty.',
        vi: 'Chuyến bay của chúng ta sẽ khởi hành đúng giờ lúc 9 giờ 30.',
      },
    ],
  },
  {
    id: 'mission-airplane',
    titleEn: 'On the Airplane',
    titleVi: 'Giao tiếp trên Máy bay',
    levelId: 'A2',
    cityCode: 'SKY',
    sentences: [
      {
        en: 'Please fasten your seatbelt before takeoff.',
        vi: 'Vui lòng thắt dây an toàn trước khi cất cánh.',
      },
      {
        en: 'May I have a glass of water and a blanket?',
        vi: 'Cho tôi xin một ly nước và một chiếc chăn được không?',
      },
      {
        en: 'How long will it take to reach our destination?',
        vi: 'Sẽ mất bao lâu để bay tới điểm đến của chúng ta?',
      },
      {
        en: 'The view of the clouds from the window is amazing.',
        vi: 'Khung cảnh những đám mây nhìn từ cửa sổ thật tuyệt vời.',
      },
    ],
  },
  {
    id: 'mission-hotel',
    titleEn: 'At the Hotel',
    titleVi: 'Nhận phòng tại Khách sạn',
    levelId: 'A2',
    cityCode: 'SIN',
    sentences: [
      {
        en: 'I have a reservation under the name Pilot.',
        vi: 'Tôi có đặt phòng dưới tên Pilot.',
      },
      {
        en: 'Is breakfast included in the room rate?',
        vi: 'Bữa sáng có bao gồm trong giá phòng không?',
      },
      {
        en: 'Could you recommend a good restaurant nearby?',
        vi: 'Bạn có thể giới thiệu một nhà hàng ngon gần đây không?',
      },
      {
        en: 'What time do we need to check out tomorrow?',
        vi: 'Ngày mai chúng tôi cần trả phòng lúc mấy giờ?',
      },
    ],
  },
  {
    id: 'mission-london',
    titleEn: 'In London',
    titleVi: 'Khám phá Thủ đô London',
    levelId: 'B1',
    cityCode: 'LHR',
    sentences: [
      {
        en: 'Excuse me, which underground line goes to Westminster?',
        vi: 'Xin lỗi, tuyến tàu điện ngầm nào đi tới Westminster?',
      },
      {
        en: 'Although it rained this morning, the sky is clearing up now.',
        vi: 'Mặc dù sáng nay trời mưa, bầu trời bây giờ đang quang đãng dần.',
      },
      {
        en: 'We plan to visit the British Museum after lunch.',
        vi: 'Chúng tôi dự định tham quan Bảo tàng Anh sau bữa trưa.',
      },
      {
        en: 'Would you mind taking a quick photo of our group?',
        vi: 'Bạn có phiền chụp giúp nhóm chúng tôi một tấm ảnh nhanh không?',
      },
    ],
  },
  {
    id: 'mission-newyork',
    titleEn: 'In New York',
    titleVi: 'Chuyến công tác tại New York',
    levelId: 'B2',
    cityCode: 'JFK',
    sentences: [
      {
        en: 'The skyline looks breathtaking as we approach Manhattan at sunset.',
        vi: 'Đường chân trời trông thật ngoạn mục khi chúng ta tiến gần Manhattan lúc hoàng hôn.',
      },
      {
        en: 'Could we reschedule our briefing to three o clock due to traffic?',
        vi: 'Chúng ta có thể dời buổi họp ngắn sang 3 giờ do kẹt xe được không?',
      },
      {
        en: 'I truly appreciate your hospitality during our visit to the city.',
        vi: 'Tôi thực sự trân trọng lòng hiếu khách của bạn trong chuyến thăm thành phố.',
      },
      {
        en: 'Let us walk through Central Park before heading to the theater.',
        vi: 'Hãy cùng đi dạo qua Công viên Trung tâm trước khi tới nhà hát.',
      },
    ],
  },
  {
    id: 'mission-conference',
    titleEn: 'At an International Conference',
    titleVi: 'Hội nghị Quốc tế C1',
    levelId: 'C1',
    cityCode: 'GVA',
    sentences: [
      {
        en: 'Thank you for inviting me to share our insights on global education.',
        vi: 'Cảm ơn vì đã mời tôi chia sẻ góc nhìn về giáo dục toàn cầu.',
      },
      {
        en: 'Sustainable innovation hinges on transparent collaboration across borders.',
        vi: 'Đổi mới bền vững phụ thuộc vào sự hợp tác minh bạch xuyên biên giới.',
      },
      {
        en: 'Could you elaborate on the methodology behind those remarkable findings?',
        vi: 'Bạn có thể trình bày chi tiết hơn về phương pháp luận đằng sau những phát hiện nổi bật đó không?',
      },
      {
        en: 'We look forward to forging a lasting strategic partnership with your team.',
        vi: 'Chúng tôi mong muốn xây dựng mối quan hệ đối tác chiến lược lâu dài với đội ngũ của bạn.',
      },
    ],
  },
];

export const LISTENING_ATC_BANK: readonly ListeningAtcItem[] = [
  // A1
  {
    id: 'atc-a1-1',
    levelId: 'A1',
    category: 'vocab',
    categoryLabelVi: 'Từ vựng Sân bay',
    text: 'boarding pass',
    viHint: 'Thẻ lên máy bay (2 từ)',
  },
  {
    id: 'atc-a1-2',
    levelId: 'A1',
    category: 'announcement',
    categoryLabelVi: 'Thông báo Sân bay',
    text: 'Gate five is open now.',
    viHint: 'Cổng số 5 hiện đang mở.',
  },
  {
    id: 'atc-a1-3',
    levelId: 'A1',
    category: 'dialogue',
    categoryLabelVi: 'Giao tiếp ngắn',
    text: 'Welcome aboard our flight.',
    viHint: 'Chào mừng lên chuyến bay của chúng tôi.',
  },
  {
    id: 'atc-a1-4',
    levelId: 'A1',
    category: 'atc',
    categoryLabelVi: 'Liên lạc Buồng lái (Mô phỏng)',
    text: 'Runway one is clear.',
    viHint: 'Đường băng số 1 đã thông thoáng.',
  },
  // A2
  {
    id: 'atc-a2-1',
    levelId: 'A2',
    category: 'announcement',
    categoryLabelVi: 'Thông báo Cất cánh',
    text: 'Please turn off your mobile phones.',
    viHint: 'Vui lòng tắt điện thoại di động của bạn.',
  },
  {
    id: 'atc-a2-2',
    levelId: 'A2',
    category: 'dialogue',
    categoryLabelVi: 'Hội thoại Sân bay',
    text: 'My luggage is on the blue belt.',
    viHint: 'Hành lý của tôi đang ở trên băng chuyền màu xanh.',
  },
  {
    id: 'atc-a2-3',
    levelId: 'A2',
    category: 'atc',
    categoryLabelVi: 'Liên lạc Đài kiểm soát',
    text: 'Pilot Alpha, climb to five thousand feet.',
    viHint: 'Phi công Alpha, bay lên độ cao năm nghìn feet.',
  },
  {
    id: 'atc-a2-4',
    levelId: 'A2',
    category: 'announcement',
    categoryLabelVi: 'Thông báo Hạ cánh',
    text: 'We will land in twenty minutes.',
    viHint: 'Chúng ta sẽ hạ cánh trong 20 phút nữa.',
  },
  // B1
  {
    id: 'atc-b1-1',
    levelId: 'B1',
    category: 'announcement',
    categoryLabelVi: 'Thông báo Chuyến bay',
    text: 'Passengers traveling to Tokyo should proceed to gate twelve.',
    viHint: 'Hành khách đi Tokyo vui lòng di chuyển đến cổng 12.',
  },
  {
    id: 'atc-b1-2',
    levelId: 'B1',
    category: 'atc',
    categoryLabelVi: 'Đàm thoại Hàng không',
    text: 'Tower confirms clear weather along the eastern airway.',
    viHint: 'Đài kiểm soát xác nhận thời tiết quang đãng dọc đường bay phía đông.',
  },
  {
    id: 'atc-b1-3',
    levelId: 'B1',
    category: 'dialogue',
    categoryLabelVi: 'Giao tiếp Khách sạn',
    text: 'Could you arrange an airport shuttle for early tomorrow morning?',
    viHint: 'Bạn có thể sắp xếp xe đưa đón sân bay vào sáng sớm mai không?',
  },
  // B2
  {
    id: 'atc-b2-1',
    levelId: 'B2',
    category: 'atc',
    categoryLabelVi: 'Hội thoại Buồng lái',
    text: 'Maintain current heading and reduce airspeed for final approach.',
    viHint: 'Giữ nguyên hướng bay hiện tại và giảm tốc độ để tiếp cận hạ cánh.',
  },
  {
    id: 'atc-b2-2',
    levelId: 'B2',
    category: 'announcement',
    categoryLabelVi: 'Thông báo Hành khách',
    text: 'Due to mild turbulence ahead, cabin service will resume shortly.',
    viHint: 'Do có nhiễu động nhẹ phía trước, dịch vụ khoang sẽ tiếp tục ngay sau ít phút.',
  },
  {
    id: 'atc-b2-3',
    levelId: 'B2',
    category: 'dialogue',
    categoryLabelVi: 'Hội thoại Quốc tế',
    text: 'We greatly value your prompt feedback regarding the schedule update.',
    viHint: 'Chúng tôi rất trân trọng phản hồi nhanh chóng của bạn về cập nhật lịch trình.',
  },
  // C1
  {
    id: 'atc-c1-1',
    levelId: 'C1',
    category: 'atc',
    categoryLabelVi: 'Điều phối Cao cấp',
    text: 'Cleared for direct descent toward international corridor seven.',
    viHint: 'Được phép hạ độ cao trực tiếp hướng về hành lang quốc tế số 7.',
  },
  {
    id: 'atc-c1-2',
    levelId: 'C1',
    category: 'announcement',
    categoryLabelVi: 'Phát biểu Chuyên nghiệp',
    text: 'Continuous curiosity transforms every international journey into lasting wisdom.',
    viHint: 'Sự tò mò bền bỉ biến mọi chuyến đi quốc tế thành tri thức lâu dài.',
  },
  {
    id: 'atc-c1-3',
    levelId: 'C1',
    category: 'dialogue',
    categoryLabelVi: 'Hội nghị C1',
    text: 'Seamless coordination across disciplines accelerates breakthrough solutions.',
    viHint: 'Sự phối hợp liền mạch giữa các lĩnh vực thúc đẩy những giải pháp đột phá.',
  },
];

export interface BossChallengeWave {
  prompt: string;
  meaningVi: string;
  damage: number;
}

export function getBossChallengeWaves(levelId: LearnerCEFRLevel): BossChallengeWave[] {
  const words = getWordRainPool(levelId).slice(0, 12);
  const pickWord = (idx: number, fallback: string): { w: string; m: string } => {
    const entry = words[idx % Math.max(1, words.length)];
    return entry ? { w: entry.word, m: entry.meaningVi } : { w: fallback, m: 'Từ vựng mục tiêu' };
  };

  const w0 = pickWord(0, 'adventure');
  const w1 = pickWord(3, 'horizon');
  const w2 = pickWord(6, 'journey');

  const finaleByLevel: Record<LearnerCEFRLevel, { prompt: string; meaningVi: string }> = {
    A1: {
      prompt: 'I am ready to fly higher every day.',
      meaningVi: 'Tôi sẵn sàng bay cao hơn mỗi ngày.',
    },
    A2: {
      prompt: 'Our plane crosses the bright sky safely.',
      meaningVi: 'Máy bay của chúng ta băng qua bầu trời tươi sáng an toàn.',
    },
    B1: {
      prompt: 'Consistent practice builds lasting fluency in English.',
      meaningVi: 'Luyện tập đều đặn xây dựng sự trôi chảy bền vững trong tiếng Anh.',
    },
    B2: {
      prompt: 'Clear communication turns complex challenges into triumph.',
      meaningVi: 'Giao tiếp rõ ràng biến những thử thách phức tạp thành chiến thắng.',
    },
    C1: {
      prompt: 'Mastery of English opens every horizon across the globe.',
      meaningVi: 'Làm chủ tiếng Anh mở ra mọi chân trời trên khắp thế giới.',
    },
  };

  return [
    { prompt: w0.w, meaningVi: w0.m, damage: 20 },
    { prompt: w1.w, meaningVi: w1.m, damage: 20 },
    { prompt: w2.w, meaningVi: w2.m, damage: 25 },
    {
      prompt: finaleByLevel[levelId].prompt,
      meaningVi: finaleByLevel[levelId].meaningVi,
      damage: 35,
    },
  ];
}
