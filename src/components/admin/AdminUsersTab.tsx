import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Gem,
  KeyRound,
  Mail,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Trash2,
  UserX,
  X,
  Zap,
} from 'lucide-react';
import { resolveLeaderboardCurrentGems } from '../../data/pilotGearCatalog';
import { BOOTSTRAPPED_ADMIN_EMAIL, isFirestoreQuotaError } from '../../firebase';
import {
  adminDeleteUserAccount,
  adminGrantGemsToUser,
  adminRenameUser,
  adminRestoreRevokedUser,
  adminSendUserPasswordResetEmail,
} from '../../services/firestoreService';
import type {
  AdminRecord,
  LeaderboardEntryDoc,
  RevokedUserDoc,
  UserProfile,
} from '../../types';
import {
  evaluateStudyEngagement,
  getPilotExpLevel,
  resolveLeaderboardExp,
} from '../../utils/experiencePoints';
import { formatAccessDurationVi, formatTimestampVi } from '../../utils/helpers';

const GEM_GRANT_PRESETS = [100, 300, 500, 1000, 2000, 5000, 10000] as const;

interface AdminUsersTabProps {
  usersList: UserProfile[];
  adminsList: AdminRecord[];
  revokedUsersList: RevokedUserDoc[];
  leaderboard: LeaderboardEntryDoc[];
  currentUserUid?: string;
  currentUserEmail?: string;
  busyUserUid: string | null;
  syncingAllLeaderboard: boolean;
  loadingAdminData: boolean;
  onSyncAllLeaderboards: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onToggleAdminRole: (target: UserProfile, currentlyAdmin: boolean) => void;
  onUserDeleted: (deletedUid: string, revokedRecord: RevokedUserDoc, deletedDocsCount: number) => void;
  onRevokedUserRestored: (restoredUid: string) => void;
  onUserRenamed?: (targetUid: string, newFullName: string) => Promise<void> | void;
  onGemsGranted?: () => Promise<void> | void;
  addToast: (type: 'success' | 'error' | 'info' | 'reminder', message: string) => void;
}

type RoleFilter = 'ALL' | 'ADMIN' | 'LEARNER';
type EngagementSort = 'DEFAULT' | 'EXP_DESC' | 'IDLE_FIRST';

export function AdminUsersTab({
  usersList,
  adminsList,
  revokedUsersList,
  leaderboard,
  currentUserUid,
  currentUserEmail,
  busyUserUid,
  syncingAllLeaderboard,
  loadingAdminData,
  onSyncAllLeaderboards,
  onRefresh,
  onToggleAdminRole,
  onUserDeleted,
  onRevokedUserRestored,
  onUserRenamed,
  onGemsGranted,
  addToast,
}: AdminUsersTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [engagementSort, setEngagementSort] = useState<EngagementSort>('DEFAULT');

  // Rename user modal state
  const [renameTarget, setRenameTarget] = useState<UserProfile | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [renameSubmitting, setRenameSubmitting] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  // Grant Gems modal state
  const [gemTarget, setGemTarget] = useState<UserProfile | null>(null);
  const [gemAmountInput, setGemAmountInput] = useState('500');
  const [gemSubmitting, setGemSubmitting] = useState(false);
  const [gemError, setGemError] = useState<string | null>(null);
  const [recentGrantedByUid, setRecentGrantedByUid] = useState<
    Record<string, { addedTotal: number; latestAvailable: number | null }>
  >({});

  // Password reset modal state
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetDoneEmail, setResetDoneEmail] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  // Delete user modal state
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Restore revoked user modal state
  const [restoreTarget, setRestoreTarget] = useState<RevokedUserDoc | null>(null);
  const [restoreSubmitting, setRestoreSubmitting] = useState(false);

  useEffect(() => {
    if (!gemTarget && !renameTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (gemTarget && !gemSubmitting) setGemTarget(null);
        if (renameTarget && !renameSubmitting) setRenameTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gemTarget, gemSubmitting, renameTarget, renameSubmitting]);

  const adminUidSet = useMemo(() => new Set(adminsList.map((a) => a.uid)), [adminsList]);
  const leaderboardByUid = useMemo(() => {
    const map = new Map<string, LeaderboardEntryDoc>();
    leaderboard.forEach((entry) => map.set(entry.uid, entry));
    return map;
  }, [leaderboard]);

  const missingOnLeaderboardCount = useMemo(
    () => usersList.filter((u) => !leaderboardByUid.has(u.uid)).length,
    [usersList, leaderboardByUid]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = usersList.filter((u) => {
      const isBootstrapped = u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
      const hasAdminRole = isBootstrapped || adminUidSet.has(u.uid);
      if (roleFilter === 'ADMIN' && !hasAdminRole) return false;
      if (roleFilter === 'LEARNER' && hasAdminRole) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.currentLevel.toLowerCase().includes(q)
      );
    });

    if (engagementSort === 'DEFAULT') return list;

    return [...list].sort((a, b) => {
      const lbA = leaderboardByUid.get(a.uid);
      const lbB = leaderboardByUid.get(b.uid);
      const expA = lbA ? resolveLeaderboardExp(lbA) : 0;
      const expB = lbB ? resolveLeaderboardExp(lbB) : 0;
      const secA = Math.max(0, Math.floor(a.totalAccessSeconds ?? lbA?.totalAccessSeconds ?? 0));
      const secB = Math.max(0, Math.floor(b.totalAccessSeconds ?? lbB?.totalAccessSeconds ?? 0));

      if (engagementSort === 'EXP_DESC') {
        if (expB !== expA) return expB - expA;
        return secB - secA;
      }

      // IDLE_FIRST: prioritize idle_suspect accounts with highest open time first
      const evalA = evaluateStudyEngagement(expA, secA);
      const evalB = evaluateStudyEngagement(expB, secB);
      const rankStatus = (s: typeof evalA.status) =>
        s === 'idle_suspect' ? 0 : s === 'starter' ? 1 : s === 'active' ? 2 : 3;
      const diffStatus = rankStatus(evalA.status) - rankStatus(evalB.status);
      if (diffStatus !== 0) return diffStatus;
      return secB - secA;
    });
  }, [usersList, adminUidSet, leaderboardByUid, searchQuery, roleFilter, engagementSort]);

  const openRenameModal = (target: UserProfile) => {
    setRenameTarget(target);
    setRenameInput(target.fullName);
    setRenameError(null);
  };

  const normalizedRenameValue = useMemo(
    () => renameInput.replace(/\s+/g, ' ').trim(),
    [renameInput]
  );

  const isRenameValid = Boolean(
    renameTarget &&
      normalizedRenameValue.length >= 1 &&
      normalizedRenameValue.length <= 100 &&
      normalizedRenameValue !== renameTarget.fullName.trim()
  );

  const handleConfirmRenameUser = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!renameTarget || renameSubmitting) return;
    if (!normalizedRenameValue) {
      setRenameError('Vui lòng nhập tên hiển thị mới (tối đa 100 ký tự).');
      return;
    }
    if (normalizedRenameValue.length > 100) {
      setRenameError('Tên hiển thị không được vượt quá 100 ký tự.');
      return;
    }
    if (normalizedRenameValue === renameTarget.fullName.trim()) {
      setRenameError('Tên mới đang trùng với tên hiện tại.');
      return;
    }

    setRenameSubmitting(true);
    setRenameError(null);
    try {
      const result = await adminRenameUser({
        targetUid: renameTarget.uid,
        newFullName: normalizedRenameValue,
      });
      addToast(
        'success',
        `Đã đổi tên "${renameTarget.fullName}" thành "${result.fullName}" và đồng bộ hiển thị.`
      );
      const renamedUid = renameTarget.uid;
      setRenameTarget(null);
      if (onUserRenamed) {
        await onUserRenamed(renamedUid, result.fullName);
      }
    } catch (err) {
      const msg = isFirestoreQuotaError(err)
        ? 'Firestore đang tạm chạm giới hạn lượt đọc/ghi hôm nay. Vui lòng thử lại sau.'
        : err instanceof Error && !err.message.trim().startsWith('{')
          ? err.message
          : 'Không thể đổi tên tài khoản lúc này. Vui lòng thử lại.';
      setRenameError(msg);
      addToast('error', msg);
    } finally {
      setRenameSubmitting(false);
    }
  };

  const openGrantGemsModal = (target: UserProfile) => {
    setGemTarget(target);
    setGemAmountInput('500');
    setGemError(null);
  };

  const parsedGemAmount = useMemo(() => {
    const cleaned = gemAmountInput.replace(/[^\d]/g, '');
    if (!cleaned) return 0;
    const n = Number.parseInt(cleaned, 10);
    return Number.isFinite(n) ? n : 0;
  }, [gemAmountInput]);

  const isGemAmountValid = parsedGemAmount >= 1 && parsedGemAmount <= 100000;

  const handleConfirmGrantGems = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!gemTarget || gemSubmitting) return;
    if (!isGemAmountValid) {
      setGemError('Vui lòng nhập số Ngọc nguyên từ 1 đến 100.000.');
      return;
    }

    setGemSubmitting(true);
    setGemError(null);
    try {
      const result = await adminGrantGemsToUser({
        targetUid: gemTarget.uid,
        amount: parsedGemAmount,
      });

      setRecentGrantedByUid((prev) => {
        const cur = prev[gemTarget.uid];
        return {
          ...prev,
          [gemTarget.uid]: {
            addedTotal: (cur?.addedTotal ?? 0) + result.addedGems,
            latestAvailable: result.updatedAvailableGems ?? cur?.latestAvailable ?? null,
          },
        };
      });

      addToast(
        'success',
        `Đã bổ sung +${result.addedGems.toLocaleString('vi-VN')} Ngọc cho ${gemTarget.fullName} (${gemTarget.email}).`
      );
      setGemTarget(null);
      if (onGemsGranted) {
        await onGemsGranted();
      }
    } catch (err) {
      const msg = isFirestoreQuotaError(err)
        ? 'Firestore đang tạm chạm giới hạn lượt đọc/ghi hôm nay. Vui lòng thử lại sau.'
        : err instanceof Error
          ? err.message
          : 'Không thể bổ sung Ngọc lúc này. Vui lòng thử lại.';
      setGemError(msg);
      addToast('error', msg);
    } finally {
      setGemSubmitting(false);
    }
  };

  const openResetModal = (target: UserProfile) => {
    setResetTarget(target);
    setResetDoneEmail(null);
    setResetError(null);
  };

  const handleConfirmResetPassword = async () => {
    if (!resetTarget) return;
    setResetSubmitting(true);
    setResetError(null);
    try {
      await adminSendUserPasswordResetEmail(resetTarget.email);
      setResetDoneEmail(resetTarget.email);
      addToast('success', `Đã gửi email đổi mật khẩu tới ${resetTarget.email}.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu. Vui lòng thử lại.';
      setResetError(msg);
      addToast('error', msg);
    } finally {
      setResetSubmitting(false);
    }
  };

  const openDeleteModal = (target: UserProfile) => {
    setDeleteTarget(target);
    setDeleteReason('');
    setDeleteConfirmEmail('');
    setDeleteError(null);
  };

  const isDeleteEmailMatched = Boolean(
    deleteTarget &&
      deleteConfirmEmail.trim().toLowerCase() === deleteTarget.email.trim().toLowerCase()
  );

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget || !currentUserUid || !isDeleteEmailMatched) return;
    setDeleteSubmitting(true);
    setDeleteError(null);
    try {
      const res = await adminDeleteUserAccount({
        targetUser: deleteTarget,
        adminUid: currentUserUid,
        adminEmail: currentUserEmail || BOOTSTRAPPED_ADMIN_EMAIL,
        reason: deleteReason,
      });
      onUserDeleted(deleteTarget.uid, res.revokedRecord, res.deletedDocsCount);
      setDeleteTarget(null);
    } catch (err) {
      const msg = isFirestoreQuotaError(err)
        ? 'Firestore đã chạm giới hạn lượt đọc/ghi hôm nay. Chưa thể xóa tài khoản lúc này.'
        : err instanceof Error
          ? err.message
          : 'Không thể xóa tài khoản người dùng. Vui lòng thử lại.';
      setDeleteError(msg);
      addToast('error', msg);
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleConfirmRestoreRevoked = async () => {
    if (!restoreTarget) return;
    setRestoreSubmitting(true);
    try {
      await adminRestoreRevokedUser(restoreTarget.uid);
      onRevokedUserRestored(restoreTarget.uid);
      addToast('success', `Đã mở khóa quyền đăng nhập lại cho ${restoreTarget.email}.`);
      setRestoreTarget(null);
    } catch (err) {
      addToast(
        'error',
        isFirestoreQuotaError(err)
          ? 'Firestore đang tạm quá hạn mức hôm nay. Vui lòng thử lại sau.'
          : 'Không thể gỡ trạng thái khóa tài khoản. Vui lòng thử lại.'
      );
    } finally {
      setRestoreSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ACTIVE USERS MANAGEMENT CARD */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Quản lý tài khoản, Mật khẩu & Phân quyền (RBAC)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Tổng {usersList.length} tài khoản hoạt động · Đã đồng bộ Bảng xếp hạng:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {leaderboard.length}/{usersList.length}
                </strong>
                {missingOnLeaderboardCount > 0 && (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">
                    {' '}
                    (Còn {missingOnLeaderboardCount} tài khoản chưa có trên BXH)
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void onSyncAllLeaderboards()}
                disabled={syncingAllLeaderboard || loadingAdminData}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] disabled:opacity-60 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingAllLeaderboard ? 'animate-spin' : ''}`} />
                {syncingAllLeaderboard
                  ? 'Đang đồng bộ BXH...'
                  : `Đồng bộ đủ ${usersList.length} tài khoản lên BXH`}
              </button>
              <button
                type="button"
                onClick={() => void onRefresh()}
                disabled={loadingAdminData}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAdminData ? 'animate-spin' : ''}`} />
                Cập nhật
              </button>
            </div>
          </div>

          {/* Search & Role Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo họ tên, email hoặc trình độ (A1–C1)..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
              {(
                [
                  { id: 'ALL', label: `Tất cả (${usersList.length})` },
                  { id: 'LEARNER', label: 'Học viên' },
                  { id: 'ADMIN', label: 'Quản trị' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoleFilter(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    roleFilter === item.id
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
              {(
                [
                  { id: 'DEFAULT', label: 'Mặc định' },
                  { id: 'EXP_DESC', label: 'Exp cao nhất' },
                  { id: 'IDLE_FIRST', label: 'Nghi treo máy' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setEngagementSort(item.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    engagementSort === item.id
                      ? item.id === 'IDLE_FIRST'
                        ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Học viên</th>
                <th className="py-3 px-3">Trình độ</th>
                <th className="py-3 px-3">Tiến độ BXH</th>
                <th className="py-3 px-3">Ngọc hiện có</th>
                <th className="py-3 px-3">Kinh nghiệm (Exp) & Thời gian</th>
                <th className="py-3 px-3">Chuỗi học</th>
                <th className="py-3 px-3">Vai trò</th>
                <th className="py-3 px-3">Ngày tham gia</th>
                <th className="py-3 px-4 text-right">Thao tác quản trị</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredUsers.map((u) => {
                const isBootstrapped =
                  u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                const hasAdminRole = isBootstrapped || adminUidSet.has(u.uid);
                const isSelf = currentUserUid === u.uid;
                const canModify = !isBootstrapped && !isSelf;
                const canSendReset = !isBootstrapped || isSelf;
                const lbEntry = leaderboardByUid.get(u.uid);
                const recentGrant = recentGrantedByUid[u.uid];
                const displayedGems =
                  recentGrant?.latestAvailable !== undefined && recentGrant.latestAvailable !== null
                    ? Math.max(
                        recentGrant.latestAvailable,
                        lbEntry ? resolveLeaderboardCurrentGems(lbEntry) : 0
                      )
                    : lbEntry
                      ? resolveLeaderboardCurrentGems(lbEntry)
                      : null;
                const expPoints = lbEntry ? resolveLeaderboardExp(lbEntry) : 0;
                const expLevel = getPilotExpLevel(expPoints);
                const totalAccessSec = Math.max(
                  0,
                  Math.floor(u.totalAccessSeconds ?? lbEntry?.totalAccessSeconds ?? 0)
                );
                const engagement = evaluateStudyEngagement(expPoints, totalAccessSec);

                return (
                  <tr
                    key={u.uid}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{u.fullName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                    </td>
                    <td className="py-3 px-3 text-xs font-bold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                      CEFR {u.currentLevel}
                    </td>
                    <td className="py-3 px-3 text-xs tabular-nums whitespace-nowrap">
                      {lbEntry ? (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {lbEntry.completionPercent}% ({lbEntry.completedLessons}/{lbEntry.totalLessons}{' '}
                          bài)
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          Chưa lên BXH
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs tabular-nums whitespace-nowrap">
                      {displayedGems !== null ? (
                        <span className="inline-flex items-center gap-1 font-bold text-cyan-700 dark:text-cyan-300">
                          <Gem className="w-3.5 h-3.5 text-cyan-500" />
                          {displayedGems.toLocaleString('vi-VN')}
                        </span>
                      ) : recentGrant ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-cyan-700 dark:text-cyan-300">
                          <Gem className="w-3.5 h-3.5 text-cyan-500" />
                          +{recentGrant.addedTotal.toLocaleString('vi-VN')} mới cộng
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs tabular-nums whitespace-nowrap">
                      <div className="space-y-0.5">
                        <div className="inline-flex items-center gap-1 font-extrabold text-amber-700 dark:text-amber-300">
                          <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>
                            Lv.{expLevel.level} · {expPoints.toLocaleString('vi-VN')} Exp
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Mở app: {formatAccessDurationVi(totalAccessSec)}
                          {engagement.expPerHour !== null ? ` · ${engagement.expPerHour} Exp/g` : ''}
                        </div>
                        <div
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            engagement.status === 'idle_suspect'
                              ? 'text-rose-600 dark:text-rose-400'
                              : engagement.status === 'high'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : engagement.status === 'active'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {engagement.status === 'idle_suspect' && (
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                          )}
                          <span>{engagement.labelVi}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {u.streakDays} ngày
                    </td>
                    <td className="py-3 px-3 text-xs font-semibold whitespace-nowrap">
                      {hasAdminRole ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {isBootstrapped ? 'Quản trị gốc' : 'Admin'}
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">Học viên</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatTimestampVi(u.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyUserUid === u.uid}
                          onClick={() => openGrantGemsModal(u)}
                          title="Bổ sung Ngọc thưởng cho tài khoản này"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-cyan-300 dark:border-cyan-800 bg-cyan-50/80 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-100 dark:hover:bg-cyan-950/70 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          <Gem className="w-3.5 h-3.5" />
                          + Ngọc
                        </button>

                        {canSendReset && (
                          <button
                            type="button"
                            disabled={busyUserUid === u.uid}
                            onClick={() => openRenameModal(u)}
                            title="Đổi tên hiển thị của tài khoản này"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/65 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Đổi tên
                          </button>
                        )}

                        {canSendReset && (
                          <button
                            type="button"
                            disabled={busyUserUid === u.uid}
                            onClick={() => openResetModal(u)}
                            title="Gửi email đổi mật khẩu qua Firebase Authentication"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Đổi mật khẩu
                          </button>
                        )}

                        {canModify ? (
                          <>
                            <button
                              type="button"
                              disabled={busyUserUid === u.uid}
                              onClick={() => onToggleAdminRole(u, hasAdminRole)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                                hasAdminRole
                                  ? 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  : 'border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                              }`}
                            >
                              {hasAdminRole ? (
                                <>
                                  <ShieldOff className="w-3.5 h-3.5" />
                                  Thu hồi Admin
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  Cấp Admin
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={busyUserUid === u.uid}
                              onClick={() => openDeleteModal(u)}
                              title="Xóa tài khoản & toàn bộ dữ liệu học tập"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Xóa
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400 px-1.5 whitespace-nowrap">
                            {isSelf ? 'Tài khoản hiện tại' : 'Được bảo vệ'}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {usersList.length === 0
                      ? 'Chưa có dữ liệu học viên nào trên Firestore.'
                      : 'Không tìm thấy tài khoản nào khớp bộ lọc hiện tại.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* REVOKED / DELETED ACCOUNTS AUDIT LIST */}
      {revokedUsersList.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <UserX className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Tài khoản đã xóa & thu hồi quyền truy cập ({revokedUsersList.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Các tài khoản này đã bị xóa sạch dữ liệu và bị chặn tự động đăng nhập lại bởi Security Rules.
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Tài khoản</th>
                  <th className="py-2.5 px-3">Lý do xóa</th>
                  <th className="py-2.5 px-3">Người thực hiện</th>
                  <th className="py-2.5 px-3">Thời gian</th>
                  <th className="py-2.5 px-4 text-right">Khôi phục truy cập</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {revokedUsersList.map((rev) => (
                  <tr key={rev.uid}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{rev.fullName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{rev.email}</p>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                      {rev.reason || '—'}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400">
                      {rev.revokedByEmail}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatTimestampVi(rev.revokedAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setRestoreTarget(rev)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Mở khóa truy cập
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: SEND PASSWORD RESET EMAIL */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Đổi / Đặt lại mật khẩu người dùng
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {resetTarget.fullName} · {resetTarget.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={resetSubmitting}
                onClick={() => setResetTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetDoneEmail ? (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-sm font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Đã gửi email đặt lại mật khẩu thành công!</span>
                </div>
                <p className="text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                  Liên kết đổi mật khẩu bảo mật từ Firebase Authentication đã được gửi đến{' '}
                  <strong className="font-semibold">{resetDoneEmail}</strong>. Người dùng hãy kiểm
                  tra hộp thư (kể cả thư mục Spam) và nhấn vào liên kết để tạo mật khẩu mới.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>
                  Hệ thống sẽ gửi <strong>email đặt lại mật khẩu chính thức</strong> qua Firebase
                  Authentication tới địa chỉ{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {resetTarget.email}
                  </span>
                  .
                </p>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <p>
                    • Người dùng tự nhập mật khẩu mới qua liên kết bảo mật có thời hạn, không lưu
                    mật khẩu dạng văn bản thô.
                  </p>
                  <p>
                    • Lưu ý: Nếu học viên chỉ đăng nhập bằng <strong>Google</strong>, mật khẩu chính
                    được quản lý tại Google Account.
                  </p>
                </div>
              </div>
            )}

            {resetError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
              >
                {resetError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={resetSubmitting}
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {resetDoneEmail ? 'Đóng' : 'Hủy'}
              </button>
              {!resetDoneEmail && (
                <button
                  type="button"
                  disabled={resetSubmitting}
                  onClick={() => void handleConfirmResetPassword()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] disabled:opacity-60 text-sm font-semibold text-white transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  {resetSubmitting ? 'Đang gửi email...' : 'Gửi email đổi mật khẩu'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: STRICT DELETE USER ACCOUNT CONFIRMATION */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/80 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Xóa vĩnh viễn tài khoản người dùng?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {deleteTarget.fullName} · {deleteTarget.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-1.5 leading-relaxed">
              <p className="font-bold">Thao tác này sẽ xóa sạch dữ liệu và không thể khôi phục:</p>
              <p>• Hồ sơ tài khoản, quyền quản trị (nếu có) và thứ hạng trên Bảng xếp hạng.</p>
              <p>• Toàn bộ tiến độ bài học, lịch sử điểm kiểm tra, từ vựng đã lưu và góp ý.</p>
              <p>
                • Thu hồi quyền truy cập ứng dụng ngay lập tức (người dùng sẽ bị đăng xuất và không
                thể tự tạo lại hồ sơ cho tới khi Admin mở khóa).
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="delete-user-reason"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Lý do xóa tài khoản (tùy chọn)
                </label>
                <input
                  id="delete-user-reason"
                  type="text"
                  maxLength={250}
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Ví dụ: Theo yêu cầu người dùng / Tài khoản thử nghiệm..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label
                  htmlFor="delete-user-confirm-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Nhập chính xác email{' '}
                  <span className="font-mono text-rose-600 dark:text-rose-400 select-all">
                    {deleteTarget.email}
                  </span>{' '}
                  để xác nhận:
                </label>
                <input
                  id="delete-user-confirm-email"
                  type="email"
                  autoComplete="off"
                  value={deleteConfirmEmail}
                  onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                  placeholder={deleteTarget.email}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
              >
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!isDeleteEmailMatched || deleteSubmitting}
                onClick={() => void handleConfirmDeleteUser()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                {deleteSubmitting ? 'Đang xóa dữ liệu...' : 'Xóa vĩnh viễn tài khoản'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: RESTORE REVOKED ACCESS */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Mở khóa truy cập cho {restoreTarget.fullName}?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Email <strong className="text-slate-900 dark:text-white">{restoreTarget.email}</strong>{' '}
              sẽ được gỡ khỏi danh sách thu hồi và có thể đăng nhập lại với hồ sơ học tập mới. Dữ
              liệu cũ đã xóa trước đó sẽ không được khôi phục.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={restoreSubmitting}
                onClick={() => setRestoreTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={restoreSubmitting}
                onClick={() => void handleConfirmRestoreRevoked()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-sm font-semibold text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                {restoreSubmitting ? 'Đang mở khóa...' : 'Xác nhận mở khóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4 (PORTALED): ADMIN GRANT BONUS GEMS TO ANY USER */}
      {gemTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => {
              if (!gemSubmitting) setGemTarget(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="admin-grant-gems-title"
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 border border-cyan-200 dark:border-cyan-900/70 rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            >
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-cyan-100 dark:bg-cyan-950/70 text-cyan-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                    <Gem className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="admin-grant-gems-title"
                      className="text-base font-bold text-slate-900 dark:text-white"
                    >
                      Bổ sung Ngọc cho tài khoản
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {gemTarget.fullName} · {gemTarget.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={gemSubmitting}
                  onClick={() => setGemTarget(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  aria-label="Đóng cửa sổ bổ sung Ngọc"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <form
                onSubmit={(e) => void handleConfirmGrantGems(e)}
                className="p-5 space-y-4 overflow-y-auto"
              >
                {(() => {
                  const targetLb = leaderboardByUid.get(gemTarget.uid);
                  const recent = recentGrantedByUid[gemTarget.uid];
                  const baseGems =
                    recent?.latestAvailable !== undefined && recent.latestAvailable !== null
                      ? Math.max(
                          recent.latestAvailable,
                          targetLb ? resolveLeaderboardCurrentGems(targetLb) : 0
                        )
                      : targetLb
                        ? resolveLeaderboardCurrentGems(targetLb)
                        : null;
                  const projectedGems =
                    baseGems !== null && isGemAmountValid ? baseGems + parsedGemAmount : null;

                  return (
                    <div className="p-3.5 rounded-xl bg-cyan-50/70 dark:bg-cyan-950/30 border border-cyan-200/80 dark:border-cyan-900/60 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
                          Số Ngọc hiện có
                        </p>
                        <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5 flex items-center gap-1.5">
                          <Gem className="w-4 h-4 text-cyan-500" />
                          {baseGems !== null ? `${baseGems.toLocaleString('vi-VN')} Ngọc` : 'Chưa lên BXH'}
                        </p>
                      </div>
                      {projectedGems !== null && (
                        <div className="text-right">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                            Sau khi cộng
                          </p>
                          <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                            {projectedGems.toLocaleString('vi-VN')}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Quick presets */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Chọn nhanh mức Ngọc bổ sung
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {GEM_GRANT_PRESETS.map((preset) => {
                      const active = parsedGemAmount === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={gemSubmitting}
                          onClick={() => {
                            setGemAmountInput(String(preset));
                            setGemError(null);
                          }}
                          className={`px-2.5 py-2 rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                            active
                              ? 'border-cyan-500 bg-cyan-600 text-white shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 text-slate-700 dark:text-slate-200 hover:border-cyan-400 dark:hover:border-cyan-600'
                          }`}
                        >
                          +{preset.toLocaleString('vi-VN')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom amount input */}
                <div>
                  <label
                    htmlFor="admin-grant-gems-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Hoặc nhập số Ngọc tùy chỉnh (1 – 100.000)
                  </label>
                  <div className="relative">
                    <Gem className="w-4 h-4 text-cyan-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-grant-gems-input"
                      type="number"
                      min={1}
                      max={100000}
                      step={1}
                      inputMode="numeric"
                      disabled={gemSubmitting}
                      value={gemAmountInput}
                      onChange={(e) => {
                        setGemAmountInput(e.target.value);
                        setGemError(null);
                      }}
                      placeholder="Nhập số Ngọc cần cộng..."
                      className="w-full pl-10 pr-16 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 pointer-events-none">
                      Ngọc
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Ngọc được cộng thẳng vào quỹ thưởng của học viên và đồng bộ trực tiếp lên Bảng
                    xếp hạng ngay lập tức (kể cả khi người dùng đang trực tuyến).
                  </p>
                </div>

                {gemError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
                  >
                    {gemError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={gemSubmitting}
                    onClick={() => setGemTarget(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={!isGemAmountValid || gemSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white transition-colors tabular-nums"
                  >
                    <Sparkles className="w-4 h-4" />
                    {gemSubmitting
                      ? 'Đang bổ sung...'
                      : isGemAmountValid
                        ? `Bổ sung +${parsedGemAmount.toLocaleString('vi-VN')} Ngọc`
                        : 'Xác nhận bổ sung'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL 5 (PORTALED): ADMIN RENAME USER */}
      {renameTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => {
              if (!renameSubmitting) setRenameTarget(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="admin-rename-user-title"
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70 rounded-2xl max-w-md w-full flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                    <Pencil className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="admin-rename-user-title"
                      className="text-base font-bold text-slate-900 dark:text-white"
                    >
                      Đổi tên người dùng
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {renameTarget.fullName} · {renameTarget.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={renameSubmitting}
                  onClick={() => setRenameTarget(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  aria-label="Đóng cửa sổ đổi tên"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleConfirmRenameUser(e)} className="p-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="admin-rename-user-input"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Tên hiển thị mới
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {normalizedRenameValue.length}/100
                    </span>
                  </div>
                  <input
                    id="admin-rename-user-input"
                    type="text"
                    autoFocus
                    maxLength={100}
                    disabled={renameSubmitting}
                    value={renameInput}
                    onChange={(e) => {
                      setRenameInput(e.target.value);
                      setRenameError(null);
                    }}
                    placeholder="Nhập họ tên mới cho học viên..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Tên mới sẽ được cập nhật trực tiếp vào hồ sơ tài khoản và tự động đồng bộ sang
                    Bảng xếp hạng, Club riêng, Câu lạc bộ 3D và thông tin cặp đôi (nếu có).
                  </p>
                </div>

                {renameError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
                  >
                    {renameError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={renameSubmitting}
                    onClick={() => setRenameTarget(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={!isRenameValid || renameSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                    {renameSubmitting ? 'Đang lưu tên mới...' : 'Lưu tên mới'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
