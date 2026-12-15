import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Copy,
  Crown,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Shield,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { PrivateClubDoc } from '../types';
import type { IsoWeekInfo, MonthWindowInfo } from '../utils/helpers';
import {
  buildPrivateClubReport,
  buildPrivateClubTextSummary,
  exportPrivateClubReportCsv,
  exportPrivateClubReportPdf,
  type ClubReportMemberInput,
  type ClubReportPeriod,
} from '../utils/exportPrivateClubReport';
import { TabActiveIndicator } from './MotionTabTransition';

interface PrivateClubReportModalProps {
  club: PrivateClubDoc;
  members: ClubReportMemberInput[];
  exporterName: string;
  exporterRoleLabel: string;
  weekInfo: IsoWeekInfo;
  monthInfo: MonthWindowInfo;
  defaultPeriod?: 'week' | 'month';
  onClose: () => void;
  onNotify?: (message: string, type: 'success' | 'error' | 'info') => void;
}

const PERIOD_OPTIONS: Array<{ id: ClubReportPeriod; label: string }> = [
  { id: 'week', label: 'Tuần này' },
  { id: 'month', label: 'Tháng này' },
  { id: 'all', label: 'Tổng hợp' },
];

export function PrivateClubReportModal({
  club,
  members,
  exporterName,
  exporterRoleLabel,
  weekInfo,
  monthInfo,
  defaultPeriod = 'week',
  onClose,
  onNotify,
}: PrivateClubReportModalProps) {
  const [period, setPeriod] = useState<ClubReportPeriod>(defaultPeriod);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exportingPdf && !exportingCsv) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, exportingPdf, exportingCsv]);

  const reportInput = useMemo(
    () => ({
      club,
      members,
      period,
      exporterName,
      exporterRoleLabel,
      weekInfo,
      monthInfo,
    }),
    [club, members, period, exporterName, exporterRoleLabel, weekInfo, monthInfo]
  );

  const report = useMemo(() => buildPrivateClubReport(reportInput), [reportInput]);

  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setErrorMsg(null);
    setExportingPdf(true);
    try {
      const built = await exportPrivateClubReportPdf(reportInput);
      onNotify?.(
        `Đã tải báo cáo PDF (${built.periodShortLabelVi}) của Club "${built.clubName}".`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể xuất file PDF. Vui lòng thử lại.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadCsv = () => {
    if (exportingCsv) return;
    setErrorMsg(null);
    setExportingCsv(true);
    try {
      const built = exportPrivateClubReportCsv(reportInput);
      onNotify?.(
        `Đã tải bảng Excel (.CSV) (${built.periodShortLabelVi}) của Club "${built.clubName}".`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể xuất file CSV. Vui lòng thử lại.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleCopySummary = async () => {
    setErrorMsg(null);
    try {
      const text = buildPrivateClubTextSummary(reportInput);
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      onNotify?.('Đã sao chép bản tóm tắt báo cáo để dán vào Zalo / Thông báo nhóm.', 'success');
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      const msg = 'Trình duyệt không cho phép sao chép tự động. Bạn có thể tải file PDF hoặc CSV.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !exportingPdf && !exportingCsv) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Báo cáo hoạt động Club riêng"
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 bg-slate-900 text-white border-b border-slate-800 shrink-0">
          <div className="min-w-0 flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF6B00]/20 border border-[#FF6B00]/40 text-[#FF6B00] flex items-center justify-center shrink-0 mt-0.5">
              <FileBarChart2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                  Báo cáo Club: {club.name}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/30 text-[11px] font-bold text-amber-300">
                  {exporterRoleLabel === 'Trưởng nhóm' ? (
                    <Crown className="w-3 h-3" />
                  ) : (
                    <Shield className="w-3 h-3" />
                  )}
                  {exporterRoleLabel}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {report.periodRangeLabelVi} • {report.memberCount} thành viên • Dành riêng cho Trưởng nhóm & Phó nhóm
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={exportingPdf || exportingCsv}
            aria-label="Đóng báo cáo"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Period Switcher Bar */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`relative px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <TabActiveIndicator
                      layoutId="club-report-period-tab"
                      className="absolute inset-0 rounded-lg bg-[#FF6B00] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400">
            Tên file: <span className="font-mono text-slate-700 dark:text-slate-300">{report.fileBaseName}.pdf / .csv</span>
          </div>
        </div>

        {/* Scrollable Preview Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Tổng Exp ({report.periodShortLabelVi})
              </div>
              <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                +{report.totalPeriodExp.toLocaleString('vi-VN')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                TB {report.avgPeriodExp.toLocaleString('vi-VN')} Exp/người
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Thành viên tích cực
              </div>
              <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {report.activeContributors} / {report.memberCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {report.inactiveCount} chưa có Exp • {report.onlineCount} trực tuyến
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Tiến độ & Quiz TB
              </div>
              <div className="text-lg font-extrabold text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
                {report.avgCompletionPercent}%
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Quiz TB {report.avgQuizScore}% • {report.totalLearnedVocab.toLocaleString('vi-VN')} từ
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Tổng Exp tích lũy
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {report.totalAllTimeExp.toLocaleString('vi-VN')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {report.totalGems.toLocaleString('vi-VN')} Ngọc Phi Công
              </div>
            </div>
          </div>

          {/* Top 3 Preview */}
          {report.topThree.length > 0 && (
            <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/15 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-800 dark:text-amber-300 mb-2.5">
                <Trophy className="w-3.5 h-3.5" />
                <span>Top {report.topThree.length} dẫn đầu ({report.periodShortLabelVi})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {report.topThree.map((m, idx) => (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                        Hạng #{idx + 1} • {m.roleLabelVi}
                      </div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {m.displayName}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                        +{m.periodExp.toLocaleString('vi-VN')}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Lv.{m.expLevel} • {m.completionPercent}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Inactive Members Alert */}
          {report.inactiveMembers.length > 0 && (
            <div className="rounded-xl border border-orange-200 dark:border-orange-900/60 bg-orange-50/70 dark:bg-orange-950/20 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-orange-800 dark:text-orange-300">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {report.inactiveMembers.length} thành viên chưa có Exp ({report.periodShortLabelVi}):
                </span>
              </div>
              <p className="text-xs text-orange-700/90 dark:text-orange-200/80 mt-1 leading-relaxed">
                {report.inactiveMembers.map((m) => m.displayName).join(', ')}
              </p>
            </div>
          )}

          {/* Member Table Preview */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                <Users className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>Xem trước danh sách thành viên ({report.rankedMembers.length})</span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Sắp xếp theo Exp {report.periodShortLabelVi.toLowerCase()}
              </span>
            </div>

            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                  <tr>
                    <th className="py-2 px-3 w-12">#</th>
                    <th className="py-2 px-3">Thành viên</th>
                    <th className="py-2 px-2.5 text-right">Exp Tuần</th>
                    <th className="py-2 px-2.5 text-right">Exp Tháng</th>
                    <th className="py-2 px-2.5 text-right">Tổng Exp</th>
                    <th className="py-2 px-2.5 text-right hidden sm:table-cell">Tiến độ</th>
                    <th className="py-2 px-3 text-right hidden md:table-cell">Hoạt động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                  {report.rankedMembers.map((m) => (
                    <tr
                      key={m.uid}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2 px-3 font-extrabold tabular-nums text-slate-500 dark:text-slate-400">
                        #{m.rank}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-bold text-slate-900 dark:text-white truncate max-w-[180px]">
                          {m.displayName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {m.roleLabelVi} • {m.currentLevel} • Lv.{m.expLevel}
                        </div>
                      </td>
                      <td
                        className={`py-2 px-2.5 text-right tabular-nums ${
                          period === 'week'
                            ? 'font-extrabold text-amber-600 dark:text-amber-400'
                            : 'font-semibold text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {m.weeklyExpResolved > 0
                          ? `+${m.weeklyExpResolved.toLocaleString('vi-VN')}`
                          : '0'}
                      </td>
                      <td
                        className={`py-2 px-2.5 text-right tabular-nums ${
                          period === 'month'
                            ? 'font-extrabold text-amber-600 dark:text-amber-400'
                            : 'font-semibold text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {m.monthlyExpResolved > 0
                          ? `+${m.monthlyExpResolved.toLocaleString('vi-VN')}`
                          : '0'}
                      </td>
                      <td
                        className={`py-2 px-2.5 text-right tabular-nums ${
                          period === 'all'
                            ? 'font-extrabold text-amber-600 dark:text-amber-400'
                            : 'font-bold text-slate-900 dark:text-white'
                        }`}
                      >
                        {m.totalExp.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                        {m.completionPercent}% ({m.learnedVocabCount} từ)
                      </td>
                      <td className="py-2 px-3 text-right hidden md:table-cell">
                        <span
                          className={`text-[11px] font-semibold ${
                            m.isOnline
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {m.isOnline ? 'Trực tuyến' : m.presenceDetail}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sticky Download Actions Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {copiedSummary ? (
              <Check className="w-4 h-4 text-emerald-500" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copiedSummary ? 'Đã sao chép tóm tắt' : 'Sao chép tóm tắt'}</span>
          </button>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={exportingCsv || exportingPdf}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {exportingCsv ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>Tải Excel (.CSV)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={exportingPdf || exportingCsv}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {exportingPdf ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tạo PDF...</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  <Download className="w-3.5 h-3.5 -ml-0.5" />
                  <span>Tải báo cáo PDF (A4)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
