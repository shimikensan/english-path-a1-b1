import { APP_BRAND } from '../data';
import type { PrivateClubDoc, PrivateClubRole } from '../types';
import {
  formatAccessDurationVi,
  formatTimestampVi,
  getLocalDateString,
  type IsoWeekInfo,
  type MonthWindowInfo,
} from './helpers';

export type ClubReportPeriod = 'week' | 'month' | 'all';

export interface ClubReportMemberInput {
  uid: string;
  displayName: string;
  clubRole: PrivateClubRole;
  currentLevel: string;
  totalExp: number;
  weeklyExpResolved: number;
  monthlyExpResolved: number;
  expLevel: number;
  expTitleVi: string;
  gemsCount: number;
  completedLessons: number;
  totalLessons: number;
  completionPercent: number;
  learnedVocabCount: number;
  averageQuizScore: number;
  streakDays: number;
  totalAccessSeconds?: number;
  isOnline: boolean;
  presenceDetail: string;
  globalRank: number;
  hasLeaderboardRecord: boolean;
}

export interface ClubReportInput {
  club: PrivateClubDoc;
  members: ClubReportMemberInput[];
  period: ClubReportPeriod;
  exporterName: string;
  exporterRoleLabel: string;
  weekInfo: IsoWeekInfo;
  monthInfo: MonthWindowInfo;
}

export interface RankedClubReportMember extends ClubReportMemberInput {
  rank: number;
  periodExp: number;
  roleLabelVi: string;
  accessSeconds: number;
  accessDurationText: string;
}

export interface BuiltPrivateClubReport {
  clubId: string;
  clubName: string;
  clubDescription: string;
  inviteCode: string;
  leaderName: string;
  exporterName: string;
  exporterRoleLabel: string;
  period: ClubReportPeriod;
  periodLabelVi: string;
  periodShortLabelVi: string;
  periodRangeLabelVi: string;
  exportedAtText: string;
  fileDateStamp: string;
  fileBaseName: string;
  memberCount: number;
  onlineCount: number;
  deputyCount: number;
  totalPeriodExp: number;
  avgPeriodExp: number;
  totalAllTimeExp: number;
  activeContributors: number;
  inactiveCount: number;
  avgCompletionPercent: number;
  totalLearnedVocab: number;
  totalGems: number;
  avgQuizScore: number;
  totalAccessSeconds: number;
  rankedMembers: RankedClubReportMember[];
  topThree: RankedClubReportMember[];
  inactiveMembers: RankedClubReportMember[];
}

function roleLabelVi(role: PrivateClubRole): string {
  if (role === 'leader') return 'Trưởng nhóm';
  if (role === 'deputy') return 'Phó nhóm';
  return 'Thành viên';
}

function slugifyVietnamese(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'private-club'
  );
}

function getPeriodMetadata(
  period: ClubReportPeriod,
  weekInfo: IsoWeekInfo,
  monthInfo: MonthWindowInfo
): {
  periodLabelVi: string;
  periodShortLabelVi: string;
  periodRangeLabelVi: string;
  filePeriodSlug: string;
} {
  if (period === 'week') {
    return {
      periodLabelVi: `Báo cáo Tuần ${weekInfo.weekNumber} (${weekInfo.rangeLabelVi})`,
      periodShortLabelVi: 'Tuần này',
      periodRangeLabelVi: `Tuần ${weekInfo.weekNumber} • ${weekInfo.rangeLabelVi}`,
      filePeriodSlug: `tuan-${weekInfo.weekKey.toLowerCase()}`,
    };
  }
  if (period === 'month') {
    return {
      periodLabelVi: `Báo cáo ${monthInfo.labelVi}`,
      periodShortLabelVi: 'Tháng này',
      periodRangeLabelVi: monthInfo.labelVi,
      filePeriodSlug: `thang-${monthInfo.monthKey}`,
    };
  }
  return {
    periodLabelVi: 'Báo cáo Tổng hợp (Tất cả thời gian)',
    periodShortLabelVi: 'Tổng hợp',
    periodRangeLabelVi: 'Toàn bộ lịch sử tích lũy',
    filePeriodSlug: 'tong-hop',
  };
}

export function buildPrivateClubReport(input: ClubReportInput): BuiltPrivateClubReport {
  const { club, members, period, exporterName, exporterRoleLabel, weekInfo, monthInfo } = input;
  const now = new Date();
  const fileDateStamp = getLocalDateString(now);
  const exportedAtText = formatTimestampVi(now.getTime());
  const meta = getPeriodMetadata(period, weekInfo, monthInfo);

  const sorted = [...members].sort((a, b) => {
    const aPrimary =
      period === 'week'
        ? a.weeklyExpResolved
        : period === 'month'
          ? a.monthlyExpResolved
          : a.totalExp;
    const bPrimary =
      period === 'week'
        ? b.weeklyExpResolved
        : period === 'month'
          ? b.monthlyExpResolved
          : b.totalExp;

    if (bPrimary !== aPrimary) return bPrimary - aPrimary;
    if (b.totalExp !== a.totalExp) return b.totalExp - a.totalExp;
    if (b.completionPercent !== a.completionPercent) {
      return b.completionPercent - a.completionPercent;
    }
    return a.displayName.localeCompare(b.displayName, 'vi');
  });

  const rankedMembers: RankedClubReportMember[] = sorted.map((m, idx) => {
    const periodExp =
      period === 'week'
        ? m.weeklyExpResolved
        : period === 'month'
          ? m.monthlyExpResolved
          : m.totalExp;
    const accessSeconds = Math.max(0, Math.floor(m.totalAccessSeconds ?? 0));
    return {
      ...m,
      rank: idx + 1,
      periodExp,
      roleLabelVi: roleLabelVi(m.clubRole),
      accessSeconds,
      accessDurationText: formatAccessDurationVi(accessSeconds),
    };
  });

  const memberCount = rankedMembers.length;
  const onlineCount = rankedMembers.filter((m) => m.isOnline).length;
  const deputyCount = rankedMembers.filter((m) => m.clubRole === 'deputy').length;
  const totalPeriodExp = rankedMembers.reduce((sum, m) => sum + m.periodExp, 0);
  const avgPeriodExp = memberCount > 0 ? Math.round(totalPeriodExp / memberCount) : 0;
  const totalAllTimeExp = rankedMembers.reduce((sum, m) => sum + m.totalExp, 0);
  const activeContributors = rankedMembers.filter((m) => m.periodExp > 0).length;
  const inactiveMembers = rankedMembers.filter((m) => m.periodExp === 0);
  const avgCompletionPercent =
    memberCount > 0
      ? Math.round(rankedMembers.reduce((sum, m) => sum + m.completionPercent, 0) / memberCount)
      : 0;
  const totalLearnedVocab = rankedMembers.reduce((sum, m) => sum + m.learnedVocabCount, 0);
  const totalGems = rankedMembers.reduce((sum, m) => sum + m.gemsCount, 0);
  const membersWithQuiz = rankedMembers.filter((m) => m.averageQuizScore > 0);
  const avgQuizScore =
    membersWithQuiz.length > 0
      ? Math.round(
          membersWithQuiz.reduce((sum, m) => sum + m.averageQuizScore, 0) / membersWithQuiz.length
        )
      : 0;
  const totalAccessSeconds = rankedMembers.reduce((sum, m) => sum + m.accessSeconds, 0);
  const topThree = rankedMembers.filter((m) => m.periodExp > 0).slice(0, 3);

  const fileBaseName = `bao-cao-club-${slugifyVietnamese(club.name)}-${meta.filePeriodSlug}-${fileDateStamp}`;

  return {
    clubId: club.clubId,
    clubName: club.name,
    clubDescription: club.description || '',
    inviteCode: club.inviteCode,
    leaderName: club.leaderName,
    exporterName,
    exporterRoleLabel,
    period,
    periodLabelVi: meta.periodLabelVi,
    periodShortLabelVi: meta.periodShortLabelVi,
    periodRangeLabelVi: meta.periodRangeLabelVi,
    exportedAtText,
    fileDateStamp,
    fileBaseName,
    memberCount,
    onlineCount,
    deputyCount,
    totalPeriodExp,
    avgPeriodExp,
    totalAllTimeExp,
    activeContributors,
    inactiveCount: inactiveMembers.length,
    avgCompletionPercent,
    totalLearnedVocab,
    totalGems,
    avgQuizScore,
    totalAccessSeconds,
    rankedMembers,
    topThree,
    inactiveMembers,
  };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  const str = String(value);
  // Protect Excel/Sheets from spreadsheet formula injection on arbitrary text
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

function toCsvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map(escapeCsvCell).join(',');
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Exports a UTF-8 BOM CSV file compatible with Microsoft Excel and Google Sheets.
 */
export function exportPrivateClubReportCsv(input: ClubReportInput): BuiltPrivateClubReport {
  const report = buildPrivateClubReport(input);
  const periodExpColLabel =
    report.period === 'week'
      ? 'Exp Tuần này'
      : report.period === 'month'
        ? 'Exp Tháng này'
        : 'Tổng Exp';

  const lines: string[] = [
    toCsvRow([`BÁO CÁO HOẠT ĐỘNG CLUB RIÊNG — ${APP_BRAND.fullName}`]),
    toCsvRow(['Tên Club', report.clubName]),
    toCsvRow(['Khẩu hiệu / Mô tả', report.clubDescription || 'Không có']),
    toCsvRow(['Mã tham gia Club', report.inviteCode]),
    toCsvRow(['Trưởng nhóm', report.leaderName]),
    toCsvRow(['Người xuất báo cáo', `${report.exporterName} (${report.exporterRoleLabel})`]),
    toCsvRow(['Kỳ báo cáo', report.periodLabelVi]),
    toCsvRow(['Thời điểm xuất', report.exportedAtText]),
    '',
    toCsvRow(['I. TỔNG QUAN CHỈ SỐ CLUB']),
    toCsvRow(['Chỉ số', 'Giá trị']),
    toCsvRow(['Tổng số thành viên', report.memberCount]),
    toCsvRow(['Số Phó nhóm', report.deputyCount]),
    toCsvRow(['Đang trực tuyến lúc xuất', report.onlineCount]),
    toCsvRow([`Tổng Exp nhóm (${report.periodShortLabelVi})`, report.totalPeriodExp]),
    toCsvRow([`Exp trung bình / thành viên (${report.periodShortLabelVi})`, report.avgPeriodExp]),
    toCsvRow(['Tổng Exp tích lũy toàn thời gian', report.totalAllTimeExp]),
    toCsvRow([
      `Thành viên tích cực (có Exp ${report.periodShortLabelVi})`,
      `${report.activeContributors}/${report.memberCount}`,
    ]),
    toCsvRow([`Thành viên chưa có Exp (${report.periodShortLabelVi})`, report.inactiveCount]),
    toCsvRow(['Tỉ lệ hoàn thành bài học trung bình (%)', report.avgCompletionPercent]),
    toCsvRow(['Điểm Quiz trung bình (%)', report.avgQuizScore]),
    toCsvRow(['Tổng từ vựng đã học của Club', report.totalLearnedVocab]),
    toCsvRow(['Tổng Ngọc Phi Công hiện có', report.totalGems]),
    toCsvRow(['Tổng thời gian học ghi nhận', formatAccessDurationVi(report.totalAccessSeconds)]),
    '',
    toCsvRow([`II. BẢNG XẾP HẠNG & CHI TIẾT THÀNH VIÊN (${report.periodRangeLabelVi})`]),
    toCsvRow([
      'Hạng',
      'Họ và tên',
      'Vai trò',
      'Trình độ CEFR',
      periodExpColLabel,
      'Exp Tuần này',
      'Exp Tháng này',
      'Tổng Exp',
      'Cấp độ (Lv)',
      'Danh hiệu',
      'Ngọc Phi Công',
      'Bài hoàn thành',
      'Tổng bài',
      'Tỉ lệ hoàn thành (%)',
      'Từ vựng đã học',
      'Điểm Quiz TB (%)',
      'Chuỗi ngày (Streak)',
      'Thời gian học',
      'Trạng thái hoạt động',
      'Hạng toàn hệ thống',
    ]),
    ...report.rankedMembers.map((m) =>
      toCsvRow([
        m.rank,
        m.displayName,
        m.roleLabelVi,
        m.currentLevel,
        m.periodExp,
        m.weeklyExpResolved,
        m.monthlyExpResolved,
        m.totalExp,
        m.expLevel,
        m.expTitleVi,
        m.gemsCount,
        m.completedLessons,
        m.totalLessons,
        m.completionPercent,
        m.learnedVocabCount,
        m.averageQuizScore,
        m.streakDays,
        m.accessDurationText,
        m.isOnline ? `Trực tuyến (${m.presenceDetail})` : m.presenceDetail,
        m.hasLeaderboardRecord ? m.globalRank : 'Chưa đồng bộ',
      ])
    ),
  ];

  if (report.inactiveMembers.length > 0) {
    lines.push(
      '',
      toCsvRow([
        `III. DANH SÁCH THÀNH VIÊN CHƯA CÓ EXP (${report.periodShortLabelVi.toUpperCase()})`,
      ]),
      toCsvRow(['STT', 'Họ và tên', 'Vai trò', 'Tổng Exp tích lũy', 'Hoạt động gần nhất']),
      ...report.inactiveMembers.map((m, i) =>
        toCsvRow([i + 1, m.displayName, m.roleLabelVi, m.totalExp, m.presenceDetail])
      )
    );
  }

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, `${report.fileBaseName}.csv`);
  return report;
}

/**
 * Generates a clean formatted Vietnamese text summary ready to copy & paste into Zalo/Messenger/Club posts.
 */
export function buildPrivateClubTextSummary(input: ClubReportInput): string {
  const report = buildPrivateClubReport(input);
  const lines: string[] = [
    `📊 BÁO CÁO CLUB: ${report.clubName.toUpperCase()}`,
    `🗓 Kỳ báo cáo: ${report.periodRangeLabelVi}`,
    `👤 Người lập: ${report.exporterName} (${report.exporterRoleLabel}) • ${report.exportedAtText}`,
    '',
    '📈 TỔNG QUAN NHÓM:',
    `• Thành viên: ${report.memberCount} người (${report.activeContributors} tích cực / ${report.inactiveCount} chưa có Exp)`,
    `• Tổng Exp (${report.periodShortLabelVi}): +${report.totalPeriodExp.toLocaleString('vi-VN')} Exp (TB ${report.avgPeriodExp.toLocaleString('vi-VN')} Exp/người)`,
    `• Tiến độ bài học TB: ${report.avgCompletionPercent}% • Tổng từ vựng: ${report.totalLearnedVocab.toLocaleString('vi-VN')} từ`,
    `• Điểm Quiz TB: ${report.avgQuizScore}% • Tổng Ngọc: ${report.totalGems.toLocaleString('vi-VN')}`,
  ];

  if (report.topThree.length > 0) {
    const medals = ['🥇', '🥈', '🥉'];
    lines.push('', `🏆 TOP VINH DANH (${report.periodShortLabelVi.toUpperCase()}):`);
    report.topThree.forEach((m, idx) => {
      lines.push(
        `${medals[idx] ?? `#${idx + 1}`} ${m.displayName} (${m.roleLabelVi}): +${m.periodExp.toLocaleString('vi-VN')} Exp • Lv.${m.expLevel} • ${m.completionPercent}% bài học`
      );
    });
  }

  if (report.inactiveMembers.length > 0) {
    const previewNames = report.inactiveMembers
      .slice(0, 12)
      .map((m) => m.displayName)
      .join(', ');
    const more =
      report.inactiveMembers.length > 12
        ? ` (+${report.inactiveMembers.length - 12} người khác)`
        : '';
    lines.push(
      '',
      `⏰ CẦN NHẮC NHỞ (${report.inactiveMembers.length} thành viên chưa có Exp ${report.periodShortLabelVi}):`,
      `${previewNames}${more}`
    );
  }

  lines.push('', `— Xuất từ ${APP_BRAND.fullName}`);
  return lines.join('\n');
}

// ============================================================================
// High-Resolution A4 Canvas -> Multi-page PDF Renderer (Crisp Vietnamese)
// ============================================================================
const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN_X = 64;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FONT_SANS = '"Plus Jakarta Sans", "Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", sans-serif';

interface CanvasPage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

function createA4CanvasPage(): CanvasPage {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể khởi tạo bộ vẽ PDF trên trình duyệt này.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  return { canvas, ctx };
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
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + ellipsis).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return text.slice(0, lo) + ellipsis;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) {
    lines.length = maxLines;
  }
  if (lines.length === maxLines) {
    lines[maxLines - 1] = truncateText(ctx, lines[maxLines - 1], maxWidth);
  }
  return lines;
}

function drawContinuationHeader(
  ctx: CanvasRenderingContext2D,
  report: BuiltPrivateClubReport,
  subtitle: string
): number {
  ctx.fillStyle = '#0B192E';
  ctx.fillRect(0, 0, PAGE_W, 88);
  ctx.fillStyle = '#FF6B00';
  ctx.fillRect(0, 88, PAGE_W, 4);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillText(truncateText(ctx, `BÁO CÁO CLUB: ${report.clubName}`, 740), MARGIN_X, 44);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 15px ${FONT_SANS}`;
  ctx.fillText(subtitle, MARGIN_X, 70);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDBA74';
  ctx.font = `600 16px ${FONT_SANS}`;
  ctx.fillText(report.periodRangeLabelVi, PAGE_W - MARGIN_X, 46);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 14px ${FONT_SANS}`;
  ctx.fillText(report.exportedAtText, PAGE_W - MARGIN_X, 68);
  ctx.textAlign = 'left';

  return 126;
}

function drawTableHeader(
  ctx: CanvasRenderingContext2D,
  y: number,
  period: ClubReportPeriod
): number {
  drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 42, 8);
  ctx.fillStyle = '#0B192E';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 14px ${FONT_SANS}`;
  const midY = y + 26;

  ctx.fillText('HẠNG', MARGIN_X + 14, midY);
  ctx.fillText('THÀNH VIÊN & VAI TRÒ', MARGIN_X + 74, midY);
  ctx.fillText('CEFR', MARGIN_X + 368, midY);
  ctx.textAlign = 'right';
  ctx.fillText(period === 'week' ? 'EXP TUẦN ★' : 'EXP TUẦN', MARGIN_X + 528, midY);
  ctx.fillText(period === 'month' ? 'EXP THÁNG ★' : 'EXP THÁNG', MARGIN_X + 648, midY);
  ctx.fillText(period === 'all' ? 'TỔNG EXP ★' : 'TỔNG EXP', MARGIN_X + 776, midY);
  ctx.fillText('TIẾN ĐỘ / TỪ', MARGIN_X + 932, midY);
  ctx.fillText('THỜI GIAN / HOẠT ĐỘNG', MARGIN_X + CONTENT_W - 14, midY);
  ctx.textAlign = 'left';

  return y + 48;
}

function drawPageFooters(pages: CanvasPage[], report: BuiltPrivateClubReport) {
  const total = pages.length;
  pages.forEach((page, idx) => {
    const { ctx } = page;
    const footerY = PAGE_H - 54;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, footerY - 16);
    ctx.lineTo(PAGE_W - MARGIN_X, footerY - 16);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = `500 14px ${FONT_SANS}`;
    ctx.fillText(
      `${APP_BRAND.shortName} • Báo cáo Club "${truncateText(ctx, report.clubName, 420)}" • Xuất bởi ${report.exporterName} (${report.exporterRoleLabel})`,
      MARGIN_X,
      footerY + 8
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#334155';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillText(`Trang ${idx + 1} / ${total}`, PAGE_W - MARGIN_X, footerY + 8);
    ctx.textAlign = 'left';
  });
}

/**
 * Generates and downloads a multi-page A4 PDF report with crisp Vietnamese typography.
 */
export async function exportPrivateClubReportPdf(
  input: ClubReportInput
): Promise<BuiltPrivateClubReport> {
  const report = buildPrivateClubReport(input);
  const pages: CanvasPage[] = [];
  let page = createA4CanvasPage();
  pages.push(page);
  let { ctx } = page;

  // 1. Executive Header Banner
  ctx.fillStyle = '#0B192E';
  ctx.fillRect(0, 0, PAGE_W, 212);
  ctx.fillStyle = '#FF6B00';
  ctx.fillRect(0, 212, PAGE_W, 6);

  // Period Tag
  drawRoundedRect(ctx, MARGIN_X, 30, 310, 30, 6);
  ctx.fillStyle = 'rgba(255, 107, 0, 0.18)';
  ctx.fill();
  ctx.fillStyle = '#FDBA74';
  ctx.font = `700 14px ${FONT_SANS}`;
  ctx.fillText(report.periodRangeLabelVi.toUpperCase(), MARGIN_X + 14, 50);

  // Club Name
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 34px ${FONT_SANS}`;
  ctx.fillText(truncateText(ctx, `BÁO CÁO CLUB: ${report.clubName}`, CONTENT_W - 220), MARGIN_X, 102);

  // Motto / description
  ctx.fillStyle = '#CBD5E1';
  ctx.font = `500 17px ${FONT_SANS}`;
  const subtitleText = report.clubDescription
    ? report.clubDescription
    : `Báo cáo tổng hợp tiến độ học tập & đóng góp Exp của ${report.memberCount} thành viên.`;
  ctx.fillText(truncateText(ctx, subtitleText, CONTENT_W - 220), MARGIN_X, 134);

  // Meta row
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 15px ${FONT_SANS}`;
  ctx.fillText(
    `Trưởng nhóm: ${report.leaderName}   •   Người xuất: ${report.exporterName} (${report.exporterRoleLabel})   •   Mã Club: ${report.inviteCode}`,
    MARGIN_X,
    176
  );

  // Right export timestamp badge
  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.fillText('THỜI ĐIỂM XUẤT BÁO CÁO', PAGE_W - MARGIN_X, 46);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 18px ${FONT_SANS}`;
  ctx.fillText(report.exportedAtText, PAGE_W - MARGIN_X, 72);
  ctx.fillStyle = '#FF6B00';
  ctx.font = `700 15px ${FONT_SANS}`;
  ctx.fillText(APP_BRAND.shortName, PAGE_W - MARGIN_X, 102);
  ctx.textAlign = 'left';

  let y = 248;

  // 2. KPI Cards Strip (4 cards)
  const kpiGap = 16;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiH = 108;
  const kpis = [
    {
      label: `TỔNG EXP (${report.periodShortLabelVi.toUpperCase()})`,
      value: `+${report.totalPeriodExp.toLocaleString('vi-VN')}`,
      sub: `TB ${report.avgPeriodExp.toLocaleString('vi-VN')} Exp / người`,
      accent: '#FF6B00',
    },
    {
      label: 'THÀNH VIÊN TÍCH CỰC',
      value: `${report.activeContributors} / ${report.memberCount}`,
      sub: `${report.inactiveCount} chưa có Exp • ${report.onlineCount} trực tuyến`,
      accent: '#059669',
    },
    {
      label: 'TIẾN ĐỘ HỌC TẬP TB',
      value: `${report.avgCompletionPercent}%`,
      sub: `${report.totalLearnedVocab.toLocaleString('vi-VN')} từ vựng • Quiz TB ${report.avgQuizScore}%`,
      accent: '#2563EB',
    },
    {
      label: 'TỔNG EXP TÍCH LŨY',
      value: report.totalAllTimeExp.toLocaleString('vi-VN'),
      sub: `${report.totalGems.toLocaleString('vi-VN')} Ngọc • ${formatAccessDurationVi(report.totalAccessSeconds)}`,
      accent: '#7C3AED',
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = MARGIN_X + idx * (kpiW + kpiGap);
    drawRoundedRect(ctx, x, y, kpiW, kpiH, 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Accent bar
    drawRoundedRect(ctx, x, y, 6, kpiH, 3);
    ctx.fillStyle = kpi.accent;
    ctx.fill();

    ctx.fillStyle = '#64748B';
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillText(kpi.label, x + 20, y + 28);

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 28px ${FONT_SANS}`;
    ctx.fillText(truncateText(ctx, kpi.value, kpiW - 30), x + 20, y + 66);

    ctx.fillStyle = '#475569';
    ctx.font = `500 13px ${FONT_SANS}`;
    ctx.fillText(truncateText(ctx, kpi.sub, kpiW - 30), x + 20, y + 90);
  });

  y += kpiH + 28;

  // 3. Top 3 Vinh Danh Strip
  if (report.topThree.length > 0) {
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 18px ${FONT_SANS}`;
    ctx.fillText(`BẢNG VINH DANH TOP ${report.topThree.length} (${report.periodShortLabelVi.toUpperCase()})`, MARGIN_X, y);
    y += 16;

    const topGap = 16;
    const topW = (CONTENT_W - topGap * 2) / 3;
    const topH = 92;
    const medalStyles = [
      { badge: 'HẠNG 1', bg: '#FFFBEB', border: '#F59E0B', text: '#B45309' },
      { badge: 'HẠNG 2', bg: '#F8FAFC', border: '#94A3B8', text: '#334155' },
      { badge: 'HẠNG 3', bg: '#FFF7ED', border: '#EA580C', text: '#9A3412' },
    ];

    report.topThree.forEach((m, idx) => {
      const style = medalStyles[idx] ?? medalStyles[2];
      const x = MARGIN_X + idx * (topW + topGap);
      drawRoundedRect(ctx, x, y, topW, topH, 12);
      ctx.fillStyle = style.bg;
      ctx.fill();
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = style.text;
      ctx.font = `800 12px ${FONT_SANS}`;
      ctx.fillText(`${style.badge} • ${m.roleLabelVi.toUpperCase()}`, x + 16, y + 25);

      ctx.fillStyle = '#0F172A';
      ctx.font = `800 19px ${FONT_SANS}`;
      ctx.fillText(truncateText(ctx, m.displayName, topW - 32), x + 16, y + 53);

      ctx.fillStyle = '#D97706';
      ctx.font = `800 15px ${FONT_SANS}`;
      ctx.fillText(
        `+${m.periodExp.toLocaleString('vi-VN')} Exp`,
        x + 16,
        y + 77
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#475569';
      ctx.font = `600 13px ${FONT_SANS}`;
      ctx.fillText(`Lv.${m.expLevel} • ${m.completionPercent}%`, x + topW - 16, y + 77);
      ctx.textAlign = 'left';
    });

    y += topH + 30;
  }

  // 4. Member Ranking Table
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 18px ${FONT_SANS}`;
  ctx.fillText(
    `CHI TIẾT BẢNG XẾP HẠNG THÀNH VIÊN (${report.rankedMembers.length} người)`,
    MARGIN_X,
    y
  );
  y += 14;
  y = drawTableHeader(ctx, y, report.period);

  const ROW_H = 54;
  const MAX_Y = PAGE_H - 94;

  const ensureSpace = (neededHeight: number, repeatTableHeader: boolean) => {
    if (y + neededHeight <= MAX_Y) return;
    page = createA4CanvasPage();
    pages.push(page);
    ctx = page.ctx;
    y = drawContinuationHeader(
      ctx,
      report,
      `Bảng xếp hạng thành viên (tiếp theo) • ${report.rankedMembers.length} thành viên`
    );
    if (repeatTableHeader) {
      y = drawTableHeader(ctx, y, report.period);
    }
  };

  report.rankedMembers.forEach((m, idx) => {
    ensureSpace(ROW_H, true);

    if (idx % 2 === 1) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(MARGIN_X, y, CONTENT_W, ROW_H);
    }
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, y + ROW_H);
    ctx.lineTo(MARGIN_X + CONTENT_W, y + ROW_H);
    ctx.stroke();

    // Rank
    ctx.fillStyle = m.rank <= 3 ? '#EA580C' : '#475569';
    ctx.font = `800 16px ${FONT_SANS}`;
    ctx.fillText(`#${m.rank}`, MARGIN_X + 16, y + 32);

    // Name + Role
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.fillText(truncateText(ctx, m.displayName, 276), MARGIN_X + 74, y + 23);

    ctx.fillStyle =
      m.clubRole === 'leader'
        ? '#D97706'
        : m.clubRole === 'deputy'
          ? '#0284C7'
          : '#64748B';
    ctx.font = `600 12px ${FONT_SANS}`;
    ctx.fillText(`${m.roleLabelVi} • Lv.${m.expLevel} (${m.expTitleVi})`, MARGIN_X + 74, y + 42);

    // CEFR
    ctx.fillStyle = '#1E293B';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillText(m.currentLevel || 'A1', MARGIN_X + 372, y + 32);

    // Exp columns
    ctx.textAlign = 'right';
    ctx.fillStyle =
      report.period === 'week'
        ? m.weeklyExpResolved > 0
          ? '#D97706'
          : '#94A3B8'
        : '#334155';
    ctx.font = `${report.period === 'week' ? '800' : '600'} 14px ${FONT_SANS}`;
    ctx.fillText(
      m.weeklyExpResolved > 0 ? `+${m.weeklyExpResolved.toLocaleString('vi-VN')}` : '0',
      MARGIN_X + 528,
      y + 32
    );

    ctx.fillStyle =
      report.period === 'month'
        ? m.monthlyExpResolved > 0
          ? '#D97706'
          : '#94A3B8'
        : '#334155';
    ctx.font = `${report.period === 'month' ? '800' : '600'} 14px ${FONT_SANS}`;
    ctx.fillText(
      m.monthlyExpResolved > 0 ? `+${m.monthlyExpResolved.toLocaleString('vi-VN')}` : '0',
      MARGIN_X + 648,
      y + 32
    );

    ctx.fillStyle = report.period === 'all' ? '#D97706' : '#0F172A';
    ctx.font = `${report.period === 'all' ? '800' : '700'} 14px ${FONT_SANS}`;
    ctx.fillText(m.totalExp.toLocaleString('vi-VN'), MARGIN_X + 776, y + 25);
    ctx.fillStyle = '#0284C7';
    ctx.font = `600 12px ${FONT_SANS}`;
    ctx.fillText(`${m.gemsCount.toLocaleString('vi-VN')} Ngọc`, MARGIN_X + 776, y + 43);

    // Progress & Vocab
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillText(`${m.completionPercent}% (${m.completedLessons}/${m.totalLessons})`, MARGIN_X + 932, y + 25);
    ctx.fillStyle = '#64748B';
    ctx.font = `500 12px ${FONT_SANS}`;
    ctx.fillText(
      `${m.learnedVocabCount} từ • Quiz ${m.averageQuizScore}%`,
      MARGIN_X + 932,
      y + 43
    );

    // Time & presence
    ctx.fillStyle = '#0F172A';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillText(m.accessDurationText, MARGIN_X + CONTENT_W - 14, y + 25);
    ctx.fillStyle = m.isOnline ? '#059669' : '#64748B';
    ctx.font = `600 12px ${FONT_SANS}`;
    ctx.fillText(
      truncateText(ctx, m.isOnline ? 'Trực tuyến' : m.presenceDetail, 160),
      MARGIN_X + CONTENT_W - 14,
      y + 43
    );
    ctx.textAlign = 'left';

    y += ROW_H;
  });

  // 5. Inactive members callout box (for Leader & Deputy follow-up)
  if (report.inactiveMembers.length > 0) {
    ctx.font = `500 14px ${FONT_SANS}`;
    const namesJoined = report.inactiveMembers
      .map((m) => `${m.displayName} (${m.presenceDetail})`)
      .join('  •  ');
    const wrapped = wrapTextLines(ctx, namesJoined, CONTENT_W - 44, 5);
    const boxH = 56 + wrapped.length * 22;

    ensureSpace(boxH + 22, false);
    y += 22;

    drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, boxH, 12);
    ctx.fillStyle = '#FFF7ED';
    ctx.fill();
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#9A3412';
    ctx.font = `800 15px ${FONT_SANS}`;
    ctx.fillText(
      `THÀNH VIÊN CHƯA CÓ EXP (${report.periodShortLabelVi.toUpperCase()}) — ${report.inactiveMembers.length} NGƯỜI`,
      MARGIN_X + 20,
      y + 30
    );

    ctx.fillStyle = '#7C2D12';
    ctx.font = `500 14px ${FONT_SANS}`;
    wrapped.forEach((line, i) => {
      ctx.fillText(line, MARGIN_X + 20, y + 56 + i * 22);
    });
  }

  // Footers across all pages
  drawPageFooters(pages, report);

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  pages.forEach((p, idx) => {
    if (idx > 0) pdf.addPage('a4', 'portrait');
    const imgData = p.canvas.toDataURL('image/jpeg', 0.94);
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  pdf.save(`${report.fileBaseName}.pdf`);
  return report;
}
