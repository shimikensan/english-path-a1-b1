import type { GrammarContent, LessonDoc, QuizQuestion } from '../types';
import { buildLesson, type PatternSeedTuple } from './lessonBuilder';
import {
  IELTS_RAW_TOPICS_PART1,
  type IeltsCategoryId,
  type IeltsRawTopic,
} from './ieltsDataPart1';
import { IELTS_RAW_TOPICS_PART2 } from './ieltsDataPart2';

export type { IeltsCategoryId };

export interface IeltsCategoryMeta {
  id: IeltsCategoryId;
  rangeLabel: string;
  bandTarget: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
}

export interface IeltsTopicMeta {
  id: string;
  num: number;
  code: string;
  categoryId: IeltsCategoryId;
  bandRange: string;
  titleVi: string;
  titleEn: string;
  summaryVi: string;
  examTipVi: string;
  lessonId: string;
  wordCount: number;
}

export interface IeltsBandUpgradeItem {
  id: string;
  categoryId: IeltsCategoryId;
  taskType: 'Task 1' | 'Task 2';
  meaningVi: string;
  band55: string;
  band80: string;
  collocations: [string, string, string];
  examTipVi: string;
  exampleEn: string;
  exampleVi: string;
}

export interface IeltsReadingDrill {
  id: string;
  categoryId: IeltsCategoryId;
  categoryVi: string;
  skillType: 'TRUE / FALSE / NOT GIVEN' | 'Inference & Paraphrase';
  passageTitle: string;
  passage: string;
  statement: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
}

export interface IeltsSpeakingPrompt {
  id: string;
  categoryId: IeltsCategoryId;
  categoryVi: string;
  part1Questions: [string, string];
  part2Title: string;
  part2CueBullets: [string, string, string, string];
  part3Questions: [string, string];
  band8Vocab: [string, string, string, string];
  sampleAnswerEn: string;
  sampleAnswerVi: string;
}

export const IELTS_CATEGORIES: IeltsCategoryMeta[] = [
  {
    id: 'edu_research',
    rangeLabel: '1 – 4',
    bandTarget: 'Band 7.0 – 8.5',
    titleVi: 'Giáo dục, Nghiên cứu & Phân tích Số liệu',
    titleEn: 'Education, Research & Data Trends',
    descriptionVi: 'Giáo dục đại học, thực nghiệm khoa học, ngôn ngữ học và từ vựng biểu đồ Writing Task 1.',
  },
  {
    id: 'env_urban',
    rangeLabel: '5 – 8',
    bandTarget: 'Band 7.0 – 8.5',
    titleVi: 'Môi trường, Khí hậu & Đô thị hóa',
    titleEn: 'Environment, Climate & Urbanization',
    descriptionVi: 'Biến đổi khí hậu, đa dạng sinh học, thành phố thông minh và kiến trúc xanh bền vững.',
  },
  {
    id: 'tech_media',
    rangeLabel: '9 – 12',
    bandTarget: 'Band 7.0 – 8.5',
    titleVi: 'Công nghệ, AI, Truyền thông & An ninh mạng',
    titleEn: 'Technology, AI, Media & Privacy',
    descriptionVi: 'Tự động hóa & việc làm tương lai, truyền thông số, khám phá vũ trụ và bảo vệ dữ liệu.',
  },
  {
    id: 'society_culture',
    rangeLabel: '13 – 16',
    bandTarget: 'Band 7.0 – 8.5',
    titleVi: 'Xã hội, Văn hóa, Dân số & Công lý',
    titleEn: 'Society, Culture, Demographics & Justice',
    descriptionVi: 'Toàn cầu hóa, già hóa dân số, cải tạo tội phạm và nghệ thuật kiến trúc công cộng.',
  },
  {
    id: 'health_psych',
    rangeLabel: '17 – 20',
    bandTarget: 'Band 7.0 – 8.5',
    titleVi: 'Y tế Cộng đồng, Tâm lý & Dinh dưỡng',
    titleEn: 'Public Health, Psychology & Nutrition',
    descriptionVi: 'Y học dự phòng, sức khỏe tinh thần, an ninh lương thực và cân bằng cuộc sống.',
  },
  {
    id: 'econ_gov',
    rangeLabel: '21 – 24',
    bandTarget: 'Band 7.0 – 8.5',
    titleVi: 'Kinh tế Vĩ mô, Chính sách & Tiêu dùng',
    titleEn: 'Macroeconomics, Policy & Consumerism',
    descriptionVi: 'Bất bình đẳng thu nhập, quản trị nhà nước, du lịch bền vững và đạo đức doanh nghiệp.',
  },
];

const ALL_RAW_TOPICS: IeltsRawTopic[] = [
  ...IELTS_RAW_TOPICS_PART1,
  ...IELTS_RAW_TOPICS_PART2,
];

const CATEGORY_GRAMMAR: Record<IeltsCategoryId, GrammarContent> = {
  edu_research: {
    title: 'Danh từ hóa (Nominalization) & Câu phức Học thuật (Writing Task 1 & 2)',
    summaryVi:
      'Để đạt Grammatical Range Band 7.5+ trong IELTS Writing, hãy chuyển động từ/tính từ thành cụm danh từ trừu tượng (Nominalization) và dùng mệnh đề quan hệ không xác định.',
    formula: 'The [Adj] + [Abstract Noun] + of + [NP]  |  Clause, which + Verb (mở rộng lập luận)',
    usageVi: [
      'Thay vì viết "More students enroll in universities", viết "The rising enrollment in tertiary institutions...".',
      'Dùng "which + V" sau dấu phẩy để bình luận hệ quả của cả mệnh đề phía trước trong Writing Task 2.',
      'Trong Task 1, kết hợp "prior to + V-ing / Noun" hoặc "followed by + Noun" để nối 2 giai đoạn số liệu mượt mà.',
    ],
    examples: [
      {
        en: 'The rapid expansion of digital literacy has reshaped university curricula, which fosters autonomous learning.',
        vi: 'Sự mở rộng nhanh chóng của năng lực số đã định hình lại chương trình đại học, điều này thúc đẩy tự học.',
        highlight: 'The rapid expansion of... , which fosters...',
      },
      {
        en: 'Exports surged sharply in 2018, followed by a brief plateau between 2019 and 2021.',
        vi: 'Xuất khẩu tăng vọt năm 2018, tiếp nối bởi giai đoạn đi ngang ngắn từ 2019 đến 2021.',
        highlight: 'followed by a brief plateau',
      },
    ],
    commonMistakes: [
      {
        wrong: 'Online enrollment surged, this caused campus crowding to decline.',
        right: 'Online enrollment surged, which caused campus crowding to decline.',
        explanationVi: 'Lỗi Comma Splice trong IELTS: không dùng dấu phẩy nối trực tiếp 2 mệnh đề độc lập bằng "this"; phải dùng ", which" hoặc chấm câu.',
      },
      {
        wrong: 'The number of students studied abroad rose markedly.',
        right: 'The number of students studying abroad rose markedly.',
        explanationVi: 'Rút gọn mệnh đề quan hệ chủ động ("who studied/study") dùng V-ing: "students studying abroad".',
      },
    ],
    miniPractice: [
      {
        id: 'ielts_gr_edu_1',
        prompt: 'Tuition costs climbed steeply, _______ many qualified applicants from lower-income backgrounds.',
        options: ['which deterred', 'that deterred', 'what deterred', 'it deterred'],
        correctIndex: 0,
        explanationVi: 'Mệnh đề quan hệ không xác định thay cho cả vế trước sau dấu phẩy luôn dùng ", which + Verb".',
      },
      {
        id: 'ielts_gr_edu_2',
        prompt: 'The _______ of vocational pathways has alleviated graduate underemployment across the region.',
        options: ['expand', 'expansion', 'expanding', 'expansive'],
        correctIndex: 1,
        explanationVi: 'Sau mạo từ "The" và trước "of" cần Danh từ (Nominalization) -> "expansion".',
      },
    ],
  },
  env_urban: {
    title: 'Ngôn ngữ Rào đón (Hedging) & Mệnh đề Phân từ (Participle Clauses)',
    summaryVi:
      'Văn phong học thuật IELTS tránh khẳng định tuyệt đối 100%; thay vào đó dùng Hedging (may, tend to, is likely to) và rút gọn mệnh đề bằng V-ing / V-ed đầu câu.',
    formula: 'S + is widely acknowledged to + V  |  V-ing / Having + V3, S + V',
    usageVi: [
      'Dùng "tend to", "appear to", "to a certain extent" để lập luận khách quan, tránh cực đoan.',
      'Mở đầu câu bằng V-ed (bị động) hoặc V-ing (chủ động) giúp tăng điểm Lexical & Grammar Coherence.',
      'Chú ý chủ ngữ hai vế của mệnh đề phân từ phải đồng nhất để tránh lỗi Dangling Participle.',
    ],
    examples: [
      {
        en: 'Driven by unchecked urban sprawl, coastal wetlands have suffered severe biodiversity loss.',
        vi: 'Bị thúc đẩy bởi đô thị hóa tràn lan, vùng đất ngập nước ven biển đã chịu suy giảm đa dạng sinh học nghiêm trọng.',
        highlight: 'Driven by... (V-ed Clause)',
      },
      {
        en: 'Stringent carbon pricing appears likely to accelerate industrial decarbonization over the coming decade.',
        vi: 'Định giá carbon nghiêm ngặt dường như sẽ đẩy nhanh quá trình giảm phát thải công nghiệp thập kỷ tới.',
        highlight: 'appears likely to accelerate',
      },
    ],
    commonMistakes: [
      {
        wrong: 'Driving through the city center, traffic congestion delayed many commuters.',
        right: 'Driven by private car dependency, traffic congestion delayed many commuters.',
        explanationVi: '"Traffic congestion" không thể tự lái xe ("Driving"); chủ ngữ vế sau phải khớp với phân từ đầu câu.',
      },
      {
        wrong: 'Renewable energy definitely solves every climate crisis immediately.',
        right: 'Renewable energy can substantially mitigate climate risks over time.',
        explanationVi: 'Tránh từ tuyệt đối ("definitely", "every", "immediately"); dùng Hedging ("can substantially mitigate").',
      },
    ],
    miniPractice: [
      {
        id: 'ielts_gr_env_1',
        prompt: '_______ by rising sea levels, low-lying municipalities are investing heavily in flood barriers.',
        options: ['Threatening', 'Threatened', 'To threaten', 'Having threaten'],
        correctIndex: 1,
        explanationVi: 'Chủ ngữ "low-lying municipalities" chịu tác động bị động ("bị đe dọa bởi") -> dùng quá khứ phân từ "Threatened".',
      },
      {
        id: 'ielts_gr_env_2',
        prompt: 'Dedicated cycling corridors _______ to reduce short-distance car reliance in compact cities.',
        options: ['are tend', 'tends', 'tend', 'tending'],
        correctIndex: 2,
        explanationVi: 'Chủ ngữ số nhiều "corridors" + động từ Hedging nguyên mẫu số nhiều -> "tend to reduce".',
      },
    ],
  },
  tech_media: {
    title: 'Đảo ngữ Nhấn mạnh (Inversion) & Câu chẻ (Cleft Sentences)',
    summaryVi:
      'Trong chủ đề Công nghệ, AI và Truyền thông, đảo ngữ với Not only... but also và câu chẻ "It is ... that ..." giúp nhấn mạnh lập luận sắc sảo ở mức Band 8.0+.',
    formula: 'Not only + Aux + S + V, but S also + V  |  It is [Focus] + that + [Clause]',
    usageVi: [
      'Khi đưa "Not only" hoặc "Rarely / Seldom" ra đầu câu, phải đảo trợ động từ (does/do/has/can) lên trước chủ ngữ.',
      'Dùng câu chẻ "It is algorithmic curation, rather than user curiosity, that amplifies echo chambers" để tạo điểm nhấn sắc bén.',
      'Chỉ nên dùng tối đa 1–2 câu đảo ngữ mỗi bài Essay để giữ sự tự nhiên.',
    ],
    examples: [
      {
        en: 'Not only does automation eliminate tedious tasks, but it also boosts diagnostic precision.',
        vi: 'Tự động hóa không chỉ loại bỏ tác vụ tẻ nhạt mà còn nâng cao độ chính xác chẩn đoán.',
        highlight: 'Not only does automation eliminate...',
      },
      {
        en: 'It is transparent data consent, rather than vague disclaimers, that safeguards digital privacy.',
        vi: 'Chính sự đồng thuận dữ liệu minh bạch, chứ không phải tuyên bố miễn trừ mơ hồ, mới bảo vệ quyền riêng tư số.',
        highlight: 'It is ... rather than ... that ...',
      },
    ],
    commonMistakes: [
      {
        wrong: 'Not only AI accelerates coding, it also verifies security protocols.',
        right: 'Not only does AI accelerate coding, but it also verifies security protocols.',
        explanationVi: 'Sau "Not only" ở đầu câu bắt buộc phải đảo trợ động từ "does" trước chủ ngữ "AI" và dùng động từ nguyên mẫu "accelerate".',
      },
      {
        wrong: 'Seldom consumers read lengthy privacy agreements carefully.',
        right: 'Seldom do consumers read lengthy privacy agreements carefully.',
        explanationVi: 'Trạng từ phủ định "Seldom" đứng đầu câu yêu cầu đảo trợ động từ "do" lên trước chủ ngữ.',
      },
    ],
    miniPractice: [
      {
        id: 'ielts_gr_tech_1',
        prompt: 'Not only _______ misinformation spread rapidly online, but it also erodes civic trust.',
        options: ['does', 'is', 'has', 'did not'],
        correctIndex: 0,
        explanationVi: 'Động từ chính ở dạng nguyên mẫu "spread" thì hiện tại đơn số ít ("misinformation") -> mượn trợ động từ "does".',
      },
      {
        id: 'ielts_gr_tech_2',
        prompt: 'It is continuous retraining _______ enables displaced workers to thrive alongside automation.',
        options: ['who', 'what', 'that', 'whom'],
        correctIndex: 2,
        explanationVi: 'Cấu trúc câu chẻ nhấn mạnh sự vật/khái niệm: "It is + [Noun Phrase] + that + V".',
      },
    ],
  },
  society_culture: {
    title: 'Mệnh đề Nhượng bộ (Concession) & Cấu trúc Đối chiếu Nâng cao',
    summaryVi:
      'Bài viết Band 8+ luôn thể hiện tư duy đa chiều bằng cấu trúc nhượng bộ (While / Granted that / Notwithstanding / Despite the fact that) trước khi phản biện lại.',
    formula: 'While it is undeniable that [A], [B]  |  Notwithstanding + [NP], [Main Clause]',
    usageVi: [
      'Dùng "Admittedly, ... Nevertheless, ..." ở đoạn thân bài để công nhận mặt hợp lý của phe đối lập rồi khẳng định quan điểm chính.',
      'Phân biệt giới từ (Despite / Notwithstanding + Noun/V-ing) và liên từ (Although / While / Even though + Clause).',
      'Tránh lỗi dùng cả "Although" và "but" trong cùng một câu.',
    ],
    examples: [
      {
        en: 'While global commerce fosters prosperity, unchecked homogenization can erode indigenous heritage.',
        vi: 'Dù thương mại toàn cầu thúc đẩy thịnh vượng, sự đồng hóa thiếu kiểm soát có thể xói mòn di sản bản địa.',
        highlight: 'While..., ...',
      },
      {
        en: 'Notwithstanding rising life expectancy, underfunded geriatric clinics remain severely strained.',
        vi: 'Bất chấp tuổi thọ tăng lên, các phòng khám lão khoa thiếu ngân sách vẫn chịu áp lực nghiêm trọng.',
        highlight: 'Notwithstanding + Noun Phrase',
      },
    ],
    commonMistakes: [
      {
        wrong: 'Although globalization widens consumer choice, but it weakens local crafts.',
        right: 'Although globalization widens consumer choice, it weakens local crafts.',
        explanationVi: 'Trong tiếng Anh chuẩn, không bao giờ dùng đồng thời "Although" và "but" trong cùng một câu.',
      },
      {
        wrong: 'Despite the population is aging rapidly, pension reforms remain slow.',
        right: 'Despite the rapid aging of the population, pension reforms remain slow.',
        explanationVi: '"Despite" là giới từ nên đi với cụm danh từ (không đi trực tiếp với mệnh đề S+V).',
      },
    ],
    miniPractice: [
      {
        id: 'ielts_gr_soc_1',
        prompt: '_______ strict prison sentences may deter minor offenses, rehabilitation reduces recidivism far better.',
        options: ['Despite', 'While', 'Notwithstanding', 'In spite of'],
        correctIndex: 1,
        explanationVi: 'Phía sau là một mệnh đề hoàn chỉnh ("strict prison sentences may deter...") -> dùng liên từ "While".',
      },
      {
        id: 'ielts_gr_soc_2',
        prompt: '_______ high maintenance expenses, historic landmarks yield lasting civic pride.',
        options: ['Although', 'Even though', 'Notwithstanding', 'Whereas'],
        correctIndex: 2,
        explanationVi: 'Phía sau chỉ là cụm danh từ ("high maintenance expenses") -> dùng giới từ "Notwithstanding".',
      },
    ],
  },
  health_psych: {
    title: 'Cấu trúc Nhân – Quả Học thuật & Câu điều kiện Đảo ngữ Loại 2–3',
    summaryVi:
      'Phân tích nguyên nhân – hệ quả sức khỏe cộng đồng và giả định chính sách bằng "Were + S + to V" hoặc "Had + S + V3" giúp bài viết đạt Band 8+ về độ đa dạng ngữ pháp.',
    formula: 'Were governments to [V], [S] would [V]  |  S + stem from / give rise to + [NP]',
    usageVi: [
      'Dùng chuỗi động từ nhân quả chính xác: "stem from / attribute to" (bắt nguồn từ) vs "give rise to / trigger / exacerbate" (gây ra, làm trầm trọng).',
      'Dùng đảo ngữ điều kiện loại 2 "Were employers to cap after-hours emails..." để đề xuất giải pháp trang trọng.',
      'Dùng điều kiện loại 3 "Had cities invested earlier in parks..." để đánh giá hệ quả quá khứ.',
    ],
    examples: [
      {
        en: 'Were schools to subsidize nutritious lunches, childhood obesity rates would decline steadily.',
        vi: 'Nếu trường học trợ giá bữa trưa giàu dinh dưỡng, tỷ lệ béo phì trẻ em sẽ giảm đều.',
        highlight: 'Were schools to subsidize...',
      },
      {
        en: 'Chronic workplace burnout frequently stems from constant digital connectivity and unrealistic deadlines.',
        vi: 'Tình trạng kiệt sức công việc mạn tính thường bắt nguồn từ kết nối số liên tục và hạn chót phi thực tế.',
        highlight: 'stems from',
      },
    ],
    commonMistakes: [
      {
        wrong: 'Had hospitals invested more in preventive care, chronic cases would decrease today.',
        right: 'Had hospitals invested more in preventive care, fewer patients would suffer chronic illness today.',
        explanationVi: 'Điều kiện hỗn hợp (Had + S + V3 -> S + would + V nguyên mẫu chỉ kết quả ở hiện tại).',
      },
      {
        wrong: 'Sleep deprivation is resulted from excessive evening screen use.',
        right: 'Sleep deprivation results from excessive evening screen use.',
        explanationVi: '"Result from" (bắt nguồn từ) là nội động từ, không chia bị động ("is resulted from" là sai).',
      },
    ],
    miniPractice: [
      {
        id: 'ielts_gr_hp_1',
        prompt: '_______ municipalities to invest in community recreation parks, sedentary habits would drop.',
        options: ['If', 'Should', 'Were', 'Had'],
        correctIndex: 2,
        explanationVi: 'Cấu trúc đảo ngữ điều kiện loại 2 có "to invest" và vế sau "would drop" -> chọn "Were".',
      },
      {
        id: 'ielts_gr_hp_2',
        prompt: 'Hidden micronutrient deficiencies often _______ monotonous diets lacking fresh produce.',
        options: ['stem from', 'give rise to', 'are resulted from', 'trigger'],
        correctIndex: 0,
        explanationVi: 'Thiếu vi chất BẮT NGUỒN TỪ chế độ ăn đơn điệu -> dùng nội động từ "stem from".',
      },
    ],
  },
  econ_gov: {
    title: 'Thể Giả định Chính sách (Mandative Subjunctive) & So sánh Tỷ lệ (The more... the more...)',
    summaryVi:
      'Khi đề xuất giải pháp chính sách trong Task 2 đoạn kết hoặc thân bài 2, cấu trúc "It is imperative that + S + [V-bare / should V]" thể hiện văn phong học thuật chuẩn mực.',
    formula: 'It is imperative that + S + (should) + V-inf  |  The + [adj-er] + S + V, the + [adj-er] + S + V',
    usageVi: [
      'Sau các tính từ/động từ kiến nghị (imperative, vital, recommend, mandate), mệnh đề "that" dùng động từ nguyên mẫu không "to" bất kể chủ ngữ số ít.',
      'Dùng cấu trúc so sánh kép "The more transparent governance is, the stronger investor confidence becomes" để lập luận chặt chẽ.',
      'Dùng "notwithstanding / provided that" để đặt điều kiện ràng buộc cho chính sách kinh tế.',
    ],
    examples: [
      {
        en: 'It is imperative that a city council audit public transit budgets transparently every quarter.',
        vi: 'Điều tối quan trọng là hội đồng thành phố phải kiểm toán minh bạch ngân sách giao thông mỗi quý.',
        highlight: 'It is imperative that ... audit (V-bare)',
      },
      {
        en: 'The more inclusive educational subsidies become, the faster upward social mobility accelerates.',
        vi: 'Trợ cấp giáo dục càng bao trùm, sự thăng tiến xã hội càng diễn ra nhanh hơn.',
        highlight: 'The more ... the faster ...',
      },
    ],
    commonMistakes: [
      {
        wrong: 'It is vital that the government enforces stricter greenwashing fines.',
        right: 'It is vital that the government enforce stricter greenwashing fines.',
        explanationVi: 'Thức giả định (Subjunctive) sau "It is vital that + S" dùng động từ nguyên mẫu không chia -s ("enforce").',
      },
      {
        wrong: 'The higher inflation climbs, the more weak household purchasing power becomes.',
        right: 'The higher inflation climbs, the weaker household purchasing power becomes.',
        explanationVi: 'Tính từ ngắn "weak" trong so sánh kép dùng dạng "-er": "the weaker".',
      },
    ],
    miniPractice: [
      {
        id: 'ielts_gr_ec_1',
        prompt: 'Consumer advocates insist that every multinational corporation _______ transparent wage audits.',
        options: ['publishes', 'publish', 'published', 'to publish'],
        correctIndex: 1,
        explanationVi: 'Sau "insist that + S (số ít)" trong văn phong học thuật dùng thức giả định nguyên mẫu -> "publish".',
      },
      {
        id: 'ielts_gr_ec_2',
        prompt: 'The more heavily an economy relies on disposable goods, _______ municipal landfills fill up.',
        options: ['the faster', 'the fastest', 'more faster', 'faster than'],
        correctIndex: 0,
        explanationVi: 'Cấu trúc so sánh kép song song: "The + comparative..., the + comparative...".',
      },
    ],
  },
};

function buildIeltsTopicPatterns(raw: IeltsRawTopic): PatternSeedTuple[] {
  const v0 = raw.vocabulary[0];
  const v1 = raw.vocabulary[1];
  const v2 = raw.vocabulary[2];
  const v3 = raw.vocabulary[3];
  const v4 = raw.vocabulary[4];
  const v5 = raw.vocabulary[5];

  return [
    [
      `It is widely acknowledged that [${v0[0]}] shapes [${v1[0]}]`,
      `Giới học thuật nhìn nhận rộng rãi rằng "${v0[3]}" định hình "${v1[3]}"`,
      `Câu mở đoạn Writing Task 2 mang sắc thái Hedging khách quan cho chủ đề ${raw.titleVi}.`,
      v0[4],
      v0[5],
      `How does ${v0[0]} influence outcomes in ${raw.titleEn.toLowerCase()}?`,
      `${v0[3]} ảnh hưởng thế nào tới kết quả trong mảng ${raw.titleVi.toLowerCase()}?`,
      `Well, ${v1[4]}`,
      `À, ${v1[5]}`,
    ],
    [
      `A compelling argument regarding [${v2[0]}] & [${v3[0]}]`,
      `Lập luận thuyết phục xoay quanh "${v2[3]}" và "${v3[3]}"`,
      `Dùng để phát triển luận điểm thân bài Writing Task 2 hoặc Speaking Part 3.`,
      v2[4],
      v2[5],
      `Do experts agree on the role of ${v2[0]} today?`,
      `Các chuyên gia có đồng thuận về vai trò của ${v2[3]} hiện nay không?`,
      `To a large extent, yes. ${v3[4]}`,
      `Phần lớn là có. ${v3[5]}`,
    ],
    [
      `Addressing [${v4[0]}] requires balanced [${v5[0]}]`,
      `Việc xử lý "${v4[3]}" đòi hỏi "${v5[3]}" cân bằng`,
      `Cấu trúc nêu giải pháp chính sách trong phần kết thân bài IELTS Writing & Speaking Part 3.`,
      v4[4],
      v4[5],
      `What practical measures can authorities introduce next?`,
      `Cơ quan chức năng có thể áp dụng biện pháp thực tế nào tiếp theo?`,
      `${v5[4]}`,
      `${v5[5]}`,
    ],
  ];
}

function buildIeltsCustomQuiz(raw: IeltsRawTopic): Omit<QuizQuestion, 'id'>[] {
  const v = raw.vocabulary;
  const g = CATEGORY_GRAMMAR[raw.categoryId];

  const q1: Omit<QuizQuestion, 'id'> = {
    type: 'grammar',
    question: g.miniPractice[0].prompt,
    options: g.miniPractice[0].options,
    correctIndex: g.miniPractice[0].correctIndex,
    explanationVi: g.miniPractice[0].explanationVi,
  };

  const q2: Omit<QuizQuestion, 'id'> = {
    type: 'grammar',
    question: g.miniPractice[1].prompt,
    options: g.miniPractice[1].options,
    correctIndex: g.miniPractice[1].correctIndex,
    explanationVi: g.miniPractice[1].explanationVi,
  };

  const q3: Omit<QuizQuestion, 'id'> = {
    type: 'vocab_en_to_vi',
    question: `Trong chủ đề IELTS "${raw.titleVi}", từ học thuật "${v[8][0]}" (${v[8][1]}) mang nghĩa nào?`,
    options: [v[8][3], v[3][3], v[10][3], v[5][3]],
    correctIndex: 0,
    explanationVi: `"${v[8][0]}" (${v[8][2]}) nghĩa là "${v[8][3]}". Ví dụ: "${v[8][4]}"`,
  };

  const q4: Omit<QuizQuestion, 'id'> = {
    type: 'vocab_vi_to_en',
    question: `Chọn từ vựng IELTS Band 7.0+ mang nghĩa "${v[10][3]}":`,
    options: [v[10][0], v[2][0], v[7][0], v[9][0]],
    correctIndex: 0,
    explanationVi: `"${v[10][3]}" trong tiếng Anh học thuật là "${v[10][0]}" (${v[10][1]}).`,
  };

  const q5: Omit<QuizQuestion, 'id'> = {
    type: 'sentence_pattern',
    question: `Câu học thuật nào sử dụng chính xác từ "${v[11][0]}" (${v[11][3]})?`,
    options: [
      v[11][4],
      `Many researchers are ${v[11][0]}ly agree that the essay yesterday.`,
      `Without ${v[11][0]}, the chart was increased very fastly.`,
      `Government should ${v[11][0]}ing before submit the thesis.`,
    ],
    correctIndex: 0,
    explanationVi: `Câu chuẩn xác và tự nhiên nhất là: "${v[11][4]}" (${v[11][5]}).`,
  };

  const q6: Omit<QuizQuestion, 'id'> = {
    type: 'reading_comprehension',
    passage: `IELTS ACADEMIC BRIEF — ${raw.titleEn}. ${v[0][4]} ${v[2][4]} ${v[6][4]}`,
    question: `Theo đoạn đọc học thuật trên, nhận định nào phù hợp với nội dung bài viết (TRUE)?`,
    options: [
      v[0][5],
      'Nghiên cứu khẳng định hoàn toàn không tồn tại mối liên hệ nào giữa các yếu tố.',
      'Chính phủ đã cấm toàn bộ các hoạt động nghiên cứu trong lĩnh vực này.',
      'Đoạn văn cho rằng xu hướng này chỉ từng xuất hiện trước năm 1900.',
    ],
    correctIndex: 0,
    explanationVi: `Câu đầu đoạn văn nêu rõ: "${v[0][4]}" — tức là "${v[0][5]}".`,
  };

  const q7: Omit<QuizQuestion, 'id'> = {
    type: 'reading_comprehension',
    passage: `IELTS ACADEMIC BRIEF — ${raw.titleEn}. ${v[0][4]} ${v[2][4]} ${v[6][4]}`,
    question: `Ý nào sau đây cũng được tác giả đề cập trực tiếp trong đoạn trích?`,
    options: [
      v[6][5],
      'Mọi chuyên gia đều phản đối tuyệt đối việc cải cách chính sách hiện hành.',
      'Chi phí thực hiện giảm về mức bằng 0 ở tất cả các quốc gia.',
      'Toàn bộ dữ liệu thống kê trong bài đều bị loại bỏ vì sai sót.',
    ],
    correctIndex: 0,
    explanationVi: `Câu cuối nêu rõ: "${v[6][4]}" — nghĩa là "${v[6][5]}".`,
  };

  return [q1, q2, q3, q4, q5, q6, q7];
}

export const IELTS_TOPICS: IeltsTopicMeta[] = ALL_RAW_TOPICS.map((raw) => {
  const padded = String(raw.num).padStart(2, '0');
  return {
    id: raw.slug,
    num: raw.num,
    code: `${raw.num}`,
    categoryId: raw.categoryId,
    bandRange: raw.bandRange,
    titleVi: raw.titleVi,
    titleEn: raw.titleEn,
    summaryVi: raw.summaryVi,
    examTipVi: raw.examTipVi,
    lessonId: `ielts_${padded}`,
    wordCount: raw.vocabulary.length,
  };
});

export const LESSONS_IELTS: LessonDoc[] = ALL_RAW_TOPICS.map((raw) => {
  const padded = String(raw.num).padStart(2, '0');
  return buildLesson({
    lessonId: `ielts_${padded}`,
    levelId: 'IELTS',
    topic: `${raw.num}. ${raw.titleVi}`,
    topicOrder: raw.num,
    title: `${raw.num}. ${raw.titleVi} (${raw.titleEn})`,
    description: `${raw.summaryVi} Gồm ${raw.vocabulary.length} từ vựng học thuật ${raw.bandRange}, mẫu câu Writing/Speaking, ngữ pháp Band 8.0+ và 15 câu trắc nghiệm nhận Ngọc.`,
    order: 110 + raw.num,
    estimatedMinutes: 18,
    dialogueSpeakers: ['Dr. Anna', 'Minh'],
    vocabulary: raw.vocabulary,
    sentencePatterns: buildIeltsTopicPatterns(raw),
    grammar: CATEGORY_GRAMMAR[raw.categoryId],
    customQuiz: buildIeltsCustomQuiz(raw),
  });
});

export const IELTS_BAND_UPGRADES: IeltsBandUpgradeItem[] = [
  {
    id: 'ibu_01',
    categoryId: 'edu_research',
    taskType: 'Task 2',
    meaningVi: 'Học tập chủ động & phát triển tư duy phản biện',
    band55: 'Schools should teach students how to think carefully instead of memorizing books.',
    band80: 'Curricula should prioritize critical inquiry rather than overreliance on rote learning.',
    collocations: ['critical inquiry', 'overreliance on', 'rote learning'],
    examTipVi: 'Thay "think carefully" bằng "critical inquiry", thay "memorizing books" bằng "rote learning".',
    exampleEn: 'Modern pedagogy fosters autonomous learners equipped for lifelong cognitive adaptability.',
    exampleVi: 'Phương pháp sư phạm hiện đại nuôi dưỡng người học tự chủ có khả năng thích ứng nhận thức suốt đời.',
  },
  {
    id: 'ibu_02',
    categoryId: 'edu_research',
    taskType: 'Task 2',
    meaningVi: 'Cơ hội giáo dục bình đẳng nhờ học bổng',
    band55: 'Free scholarships help poor smart students go to good universities.',
    band80: 'Need-based scholarships promote social meritocracy by removing prohibitive tuition barriers.',
    collocations: ['need-based scholarships', 'social meritocracy', 'prohibitive tuition'],
    examTipVi: 'Cụm "prohibitive tuition barriers" diễn tả rào cản học phí đắt đỏ cực tự nhiên ở Band 8.0.',
    exampleEn: 'Expanding need-based funding ensures high-aptitude students fulfill their academic potential.',
    exampleVi: 'Mở rộng tài trợ theo hoàn cảnh đảm bảo sinh viên có năng khiếu phát huy hết tiềm năng học thuật.',
  },
  {
    id: 'ibu_03',
    categoryId: 'edu_research',
    taskType: 'Task 1',
    meaningVi: 'Mô tả mức tăng vọt và chững lại (Task 1)',
    band55: 'The number went up very fast from 2010 to 2015 and then stayed the same.',
    band80: 'Enrollment surged exponentially between 2010 and 2015 before plateauing at roughly 65%.',
    collocations: ['surged exponentially', 'before plateauing at', 'upward trajectory'],
    examTipVi: 'Kết hợp động từ mạnh + trạng từ ("surged exponentially") và phân từ ("before plateauing").',
    exampleEn: 'Solar power generation followed a steep upward trajectory, eventually overtaking coal in 2022.',
    exampleVi: 'Sản lượng điện mặt trời đi theo quỹ đạo tăng dốc và cuối cùng vượt qua than đá năm 2022.',
  },
  {
    id: 'ibu_04',
    categoryId: 'edu_research',
    taskType: 'Task 1',
    meaningVi: 'Mô tả sự chênh lệch nhỏ hoặc không đáng kể (Task 1)',
    band55: 'There was a very small difference between the two groups in 2020.',
    band80: 'Disparity between the two age cohorts remained negligible throughout the period.',
    collocations: ['stark disparity', 'remained negligible', 'marginal fluctuation'],
    examTipVi: 'Dùng "negligible" cho mức chênh lệch cực nhỏ và "marginal" cho mức tăng/giảm nhẹ.',
    exampleEn: 'Despite marginal fluctuations in spring, annual water usage remained largely unchanged.',
    exampleVi: 'Bất chấp những dao động nhẹ vào mùa xuân, lượng dùng nước cả năm gần như không đổi.',
  },
  {
    id: 'ibu_05',
    categoryId: 'env_urban',
    taskType: 'Task 2',
    meaningVi: 'Giảm nhẹ biến đổi khí hậu bằng năng lượng sạch',
    band55: 'Governments must give money to green energy to stop global warming quickly.',
    band80: 'Authorities ought to subsidize renewable grids to mitigate irreversible climate risks.',
    collocations: ['subsidize renewable grids', 'mitigate climate risks', 'irreversible tipping points'],
    examTipVi: 'Luôn ưu tiên "mitigate" (giảm nhẹ) hoặc "curb emissions" (kiềm chế khí thải) thay cho "stop global warming".',
    exampleEn: 'Tax incentives incentivize industrial plants to shrink their annual carbon footprint.',
    exampleVi: 'Ưu đãi thuế thúc đẩy nhà máy công nghiệp thu hẹp dấu chân carbon hằng năm.',
  },
  {
    id: 'ibu_06',
    categoryId: 'env_urban',
    taskType: 'Task 2',
    meaningVi: 'Bảo vệ môi trường sống khỏi đô thị hóa tràn lan',
    band55: 'Building too many big cities destroys the forests where wild animals live.',
    band80: 'Unchecked urban sprawl fragments fragile wildlife habitats and erodes biodiversity.',
    collocations: ['unchecked urban sprawl', 'fragments fragile habitats', 'erodes biodiversity'],
    examTipVi: 'Động từ "fragments" (chia cắt) cực kỳ chính xác khi nói về đường xá/đô thị xâm lấn rừng.',
    exampleEn: 'Establishing protected wildlife corridors preserves ecological equilibrium near expanding cities.',
    exampleVi: 'Thiết lập hành lang động vật hoang dã giúp bảo tồn cân bằng sinh thái gần các đô thị mở rộng.',
  },
  {
    id: 'ibu_07',
    categoryId: 'env_urban',
    taskType: 'Task 2',
    meaningVi: 'Giải quyết tắc nghẽn giao thông đô thị',
    band55: 'Buses and trains help people get to work faster without traffic jams.',
    band80: 'Reliable mass transit alleviates chronic road congestion and shortens daily commutes.',
    collocations: ['alleviates road congestion', 'mass transit', 'daily commutes'],
    examTipVi: 'Cụm "alleviate congestion" xuất hiện thường xuyên trong các bài mẫu Band 8+ về thành phố.',
    exampleEn: 'Pedestrian-friendly zoning revitalizes neighborhood commerce while curbing air pollution.',
    exampleVi: 'Quy hoạch thân thiện với người đi bộ làm khởi sắc thương mại khu phố đồng thời giảm ô nhiễm không khí.',
  },
  {
    id: 'ibu_08',
    categoryId: 'env_urban',
    taskType: 'Task 2',
    meaningVi: 'Kinh tế tuần hoàn & giảm rác thải chôn lấp',
    band55: 'Companies should make things that last long instead of throwing trash away.',
    band80: 'Adopting circular manufacturing diverts non-biodegradable waste from municipal landfills.',
    collocations: ['circular manufacturing', 'municipal landfills', 'divert waste from'],
    examTipVi: 'Cụm "divert waste from landfills" (chuyển hướng rác khỏi bãi chôn lấp) rất đắt giá.',
    exampleEn: 'Composting organic scraps and retrofitting older buildings curb finite resource depletion.',
    exampleVi: 'Ủ phân rác hữu cơ và cải tạo tòa nhà cũ giúp kìm hãm sự cạn kiệt tài nguyên hữu hạn.',
  },
  {
    id: 'ibu_09',
    categoryId: 'tech_media',
    taskType: 'Task 2',
    meaningVi: 'AI hỗ trợ con người thay vì thay thế hoàn toàn',
    band55: 'Robots and AI can do boring jobs so workers can do more important work.',
    band80: 'Intelligent automation eliminates tedious routines while augmenting human analytical capacity.',
    collocations: ['eliminates tedious routines', 'augmenting human capacity', 'routine displacement'],
    examTipVi: 'Tạo đối xứng bằng động từ "eliminates... while augmenting..." nâng tầm tiêu chí Coherence.',
    exampleEn: 'Proactive national retraining equips displaced technicians for emerging technical roles.',
    exampleVi: 'Đào tạo lại chủ động cấp quốc gia trang bị cho kỹ thuật viên bị thay thế bước vào vai trò mới.',
  },
  {
    id: 'ibu_10',
    categoryId: 'tech_media',
    taskType: 'Task 2',
    meaningVi: 'Chống tin giả và buồng vang thông tin trên mạng xã hội',
    band55: 'Social media shows people only what they like and spreads a lot of fake news.',
    band80: 'Algorithmic feeds often trap users in echo chambers, accelerating online misinformation.',
    collocations: ['algorithmic feeds', 'echo chambers', 'online misinformation'],
    examTipVi: 'Thay "fake news" (hơi khẩu ngữ) bằng "misinformation" hoặc "fabricated claims".',
    exampleEn: 'Media literacy training enables young readers to scrutinize viral claims objectively.',
    exampleVi: 'Đào tạo năng lực truyền thông giúp độc giả trẻ soi xét khách quan các tuyên bố lan truyền trên mạng.',
  },
  {
    id: 'ibu_11',
    categoryId: 'tech_media',
    taskType: 'Task 2',
    meaningVi: 'Giá trị thực tiễn của ngân sách khám phá vũ trụ',
    band55: 'Space research costs a lot of money, yet it also invents useful daily products.',
    band80: 'While space programs demand substantial capital, they yield invaluable technological spin-offs.',
    collocations: ['substantial capital', 'technological spin-offs', 'scientific frontier'],
    examTipVi: 'Dùng cặp "While [nhược điểm]..., [lợi ích]..." để lập luận hai chiều cực mượt.',
    exampleEn: 'Telemetry and lightweight materials pioneered for satellites now improve everyday healthcare.',
    exampleVi: 'Công nghệ viễn trắc và vật liệu nhẹ tiên phong cho vệ tinh nay cải thiện y tế thường ngày.',
  },
  {
    id: 'ibu_12',
    categoryId: 'tech_media',
    taskType: 'Task 2',
    meaningVi: 'Bảo vệ dữ liệu cá nhân & an ninh mạng',
    band55: 'Websites must ask users clearly and lock personal data safely from hackers.',
    band80: 'Platforms must obtain explicit consent and enforce robust encryption to safeguard data.',
    collocations: ['explicit consent', 'robust encryption', 'safeguard data'],
    examTipVi: 'Dùng "safeguard personal information against breaches" thay cho "protect data from bad guys".',
    exampleEn: 'Strict regulatory penalties serve as an effective deterrent against corporate data negligence.',
    exampleVi: 'Mức phạt pháp lý nghiêm khắc đóng vai trò răn đe hiệu quả với sự lơ là dữ liệu doanh nghiệp.',
  },
  {
    id: 'ibu_13',
    categoryId: 'society_culture',
    taskType: 'Task 2',
    meaningVi: 'Bảo tồn di sản văn hóa trước làn sóng toàn cầu hóa',
    band55: 'Cities everywhere look the same now and people forget old local traditions.',
    band80: 'Rapid cultural homogenization threatens to erode intangible regional heritage worldwide.',
    collocations: ['cultural homogenization', 'erode intangible heritage', 'cosmopolitan integration'],
    examTipVi: 'Tính từ "intangible" (phi vật thể) là từ khóa chuẩn UNESCO hay gặp trong IELTS Reading/Writing.',
    exampleEn: 'Teaching regional folk arts alongside global languages preserves vibrant community identity.',
    exampleVi: 'Giảng dạy nghệ thuật dân gian song song với ngoại ngữ quốc tế giúp giữ gìn bản sắc cộng đồng.',
  },
  {
    id: 'ibu_14',
    categoryId: 'society_culture',
    taskType: 'Task 2',
    meaningVi: 'Thách thức già hóa dân số với quỹ hưu trí & lao động',
    band55: 'More old people and fewer babies make pension money hard to pay.',
    band80: 'Rising longevity and declining fertility widen the dependency ratio, straining pension funds.',
    collocations: ['rising longevity', 'dependency ratio', 'straining pension funds'],
    examTipVi: 'Chuỗi nguyên nhân – kết quả súc tích bằng danh từ hóa rất được giám khảo Task 2 đánh giá cao.',
    exampleEn: 'Flexible phased retirement allows seasoned seniors to mentor younger cohorts productively.',
    exampleVi: 'Nghỉ hưu linh hoạt theo lộ trình cho phép người cao tuổi giàu kinh nghiệm dẫn dắt thế hệ trẻ.',
  },
  {
    id: 'ibu_15',
    categoryId: 'society_culture',
    taskType: 'Task 2',
    meaningVi: 'Giáo dục cải tạo thay vì giam giữ đơn thuần',
    band55: 'Teaching prisoners job skills stops them from doing crimes again after prison.',
    band80: 'Prioritizing prison rehabilitation over prolonged incarceration curbs long-term recidivism.',
    collocations: ['prioritizing rehabilitation', 'prolonged incarceration', 'curbs recidivism'],
    examTipVi: 'Học thuộc từ "recidivism" (tái phạm tội) — chìa khóa phân biệt bài Band 6 và Band 8 chủ đề Crime.',
    exampleEn: 'Addressing poverty and addiction tackles the root causes behind non-violent property offenses.',
    exampleVi: 'Giải quyết nghèo đói và nghiện ngập xử lý tận gốc rễ các hành vi xâm phạm tài sản phi bạo lực.',
  },
  {
    id: 'ibu_16',
    categoryId: 'society_culture',
    taskType: 'Task 2',
    meaningVi: 'Vai trò của nghệ thuật & kiến trúc công cộng',
    band55: 'Public art and nice old buildings make city life happier for everyone.',
    band80: 'State arts patronage and preserved landmarks enrich civic life beyond utilitarian needs.',
    collocations: ['state patronage', 'preserved landmarks', 'utilitarian needs'],
    examTipVi: 'Đối lập "utilitarian needs" (nhu cầu thực dụng) với "aesthetic enrichment" (làm giàu thẩm mỹ).',
    exampleEn: 'Free admission policies enhance cultural accessibility across every socioeconomic background.',
    exampleVi: 'Chính sách miễn vé vào cửa mở rộng khả năng tiếp cận văn hóa cho mọi tầng lớp xã hội.',
  },
  {
    id: 'ibu_17',
    categoryId: 'health_psych',
    taskType: 'Task 2',
    meaningVi: 'Đầu tư y tế dự phòng giảm quá tải bệnh viện',
    band55: 'Checking health early and exercising keeps people out of busy hospitals.',
    band80: 'Expanding preventive screening relieves overburdened hospitals by curbing chronic illness early.',
    collocations: ['preventive screening', 'overburdened hospitals', 'chronic illness'],
    examTipVi: 'Động từ "relieve" (giảm tải) kết hợp cực chuẩn với "overburdened healthcare systems".',
    exampleEn: 'Countering sedentary desk habits through walkable neighborhoods boosts community longevity.',
    exampleVi: 'Khắc phục thói quen ngồi nhiều bằng khu phố dễ đi bộ giúp nâng cao tuổi thọ cộng đồng.',
  },
  {
    id: 'ibu_18',
    categoryId: 'health_psych',
    taskType: 'Task 2',
    meaningVi: 'Xóa bỏ kỳ thị sức khỏe tinh thần & phòng ngừa kiệt sức',
    band55: 'Workers feel too stressed because bosses message them late at night.',
    band80: 'Always-on digital cultures accelerate chronic burnout unless firms safeguard work boundaries.',
    collocations: ['always-on culture', 'chronic burnout', 'mental resilience'],
    examTipVi: 'Dùng "dismantle the stigma surrounding mental health" để đạt band từ vựng cao.',
    exampleEn: 'Normalizing workplace counseling builds emotional resilience and lowers staff turnover.',
    exampleVi: 'Bình thường hóa tư vấn tâm lý công sở xây dựng sức bật cảm xúc và giảm tỷ lệ nghỉ việc.',
  },
  {
    id: 'ibu_19',
    categoryId: 'health_psych',
    taskType: 'Task 2',
    meaningVi: 'Nông nghiệp bền vững và an ninh lương thực',
    band55: 'Farmers need better watering systems and less chemicals to grow enough food.',
    band80: 'Precision drip irrigation protects crop yields while minimizing synthetic pesticide runoff.',
    collocations: ['precision irrigation', 'crop yields', 'synthetic runoff'],
    examTipVi: 'Cụm "agricultural productivity vs environmental stewardship" là khung ý tưởng rất mạnh.',
    exampleEn: 'Solar cold-storage chains preserve perishable harvests and reduce rural post-harvest hunger.',
    exampleVi: 'Chuỗi kho lạnh năng lượng mặt trời bảo quản nông sản dễ hỏng và giảm thiếu đói sau thu hoạch.',
  },
  {
    id: 'ibu_20',
    categoryId: 'health_psych',
    taskType: 'Task 2',
    meaningVi: 'Cân bằng công việc – cuộc sống & năng suất bền vững',
    band55: 'Giving workers time to rest makes them healthier and work better.',
    band80: 'Preserving work-life equilibrium lowers absenteeism and sustains long-term creative output.',
    collocations: ['work-life equilibrium', 'lowers absenteeism', 'creative output'],
    examTipVi: 'Danh từ "absenteeism" (tỷ lệ nghỉ làm) giúp bài viết về lao động mang tính kinh tế – quản trị rõ rệt.',
    exampleEn: 'Regular recreational sports foster neighborhood camaraderie and physical stamina alike.',
    exampleVi: 'Thể thao giải trí thường xuyên nuôi dưỡng cả tình đồng đội xóm giềng lẫn sức bền thể chất.',
  },
  {
    id: 'ibu_21',
    categoryId: 'econ_gov',
    taskType: 'Task 2',
    meaningVi: 'Thu hẹp khoảng cách giàu nghèo bằng giáo dục và thuế lũy tiến',
    band55: 'Good schools help poor children get better jobs and earn fair money.',
    band80: 'Universal quality schooling drives upward social mobility and narrows income inequality.',
    collocations: ['upward social mobility', 'income inequality', 'purchasing power'],
    examTipVi: 'Trong chủ đề Kinh tế, dùng "disposable income" (thu nhập khả dụng) và "purchasing power" (sức mua).',
    exampleEn: 'Broad productivity gains cushion households against volatile food inflation.',
    exampleVi: 'Tăng trưởng năng suất diện rộng che chở hộ gia đình trước lạm phát thực phẩm biến động.',
  },
  {
    id: 'ibu_22',
    categoryId: 'econ_gov',
    taskType: 'Task 2',
    meaningVi: 'Cân bằng can thiệp nhà nước và tính minh bạch',
    band55: 'Governments should make clear rules and show how public money is spent.',
    band80: 'Targeted state intervention paired with fiscal transparency strengthens public accountability.',
    collocations: ['state intervention', 'fiscal transparency', 'public accountability'],
    examTipVi: 'Dùng "fiscal" (thuộc ngân sách tài khóa) và "regulatory oversight" (giám sát quy định).',
    exampleEn: 'Streamlining digital bureaucracy cuts compliance delays for local entrepreneurs.',
    exampleVi: 'Tinh gọn thủ tục hành chính số giúp cắt giảm chậm trễ cho doanh nhân địa phương.',
  },
  {
    id: 'ibu_23',
    categoryId: 'econ_gov',
    taskType: 'Task 2',
    meaningVi: 'Kiểm soát quá tải du lịch bằng du lịch sinh thái',
    band55: 'Too many tourists ruin old towns and make house rents too expensive for locals.',
    band80: 'Unregulated overtourism strains local infrastructure and inflates rents disproportionately.',
    collocations: ['unregulated overtourism', 'carrying capacity', 'community-led ecotourism'],
    examTipVi: 'Cụm "ecological carrying capacity" (sức chứa sinh thái) cực hay cho bài giải pháp du lịch.',
    exampleEn: 'Arrival levies reinvest tourist revenue into restoring heritage squares and rail transit.',
    exampleVi: 'Phí lưu trú tái đầu tư doanh thu du lịch vào trùng tu quảng trường di sản và đường sắt.',
  },
  {
    id: 'ibu_24',
    categoryId: 'econ_gov',
    taskType: 'Task 2',
    meaningVi: 'Chống lối sống vứt bỏ và chiêu trò tẩy xanh',
    band55: 'Companies make products break fast so shoppers buy new things every year.',
    band80: 'Right-to-repair legislation counters planned obsolescence and curbs throwaway consumerism.',
    collocations: ['planned obsolescence', 'right-to-repair', 'throwaway consumerism'],
    examTipVi: 'Thay "false green ads" bằng "corporate greenwashing" (tẩy xanh giả tạo).',
    exampleEn: 'Independent emissions audits hold corporations accountable against misleading greenwashing.',
    exampleVi: 'Kiểm toán khí thải độc lập buộc tập đoàn chịu trách nhiệm trước quảng cáo tẩy xanh sai lệch.',
  },
];

export const IELTS_READING_DRILLS: IeltsReadingDrill[] = [
  {
    id: 'ird_01',
    categoryId: 'edu_research',
    categoryVi: 'Giáo dục & Nghiên cứu',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Bilingualism & Executive Control',
    passage:
      'Longitudinal neuroimaging studies indicate that lifelong bilingual speakers constantly inhibit one language while speaking another. This mental juggling strengthens executive control networks, often delaying the clinical onset of age-related cognitive decline by several years, even though overall intelligence scores remain comparable to monolinguals.',
    statement: 'Bilingual speakers generally achieve higher overall IQ scores than monolingual speakers.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'BOTH A & B'],
    correctIndex: 1,
    explanationVi:
      'Đáp án FALSE. Đoạn văn nêu rõ "...even though overall intelligence scores remain comparable to monolinguals" (tương đương với người đơn ngữ, không cao hơn).',
  },
  {
    id: 'ird_02',
    categoryId: 'edu_research',
    categoryVi: 'Giáo dục & Nghiên cứu',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Replicating Psychology Findings',
    passage:
      'In 2015, an international consortium attempted to replicate 100 landmark psychology experiments published in leading journals. Fewer than 40 percent produced statistically significant results comparable to the original papers, prompting journals to mandate open data sharing and study pre-registration.',
    statement: 'Journal editors rejected all pre-registered studies submitted after 2015.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'ONLY PARTIALLY TRUE'],
    correctIndex: 1,
    explanationVi:
      'Đáp án FALSE. Trái lại, các tạp chí BẮT BUỘC ("mandate") chia sẻ dữ liệu mở và đăng ký trước nghiên cứu (pre-registration), chứ không bác bỏ chúng.',
  },
  {
    id: 'ird_03',
    categoryId: 'edu_research',
    categoryVi: 'Giáo dục & Nghiên cứu',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Vocational Apprenticeships in Europe',
    passage:
      'Dual-track vocational systems pair classroom theory with paid factory apprenticeships for secondary students. Nations operating robust apprenticeship boards tend to report youth unemployment rates below the regional average, particularly within precision manufacturing sectors.',
    statement: 'Apprentices in dual-track programs receive higher starting salaries than university graduates.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'CONTRADICTORY'],
    correctIndex: 2,
    explanationVi:
      'Đáp án NOT GIVEN. Bài chỉ nói họ được trả lương học nghề ("paid apprenticeships") và tỷ lệ thất nghiệp trẻ thấp hơn, KHÔNG so sánh lương khởi điểm với cử nhân đại học.',
  },
  {
    id: 'ird_04',
    categoryId: 'edu_research',
    categoryVi: 'Giáo dục & Nghiên cứu',
    skillType: 'Inference & Paraphrase',
    passageTitle: 'Spaced Repetition vs Cramming',
    passage:
      'While intensive last-minute cramming can sustain recall over a 24-hour exam window, neuroscientists observe rapid synaptic decay thereafter. Conversely, distributing brief review sessions over expanding intervals strengthens durable neural pathways.',
    statement: 'What does the author imply about last-minute cramming?',
    options: [
      'It supports short-term test recall but fails to build lasting memory retention.',
      'It permanently damages human cognitive flexibility across all age groups.',
      'It is more effective than spaced review for language fluency.',
      'It eliminates the need for classroom pedagogy entirely.',
    ],
    correctIndex: 0,
    explanationVi:
      'Paraphrase chuẩn IELTS: "sustain recall over a 24-hour window" + "rapid decay thereafter" tương ứng với nhớ ngắn hạn nhưng không bền vững.',
  },
  {
    id: 'ird_05',
    categoryId: 'env_urban',
    categoryVi: 'Môi trường & Đô thị',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Sponge City Urban Drainage',
    passage:
      'Traditional concrete storm drains accelerate surface runoff, frequently overwhelming riverside channels during cloudbursts. Sponge-city retrofits replace impermeable asphalt with permeable pavements, sunken bioswales, and retention ponds that absorb rainwater directly into urban aquifers.',
    statement: 'Permeable pavements help slow down storm runoff compared with traditional asphalt.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'INCONCLUSIVE'],
    correctIndex: 0,
    explanationVi:
      'Đáp án TRUE. Nhựa đường không thấm làm nước chảy tràn nhanh ("accelerate surface runoff"), còn vỉa hè thấm nước và hồ điều hòa hấp thụ trực tiếp nước mưa.',
  },
  {
    id: 'ird_06',
    categoryId: 'env_urban',
    categoryVi: 'Môi trường & Đô thị',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Apex Predators & Riverbanks',
    passage:
      'Following the reintroduction of wolves to Yellowstone, elk herds avoided lingering in open valley bottoms. Consequently, young willow and aspen saplings recovered along stream banks, stabilizing soil erosion and inviting beavers back to engineer wetland ponds.',
    statement: 'Scientists originally predicted that wolves would double the local beaver population within two years.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'IRRELEVANT'],
    correctIndex: 2,
    explanationVi:
      'Đáp án NOT GIVEN. Đoạn văn nhắc việc hải ly quay trở lại nhờ cây liễu phục hồi, nhưng không hề nói giới khoa học ban đầu dự đoán tăng gấp đôi trong hai năm.',
  },
  {
    id: 'ird_07',
    categoryId: 'env_urban',
    categoryVi: 'Môi trường & Đô thị',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Arctic Permafrost Feedback Loop',
    passage:
      'Subsurface permafrost across northern tundra traps ancient organic plant matter. As regional summers warm, microbial decomposition accelerates inside thawing soils, releasing methane—a potent greenhouse gas—which in turn amplifies further atmospheric warming.',
    statement: 'Thawing permafrost acts as a carbon sink that cools down northern tundra summers.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'UNVERIFIED'],
    correctIndex: 1,
    explanationVi:
      'Đáp án FALSE. Đất băng tan giải phóng khí mê-tan và khuếch đại sự ấm lên ("amplifies further atmospheric warming"), trái ngược hoàn toàn với "cools down".',
  },
  {
    id: 'ird_08',
    categoryId: 'env_urban',
    categoryVi: 'Môi trường & Đô thị',
    skillType: 'Inference & Paraphrase',
    passageTitle: 'Congestion Pricing Outcomes',
    passage:
      'After Stockholm introduced variable peak-hour road tolls, private vehicle crossings dropped by roughly 20 percent, cutting bus delays sharply. Although initial voter skepticism ran high, public approval surged once residents experienced quieter streets and cleaner winter air.',
    statement: 'Why did public opinion toward Stockholm road tolls shift positively?',
    options: [
      'Citizens observed tangible improvements in air clarity, street quietness, and bus punctuality.',
      'The government abolished all public transit ticket fares permanently.',
      'Car manufacturers compensated commuters for every toll payment.',
      'Vehicle crossings doubled within the first winter season.',
    ],
    correctIndex: 0,
    explanationVi:
      'Đoạn văn nêu rõ người dân ủng hộ khi tự mình trải nghiệm "quieter streets and cleaner winter air" cùng xe buýt bớt trễ.',
  },
  {
    id: 'ird_09',
    categoryId: 'tech_media',
    categoryVi: 'Công nghệ & Truyền thông',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Clinical AI as Diagnostic Partner',
    passage:
      'In radiology trials, neural networks flagged subtle pulmonary nodules faster than tired clinicians late in a shift. However, when doctors combined algorithmic alerts with patient medical history, diagnostic accuracy exceeded both human-only and AI-only benchmarks.',
    statement: 'AI algorithms operating independently outperformed human–AI collaborative teams in radiology accuracy.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'DEPENDS ON REGION'],
    correctIndex: 1,
    explanationVi:
      'Đáp án FALSE. Nhóm kết hợp bác sĩ + AI vượt qua cả hai mốc đơn lẻ ("exceeded both human-only and AI-only benchmarks").',
  },
  {
    id: 'ird_10',
    categoryId: 'tech_media',
    categoryVi: 'Công nghệ & Truyền thông',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Orbital Space Debris Mitigation',
    passage:
      'Decommissioned satellites and spent rocket stages orbit Earth at hyper-velocities exceeding 28,000 kilometers per hour. Even a millimeter-wide paint fleck carries enough kinetic energy to fracture pressurized spacecraft solar arrays.',
    statement: 'International treaties currently impose a one-million-dollar fine for every derelict rocket stage left in orbit.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'PARTIALLY TRUE'],
    correctIndex: 2,
    explanationVi:
      'Đáp án NOT GIVEN. Đoạn văn chỉ mô tả tốc độ và nguy cơ va chạm của rác vũ trụ, không đề cập điều ước hay mức tiền phạt nào.',
  },
  {
    id: 'ird_11',
    categoryId: 'tech_media',
    categoryVi: 'Công nghệ & Truyền thông',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Algorithmic News Feeds',
    passage:
      'Engagement-maximizing ranking algorithms tend to amplify emotionally charged posts regardless of factual verification. As a result, measured investigative reporting often receives lower organic reach than polarizing commentary.',
    statement: 'Ranking systems built solely around user engagement frequently favor sensational posts over verified nuance.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'DISPUTED'],
    correctIndex: 0,
    explanationVi:
      'Đáp án TRUE. "emotionally charged posts regardless of factual verification" đồng nghĩa với bài đăng giật gân vượt qua tin kiểm chứng.',
  },
  {
    id: 'ird_12',
    categoryId: 'tech_media',
    categoryVi: 'Công nghệ & Truyền thông',
    skillType: 'Inference & Paraphrase',
    passageTitle: 'Zero-Trust Cybersecurity Protocols',
    passage:
      'Traditional perimeter firewalls assumed every user inside an office network could be trusted automatically. By contrast, zero-trust architectures continuously verify device encryption and biometric identity prior to granting access to sensitive files.',
    statement: 'How does zero-trust security fundamentally differ from legacy perimeter defense?',
    options: [
      'It requires ongoing identity and device verification rather than assuming internal traffic is safe.',
      'It eliminates encryption entirely to make file transfers faster.',
      'It bans employees from using corporate laptops outside office buildings.',
      'It relies solely on physical security guards at building entrances.',
    ],
    correctIndex: 0,
    explanationVi:
      '"continuously verify... prior to granting access" tương ứng với xác thực liên tục thay vì mặc định tin tưởng mạng nội bộ.',
  },
  {
    id: 'ird_13',
    categoryId: 'society_culture',
    categoryVi: 'Xã hội & Văn hóa',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Reviving Indigenous Languages',
    passage:
      'In New Zealand, community-run preschools known as language nests immerse toddlers exclusively in Maori spoken by fluent elders. Over three decades, this grassroots movement reversed steep generational decline and inspired similar immersion nurseries across Wales and Hawaii.',
    statement: 'The language nest model originated exclusively in Wales before spreading to New Zealand.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'UNSUPPORTED'],
    correctIndex: 1,
    explanationVi:
      'Đáp án FALSE. Mô hình xuất phát ở New Zealand ("In New Zealand...") rồi truyền cảm hứng sang Wales và Hawaii ("inspired similar... across Wales and Hawaii").',
  },
  {
    id: 'ird_14',
    categoryId: 'society_culture',
    categoryVi: 'Xã hội & Văn hóa',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Intergenerational Co-Housing',
    passage:
      'Several Dutch nursing homes offer rent-free studio apartments to university students in exchange for 30 hours monthly of friendly companionship, shared meals, and smartphone tutoring for elderly residents.',
    statement: 'Students participating in the Dutch co-housing program must hold degrees in geriatric medicine.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'IMPLIED'],
    correctIndex: 2,
    explanationVi:
      'Đáp án NOT GIVEN. Bài nói họ là sinh viên đại học giúp trò chuyện, ăn cùng và hướng dẫn dùng điện thoại, không hề nhắc yêu cầu bằng cấp lão khoa.',
  },
  {
    id: 'ird_15',
    categoryId: 'society_culture',
    categoryVi: 'Xã hội & Văn hóa',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Restorative Prison Education',
    passage:
      'Comparative prison statistics show that inmates completing accredited vocational diplomas while incarcerated are roughly 40 percent less likely to reoffend within three years of release than peers lacking educational access.',
    statement: 'Vocational education inside prisons substantially lowers post-release recidivism rates.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'EXAGGERATED'],
    correctIndex: 0,
    explanationVi:
      'Đáp án TRUE. "40 percent less likely to reoffend" đồng nghĩa trực tiếp với "substantially lowers recidivism rates".',
  },
  {
    id: 'ird_16',
    categoryId: 'society_culture',
    categoryVi: 'Xã hội & Văn hóa',
    skillType: 'Inference & Paraphrase',
    passageTitle: 'Adaptive Reuse of Industrial Landmarks',
    passage:
      'Rather than demolishing a century-old riverbank power station, London architects preserved its brick turbine hall as an open public atrium for contemporary sculpture, generating neighborhood vitality without erasing industrial memory.',
    statement: 'What principle best describes "adaptive reuse" as illustrated in the passage?',
    options: [
      'Repurposing historic structures for contemporary civic functions while keeping architectural heritage.',
      'Replacing all heritage brick structures with uniform glass towers.',
      'Restricting historic industrial landmarks exclusively to private collectors.',
      'Rebuilding destroyed monuments in distant suburban parks.',
    ],
    correctIndex: 0,
    explanationVi:
      'Giữ lại sảnh tuabin gạch trăm năm để làm không gian nghệ thuật đương đại chính là giữ di sản kết hợp công năng mới.',
  },
  {
    id: 'ird_17',
    categoryId: 'health_psych',
    categoryVi: 'Y tế & Tâm lý',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Walkable Design & Metabolic Health',
    passage:
      'Epidemiological surveys across 14 cities found that residents living in mixed-use walkable neighborhoods accumulated up to 90 extra minutes of moderate physical activity weekly compared with car-dependent suburban peers.',
    statement: 'Suburban residents in car-dependent areas recorded more weekly walking minutes than inner-city walkers.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'AMBIGUOUS'],
    correctIndex: 1,
    explanationVi:
      'Đáp án FALSE. Cư dân khu phố đi bộ tích lũy nhiều hơn tới 90 phút vận động mỗi tuần so với khu ngoại ô phụ thuộc ô tô.',
  },
  {
    id: 'ird_18',
    categoryId: 'health_psych',
    categoryVi: 'Y tế & Tâm lý',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Circadian Rhythm & Adolescent Sleep',
    passage:
      'Biological studies reveal that puberty shifts melatonin release later by nearly two hours, making early 7:30 a.m. high-school start times misaligned with adolescent circadian rhythms. Districts delaying opening bells saw morning tardiness fall and mood stabilize.',
    statement: 'Delaying high-school start times forced every student to quit after-school sports clubs.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'UNLIKELY'],
    correctIndex: 2,
    explanationVi:
      'Đáp án NOT GIVEN. Đoạn văn chỉ đề cập giảm đi học muộn và ổn định tâm trạng, không nhắc tới câu lạc bộ thể thao sau giờ học.',
  },
  {
    id: 'ird_19',
    categoryId: 'health_psych',
    categoryVi: 'Y tế & Tâm lý',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Drip Irrigation Economics',
    passage:
      'Conventional flood irrigation loses nearly half of diverted river water to evaporation and deep percolation. Subsurface drip tubing supplies droplets straight to crop root zones, cutting water consumption while improving nutrient uptake.',
    statement: 'Subsurface drip irrigation wastes more water through evaporation than traditional flood irrigation.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'CONTRADICTED'],
    correctIndex: 1,
    explanationVi:
      'Đáp án FALSE. Tưới nhỏ giọt ngầm cắt giảm lượng nước tiêu thụ và đưa nước thẳng tới rễ, trái ngược với tưới tràn làm bốc hơi gần một nửa.',
  },
  {
    id: 'ird_20',
    categoryId: 'health_psych',
    categoryVi: 'Y tế & Tâm lý',
    skillType: 'Inference & Paraphrase',
    passageTitle: 'Four-Day Workweek Pilots',
    passage:
      'Across 60 participating British firms trialing a 32-hour week at full pay, revenue held steady while employee burnout fell steeply because staff trimmed redundant meetings and adopted focused morning work blocks.',
    statement: 'How did companies maintain productivity despite working one fewer day?',
    options: [
      'Staff streamlined workflows by cutting unnecessary meetings and concentrating deeply.',
      'Companies secretly reduced hourly base salaries by twenty percent.',
      'Employees worked unpaid twelve-hour weekend shifts instead.',
      'All firms replaced full-time departments with external contractors.',
    ],
    correctIndex: 0,
    explanationVi:
      '"trimmed redundant meetings and adopted focused morning work blocks" giải thích cách giữ vững doanh thu khi làm 4 ngày.',
  },
  {
    id: 'ird_21',
    categoryId: 'econ_gov',
    categoryVi: 'Kinh tế & Chính sách',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Early Childhood Education Returns',
    passage:
      'Nobel economist James Heckman demonstrated that high-quality early childhood preschools yield higher long-term societal returns than late-career subsidies, primarily via stronger adult health, graduation rates, and tax contributions.',
    statement: 'Heckman’s research indicates that investing in early preschool programs delivers measurable long-term economic returns.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'DOUBTFUL'],
    correctIndex: 0,
    explanationVi:
      'Đáp án TRUE. Nghiên cứu chứng minh giáo dục mầm non chất lượng cao mang lại lợi ích xã hội và kinh tế dài hạn rõ rệt.',
  },
  {
    id: 'ird_22',
    categoryId: 'econ_gov',
    categoryVi: 'Kinh tế & Chính sách',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Plastic Bag Levies',
    passage:
      'When Ireland introduced a modest 15-cent charge on single-use checkout bags, supermarket usage plunged by more than 90 percent within months, proving small behavioral price nudges can alter everyday habits swiftly.',
    statement: 'Irish supermarkets were legally forced to give free reusable canvas bags to all shoppers.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'FALSELY STATED'],
    correctIndex: 2,
    explanationVi:
      'Đáp án NOT GIVEN. Bài chỉ nói áp mức phí 15 cent lên túi dùng một lần khiến lượng dùng giảm 90%, không nhắc luật bắt tặng túi vải miễn phí.',
  },
  {
    id: 'ird_23',
    categoryId: 'econ_gov',
    categoryVi: 'Kinh tế & Chính sách',
    skillType: 'TRUE / FALSE / NOT GIVEN',
    passageTitle: 'Managing Heritage Overtourism',
    passage:
      'Unregulated cruise ship arrivals can inundate small coastal towns with day-trippers who crowd narrow alleys yet spend little locally. Limiting daily vessel berths preserves resident livability and boosts overnight boutique hospitality revenue.',
    statement: 'Unlimited daily cruise arrivals maximize overnight hotel income for coastal towns.',
    options: ['TRUE', 'FALSE', 'NOT GIVEN', 'PARTIAL'],
    correctIndex: 1,
    explanationVi:
      'Đáp án FALSE. Khách tàu biển đi trong ngày gây quá tải mà chi tiêu ít; việc GIỚI HẠN tàu cập bến mới giúp tăng doanh thu lưu trú qua đêm.',
  },
  {
    id: 'ird_24',
    categoryId: 'econ_gov',
    categoryVi: 'Kinh tế & Chính sách',
    skillType: 'Inference & Paraphrase',
    passageTitle: 'Right-to-Repair Legislation',
    passage:
      'Gluing smartphone batteries shut and withholding spare diagrams compels consumers to discard repairable gadgets prematurely. Right-to-repair statutes require manufacturers to supply standardized parts and repair manuals for at least seven years.',
    statement: 'What problem are right-to-repair laws primarily designed to counter?',
    options: [
      'Planned obsolescence that turns minor component wear into premature electronic waste.',
      'Excessive durability that prevents electronics factories from innovating.',
      'Consumers repairing appliances safely at certified community workshops.',
      'A shortage of digital marketing campaigns for new smartphones.',
    ],
    correctIndex: 0,
    explanationVi:
      'Việc dán keo pin và giấu sơ đồ sửa chữa khiến đồ còn sửa được bị vứt bỏ sớm — chính là "planned obsolescence" (lỗi thời có tính toán).',
  },
];

export const IELTS_SPEAKING_PROMPTS: IeltsSpeakingPrompt[] = [
  {
    id: 'isp_01',
    categoryId: 'edu_research',
    categoryVi: 'Giáo dục & Nghiên cứu',
    part1Questions: [
      'What subject did you find most intellectually stimulating at school or university?',
      'Do you prefer autonomous self-study or collaborative group projects?',
    ],
    part2Title: 'Describe a skill or academic topic you taught yourself outside formal classes.',
    part2CueBullets: [
      'What the skill or subject was and why it intrigued you',
      'Which resources or methodology you used to master it',
      'What cognitive or practical challenges you encountered along the way',
      'And explain how learning it independently reshaped your confidence',
    ],
    part3Questions: [
      'Should universities prioritize vocational readiness or broad theoretical inquiry?',
      'How has open-access digital media transformed lifelong learning habits?',
    ],
    band8Vocab: ['autonomous learner', 'steep learning curve', 'cognitive agility', 'trial and error'],
    sampleAnswerEn:
      'One skill I taught myself outside formal schooling was interpreting statistical charts accurately for academic writing. Initially, I hit a steep learning curve because I tended to list every single figure rather than spotting overarching trajectories. Through daily practice with open-access economic reports, I gradually learned to synthesize disparities and anomalies concisely. Being an autonomous learner gave me genuine confidence that I can decode unfamiliar technical fields through structured curiosity.',
    sampleAnswerVi:
      'Một kỹ năng tôi tự học ngoài trường lớp là phân tích biểu đồ số liệu cho văn viết học thuật. Ban đầu tôi gặp rào cản lớn vì hay liệt kê từng con số thay vì nhận ra quỹ đạo tổng thể. Nhờ thực hành hằng ngày với báo cáo kinh tế mở, tôi dần tổng hợp được sự chênh lệch và ngoại lệ một cách súc tích. Trở thành người học tự chủ mang lại sự tự tin thực sự để giải mã lĩnh vực mới.',
  },
  {
    id: 'isp_02',
    categoryId: 'edu_research',
    categoryVi: 'Giáo dục & Ngôn ngữ',
    part1Questions: [
      'How do you usually retain newly learned English idioms and collocations?',
      'Are traditional libraries still relevant in the smartphone era?',
    ],
    part2Title: 'Describe a foreign language or cultural nuance that fascinated you.',
    part2CueBullets: [
      'Which language or expression it was and where you encountered it',
      'Why its cultural context differed from your mother tongue',
      'How practicing it improved your communication fluency',
      'And explain why linguistic diversity remains worth preserving',
    ],
    part3Questions: [
      'Why are scores of indigenous dialects becoming extinct worldwide today?',
      'Can translation software ever replicate subtle cultural nuance completely?',
    ],
    band8Vocab: ['cultural nuance', 'linguistic diversity', 'immerse oneself in', 'articulate fluently'],
    sampleAnswerEn:
      'When I immersed myself in British radio documentaries, I realized how understatement shapes polite disagreement in English. Instead of rejecting an idea bluntly, speakers articulate reservations using phrases like "to a certain extent" or "I see where you are coming from." Grasping that subtle nuance dramatically elevated my conversational tact and reminded me why preserving linguistic diversity enriches human empathy.',
    sampleAnswerVi:
      'Khi đắm mình vào phim tài liệu phát thanh Anh, tôi nhận ra lối nói giảm nhẹ định hình cách bất đồng lịch sự trong tiếng Anh. Thay vì bác bỏ thẳng thừng, người nói diễn đạt băn khoăn bằng "ở một mức độ nào đó". Nắm được sắc thái tinh tế ấy giúp nâng tầm sự khéo léo giao tiếp và nhắc tôi lý do đa dạng ngôn ngữ làm giàu sự thấu cảm.',
  },
  {
    id: 'isp_03',
    categoryId: 'env_urban',
    categoryVi: 'Môi trường & Khí hậu',
    part1Questions: [
      'What small eco-friendly habit do you practice consistently in daily life?',
      'Has the seasonal weather in your hometown shifted noticeably over the past decade?',
    ],
    part2Title: 'Describe an environmental initiative or green project in your city or country.',
    part2CueBullets: [
      'What environmental issue the initiative set out to mitigate',
      'How local citizens or authorities implemented the project',
      'What tangible impact it achieved on community well-being',
      'And explain why similar sustainable models should be scaled up',
    ],
    part3Questions: [
      'Should governments subsidize green technologies or penalize high-emission firms first?',
      'To what extent can individual lifestyle choices curb national carbon emissions?',
    ],
    band8Vocab: ['mitigate emissions', 'tangible impact', 'grassroots initiative', 'carbon footprint'],
    sampleAnswerEn:
      'A remarkable initiative I admire is a neighborhood canal restoration project that replaced concrete embankments with lush native wetlands. Years of unchecked runoff had degraded water quality, yet within two seasons of replanting reed beds, birdlife returned and summer street heat noticeably eased. It proved that practical conservation delivers tangible quality-of-life dividends rather than requiring sacrifice.',
    sampleAnswerVi:
      'Một sáng kiến tôi rất ngưỡng mộ là dự án phục hồi kênh rạch địa phương bằng cách thay bờ bê tông bằng thảm thực vật bản địa. Nhiều năm nước thải làm suy giảm chất lượng nước, nhưng chỉ sau hai mùa trồng lau sậy, chim chóc quay lại và cái nóng đường phố giảm rõ rệt. Điều đó chứng minh bảo tồn thực tiễn mang lại lợi ích sống thiết thực.',
  },
  {
    id: 'isp_04',
    categoryId: 'env_urban',
    categoryVi: 'Đô thị hóa & Không gian xanh',
    part1Questions: [
      'Do you enjoy living in a bustling metropolitan center or a quieter coastal town?',
      'What public amenity is most valuable in your current neighborhood?',
    ],
    part2Title: 'Describe a public park or walkable urban street you enjoy visiting.',
    part2CueBullets: [
      'Where this public space is located and how often you go there',
      'What architectural or natural features make it inviting',
      'How diverse residents interact within that space',
      'And explain why accessible green infrastructure matters for modern cities',
    ],
    part3Questions: [
      'How can city planners curb traffic congestion without hurting small street vendors?',
      'Do high-density apartment districts inevitably feel isolating for residents?',
    ],
    band8Vocab: ['walkable amenity', 'alleviate congestion', 'urban vitality', 'resilient design'],
    sampleAnswerEn:
      'Near my home, an old industrial railway corridor was thoughtfully retrofitted into a tree-lined pedestrian and cycling greenway. Every evening, families, joggers, and seniors mingle safely away from exhaust fumes and gridlocked traffic. Accessible amenities like this transform dense cities from stressful concrete jungles into resilient, welcoming communities.',
    sampleAnswerVi:
      'Gần nhà tôi, một hành lang đường sắt cũ đã được cải tạo khéo léo thành tuyến đường xanh cho người đi bộ và xe đạp. Mỗi tối, các gia đình, người chạy bộ và người lớn tuổi gặp gỡ an toàn tách khỏi khói xe và ùn tắc. Tiện ích dễ tiếp cận như vậy biến đô thị đông đúc thành cộng đồng thân thiện.',
  },
  {
    id: 'isp_05',
    categoryId: 'tech_media',
    categoryVi: 'Trí tuệ Nhân tạo & Việc làm',
    part1Questions: [
      'Which digital tool saves you the most time during work or study?',
      'Do you think people rely too heavily on smartphone navigation apps today?',
    ],
    part2Title: 'Describe a piece of modern technology that significantly changed how people work.',
    part2CueBullets: [
      'What the innovation is and how widely adopted it has become',
      'Which tedious tasks it automated or streamlined',
      'What ethical or employment concerns users debate around it',
      'And explain how human creativity remains indispensable alongside it',
    ],
    part3Questions: [
      'Which professions are least vulnerable to full algorithmic automation?',
      'How should education adapt so graduates complement AI tools rather than competing with them?',
    ],
    band8Vocab: ['augment productivity', 'tedious routine', 'indispensable human touch', 'ethical oversight'],
    sampleAnswerEn:
      'Cloud collaboration platforms and AI summarization tools have completely transformed knowledge work over the last five years. By automating tedious transcription and draft formatting, they allow multidisciplinary teams across continents to collaborate asynchronously. Nevertheless, strategic empathy and ethical judgment remain indispensable human strengths that software alone cannot replicate.',
    sampleAnswerVi:
      'Nền tảng cộng tác đám mây và công cụ tóm tắt AI đã thay đổi hoàn toàn công việc tri thức năm năm qua. Bằng cách tự động hóa việc ghi chép tẻ nhạt, chúng giúp nhóm đa ngành cộng tác xuyên lục địa. Tuy nhiên, sự thấu cảm chiến lược và phán đoán đạo đức vẫn là thế mạnh con người không thể thiếu.',
  },
  {
    id: 'isp_06',
    categoryId: 'tech_media',
    categoryVi: 'Truyền thông Số & Quyền riêng tư',
    part1Questions: [
      'Where do you usually verify breaking news before sharing it with friends?',
      'How many hours a day do you spend scrolling short-form videos?',
    ],
    part2Title: 'Describe a time when you noticed misinformation or misleading claims online.',
    part2CueBullets: [
      'What the viral post claimed and which platform carried it',
      'What clues made you scrutinize its credibility',
      'How you cross-checked credible empirical sources',
      'And explain why critical media literacy is vital for digital citizens',
    ],
    part3Questions: [
      'Who bears greater responsibility for curbing online misinformation: platforms or users?',
      'Why do sensational headlines travel faster than balanced investigative reporting?',
    ],
    band8Vocab: ['scrutinize credibility', 'echo chamber', 'erode public trust', 'media literacy'],
    sampleAnswerEn:
      'Last winter, a dramatic video claiming a local bridge had collapsed went viral within minutes on messaging groups. Instead of forwarding it impulsively, I noticed mismatched weather conditions and verified municipal transit feeds, which confirmed traffic was flowing normally. Experiences like that highlight how digital literacy stops panic and protects public trust.',
    sampleAnswerVi:
      'Mùa đông năm ngoái, một video giật gân nói cầu địa phương bị sập lan truyền chóng mặt trong vài phút. Thay vì chia sẻ bốc đồng, tôi nhận thấy thời tiết không khớp và kiểm chứng nguồn giao thông thành phố, xác nhận xe cộ vẫn chạy bình thường. Điều đó cho thấy năng lực truyền thông ngăn hoảng loạn và bảo vệ niềm tin.',
  },
  {
    id: 'isp_07',
    categoryId: 'society_culture',
    categoryVi: 'Di sản Văn hóa & Toàn cầu hóa',
    part1Questions: [
      'Which traditional festival in your country carries the richest cultural heritage?',
      'Do young people today appreciate traditional crafts as much as previous generations?',
    ],
    part2Title: 'Describe a historic landmark or traditional craft museum you visited.',
    part2CueBullets: [
      'Where the site is located and what drew you to visit it',
      'What craftsmanship or architectural heritage stood out most',
      'How curators made the history engaging for modern visitors',
      'And explain why preserving physical landmarks matters in a globalized world',
    ],
    part3Questions: [
      'Does global tourism help preserve indigenous traditions or unintentionally commercialize them?',
      'Should historic buildings be preserved intact or adapted for contemporary public use?',
    ],
    band8Vocab: ['intangible heritage', 'exquisite craftsmanship', 'cultural homogenization', 'adaptive reuse'],
    sampleAnswerEn:
      'Visiting a restored ceramic craft village outside Hanoi left a lasting impression on me. Watchmakers and young designers were collaborating with elderly artisans to turn traditional indigo glazes into contemporary tableware. That creative bridge preserves exquisite craftsmanship while ensuring younger generations can earn a dignified livelihood.',
    sampleAnswerVi:
      'Chuyến thăm một làng gốm phục dựng ngoại ô Hà Nội để lại ấn tượng sâu sắc cho tôi. Các nhà thiết kế trẻ đang hợp tác cùng nghệ nhân cao tuổi biến men chàm truyền thống thành đồ gốm đương đại. Nhịp cầu sáng tạo ấy vừa giữ gìn tay nghề tinh xảo vừa đảm bảo sinh kế xứng đáng cho thế hệ trẻ.',
  },
  {
    id: 'isp_08',
    categoryId: 'society_culture',
    categoryVi: 'Nhân khẩu học & Thế hệ',
    part1Questions: [
      'Do people of different generations socialize often in your community?',
      'What valuable life wisdom have you learned from an older family member?',
    ],
    part2Title: 'Describe an active senior citizen you respect and admire.',
    part2CueBullets: [
      'Who this person is and how you know them',
      'What daily routines keep them mentally and physically resilient',
      'How they stay engaged with younger cohorts',
      'And explain how society benefits when seniors remain active mentors',
    ],
    part3Questions: [
      'What pressures does an aging population place on healthcare and pension systems?',
      'Should mandatory retirement ages be raised or made more flexible?',
    ],
    band8Vocab: ['intergenerational bond', 'seasoned mentor', 'longevity dividend', 'civic engagement'],
    sampleAnswerEn:
      'My retired neighbor, a former civil engineer in his seventies, exemplifies active longevity. Far from feeling isolated, he organizes weekend chess workshops for neighborhood teenagers and tends a rooftop herb garden. Seeing his curiosity proves that aging cohorts represent a deep reservoir of patience and wisdom rather than merely a demographic burden.',
    sampleAnswerVi:
      'Bác hàng xóm nghỉ hưu của tôi, một cựu kỹ sư xây dựng ngoài 70 tuổi, là tấm gương về tuổi thọ năng động. Không hề bị cô lập, bác tổ chức câu lạc bộ cờ vua cuối tuần cho thiếu niên trong khu và chăm vườn thảo mộc sân thượng. Hình ảnh ấy chứng minh thế hệ cao tuổi là kho tàng kiên nhẫn và trí tuệ.',
  },
  {
    id: 'isp_09',
    categoryId: 'health_psych',
    categoryVi: 'Sức khỏe Tinh thần & Thể chất',
    part1Questions: [
      'What physical exercise helps you unwind after an intense week of study?',
      'Do you think urban office jobs make staying active harder nowadays?',
    ],
    part2Title: 'Describe a healthy habit you adopted to alleviate daily stress.',
    part2CueBullets: [
      'What prompted you to adopt this lifestyle change',
      'How you integrated it consistently into a busy schedule',
      'What positive effects you noticed on sleep and concentration',
      'And explain why preventive wellness beats treating burnout later',
    ],
    part3Questions: [
      'Should employers be legally discouraged from sending non-urgent messages after hours?',
      'Why is preventive healthcare often underfunded compared with emergency medicine?',
    ],
    band8Vocab: ['alleviate burnout', 'sedentary lifestyle', 'preventive wellness', 'work-life equilibrium'],
    sampleAnswerEn:
      'Two years ago, prolonged screen fatigue left me exhausted, so I committed to unplugging from notifications after 9 p.m. and swimming three mornings a week. Initially waking early felt demanding, yet within a month endorphin boosts sharpened my morning focus and improved deep sleep dramatically. Preventive routines truly protect emotional resilience before burnout takes hold.',
    sampleAnswerVi:
      'Hai năm trước, mỏi mệt vì màn hình kéo dài khiến tôi kiệt sức, nên tôi quyết tâm ngắt thông báo sau 9 giờ tối và đi bơi ba sáng mỗi tuần. Ban đầu dậy sớm khá khó, nhưng sau một tháng, năng lượng vận động giúp tập trung sắc bén và ngủ sâu hơn hẳn. Thói quen dự phòng bảo vệ sức bật tinh thần trước khi kiệt sức xảy ra.',
  },
  {
    id: 'isp_10',
    categoryId: 'health_psych',
    categoryVi: 'Dinh dưỡng & An ninh Lương thực',
    part1Questions: [
      'Do you prefer cooking whole fresh meals at home or ordering convenient delivery?',
      'Are people in your country becoming more conscientious about nutrition labels?',
    ],
    part2Title: 'Describe a memorable meal made with fresh local ingredients.',
    part2CueBullets: [
      'When and where you enjoyed this meal and who prepared it',
      'What seasonal staple ingredients gave it authentic flavor',
      'How sharing food created warmth among everyone present',
      'And explain why supporting local farmers strengthens food security',
    ],
    part3Questions: [
      'How can governments make nutritious whole foods more affordable than ultra-processed snacks?',
      'Do genetically modified crops pose acceptable solutions to climate-stressed harvests?',
    ],
    band8Vocab: ['nutritious whole foods', 'seasonal produce', 'short supply chain', 'food security'],
    sampleAnswerEn:
      'During a trip to the Mekong Delta, a family hosted us for lunch harvested straight from their orchard and riverside garden. Instead of heavily packaged processed condiments, the crisp herbs and river fish relied purely on fresh aromatics. Meals like that remind us why short agricultural supply chains deliver both superior nutrition and sustainable rural livelihoods.',
    sampleAnswerVi:
      'Trong chuyến đi miền Tây, một gia đình đã đãi chúng tôi bữa trưa hái trực tiếp từ vườn cây ăn trái và bờ sông. Không dùng gia vị công nghiệp đóng gói sẵn, rau thơm giòn và cá sông mang hương vị nguyên bản tuyệt vời. Những bữa ăn ấy nhắc ta lý do chuỗi cung ứng nông sản ngắn mang lại cả dinh dưỡng lẫn sinh kế bền vững.',
  },
  {
    id: 'isp_11',
    categoryId: 'econ_gov',
    categoryVi: 'Kinh tế & Tiêu dùng có Trách nhiệm',
    part1Questions: [
      'Do you usually repair electronic gadgets or upgrade when a newer model launches?',
      'Have you ever noticed misleading eco-friendly claims on product packaging?',
    ],
    part2Title: 'Describe a purchase or item you have repaired and kept for many years.',
    part2CueBullets: [
      'What the item is and how long you have owned it',
      'Why it required repair instead of being discarded',
      'How keeping it saved money and reduced landfill waste',
      'And explain why right-to-repair policies combat throwaway culture',
    ],
    part3Questions: [
      'Why does planned obsolescence persist across modern consumer electronics?',
      'How effectively can consumer boycotts hold multinational corporations accountable?',
    ],
    band8Vocab: ['planned obsolescence', 'throwaway consumerism', 'frugal habit', 'circular durability'],
    sampleAnswerEn:
      'My mechanical wristwatch and commuter bicycle have both lasted nearly eight years because every worn component can be replaced independently. When a gear cable snapped last spring, a local mechanic repaired it in twenty minutes for pennies instead of forcing me to buy a new frame. Designing products for durability is the clearest antidote to wasteful throwaway consumerism.',
    sampleAnswerVi:
      'Chiếc đồng hồ cơ và xe đạp đi làm của tôi đều bền bỉ gần tám năm vì mọi linh kiện hao mòn đều thay thế độc lập được. Khi dây phanh đứt mùa xuân năm ngoái, thợ địa phương sửa trong hai mươi phút rất rẻ thay vì buộc mua xe mới. Thiết kế bền bỉ là liều thuốc giải hiệu quả nhất cho chủ nghĩa tiêu dùng vứt bỏ.',
  },
  {
    id: 'isp_12',
    categoryId: 'econ_gov',
    categoryVi: 'Du lịch Bền vững & Chính sách Công',
    part1Questions: [
      'Do you prefer exploring bustling famous capitals or off-the-beaten-path villages?',
      'How important is reliable airport rail transit when visiting a foreign city?',
    ],
    part2Title: 'Describe a memorable eco-friendly destination or slow-travel journey.',
    part2CueBullets: [
      'Where you traveled and how you reached the destination',
      'How local hosts protected fragile nature against overtourism',
      'What authentic cultural exchange stood out to you',
      'And explain why sustainable tourism policies benefit hosts and visitors alike',
    ],
    part3Questions: [
      'Should famous heritage towns cap daily tourist arrivals via timed entry fees?',
      'How can governments balance economic hospitality revenue with affordable housing for locals?',
    ],
    band8Vocab: ['ecotourism model', 'manage overtourism', 'carrying capacity', 'authentic hospitality'],
    sampleAnswerEn:
      'A train journey up into a northern mountain valley taught me how thoughtful ecotourism works in practice. Local homestays capped group sizes strictly and banned single-use plastic bottles across trekking trails, reinvesting arrival levies into forest conservation. Experiencing authentic hospitality without crowding made the trip far richer while leaving the delicate landscape intact.',
    sampleAnswerVi:
      'Chuyến tàu lên một thung lũng núi phía Bắc giúp tôi hiểu cách du lịch sinh thái vận hành thực tế. Các homestay giới hạn nghiêm ngặt quy mô đoàn và cấm chai nhựa dùng một lần dọc tuyến leo núi, tái đầu tư phí vào bảo tồn rừng. Trải nghiệm hiếu khách chân thực không chen chúc làm chuyến đi sâu sắc hơn mà vẫn giữ nguyên vẹn cảnh quan.',
  },
];
