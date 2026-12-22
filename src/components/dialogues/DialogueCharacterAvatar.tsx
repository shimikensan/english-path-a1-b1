import type { CharacterAvatarPreset } from '../../data/illustratedDialogues';

interface DialogueCharacterAvatarProps {
  preset: CharacterAvatarPreset;
  name: string;
  nameColor: string;
  side: 'left' | 'right';
  isSpeaking?: boolean;
}

function CharacterFaceBase({
  skin = '#FCD7BC',
  blush = '#F9A8A8',
  hairBack,
  hairFront,
  shirt = '#F6C2B5',
  collar,
  accessory,
  smile = 'happy',
}: {
  skin?: string;
  blush?: string;
  hairBack?: React.ReactNode;
  hairFront?: React.ReactNode;
  shirt?: string;
  collar?: React.ReactNode;
  accessory?: React.ReactNode;
  smile?: 'happy' | 'grin' | 'calm';
}) {
  return (
    <g>
      {hairBack}
      {/* Shoulders / outfit */}
      <path d="M18,96 C18,74 34,68 50,68 C66,68 82,74 82,96 Z" fill={shirt} stroke="#5B3A29" strokeWidth="1.6" />
      {collar}
      {/* Neck */}
      <rect x="44" y="60" width="12" height="12" rx="4" fill={skin} stroke="#5B3A29" strokeWidth="1.2" />
      {/* Ears */}
      <circle cx="24" cy="46" r="6" fill={skin} stroke="#5B3A29" strokeWidth="1.4" />
      <circle cx="76" cy="46" r="6" fill={skin} stroke="#5B3A29" strokeWidth="1.4" />
      {/* Head */}
      <ellipse cx="50" cy="44" rx="25" ry="23" fill={skin} stroke="#5B3A29" strokeWidth="1.6" />
      {/* Rosy cheeks */}
      <ellipse cx="34" cy="51" rx="4.8" ry="2.8" fill={blush} opacity="0.65" />
      <ellipse cx="66" cy="51" rx="4.8" ry="2.8" fill={blush} opacity="0.65" />
      {/* Eyes */}
      <g>
        <ellipse cx="39" cy="44" rx="3.4" ry="4" fill="#2D1E17" />
        <circle cx="40.2" cy="42.6" r="1.2" fill="#FFFFFF" />
        <ellipse cx="61" cy="44" rx="3.4" ry="4" fill="#2D1E17" />
        <circle cx="62.2" cy="42.6" r="1.2" fill="#FFFFFF" />
      </g>
      {/* Eyebrows */}
      <path d="M34,37 Q39,34.5 44,36.8" fill="none" stroke="#5B3A29" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M56,36.8 Q61,34.5 66,37" fill="none" stroke="#5B3A29" strokeWidth="1.5" strokeLinecap="round" />
      {/* Mouth */}
      {smile === 'grin' ? (
        <path d="M43,53 Q50,62 57,53 Z" fill="#E86E6E" stroke="#5B3A29" strokeWidth="1.3" />
      ) : smile === 'calm' ? (
        <path d="M44,54 Q50,58.5 56,54" fill="none" stroke="#5B3A29" strokeWidth="1.6" strokeLinecap="round" />
      ) : (
        <path d="M43.5,53.5 Q50,60.5 56.5,53.5" fill="none" stroke="#5B3A29" strokeWidth="1.7" strokeLinecap="round" />
      )}
      {hairFront}
      {accessory}
    </g>
  );
}

function renderPresetArtwork(preset: CharacterAvatarPreset) {
  switch (preset) {
    case 'emma_hat':
      return (
        <CharacterFaceBase
          shirt="#F99F78"
          smile="grin"
          hairBack={
            <>
              <circle cx="24" cy="54" r="11" fill="#6E3B27" />
              <circle cx="76" cy="54" r="11" fill="#6E3B27" />
            </>
          }
          hairFront={
            <path d="M25,38 Q50,24 75,38 Q71,24 50,21 Q29,24 25,38 Z" fill="#6E3B27" />
          }
          collar={
            <path d="M36,70 Q50,82 64,70" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          }
          accessory={
            <g>
              {/* Cute spotted giraffe/sun hat like user reference */}
              <ellipse cx="32" cy="18" rx="6" ry="8" transform="rotate(-22 32 18)" fill="#FBBF24" stroke="#9A5B13" strokeWidth="1.4" />
              <ellipse cx="68" cy="18" rx="6" ry="8" transform="rotate(22 68 18)" fill="#FBBF24" stroke="#9A5B13" strokeWidth="1.4" />
              <path d="M20,31 Q22,12 50,12 Q78,12 80,31 Q50,24 20,31 Z" fill="#FBBF24" stroke="#9A5B13" strokeWidth="1.5" />
              <circle cx="38" cy="20" r="3" fill="#F59E0B" />
              <circle cx="56" cy="18" r="2.6" fill="#F59E0B" />
              <circle cx="66" cy="23" r="2.5" fill="#F59E0B" />
              {/* Peace fingers */}
              <circle cx="22" cy="68" r="5" fill="#FCD7BC" stroke="#5B3A29" strokeWidth="1.2" />
              <circle cx="78" cy="68" r="5" fill="#FCD7BC" stroke="#5B3A29" strokeWidth="1.2" />
            </g>
          }
        />
      );
    case 'mia_cat':
      return (
        <CharacterFaceBase
          shirt="#F8B6C8"
          smile="grin"
          hairBack={
            <>
              <ellipse cx="22" cy="52" rx="9" ry="15" fill="#4A2E20" />
              <ellipse cx="78" cy="52" rx="9" ry="15" fill="#4A2E20" />
              <circle cx="22" cy="64" r="3.5" fill="#F472B6" />
              <circle cx="78" cy="64" r="3.5" fill="#F472B6" />
            </>
          }
          hairFront={
            <path d="M24,38 Q36,24 50,30 Q64,24 76,38 Q74,17 50,16 Q26,17 24,38 Z" fill="#4A2E20" />
          }
          accessory={
            <g transform="translate(56,64)">
              {/* Tiny white cat buddy */}
              <ellipse cx="14" cy="16" rx="11" ry="9" fill="#FFFDF9" stroke="#5B3A29" strokeWidth="1.3" />
              <polygon points="5,10 8,3 12,9" fill="#FFFDF9" stroke="#5B3A29" strokeWidth="1.2" />
              <polygon points="16,9 20,3 23,10" fill="#FFFDF9" stroke="#5B3A29" strokeWidth="1.2" />
              <circle cx="10.5" cy="15" r="1.3" fill="#2D1E17" />
              <circle cx="17.5" cy="15" r="1.3" fill="#2D1E17" />
              <circle cx="14" cy="17.5" r="1.1" fill="#F472B6" />
            </g>
          }
        />
      );
    case 'tom_glasses':
      return (
        <CharacterFaceBase
          shirt="#60A5FA"
          hairFront={
            <path d="M25,38 Q30,15 54,16 Q76,18 75,38 Q62,27 46,30 Q35,28 25,38 Z" fill="#2D221B" />
          }
          collar={<path d="M40,68 L50,80 L60,68" fill="#FFFFFF" stroke="#5B3A29" strokeWidth="1.2" />}
          accessory={
            <g>
              <circle cx="39" cy="44" r="8" fill="none" stroke="#1E3A8A" strokeWidth="2" />
              <circle cx="61" cy="44" r="8" fill="none" stroke="#1E3A8A" strokeWidth="2" />
              <line x1="47" y1="44" x2="53" y2="44" stroke="#1E3A8A" strokeWidth="2" />
            </g>
          }
        />
      );
    case 'anna_bow':
      return (
        <CharacterFaceBase
          shirt="#F4A2B8"
          hairBack={<ellipse cx="50" cy="46" rx="29" ry="26" fill="#7C4327" />}
          hairFront={<path d="M25,39 Q38,24 52,29 Q66,24 75,39 Q71,19 50,18 Q28,19 25,39 Z" fill="#7C4327" />}
          accessory={
            <g transform="translate(62,19) rotate(14)">
              <polygon points="0,6 -9,0 -9,12" fill="#EC4899" stroke="#831843" strokeWidth="1.1" />
              <polygon points="0,6 9,0 9,12" fill="#EC4899" stroke="#831843" strokeWidth="1.1" />
              <circle cx="0" cy="6" r="3.2" fill="#FBCFE8" stroke="#831843" strokeWidth="1.1" />
            </g>
          }
        />
      );
    case 'david_cap':
      return (
        <CharacterFaceBase
          shirt="#34D399"
          smile="calm"
          hairFront={<path d="M25,38 Q50,24 75,38 Q74,21 50,20 Q26,21 25,38 Z" fill="#3B2B22" />}
          accessory={
            <g>
              <path d="M23,31 Q26,11 50,11 Q74,11 77,31 Z" fill="#1D4ED8" stroke="#1E3A8A" strokeWidth="1.4" />
              <path d="M20,31 Q50,27 83,33 Q52,36 20,31 Z" fill="#1E40AF" />
            </g>
          }
        />
      );
    case 'lina_scarf':
      return (
        <CharacterFaceBase
          shirt="#FDBA74"
          hairBack={<rect x="20" y="34" width="60" height="32" rx="18" fill="#5A3321" />}
          hairFront={<path d="M25,39 Q48,22 75,39 Q72,18 50,17 Q28,18 25,39 Z" fill="#5A3321" />}
          accessory={
            <g>
              <rect x="30" y="65" width="40" height="11" rx="5.5" fill="#F43F5E" stroke="#881337" strokeWidth="1.2" />
              <rect x="54" y="72" width="11" height="18" rx="4" fill="#FB7185" stroke="#881337" strokeWidth="1.2" />
            </g>
          }
        />
      );
    case 'kevin_headphones':
      return (
        <CharacterFaceBase
          shirt="#A78BFA"
          hairFront={<path d="M25,38 Q36,16 55,18 Q74,20 75,38 Q59,25 25,38 Z" fill="#2A1F1B" />}
          accessory={
            <g>
              <path d="M22,42 Q22,12 50,12 Q78,12 78,42" fill="none" stroke="#1E293B" strokeWidth="4.5" strokeLinecap="round" />
              <rect x="15" y="38" width="10" height="18" rx="4" fill="#FF6B00" stroke="#1E293B" strokeWidth="1.3" />
              <rect x="75" y="38" width="10" height="18" rx="4" fill="#FF6B00" stroke="#1E293B" strokeWidth="1.3" />
            </g>
          }
        />
      );
    case 'sophie_flower':
      return (
        <CharacterFaceBase
          shirt="#C4B5FD"
          hairBack={<ellipse cx="50" cy="48" rx="30" ry="26" fill="#4A2E20" />}
          hairFront={<path d="M25,39 Q48,25 75,39 Q73,19 50,17 Q27,19 25,39 Z" fill="#4A2E20" />}
          accessory={
            <g transform="translate(27,26)">
              <circle cx="0" cy="-5" r="4" fill="#FDE047" />
              <circle cx="5" cy="0" r="4" fill="#FDE047" />
              <circle cx="0" cy="5" r="4" fill="#FDE047" />
              <circle cx="-5" cy="0" r="4" fill="#FDE047" />
              <circle cx="0" cy="0" r="3" fill="#F97316" />
            </g>
          }
        />
      );
    case 'barista_ben':
      return (
        <CharacterFaceBase
          shirt="#FFFFFF"
          hairFront={<path d="M26,37 Q44,18 68,24 Q76,28 74,38 Q56,26 26,37 Z" fill="#5A3921" />}
          collar={<rect x="31" y="70" width="38" height="26" rx="4" fill="#78350F" stroke="#451A03" strokeWidth="1.3" />}
          accessory={
            <g transform="translate(70,66)">
              <rect x="0" y="6" width="16" height="16" rx="3" fill="#FEF3C7" stroke="#78350F" strokeWidth="1.3" />
              <rect x="-1" y="3" width="18" height="4" rx="1.5" fill="#92400E" />
            </g>
          }
        />
      );
    case 'chef_claire':
      return (
        <CharacterFaceBase
          shirt="#FFF7ED"
          hairBack={<ellipse cx="50" cy="48" rx="28" ry="20" fill="#8B4513" />}
          accessory={
            <g>
              <circle cx="37" cy="17" r="9" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.3" />
              <circle cx="50" cy="13" r="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.3" />
              <circle cx="63" cy="17" r="9" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.3" />
              <rect x="29" y="19" width="42" height="13" rx="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.3" />
            </g>
          }
        />
      );
    case 'doctor_minh':
      return (
        <CharacterFaceBase
          shirt="#FFFFFF"
          smile="calm"
          hairFront={<path d="M25,38 Q34,15 62,17 Q76,20 75,38 Q61,27 25,38 Z" fill="#1F2937" />}
          collar={<path d="M38,68 L50,86 L62,68" fill="#0EA5E9" />}
          accessory={
            <g>
              <path d="M36,68 Q34,84 44,86" fill="none" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M64,68 Q66,84 56,86" fill="none" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="44" cy="86" r="4" fill="#94A3B8" stroke="#334155" strokeWidth="1.3" />
            </g>
          }
        />
      );
    case 'pilot_nam':
      return (
        <CharacterFaceBase
          shirt="#1E3A8A"
          smile="calm"
          collar={
            <>
              <polygon points="44,68 56,68 50,88" fill="#FFFFFF" />
              <polygon points="48,68 52,68 51,86 49,86" fill="#0F172A" />
            </>
          }
          accessory={
            <g>
              <path d="M20,28 Q24,10 50,10 Q76,10 80,28 Z" fill="#0F172A" stroke="#1E293B" strokeWidth="1.2" />
              <rect x="22" y="25" width="56" height="5" rx="2" fill="#1E293B" />
              <path d="M23,29 Q50,35 77,29" fill="none" stroke="#F59E0B" strokeWidth="2" />
              <circle cx="50" cy="19" r="3.5" fill="#FBBF24" />
            </g>
          }
        />
      );
    case 'officer_huy':
      return (
        <CharacterFaceBase
          shirt="#166534"
          smile="calm"
          collar={
            <>
              <polygon points="45,68 55,68 50,85" fill="#ECFDF5" />
              <rect x="49" y="68" width="2" height="15" fill="#14532D" />
            </>
          }
          accessory={
            <g>
              <path d="M21,28 Q25,11 50,11 Q75,11 79,28 Z" fill="#14532D" />
              <rect x="22" y="25" width="56" height="4.5" rx="1.5" fill="#052E16" />
              <circle cx="50" cy="18" r="3.2" fill="#FBBF24" stroke="#B91C1C" strokeWidth="1.2" />
              {/* Earpiece wire */}
              <path d="M22,48 Q18,58 26,69" fill="none" stroke="#0F172A" strokeWidth="1.4" strokeDasharray="2 2" />
            </g>
          }
        />
      );
    case 'business_lan':
      return (
        <CharacterFaceBase
          shirt="#334155"
          smile="calm"
          hairBack={<ellipse cx="50" cy="48" rx="28" ry="23" fill="#291E18" />}
          hairFront={<path d="M25,39 Q46,24 75,39 Q73,19 50,18 Q28,19 25,39 Z" fill="#291E18" />}
          collar={<polygon points="42,68 58,68 50,86" fill="#F8FAFC" />}
        />
      );
    case 'student_bao':
      return (
        <CharacterFaceBase
          shirt="#FBBF24"
          hairFront={<path d="M25,38 Q32,16 54,18 Q74,20 75,38 Q61,27 25,38 Z" fill="#1F1916" />}
          collar={<rect x="34" y="68" width="32" height="28" rx="6" fill="#FFFFFF" opacity="0.28" />}
        />
      );
    case 'traveler_ivy':
    default:
      return (
        <CharacterFaceBase
          shirt="#38BDF8"
          hairBack={<ellipse cx="50" cy="48" rx="28" ry="24" fill="#6D3F26" />}
          hairFront={<path d="M25,39 Q48,24 75,39 Q72,18 50,17 Q28,18 25,39 Z" fill="#6D3F26" />}
          accessory={
            <g>
              <ellipse cx="50" cy="23" rx="33" ry="7" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
              <path d="M27,23 Q30,10 50,10 Q70,10 73,23 Z" fill="#FCD34D" stroke="#B45309" strokeWidth="1.2" />
              <rect x="28" y="19" width="44" height="3.5" rx="1.5" fill="#F43F5E" />
            </g>
          }
        />
      );
  }
}

export function DialogueCharacterAvatar({
  preset,
  name,
  nameColor,
  side,
  isSpeaking = false,
}: DialogueCharacterAvatarProps) {
  return (
    <div className="flex flex-col items-center gap-1 shrink-0 select-none">
      <div
        className={`relative w-16 h-16 sm:w-24 sm:h-24 rounded-full bg-white/85 border-2 flex items-center justify-center shadow-sm transition-transform duration-200 ${
          isSpeaking
            ? 'scale-105 border-[#FF6B00] ring-4 ring-[#FF6B00]/25'
            : 'border-white'
        }`}
      >
        <svg
          viewBox="0 0 100 100"
          className={`w-full h-full rounded-full ${side === 'right' ? '' : ''}`}
          aria-hidden="true"
        >
          {renderPresetArtwork(preset)}
        </svg>
      </div>
      <span
        className="text-[11px] sm:text-xs font-black tracking-wider uppercase drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]"
        style={{ color: nameColor }}
      >
        {name}
      </span>
    </div>
  );
}
