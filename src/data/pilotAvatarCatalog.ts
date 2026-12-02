export interface PilotAvatarPreset {
  id: string;
  nameVi: string;
  roleVi: string;
  url: string;
}

export const PILOT_AVATAR_PRESETS: PilotAvatarPreset[] = [
  {
    id: 'captain',
    nameVi: 'Cơ trưởng Bầu trời',
    roleVi: 'Cơ trưởng hàng không',
    url: '/src/assets/images/pilot_avatar_captain_1796222449258.jpg',
  },
  {
    id: 'female-captain',
    nameVi: 'Nữ Cơ trưởng Tinh anh',
    roleVi: 'Đội bay quốc tế',
    url: '/src/assets/images/pilot_avatar_female_captain_1796222456293.jpg',
  },
  {
    id: 'aviatrix',
    nameVi: 'Nữ Phi công Cổ điển',
    roleVi: 'Kính bay & khăn lụa cam',
    url: '/src/assets/images/pilot_avatar_aviatrix_1796222453120.jpg',
  },
  {
    id: 'jet-ace',
    nameVi: 'Phi công Tiêm kích',
    roleVi: 'Phi đội Viper',
    url: '/src/assets/images/pilot_avatar_jet_ace_1796222452119.jpg',
  },
  {
    id: 'space-cadet',
    nameVi: 'Phi hành gia Tương lai',
    roleVi: 'Tầng bình lưu',
    url: '/src/assets/images/pilot_avatar_space_cadet_1796222454452.jpg',
  },
  {
    id: 'junior-pilot',
    nameVi: 'Cậu bé Phi công',
    roleVi: 'Học viên bầu trời',
    url: '/src/assets/images/pilot_avatar_junior_pilot_1796222456257.jpg',
  },
];

const PILOT_AVATAR_URL_SET = new Set<string>(PILOT_AVATAR_PRESETS.map((item) => item.url));

export function isPilotAvatarPresetUrl(value: unknown): value is string {
  return typeof value === 'string' && PILOT_AVATAR_URL_SET.has(value);
}

export function findPilotAvatarPreset(url?: string): PilotAvatarPreset | undefined {
  if (!url) return undefined;
  return PILOT_AVATAR_PRESETS.find((item) => item.url === url);
}
