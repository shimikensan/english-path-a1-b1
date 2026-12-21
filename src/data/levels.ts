import type { LevelDoc } from '../types';

export const APP_BRAND = {
  fullName: 'Học tiếng anh cùng Cậu bé Pilot',
  shortName: 'Cậu bé Pilot',
  tagline: 'Đường bay tiếng Anh CEFR A1–C1 & Chuyên ngành',
  copyright: 'VanBien@copyright',
} as const;

export const PILOT_RANKS: Record<string, { stage: string; rankVi: string; callsign: string }> = {
  A1: { stage: 'Chặng 1 · Cất cánh', rankVi: 'Học viên Phi công', callsign: 'Cadet' },
  A2: { stage: 'Chặng 2 · Vượt mây', rankVi: 'Cơ phó', callsign: 'First Officer' },
  B1: { stage: 'Chặng 3 · Chinh phục bầu trời', rankVi: 'Cơ trưởng', callsign: 'Captain' },
  B2: { stage: 'Chặng 4 · Bay tầm cao', rankVi: 'Phi công Trưởng tuyến', callsign: 'Senior Captain' },
  C1: { stage: 'Chặng 5 · Làm chủ bầu trời', rankVi: 'Cơ trưởng Huấn luyện', callsign: 'Flight Commander' },
  ESP: { stage: 'Chặng 6 · Nhiệm vụ chuyên ngành', rankVi: 'Phi công Chuyên nhiệm', callsign: 'Mission Specialist' },
  TOEIC: { stage: 'Chặng 7 · Luyện thi TOEIC Quốc tế', rankVi: 'Chuyên gia Thương mại', callsign: 'TOEIC Captain' },
  IELTS: { stage: 'Chặng 8 · Luyện thi IELTS Academic', rankVi: 'Học giả Quốc tế', callsign: 'IELTS Scholar' },
};

export const AUTH_HERO_IMAGE = '/src/assets/images/pilot_boy_auth_hero_1795055571818.jpg';

export const LEVEL_BANNERS: Record<string, string> = {
  A1: '/src/assets/images/pilot_level_a1_runway_1795055570904.jpg',
  A2: '/src/assets/images/pilot_level_a2_clouds_1795055572291.jpg',
  B1: '/src/assets/images/pilot_level_b1_horizon_1795055571975.jpg',
  B2: '/src/assets/images/pilot_level_b2_stratosphere_1795147951664.jpg',
  C1: '/src/assets/images/pilot_level_c1_command_1795147951700.jpg',
  ESP: '/src/assets/images/esp_level_banner_1795136380676.jpg',
  IELTS: '/src/assets/images/ielts_academic_banner_1796542663499.jpg',
};

export const DEFAULT_LEVELS: LevelDoc[] = [
  {
    levelId: 'A1',
    name: 'Level A1 — Beginner',
    subtitle: 'Nền tảng giao tiếp cơ bản hằng ngày',
    description:
      'Làm chủ 10 chủ đề thiết yếu từ chào hỏi, thời gian, gia đình, nghề nghiệp đến mua sắm và địa điểm trong thành phố. Phù hợp người mới bắt đầu hoặc mất gốc.',
    order: 1,
    isPublished: true,
  },
  {
    levelId: 'A2',
    name: 'Level A2 — Elementary',
    subtitle: 'Mở rộng diễn đạt quá khứ, du lịch & công việc',
    description:
      'Phát triển khả năng kể chuyện quá khứ, lên kế hoạch tương lai, so sánh, giao tiếp khi đi du lịch, chăm sóc sức khỏe và trao đổi trong học tập, công sở.',
    order: 2,
    isPublished: true,
  },
  {
    levelId: 'B1',
    name: 'Level B1 — Intermediate',
    subtitle: 'Giao tiếp độc lập, tranh luận & tiếng Anh học thuật – công việc',
    description:
      'Tự tin thảo luận về giao tiếp, môi trường, văn hóa, xã hội, phát triển bản thân, truyền thông và kinh doanh với cấu trúc ngữ pháp trung cấp chuẩn CEFR.',
    order: 3,
    isPublished: true,
  },
  {
    levelId: 'B2',
    name: 'Level B2 — Upper-Intermediate',
    subtitle: 'Lập luận sắc bén, đàm phán chuyên nghiệp & phân tích chuyên sâu',
    description:
      'Nâng tầm diễn đạt học thuật và công việc quốc tế qua 6 chuyên đề: lãnh đạo, công nghệ & AI, báo cáo phân tích, tư duy phản biện, phát triển bền vững và đàm phán cấp cao.',
    order: 4,
    isPublished: true,
  },
  {
    levelId: 'C1',
    name: 'Level C1 — Advanced',
    subtitle: 'Làm chủ sắc thái ngôn ngữ, hùng biện chiến lược & nghiên cứu học thuật',
    description:
      'Dành cho học viên xuất sắc chinh phục trình độ cao cấp: điều hành chiến lược, đạo đức công nghệ, tranh biện học thuật, ngoại giao đa văn hóa, quản trị khủng hoảng và viết luận đỉnh cao.',
    order: 5,
    isPublished: true,
  },
  {
    levelId: 'ESP',
    name: 'Tiếng Anh Chuyên ngành — ESP',
    subtitle: 'Công tác Cảnh vệ · Chế áp vô tuyến & UAV · Kiểm tra an ninh · Kiểm nghiệm thực phẩm',
    description:
      'Chặng chuyên sâu giúp học viên làm chủ 347 thuật ngữ nghiệp vụ/kỹ thuật qua 4 chuyên ngành, 108 mẫu câu điều hành – tác chiến, 58 từ viết tắt chuyên ngành và mô phỏng tình huống thực tế.',
    order: 6,
    isPublished: true,
  },
  {
    levelId: 'TOEIC',
    name: 'Luyện thi Tiếng Anh TOEIC',
    subtitle: '44 chủ đề (1–44) · 616 từ vựng thông dụng · Word Family & Part 5',
    description:
      'Tổng hợp trọn bộ 44 chủ đề với 616 từ vựng TOEIC thông dụng nhất (từ Hợp đồng, Tiếp thị, Công nghệ, Nhân sự, Tài chính, Du lịch đến Y tế & Giao thông), tích lũy Ngọc kiến thức ở mọi hoạt động.',
    order: 7,
    isPublished: true,
  },
  {
    levelId: 'IELTS',
    name: 'Luyện thi Tiếng Anh IELTS Academic',
    subtitle: '24 chủ đề Band 7.0–8.5 · 288 từ học thuật · Reading TFNG, Writing Upgrade & Speaking Part 1–3',
    description:
      'Chinh phục 4 kỹ năng IELTS qua 24 chuyên đề học thuật (Giáo dục, Môi trường, AI, Văn hóa, Y tế, Kinh tế), luyện đọc True/False/Not Given, nâng cấp câu Writing Band 8.0+ và mô phỏng Speaking bấm giờ.',
    order: 8,
    isPublished: true,
  },
];
