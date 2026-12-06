import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Gem,
  Mountain,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getMountainPeakConfig, MOUNTAIN_PEAKS } from '../../data/mountainClimb';
import {
  cancelMountainClimbInvite,
  createMountainClimbInvite,
  formatMountainClimbError,
  openActiveMountainSession,
  openMountainClimbLobby,
  respondMountainClimbInvite,
  subscribeMountainComposerOpen,
  subscribeMountainHubOpen,
} from '../../services/mountainClimbService';
import type { MountainClimbDoc, MountainInviteTarget, MountainPeakTier } from '../../types';

interface MountainClimbManagerProps {
  onOpenMountainRoute: () => void;
}

export const MountainClimbManager: React.FC<MountainClimbManagerProps> = ({
  onOpenMountainRoute,
}) => {
  const {
    profile,
    firebaseUser,
    hangarState,
    lessons,
    myMountainClimbs,
    pendingMountainInvitesCount,
    addToast,
  } = useApp();

  const uid = firebaseUser?.uid || profile?.uid || '';
  const myName =
    profile?.fullName?.trim() ||
    firebaseUser?.displayName?.trim() ||
    firebaseUser?.email?.split('@')[0] ||
    'Phi công';

  const [composerTarget, setComposerTarget] = useState<MountainInviteTarget | null>(null);
  const [selectedTier, setSelectedTier] = useState<MountainPeakTier>(15);
  const [sendingInvite, setSendingInvite] = useState(false);

  const [hubOpen, setHubOpen] = useState(false);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [dismissedToastIds, setDismissedToastIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const unsubComposer = subscribeMountainComposerOpen((target) => {
      if (!uid) {
        addToast('info', 'Vui lòng đăng nhập để rủ bạn đồng hành Leo Núi.');
        return;
      }
      if (target.partnerUid === uid) {
        addToast('info', 'Game Leo Núi cần 2 người — hãy chọn một bạn đồng hành khác trên Bảng xếp hạng.');
        return;
      }
      setComposerTarget(target);
      setSelectedTier(15);
    });
    const unsubHub = subscribeMountainHubOpen(() => {
      if (!uid) {
        addToast('info', 'Vui lòng đăng nhập để xem lời mời Leo Núi.');
        return;
      }
      setHubOpen(true);
    });
    return () => {
      unsubComposer();
      unsubHub();
    };
  }, [uid, addToast]);

  const incomingInvites = useMemo(
    () =>
      myMountainClimbs.filter(
        (m) => m.status === 'pending' && m.partnerUid === uid
      ),
    [myMountainClimbs, uid]
  );

  const outgoingInvites = useMemo(
    () =>
      myMountainClimbs.filter(
        (m) => m.status === 'pending' && m.hostUid === uid
      ),
    [myMountainClimbs, uid]
  );

  const activeClimbs = useMemo(
    () => myMountainClimbs.filter((m) => m.status === 'active'),
    [myMountainClimbs]
  );

  const floatingInvite: MountainClimbDoc | null = useMemo(() => {
    if (composerTarget || hubOpen) return null;
    return incomingInvites.find((inv) => !dismissedToastIds.has(inv.sessionId)) || null;
  }, [incomingInvites, dismissedToastIds, composerTarget, hubOpen]);

  const handleSendInvite = async () => {
    if (!uid || !composerTarget || sendingInvite) return;
    setSendingInvite(true);
    try {
      const created = await createMountainClimbInvite({
        hostUid: uid,
        hostName: myName,
        hostEquipped: {
          ...hangarState.equipped,
          gender: hangarState.pilotGender ?? hangarState.equipped.gender ?? 'male',
        },
        hostGender: hangarState.pilotGender ?? hangarState.equipped.gender ?? 'male',
        partnerUid: composerTarget.partnerUid,
        partnerName: composerTarget.partnerName,
        partnerEquipped: composerTarget.partnerEquipped,
        tier: selectedTier,
        lessons,
      });
      setComposerTarget(null);
      openActiveMountainSession(created.sessionId);
      onOpenMountainRoute();
      addToast(
        'success',
        `Đã gửi lời mời Leo Núi ${selectedTier} câu tới ${composerTarget.partnerName}! Chờ đồng đội đồng ý để bắt đầu leo.`
      );
    } catch (err) {
      const { message } = formatMountainClimbError(
        err,
        'Không thể gửi lời mời Leo Núi lúc này. Vui lòng thử lại.'
      );
      addToast('error', message);
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRespond = async (session: MountainClimbDoc, decision: 'active' | 'declined') => {
    if (!uid || busySessionId) return;
    setBusySessionId(session.sessionId);
    try {
      await respondMountainClimbInvite({
        sessionId: session.sessionId,
        partnerUid: uid,
        decision,
      });
      if (decision === 'active') {
        setHubOpen(false);
        openActiveMountainSession(session.sessionId);
        onOpenMountainRoute();
        addToast(
          'success',
          `Đã ghép đôi cùng ${session.hostName}! Chuyến Leo Núi ${session.totalQuestions} câu bắt đầu!`
        );
      } else {
        addToast('info', `Đã từ chối lời mời Leo Núi từ ${session.hostName}.`);
      }
    } catch (err) {
      const { message } = formatMountainClimbError(
        err,
        'Không thể phản hồi lời mời Leo Núi.'
      );
      addToast('error', message);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleCancelInvite = async (session: MountainClimbDoc) => {
    if (!uid || busySessionId) return;
    setBusySessionId(session.sessionId);
    try {
      await cancelMountainClimbInvite({ sessionId: session.sessionId, hostUid: uid });
      addToast('info', `Đã hủy lời mời Leo Núi gửi tới ${session.partnerName}.`);
    } catch (err) {
      const { message } = formatMountainClimbError(
        err,
        'Không thể hủy lời mời Leo Núi lúc này.'
      );
      addToast('error', message);
    } finally {
      setBusySessionId(null);
    }
  };

  return (
    <>
      {/* Floating Incoming Invite Card (Bottom-Left) */}
      {floatingInvite && (
        <div className="fixed bottom-4 left-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-emerald-400/40 bg-slate-950/95 p-4 text-white shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <Mountain className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Lời mời Leo Núi 3D (2 Người)
                </p>
                <p className="text-sm font-bold text-white">
                  {floatingInvite.hostName} rủ bạn cùng leo!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setDismissedToastIds((prev) => {
                  const next = new Set(prev);
                  next.add(floatingInvite.sessionId);
                  return next;
                })
              }
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Ẩn thông báo"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 rounded-xl border border-white/10 bg-slate-900/90 px-3 py-2 text-xs text-slate-300">
            <span className="font-semibold text-white">
              {getMountainPeakConfig(floatingInvite.totalQuestions).nameVi}
            </span>
            <span className="mx-1.5 text-slate-500">·</span>
            <span className="text-amber-300">
              {getMountainPeakConfig(floatingInvite.totalQuestions).timeLimitMinutes} phút
            </span>
            <span className="mx-1.5 text-slate-500">·</span>
            <span className="text-sky-300">
              +{floatingInvite.perQuestionGems} Ngọc/câu +{' '}
              {floatingInvite.summitBonusGems.toLocaleString('vi-VN')} Ngọc đỉnh
            </span>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={busySessionId === floatingInvite.sessionId}
              onClick={() => handleRespond(floatingInvite, 'active')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-400 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              Chấp nhận &amp; Leo ngay
            </button>
            <button
              type="button"
              disabled={busySessionId === floatingInvite.sessionId}
              onClick={() => handleRespond(floatingInvite, 'declined')}
              className="inline-flex items-center justify-center whitespace-nowrap rounded-xl border border-white/15 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-60"
            >
              Từ chối
            </button>
          </div>
        </div>
      )}

      {/* Invite Composer Modal */}
      {composerTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-lg rounded-3xl border border-emerald-400/30 bg-slate-900 p-5 text-white shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                  <Mountain className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-white">
                    Rủ đồng đội Leo Núi 3D
                  </h3>
                  <p className="text-xs text-slate-300">
                    Bạn đồng hành:{' '}
                    <span className="font-bold text-emerald-300">
                      {composerTarget.partnerName}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setComposerTarget(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-100">
              <span className="font-bold text-amber-300">Luật chơi 2 người:</span> Cả hai phi
              công cùng trả lời câu hỏi trắc nghiệm tiếng Anh tại mỗi độ cao.{' '}
              <strong>Cả 2 trả lời đúng</strong> mới được leo tiếp (+100 Ngọc/câu). Nếu{' '}
              <strong>1 trong 2 trả lời sai</strong>, cả đội phải{' '}
              <strong>chơi lại từ Câu 1</strong>! Mỗi ngọn núi có giới hạn{' '}
              <strong>60 / 120 / 180 phút</strong> — hết giờ sẽ thất bại và bị trừ{' '}
              <strong>50% số Ngọc kiếm được</strong>.
            </div>

            <p className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">
              Chọn ngọn núi chinh phục
            </p>
            <div className="mt-2 space-y-2.5">
              {MOUNTAIN_PEAKS.map((peak) => {
                const active = selectedTier === peak.tier;
                return (
                  <button
                    key={peak.tier}
                    type="button"
                    onClick={() => setSelectedTier(peak.tier)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/15 shadow-lg'
                        : 'border-white/10 bg-slate-800/70 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-white">
                        {peak.nameVi}
                      </span>
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${peak.badgeClass}`}
                      >
                        {peak.difficultyVi}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">{peak.subtitleVi}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs font-semibold">
                      <span className="inline-flex items-center gap-1 text-indigo-300">
                        <Clock className="h-3.5 w-3.5" />
                        {peak.timeLimitMinutes} phút
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <Gem className="h-3.5 w-3.5" />+100 Ngọc/câu
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        Câu {peak.tier} +{peak.summitBonusGems.toLocaleString('vi-VN')} Ngọc
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-emerald-300">
                        Tổng {peak.maxTotalGems.toLocaleString('vi-VN')} Ngọc/người
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setComposerTarget(null)}
                className="rounded-xl border border-white/15 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={sendingInvite}
                onClick={handleSendInvite}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-emerald-400 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {sendingInvite ? 'Đang gửi lời mời...' : 'Gửi lời mời Leo Núi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hub Modal */}
      {hubOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="max-h-[86vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-emerald-400/30 bg-slate-900 p-5 text-white shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                  <Mountain className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold">
                    Hộp Leo Núi 3D ({pendingMountainInvitesCount} lời mời mới)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Các lời mời và hành trình Leo Núi 2 người của bạn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHubOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {incomingInvites.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Lời mời nhận được
                  </p>
                  <div className="space-y-2">
                    {incomingInvites.map((inv) => (
                      <div
                        key={inv.sessionId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-white">
                            {inv.hostName} · {getMountainPeakConfig(inv.totalQuestions).shortNameVi}
                          </p>
                          <p className="text-xs text-emerald-200">
                            Giới hạn {getMountainPeakConfig(inv.totalQuestions).timeLimitMinutes} phút ·
                            Thưởng đỉnh +{inv.summitBonusGems.toLocaleString('vi-VN')} Ngọc
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busySessionId === inv.sessionId}
                            onClick={() => handleRespond(inv, 'active')}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Leo ngay
                          </button>
                          <button
                            type="button"
                            disabled={busySessionId === inv.sessionId}
                            onClick={() => handleRespond(inv, 'declined')}
                            className="rounded-xl border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                          >
                            Từ chối
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeClimbs.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                    Chuyến leo đang diễn ra
                  </p>
                  <div className="space-y-2">
                    {activeClimbs.map((climb) => {
                      const companionName =
                        climb.hostUid === uid ? climb.partnerName : climb.hostName;
                      return (
                        <div
                          key={climb.sessionId}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/30 bg-slate-800/80 p-3"
                        >
                          <div>
                            <p className="text-sm font-bold text-white">
                              Cùng {companionName} · Chặng {climb.currentStepIndex + 1}/
                              {climb.totalQuestions}
                            </p>
                            <p className="text-xs text-slate-400">
                              {getMountainPeakConfig(climb.totalQuestions).nameVi}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setHubOpen(false);
                              openActiveMountainSession(climb.sessionId);
                              onOpenMountainRoute();
                            }}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-400"
                          >
                            <Users className="h-3.5 w-3.5" />
                            Vào leo tiếp
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {outgoingInvites.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                    Lời mời đã gửi (đang chờ)
                  </p>
                  <div className="space-y-2">
                    {outgoingInvites.map((inv) => (
                      <div
                        key={inv.sessionId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-800/60 p-3"
                      >
                        <div className="flex items-center gap-2 text-xs text-slate-300">
                          <Clock className="h-4 w-4 text-amber-400" />
                          <span>
                            Đã rủ <strong>{inv.partnerName}</strong> leo{' '}
                            {getMountainPeakConfig(inv.totalQuestions).shortNameVi}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busySessionId === inv.sessionId}
                          onClick={() => handleCancelInvite(inv)}
                          className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                        >
                          Hủy mời
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {incomingInvites.length === 0 &&
                activeClimbs.length === 0 &&
                outgoingInvites.length === 0 && (
                  <div className="rounded-2xl border border-white/10 bg-slate-800/50 p-6 text-center text-sm text-slate-300">
                    <ShieldAlert className="mx-auto mb-2 h-7 w-7 text-slate-400" />
                    Chưa có lời mời Leo Núi nào. Hãy chọn một bạn đồng hành trên Bảng xếp
                    hạng để bắt đầu!
                  </div>
                )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  openMountainClimbLobby();
                  onOpenMountainRoute();
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-400"
              >
                <Mountain className="h-4 w-4" />
                Mở sảnh Leo Núi 3D
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
