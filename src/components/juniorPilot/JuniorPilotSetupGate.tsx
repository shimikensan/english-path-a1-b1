import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Plane, Sparkles, Star, Trophy, X } from 'lucide-react';
import type { JuniorPilotAvatarId, JuniorPilotPlaneColor } from '../../types';
import {
  JUNIOR_AVATAR_OPTIONS,
  JUNIOR_PLANE_COLOR_OPTIONS,
} from '../../data/juniorPilotCurriculum';
import { validateJuniorPilotName } from '../../services/juniorPilotService';

const WONDERLAND_HERO_IMG = '/src/assets/images/junior_pilot_wonderland_hero_1797561894489.jpg';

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
  const [heroImgFailed, setHeroImgFailed] = useState(false);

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
    <div className="kids-wonderland-theme w-full max-w-2xl mx-auto rounded-[32px] bg-[#FFFDF8] border-2 border-b-[6px] border-sky-300 shadow-[0_18px_42px_-16px_rgba(14,165,233,0.35)] overflow-hidden">
      {/* Illustrated Storybook Header Banner */}
      <div className="relative h-48 sm:h-56 overflow-hidden bg-gradient-to-br from-sky-300 via-sky-200 to-amber-100">
        {!heroImgFailed && (
          <img
            src={WONDERLAND_HERO_IMG}
            alt="Đảo Tiếng Anh Phi Công Nhí 3D với cầu vồng, máy bay đồ chơi và các khối chữ ABC"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        )}
        {/* Measured scrim for crisp WCAG AA readability */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,116,144,0.18) 0%, rgba(12,74,110,0.45) 55%, rgba(12,74,110,0.82) 100%)',
          }}
        />

        {mode === 'edit' && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng"
            className="absolute top-3.5 right-3.5 p-2 rounded-2xl bg-white/90 hover:bg-white text-sky-800 border-2 border-sky-200 shadow-md transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex items-end gap-4 text-white">
          <div
            className={`w-16 h-16 sm:w-18 sm:h-18 rounded-[22px] bg-gradient-to-br ${selectedAvatar.bgClass} flex items-center justify-center text-4xl shadow-lg border-4 border-white shrink-0`}
          >
            {selectedAvatar.emoji}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5 drop-shadow-xs">
              <Plane className="w-3.5 h-3.5" />
              <span>Thẻ Lên Máy Bay · Phi Công Nhí 3D</span>
            </div>
            <h2 className="kids-display-font text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5 text-balance drop-shadow-xs">
              {mode === 'create'
                ? 'Đặt tên cho Phi Công Nhí để cất cánh!'
                : 'Cập nhật hồ sơ Phi Công Nhí'}
            </h2>
            <p className="text-xs sm:text-sm text-sky-50/95 font-semibold mt-0.5">
              Học chữ cái, chữ số và từ vựng 3D vui nhộn với bảng xếp hạng riêng cho bé.
            </p>
          </div>
        </div>
      </div>

      {/* Playful Rainbow Divider */}
      <div className="h-2 w-full bg-gradient-to-r from-[#FF6B8B] via-[#FFD166] via-50% to-[#34D399]" />

      {/* Sunlit Form Body */}
      <form onSubmit={(e) => void handleFormSubmit(e)} className="p-5 sm:p-6 space-y-6 bg-[#FFFDF8]">
        {/* Friendly Rule Notice */}
        <div className="rounded-2xl bg-[#FFF7D6] border-2 border-amber-300 px-4 py-3 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
          <Trophy className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Xếp hạng tách biệt hoàn toàn:</strong> Bé cần đặt một{' '}
            <strong>tên Phi Công Nhí khác</strong> với tên tài khoản chính{' '}
            <span className="font-extrabold underline decoration-amber-500">
              “{mainAccountName}”
            </span>{' '}
            để ghi danh lên Bảng Xếp Hạng Phi Công Nhí riêng.
          </div>
        </div>

        {/* 1. Kid Name Input */}
        <div className="space-y-2.5">
          <label
            htmlFor="junior-pilot-name-input"
            className="block text-sm sm:text-base font-extrabold text-sky-950"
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
            className="w-full px-4 py-3.5 rounded-2xl bg-white border-2 border-sky-300 focus:border-sky-500 focus:ring-4 focus:ring-sky-200/70 focus:outline-none text-base font-extrabold text-slate-900 placeholder:text-slate-400 shadow-xs transition-all"
            autoFocus
          />

          {/* Live Validation Feedback */}
          {touched && !validation.ok ? (
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-rose-600">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validation.errorVi}</span>
            </div>
          ) : validation.ok ? (
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-700">
              <Check className="w-4 h-4 shrink-0" />
              <span>Tên thật đáng yêu! Sẵn sàng ghi danh bảng xếp hạng Phi Công Nhí.</span>
            </div>
          ) : null}

          {/* Quick Cute Name Suggestions */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs font-bold text-slate-500">Gợi ý nhanh:</span>
            {SUGGESTED_KID_NAMES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setKidName(sample);
                  setTouched(true);
                }}
                className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-extrabold text-sky-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Avatar Mascot Picker */}
        <div className="space-y-2.5">
          <div className="text-sm sm:text-base font-extrabold text-sky-950">
            2. Chọn bạn thú cưng đồng hành
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {JUNIOR_AVATAR_OPTIONS.map((opt) => {
              const active = avatarId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAvatarId(opt.id)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-2xl border-2 border-b-4 text-left transition-all cursor-pointer active:translate-y-0.5 ${
                    active
                      ? 'border-sky-500 bg-sky-50 shadow-sm'
                      : 'border-amber-200/80 bg-white hover:border-sky-300'
                  }`}
                >
                  <span
                    className={`w-11 h-11 rounded-xl bg-gradient-to-br ${opt.bgClass} flex items-center justify-center text-2xl shrink-0 shadow-xs border-2 border-white`}
                  >
                    {opt.emoji}
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-800 leading-tight">
                    {opt.labelVi}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Plane Color Picker */}
        <div className="space-y-2.5">
          <div className="text-sm sm:text-base font-extrabold text-sky-950">
            3. Chọn màu máy bay 3D của bé ({selectedColor.labelVi})
          </div>
          <div className="flex flex-wrap gap-2">
            {JUNIOR_PLANE_COLOR_OPTIONS.map((c) => {
              const active = planeColor === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setPlaneColor(c.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl border-2 border-b-4 text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap active:translate-y-0.5 ${
                    active
                      ? 'border-sky-600 bg-sky-50 text-sky-950 shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border-2 border-white shadow-xs shrink-0"
                    style={{ backgroundColor: c.swatchHex }}
                  />
                  <span>{c.labelVi}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t-2 border-dashed border-amber-200">
          {mode === 'edit' && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 border-2 border-b-4 border-slate-300 text-slate-700 text-sm font-extrabold cursor-pointer transition-all"
            >
              Hủy
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || !validation.ok}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-[#FF7A1A] via-[#FF5E7E] to-[#FF8A00] hover:brightness-105 border-2 border-b-[5px] border-orange-700 text-white text-sm sm:text-base font-extrabold shadow-md transition-all cursor-pointer active:translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {submitting
                ? 'Đang chuẩn bị máy bay...'
                : mode === 'create'
                  ? 'Cất cánh vào Đảo 3D ngay!'
                  : 'Lưu hồ sơ Phi Công Nhí'}
            </span>
            <Star className="w-4 h-4 fill-amber-200 text-amber-100" />
          </button>
        </div>
      </form>
    </div>
  );
};
