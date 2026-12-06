import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { isFirestoreQuotaError } from '../../firebase';
import {
  adminCreateSystemAnnouncement,
  adminDeleteSystemAnnouncement,
  adminToggleSystemAnnouncementActive,
  adminUpdateSystemAnnouncement,
  ALLOWED_ANNOUNCEMENT_ROUTES,
} from '../../services/announcementService';
import type {
  SystemAnnouncementDisplayMode,
  SystemAnnouncementDoc,
  SystemAnnouncementPriority,
} from '../../types';
import { formatTimestampVi } from '../../utils/helpers';
import { SystemAnnouncementPopupDialog } from '../SystemAnnouncementModal';

interface AdminAnnouncementsTabProps {
  announcements: SystemAnnouncementDoc[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

const PRIORITY_META: Record<
  SystemAnnouncementPriority,
  { label: string; badgeClass: string }
> = {
  info: {
    label: 'Thông tin chung',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  important: {
    label: 'Quan trọng',
    badgeClass: 'bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524] border-[#FF6B00]/40',
  },
  event: {
    label: 'Sự kiện / Tính năng mới',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
};

export function AdminAnnouncementsTab({
  announcements,
  loading,
  onRefresh,
}: AdminAnnouncementsTabProps) {
  const { firebaseUser, profile, addToast } = useApp();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<SystemAnnouncementPriority>('important');
  const [displayMode, setDisplayMode] = useState<SystemAnnouncementDisplayMode>('every_login');
  const [targetRoute, setTargetRoute] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Khám phá ngay');
  const [isActive, setIsActive] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');
  const [previewItem, setPreviewItem] = useState<SystemAnnouncementDoc | null>(null);

  const activeCount = useMemo(
    () => announcements.filter((a) => a.isActive).length,
    [announcements]
  );

  const filteredList = useMemo(() => {
    if (statusFilter === 'ACTIVE') return announcements.filter((a) => a.isActive);
    if (statusFilter === 'PAUSED') return announcements.filter((a) => !a.isActive);
    return announcements;
  }, [announcements, statusFilter]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setPriority('important');
    setDisplayMode('every_login');
    setTargetRoute('');
    setCtaLabel('Khám phá ngay');
    setIsActive(true);
  };

  const handleStartEdit = (ann: SystemAnnouncementDoc) => {
    setEditingId(ann.announcementId);
    setTitle(ann.title);
    setContent(ann.content);
    setPriority(ann.priority);
    setDisplayMode(ann.displayMode);
    setTargetRoute(ann.targetRoute || '');
    setCtaLabel(ann.ctaLabel || 'Khám phá ngay');
    setIsActive(ann.isActive);
  };

  const handleOpenDraftPreview = () => {
    const cleanTitle = title.trim() || 'Tiêu đề thông báo mẫu';
    const cleanContent =
      content.trim() || 'Nội dung thông báo hệ thống sẽ hiển thị ngay khi học viên đăng nhập.';
    const now = Date.now();
    setPreviewItem({
      announcementId: editingId || 'preview_draft',
      title: cleanTitle,
      content: cleanContent,
      priority,
      displayMode,
      isActive,
      targetRoute,
      ctaLabel: targetRoute ? ctaLabel.trim() || 'Khám phá ngay' : '',
      createdByUid: firebaseUser?.uid || 'admin',
      createdByName: profile?.fullName || firebaseUser?.displayName || 'Quản trị viên',
      createdAtMs: now,
      updatedAtMs: now,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;

    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    if (!cleanTitle || !cleanContent) {
      addToast('error', 'Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await adminUpdateSystemAnnouncement({
          announcementId: editingId,
          title: cleanTitle,
          content: cleanContent,
          priority,
          displayMode,
          isActive,
          targetRoute,
          ctaLabel,
        });
        addToast('success', 'Đã cập nhật thông báo hệ thống!');
      } else {
        await adminCreateSystemAnnouncement({
          title: cleanTitle,
          content: cleanContent,
          priority,
          displayMode,
          isActive,
          targetRoute,
          ctaLabel,
          adminUid: firebaseUser.uid,
          adminName: profile?.fullName || firebaseUser.displayName || 'Quản trị viên',
        });
        addToast(
          'success',
          isActive
            ? 'Đã gửi thông báo! Tất cả học viên sẽ thấy ngay khi đăng nhập.'
            : 'Đã lưu nháp thông báo hệ thống.'
        );
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        addToast('error', 'Firestore tạm chạm hạn mức. Vui lòng thử lại sau.');
      } else {
        const rawMsg = err instanceof Error ? err.message : '';
        const looksLikeJson = rawMsg.trim().startsWith('{');
        addToast(
          'error',
          !rawMsg || looksLikeJson
            ? 'Không thể lưu thông báo lúc này. Vui lòng tải lại trang (F5) và thử lại.'
            : rawMsg
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (ann: SystemAnnouncementDoc) => {
    setBusyId(ann.announcementId);
    try {
      const nextActive = !ann.isActive;
      await adminToggleSystemAnnouncementActive(ann.announcementId, nextActive);
      addToast(
        'success',
        nextActive
          ? 'Đã bật thông báo! User sẽ thấy ngay khi đăng nhập.'
          : 'Đã tạm ẩn thông báo khỏi màn hình đăng nhập.'
      );
      await onRefresh();
    } catch {
      addToast('error', 'Không thể cập nhật trạng thái thông báo.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (announcementId: string) => {
    setBusyId(announcementId);
    try {
      await adminDeleteSystemAnnouncement(announcementId);
      if (editingId === announcementId) {
        resetForm();
      }
      setConfirmDeleteId(null);
      addToast('success', 'Đã xóa thông báo hệ thống.');
      await onRefresh();
    } catch {
      addToast('error', 'Không thể xóa thông báo lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Compose / Edit Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF6B00]/15 border border-[#FF6B00]/30 text-[#FF6B00] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingId
                  ? 'Chỉnh sửa thông báo hệ thống'
                  : 'Gửi thông báo tới tất cả người dùng khi đăng nhập'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Khi được kích hoạt, thông báo sẽ tự động bật lên thành cửa sổ nổi ngay lúc user đăng nhập (hoặc ngay lập tức nếu user đang trực tuyến).
              </p>
            </div>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 self-start whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              Hủy chỉnh sửa
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Tiêu đề thông báo <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              maxLength={240}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Ra mắt lộ trình Luyện thi IELTS & Sự kiện Leo Núi cuối tuần!"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nội dung thông báo <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={5}
              maxLength={5000}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nhập chi tiết thông báo dành cho toàn bộ học viên..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <div className="text-right text-[11px] text-slate-400 mt-1 tabular-nums">
              {content.length} / 5000 ký tự
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Mức độ & Kiểu hiển thị
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'important', label: 'Quan trọng', icon: BellRing },
                  { id: 'event', label: 'Sự kiện mới', icon: Sparkles },
                  { id: 'info', label: 'Thông tin', icon: Megaphone },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const selected = priority === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPriority(opt.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Tần suất hiển thị khi đăng nhập
            </label>
            <select
              value={displayMode}
              onChange={(e) => setDisplayMode(e.target.value as SystemAnnouncementDisplayMode)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              <option value="every_login">Hiện mỗi lần user đăng nhập (Khuyên dùng)</option>
              <option value="once">Chỉ hiện 1 lần cho mỗi tài khoản</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nút đi nhanh tới tính năng (Tuỳ chọn)
            </label>
            <select
              value={targetRoute}
              onChange={(e) => setTargetRoute(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              {ALLOWED_ANNOUNCEMENT_ROUTES.map((item) => (
                <option key={item.route || 'none'} value={item.route}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nhãn nút điều hướng (khi chọn trang đích)
            </label>
            <input
              type="text"
              maxLength={60}
              disabled={!targetRoute}
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              placeholder="VD: Khám phá IELTS ngay"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white disabled:opacity-50"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Kích hoạt phát hành ngay tới toàn bộ người dùng</span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleOpenDraftPreview}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <Eye className="w-4 h-4" />
              Xem thử popup
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : editingId ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'Đang lưu...'
                  : editingId
                    ? 'Lưu thay đổi'
                    : isActive
                      ? 'Gửi thông báo ngay'
                      : 'Lưu bản nháp'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Sent Announcements List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Danh sách thông báo đã tạo ({announcements.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Đang bật hiển thị: <strong className="text-emerald-600 dark:text-emerald-400">{activeCount}</strong> thông báo
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {[
                { id: 'ALL' as const, label: 'Tất cả' },
                { id: 'ACTIVE' as const, label: 'Đang hiện' },
                { id: 'PAUSED' as const, label: 'Tạm ẩn' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    statusFilter === f.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
          </div>
        </div>

        {loading && announcements.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang tải danh sách thông báo...</span>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <Megaphone className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Chưa có thông báo nào trong mục này.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Soạn thông báo ở biểu mẫu phía trên để hiển thị ngay cho học viên khi đăng nhập.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredList.map((ann) => {
              const pMeta = PRIORITY_META[ann.priority] || PRIORITY_META.info;
              const isBusy = busyId === ann.announcementId;
              const routeObj = ALLOWED_ANNOUNCEMENT_ROUTES.find(
                (r) => r.route === ann.targetRoute
              );
              return (
                <div
                  key={ann.announcementId}
                  className={`rounded-xl border p-4 transition-colors ${
                    ann.isActive
                      ? 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60'
                      : 'border-slate-200/70 dark:border-slate-800 bg-slate-100/50 dark:bg-slate-900/40 opacity-80'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${pMeta.badgeClass}`}
                        >
                          {pMeta.label}
                        </span>

                        {ann.isActive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                            <Eye className="w-3 h-3" />
                            Đang hiển thị
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border border-slate-400/30 bg-slate-500/10 text-slate-600 dark:text-slate-400 text-[11px] font-bold">
                            <EyeOff className="w-3 h-3" />
                            Đang tạm ẩn
                          </span>
                        )}

                        <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {ann.displayMode === 'every_login'
                            ? 'Hiện mỗi lần đăng nhập'
                            : 'Chỉ hiện 1 lần'}
                        </span>

                        {ann.targetRoute && routeObj && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-500/10 border border-blue-500/20 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                            Nút tới: {routeObj.label}
                          </span>
                        )}
                      </div>

                      <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white break-words">
                        {ann.title}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
                        {ann.content}
                      </p>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 pt-1">
                        <span>Người gửi: {ann.createdByName}</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {formatTimestampVi(ann.createdAt || new Date(ann.createdAtMs))}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(ann)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Xem thử
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(ann)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                          ann.isActive
                            ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60'
                            : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60'
                        }`}
                      >
                        {ann.isActive ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            Tạm ẩn
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" />
                            Bật lại
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(ann)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Sửa
                      </button>

                      {confirmDeleteId === ann.announcementId ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(ann.announcementId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Plus className="w-3.5 h-3.5 rotate-45" />
                            )}
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ann.announcementId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {previewItem && (
          <SystemAnnouncementPopupDialog
            announcements={[previewItem]}
            currentIndex={0}
            onIndexChange={() => {}}
            onAcknowledgeAll={() => setPreviewItem(null)}
            isPreview
          />
        )}
      </AnimatePresence>
    </div>
  );
}
