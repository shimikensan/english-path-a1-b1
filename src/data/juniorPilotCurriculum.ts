import type { JuniorPilotAvatarId, JuniorPilotPlaneColor } from '../types';

export type JuniorLessonTrack = 'foundation' | 'deep';

export type JuniorItemKind = 'letter' | 'number' | 'color' | 'vocab';

export interface JuniorPilotWordItem {
  id: string;
  word: string;
  /** Optional display label (e.g. "A a" for letters or "3 · THREE" for numbers) */
  displayLabel?: string;
  /** Optional word to use in Spelling mode (e.g. "APPLE" for letter A) */
  spellWord?: string;
  phonetic: string;
  vi: string;
  emoji: string;
  example: string;
  soundText: string;
  kind?: JuniorItemKind;
  letterChar?: string;
  phonicsKeyword?: string;
  countValue?: number;
  accentHex?: number;
}

export interface JuniorPilotTopic {
  id: string;
  lessonNumber: number;
  track: JuniorLessonTrack;
  levelTagVi: string;
  name: string;
  enName: string;
  descriptionVi: string;
  icon: string;
  color: string;
  skyTopHex: number;
  skyBottomHex: number;
  islandColorHex: number;
  words: JuniorPilotWordItem[];
}

const LETTER_PALETTE = [
  0xff595e, 0xff9f1c, 0xffca3a, 0x06d6a0, 0x38bdf8, 0x6366f1, 0xa855f7, 0xec4899,
];

function makeLetterItem(
  letter: string,
  phonetic: string,
  keyword: string,
  keywordVi: string,
  emoji: string,
  idx: number
): JuniorPilotWordItem {
  const upper = letter.toUpperCase();
  const lower = letter.toLowerCase();
  return {
    id: `alpha_${lower}`,
    word: upper,
    displayLabel: `${upper} ${lower}`,
    spellWord: keyword.toUpperCase(),
    phonetic,
    vi: `Chữ ${upper} · ${keyword} (${keywordVi})`,
    emoji,
    example: `${upper} is for ${keyword}! (${keywordVi})`,
    soundText: `${upper}! ${upper} is for ${keyword}!`,
    kind: 'letter',
    letterChar: upper,
    phonicsKeyword: keyword,
    accentHex: LETTER_PALETTE[idx % LETTER_PALETTE.length],
  };
}

function makeNumberItem(
  num: number,
  word: string,
  phonetic: string,
  vi: string,
  emoji: string,
  idx: number
): JuniorPilotWordItem {
  return {
    id: `num_${num}`,
    word,
    displayLabel: `${num} · ${word}`,
    spellWord: word,
    phonetic,
    vi: `Số ${num} (${vi})`,
    emoji,
    example:
      num === 0
        ? 'Zero! Empty sky ready for takeoff!'
        : num === 1
          ? 'One shiny star in the blue sky!'
          : `Count with me: ${num} — ${word.toLowerCase()} little stars!`,
    soundText: `${word}! Number ${num}!`,
    kind: 'number',
    countValue: num,
    accentHex: LETTER_PALETTE[idx % LETTER_PALETTE.length],
  };
}

export const JUNIOR_PILOT_TOPICS: JuniorPilotTopic[] = [
  // =========================================================================
  // TRACK 1: NỀN TẢNG CƠ BẢN (CHỮ CÁI A–Z & CHỮ SỐ 0–20)
  // =========================================================================
  {
    id: 'alphabet-am',
    lessonNumber: 1,
    track: 'foundation',
    levelTagVi: 'Cơ bản · Chữ cái',
    name: 'Chữ Cái A – M',
    enName: 'Alphabet A–M',
    descriptionVi: 'Làm quen 13 chữ cái đầu tiên (in hoa, in thường) cùng phát âm Phonics và từ khóa minh họa 3D.',
    icon: '🔤',
    color: '#EF4444',
    skyTopHex: 0x38bdf8,
    skyBottomHex: 0xfef3c7,
    islandColorHex: 0x86efac,
    words: [
      makeLetterItem('A', '/eɪ/', 'Apple', 'Quả táo', '🍎', 0),
      makeLetterItem('B', '/biː/', 'Ball', 'Quả bóng', '⚽', 1),
      makeLetterItem('C', '/siː/', 'Cat', 'Con mèo', '🐱', 2),
      makeLetterItem('D', '/diː/', 'Dog', 'Con chó', '🐶', 3),
      makeLetterItem('E', '/iː/', 'Elephant', 'Con voi', '🐘', 4),
      makeLetterItem('F', '/ef/', 'Fish', 'Con cá', '🐠', 5),
      makeLetterItem('G', '/dʒiː/', 'Grape', 'Quả nho', '🍇', 6),
      makeLetterItem('H', '/eɪtʃ/', 'Helmet', 'Mũ phi công', '🪖', 7),
      makeLetterItem('I', '/aɪ/', 'Igloo', 'Lều tuyết', '🧊', 0),
      makeLetterItem('J', '/dʒeɪ/', 'Jet', 'Máy bay phản lực', '✈️', 1),
      makeLetterItem('K', '/keɪ/', 'Kite', 'Con diều', '🪁', 2),
      makeLetterItem('L', '/el/', 'Lion', 'Sư tử', '🦁', 3),
      makeLetterItem('M', '/em/', 'Moon', 'Mặt trăng', '🌙', 4),
    ],
  },
  {
    id: 'alphabet-nz',
    lessonNumber: 2,
    track: 'foundation',
    levelTagVi: 'Cơ bản · Chữ cái',
    name: 'Chữ Cái N – Z',
    enName: 'Alphabet N–Z',
    descriptionVi: 'Hoàn thiện 13 chữ cái tiếp theo từ N đến Z để bé tự tin ghép vần mọi từ tiếng Anh.',
    icon: '🔡',
    color: '#F97316',
    skyTopHex: 0x60a5fa,
    skyBottomHex: 0xffedd5,
    islandColorHex: 0xa7f3d0,
    words: [
      makeLetterItem('N', '/en/', 'Nest', 'Tổ chim', '🪹', 5),
      makeLetterItem('O', '/əʊ/', 'Orange', 'Quả cam', '🍊', 6),
      makeLetterItem('P', '/piː/', 'Plane', 'Máy bay', '🛩️', 7),
      makeLetterItem('Q', '/kjuː/', 'Queen', 'Nữ hoàng', '👑', 0),
      makeLetterItem('R', '/ɑːr/', 'Rocket', 'Tên lửa', '🚀', 1),
      makeLetterItem('S', '/es/', 'Sun', 'Mặt trời', '☀️', 2),
      makeLetterItem('T', '/tiː/', 'Train', 'Tàu hỏa', '🚂', 3),
      makeLetterItem('U', '/juː/', 'Umbrella', 'Cái ô', '☂️', 4),
      makeLetterItem('V', '/viː/', 'Violin', 'Đàn vĩ cầm', '🎻', 5),
      makeLetterItem('W', '/ˈdʌb.əl.juː/', 'Whale', 'Cá voi', '🐳', 6),
      makeLetterItem('X', '/eks/', 'Xylophone', 'Đàn phiến gỗ', '🎵', 7),
      makeLetterItem('Y', '/waɪ/', 'Yacht', 'Du thuyền', '⛵', 0),
      makeLetterItem('Z', '/ziː/', 'Zebra', 'Ngựa vằn', '🦓', 1),
    ],
  },
  {
    id: 'numbers-0-10',
    lessonNumber: 3,
    track: 'foundation',
    levelTagVi: 'Cơ bản · Chữ số',
    name: 'Chữ Số 0 – 10',
    enName: 'Numbers 0–10',
    descriptionVi: 'Học nhận diện chữ số và tập đếm trực quan với các ngôi sao 3D xoay quanh khối số.',
    icon: '🔢',
    color: '#0EA5E9',
    skyTopHex: 0x0284c7,
    skyBottomHex: 0xe0f2fe,
    islandColorHex: 0x7dd3fc,
    words: [
      makeNumberItem(0, 'ZERO', '/ˈzɪə.rəʊ/', 'Số không', '0️⃣', 0),
      makeNumberItem(1, 'ONE', '/wʌn/', 'Số một', '1️⃣', 1),
      makeNumberItem(2, 'TWO', '/tuː/', 'Số hai', '2️⃣', 2),
      makeNumberItem(3, 'THREE', '/θriː/', 'Số ba', '3️⃣', 3),
      makeNumberItem(4, 'FOUR', '/fɔːr/', 'Số bốn', '4️⃣', 4),
      makeNumberItem(5, 'FIVE', '/faɪv/', 'Số năm', '5️⃣', 5),
      makeNumberItem(6, 'SIX', '/sɪks/', 'Số sáu', '6️⃣', 6),
      makeNumberItem(7, 'SEVEN', '/ˈsev.ən/', 'Số bảy', '7️⃣', 7),
      makeNumberItem(8, 'EIGHT', '/eɪt/', 'Số tám', '8️⃣', 0),
      makeNumberItem(9, 'NINE', '/naɪn/', 'Số chín', '9️⃣', 1),
      makeNumberItem(10, 'TEN', '/ten/', 'Số mười', '🔟', 2),
    ],
  },
  {
    id: 'numbers-11-20',
    lessonNumber: 4,
    track: 'foundation',
    levelTagVi: 'Cơ bản · Chữ số',
    name: 'Chữ Số 11 – 20',
    enName: 'Numbers 11–20',
    descriptionVi: 'Mở rộng khả năng đếm từ 11 đến 20 theo cấu trúc nhóm chục 3D trực quan.',
    icon: '🧮',
    color: '#6366F1',
    skyTopHex: 0x4f46e5,
    skyBottomHex: 0xe0e7ff,
    islandColorHex: 0xa5b4fc,
    words: [
      makeNumberItem(11, 'ELEVEN', '/ɪˈlev.ən/', 'Mười một', '⭐', 3),
      makeNumberItem(12, 'TWELVE', '/twelv/', 'Mười hai', '⭐', 4),
      makeNumberItem(13, 'THIRTEEN', '/ˌθɜːˈtiːn/', 'Mười ba', '⭐', 5),
      makeNumberItem(14, 'FOURTEEN', '/ˌfɔːˈtiːn/', 'Mười bốn', '⭐', 6),
      makeNumberItem(15, 'FIFTEEN', '/ˌfɪfˈtiːn/', 'Mười lăm', '⭐', 7),
      makeNumberItem(16, 'SIXTEEN', '/ˌsɪkˈstiːn/', 'Mười sáu', '⭐', 0),
      makeNumberItem(17, 'SEVENTEEN', '/ˌsev.ənˈtiːn/', 'Mười bảy', '⭐', 1),
      makeNumberItem(18, 'EIGHTEEN', '/ˌeɪˈtiːn/', 'Mười tám', '⭐', 2),
      makeNumberItem(19, 'NINETEEN', '/ˌnaɪnˈtiːn/', 'Mười chín', '⭐', 3),
      makeNumberItem(20, 'TWENTY', '/ˈtwen.ti/', 'Hai mươi', '🌟', 4),
    ],
  },

  // =========================================================================
  // TRACK 2: TỪ VỰNG CHUYÊN SÂU THEO CHỦ ĐỀ (10 BÀI HỌC)
  // =========================================================================
  {
    id: 'colors',
    lessonNumber: 5,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Màu sắc',
    name: 'Màu Sắc Rực Rỡ',
    enName: 'Bright Colors',
    descriptionVi: 'Nhận biết 7 màu sắc cơ bản qua hộp sơn & cọ vẽ 3D sống động.',
    icon: '🎨',
    color: '#EC4899',
    skyTopHex: 0x38bdf8,
    skyBottomHex: 0xfce7f3,
    islandColorHex: 0xf9a8d4,
    words: [
      {
        id: 'color_red',
        word: 'RED',
        phonetic: '/red/',
        vi: 'Màu đỏ',
        emoji: '🔴',
        example: 'A bright red airplane in the sky!',
        soundText: 'Red! Bright red!',
        kind: 'color',
        accentHex: 0xef4444,
      },
      {
        id: 'color_blue',
        word: 'BLUE',
        phonetic: '/bluː/',
        vi: 'Màu xanh dương',
        emoji: '🔵',
        example: 'Look at the big blue sky!',
        soundText: 'Blue! Sky blue!',
        kind: 'color',
        accentHex: 0x2563eb,
      },
      {
        id: 'color_yellow',
        word: 'YELLOW',
        phonetic: '/ˈjel.əʊ/',
        vi: 'Màu vàng',
        emoji: '🟡',
        example: 'A sunny yellow star!',
        soundText: 'Yellow! Sunny yellow!',
        kind: 'color',
        accentHex: 0xfacc15,
      },
      {
        id: 'color_green',
        word: 'GREEN',
        phonetic: '/ɡriːn/',
        vi: 'Màu xanh lá',
        emoji: '🟢',
        example: 'Fresh green island grass!',
        soundText: 'Green! Leafy green!',
        kind: 'color',
        accentHex: 0x10b981,
      },
      {
        id: 'color_orange',
        word: 'ORANGE',
        phonetic: '/ˈɒr.ɪndʒ/',
        vi: 'Màu cam',
        emoji: '🟠',
        example: 'A cool orange pilot jacket!',
        soundText: 'Orange! Warm orange!',
        kind: 'color',
        accentHex: 0xf97316,
      },
      {
        id: 'color_purple',
        word: 'PURPLE',
        phonetic: '/ˈpɜː.pəl/',
        vi: 'Màu tím',
        emoji: '🟣',
        example: 'A sweet purple grape!',
        soundText: 'Purple! Royal purple!',
        kind: 'color',
        accentHex: 0x8b5cf6,
      },
      {
        id: 'color_pink',
        word: 'PINK',
        phonetic: '/pɪŋk/',
        vi: 'Màu hồng',
        emoji: '🩷',
        example: 'A lovely pink flower!',
        soundText: 'Pink! Pretty pink!',
        kind: 'color',
        accentHex: 0xec4899,
      },
    ],
  },
  {
    id: 'shapes',
    lessonNumber: 6,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Hình học',
    name: 'Hình Khối 3D',
    enName: '3D Shapes',
    descriptionVi: 'Khám phá hình tròn, vuông, tam giác, ngôi sao, kim cương và lập phương 3D.',
    icon: '🔷',
    color: '#14B8A6',
    skyTopHex: 0x0ea5e9,
    skyBottomHex: 0xccfbf1,
    islandColorHex: 0x5eead4,
    words: [
      {
        id: 'shape_circle',
        word: 'CIRCLE',
        phonetic: '/ˈsɜː.kəl/',
        vi: 'Hình tròn',
        emoji: '⭕',
        example: 'A round wheel is a circle!',
        soundText: 'Circle! Round and round!',
        accentHex: 0x38bdf8,
      },
      {
        id: 'shape_square',
        word: 'SQUARE',
        phonetic: '/skweər/',
        vi: 'Hình vuông',
        emoji: '🟦',
        example: 'Four equal sides make a square!',
        soundText: 'Square!',
        accentHex: 0x6366f1,
      },
      {
        id: 'shape_triangle',
        word: 'TRIANGLE',
        phonetic: '/ˈtraɪ.æŋ.ɡəl/',
        vi: 'Hình tam giác',
        emoji: '🔺',
        example: 'A triangle has three sharp corners!',
        soundText: 'Triangle!',
        accentHex: 0xf97316,
      },
      {
        id: 'shape_star',
        word: 'STAR',
        phonetic: '/stɑːr/',
        vi: 'Hình ngôi sao',
        emoji: '⭐',
        example: 'Five bright points on a golden star!',
        soundText: 'Star shape!',
        accentHex: 0xfacc15,
      },
      {
        id: 'shape_diamond',
        word: 'DIAMOND',
        phonetic: '/ˈdaɪ.ə.mənd/',
        vi: 'Hình thoi / Kim cương',
        emoji: '💎',
        example: 'A sparkling blue diamond!',
        soundText: 'Diamond! Sparkle!',
        accentHex: 0x06b6d4,
      },
      {
        id: 'shape_cube',
        word: 'CUBE',
        phonetic: '/kjuːb/',
        vi: 'Hình lập phương',
        emoji: '🧊',
        example: 'A colorful toy cube with six faces!',
        soundText: 'Cube!',
        accentHex: 0xec4899,
      },
    ],
  },
  {
    id: 'animals',
    lessonNumber: 7,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Tự nhiên',
    name: 'Động Vật',
    enName: 'Animals',
    descriptionVi: 'Gặp gỡ 7 người bạn động vật dễ thương với âm thanh mô phỏng sinh động.',
    icon: '🐾',
    color: '#FF7B00',
    skyTopHex: 0x38bdf8,
    skyBottomHex: 0xbae6fd,
    islandColorHex: 0x7ae582,
    words: [
      {
        id: 'cat',
        word: 'CAT',
        phonetic: '/kæt/',
        vi: 'Con mèo',
        emoji: '🐱',
        example: 'Meow! A cute orange cat!',
        soundText: 'Cat! Meow meow!',
      },
      {
        id: 'dog',
        word: 'DOG',
        phonetic: '/dɒɡ/',
        vi: 'Con chó',
        emoji: '🐶',
        example: 'Woof! A happy little puppy!',
        soundText: 'Dog! Woof woof!',
      },
      {
        id: 'duck',
        word: 'DUCK',
        phonetic: '/dʌk/',
        vi: 'Con vịt',
        emoji: '🦆',
        example: 'Quack quack! Yellow baby duck!',
        soundText: 'Duck! Quack quack!',
      },
      {
        id: 'bear',
        word: 'BEAR',
        phonetic: '/beər/',
        vi: 'Con gấu',
        emoji: '🐻',
        example: 'A big friendly brown bear!',
        soundText: 'Bear! Roar!',
      },
      {
        id: 'fish',
        word: 'FISH',
        phonetic: '/fɪʃ/',
        vi: 'Con cá',
        emoji: '🐠',
        example: 'Splash! A little orange fish!',
        soundText: 'Fish! Blub blub!',
      },
      {
        id: 'lion',
        word: 'LION',
        phonetic: '/ˈlaɪ.ən/',
        vi: 'Con sư tử',
        emoji: '🦁',
        example: 'Roar! The brave king of the jungle!',
        soundText: 'Lion! Roar!',
      },
      {
        id: 'rabbit',
        word: 'RABBIT',
        phonetic: '/ˈræb.ɪt/',
        vi: 'Con thỏ',
        emoji: '🐰',
        example: 'Hop hop! A fluffy white rabbit!',
        soundText: 'Rabbit! Hop hop!',
      },
    ],
  },
  {
    id: 'fruits',
    lessonNumber: 8,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Ẩm thực',
    name: 'Trái Cây & Món Ngon',
    enName: 'Fruits & Treats',
    descriptionVi: 'Học tên các loại trái cây bổ dưỡng và món ngọt quen thuộc hàng ngày.',
    icon: '🍓',
    color: '#EF476F',
    skyTopHex: 0x60a5fa,
    skyBottomHex: 0xfef3c7,
    islandColorHex: 0xa7f3d0,
    words: [
      {
        id: 'apple',
        word: 'APPLE',
        phonetic: '/ˈæp.əl/',
        vi: 'Quả táo',
        emoji: '🍎',
        example: 'A sweet crunchy red apple!',
        soundText: 'Apple! Yummy!',
      },
      {
        id: 'banana',
        word: 'BANANA',
        phonetic: '/bəˈnɑː.nə/',
        vi: 'Quả chuối',
        emoji: '🍌',
        example: 'A bright yellow banana!',
        soundText: 'Banana!',
      },
      {
        id: 'orange',
        word: 'ORANGE',
        phonetic: '/ˈɒr.ɪndʒ/',
        vi: 'Quả cam',
        emoji: '🍊',
        example: 'Juicy round orange fruit!',
        soundText: 'Orange!',
      },
      {
        id: 'grape',
        word: 'GRAPE',
        phonetic: '/ɡreɪp/',
        vi: 'Chùm nho',
        emoji: '🍇',
        example: 'Sweet purple grapes!',
        soundText: 'Grape!',
      },
      {
        id: 'watermelon',
        word: 'WATERMELON',
        phonetic: '/ˈwɔː.tə.mel.ən/',
        vi: 'Dưa hấu',
        emoji: '🍉',
        example: 'Cool juicy summer watermelon!',
        soundText: 'Watermelon!',
      },
      {
        id: 'cake',
        word: 'CAKE',
        phonetic: '/keɪk/',
        vi: 'Bánh kem',
        emoji: '🎂',
        example: 'Happy birthday! A yummy sweet cake!',
        soundText: 'Cake! Yummy!',
      },
      {
        id: 'icecream',
        word: 'ICECREAM',
        displayLabel: 'ICE CREAM',
        spellWord: 'ICECREAM',
        phonetic: '/ˈaɪs ˌkriːm/',
        vi: 'Cây kem mát lạnh',
        emoji: '🍦',
        example: 'Cold and sweet strawberry ice cream!',
        soundText: 'Ice cream! Cool and sweet!',
      },
    ],
  },
  {
    id: 'vehicles',
    lessonNumber: 9,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Di chuyển',
    name: 'Phương Tiện',
    enName: 'Vehicles',
    descriptionVi: 'Khám phá xe hơi, xe buýt, máy bay, tàu thủy, tàu hỏa và tên lửa vũ trụ 3D.',
    icon: '🚀',
    color: '#0096C7',
    skyTopHex: 0x0284c7,
    skyBottomHex: 0xbae6fd,
    islandColorHex: 0x93c5fd,
    words: [
      {
        id: 'car',
        word: 'CAR',
        phonetic: '/kɑːr/',
        vi: 'Xe ô tô',
        emoji: '🚗',
        example: 'Beep beep! A speedy red car!',
        soundText: 'Car! Beep beep!',
      },
      {
        id: 'bus',
        word: 'BUS',
        phonetic: '/bʌs/',
        vi: 'Xe buýt',
        emoji: '🚌',
        example: 'The yellow school bus goes round!',
        soundText: 'Bus! Honk honk!',
      },
      {
        id: 'plane',
        word: 'PLANE',
        phonetic: '/pleɪn/',
        vi: 'Máy bay',
        emoji: '✈️',
        example: 'Zoom! Flying high in the clouds!',
        soundText: 'Plane! Zoom!',
      },
      {
        id: 'boat',
        word: 'BOAT',
        phonetic: '/bəʊt/',
        vi: 'Thuyền buồm',
        emoji: '⛵',
        example: 'Sailing gently on the blue sea!',
        soundText: 'Boat! Sailing away!',
      },
      {
        id: 'train',
        word: 'TRAIN',
        phonetic: '/treɪn/',
        vi: 'Tàu hỏa',
        emoji: '🚂',
        example: 'Choo choo! All aboard the train!',
        soundText: 'Train! Choo choo!',
      },
      {
        id: 'rocket',
        word: 'ROCKET',
        phonetic: '/ˈrɒk.ɪt/',
        vi: 'Tên lửa vũ trụ',
        emoji: '🚀',
        example: '3, 2, 1! Blast off to space!',
        soundText: 'Rocket! Blast off!',
      },
    ],
  },
  {
    id: 'nature',
    lessonNumber: 10,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Bầu trời',
    name: 'Thiên Nhiên & Thời Tiết',
    enName: 'Nature & Sky',
    descriptionVi: 'Tìm hiểu mặt trời, ngôi sao, cây xanh, hoa, đám mây và cầu vồng rực rỡ.',
    icon: '🌈',
    color: '#06D6A0',
    skyTopHex: 0x0ea5e9,
    skyBottomHex: 0xd1fae5,
    islandColorHex: 0x6ee7b7,
    words: [
      {
        id: 'sun',
        word: 'SUN',
        phonetic: '/sʌn/',
        vi: 'Mặt trời',
        emoji: '☀️',
        example: 'Good morning, bright yellow sun!',
        soundText: 'Sun! Sunny day!',
      },
      {
        id: 'star',
        word: 'STAR',
        phonetic: '/stɑːr/',
        vi: 'Ngôi sao',
        emoji: '⭐',
        example: 'Twinkle twinkle little golden star!',
        soundText: 'Star! Twinkle twinkle!',
      },
      {
        id: 'tree',
        word: 'TREE',
        phonetic: '/triː/',
        vi: 'Cây xanh',
        emoji: '🌳',
        example: 'A tall green tree on our island!',
        soundText: 'Tree!',
      },
      {
        id: 'flower',
        word: 'FLOWER',
        phonetic: '/ˈflaʊ.ər/',
        vi: 'Bông hoa',
        emoji: '🌸',
        example: 'A pretty pink flower smells sweet!',
        soundText: 'Flower!',
      },
      {
        id: 'cloud',
        word: 'CLOUD',
        phonetic: '/klaʊd/',
        vi: 'Đám mây',
        emoji: '☁️',
        example: 'A soft fluffy white cloud!',
        soundText: 'Cloud!',
      },
      {
        id: 'rainbow',
        word: 'RAINBOW',
        phonetic: '/ˈreɪn.bəʊ/',
        vi: 'Cầu vồng',
        emoji: '🌈',
        example: 'A colorful rainbow after the rain!',
        soundText: 'Rainbow! Seven bright colors!',
      },
    ],
  },
  {
    id: 'toys',
    lessonNumber: 11,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Trường lớp',
    name: 'Đồ Chơi & Học Tập',
    enName: 'Toys & School',
    descriptionVi: 'Vừa chơi vừa học với đồ chơi 3D và dụng cụ học tập quen thuộc của bé.',
    icon: '🎒',
    color: '#8338EC',
    skyTopHex: 0x818cf8,
    skyBottomHex: 0xf5d0fe,
    islandColorHex: 0xc4b5fd,
    words: [
      {
        id: 'ball',
        word: 'BALL',
        phonetic: '/bɔːl/',
        vi: 'Quả bóng',
        emoji: '⚽',
        example: 'Bounce and kick the colorful ball!',
        soundText: 'Ball! Bounce bounce!',
      },
      {
        id: 'gift',
        word: 'GIFT',
        phonetic: '/ɡɪft/',
        vi: 'Hộp quà',
        emoji: '🎁',
        example: 'A surprise gift box with a bow!',
        soundText: 'Gift! Surprise!',
      },
      {
        id: 'crown',
        word: 'CROWN',
        phonetic: '/kraʊn/',
        vi: 'Vương miện',
        emoji: '👑',
        example: 'A shiny golden royal crown!',
        soundText: 'Crown!',
      },
      {
        id: 'heart',
        word: 'HEART',
        phonetic: '/hɑːrt/',
        vi: 'Trái tim',
        emoji: '❤️',
        example: 'A big happy red heart!',
        soundText: 'Heart!',
      },
      {
        id: 'book',
        word: 'BOOK',
        phonetic: '/bʊk/',
        vi: 'Quyển sách',
        emoji: '📖',
        example: 'Open your picture book and read!',
        soundText: 'Book! Story time!',
      },
      {
        id: 'pencil',
        word: 'PENCIL',
        phonetic: '/ˈpen.səl/',
        vi: 'Bút chì',
        emoji: '✏️',
        example: 'Draw a rocket with a yellow pencil!',
        soundText: 'Pencil!',
      },
      {
        id: 'backpack',
        word: 'BACKPACK',
        phonetic: '/ˈbæk.pæk/',
        vi: 'Ba lô đi học',
        emoji: '🎒',
        example: 'Pack your red backpack for school!',
        soundText: 'Backpack! Ready for school!',
      },
    ],
  },
  {
    id: 'body',
    lessonNumber: 12,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Bản thân',
    name: 'Cơ Thể Của Bé',
    enName: 'My Body',
    descriptionVi: 'Nhận biết các bộ phận trên khuôn mặt và đôi tay bằng tiếng Anh.',
    icon: '😊',
    color: '#F59E0B',
    skyTopHex: 0x38bdf8,
    skyBottomHex: 0xfef9c3,
    islandColorHex: 0xfde68a,
    words: [
      {
        id: 'body_eye',
        word: 'EYE',
        phonetic: '/aɪ/',
        vi: 'Đôi mắt',
        emoji: '👀',
        example: 'I see the clouds with my eyes!',
        soundText: 'Eye! Blink blink!',
        accentHex: 0x0ea5e9,
      },
      {
        id: 'body_nose',
        word: 'NOSE',
        phonetic: '/nəʊz/',
        vi: 'Cái mũi',
        emoji: '👃',
        example: 'Smell a sweet flower with your nose!',
        soundText: 'Nose!',
        accentHex: 0xf97316,
      },
      {
        id: 'body_mouth',
        word: 'MOUTH',
        phonetic: '/maʊθ/',
        vi: 'Cái miệng',
        emoji: '👄',
        example: 'Speak English clearly with your mouth!',
        soundText: 'Mouth!',
        accentHex: 0xef4444,
      },
      {
        id: 'body_ear',
        word: 'EAR',
        phonetic: '/ɪər/',
        vi: 'Đôi tai',
        emoji: '👂',
        example: 'Listen carefully with your ears!',
        soundText: 'Ear! Listen!',
        accentHex: 0xf59e0b,
      },
      {
        id: 'body_hand',
        word: 'HAND',
        phonetic: '/hænd/',
        vi: 'Bàn tay',
        emoji: '✋',
        example: 'Wave hello with your hand!',
        soundText: 'Hand! High five!',
        accentHex: 0x10b981,
      },
      {
        id: 'body_smile',
        word: 'SMILE',
        phonetic: '/smaɪl/',
        vi: 'Nụ cười tươi',
        emoji: '😄',
        example: 'Give the camera a big happy smile!',
        soundText: 'Smile! Cheese!',
        accentHex: 0xfacc15,
      },
    ],
  },
  {
    id: 'family',
    lessonNumber: 13,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Gia đình',
    name: 'Gia Đình Yêu Thương',
    enName: 'My Family',
    descriptionVi: 'Học gọi tên các thành viên thân yêu trong gia đình và ngôi nhà ấm áp.',
    icon: '🏡',
    color: '#10B981',
    skyTopHex: 0x38bdf8,
    skyBottomHex: 0xd1fae5,
    islandColorHex: 0x86efac,
    words: [
      {
        id: 'fam_mom',
        word: 'MOM',
        phonetic: '/mɒm/',
        vi: 'Mẹ yêu',
        emoji: '👩',
        example: 'I love my sweet mom so much!',
        soundText: 'Mom! I love Mom!',
        accentHex: 0xec4899,
      },
      {
        id: 'fam_dad',
        word: 'DAD',
        phonetic: '/dæd/',
        vi: 'Bố yêu',
        emoji: '👨',
        example: 'My dad is strong and kind!',
        soundText: 'Dad! I love Dad!',
        accentHex: 0x2563eb,
      },
      {
        id: 'fam_baby',
        word: 'BABY',
        phonetic: '/ˈbeɪ.bi/',
        vi: 'Em bé',
        emoji: '👶',
        example: 'Look at the cute laughing baby!',
        soundText: 'Baby!',
        accentHex: 0xf59e0b,
      },
      {
        id: 'fam_sister',
        word: 'SISTER',
        phonetic: '/ˈsɪs.tər/',
        vi: 'Chị / Em gái',
        emoji: '👧',
        example: 'My sister plays games with me!',
        soundText: 'Sister!',
        accentHex: 0xa855f7,
      },
      {
        id: 'fam_brother',
        word: 'BROTHER',
        phonetic: '/ˈbrʌð.ər/',
        vi: 'Anh / Em trai',
        emoji: '👦',
        example: 'My brother loves toy airplanes!',
        soundText: 'Brother!',
        accentHex: 0x0ea5e9,
      },
      {
        id: 'house',
        word: 'HOUSE',
        phonetic: '/haʊs/',
        vi: 'Ngôi nhà',
        emoji: '🏡',
        example: 'A warm cozy house for my family!',
        soundText: 'House! Home sweet home!',
        accentHex: 0xef4444,
      },
    ],
  },
  {
    id: 'aviation',
    lessonNumber: 14,
    track: 'deep',
    levelTagVi: 'Chuyên sâu · Hàng không',
    name: 'Học Viện Phi Công Nhí',
    enName: 'Little Pilot Academy',
    descriptionVi: 'Từ vựng hàng không độc quyền dành riêng cho Phi Công Nhí chinh phục bầu trời!',
    icon: '✈️',
    color: '#FF6B00',
    skyTopHex: 0x0284c7,
    skyBottomHex: 0xfef08a,
    islandColorHex: 0xfde047,
    words: [
      {
        id: 'helmet',
        word: 'HELMET',
        phonetic: '/ˈhel.mɪt/',
        vi: 'Mũ phi công',
        emoji: '🪖',
        example: 'Put on your cool pilot helmet!',
        soundText: 'Helmet! Ready to fly!',
      },
      {
        id: 'wings',
        word: 'WINGS',
        phonetic: '/wɪŋz/',
        vi: 'Đôi cánh',
        emoji: '🪽',
        example: 'Golden wings for a junior pilot!',
        soundText: 'Wings!',
      },
      {
        id: 'balloon',
        word: 'BALLOON',
        phonetic: '/bəˈluːn/',
        vi: 'Khinh khí cầu',
        emoji: '🎈',
        example: 'Floating up in a hot air balloon!',
        soundText: 'Balloon! Up up and away!',
      },
      {
        id: 'radar',
        word: 'RADAR',
        phonetic: '/ˈreɪ.dɑːr/',
        vi: 'Ra-đa nhí',
        emoji: '📡',
        example: 'Ping ping! Checking the sky radar!',
        soundText: 'Radar! Ping ping!',
      },
      {
        id: 'trophy',
        word: 'TROPHY',
        phonetic: '/ˈtrəʊ.fi/',
        vi: 'Cúp chiến thắng',
        emoji: '🏆',
        example: 'A shiny gold trophy for you!',
        soundText: 'Trophy! Hooray!',
      },
      {
        id: 'runway',
        word: 'RUNWAY',
        phonetic: '/ˈrʌn.weɪ/',
        vi: 'Đường băng sân bay',
        emoji: '🛫',
        example: 'Clear the runway for takeoff!',
        soundText: 'Runway! Ready for takeoff!',
      },
      {
        id: 'compass',
        word: 'COMPASS',
        phonetic: '/ˈkʌm.pəs/',
        vi: 'La bàn dẫn đường',
        emoji: '🧭',
        example: 'The golden compass points north!',
        soundText: 'Compass! Fly north!',
      },
    ],
  },
];

export const ALL_JUNIOR_PILOT_WORDS: JuniorPilotWordItem[] = JUNIOR_PILOT_TOPICS.flatMap(
  (t) => t.words
);

export const JUNIOR_WORD_BY_ID: Record<string, JuniorPilotWordItem> = Object.fromEntries(
  ALL_JUNIOR_PILOT_WORDS.map((w) => [w.id, w])
);

export const JUNIOR_PRAISE_MESSAGES = [
  { en: 'Awesome!', vi: 'Giỏi quá bé ơi!' },
  { en: 'Great job!', vi: 'Tuyệt vời luôn!' },
  { en: 'Super Pilot!', vi: 'Siêu Phi Công Nhí!' },
  { en: 'Well done!', vi: 'Xuất sắc quá!' },
  { en: 'Bravo!', vi: 'Hoan hô bé!' },
];

export interface JuniorAvatarOption {
  id: JuniorPilotAvatarId;
  emoji: string;
  labelVi: string;
  bgClass: string;
}

export const JUNIOR_AVATAR_OPTIONS: JuniorAvatarOption[] = [
  { id: 'bear', emoji: '🧸', labelVi: 'Gấu Phi Công', bgClass: 'from-amber-400 to-orange-500' },
  { id: 'cat', emoji: '🐱', labelVi: 'Mèo Bay', bgClass: 'from-orange-400 to-rose-500' },
  { id: 'dog', emoji: '🐶', labelVi: 'Cún Cơ Trưởng', bgClass: 'from-sky-400 to-blue-600' },
  { id: 'fox', emoji: '🦊', labelVi: 'Cáo Siêu Thanh', bgClass: 'from-amber-500 to-red-500' },
  { id: 'bunny', emoji: '🐰', labelVi: 'Thỏ Mây Trắng', bgClass: 'from-pink-400 to-purple-500' },
  { id: 'astronaut', emoji: '🧑‍🚀', labelVi: 'Bé Phi Hành Gia', bgClass: 'from-cyan-400 to-indigo-600' },
];

export interface JuniorPlaneColorOption {
  id: JuniorPilotPlaneColor;
  labelVi: string;
  hex: number;
  swatchHex: string;
}

export const JUNIOR_PLANE_COLOR_OPTIONS: JuniorPlaneColorOption[] = [
  { id: 'orange', labelVi: 'Cam Hàng Không', hex: 0xff6b00, swatchHex: '#FF6B00' },
  { id: 'sky', labelVi: 'Xanh Bầu Trời', hex: 0x0ea5e9, swatchHex: '#0EA5E9' },
  { id: 'emerald', labelVi: 'Xanh Lá Mầm', hex: 0x10b981, swatchHex: '#10B981' },
  { id: 'violet', labelVi: 'Tím Mơ Mộng', hex: 0x8b5cf6, swatchHex: '#8B5CF6' },
  { id: 'rose', labelVi: 'Hồng Dâu Tây', hex: 0xf43f5e, swatchHex: '#F43F5E' },
  { id: 'gold', labelVi: 'Vàng Mặt Trời', hex: 0xf59e0b, swatchHex: '#F59E0B' },
];

export function getJuniorAvatarMeta(id: JuniorPilotAvatarId): JuniorAvatarOption {
  return JUNIOR_AVATAR_OPTIONS.find((a) => a.id === id) ?? JUNIOR_AVATAR_OPTIONS[0];
}

export function getJuniorPlaneColorHex(id: JuniorPilotPlaneColor): number {
  return JUNIOR_PLANE_COLOR_OPTIONS.find((c) => c.id === id)?.hex ?? 0xff6b00;
}

export function getJuniorPilotRank(stars: number): {
  titleVi: string;
  titleEn: string;
  badgeEmoji: string;
} {
  if (stars >= 160) {
    return { titleVi: 'Đại Cơ Trưởng Nhí', titleEn: 'Grand Junior Captain', badgeEmoji: '👑' };
  }
  if (stars >= 90) {
    return { titleVi: 'Phi Công Siêu Sao', titleEn: 'Superstar Pilot', badgeEmoji: '🌟' };
  }
  if (stars >= 45) {
    return { titleVi: 'Cơ Trưởng Bầu Trời', titleEn: 'Sky Captain', badgeEmoji: '✈️' };
  }
  if (stars >= 15) {
    return { titleVi: 'Phi Công Tập Sự', titleEn: 'Cadet Flyer', badgeEmoji: '🛩️' };
  }
  return { titleVi: 'Bé Tập Bay', titleEn: 'Tiny Aviator', badgeEmoji: '🐣' };
}
