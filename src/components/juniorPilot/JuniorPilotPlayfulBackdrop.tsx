import React from 'react';

/**
 * Sunny, playful children's picture-book backdrop with festive rainbow bunting,
 * smiling sun, fluffy drifting clouds, paper airplanes with dotted flight paths,
 * twinkling pastel stars, and rolling flowery green hills.
 * Strictly pointer-events-none and isolated to Junior Pilot Kids Mode.
 */
export const JuniorPilotPlayfulBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Sunny sky-to-buttercream gradient canvas */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #B8EBFF 0%, #DFF6FF 26%, #FFFDF2 64%, #FFF6DA 100%)',
        }}
      />

      {/* Soft playful pastel polka-dot pattern overlay */}
      <div className="absolute inset-0 kids-polka-bg opacity-65" />

      {/* Festive Colorful Bunting Flags across the top edge */}
      <svg
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        className="absolute top-0 left-0 w-full h-12 sm:h-16 opacity-95"
      >
        <path
          d="M0,10 Q180,38 360,12 T720,14 T1080,12 T1440,10"
          fill="none"
          stroke="#F59E0B"
          strokeWidth="2.5"
          strokeDasharray="6 5"
        />
        {[
          { x: 45, y: 18, c: '#FF6B8B' },
          { x: 115, y: 24, c: '#FFD166' },
          { x: 185, y: 25, c: '#38BDF8' },
          { x: 255, y: 22, c: '#34D399' },
          { x: 325, y: 16, c: '#A78BFA' },
          { x: 405, y: 19, c: '#FB923C' },
          { x: 475, y: 24, c: '#FF6B8B' },
          { x: 545, y: 25, c: '#FFD166' },
          { x: 615, y: 22, c: '#34D399' },
          { x: 685, y: 16, c: '#38BDF8' },
          { x: 765, y: 19, c: '#A78BFA' },
          { x: 835, y: 24, c: '#FB923C' },
          { x: 905, y: 25, c: '#FF6B8B' },
          { x: 975, y: 22, c: '#FFD166' },
          { x: 1045, y: 16, c: '#34D399' },
          { x: 1125, y: 19, c: '#38BDF8' },
          { x: 1195, y: 24, c: '#A78BFA' },
          { x: 1265, y: 25, c: '#FB923C' },
          { x: 1335, y: 21, c: '#FF6B8B' },
          { x: 1400, y: 14, c: '#FFD166' },
        ].map((flag, i) => (
          <polygon
            key={i}
            points={`${flag.x - 18},${flag.y} ${flag.x + 18},${flag.y} ${flag.x},${flag.y + 30}`}
            fill={flag.c}
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ))}
      </svg>

      {/* Smiling Golden Sun (top-left) */}
      <svg
        viewBox="0 0 180 180"
        className="absolute -top-6 -left-6 sm:top-6 sm:left-6 w-32 h-32 sm:w-44 sm:h-44 opacity-95"
      >
        <g className="kids-sun-spin origin-center" style={{ transformOrigin: '90px 90px' }}>
          {Array.from({ length: 12 }).map((_, i) => {
            const angle = (i * 30 * Math.PI) / 180;
            const x1 = 90 + Math.cos(angle) * 52;
            const y1 = 90 + Math.sin(angle) * 52;
            const x2 = 90 + Math.cos(angle) * 76;
            const y2 = 90 + Math.sin(angle) * 76;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#FBBF24"
                strokeWidth="7"
                strokeLinecap="round"
              />
            );
          })}
        </g>
        <circle cx="90" cy="90" r="44" fill="#FDE047" stroke="#F59E0B" strokeWidth="4" />
        {/* Cute smiling face */}
        <circle cx="76" cy="84" r="4.5" fill="#78350F" />
        <circle cx="104" cy="84" r="4.5" fill="#78350F" />
        <circle cx="74.5" cy="82.5" r="1.6" fill="#FFFFFF" />
        <circle cx="102.5" cy="82.5" r="1.6" fill="#FFFFFF" />
        <ellipse cx="67" cy="94" rx="6.5" ry="4" fill="#FB7185" opacity="0.55" />
        <ellipse cx="113" cy="94" rx="6.5" ry="4" fill="#FB7185" opacity="0.55" />
        <path
          d="M78,96 Q90,108 102,96"
          fill="none"
          stroke="#78350F"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>

      {/* Pastel Rainbow Arc (top-right) */}
      <svg
        viewBox="0 0 360 200"
        className="hidden md:block absolute top-10 -right-12 w-80 h-44 opacity-70"
      >
        <path d="M30,190 A150,150 0 0,1 330,190" fill="none" stroke="#FF7B9C" strokeWidth="16" strokeLinecap="round" />
        <path d="M46,190 A134,134 0 0,1 314,190" fill="none" stroke="#FBBF24" strokeWidth="16" strokeLinecap="round" />
        <path d="M62,190 A118,118 0 0,1 298,190" fill="none" stroke="#34D399" strokeWidth="16" strokeLinecap="round" />
        <path d="M78,190 A102,102 0 0,1 282,190" fill="none" stroke="#38BDF8" strokeWidth="16" strokeLinecap="round" />
        <path d="M94,190 A86,86 0 0,1 266,190" fill="none" stroke="#A78BFA" strokeWidth="14" strokeLinecap="round" />
      </svg>

      {/* Fluffy Layered Drifting Clouds */}
      <svg
        viewBox="0 0 220 96"
        className="kids-cloud-drift absolute top-24 left-[14%] w-40 sm:w-52 opacity-85"
      >
        <g fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2.5">
          <circle cx="64" cy="56" r="28" />
          <circle cx="104" cy="40" r="34" />
          <circle cx="146" cy="54" r="26" />
          <rect x="60" y="54" width="90" height="30" rx="15" stroke="none" />
        </g>
      </svg>

      <svg
        viewBox="0 0 220 96"
        className="kids-cloud-drift-slow absolute top-36 right-[10%] w-36 sm:w-48 opacity-80"
      >
        <g fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2.5">
          <circle cx="66" cy="56" r="26" />
          <circle cx="106" cy="42" r="32" />
          <circle cx="146" cy="56" r="24" />
          <rect x="64" y="54" width="84" height="28" rx="14" stroke="none" />
        </g>
      </svg>

      {/* Playful Paper Airplane + Dotted Loop Trail (left & right margins on desktop) */}
      <svg
        viewBox="0 0 260 180"
        className="hidden xl:block absolute top-[44%] left-2 w-52 h-36 opacity-75"
      >
        <path
          d="M14,155 C68,145 92,70 55,66 C26,63 32,108 78,100 C134,90 165,58 214,34"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="3.5"
          strokeDasharray="7 8"
          strokeLinecap="round"
        />
        <g transform="translate(216 26) rotate(-18)">
          <polygon points="0,0 -34,-12 -24,2 -32,15" fill="#FF6B8B" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="0,0 -24,2 -18,10" fill="#E11D48" />
        </g>
      </svg>

      <svg
        viewBox="0 0 220 220"
        className="hidden xl:block absolute top-[50%] right-3 w-44 h-44 opacity-80"
      >
        {/* Cute Hot Air Balloon */}
        <path
          d="M110,28 C66,28 54,66 72,102 L94,132 L126,132 L148,102 C166,66 154,28 110,28 Z"
          fill="#FF85A1"
          stroke="#FFFFFF"
          strokeWidth="3"
        />
        <path
          d="M110,28 C90,28 84,66 94,102 L102,132 L118,132 L126,102 C136,66 130,28 110,28 Z"
          fill="#FDE047"
        />
        <line x1="98" y1="132" x2="101" y2="148" stroke="#92400E" strokeWidth="2.5" />
        <line x1="122" y1="132" x2="119" y2="148" stroke="#92400E" strokeWidth="2.5" />
        <rect x="96" y="148" width="28" height="20" rx="5" fill="#F59E0B" stroke="#92400E" strokeWidth="2" />
        {/* Twinkling stars */}
        <path d="M44,58 L48,68 L58,72 L48,76 L44,86 L40,76 L30,72 L40,68 Z" fill="#FBBF24" />
        <path d="M180,108 L183,115 L190,118 L183,121 L180,128 L177,121 L170,118 L177,115 Z" fill="#38BDF8" />
      </svg>

      {/* Rolling Sunny Meadow Hills + Little Wildflowers at the bottom */}
      <svg
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 w-full h-24 sm:h-32 opacity-90"
      >
        <path
          d="M0,105 Q220,42 460,86 T960,72 T1440,94 L1440,160 L0,160 Z"
          fill="#BBF7D0"
        />
        <path
          d="M0,128 Q300,66 640,112 T1240,96 T1440,116 L1440,160 L0,160 Z"
          fill="#86EFAC"
        />
        {/* Tiny colorful meadow flowers */}
        {[
          { x: 96, y: 128, c: '#FF6B8B' },
          { x: 240, y: 112, c: '#FBBF24' },
          { x: 430, y: 132, c: '#A78BFA' },
          { x: 760, y: 120, c: '#FB923C' },
          { x: 980, y: 130, c: '#FF6B8B' },
          { x: 1190, y: 114, c: '#38BDF8' },
          { x: 1350, y: 128, c: '#FBBF24' },
        ].map((fl, idx) => (
          <g key={idx}>
            <circle cx={fl.x} cy={fl.y} r="6" fill={fl.c} />
            <circle cx={fl.x} cy={fl.y} r="2.5" fill="#FEF08A" />
          </g>
        ))}
      </svg>
    </div>
  );
};
