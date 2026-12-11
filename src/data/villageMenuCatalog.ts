import type { AppRoute } from '../types';

export type VillageBuildingStyle =
  | 'hangar'
  | 'ai_cottage'
  | 'clubhouse'
  | 'workshop'
  | 'guild_manor'
  | 'academy_toeic'
  | 'academy_ielts'
  | 'training_bell'
  | 'clock_tower'
  | 'alpine_chalet'
  | 'gazebo_podium'
  | 'game_shop'
  | 'farm_windmill'
  | 'story_cottage'
  | 'reading_cafe'
  | 'post_office'
  | 'eden_greenhouse'
  | 'roadmap_lodge'
  | 'bookshop'
  | 'ipa_shop'
  | 'patterns_cottage'
  | 'saved_cottage'
  | 'train_station'
  | 'welcome_hall';

export type VillageZoneId = 'overview' | 'airfield' | 'academy' | 'plaza' | 'countryside';

export interface VillageBuildingSpec {
  id: string;
  route: AppRoute;
  label: string;
  subtitle: string;
  style: VillageBuildingStyle;
  zone: Exclude<VillageZoneId, 'overview'>;
  x: number;
  z: number;
  rotY: number;
  scale?: number;
  roofColor: number;
  wallColor: number;
  accentColor: number;
  /** Label vertical lift above building ground pivot */
  labelHeight: number;
  /** Whether building has warm smoking chimney */
  hasChimney?: boolean;
}

export interface VillageCameraPreset {
  id: VillageZoneId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

/**
 * Winding stream centerline X as a function of Z (-42 back north -> +38 front south).
 * Curves gracefully from upper-center behind the Leaderboard Gazebo, winds past
 * "Học qua truyện", and exits through the lower-left bridge near "Phi công 3D" & "Từ vựng".
 */
export function getVillageStreamCenterX(z: number): number {
  const t = (z + 32) / 64; // 0 at north, 1 at south
  return (
    4.5 -
    t * 32.0 +
    Math.sin(z * 0.105 + 0.6) * 4.4 +
    Math.cos(z * 0.055) * 2.2
  );
}

export function getVillageStreamHalfWidth(z: number): number {
  return 2.45 + Math.sin(z * 0.14) * 0.35;
}

/**
 * Continuous sculpted terrain elevation across the pastoral village & surrounding hills.
 * - Gentle valley carve along the winding stream (below water level y = -0.35)
 * - Flat terraced plateau across the core village streets so buildings sit flush
 * - Elevated alpine ridge in the northeast (+x, -z) for "Leo Núi 3D (2P)"
 * - Rolling pastoral hills on the northwest and far outer perimeter
 */
export function getVillageGroundY(x: number, z: number): number {
  let y = 0;

  // Northeast alpine mountain slope for Leo Núi 3D (2P) around (x: 24, z: -20)
  const dxMountain = x - 24.5;
  const dzMountain = z + 21.5;
  const distMountain = Math.hypot(dxMountain * 0.85, dzMountain * 0.95);
  if (distMountain < 19) {
    const t = Math.max(0, 1 - distMountain / 19);
    y += t * t * (3 - 2 * t) * 4.6;
  }

  // Far alpine peaks behind northeast
  const dxPeak = x - 33;
  const dzPeak = z + 33;
  const distPeak = Math.hypot(dxPeak * 0.72, dzPeak * 0.82);
  if (distPeak < 28) {
    const t = Math.max(0, 1 - distPeak / 28);
    y += t * t * (3 - 2 * t) * 10.5;
  }

  // Gentle rolling pastoral hills in far northwest (-x, -z)
  const dxNw = x + 31;
  const dzNw = z + 26;
  const distNw = Math.hypot(dxNw * 0.75, dzNw * 0.85);
  if (distNw < 24) {
    const t = Math.max(0, 1 - distNw / 24);
    y += t * t * (3 - 2 * t) * 3.8;
  }

  // Subtle north horizon ridge behind TOEIC/IELTS academy
  if (z < -26) {
    const ridge = Math.min(1, (-26 - z) / 28);
    y += ridge * ridge * 3.2 + Math.sin(x * 0.11) * ridge * 1.1;
  }

  // Gentle perimeter undulations outside village core
  const radial = Math.hypot(x / 36, z / 28);
  if (radial > 1.05) {
    const rim = Math.min(1, (radial - 1.05) / 0.9);
    y += rim * rim * (1.8 + Math.sin(x * 0.14 + z * 0.12) * 0.9);
  }

  // Carve winding stream riverbed smoothly
  const streamCx = getVillageStreamCenterX(z);
  const streamHw = getVillageStreamHalfWidth(z);
  const distStream = Math.abs(x - streamCx);
  if (distStream < streamHw + 2.4 && z > -26 && z < 36) {
    const bankT = Math.max(0, 1 - distStream / (streamHw + 2.4));
    const smoothBank = bankT * bankT * (3 - 2 * bankT);
    // Flatten slightly near bridges while keeping stream bed deep
    y = y * (1 - smoothBank * 0.75) - smoothBank * 1.25;
  }

  return y;
}

export const VILLAGE_WATER_LEVEL_Y = -0.42;

/**
 * All 24 storybook landmarks arranged faithfully after the village reference map.
 * Coordinate system: -X = West (Left), +X = East (Right), -Z = North (Back), +Z = South (Front)
 */
export const VILLAGE_BUILDINGS: VillageBuildingSpec[] = [
  // --- WEST / AIRFIELD DISTRICT ---
  {
    id: 'pilot-hangar',
    route: 'pilot-hangar',
    label: 'Phi công 3D',
    subtitle: 'Hangar trang bị phi công 3D & kho Ngọc',
    style: 'hangar',
    zone: 'airfield',
    x: -24.5,
    z: -4.2,
    rotY: 0.34,
    scale: 1.08,
    roofColor: 0x9b5a3c,
    wallColor: 0xe6d3b3,
    accentColor: 0xd97706,
    labelHeight: 5.0,
    hasChimney: false,
  },
  {
    id: 'ai-tutor',
    route: 'ai-tutor',
    label: 'Nhắn tin AI',
    subtitle: 'Trò chuyện & sửa lỗi tiếng Anh cùng AI',
    style: 'ai_cottage',
    zone: 'airfield',
    x: -17.5,
    z: -6.8,
    rotY: 0.18,
    roofColor: 0x5c6f7e,
    wallColor: 0xe8d9be,
    accentColor: 0xf59e0b,
    labelHeight: 4.8,
    hasChimney: true,
  },
  {
    id: 'english-club',
    route: 'english-club',
    label: 'Câu lạc bộ 3D',
    subtitle: 'Phòng giao lưu hội thoại cộng đồng 3D',
    style: 'clubhouse',
    zone: 'airfield',
    x: -11.5,
    z: -11.8,
    rotY: 0.22,
    roofColor: 0xb86647,
    wallColor: 0xebd9b8,
    accentColor: 0x5f8f54,
    labelHeight: 5.2,
    hasChimney: true,
  },
  {
    id: 'specialized',
    route: 'specialized',
    label: 'Chuyên ngành',
    subtitle: 'Tiếng Anh chuyên ngành kỹ thuật & nghề nghiệp',
    style: 'workshop',
    zone: 'airfield',
    x: -5.4,
    z: -13.2,
    rotY: 0.1,
    roofColor: 0x556470,
    wallColor: 0xdfd0b2,
    accentColor: 0x7c5335,
    labelHeight: 5.1,
    hasChimney: true,
  },
  {
    id: 'private-clubs',
    route: 'private-clubs',
    label: 'Club riêng',
    subtitle: 'Nhóm học riêng tư & vinh danh Exp tuần/tháng',
    style: 'guild_manor',
    zone: 'airfield',
    x: -23.0,
    z: -16.2,
    rotY: 0.35,
    roofColor: 0xc26e46,
    wallColor: 0xf0e1c4,
    accentColor: 0xd97706,
    labelHeight: 4.9,
    hasChimney: true,
  },

  // --- NORTH / ACADEMY HILL ---
  {
    id: 'toeic',
    route: 'toeic',
    label: 'Tiếng Anh TOEIC',
    subtitle: 'Luyện đề & từ vựng chuẩn TOEIC',
    style: 'academy_toeic',
    zone: 'academy',
    x: -1.8,
    z: -21.2,
    rotY: 0.08,
    scale: 1.08,
    roofColor: 0x627380,
    wallColor: 0xe6d7bc,
    accentColor: 0xd95f43,
    labelHeight: 6.2,
    hasChimney: true,
  },
  {
    id: 'ielts',
    route: 'ielts',
    label: 'Tiếng Anh IELTS',
    subtitle: 'Học thuật chuyên sâu IELTS Academic',
    style: 'academy_ielts',
    zone: 'academy',
    x: 4.2,
    z: -21.6,
    rotY: -0.04,
    scale: 1.08,
    roofColor: 0x5b6c7a,
    wallColor: 0xe4d5ba,
    accentColor: 0x3b82f6,
    labelHeight: 6.2,
    hasChimney: true,
  },
  {
    id: 'practice',
    route: 'practice',
    label: 'Luyện tập',
    subtitle: 'Thực hành nghe, nói, ghép câu tương tác',
    style: 'training_bell',
    zone: 'academy',
    x: 10.6,
    z: -19.8,
    rotY: -0.14,
    roofColor: 0x996144,
    wallColor: 0xe9d8ba,
    accentColor: 0xd49b38,
    labelHeight: 5.4,
    hasChimney: true,
  },
  {
    id: 'quizzes',
    route: 'quizzes',
    label: 'Kiểm tra',
    subtitle: 'Tháp đồng hồ thi trắc nghiệm nhận Ngọc & Exp',
    style: 'clock_tower',
    zone: 'academy',
    x: 16.0,
    z: -18.8,
    rotY: -0.22,
    roofColor: 0xb95f3c,
    wallColor: 0xe7d6b7,
    accentColor: 0xf59e0b,
    labelHeight: 7.5,
    hasChimney: false,
  },
  {
    id: 'mountain-climb',
    route: 'mountain-climb',
    label: 'Leo Núi 3D (2P)',
    subtitle: 'Chinh phục đỉnh núi 2 người cùng đồng đội',
    style: 'alpine_chalet',
    zone: 'academy',
    x: 24.4,
    z: -19.4,
    rotY: -0.35,
    scale: 1.06,
    roofColor: 0x6f5542,
    wallColor: 0xead8b9,
    accentColor: 0x38bdf8,
    labelHeight: 6.2,
    hasChimney: true,
  },

  // --- CENTER PLAZA & STREAM ---
  {
    id: 'leaderboard',
    route: 'leaderboard',
    label: 'Bảng xếp hạng',
    subtitle: 'Vinh danh phi công dẫn đầu toàn hệ thống',
    style: 'gazebo_podium',
    zone: 'plaza',
    x: 6.6,
    z: -8.6,
    rotY: 0,
    scale: 1.06,
    roofColor: 0xb85a3a,
    wallColor: 0xf5ebd6,
    accentColor: 0xf59e0b,
    labelHeight: 5.3,
    hasChimney: false,
  },
  {
    id: 'stories',
    route: 'stories',
    label: 'Học qua truyện',
    subtitle: 'Đọc truyện song ngữ cổ tích bên bờ suối',
    style: 'story_cottage',
    zone: 'plaza',
    x: -1.4,
    z: -2.4,
    rotY: 0.16,
    roofColor: 0x6f8746,
    wallColor: 0xe9dab9,
    accentColor: 0x4f772d,
    labelHeight: 4.8,
    hasChimney: true,
  },
  {
    id: 'reading',
    route: 'reading',
    label: 'Bài viết cuộc sống',
    subtitle: 'Quán cà phê thẻ lật đọc hiểu song ngữ',
    style: 'reading_cafe',
    zone: 'plaza',
    x: 4.8,
    z: 2.2,
    rotY: -0.14,
    roofColor: 0x627380,
    wallColor: 0xefe3cb,
    accentColor: 0xc8553d,
    labelHeight: 5.2,
    hasChimney: true,
  },
  {
    id: 'feedback',
    route: 'feedback',
    label: 'Góp ý cải thiện',
    subtitle: 'Bưu điện gửi góp ý nâng cấp ứng dụng',
    style: 'post_office',
    zone: 'plaza',
    x: 11.8,
    z: 4.4,
    rotY: -0.26,
    roofColor: 0x60707c,
    wallColor: 0xeee0be,
    accentColor: 0xc63c32,
    labelHeight: 4.7,
    hasChimney: true,
  },

  // --- EAST / COUNTRYSIDE & GARDEN ---
  {
    id: 'games',
    route: 'games',
    label: 'Game từ vựng',
    subtitle: 'Trò chơi rèn phản xạ từ vựng vui nhộn',
    style: 'game_shop',
    zone: 'countryside',
    x: 15.2,
    z: -7.4,
    rotY: -0.24,
    roofColor: 0xd67465,
    wallColor: 0xf7e4b8,
    accentColor: 0x4fb3a2,
    labelHeight: 5.0,
    hasChimney: true,
  },
  {
    id: 'sunflower-farm',
    route: 'sunflower-farm',
    label: 'Nông trại vui vẻ',
    subtitle: 'Trồng hoa hướng dương 3D & thu hoạch Ngọc',
    style: 'farm_windmill',
    zone: 'countryside',
    x: 24.4,
    z: -4.2,
    rotY: -0.34,
    scale: 1.05,
    roofColor: 0xa4623d,
    wallColor: 0xecdcb9,
    accentColor: 0x7c9a3d,
    labelHeight: 5.4,
    hasChimney: false,
  },
  {
    id: 'eden-garden',
    route: 'eden-garden',
    label: 'Vườn địa đàng',
    subtitle: 'Khu vườn nhà kính 3D lãng mạn cho cặp đôi',
    style: 'eden_greenhouse',
    zone: 'countryside',
    x: 22.8,
    z: 10.6,
    rotY: -0.32,
    scale: 1.08,
    roofColor: 0xb96845,
    wallColor: 0xf2e6cc,
    accentColor: 0x67b7a8,
    labelHeight: 5.6,
    hasChimney: true,
  },

  // --- SOUTH / STUDY STREET & STATION ---
  {
    id: 'roadmap',
    route: 'roadmap',
    label: 'Lộ trình học',
    subtitle: 'Bản đồ hành trình chinh phục CEFR A1–C1',
    style: 'roadmap_lodge',
    zone: 'airfield',
    x: -23.0,
    z: 12.6,
    rotY: 0.34,
    roofColor: 0x876246,
    wallColor: 0xe6d4b3,
    accentColor: 0x6d9346,
    labelHeight: 4.8,
    hasChimney: true,
  },
  {
    id: 'vocabulary',
    route: 'vocabulary',
    label: 'Từ vựng',
    subtitle: 'Hiệu sách kho từ vựng thông minh có phát âm',
    style: 'bookshop',
    zone: 'plaza',
    x: -16.8,
    z: 8.6,
    rotY: 0.25,
    roofColor: 0x627380,
    wallColor: 0xeadbc0,
    accentColor: 0xc95a3d,
    labelHeight: 5.0,
    hasChimney: true,
  },
  {
    id: 'ipa-chart',
    route: 'ipa-chart',
    label: 'Bảng phiên âm IPA',
    subtitle: '44 âm chuẩn quốc tế cùng ví dụ phát âm',
    style: 'ipa_shop',
    zone: 'plaza',
    x: -11.4,
    z: 6.2,
    rotY: 0.2,
    roofColor: 0xc27651,
    wallColor: 0xefe1c6,
    accentColor: 0x5c7c8a,
    labelHeight: 5.0,
    hasChimney: true,
  },
  {
    id: 'patterns',
    route: 'patterns',
    label: 'Mẫu câu',
    subtitle: 'Kho mẫu câu & hội thoại giao tiếp thực tế',
    style: 'patterns_cottage',
    zone: 'plaza',
    x: -6.4,
    z: 3.6,
    rotY: 0.16,
    roofColor: 0xb66242,
    wallColor: 0xe9d8ba,
    accentColor: 0x7a9652,
    labelHeight: 4.9,
    hasChimney: true,
  },
  {
    id: 'saved',
    route: 'saved',
    label: 'Từ đã lưu',
    subtitle: 'Kho lưu trữ từ vựng quan trọng để ôn tập',
    style: 'saved_cottage',
    zone: 'plaza',
    x: -9.8,
    z: 16.0,
    rotY: 0.22,
    roofColor: 0xb96844,
    wallColor: 0xead9b9,
    accentColor: 0xd49b38,
    labelHeight: 4.7,
    hasChimney: true,
  },
  {
    id: 'progress',
    route: 'progress',
    label: 'Tiến độ học tập',
    subtitle: 'Nhà ga theo dõi lịch sử học & biểu đồ Exp',
    style: 'train_station',
    zone: 'plaza',
    x: -2.2,
    z: 13.8,
    rotY: 0.14,
    scale: 1.04,
    roofColor: 0x5e6e7a,
    wallColor: 0xebd9b8,
    accentColor: 0x7c5838,
    labelHeight: 4.9,
    hasChimney: false,
  },
  {
    id: 'account',
    route: 'account',
    label: 'Tài khoản cá nhân',
    subtitle: 'Cài đặt hồ sơ, mục tiêu ngày & danh hiệu',
    style: 'welcome_hall',
    zone: 'plaza',
    x: 6.2,
    z: 17.6,
    rotY: -0.14,
    scale: 1.05,
    roofColor: 0xb76342,
    wallColor: 0xf1e2c4,
    accentColor: 0xd97706,
    labelHeight: 5.0,
    hasChimney: true,
  },
];

export const VILLAGE_CAMERA_PRESETS: VillageCameraPreset[] = [
  {
    id: 'overview',
    label: 'Toàn cảnh',
    position: [0.5, 31.5, 44.5],
    target: [0.5, 0.8, -2.0],
  },
  {
    id: 'airfield',
    label: 'Cảng bay',
    position: [-26.0, 17.5, 16.5],
    target: [-17.5, 1.2, -7.5],
  },
  {
    id: 'academy',
    label: 'Học viện',
    position: [8.5, 20.5, 4.5],
    target: [9.5, 2.2, -19.5],
  },
  {
    id: 'plaza',
    label: 'Quảng trường',
    position: [-2.5, 18.5, 29.0],
    target: [-1.0, 1.0, 5.0],
  },
  {
    id: 'countryside',
    label: 'Nông trại & Vườn',
    position: [31.5, 18.5, 22.0],
    target: [19.5, 1.2, 1.5],
  },
];
