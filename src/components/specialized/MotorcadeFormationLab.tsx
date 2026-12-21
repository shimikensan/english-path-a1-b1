import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Gauge,
  Navigation,
  Pause,
  Play,
  Radio,
  Ruler,
  Shield,
  ShieldAlert,
  Square,
  Volume2,
} from 'lucide-react';
import {
  EMERGENCY_RADIO_COMMANDS,
  ESCORT_MANEUVERS,
  FORMATION_SPACING_GUIDES,
  MOTORCADE_FORMATIONS,
  UNIT_VOCABULARY,
  type EmergencyRadioCommand,
  type EscortManeuverItem,
  type MotorcadeFormationId,
  type MotorcadeUnitKind,
  type MotorcadeUnitNode,
  type RadioCommandCategory,
} from '../../data';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../../utils/speech';

interface MotorcadeFormationLabProps {
  accent: SpeechAccent;
  onOpenLesson?: (lessonId: string) => void;
}

type LabMode = 'diagrams' | 'maneuvers' | 'commands';
type CommandFilter = 'all' | RadioCommandCategory;

interface UnitVisualStyle {
  bodyFill: string;
  bodyStroke: string;
  windshield: string;
  badgeText: string;
  labelVi: string;
  swatchClass: string;
}

const EXPLORED_STORAGE_KEY = 'pilot_motorcade_explored_v1';

const UNIT_STYLES: Record<MotorcadeUnitKind, UnitVisualStyle> = {
  vip: {
    bodyFill: '#F59E0B',
    bodyStroke: '#FEF3C7',
    windshield: '#78350F',
    badgeText: '#1E293B',
    labelVi: 'Xe yếu nhân (VIP)',
    swatchClass: 'bg-amber-500 border-amber-200',
  },
  ewv: {
    bodyFill: '#0EA5E9',
    bodyStroke: '#E0F2FE',
    windshield: '#0C4A6E',
    badgeText: '#FFFFFF',
    labelVi: 'Xe chế áp điện tử (EWV)',
    swatchClass: 'bg-sky-500 border-sky-200',
  },
  cat: {
    bodyFill: '#E11D48',
    bodyStroke: '#FFE4E6',
    windshield: '#881337',
    badgeText: '#FFFFFF',
    labelVi: 'Xe phản công / khóa làn',
    swatchClass: 'bg-rose-600 border-rose-200',
  },
  lead: {
    bodyFill: '#4F46E5',
    bodyStroke: '#E0E7FF',
    windshield: '#1E1B4B',
    badgeText: '#FFFFFF',
    labelVi: 'Xe dẫn đoàn (Lead)',
    swatchClass: 'bg-indigo-600 border-indigo-200',
  },
  pilot: {
    bodyFill: '#2563EB',
    bodyStroke: '#DBEAFE',
    windshield: '#1E3A8A',
    badgeText: '#FFFFFF',
    labelVi: 'Xe mở đường (Pilot)',
    swatchClass: 'bg-blue-600 border-blue-200',
  },
  follow: {
    bodyFill: '#EA580C',
    bodyStroke: '#FFEDD5',
    windshield: '#7C2D12',
    badgeText: '#FFFFFF',
    labelVi: 'Xe cận vệ bám sát',
    swatchClass: 'bg-orange-600 border-orange-200',
  },
  tail: {
    bodyFill: '#475569',
    bodyStroke: '#E2E8F0',
    windshield: '#0F172A',
    badgeText: '#FFFFFF',
    labelVi: 'Xe khóa đuôi (Tail)',
    swatchClass: 'bg-slate-600 border-slate-300',
  },
  medical: {
    bodyFill: '#10B981',
    bodyStroke: '#D1FAE5',
    windshield: '#064E3B',
    badgeText: '#FFFFFF',
    labelVi: 'Xe cứu thương (Med)',
    swatchClass: 'bg-emerald-500 border-emerald-200',
  },
  motorcycle: {
    bodyFill: '#38BDF8',
    bodyStroke: '#F0F9FF',
    windshield: '#0F172A',
    badgeText: '#FFFFFF',
    labelVi: 'Mô tô dẫn đường',
    swatchClass: 'bg-sky-400 border-sky-100',
  },
};

const LEGEND_KINDS: MotorcadeUnitKind[] = [
  'vip',
  'lead',
  'ewv',
  'follow',
  'cat',
  'motorcycle',
  'medical',
  'tail',
];

const COMMAND_FILTERS: { id: CommandFilter; labelVi: string }[] = [
  { id: 'all', labelVi: 'Tất cả (12)' },
  { id: 'spacing', labelVi: 'Khởi hành & Cự ly (3)' },
  { id: 'hazard', labelVi: 'Cảnh báo cản trở (3)' },
  { id: 'reroute', labelVi: 'Chuyển tuyến / Đội hình (3)' },
  { id: 'emergency', labelVi: 'Báo động khẩn (3)' },
];

const POS_LABEL_MAP: Record<string, string> = {
  noun: 'n.',
  verb: 'v.',
  adj: 'adj.',
  phrase: 'cụm từ',
};

function loadExploredIds(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(EXPLORED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, boolean>;
  } catch {
    return {};
  }
}

function saveExploredIds(map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(EXPLORED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function urgencyMeta(urgency: EmergencyRadioCommand['urgency']) {
  if (urgency === 'critical') {
    return {
      label: 'KHẨN CẤP',
      borderClass: 'border-rose-500/45 dark:border-rose-500/50',
      badgeClass: 'bg-rose-600 text-white',
      accentText: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (urgency === 'caution') {
    return {
      label: 'CẢNH BÁO',
      borderClass: 'border-amber-500/45 dark:border-amber-500/50',
      badgeClass: 'bg-amber-500 text-slate-950',
      accentText: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    label: 'ĐIỀU PHỐI',
    borderClass: 'border-slate-200 dark:border-slate-800',
    badgeClass: 'bg-sky-600 text-white',
    accentText: 'text-sky-700 dark:text-sky-400',
  };
}

function getDefaultUnitId(formationId: MotorcadeFormationId): string {
  const f = MOTORCADE_FORMATIONS.find((item) => item.id === formationId) ?? MOTORCADE_FORMATIONS[0];
  const vip = f.units.find((u) => u.kind === 'vip');
  return vip?.id ?? f.units[0]?.id ?? '';
}

function UnitSilhouette({
  unit,
  isSelected,
  isExplored,
  showEnglishLabel,
  isPaused,
  onSelect,
  onHover,
}: {
  unit: MotorcadeUnitNode;
  isSelected: boolean;
  isExplored: boolean;
  showEnglishLabel: boolean;
  isPaused: boolean;
  onSelect: (id: string) => void;
  onHover: (unit: MotorcadeUnitNode | null) => void;
}) {
  const style = UNIT_STYLES[unit.kind];
  const isMoto = unit.kind === 'motorcycle';
  const isVip = unit.kind === 'vip';
  const isEwv = unit.kind === 'ewv';
  const isMed = unit.kind === 'medical';
  const isLeadOrTail = unit.kind === 'lead' || unit.kind === 'pilot' || unit.kind === 'tail';
  const angle = unit.angle ?? 0;

  // Dimensions (facing UP = -Y)
  const w = isMoto ? 16 : isVip ? 34 : 29;
  const h = isMoto ? 34 : isVip ? 56 : 48;
  const labelText = showEnglishLabel ? unit.callsign : '?';
  const pausedClass = isPaused ? 'mc-paused' : '';

  return (
    <g
      transform={`translate(${unit.x}, ${unit.y}) rotate(${angle})`}
      onClick={() => onSelect(unit.id)}
      onMouseEnter={() => onHover(unit)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(unit)}
      onBlur={() => onHover(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(unit.id);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${unit.callsign}: ${unit.nameEn} (${unit.nameVi})`}
      className="cursor-pointer outline-none group"
    >
      {/* Active selection halo */}
      {isSelected && (
        <ellipse
          cx={0}
          cy={0}
          rx={isMoto ? 22 : w * 0.88}
          ry={isMoto ? 28 : h * 0.72}
          fill="rgba(255, 107, 0, 0.24)"
          stroke="#FF8524"
          strokeWidth={2.2}
          strokeDasharray="4 3"
          className={`mc-selected-halo ${pausedClass}`}
        />
      )}

      {/* Subtle hover ring */}
      <ellipse
        cx={0}
        cy={0}
        rx={isMoto ? 19 : w * 0.8}
        ry={isMoto ? 25 : h * 0.67}
        fill="transparent"
        stroke={isSelected ? 'transparent' : 'rgba(255,255,255,0.38)'}
        strokeWidth={1.3}
        className="opacity-0 group-hover:opacity-100 transition-opacity"
      />

      {/* EWV animated wireless protection dome rings */}
      {isEwv && (
        <>
          <circle
            cx={0}
            cy={0}
            r={34}
            fill="rgba(14, 165, 233, 0.1)"
            stroke="rgba(56, 189, 248, 0.55)"
            strokeWidth={1.2}
            className={`mc-radar-ring ${pausedClass}`}
          />
          <circle
            cx={0}
            cy={0}
            r={34}
            fill="none"
            stroke="rgba(56, 189, 248, 0.4)"
            strokeWidth={1}
            className={`mc-radar-ring-delay ${pausedClass}`}
          />
        </>
      )}

      {/* Ground contact shadow for depth */}
      {!isMoto ? (
        <rect
          x={-w / 2 + 2.5}
          y={-h / 2 + 3.5}
          width={w}
          height={h}
          rx={isVip ? 7 : 6}
          fill="rgba(0, 0, 0, 0.42)"
        />
      ) : (
        <rect x={-3} y={-h / 2 + 2.5} width={8} height={h} rx={4} fill="rgba(0,0,0,0.42)" />
      )}

      {/* Headlight cones */}
      {!isMoto && (
        <>
          <polygon
            points={`${-w * 0.34},${-h / 2} ${-w * 0.58},${-h / 2 - 16} ${-w * 0.08},${-h / 2 - 16}`}
            fill="rgba(254, 240, 138, 0.16)"
          />
          <polygon
            points={`${w * 0.08},${-h / 2 - 16} ${w * 0.58},${-h / 2 - 16} ${w * 0.34},${-h / 2}`}
            fill="rgba(254, 240, 138, 0.16)"
          />
        </>
      )}

      {isMoto ? (
        <>
          {/* Outrider bike body */}
          <rect
            x={-4}
            y={-h / 2}
            width={8}
            height={h}
            rx={4}
            fill="#0F172A"
            stroke={style.bodyStroke}
            strokeWidth={1.2}
          />
          {/* Fairing shield */}
          <path d="M-7,-6 Q0,-15 7,-6 L5,4 L-5,4 Z" fill={style.bodyFill} stroke={style.bodyStroke} strokeWidth={1} />
          {/* Rider shoulders & helmet */}
          <ellipse cx={0} cy={6} rx={7.5} ry={5} fill="#1E293B" stroke="#E2E8F0" strokeWidth={0.9} />
          <circle cx={0} cy={4} r={4.2} fill="#F8FAFC" stroke="#0F172A" strokeWidth={1} />
          {/* Flashing strobe dots */}
          <circle cx={-5.8} cy={-5} r={2} fill="#EF4444" className={`mc-strobe-red ${pausedClass}`} />
          <circle cx={5.8} cy={-5} r={2} fill="#38BDF8" className={`mc-strobe-blue ${pausedClass}`} />
        </>
      ) : (
        <>
          {/* Wheels */}
          <rect x={-w / 2 - 2} y={-h * 0.33} width={3} height={9} rx={1} fill="#0F172A" />
          <rect x={w / 2 - 1} y={-h * 0.33} width={3} height={9} rx={1} fill="#0F172A" />
          <rect x={-w / 2 - 2} y={h * 0.16} width={3} height={9} rx={1} fill="#0F172A" />
          <rect x={w / 2 - 1} y={h * 0.16} width={3} height={9} rx={1} fill="#0F172A" />

          {/* Vehicle chassis */}
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            rx={isVip ? 7 : 6}
            fill={style.bodyFill}
            stroke={isSelected ? '#FFFFFF' : style.bodyStroke}
            strokeWidth={isSelected ? 2 : 1.3}
          />
          {/* Windshield */}
          <path
            d={`M${-w * 0.36},${-h * 0.24} Q0,${-h * 0.32} ${w * 0.36},${-h * 0.24} L${w * 0.31},${-h * 0.06} L${-w * 0.31},${-h * 0.06} Z`}
            fill={style.windshield}
          />
          {/* Rear glass */}
          <rect
            x={-w * 0.32}
            y={h * 0.22}
            width={w * 0.64}
            height={h * 0.14}
            rx={2}
            fill={style.windshield}
          />
          {/* Roof accent details */}
          {isVip && (
            <>
              <rect
                x={-w * 0.3}
                y={-h * 0.03}
                width={w * 0.6}
                height={h * 0.22}
                rx={2}
                fill="#FBBF24"
                stroke="#78350F"
                strokeWidth={0.8}
              />
              {/* Emblem */}
              <circle cx={0} cy={h * 0.08} r={4.2} fill="#991B1B" />
              <circle cx={0} cy={h * 0.08} r={1.6} fill="#FEF08A" />
              {/* Small front flags */}
              <line x1={-w * 0.35} y1={-h * 0.44} x2={-w * 0.62} y2={-h * 0.44} stroke="#EF4444" strokeWidth={2} />
              <line x1={w * 0.35} y1={-h * 0.44} x2={w * 0.62} y2={-h * 0.44} stroke="#EF4444" strokeWidth={2} />
            </>
          )}
          {isEwv && (
            <>
              <circle cx={-5.5} cy={3} r={2.3} fill="#E0F2FE" />
              <circle cx={5.5} cy={3} r={2.3} fill="#E0F2FE" />
              <line x1={-5.5} y1={3} x2={5.5} y2={3} stroke="#E0F2FE" strokeWidth={1.2} />
            </>
          )}
          {isMed && (
            <g transform="translate(0, 4)">
              <rect x={-2} y={-5.5} width={4} height={11} rx={0.8} fill="#FFFFFF" />
              <rect x={-5.5} y={-2} width={11} height={4} rx={0.8} fill="#FFFFFF" />
            </g>
          )}
          {isLeadOrTail && (
            <g>
              <rect
                x={-w * 0.34}
                y={-h * 0.01}
                width={w * 0.34}
                height={4.2}
                rx={1}
                fill="#EF4444"
                className={`mc-strobe-red ${pausedClass}`}
              />
              <rect
                x={0}
                y={-h * 0.01}
                width={w * 0.34}
                height={4.2}
                rx={1}
                fill="#38BDF8"
                className={`mc-strobe-blue ${pausedClass}`}
              />
            </g>
          )}
          {(unit.kind === 'follow' || unit.kind === 'cat') && (
            <g>
              <rect
                x={-w * 0.3}
                y={-h * 0.01}
                width={w * 0.3}
                height={3.2}
                rx={1}
                fill="#EF4444"
                className={`mc-strobe-red ${pausedClass}`}
              />
              <rect
                x={0}
                y={-h * 0.01}
                width={w * 0.3}
                height={3.2}
                rx={1}
                fill="#38BDF8"
                className={`mc-strobe-blue ${pausedClass}`}
              />
            </g>
          )}
        </>
      )}

      {/* Explored checkmark dot in top-right corner */}
      {isExplored && (
        <g transform={`rotate(${-angle}) translate(${isMoto ? 11 : w / 2 + 2}, ${isMoto ? -14 : -h / 2 + 2})`}>
          <circle cx={0} cy={0} r={5.5} fill="#10B981" stroke="#091526" strokeWidth={1.2} />
          <path d="M-2.3,0.1 L-0.7,1.8 L2.6,-1.7" fill="none" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {/* Callsign pill rendered counter-rotated so text stays horizontal */}
      <g transform={`rotate(${-angle}) translate(0, ${isMoto ? h / 2 + 12 : h / 2 + 11})`}>
        <rect
          x={-labelText.length * 3.1 - 6}
          y={-7.5}
          width={labelText.length * 6.2 + 12}
          height={15}
          rx={4}
          fill={isSelected ? '#FF6B00' : 'rgba(9, 21, 38, 0.94)'}
          stroke={isSelected ? '#FFF7ED' : 'rgba(148, 163, 184, 0.5)'}
          strokeWidth={1}
        />
        <text
          x={0}
          y={3}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {labelText}
        </text>
      </g>
    </g>
  );
}

function MiniManeuverDiagram({ type }: { type: EscortManeuverItem['diagramType'] }) {
  return (
    <svg
      viewBox="0 0 260 112"
      className="w-full h-28 rounded-xl bg-[#091526] border border-slate-700/80"
      role="img"
      aria-label={`Sơ đồ kỹ thuật ${type}`}
    >
      <defs>
        <marker id={`arrow-${type}`} markerWidth="6" markerHeight="6" refX="4.5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="#FF9A3C" />
        </marker>
        <marker id={`arrow-red-${type}`} markerWidth="6" markerHeight="6" refX="4.5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="#FB7185" />
        </marker>
      </defs>

      <rect x={0} y={24} width={260} height={64} fill="#142338" />
      <line x1={0} y1={24} x2={260} y2={24} stroke="#334155" strokeWidth={1.5} />
      <line x1={0} y1={88} x2={260} y2={88} stroke="#334155" strokeWidth={1.5} />
      <line x1={0} y1={56} x2={260} y2={56} stroke="#475569" strokeWidth={1} strokeDasharray="8 8" />

      {type === 'pinning' && (
        <>
          <rect x={112} y={0} width={36} height={112} fill="#142338" />
          <line x1={112} y1={0} x2={112} y2={24} stroke="#334155" strokeWidth={1.5} />
          <line x1={148} y1={0} x2={148} y2={24} stroke="#334155" strokeWidth={1.5} />
          <line x1={112} y1={88} x2={112} y2={112} stroke="#334155" strokeWidth={1.5} />
          <line x1={148} y1={88} x2={148} y2={112} stroke="#334155" strokeWidth={1.5} />
          <rect x={119} y={14} width={22} height={8} rx={3} fill="#38BDF8" stroke="#E0F2FE" strokeWidth={1} />
          <rect x={119} y={90} width={22} height={8} rx={3} fill="#38BDF8" stroke="#E0F2FE" strokeWidth={1} />
          <rect x={123} y={2} width={14} height={8} rx={2} fill="#64748B" opacity={0.75} />
          <rect x={123} y={102} width={14} height={8} rx={2} fill="#64748B" opacity={0.75} />
          <rect x={60} y={48} width={28} height={16} rx={4} fill="#EA580C" />
          <rect x={98} y={47} width={34} height={18} rx={4} fill="#F59E0B" stroke="#FEF3C7" strokeWidth={1} />
          <rect x={144} y={48} width={28} height={16} rx={4} fill="#4F46E5" />
          <line x1={178} y1={56} x2={228} y2={56} stroke="#FF9A3C" strokeWidth={2.2} markerEnd={`url(#arrow-${type})`} />
        </>
      )}

      {type === 'boxing' && (
        <>
          <rect x={64} y={26} width={132} height={60} rx={10} fill="rgba(255,107,0,0.08)" stroke="#FF8524" strokeDasharray="4 3" />
          <rect x={162} y={48} width={26} height={16} rx={4} fill="#4F46E5" />
          <rect x={72} y={48} width={26} height={16} rx={4} fill="#475569" />
          <rect x={114} y={29} width={32} height={14} rx={4} fill="#EA580C" />
          <rect x={114} y={69} width={32} height={14} rx={4} fill="#E11D48" />
          <rect x={112} y={47} width={36} height={18} rx={4} fill="#F59E0B" stroke="#FEF3C7" strokeWidth={1.2} />
          <line x1={194} y1={56} x2={236} y2={56} stroke="#FF9A3C" strokeWidth={2.2} markerEnd={`url(#arrow-${type})`} />
        </>
      )}

      {type === 'roadblock' && (
        <>
          <line x1={0} y1={45} x2={260} y2={45} stroke="#475569" strokeWidth={0.9} strokeDasharray="6 6" />
          <line x1={0} y1={67} x2={260} y2={67} stroke="#475569" strokeWidth={0.9} strokeDasharray="6 6" />
          <rect x={28} y={48} width={24} height={15} rx={3} fill="#94A3B8" stroke="#F8FAFC" strokeWidth={0.8} />
          <line x1={56} y1={56} x2={82} y2={56} stroke="#FB7185" strokeWidth={1.8} strokeDasharray="3 2" markerEnd={`url(#arrow-red-${type})`} />
          <line x1={96} y1={26} x2={96} y2={86} stroke="#FB7185" strokeWidth={2} strokeDasharray="3 3" />
          <rect x={102} y={28} width={26} height={13} rx={3} fill="#E11D48" />
          <rect x={102} y={49} width={26} height={13} rx={3} fill="#475569" />
          <rect x={102} y={70} width={26} height={13} rx={3} fill="#0EA5E9" />
          <rect x={162} y={47} width={34} height={18} rx={4} fill="#F59E0B" stroke="#FEF3C7" strokeWidth={1} />
          <rect x={206} y={48} width={24} height={16} rx={4} fill="#4F46E5" />
          <line x1={234} y1={56} x2={252} y2={56} stroke="#FF9A3C" strokeWidth={2} markerEnd={`url(#arrow-${type})`} />
        </>
      )}

      {type === 'lane_shield' && (
        <>
          <rect x={110} y={32} width={28} height={15} rx={4} fill="#EA580C" stroke="#FFEDD5" strokeWidth={1} />
          <path d="M88,68 Q102,42 146,39" fill="none" stroke="#FF9A3C" strokeWidth={1.8} strokeDasharray="4 3" markerEnd={`url(#arrow-${type})`} />
          <rect x={68} y={64} width={34} height={17} rx={4} fill="#F59E0B" stroke="#FEF3C7" strokeWidth={1} />
          <path d="M104,72 Q132,68 156,42" fill="none" stroke="#FBBF24" strokeWidth={2} markerEnd={`url(#arrow-${type})`} />
          <rect x={182} y={64} width={28} height={17} rx={3} fill="#475569" stroke="#FB7185" strokeWidth={1.2} />
          <text x={196} y={75} textAnchor="middle" fill="#FDA4AF" fontSize="7.5" fontWeight="700">VẬT</text>
          <text x={175} y={35} fill="#BAE6FD" fontSize="7.5" fontWeight="700">LANE LOCKED</text>
        </>
      )}

      {type === 'evasive' && (
        <>
          <circle cx={155} cy={78} r={10} fill="rgba(225, 29, 72, 0.25)" stroke="#FB7185" strokeWidth={1.5} />
          <text x={155} y={81} textAnchor="middle" fill="#FDA4AF" fontSize="9" fontWeight="800">!</text>
          <rect x={116} y={63} width={28} height={16} rx={4} transform="rotate(20 130 71)" fill="#E11D48" stroke="#FFE4E6" strokeWidth={1} />
          <rect x={70} y={46} width={32} height={16} rx={4} fill="#F59E0B" stroke="#FEF3C7" strokeWidth={1} />
          <path d="M104,52 Q140,42 184,12" fill="none" stroke="#FF9A3C" strokeWidth={2.5} markerEnd={`url(#arrow-${type})`} />
          <text x={192} y={16} fill="#FDE68A" fontSize="7.5" fontWeight="700">ALT EGRESS</text>
        </>
      )}

      {type === 'cross_deck' && (
        <>
          <rect x={92} y={58} width={44} height={20} rx={4} fill="#64748B" stroke="#FB7185" strokeWidth={1.3} strokeDasharray="3 2" />
          <text x={114} y={71} textAnchor="middle" fill="#FECDD3" fontSize="7" fontWeight="700">SỰ CỐ</text>
          <rect x={92} y={32} width={44} height={20} rx={4} fill="#EA580C" stroke="#FEF3C7" strokeWidth={1.3} />
          <text x={114} y={45} textAnchor="middle" fill="#FFFFFF" fontSize="7" fontWeight="700">FOLLOW-1</text>
          <line x1={88} y1={32} x2={88} y2={78} stroke="#38BDF8" strokeWidth={3} strokeLinecap="round" />
          <line x1={140} y1={32} x2={140} y2={78} stroke="#38BDF8" strokeWidth={3} strokeLinecap="round" />
          <line x1={114} y1={59} x2={114} y2={52} stroke="#FDE047" strokeWidth={2.4} markerEnd={`url(#arrow-${type})`} />
          <line x1={146} y1={42} x2={220} y2={42} stroke="#FF9A3C" strokeWidth={2.2} markerEnd={`url(#arrow-${type})`} />
          <text x={156} y={34} fill="#BAE6FD" fontSize="7.5" fontWeight="700">&lt; 10s TRANSFER</text>
        </>
      )}
    </svg>
  );
}

export function MotorcadeFormationLab({ accent, onOpenLesson }: MotorcadeFormationLabProps) {
  const [labMode, setLabMode] = useState<LabMode>('diagrams');
  const [formationId, setFormationId] = useState<MotorcadeFormationId>('standard');
  const [selectedUnitId, setSelectedUnitId] = useState<string>(() => getDefaultUnitId('standard'));
  const [hoveredUnit, setHoveredUnit] = useState<MotorcadeUnitNode | null>(null);
  const [exploredMap, setExploredMap] = useState<Record<string, boolean>>(() => {
    const saved = loadExploredIds();
    const initialVip = getDefaultUnitId('standard');
    return { ...saved, [initialVip]: true };
  });

  // Visual canvas toggles
  const [isAnimating, setIsAnimating] = useState(true);
  const [showEnglishLabels, setShowEnglishLabels] = useState(true);
  const [showSpacingGuides, setShowSpacingGuides] = useState(true);

  // Command drill state
  const [commandFilter, setCommandFilter] = useState<CommandFilter>('all');
  const [hideVietnamese, setHideVietnamese] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [playingCommandId, setPlayingCommandId] = useState<string | null>(null);
  const sequenceTokenRef = useRef(0);
  const sequenceTimerRef = useRef<number | null>(null);

  const activeFormation = useMemo(
    () => MOTORCADE_FORMATIONS.find((f) => f.id === formationId) ?? MOTORCADE_FORMATIONS[0],
    [formationId]
  );

  const selectedUnit = useMemo(
    () => activeFormation.units.find((u) => u.id === selectedUnitId) ?? activeFormation.units[0],
    [activeFormation, selectedUnitId]
  );

  const selectedUnitVocab = useMemo(
    () => UNIT_VOCABULARY[selectedUnit.kind] ?? [],
    [selectedUnit.kind]
  );

  const spacingGuides = useMemo(
    () => FORMATION_SPACING_GUIDES[activeFormation.id] ?? [],
    [activeFormation.id]
  );

  const exploredInFormation = useMemo(
    () => activeFormation.units.filter((u) => exploredMap[u.id]).length,
    [activeFormation.units, exploredMap]
  );

  const filteredCommands = useMemo(
    () =>
      commandFilter === 'all'
        ? EMERGENCY_RADIO_COMMANDS
        : EMERGENCY_RADIO_COMMANDS.filter((c) => c.category === commandFilter),
    [commandFilter]
  );

  const markExplored = (unitId: string) => {
    setExploredMap((prev) => {
      if (prev[unitId]) return prev;
      const next = { ...prev, [unitId]: true };
      saveExploredIds(next);
      return next;
    });
  };

  const handleSelectUnit = (unitId: string) => {
    setSelectedUnitId(unitId);
    markExplored(unitId);
  };

  const stopSequencePlayback = () => {
    sequenceTokenRef.current += 1;
    if (sequenceTimerRef.current !== null) {
      window.clearTimeout(sequenceTimerRef.current);
      sequenceTimerRef.current = null;
    }
    setPlayingCommandId(null);
    stopSpeaking();
  };

  useEffect(() => {
    return () => {
      sequenceTokenRef.current += 1;
      if (sequenceTimerRef.current !== null) {
        window.clearTimeout(sequenceTimerRef.current);
      }
      stopSpeaking();
    };
  }, []);

  const handleFormationChange = (nextId: MotorcadeFormationId) => {
    setFormationId(nextId);
    setHoveredUnit(null);
    const defaultId = getDefaultUnitId(nextId);
    setSelectedUnitId(defaultId);
    markExplored(defaultId);
  };

  const handlePlayDialogue = (cmd: EmergencyRadioCommand) => {
    if (playingCommandId === cmd.id) {
      stopSequencePlayback();
      return;
    }
    stopSequencePlayback();
    const myToken = sequenceTokenRef.current;
    setPlayingCommandId(cmd.id);

    speakEnglish(cmd.commandEn, {
      accent,
      rate: 0.94,
      onEnd: () => {
        if (sequenceTokenRef.current !== myToken) return;
        sequenceTimerRef.current = window.setTimeout(() => {
          if (sequenceTokenRef.current !== myToken) return;
          speakEnglish(cmd.readbackEn, {
            accent,
            rate: 0.94,
            onEnd: () => {
              if (sequenceTokenRef.current === myToken) {
                setPlayingCommandId(null);
              }
            },
          });
        }, 420);
      },
    });
  };

  const selectedStyle = UNIT_STYLES[selectedUnit.kind];
  const isParkedFormation = activeFormation.id === 'curbside';
  const roadAnimClass =
    !isAnimating || isParkedFormation
      ? ''
      : activeFormation.id === 'high_risk'
        ? 'mc-road-flow-fast'
        : 'mc-road-flow';

  return (
    <div className="space-y-5">
      {/* Header Briefing & Sub-Mode Switcher */}
      <div className="bg-gradient-to-br from-[#07111F] via-[#0D1F38] to-[#132B4D] cockpit-radar-panel p-5 sm:p-6 text-white space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#FF8524]">
              <Navigation className="w-3.5 h-3.5 shrink-0" />
              <span>CHUYÊN ĐỀ THỰC CHIẾN · SƠ ĐỒ TƯƠNG TÁC CSS/SVG &amp; TỪ VỰNG</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Sơ đồ đội hình xe hộ tống, từ vựng từng xe &amp; khẩu lệnh khẩn cấp
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Nhấp vào từng phương tiện trên sơ đồ CSS/SVG để xem trọn bộ từ vựng tiếng Anh kèm IPA,
              ví dụ thực chiến, nhiệm vụ, cự ly an toàn và phát âm chuẩn Mỹ/Anh.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 shrink-0 text-center">
            <div className="rounded-xl bg-slate-900/75 border border-slate-700/80 px-3 py-2.5">
              <div className="text-lg font-extrabold tabular-nums text-[#FF9A3C]">
                {MOTORCADE_FORMATIONS.length}
              </div>
              <div className="text-[11px] text-slate-400">Sơ đồ</div>
            </div>
            <div className="rounded-xl bg-slate-900/75 border border-slate-700/80 px-3 py-2.5">
              <div className="text-lg font-extrabold tabular-nums text-sky-400">
                {Object.keys(UNIT_VOCABULARY).length * 4}
              </div>
              <div className="text-[11px] text-slate-400">Từ vựng</div>
            </div>
            <div className="rounded-xl bg-slate-900/75 border border-slate-700/80 px-3 py-2.5">
              <div className="text-lg font-extrabold tabular-nums text-rose-400">
                {EMERGENCY_RADIO_COMMANDS.length}
              </div>
              <div className="text-[11px] text-slate-400">Khẩu lệnh</div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'diagrams', label: `Sơ đồ tương tác (${MOTORCADE_FORMATIONS.length})`, icon: Navigation },
                { id: 'maneuvers', label: `Kỹ thuật bọc lót (${ESCORT_MANEUVERS.length})`, icon: Shield },
                { id: 'commands', label: `Khẩu lệnh khẩn cấp (${EMERGENCY_RADIO_COMMANDS.length})`, icon: Radio },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const active = labMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    stopSequencePlayback();
                    setLabMode(mode.id);
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF6B00] text-white shadow-[0_0_16px_rgba(255,107,0,0.32)]'
                      : 'bg-slate-900/70 text-slate-300 border border-slate-700/80 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          {onOpenLesson && (
            <button
              type="button"
              onClick={() => onOpenLesson('esp_guard_07')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#FF9A3C]" />
              <span>Mở Bài 7: Thiết bị &amp; Đội hình</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* MODE 1: INTERACTIVE CSS/SVG FORMATION DIAGRAMS + VOCABULARY */}
      {labMode === 'diagrams' && (
        <div className="space-y-5">
          {/* Formation Selector Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {MOTORCADE_FORMATIONS.map((f, idx) => {
              const active = f.id === formationId;
              const doneInThis = f.units.filter((u) => exploredMap[u.id]).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleFormationChange(f.id)}
                  className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#FF6B00]/12 border-[#FF6B00] dark:bg-[#FF6B00]/18 ring-1 ring-[#FF6B00]/40'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-[#FF6B00]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                    <span>
                      0{idx + 1} · {f.units.length} xe
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {doneInThis}/{f.units.length}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5 leading-snug">
                    {f.shortLabelVi}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {f.speedRangeVi}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Main Interactive SVG Canvas + Side Briefing Panel */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 bg-white dark:bg-slate-900 cockpit-radar-panel p-4 sm:p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-mono font-semibold text-[#D94E00] dark:text-[#FF8524]">
                  {activeFormation.titleEn}
                </div>
                <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                  {activeFormation.titleVi}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activeFormation.descriptionVi}
                </p>
              </div>

              {/* Controls Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold tabular-nums">
                    <Gauge className="w-3.5 h-3.5 text-[#D94E00] dark:text-[#FF8524]" />
                    {activeFormation.speedRangeVi}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Đã xem {exploredInFormation}/{activeFormation.units.length} xe
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsAnimating((v) => !v)}
                    disabled={isParkedFormation}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      isAnimating && !isParkedFormation
                        ? 'bg-sky-500/12 border-sky-500/40 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isAnimating && !isParkedFormation ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Tạm dừng</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>{isParkedFormation ? 'Đang đỗ chốt' : 'Chạy mô phỏng'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowSpacingGuides((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      showSpacingGuides
                        ? 'bg-[#FF6B00]/12 border-[#FF6B00]/45 text-[#D94E00] dark:text-[#FF8524]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    <span>Cự ly</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowEnglishLabels((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      !showEnglishLabels
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {showEnglishLabels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{showEnglishLabels ? 'Nhãn Anh' : 'Tự đoán (?)'}</span>
                  </button>
                </div>
              </div>

              {/* Tactical Top-Down Roadway SVG */}
              <div className="rounded-2xl overflow-hidden bg-[#091526] border border-slate-700/80 shadow-inner">
                <div className="px-4 py-2 bg-slate-950/75 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-slate-300 truncate">
                    {hoveredUnit
                      ? `${hoveredUnit.callsign}: ${hoveredUnit.nameEn} — ${hoveredUnit.nameVi}`
                      : activeFormation.laneLabelVi}
                  </span>
                  <span className="text-[#FF9A3C] shrink-0">
                    {hoveredUnit ? 'Nhấn để mở từ vựng' : 'Click từng xe'}
                  </span>
                </div>
                <svg
                  viewBox="0 0 680 340"
                  className="w-full h-auto block select-none"
                  role="img"
                  aria-label={activeFormation.titleVi}
                >
                  {/* Grass/shoulder background */}
                  <rect x={0} y={0} width={680} height={340} fill="#0B192C" />

                  {/* Main asphalt roadway */}
                  <rect
                    x={110}
                    y={0}
                    width={activeFormation.showCurb ? 410 : 460}
                    height={340}
                    fill="#142338"
                  />

                  {/* Subtle center texture stripes */}
                  <rect
                    x={110}
                    y={0}
                    width={activeFormation.showCurb ? 410 : 460}
                    height={340}
                    fill="rgba(255,255,255,0.015)"
                  />

                  {/* Outer road borders */}
                  <line x1={110} y1={0} x2={110} y2={340} stroke="#F8FAFC" strokeWidth={2.5} opacity={0.45} />
                  <line
                    x1={activeFormation.showCurb ? 520 : 570}
                    y1={0}
                    x2={activeFormation.showCurb ? 520 : 570}
                    y2={340}
                    stroke={activeFormation.showCurb ? '#F59E0B' : '#F8FAFC'}
                    strokeWidth={2.5}
                    opacity={activeFormation.showCurb ? 0.85 : 0.45}
                  />

                  {/* Animated dashed lane dividers */}
                  {activeFormation.showCurb ? (
                    <>
                      <line x1={250} y1={0} x2={250} y2={340} stroke="#64748B" strokeWidth={1.6} strokeDasharray="16 14" />
                      <line x1={390} y1={0} x2={390} y2={340} stroke="#64748B" strokeWidth={1.6} strokeDasharray="16 14" />
                    </>
                  ) : (
                    <>
                      <line
                        x1={270}
                        y1={0}
                        x2={270}
                        y2={340}
                        stroke="#64748B"
                        strokeWidth={1.8}
                        strokeDasharray="16 14"
                        className={roadAnimClass}
                      />
                      <line
                        x1={410}
                        y1={0}
                        x2={410}
                        y2={340}
                        stroke="#64748B"
                        strokeWidth={1.8}
                        strokeDasharray="16 14"
                        className={roadAnimClass}
                      />
                    </>
                  )}

                  {/* Travel direction chevron arrows on shoulders */}
                  {[70, 175, 280].map((cy) => (
                    <g key={cy} opacity={0.38}>
                      <path
                        d={`M68,${cy + 8} L78,${cy - 4} L88,${cy + 8}`}
                        fill="none"
                        stroke="#94A3B8"
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {!activeFormation.showCurb && (
                        <path
                          d={`M592,${cy + 8} L602,${cy - 4} L612,${cy + 8}`}
                          fill="none"
                          stroke="#94A3B8"
                          strokeWidth={2.2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                    </g>
                  ))}

                  {/* Optional Curbside / Red Carpet Sterile Entrance */}
                  {activeFormation.showCurb && (
                    <g>
                      <rect x={520} y={0} width={160} height={340} fill="#1E293B" />
                      <rect
                        x={522}
                        y={144}
                        width={96}
                        height={68}
                        rx={4}
                        fill="#991B1B"
                        stroke="#FBBF24"
                        strokeWidth={1.5}
                      />
                      <text x={570} y={174} textAnchor="middle" fill="#FEF3C7" fontSize="10" fontWeight="700">
                        THẢM ĐỎ
                      </text>
                      <text x={570} y={189} textAnchor="middle" fill="#FCA5A5" fontSize="8.5" fontWeight="600">
                        STERILE ZONE
                      </text>
                      <rect
                        x={618}
                        y={56}
                        width={52}
                        height={228}
                        rx={6}
                        fill="#334155"
                        stroke="#94A3B8"
                        strokeWidth={1.5}
                      />
                      <text
                        x={644}
                        y={170}
                        textAnchor="middle"
                        fill="#E2E8F0"
                        fontSize="10"
                        fontWeight="700"
                        transform="rotate(-90 644 170)"
                      >
                        CỔNG CHÍNH / PORTICO A
                      </text>
                      <line x1={481} y1={178} x2={522} y2={178} stroke="#FDE047" strokeWidth={2} strokeDasharray="4 3" />
                    </g>
                  )}

                  {/* High-risk boxing protective perimeter outline */}
                  {activeFormation.id === 'high_risk' && (
                    <rect
                      x={168}
                      y={90}
                      width={344}
                      height={208}
                      rx={20}
                      fill="rgba(255, 107, 0, 0.06)"
                      stroke="rgba(255, 133, 36, 0.6)"
                      strokeWidth={1.8}
                      strokeDasharray="8 6"
                    />
                  )}

                  {/* Standard ceremonial V-formation guideline */}
                  {activeFormation.id === 'standard' && (
                    <path
                      d="M245,82 L340,38 L435,82"
                      fill="none"
                      stroke="rgba(56, 189, 248, 0.42)"
                      strokeWidth={1.6}
                      strokeDasharray="5 5"
                    />
                  )}

                  {/* Spacing Measurement Guides */}
                  {showSpacingGuides &&
                    spacingGuides.map((g, i) => {
                      const midX = (g.x1 + g.x2) / 2;
                      const midY = (g.y1 + g.y2) / 2;
                      const strokeColor = g.color ?? '#94A3B8';
                      const pillW = g.label.length * 5.8 + 10;
                      return (
                        <g key={i} className="pointer-events-none">
                          <line
                            x1={g.x1}
                            y1={g.y1}
                            x2={g.x2}
                            y2={g.y2}
                            stroke={strokeColor}
                            strokeWidth={1.3}
                            strokeDasharray="3 2"
                            opacity={0.85}
                          />
                          <circle cx={g.x1} cy={g.y1} r={2.2} fill={strokeColor} />
                          <circle cx={g.x2} cy={g.y2} r={2.2} fill={strokeColor} />
                          <rect
                            x={midX - pillW / 2}
                            y={midY - 7.5}
                            width={pillW}
                            height={15}
                            rx={3}
                            fill="rgba(9, 21, 38, 0.92)"
                            stroke={strokeColor}
                            strokeWidth={0.9}
                          />
                          <text
                            x={midX}
                            y={midY + 3}
                            textAnchor="middle"
                            fill="#F8FAFC"
                            fontSize="8"
                            fontWeight="700"
                            fontFamily="ui-monospace, monospace"
                          >
                            {g.label}
                          </text>
                        </g>
                      );
                    })}

                  {/* Optional rolling roadblock buffer line & blocked trailing civilian car */}
                  {activeFormation.showBlockedCar && (
                    <g>
                      <line
                        x1={122}
                        y1={258}
                        x2={558}
                        y2={258}
                        stroke="#FB7185"
                        strokeWidth={2.2}
                        strokeDasharray="6 5"
                      />
                      <text
                        x={128}
                        y={272}
                        fill="#FDA4AF"
                        fontSize="9"
                        fontWeight="700"
                        fontFamily="ui-monospace, monospace"
                      >
                        VÙNG ĐỆM CẤM VƯỢT · 50 m BUFFER
                      </text>
                      <g transform="translate(340, 304)">
                        <rect
                          x={-14}
                          y={-20}
                          width={28}
                          height={40}
                          rx={5}
                          fill="#64748B"
                          stroke="#E2E8F0"
                          strokeWidth={1.1}
                          opacity={0.85}
                        />
                        <rect x={-9} y={-10} width={18} height={7} rx={1.5} fill="#0F172A" />
                        <text x={0} y={9} textAnchor="middle" fill="#F8FAFC" fontSize="7" fontWeight="700">
                          XE LẠ
                        </text>
                      </g>
                      <line
                        x1={340}
                        y1={281}
                        x2={340}
                        y2={263}
                        stroke="#FB7185"
                        strokeWidth={1.8}
                        strokeDasharray="3 2"
                      />
                    </g>
                  )}

                  {/* Clickable vehicles (selected rendered on top) */}
                  {[...activeFormation.units]
                    .sort((a, b) => (a.id === selectedUnit.id ? 1 : b.id === selectedUnit.id ? -1 : 0))
                    .map((unit) => (
                      <UnitSilhouette
                        key={unit.id}
                        unit={unit}
                        isSelected={unit.id === selectedUnit.id}
                        isExplored={Boolean(exploredMap[unit.id])}
                        showEnglishLabel={showEnglishLabels}
                        isPaused={!isAnimating || isParkedFormation}
                        onSelect={handleSelectUnit}
                        onHover={setHoveredUnit}
                      />
                    ))}
                </svg>
              </div>

              {/* Compact Unit Color Legend */}
              <div className="flex flex-wrap gap-x-4 gap-y-2 pt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                {LEGEND_KINDS.map((kind) => {
                  const st = UNIT_STYLES[kind];
                  return (
                    <span key={kind} className="inline-flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-sm border ${st.swatchClass}`} />
                      <span>{st.labelVi}</span>
                    </span>
                  );
                })}
              </div>

              {/* Quick unit selector pills for fast touch navigation */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>Chọn nhanh phương tiện trong đội hình ({activeFormation.units.length}):</span>
                  <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                    {Math.round((exploredInFormation / Math.max(1, activeFormation.units.length)) * 100)}%
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeFormation.units.map((u) => {
                    const active = u.id === selectedUnit.id;
                    const done = Boolean(exploredMap[u.id]);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleSelectUnit(u.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FF6B00] text-white'
                            : done
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-[#FF6B00]/15'
                        }`}
                      >
                        {done && !active && <CheckCircle2 className="w-3 h-3" />}
                        <span>{u.callsign}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Selected Vehicle Detail + Radio + 4 English Vocabulary Cards */}
            <div className="xl:col-span-5 space-y-4">
              <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center font-mono text-xs font-extrabold text-white bg-[#091526] dark:bg-[#FF6B00] px-2.5 py-1 rounded-lg">
                        {selectedUnit.callsign}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span className={`w-2.5 h-2.5 rounded-full border ${selectedStyle.swatchClass}`} />
                        {selectedStyle.labelVi}
                      </span>
                    </div>
                    <h4 className="text-lg font-extrabold text-slate-900 dark:text-white leading-snug pt-1">
                      {selectedUnit.nameEn}
                    </h4>
                    <p className="text-sm font-semibold text-[#D94E00] dark:text-[#FF8524]">
                      {selectedUnit.nameVi}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakEnglish(selectedUnit.nameEn, { accent, rate: 0.94 })}
                    title="Nghe tên xe tiếng Anh"
                    className="p-2.5 rounded-xl bg-[#FF6B00]/12 hover:bg-[#FF6B00]/22 text-[#D94E00] dark:text-[#FF8524] transition-colors cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                  <div className="text-[11px] font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                    NHIỆM VỤ &amp; CỰ LY BẢO VỆ
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {selectedUnit.roleVi}
                  </p>
                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <Ruler className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>{selectedUnit.spacingNoteVi}</span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#091526] text-white border border-slate-700/80 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#FF9A3C]">
                    <Radio className="w-3.5 h-3.5" />
                    <span>MẪU BÁO CÁO BỘ ĐÀM</span>
                  </div>
                  <p className="text-sm font-bold leading-relaxed">"{selectedUnit.radioPhraseEn}"</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{selectedUnit.radioPhraseVi}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => speakEnglish(selectedUnit.radioPhraseEn, { accent, rate: 0.96 })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Nghe (1.0x)
                    </button>
                    <button
                      type="button"
                      onClick={() => speakEnglish(selectedUnit.radioPhraseEn, { accent, rate: 0.74 })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Chậm (0.74x)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Dedicated Vocabulary Strip for the Selected Vehicle */}
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                  TỪ VỰNG TIẾNG ANH TƯƠNG ỨNG · {selectedUnit.callsign} ({selectedUnit.nameVi})
                </div>
                <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {selectedUnitVocab.length} thuật ngữ chuyên sâu gắn với vị trí {selectedUnit.nameEn}
                </h4>
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Bấm biểu tượng loa để nghe phát âm ({accent === 'en-US' ? 'Mỹ' : 'Anh'})
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {selectedUnitVocab.map((term, idx) => (
                <article
                  key={`${selectedUnit.kind}-${idx}-${term.word}`}
                  className="rounded-xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h5 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                          {term.word}
                        </h5>
                        <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                          {POS_LABEL_MAP[term.pos] ?? term.pos}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-sky-700 dark:text-sky-400">{term.ipa}</div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakEnglish(term.word, { accent, rate: 0.94 })}
                        title="Nghe phát âm chuẩn"
                        className="p-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => speakEnglish(term.word, { accent, rate: 0.72 })}
                        title="Nghe tốc độ chậm"
                        className="px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        0.7x
                      </button>
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {term.meaningVi}
                  </p>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1">
                    <button
                      type="button"
                      onClick={() => speakEnglish(term.exampleEn, { accent, rate: 0.94 })}
                      className="text-left group inline-flex items-start gap-1.5 text-xs font-serif text-slate-700 dark:text-slate-200 hover:text-[#D94E00] dark:hover:text-[#FF8524] transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-60 group-hover:opacity-100" />
                      <span>{term.exampleEn}</span>
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400 pl-5 leading-relaxed">
                      {term.exampleVi}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: ESCORT MANEUVERS */}
      {labMode === 'maneuvers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {ESCORT_MANEUVERS.map((item) => (
            <article
              key={item.id}
              className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 flex flex-col gap-4"
            >
              <div className="space-y-1">
                <span className="font-mono text-xs font-extrabold text-[#D94E00] dark:text-[#FF8524]">
                  {item.code} · {item.titleEn}
                </span>
                <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                  {item.titleVi}
                </h4>
              </div>

              <MiniManeuverDiagram type={item.diagramType} />

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-900 dark:text-white">Mục tiêu:</strong> {item.goalVi}
              </p>

              <ol className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                {item.stepsVi.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-md bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524] font-mono text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>

              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  <strong>Lưu ý an toàn:</strong> {item.safetyNoteVi}
                </span>
              </div>

              <div className="mt-auto rounded-xl bg-[#091526] text-white p-3.5 space-y-2 border border-slate-700/80">
                <div className="text-[11px] font-mono font-bold text-[#FF9A3C]">
                  KHẨU LỆNH TRIỂN KHAI
                </div>
                <p className="text-xs sm:text-sm font-bold leading-relaxed">"{item.commandEn}"</p>
                <p className="text-xs text-slate-300 leading-relaxed">{item.commandVi}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => speakEnglish(item.commandEn, { accent, rate: 0.95 })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Nghe lệnh
                  </button>
                  <button
                    type="button"
                    onClick={() => speakEnglish(item.commandEn, { accent, rate: 0.74 })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Chậm
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* MODE 3: EMERGENCY RADIO COMMANDS */}
      {labMode === 'commands' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {COMMAND_FILTERS.map((flt) => {
                const active = commandFilter === flt.id;
                return (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => {
                      stopSequencePlayback();
                      setCommandFilter(flt.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FF6B00] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {flt.labelVi}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setHideVietnamese((v) => !v);
                setRevealedIds({});
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer self-start lg:self-auto ${
                hideVietnamese
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {hideVietnamese ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>
                {hideVietnamese ? 'Đang che bản dịch (Chạm từng thẻ để mở)' : 'Che bản dịch tiếng Việt (Tự luyện nghe)'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredCommands.map((cmd) => {
              const meta = urgencyMeta(cmd.urgency);
              const isRevealed = !hideVietnamese || Boolean(revealedIds[cmd.id]);
              const isPlayingDialogue = playingCommandId === cmd.id;

              return (
                <article
                  key={cmd.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 flex flex-col gap-3.5 shadow-sm ${meta.borderClass}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-extrabold tracking-wide ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {cmd.categoryLabelVi}
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug pt-0.5">
                        {cmd.situationVi}
                      </h4>
                    </div>
                    {cmd.urgency === 'critical' && (
                      <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0" />
                    )}
                  </div>

                  <div className="rounded-xl bg-[#091526] text-white p-3.5 space-y-1.5 border border-slate-700/80">
                    <div className="text-[10px] font-mono font-bold text-[#FF9A3C]">
                      LỆNH PHÁT (COMMAND)
                    </div>
                    <p className="text-sm font-bold leading-relaxed">"{cmd.commandEn}"</p>
                    {isRevealed ? (
                      <p className="text-xs text-slate-300 leading-relaxed">{cmd.commandVi}</p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRevealedIds((prev) => ({ ...prev, [cmd.id]: true }))}
                        className="text-xs text-[#FF9A3C] underline underline-offset-2 font-semibold cursor-pointer"
                      >
                        Nhấn để xem nghĩa tiếng Việt
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                    <div className={`text-[10px] font-mono font-bold ${meta.accentText}`}>
                      XÁC NHẬN ĐÁP LẠI (READBACK)
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                      "{cmd.readbackEn}"
                    </p>
                    {isRevealed && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {cmd.readbackVi}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 mt-auto pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        stopSequencePlayback();
                        speakEnglish(cmd.commandEn, { accent, rate: 0.96 });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Nghe lệnh
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopSequencePlayback();
                        speakEnglish(cmd.commandEn, { accent, rate: 0.72 });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Chậm
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlayDialogue(cmd)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        isPlayingDialogue
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 dark:hover:bg-slate-700'
                      }`}
                    >
                      {isPlayingDialogue ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          Dừng
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current" />
                          Lệnh → Đáp
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
