import { APP_BRAND, PILOT_RANKS } from '../data';
import { getLevelBadgeForLevel } from '../data/levelBadges';
import type {
  LearnerCEFRLevel,
  LessonDoc,
  QuizResultDoc,
  UserProfile,
  UserProgressDoc,
  UserVocabularyDoc,
} from '../types';
import { toTimestampMillis } from './helpers';

export type CertificateThemeId = 'classic_ivory' | 'cockpit_navy' | 'modern_editorial';
export type CertificateLanguage = 'bilingual' | 'vi' | 'en';

export interface CefrLevelCertificateMetrics {
  levelId: LearnerCEFRLevel;
  levelNameVi: string;
  levelNameEn: string;
  cefrBandEn: string;
  cefrDescriptorVi: string;
  cefrDescriptorEn: string;
  rankVi: string;
  badgeTitleVi: string;
  badgeEnglishTag: string;
  stars: 1 | 2 | 3 | 4 | 5;
  accentHex: string;
  accentSecondaryHex: string;
  completedLessons: number;
  totalLessons: number;
  completionPercent: number;
  isCompleted: boolean;
  learnedVocab: number;
  totalVocab: number;
  averageQuizScore: number;
  quizCount: number;
  honorsVi: string;
  honorsEn: string;
  completedAtDate: Date;
}

export interface CefrCertificateRenderInput {
  recipientName: string;
  uid: string;
  metrics: CefrLevelCertificateMetrics;
  theme: CertificateThemeId;
  language: CertificateLanguage;
  issuedDate?: Date;
}

const CEFR_META: Record<
  LearnerCEFRLevel,
  {
    nameVi: string;
    nameEn: string;
    bandEn: string;
    descVi: string;
    descEn: string;
  }
> = {
  A1: {
    nameVi: 'A1 — Sơ cấp Nền tảng',
    nameEn: 'A1 — Breakthrough Beginner',
    bandEn: 'Basic User · Level A1',
    descVi:
      'Có khả năng hiểu và sử dụng các mẫu câu giao tiếp hàng ngày, tự giới thiệu và trao đổi thông tin cơ bản rõ ràng.',
    descEn:
      'Can understand and use familiar everyday expressions and basic phrases aimed at practical daily communication.',
  },
  A2: {
    nameVi: 'A2 — Sơ trung cấp Giao tiếp',
    nameEn: 'A2 — Waystage Elementary',
    bandEn: 'Basic User · Level A2',
    descVi:
      'Làm chủ các chủ đề quen thuộc về du lịch, công việc, đời sống và mô tả trải nghiệm cá nhân bằng tiếng Anh mạch lạc.',
    descEn:
      'Can communicate in routine tasks requiring direct exchange of information on familiar daily, travel, and work matters.',
  },
  B1: {
    nameVi: 'B1 — Trung cấp Độc lập',
    nameEn: 'B1 — Threshold Intermediate',
    bandEn: 'Independent User · Level B1',
    descVi:
      'Tự tin xử lý tình huống thực tế, trình bày quan điểm, kế hoạch và thảo luận các chủ đề học tập, công việc độc lập.',
    descEn:
      'Can deal with most practical situations, produce connected text on familiar topics, and clearly explain opinions and plans.',
  },
  B2: {
    nameVi: 'B2 — Trung cao cấp Chuyên sâu',
    nameEn: 'B2 — Vantage Upper-Intermediate',
    bandEn: 'Independent User · Level B2',
    descVi:
      'Giao tiếp trôi chảy, lập luận sắc bén, đàm phán chuyên nghiệp và phân tích hiệu quả các văn bản chuyên ngành phức tạp.',
    descEn:
      'Can interact with fluency and spontaneity, argue viewpoints persuasively, and analyze complex academic or professional texts.',
  },
  C1: {
    nameVi: 'C1 — Cao cấp Thành thạo',
    nameEn: 'C1 — Effective Operational Proficiency',
    bandEn: 'Proficient User · Level C1',
    descVi:
      'Sử dụng tiếng Anh linh hoạt, chuẩn xác ở trình độ học thuật và điều hành chiến lược với cấu trúc ngôn ngữ tinh tế.',
    descEn:
      'Can express ideas fluently and precisely for complex academic, strategic, and professional purposes with full command.',
  },
};

export const CEFR_CERTIFICATE_LEVELS: readonly LearnerCEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export const CERT_WIDTH = 2400;
export const CERT_HEIGHT = 1700;

const FONT_SERIF = '"Lora", "Georgia", "Times New Roman", serif';
const FONT_SANS = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function computeHonors(avgScore: number, isCompleted: boolean): { vi: string; en: string } {
  if (!isCompleted) {
    return { vi: 'Đang tiến độ', en: 'In Progress' };
  }
  if (avgScore >= 90) return { vi: 'Xuất sắc', en: 'With Distinction' };
  if (avgScore >= 80) return { vi: 'Giỏi', en: 'With Merit' };
  if (avgScore >= 65) return { vi: 'Khá', en: 'Good Standing' };
  return { vi: 'Hoàn thành', en: 'Completed' };
}

/**
 * Computes exact per-CEFR-level completion & mastery stats from live learner records.
 */
export function computeAllCefrCertificateMetrics(params: {
  lessons: LessonDoc[];
  progressMap: Record<string, UserProgressDoc>;
  vocabMap: Record<string, UserVocabularyDoc>;
  quizResults: QuizResultDoc[];
}): CefrLevelCertificateMetrics[] {
  const { lessons, progressMap, vocabMap, quizResults } = params;
  const published = lessons.filter((l) => l.isPublished !== false);

  return CEFR_CERTIFICATE_LEVELS.map((levelId) => {
    const levelLessons = published.filter((l) => l.levelId === levelId);
    const totalLessons = levelLessons.length;
    const completedList = levelLessons.filter((l) => Boolean(progressMap[l.lessonId]?.lessonCompleted));
    const completedLessons = completedList.length;
    const completionPercent =
      totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;
    const isCompleted = totalLessons > 0 && completedLessons >= totalLessons;

    const totalVocab = levelLessons.reduce((sum, l) => sum + l.vocabulary.length, 0);
    const learnedVocab = levelLessons.reduce(
      (sum, l) => sum + l.vocabulary.filter((v) => vocabMap[v.id]?.isLearned).length,
      0
    );

    const levelQuizzes = quizResults.filter((r) => r.levelId === levelId);
    const averageQuizScore =
      levelQuizzes.length > 0
        ? Math.round(levelQuizzes.reduce((sum, r) => sum + r.score, 0) / levelQuizzes.length)
        : 0;

    let latestStudyMs = 0;
    for (const l of completedList) {
      const ms = toTimestampMillis(progressMap[l.lessonId]?.lastStudyAt);
      if (ms !== null && ms > latestStudyMs) {
        latestStudyMs = ms;
      }
    }
    for (const r of levelQuizzes) {
      const ms = toTimestampMillis(r.completedAt);
      if (ms !== null && ms > latestStudyMs) {
        latestStudyMs = ms;
      }
    }

    const badge = getLevelBadgeForLevel(levelId);
    const meta = CEFR_META[levelId];
    const honors = computeHonors(averageQuizScore, isCompleted);

    return {
      levelId,
      levelNameVi: meta.nameVi,
      levelNameEn: meta.nameEn,
      cefrBandEn: meta.bandEn,
      cefrDescriptorVi: meta.descVi,
      cefrDescriptorEn: meta.descEn,
      rankVi: PILOT_RANKS[levelId]?.rankVi ?? levelId,
      badgeTitleVi: badge.titleVi,
      badgeEnglishTag: badge.englishTag,
      stars: badge.stars,
      accentHex: badge.palette.primary,
      accentSecondaryHex: badge.palette.secondary,
      completedLessons,
      totalLessons,
      completionPercent,
      isCompleted,
      learnedVocab,
      totalVocab,
      averageQuizScore,
      quizCount: levelQuizzes.length,
      honorsVi: honors.vi,
      honorsEn: honors.en,
      completedAtDate: latestStudyMs > 0 ? new Date(latestStudyMs) : new Date(),
    };
  });
}

/**
 * Generates a deterministic, tamper-evident serial ID for a learner's CEFR certificate.
 */
export function buildCertificateSerialCode(
  uid: string,
  levelId: LearnerCEFRLevel,
  date: Date
): string {
  const year = date.getFullYear();
  const seed = `${uid || 'pilot'}::${levelId}::${year}::VANBIEN`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
  return `PLT-${levelId}-${year}-${code}`;
}

function formatDateVi(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `Ngày ${dd} tháng ${mm} năm ${yyyy}`;
}

function formatDateEn(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  let y = startY;
  for (const line of lines) {
    ctx.fillText(line, centerX, y);
    y += lineHeight;
  }
  return y;
}

function drawAviationWingsEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  primaryColor: string,
  accentColor: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Left & Right sculpted pilot wings
  const drawWing = (dir: 1 | -1) => {
    ctx.save();
    ctx.scale(dir, 1);

    // Top feather tier
    ctx.beginPath();
    ctx.moveTo(26, -10);
    ctx.quadraticCurveTo(85, -24, 148, -14);
    ctx.lineTo(136, -2);
    ctx.quadraticCurveTo(84, -8, 28, 2);
    ctx.closePath();
    ctx.fillStyle = primaryColor;
    ctx.fill();

    // Middle feather tier
    ctx.beginPath();
    ctx.moveTo(26, 4);
    ctx.quadraticCurveTo(78, 0, 124, 6);
    ctx.lineTo(112, 16);
    ctx.quadraticCurveTo(72, 12, 24, 14);
    ctx.closePath();
    ctx.fillStyle = primaryColor;
    ctx.globalAlpha = 0.85;
    ctx.fill();

    // Lower feather tier
    ctx.beginPath();
    ctx.moveTo(22, 17);
    ctx.quadraticCurveTo(64, 16, 98, 22);
    ctx.lineTo(86, 30);
    ctx.quadraticCurveTo(56, 25, 20, 24);
    ctx.closePath();
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.9;
    ctx.fill();

    ctx.restore();
  };

  drawWing(-1);
  drawWing(1);

  // Center roundel shield
  ctx.beginPath();
  ctx.arc(0, 4, 28, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = primaryColor;
  ctx.stroke();

  // Inner compass star
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? 15 : 6;
    const x = Math.cos(angle) * r;
    const y = 4 + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.restore();
}

function drawCornerOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scaleX: 1 | -1,
  scaleY: 1 | -1,
  strokeColor: string,
  accentColor: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3;

  // Outer L-bracket
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.lineTo(0, 0);
  ctx.lineTo(74, 0);
  ctx.stroke();

  // Inner geometric step
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 56);
  ctx.lineTo(14, 14);
  ctx.lineTo(56, 14);
  ctx.stroke();

  // Accent diamond
  ctx.beginPath();
  ctx.moveTo(28, 22);
  ctx.lineTo(34, 28);
  ctx.lineTo(28, 34);
  ctx.lineTo(22, 28);
  ctx.closePath();
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.restore();
}

function drawEmbossedSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  levelId: LearnerCEFRLevel,
  stars: number,
  isCompleted: boolean,
  goldStart: string,
  goldEnd: string,
  innerBg: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle drop shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;

  // Ribbon tails behind seal
  const ribbonGrad = ctx.createLinearGradient(0, 20, 0, 145);
  ribbonGrad.addColorStop(0, goldEnd);
  ribbonGrad.addColorStop(1, '#92400E');
  ctx.fillStyle = ribbonGrad;

  // Left ribbon
  ctx.beginPath();
  ctx.moveTo(-46, 52);
  ctx.lineTo(-76, 146);
  ctx.lineTo(-42, 128);
  ctx.lineTo(-14, 152);
  ctx.lineTo(-6, 62);
  ctx.closePath();
  ctx.fill();

  // Right ribbon
  ctx.beginPath();
  ctx.moveTo(46, 52);
  ctx.lineTo(76, 146);
  ctx.lineTo(42, 128);
  ctx.lineTo(14, 152);
  ctx.lineTo(6, 62);
  ctx.closePath();
  ctx.fill();

  // Starburst serrated outer seal (28 points)
  const points = 28;
  const outerR = 96;
  const innerR = 85;
  const sealGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
  sealGrad.addColorStop(0, goldStart);
  sealGrad.addColorStop(0.5, '#F59E0B');
  sealGrad.addColorStop(1, goldEnd);

  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = sealGrad;
  ctx.fill();

  ctx.shadowColor = 'transparent';

  // Inner concentric seal rings
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fillStyle = innerBg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = goldStart;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = goldStart;
  ctx.stroke();
  ctx.setLineDash([]);

  // Top label inside seal
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = goldStart;
  ctx.font = `700 15px ${FONT_SANS}`;
  ctx.fillText(isCompleted ? 'CEFR VERIFIED' : 'CEFR TRACK', 0, -34);

  // Center bold CEFR level
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 44px ${FONT_SERIF}`;
  ctx.fillText(levelId, 0, 4);

  // Star row below level
  const starSpacing = 17;
  const startX = -((stars - 1) * starSpacing) / 2;
  ctx.fillStyle = goldStart;
  ctx.font = `700 16px ${FONT_SANS}`;
  for (let s = 0; s < stars; s += 1) {
    ctx.fillText('★', startX + s * starSpacing, 38);
  }

  ctx.restore();
}

function drawCalligraphicSignature(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baselineY: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2;

  // Flowing "VanBien" stylized cursive signature
  ctx.beginPath();
  ctx.moveTo(cx - 102, baselineY - 34);
  ctx.bezierCurveTo(cx - 88, baselineY - 4, cx - 76, baselineY - 2, cx - 64, baselineY - 40);
  ctx.bezierCurveTo(cx - 56, baselineY - 12, cx - 44, baselineY - 10, cx - 34, baselineY - 24);
  ctx.bezierCurveTo(cx - 26, baselineY - 12, cx - 14, baselineY - 28, cx - 4, baselineY - 14);
  ctx.bezierCurveTo(cx + 8, baselineY - 46, cx + 18, baselineY - 44, cx + 16, baselineY - 12);
  ctx.bezierCurveTo(cx + 28, baselineY - 32, cx + 44, baselineY - 28, cx + 38, baselineY - 14);
  ctx.bezierCurveTo(cx + 50, baselineY - 24, cx + 64, baselineY - 22, cx + 72, baselineY - 12);
  ctx.bezierCurveTo(cx + 84, baselineY - 22, cx + 96, baselineY - 14, cx + 108, baselineY - 18);
  ctx.stroke();

  // Subtle flourish underline
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(cx - 72, baselineY - 2);
  ctx.quadraticCurveTo(cx + 6, baselineY - 10, cx + 92, baselineY - 3);
  ctx.stroke();

  ctx.restore();
}

interface ThemePalette {
  bgStart: string;
  bgEnd: string;
  innerSurface: string;
  outerFrame: string;
  innerFrame: string;
  accent: string;
  goldPrimary: string;
  goldDeep: string;
  headingText: string;
  bodyText: string;
  mutedText: string;
  divider: string;
  metricBg: string;
  metricBorder: string;
  sealInnerBg: string;
  signatureInk: string;
}

function getThemePalette(theme: CertificateThemeId, levelAccent: string): ThemePalette {
  if (theme === 'cockpit_navy') {
    return {
      bgStart: '#07111F',
      bgEnd: '#0E223D',
      innerSurface: 'rgba(13, 28, 48, 0.72)',
      outerFrame: '#D97706',
      innerFrame: 'rgba(253, 224, 71, 0.45)',
      accent: '#FF8524',
      goldPrimary: '#FDE047',
      goldDeep: '#B45309',
      headingText: '#FFFFFF',
      bodyText: '#E2E8F0',
      mutedText: '#94A3B8',
      divider: 'rgba(251, 191, 36, 0.35)',
      metricBg: 'rgba(15, 23, 42, 0.65)',
      metricBorder: 'rgba(251, 191, 36, 0.25)',
      sealInnerBg: '#0B192E',
      signatureInk: '#FDE68A',
    };
  }
  if (theme === 'modern_editorial') {
    return {
      bgStart: '#FFFFFF',
      bgEnd: '#F8FAFC',
      innerSurface: '#FFFFFF',
      outerFrame: '#0F172A',
      innerFrame: '#CBD5E1',
      accent: levelAccent,
      goldPrimary: '#F59E0B',
      goldDeep: '#B45309',
      headingText: '#0F172A',
      bodyText: '#334155',
      mutedText: '#64748B',
      divider: '#E2E8F0',
      metricBg: '#F8FAFC',
      metricBorder: '#E2E8F0',
      sealInnerBg: '#0F172A',
      signatureInk: '#0F172A',
    };
  }
  // classic_ivory (default heirloom ivory & gold)
  return {
    bgStart: '#FFFDF7',
    bgEnd: '#F8F2E4',
    innerSurface: 'rgba(255, 255, 255, 0.55)',
    outerFrame: '#9A6B20',
    innerFrame: '#C99A49',
    accent: '#D94E00',
    goldPrimary: '#FCD34D',
    goldDeep: '#92400E',
    headingText: '#0B192E',
    bodyText: '#273549',
    mutedText: '#64748B',
    divider: 'rgba(154, 107, 32, 0.35)',
    metricBg: 'rgba(255, 255, 255, 0.78)',
    metricBorder: 'rgba(180, 130, 52, 0.32)',
    sealInnerBg: '#0B192E',
    signatureInk: '#0B192E',
  };
}

/**
 * Renders the full 2400x1700 high-DPI CEFR Course Completion Certificate onto any target Canvas.
 * Used identically for both the live preview canvas and the exported PNG/PDF files.
 */
export function renderCefrCertificateToCanvas(
  canvas: HTMLCanvasElement,
  input: CefrCertificateRenderInput
): { serialCode: string } {
  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ vẽ chứng chỉ trên Canvas.');
  }

  const { metrics, theme, language } = input;
  const issuedDate = input.issuedDate ?? metrics.completedAtDate ?? new Date();
  const recipientName = (input.recipientName || 'Học viên Pilot').trim();
  const serialCode = buildCertificateSerialCode(input.uid, metrics.levelId, issuedDate);
  const p = getThemePalette(theme, metrics.accentHex);
  const cx = CERT_WIDTH / 2;

  // 1. Background Field
  const bgGrad = ctx.createLinearGradient(0, 0, CERT_WIDTH, CERT_HEIGHT);
  bgGrad.addColorStop(0, p.bgStart);
  bgGrad.addColorStop(1, p.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);

  // Subtle architectural radial highlight in top center
  const radGrad = ctx.createRadialGradient(cx, 380, 40, cx, 620, 1180);
  radGrad.addColorStop(
    0,
    theme === 'cockpit_navy' ? 'rgba(255, 133, 36, 0.12)' : 'rgba(217, 119, 6, 0.06)'
  );
  radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);

  // Modern editorial top heraldic bar
  if (theme === 'modern_editorial') {
    ctx.fillStyle = metrics.accentHex;
    ctx.fillRect(0, 0, CERT_WIDTH, 22);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, CERT_HEIGHT - 14, CERT_WIDTH, 14);
  }

  // 2. Layered Precision Borders & Corner Filigree
  const mOuter = 68;
  const mInner = 96;
  ctx.strokeStyle = p.outerFrame;
  ctx.lineWidth = theme === 'modern_editorial' ? 4 : 7;
  ctx.strokeRect(mOuter, mOuter, CERT_WIDTH - mOuter * 2, CERT_HEIGHT - mOuter * 2);

  ctx.strokeStyle = p.innerFrame;
  ctx.lineWidth = 2;
  ctx.strokeRect(mInner, mInner, CERT_WIDTH - mInner * 2, CERT_HEIGHT - mInner * 2);

  // Subtle guilloche dot perimeter inside inner border
  ctx.save();
  ctx.strokeStyle = p.divider;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 10]);
  ctx.strokeRect(mInner + 14, mInner + 14, CERT_WIDTH - (mInner + 14) * 2, CERT_HEIGHT - (mInner + 14) * 2);
  ctx.restore();

  // Four corner ornaments
  const cOff = mInner + 24;
  drawCornerOrnament(ctx, cOff, cOff, 1, 1, p.outerFrame, p.accent);
  drawCornerOrnament(ctx, CERT_WIDTH - cOff, cOff, -1, 1, p.outerFrame, p.accent);
  drawCornerOrnament(ctx, cOff, CERT_HEIGHT - cOff, 1, -1, p.outerFrame, p.accent);
  drawCornerOrnament(ctx, CERT_WIDTH - cOff, CERT_HEIGHT - cOff, -1, -1, p.outerFrame, p.accent);

  // 3. Top Institutional Emblem & Brand Wordmark
  drawAviationWingsEmblem(ctx, cx, 198, p.outerFrame, p.accent);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = p.accent;
  ctx.font = `700 22px ${FONT_SANS}`;
  const academyHeader =
    language === 'en'
      ? 'PILOT ENGLISH ACADEMY · CEFR CURRICULUM'
      : 'HỌC TIẾNG ANH CÙNG CẬU BÉ PILOT · HỌC VIỆN ANH NGỮ CEFR';
  ctx.fillText(academyHeader, cx, 266);

  // 4. Primary Certificate Display Title
  const mainTitle =
    language === 'en'
      ? metrics.isCompleted
        ? 'CERTIFICATE OF COMPLETION'
        : 'CERTIFICATE OF LEARNING PROGRESS'
      : metrics.isCompleted
        ? 'CHỨNG CHỈ HOÀN THÀNH KHÓA HỌC'
        : 'CHỨNG NHẬN TIẾN ĐỘ KHÓA HỌC';

  ctx.fillStyle = p.headingText;
  ctx.font = `700 72px ${FONT_SERIF}`;
  ctx.fillText(mainTitle, cx, 354);

  if (language === 'bilingual') {
    ctx.fillStyle = p.mutedText;
    ctx.font = `600 24px ${FONT_SANS}`;
    ctx.fillText(
      metrics.isCompleted
        ? 'OFFICIAL CEFR COURSE COMPLETION CERTIFICATE'
        : 'CEFR COURSE PROGRESS & ACHIEVEMENT RECORD',
      cx,
      416
    );
  }

  // Ornamental gold rule under title
  ctx.strokeStyle = p.divider;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 320, 452);
  ctx.lineTo(cx - 28, 452);
  ctx.moveTo(cx + 28, 452);
  ctx.lineTo(cx + 320, 452);
  ctx.stroke();

  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.moveTo(cx, 443);
  ctx.lineTo(cx + 9, 452);
  ctx.lineTo(cx, 461);
  ctx.lineTo(cx - 9, 452);
  ctx.closePath();
  ctx.fill();

  // 5. Presentation Lead-in & Recipient Full Name
  ctx.fillStyle = p.mutedText;
  ctx.font = `italic 400 28px ${FONT_SERIF}`;
  const presentedText =
    language === 'en'
      ? 'This certificate is proudly presented to'
      : language === 'bilingual'
        ? 'Trân trọng trao tặng học viên · Proudly presented to'
        : 'Trân trọng chứng nhận và trao tặng học viên';
  ctx.fillText(presentedText, cx, 514);

  // Auto-scale recipient name cleanly if very long
  let nameFontSize = 86;
  ctx.font = `700 ${nameFontSize}px ${FONT_SERIF}`;
  while (ctx.measureText(recipientName).width > 1760 && nameFontSize > 48) {
    nameFontSize -= 4;
    ctx.font = `700 ${nameFontSize}px ${FONT_SERIF}`;
  }
  ctx.fillStyle = p.headingText;
  ctx.fillText(recipientName, cx, 610);

  // Underline below recipient name
  const nameLineHalf = Math.min(620, Math.max(300, ctx.measureText(recipientName).width / 2 + 60));
  ctx.strokeStyle = p.outerFrame;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - nameLineHalf, 672);
  ctx.lineTo(cx + nameLineHalf, 672);
  ctx.stroke();

  // 6. Course Achievement Proclamation + CEFR Level Focus Band
  ctx.fillStyle = p.bodyText;
  ctx.font = `500 28px ${FONT_SANS}`;
  const courseLead =
    language === 'en'
      ? metrics.isCompleted
        ? 'For successfully completing all curriculum requirements of the English proficiency course:'
        : `For active learning progress (${metrics.completionPercent}%) in the English proficiency course:`
      : metrics.isCompleted
        ? 'Đã hoàn thành xuất sắc toàn bộ chương trình đào tạo và kiểm tra năng lực Tiếng Anh chuẩn Khung tham chiếu Châu Âu:'
        : `Đã ghi nhận tiến độ học tập (${metrics.completionPercent}%) trong chương trình Tiếng Anh chuẩn Khung tham chiếu Châu Âu:`;
  wrapCenteredText(ctx, courseLead, cx, 728, 1780, 40, 2);

  // CEFR Level Showcase Box (Single Elevation, Crisp Border)
  const bandW = 1320;
  const bandH = 128;
  const bandX = cx - bandW / 2;
  const bandY = 812;
  drawRoundedRect(ctx, bandX, bandY, bandW, bandH, 18);
  ctx.fillStyle = p.metricBg;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = p.metricBorder;
  ctx.stroke();

  // Left CEFR Level Emblem inside Band
  drawRoundedRect(ctx, bandX + 20, bandY + 20, 152, bandH - 40, 12);
  ctx.fillStyle = metrics.accentHex;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 44px ${FONT_SANS}`;
  ctx.fillText(metrics.levelId, bandX + 96, bandY + bandH / 2 - 4);
  ctx.font = `700 13px ${FONT_SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText('CEFR LEVEL', bandX + 96, bandY + bandH / 2 + 27);

  // Center/Right Course Title inside Band
  ctx.textAlign = 'left';
  ctx.fillStyle = p.headingText;
  ctx.font = `800 36px ${FONT_SANS}`;
  const bandTitle =
    language === 'en'
      ? `CEFR ${metrics.levelNameEn}`
      : `Khóa học Tiếng Anh CEFR ${metrics.levelNameVi}`;
  ctx.fillText(bandTitle, bandX + 204, bandY + 46);

  ctx.fillStyle = p.mutedText;
  ctx.font = `600 22px ${FONT_SANS}`;
  const bandSub =
    language === 'en'
      ? `${metrics.cefrBandEn}  ·  Rank: ${metrics.badgeEnglishTag}  ·  Standing: ${metrics.honorsEn}`
      : language === 'bilingual'
        ? `${metrics.cefrBandEn}  ·  Danh hiệu: ${metrics.badgeTitleVi}  ·  Xếp loại: ${metrics.honorsVi}`
        : `Danh hiệu: ${metrics.badgeTitleVi}  ·  Cấp bậc: ${metrics.rankVi}  ·  Xếp loại: ${metrics.honorsVi}`;
  ctx.fillText(bandSub, bandX + 204, bandY + 88);

  // CEFR Competency Statement
  ctx.textAlign = 'center';
  ctx.fillStyle = p.bodyText;
  ctx.font = `italic 400 24px ${FONT_SERIF}`;
  const descriptor =
    language === 'en' ? metrics.cefrDescriptorEn : metrics.cefrDescriptorVi;
  wrapCenteredText(ctx, `"${descriptor}"`, cx, 988, 1740, 36, 2);

  // 7. 4-Column Verified Achievement Metrics Strip
  const stripW = 1760;
  const stripH = 114;
  const stripX = cx - stripW / 2;
  const stripY = 1074;
  const colW = stripW / 4;

  drawRoundedRect(ctx, stripX, stripY, stripW, stripH, 14);
  ctx.fillStyle = p.metricBg;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = p.metricBorder;
  ctx.stroke();

  const metricCells = [
    {
      label: language === 'en' ? 'LESSONS COMPLETED' : 'BÀI HỌC HOÀN THÀNH',
      value: `${metrics.completedLessons}/${metrics.totalLessons} (${metrics.completionPercent}%)`,
    },
    {
      label: language === 'en' ? 'VOCABULARY MASTERED' : 'TỪ VỰNG NẮM VỮNG',
      value: `${metrics.learnedVocab}/${metrics.totalVocab}`,
    },
    {
      label: language === 'en' ? 'AVERAGE QUIZ SCORE' : 'ĐIỂM KIỂM TRA TB',
      value: metrics.averageQuizScore > 0 ? `${metrics.averageQuizScore}%` : '—',
    },
    {
      label: language === 'en' ? 'DISTINCTION' : 'XẾP LOẠI',
      value: language === 'en' ? metrics.honorsEn : metrics.honorsVi,
    },
  ];

  metricCells.forEach((cell, idx) => {
    const cellCx = stripX + colW * idx + colW / 2;
    if (idx > 0) {
      ctx.strokeStyle = p.divider;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(stripX + colW * idx, stripY + 22);
      ctx.lineTo(stripX + colW * idx, stripY + stripH - 22);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = p.mutedText;
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillText(cell.label, cellCx, stripY + 36);

    ctx.fillStyle = idx === 3 ? p.accent : p.headingText;
    ctx.font = `800 30px ${FONT_SANS}`;
    ctx.fillText(cell.value, cellCx, stripY + 78);
  });

  // 8. Footer: Signature (Left) · Embossed Gold Seal (Center) · Date & Serial ID (Right)
  const footerY = 1365;

  // Left: Academic Director Signature
  const sigCx = 530;
  drawCalligraphicSignature(ctx, sigCx, footerY + 28, p.signatureInk);

  ctx.strokeStyle = p.divider;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sigCx - 210, footerY + 46);
  ctx.lineTo(sigCx + 210, footerY + 46);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = p.headingText;
  ctx.font = `800 24px ${FONT_SANS}`;
  ctx.fillText('VanBien', sigCx, footerY + 80);

  ctx.fillStyle = p.mutedText;
  ctx.font = `600 18px ${FONT_SANS}`;
  ctx.fillText(
    language === 'en'
      ? 'Founder & Academic Director · Pilot English'
      : 'Nhà sáng lập & Giám đốc Học thuật',
    sigCx,
    footerY + 112
  );

  // Center: Embossed Gold CEFR Seal
  drawEmbossedSeal(
    ctx,
    cx,
    footerY + 18,
    metrics.levelId,
    metrics.stars,
    metrics.isCompleted,
    p.goldPrimary,
    p.goldDeep,
    p.sealInnerBg
  );

  // Right: Issue Date & Verification Serial Code
  const rightCx = CERT_WIDTH - 530;
  ctx.textAlign = 'center';
  ctx.fillStyle = p.headingText;
  ctx.font = `700 26px ${FONT_SERIF}`;
  ctx.fillText(
    language === 'en' ? formatDateEn(issuedDate) : formatDateVi(issuedDate),
    rightCx,
    footerY + 14
  );

  ctx.strokeStyle = p.divider;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rightCx - 210, footerY + 46);
  ctx.lineTo(rightCx + 210, footerY + 46);
  ctx.stroke();

  ctx.fillStyle = p.mutedText;
  ctx.font = `600 18px ${FONT_SANS}`;
  ctx.fillText(
    language === 'en' ? 'Date of Issuance' : 'Ngày cấp chứng chỉ',
    rightCx,
    footerY + 78
  );

  ctx.fillStyle = p.accent;
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillText(`ID: ${serialCode}`, rightCx, footerY + 112);

  // Bottom Quiet Copyright Line
  ctx.textAlign = 'center';
  ctx.fillStyle = p.mutedText;
  ctx.font = `500 16px ${FONT_SANS}`;
  ctx.fillText(
    `${APP_BRAND.fullName} · ${APP_BRAND.copyright}`,
    cx,
    CERT_HEIGHT - 122
  );

  return { serialCode };
}

function sanitizeFileSlug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'Hoc-vien'
  );
}

async function ensureFontsLoaded(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly with fallback font stack
    }
  }
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Generates and downloads a lossless 2400x1700 PNG image of the CEFR Certificate.
 */
export async function downloadCefrCertificatePng(
  input: CefrCertificateRenderInput
): Promise<{ filename: string; serialCode: string }> {
  await ensureFontsLoaded();
  const canvas = document.createElement('canvas');
  const { serialCode } = renderCefrCertificateToCanvas(canvas, input);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Không thể xuất file hình ảnh PNG.'));
      },
      'image/png',
      1.0
    );
  });

  const slug = sanitizeFileSlug(input.recipientName);
  const filename = `Chung-chi-CEFR-${input.metrics.levelId}-${slug}.png`;
  triggerBlobDownload(blob, filename);
  return { filename, serialCode };
}

/**
 * Generates and downloads a print-ready A4 Landscape PDF of the CEFR Certificate.
 */
export async function downloadCefrCertificatePdf(
  input: CefrCertificateRenderInput
): Promise<{ filename: string; serialCode: string }> {
  await ensureFontsLoaded();
  const canvas = document.createElement('canvas');
  const { serialCode } = renderCefrCertificateToCanvas(canvas, input);

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const imgData = canvas.toDataURL('image/png', 1.0);
  const pageWidth = pdf.internal.pageSize.getWidth(); // 297mm
  const pageHeight = pdf.internal.pageSize.getHeight(); // 210mm
  pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');

  const slug = sanitizeFileSlug(input.recipientName);
  const filename = `Chung-chi-CEFR-${input.metrics.levelId}-${slug}.pdf`;
  pdf.save(filename);
  return { filename, serialCode };
}

export function pickDefaultCertificateLevel(
  allMetrics: CefrLevelCertificateMetrics[],
  profile?: UserProfile | null
): LearnerCEFRLevel {
  // Prefer highest completed CEFR level first
  for (let i = allMetrics.length - 1; i >= 0; i -= 1) {
    if (allMetrics[i].isCompleted) {
      return allMetrics[i].levelId;
    }
  }
  // Otherwise prefer learner's current CEFR level or highest-progress level
  if (profile?.currentLevel) {
    const match = allMetrics.find((m) => m.levelId === profile.currentLevel);
    if (match) return match.levelId;
  }
  const bestProgress = [...allMetrics].sort((a, b) => b.completionPercent - a.completionPercent)[0];
  return bestProgress?.levelId ?? 'A1';
}
