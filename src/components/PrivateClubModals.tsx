import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Megaphone,
  Pin,
  Plus,
  Search,
  Send,
  Settings2,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  LeaderboardEntryDoc,
  PrivateClubAnnouncementPriority,
  PrivateClubDoc,
  PrivateClubInvitationDoc,
} from '../types';
import { normalizePrivateClubCode } from '../services/privateClubService';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import { resolveLeaderboardExp } from '../utils/experiencePoints';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

function ModalShell({
  title,
  subtitle,
  icon,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalShellProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] flex items-center justify-center shrink-0">
              {icon}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                {title}
              </h3>
              {subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function CreateClubModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (data: { name: string; description: string; maxMembers: number }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [maxMembers, setMaxMembers] = useState(50);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Tên Club cần tối thiểu 2 ký tự.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmed,
        description: description.trim(),
        maxMembers: Math.max(2, Math.min(100, Number(maxMembers) || 50)),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo Club. Vui lòng thử lại.');
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Tạo Club riêng mới"
      subtitle="Bạn sẽ là Trưởng nhóm và nhận ngay mã số riêng để mời thành viên."
      icon={<Plus className="w-5 h-5" />}
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Tên Club <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="VD: Phi đội Tiếng Anh Phòng Kỹ Thuật"
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Mô tả / Khẩu hiệu nhóm
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={280}
            rows={3}
            placeholder="VD: Mục tiêu mỗi tuần đạt tối thiểu 300 Exp, tổng kết vinh danh vào Chủ nhật hàng tuần."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00] resize-none"
          />
          <div className="text-[11px] text-slate-400 text-right mt-1 tabular-nums">
            {description.length}/280
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Số lượng thành viên tối đa (2 – 100)
          </label>
          <input
            type="number"
            min={2}
            max={100}
            value={maxMembers}
            onChange={(e) => setMaxMembers(Number(e.target.value))}
            className="w-36 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00]"
          />
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55E00] text-white text-xs font-extrabold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
            <span>{submitting ? 'Đang tạo...' : 'Tạo Club & Lấy mã số'}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function JoinClubModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePrivateClubCode(code);
    if (normalized.length < 6) {
      setError('Vui lòng nhập đầy đủ mã số Club (6 – 10 ký tự chữ và số).');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tham gia Club với mã này.');
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Tham gia Club bằng mã số"
      subtitle="Nhập chính xác mã số do Trưởng nhóm hoặc Phó nhóm cung cấp."
      icon={<KeyRound className="w-5 h-5" />}
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Mã số Club riêng
          </label>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(normalizePrivateClubCode(e.target.value))}
            maxLength={10}
            placeholder="VD: SKY7429"
            autoFocus
            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-center text-xl font-extrabold tracking-[0.22em] uppercase text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00]"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 text-center">
            Club riêng không hiển thị công khai — chỉ thành viên có mã số mới có thể gia nhập.
          </p>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting || code.length < 6}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55E00] text-white text-xs font-extrabold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
            <span>{submitting ? 'Đang kiểm tra...' : 'Vào Club ngay'}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function EditClubSettingsModal({
  club,
  onClose,
  onSubmit,
}: {
  club: PrivateClubDoc;
  onClose: () => void;
  onSubmit: (data: { name: string; description: string; maxMembers: number }) => Promise<void>;
}) {
  const [name, setName] = useState(club.name);
  const [description, setDescription] = useState(club.description);
  const [maxMembers, setMaxMembers] = useState(club.maxMembers);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const minAllowed = Math.max(2, club.memberUids.length);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Tên Club cần tối thiểu 2 ký tự.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmed,
        description: description.trim(),
        maxMembers: Math.max(minAllowed, Math.min(100, Number(maxMembers) || 50)),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu thay đổi.');
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Cài đặt thông tin Club"
      subtitle="Chỉ Trưởng nhóm mới có quyền chỉnh sửa tên, mô tả và giới hạn thành viên."
      icon={<Settings2 className="w-5 h-5" />}
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Tên Club <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Mô tả / Mục tiêu thi đua
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={280}
            rows={3}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00] resize-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Giới hạn thành viên ({minAllowed} – 100)
          </label>
          <input
            type="number"
            min={minAllowed}
            max={100}
            value={maxMembers}
            onChange={(e) => setMaxMembers(Number(e.target.value))}
            className="w-36 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00]"
          />
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55E00] text-white text-xs font-extrabold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Đang lưu...' : 'Lưu cài đặt'}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ClubAnnouncementModal({
  clubName,
  authorRoleLabel,
  onClose,
  onSubmit,
}: {
  clubName: string;
  authorRoleLabel: string;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    content: string;
    priority: PrivateClubAnnouncementPriority;
    pinned: boolean;
  }) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<PrivateClubAnnouncementPriority>('normal');
  const [pinned, setPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề thông báo.');
      return;
    }
    if (!content.trim()) {
      setError('Vui lòng nhập nội dung thông báo gửi tới cả nhóm.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        content: content.trim(),
        priority,
        pinned,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi thông báo.');
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Gửi thông báo cho cả nhóm"
      subtitle={`Đăng với vai trò ${authorRoleLabel} của ${clubName}. Tất cả thành viên sẽ thấy ngay lập tức.`}
      icon={<Megaphone className="w-5 h-5" />}
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Tiêu đề thông báo <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            placeholder="VD: Vinh danh tuần này & Mục tiêu 500 Exp tuần tới"
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Nội dung <span className="text-rose-500">*</span>
          </label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={2500}
            rows={5}
            placeholder="Nhập thông báo, lịch học, khen thưởng hoặc nhắc nhở tới toàn bộ thành viên trong Club..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/50 focus:border-[#FF6B00] resize-y"
          />
          <div className="text-[11px] text-slate-400 text-right mt-1 tabular-nums">
            {content.length}/2500
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/70">
            <button
              type="button"
              onClick={() => setPriority('normal')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                priority === 'normal'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Thông báo thường
            </button>
            <button
              type="button"
              onClick={() => setPriority('important')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                priority === 'important'
                  ? 'bg-[#FF6B00] text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Quan trọng
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="rounded border-slate-300 text-[#FF6B00] focus:ring-[#FF6B00]"
            />
            <Pin className="w-3.5 h-3.5 text-[#FF6B00]" />
            <span>Ghim lên đầu bảng</span>
          </label>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55E00] text-white text-xs font-extrabold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Megaphone className="w-4 h-4" />}
            <span>{submitting ? 'Đang gửi...' : 'Gửi tới cả nhóm'}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ConfirmClubActionModal({
  title,
  message,
  confirmLabel,
  tone = 'danger',
  onClose,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title={title}
      icon={<AlertTriangle className="w-5 h-5" />}
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={busy}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-extrabold transition-colors disabled:opacity-60 cursor-pointer ${
              tone === 'danger'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#FF6B00] hover:bg-[#E55E00]'
            }`}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{busy ? 'Đang xử lý...' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function normalizeSearchVi(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function getShortInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function InviteClubMemberModal({
  club,
  allLearners,
  outgoingInvitations,
  currentUid,
  onClose,
  onSendInvite,
  onCancelInvite,
  onCopyInviteMessage,
}: {
  club: PrivateClubDoc;
  allLearners: LeaderboardEntryDoc[];
  outgoingInvitations: PrivateClubInvitationDoc[];
  currentUid: string;
  onClose: () => void;
  onSendInvite: (learner: { uid: string; displayName: string }, message: string) => Promise<void>;
  onCancelInvite: (invitationId: string, inviteeName: string) => Promise<void>;
  onCopyInviteMessage: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'directory' | 'pending'>('directory');
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<'ALL' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1'>('ALL');
  const [message, setMessage] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const memberSet = new Set(club.memberUids);
  const isFull = club.memberUids.length >= club.maxMembers;

  const inviteByInviteeUid = new Map<string, PrivateClubInvitationDoc>();
  for (const inv of outgoingInvitations) {
    inviteByInviteeUid.set(inv.inviteeUid, inv);
  }

  const pendingInvitations = outgoingInvitations.filter(
    (inv) => inv.status === 'pending' && !memberSet.has(inv.inviteeUid)
  );

  const normalizedQuery = normalizeSearchVi(search);
  const candidates = allLearners
    .filter((entry) => entry.uid && entry.uid !== currentUid && !memberSet.has(entry.uid))
    .filter((entry) => levelFilter === 'ALL' || entry.currentLevel === levelFilter)
    .filter((entry) => {
      if (!normalizedQuery) return true;
      return normalizeSearchVi(entry.displayName || '').includes(normalizedQuery);
    })
    .slice(0, 60);

  const handleSend = async (uid: string, displayName: string) => {
    setBusyUid(uid);
    try {
      await onSendInvite({ uid, displayName }, message.trim());
    } finally {
      setBusyUid(null);
    }
  };

  const handleCancel = async (invitationId: string, inviteeUid: string, inviteeName: string) => {
    setBusyUid(inviteeUid);
    try {
      await onCancelInvite(invitationId, inviteeName);
    } finally {
      setBusyUid(null);
    }
  };

  const handleCopyShare = async () => {
    await onCopyInviteMessage();
    setCopiedMsg(true);
    window.setTimeout(() => setCopiedMsg(false), 2000);
  };

  return (
    <ModalShell
      title={`Mời thành viên vào "${club.name}"`}
      subtitle={`Hiện có ${club.memberUids.length}/${club.maxMembers} thành viên. Gửi lời mời trực tiếp hoặc chia sẻ mã số vào nhóm.`}
      icon={<UserPlus className="w-5 h-5" />}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {isFull && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200">
            Club đã đạt giới hạn tối đa ({club.maxMembers}/{club.maxMembers} thành viên). Trưởng nhóm có thể tăng giới hạn trong mục Cài đặt để mời thêm.
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80">
            <button
              type="button"
              onClick={() => setTab('directory')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                tab === 'directory'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Tìm học viên ({candidates.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                tab === 'pending'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Lời mời đang chờ ({pendingInvitations.length})
            </button>
          </div>
        </div>

        {tab === 'directory' ? (
          <>
            {/* Personal Message */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                Lời nhắn mời kèm (tùy chọn)
              </label>
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={160}
                placeholder="VD: Vào học tiếng Anh và đua Exp tuần cùng nhóm mình nhé!"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/40 focus:border-[#FF6B00]"
              />
            </div>

            {/* Search & Level filter */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên học viên trong hệ thống..."
                  autoFocus
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/40 focus:border-[#FF6B00]"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(['ALL', 'A1', 'A2', 'B1', 'B2', 'C1'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                      levelFilter === lvl
                        ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {lvl === 'ALL' ? 'Tất cả' : lvl}
                  </button>
                ))}
              </div>
            </div>

            {/* Learner List */}
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30">
              {candidates.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Không tìm thấy học viên phù hợp ngoài các thành viên hiện tại của Club.
                </div>
              ) : (
                candidates.map((learner) => {
                  const inv = inviteByInviteeUid.get(learner.uid);
                  const isPending = inv?.status === 'pending';
                  const isStaleCode = isPending && inv.inviteCode !== club.inviteCode;
                  const isDeclined = inv?.status === 'declined';
                  const isBusy = busyUid === learner.uid;
                  const avatar = sanitizeAvatarUrl(learner.avatarUrl);
                  const exp = resolveLeaderboardExp(learner);

                  return (
                    <div
                      key={learner.uid}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524] font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                          {avatar ? (
                            <img
                              src={avatar}
                              alt={learner.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getShortInitials(learner.displayName || 'P')
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {learner.displayName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-2">
                            <span>Level {learner.currentLevel}</span>
                            <span>·</span>
                            <span>{exp.toLocaleString('vi-VN')} Exp</span>
                            {isDeclined && (
                              <span className="text-rose-500 font-semibold">· Đã từ chối trước đó</span>
                            )}
                            {isStaleCode && (
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">· Mã cũ</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isPending && inv ? (
                          <>
                            {isStaleCode && (
                              <button
                                type="button"
                                disabled={isBusy || isFull}
                                onClick={() => void handleSend(learner.uid, learner.displayName)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#E55E00] text-white text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                <span>Gửi lại</span>
                              </button>
                            )}
                            <span className="px-2 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                              Đã mời
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCancel(inv.invitationId, learner.uid, learner.displayName)}
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-500 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Thu hồi'}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy || isFull}
                            onClick={() => void handleSend(learner.uid, learner.displayName)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#E55E00] text-white text-[11px] font-extrabold transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5" />
                            )}
                            <span>{isDeclined ? 'Mời lại' : 'Mời vào nhóm'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30">
            {pendingInvitations.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Hiện chưa có lời mời nào đang chờ phản hồi.
              </div>
            ) : (
              pendingInvitations.map((inv) => {
                const isBusy = busyUid === inv.inviteeUid;
                const isStaleCode = inv.inviteCode !== club.inviteCode;
                return (
                  <div
                    key={inv.invitationId}
                    className="flex items-center justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {inv.inviteeName}
                        </span>
                        {isStaleCode && (
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            Mã cũ — cần gửi lại
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        Mời bởi {inv.inviterName} ({inv.inviterRole === 'leader' ? 'Trưởng nhóm' : 'Phó nhóm'})
                        {inv.message ? ` · "${inv.message}"` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isStaleCode && (
                        <button
                          type="button"
                          disabled={isBusy || isFull}
                          onClick={() => void handleSend(inv.inviteeUid, inv.inviteeName)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#E55E00] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          <span>Gửi lại</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCancel(inv.invitationId, inv.inviteeUid, inv.inviteeName)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Thu hồi'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Quick external share bar */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Mời bạn bè ngoài ứng dụng bằng mã số:{' '}
            <strong className="font-mono tracking-wider text-slate-900 dark:text-white">
              {club.inviteCode}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyShare()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#FF6B00] text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            {copiedMsg ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#FF6B00]" />
            )}
            <span>{copiedMsg ? 'Đã chép tin nhắn mời' : 'Chép tin nhắn mời'}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
