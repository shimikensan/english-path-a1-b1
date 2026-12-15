import React from 'react';
import { ArrowLeft, ShieldAlert, Sliders } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AI_FEATURE_CATALOG, DEFAULT_DISABLED_AI_NOTICE_VI } from '../services/aiFeatureSettingsService';
import type { AiFeatureKey } from '../types';

interface AiFeatureGateProps {
  featureKey: AiFeatureKey;
  titleOverride?: string;
  compact?: boolean;
  onBack?: () => void;
  onOpenAdmin?: () => void;
  children: React.ReactNode;
}

export function AiFeatureGate({
  featureKey,
  titleOverride,
  compact = false,
  onBack,
  onOpenAdmin,
  children,
}: AiFeatureGateProps) {
  const { aiFeatureSettings, isAiFeatureEnabled, isAdmin } = useApp();

  if (isAiFeatureEnabled(featureKey)) {
    return <>{children}</>;
  }

  const meta = AI_FEATURE_CATALOG.find((item) => item.key === featureKey);
  const featureTitle = titleOverride || meta?.labelVi || 'Tính năng AI';
  const noticeText = aiFeatureSettings.disabledNoticeVi || DEFAULT_DISABLED_AI_NOTICE_VI;
  const masterOff = !aiFeatureSettings.masterEnabled;

  return (
    <div
      className={`mx-auto max-w-2xl rounded-2xl border border-slate-200/80 bg-white text-center shadow-sm dark:border-slate-800 dark:bg-slate-900 ${
        compact ? 'p-6' : 'my-6 p-8 sm:p-10'
      }`}
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
        <ShieldAlert className="h-7 w-7" />
      </div>

      <p className="mt-4 text-xs font-semibold text-amber-700 dark:text-amber-400">
        {masterOff ? 'Hệ thống AI đang tạm nghỉ' : 'Tính năng AI đang tạm tắt'}
      </p>
      <h2 className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
        {featureTitle}
      </h2>
      <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        {noticeText}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại Trang chủ
          </button>
        )}
        {isAdmin && onOpenAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#FF7E1F] cursor-pointer"
          >
            <Sliders className="h-3.5 w-3.5" />
            Mở Quản trị AI để bật lại
          </button>
        )}
      </div>
    </div>
  );
}
