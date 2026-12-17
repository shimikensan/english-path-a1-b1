import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Plane, Sparkles, Star, Trophy, X } from 'lucide-react';
import type { JuniorPilotAvatarId, JuniorPilotPlaneColor } from '../../types';
import {
  JUNIOR_AVATAR_OPTIONS,
  JUNIOR_PLANE_COLOR_OPTIONS,
} from '../../data/juniorPilotCurriculum';
import { validateJuniorPilotName } from '../../services/juniorPilotService';

interface JuniorPilotSetupGateProps {
  mode: 'create' | 'edit';
  mainAccountName: string;
  blockedMainNames: string[];
  initialKidName?: string;
  initialAvatarId?: JuniorPilotAvatarId;
  initialPlaneColor?: JuniorPilotPlaneColor;
  submitting: boolean;
  onSubmit: (payload: {
    kidName: string;
    avatarId: JuniorPilotAvatarId;
    planeColor: JuniorPilotPlaneColor;
  }) => Promise<void>;
  onCancel?: () => void;
}

const SUGGESTED_KID_NAMES = [
  'Bé Bơ Phi Công',
  'Miu Miu Siêu Thanh',
  'Cơ Trưởng Gấu Bông',
  'Bắp Cải Bay Cao',
  'Sóc Nhí Bầu Trời',
];

export const JuniorPilotSetupGate: React.FC<JuniorPilotSetupGateProps> = ({
  mode,
  mainAccountName,
  blockedMainNames,
  initialKidName = '',
  initialAvatarId = 'bear',
  initialPlaneColor = 'orange',
  submitting,
  onSubmit,
  onCancel,
}) => {
  const [kidName, setKidName] = useState(initialKidName);
  const [avatarId, setAvatarId] = useState<JuniorPilotAvatarId>(initialAvatarId);
  const [planeColor, setPlaneColor] = useState<JuniorPilotPlaneColor>(initialPlaneColor);
  const [touched, setTouched] = useState(false);

  const validation = useMemo(
    () => validateJuniorPilotName(kidName, blockedMainNames),
    [kidName, blockedMainNames]
  );

  const selectedAvatar =
    JUNIOR_AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? JUNIOR_AVATAR_OPTIONS[0];
  const selectedColor =
    JUNIOR_PLANE_COLOR_OPTIONS.find((c) => c.id === planeColor) ??
    JUNIOR_PLANE_COLOR_OPTIONS[0];

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!validation.ok) return;
    await onSubmit({
      kidName: validation.cleanName,
      avatarId,
      planeColor,
    });
  };

  return (
    <div className="w-full max-w-2xl mx-auto rounded-3xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-slate-700 shadow-xl overflow-hidden">
      {/* Header Banner */}
      <div className="relative px-6 py-6 bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600 text-white">
        {mode === 'edit' && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng"
            className="absolute top-4 right-4 p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center gap-4">
          <div
            className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${selectedAvatar.bgClass} flex items-center justify-center text-4xl shadow-lg border-2 border-white/70 shrink-0`}
          >
            {selectedAvatar.emoji}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-sky-100 flex items-center gap-1.5">
              <Plane className="w-3.5 h-3.5" />
              <span>Thẻ Lên Máy Bay · Phi Công Nhí 3D</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-0.5 text-balance">
              {mode === 'create'
                ? 'Đặt tên cho Phi Công Nhí để cất cánh!'
                : 'Cập nhật hồ sơ Phi Công Nhí'}
            </h2>
            <p className="text-xs sm:text-sm text-sky-100/95 mt-1">
              Học tiếng Anh qua đảo đồ chơi 3D sinh động với bảng xếp hạng riêng dành cho bé.
            </p>
          </div>
        </div>
      </div>

      {/* Form Body */}
      <form onSubmit={(e) => void handleFormSubmit(e)} className="p-6 space-y-6">
        {/* Rule Notice */}
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Xếp hạng tách biệt hoàn toàn:</strong> Bé cần dùng một{' '}
            <strong>tên Phi Công Nhí khác</strong> với tên tài khoản chính{' '}
            <span className="font-bold underline decoration-amber-400">
              “{mainAccountName}”
            </span>{' '}
            để ghi danh lên Bảng Xếp Hạng Phi Công Nhí riêng.
          </div>
        </div>

        {/* Kid Name Input */}
        <div className="space-y-2">
          <label
            htmlFor="junior-pilot-name-input"
            className="block text-sm font-extrabold text-slate-800 dark:text-slate-100"
          >
            1. Nhập tên Phi Công Nhí của bé
          </label>
          <input
            id="junior-pilot-name-input"
            type="text"
            value={kidName}
            maxLength={40}
            onChange={(e) => {
              setKidName(e.target.value);
              if (!touched) setTouched(true);
            }}
            placeholder="Ví dụ: Bé Bơ, Miu Miu, Cún Phi Công..."
            className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 focus:border-sky-500 dark:focus:border-sky-400 focus:outline-none text-base font-bold text-slate-900 dark:text-white"
            autoFocus
          />

          {/* Live Validation Feedback */}
          {touched && !validation.ok ? (
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validation.errorVi}</span>
            </div>
          ) : validation.ok ? (
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <Check className="w-4 h-4 shrink-0" />
              <span>Tên hợp lệ! Sẵn sàng ghi danh bảng xếp hạng Phi Công Nhí.</span>
            </div>
          ) : null}

          {/* Quick Cute Name Suggestions */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Gợi ý nhanh:
            </span>
            {SUGGESTED_KID_NAMES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setKidName(sample);
                  setTouched(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-sky-900/40 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {/* Avatar Mascot Picker */}
        <div className="space-y-2.5">
          <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
            2. Chọn bạn đồng hành cho bé
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {JUNIOR_AVATAR_OPTIONS.map((opt) => {
              const active = avatarId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAvatarId(opt.id)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 hover:border-sky-300 dark:hover:border-slate-600 bg-white dark:bg-slate-800/60'
                  }`}
                >
                  <span
                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${opt.bgClass} flex items-center justify-center text-2xl shrink-0`}
                  >
                    {opt.emoji}
                  </span>
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 leading-tight">
                    {opt.labelVi}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Plane Color Picker */}
        <div className="space-y-2.5">
          <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
            3. Chọn màu máy bay 3D bay quanh đảo ({selectedColor.labelVi})
          </div>
          <div className="flex flex-wrap gap-2">
            {JUNIOR_PLANE_COLOR_OPTIONS.map((c) => {
              const active = planeColor === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setPlaneColor(c.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: c.swatchHex }}
                  />
                  <span>{c.labelVi}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          {mode === 'edit' && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
            >
              Hủy
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || !validation.ok}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:brightness-105 text-white text-sm font-black shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {submitting
                ? 'Đang chuẩn bị máy bay...'
                : mode === 'create'
                  ? 'Vào Đảo Tiếng Anh 3D ngay!'
                  : 'Lưu hồ sơ Phi Công Nhí'}
            </span>
            <Star className="w-4 h-4 fill-white/80" />
          </button>
        </div>
      </form>
    </div>
  );
};
