import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Gauge,
  Loader2,
  Power,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AI_FEATURE_CATALOG,
  adminSaveAiFeatureSettings,
  DEFAULT_DISABLED_AI_NOTICE_VI,
} from '../../services/aiFeatureSettingsService';
import type { AiFeatureKey, AiFeatureSettingsDoc } from '../../types';
import { formatTimestampVi } from '../../utils/helpers';

export function AdminAiControlsTab() {
  const { firebaseUser, profile, aiFeatureSettings, addToast } = useApp();
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [noticeDraft, setNoticeDraft] = useState<string>(aiFeatureSettings.disabledNoticeVi);
  const [savingNotice, setSavingNotice] = useState(false);

  useEffect(() => {
    setNoticeDraft(aiFeatureSettings.disabledNoticeVi || DEFAULT_DISABLED_AI_NOTICE_VI);
  }, [aiFeatureSettings.disabledNoticeVi]);

  const activeFeatureCount = useMemo(() => {
    if (!aiFeatureSettings.masterEnabled) return 0;
    return AI_FEATURE_CATALOG.filter((item) => aiFeatureSettings[item.key]).length;
  }, [aiFeatureSettings]);

  const individuallyEnabledCount = useMemo(
    () => AI_FEATURE_CATALOG.filter((item) => aiFeatureSettings[item.key]).length,
    [aiFeatureSettings]
  );

  const commitSettings = async (
    nextSettings: AiFeatureSettingsDoc,
    actionKey: string,
    successMsg: string
  ) => {
    if (!firebaseUser) {
      addToast('error', 'Bạn cần đăng nhập tài khoản Quản trị viên để lưu thay đổi.');
      return;
    }
    setSavingKey(actionKey);
    try {
      await adminSaveAiFeatureSettings({
        settings: nextSettings,
        adminUid: firebaseUser.uid,
        adminName: profile?.fullName || firebaseUser.email || 'Admin',
      });
      addToast('success', successMsg);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Không thể lưu cấu hình AI lên Firestore. Vui lòng thử lại.';
      addToast('error', msg);
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleMaster = () => {
    const nextVal = !aiFeatureSettings.masterEnabled;
    void commitSettings(
      { ...aiFeatureSettings, masterEnabled: nextVal },
      'master',
      nextVal
        ? 'Đã BẬT công tắc tổng AI cho toàn hệ thống.'
        : 'Đã TẮT toàn bộ tính năng AI để bảo vệ hạn mức.'
    );
  };

  const handleToggleFeature = (key: AiFeatureKey, labelVi: string) => {
    const nextVal = !aiFeatureSettings[key];
    void commitSettings(
      {
        ...aiFeatureSettings,
        [key]: nextVal,
      },
      key,
      nextVal ? `Đã BẬT tính năng "${labelVi}".` : `Đã TẮT tính năng "${labelVi}".`
    );
  };

  const handleApplyPreset = (preset: 'all_on' | 'quota_saver' | 'all_off') => {
    if (preset === 'all_on') {
      void commitSettings(
        {
          ...aiFeatureSettings,
          masterEnabled: true,
          aiChat: true,
          aiSpeakingMock: true,
          aiWriting: true,
          aiAdaptiveStory: true,
          aiListeningLab: true,
          aiListeningTts: true,
          aiVisualSnap: true,
          aiTopicQuiz: true,
          aiTranslate: true,
        },
        'preset_all_on',
        'Đã BẬT toàn bộ 9 tính năng AI trong ứng dụng.'
      );
      return;
    }

    if (preset === 'quota_saver') {
      void commitSettings(
        {
          ...aiFeatureSettings,
          masterEnabled: true,
          aiChat: true,
          aiSpeakingMock: true,
          aiWriting: true,
          aiAdaptiveStory: true,
          aiListeningLab: true,
          aiListeningTts: false,
          aiVisualSnap: false,
          aiTopicQuiz: true,
          aiTranslate: false,
        },
        'preset_quota_saver',
        'Đã bật Chế độ Tiết kiệm hạn mức (tắt TTS Studio, Phân tích Ảnh & Dịch AI tự động).'
      );
      return;
    }

    void commitSettings(
      {
        ...aiFeatureSettings,
        masterEnabled: false,
        aiChat: false,
        aiSpeakingMock: false,
        aiWriting: false,
        aiAdaptiveStory: false,
        aiListeningLab: false,
        aiListeningTts: false,
        aiVisualSnap: false,
        aiTopicQuiz: false,
        aiTranslate: false,
      },
      'preset_all_off',
      'Đã TẮT toàn bộ tính năng AI trên hệ thống.'
    );
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingNotice(true);
    try {
      await adminSaveAiFeatureSettings({
        settings: {
          ...aiFeatureSettings,
          disabledNoticeVi: noticeDraft.trim() || DEFAULT_DISABLED_AI_NOTICE_VI,
        },
        adminUid: firebaseUser.uid,
        adminName: profile?.fullName || firebaseUser.email || 'Admin',
      });
      addToast('success', 'Đã cập nhật thông báo hiển thị khi tính năng AI tạm tắt.');
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Không thể lưu thông báo. Vui lòng thử lại.';
      addToast('error', msg);
    } finally {
      setSavingNotice(false);
    }
  };

  const noticeChanged =
    noticeDraft.trim() !==
    (aiFeatureSettings.disabledNoticeVi || DEFAULT_DISABLED_AI_NOTICE_VI).trim();

  return (
    <div className="space-y-6">
      {/* Master Control & Quota Presets Panel */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl shadow-sm transition-colors ${
                aiFeatureSettings.masterEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              <Cpu className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Điều khiển Bật / Tắt Tính năng AI &amp; Hạn mức hệ thống
                </h2>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Thay đổi có hiệu lực ngay lập tức theo thời gian thực với toàn bộ học viên để chủ động kiểm soát hạn mức gọi API AI.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Đang hoạt động: {activeFeatureCount}/{AI_FEATURE_CATALOG.length} tính năng
                </span>
                {aiFeatureSettings.updatedByName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Cập nhật bởi {aiFeatureSettings.updatedByName}
                      {aiFeatureSettings.updatedAt
                        ? ` (${formatTimestampVi(aiFeatureSettings.updatedAt)})`
                        : ''}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Master Toggle Switch */}
          <div className="flex items-center justify-between lg:justify-end gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 shrink-0">
            <div className="text-left lg:text-right">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Công tắc tổng AI
              </p>
              <p
                className={`text-xs font-semibold ${
                  aiFeatureSettings.masterEnabled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {aiFeatureSettings.masterEnabled ? 'Hệ thống AI đang BẬT' : 'Đã TẮT toàn bộ AI'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={aiFeatureSettings.masterEnabled}
              aria-label="Công tắc tổng bật tắt toàn bộ tính năng AI"
              disabled={savingKey !== null}
              onClick={handleToggleMaster}
              className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] focus-visible:ring-offset-2 cursor-pointer disabled:opacity-60 ${
                aiFeatureSettings.masterEnabled
                  ? 'bg-emerald-600'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  aiFeatureSettings.masterEnabled ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Master Off Banner */}
        {!aiFeatureSettings.masterEnabled && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Công tắc tổng AI đang TẮT:</strong> Toàn bộ {AI_FEATURE_CATALOG.length} tính năng AI đang tạm khóa với học viên (dù công tắc riêng bên dưới đang bật là {individuallyEnabledCount}). Bật lại Công tắc tổng để khôi phục theo từng mục.
            </span>
          </div>
        )}

        {/* Quick Preset Bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
            Thiết lập nhanh:
          </span>
          <button
            type="button"
            disabled={savingKey !== null}
            onClick={() => handleApplyPreset('all_on')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {savingKey === 'preset_all_on' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            Bật tất cả (9/9)
          </button>

          <button
            type="button"
            disabled={savingKey !== null}
            onClick={() => handleApplyPreset('quota_saver')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {savingKey === 'preset_quota_saver' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Gauge className="h-3.5 w-3.5" />
            )}
            Tiết kiệm hạn mức (Tắt Ảnh, TTS &amp; Dịch tự động)
          </button>

          <button
            type="button"
            disabled={savingKey !== null}
            onClick={() => handleApplyPreset('all_off')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {savingKey === 'preset_all_off' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Power className="h-3.5 w-3.5" />
            )}
            Tắt tất cả AI
          </button>
        </div>
      </section>

      {/* Individual Per-Feature Toggle Cards */}
      <section className="grid gap-3.5 md:grid-cols-2">
        {AI_FEATURE_CATALOG.map((feature) => {
          const isIndividualOn = Boolean(aiFeatureSettings[feature.key]);
          const isEffectivelyOn = Boolean(aiFeatureSettings.masterEnabled && isIndividualOn);
          const isBusy = savingKey === feature.key;

          const quotaTextClass =
            feature.quotaImpact === 'high'
              ? 'text-rose-600 dark:text-rose-400'
              : feature.quotaImpact === 'medium'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-sky-700 dark:text-sky-400';

          return (
            <div
              key={feature.key}
              className={`rounded-2xl border p-4 sm:p-5 transition-colors shadow-xs flex flex-col justify-between gap-4 ${
                isEffectivelyOn
                  ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/60'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className={`font-semibold ${quotaTextClass}`}>
                      {feature.quotaLabelVi}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{feature.surfaceVi}</span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {feature.labelVi}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {feature.descriptionVi}
                  </p>
                </div>

                {/* Accessible Toggle Switch */}
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isIndividualOn}
                    aria-label={`Bật hoặc tắt ${feature.labelVi}`}
                    disabled={savingKey !== null}
                    onClick={() => handleToggleFeature(feature.key, feature.labelVi)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] focus-visible:ring-offset-2 cursor-pointer disabled:opacity-60 ${
                      isIndividualOn
                        ? aiFeatureSettings.masterEnabled
                          ? 'bg-emerald-600'
                          : 'bg-amber-500/80'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        isIndividualOn ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>

                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap ${
                      isBusy
                        ? 'text-slate-500 dark:text-slate-400'
                        : isEffectivelyOn
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : isIndividualOn && !aiFeatureSettings.masterEnabled
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                    {isBusy
                      ? 'Đang lưu...'
                      : isEffectivelyOn
                        ? 'Đang bật'
                        : isIndividualOn && !aiFeatureSettings.masterEnabled
                          ? 'Chờ bật tổng'
                          : 'Đang tắt'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Custom Disabled Notice Form */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
        <form onSubmit={handleSaveNotice} className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Sparkles className="h-4 w-4 text-[#FF6B00]" />
                Thông báo hiển thị cho học viên khi tính năng AI tạm tắt
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Thông báo này xuất hiện ngay trên các trang AI đang tắt để học viên hiểu rõ thay vì tưởng ứng dụng gặp lỗi.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
              {noticeDraft.length}/220
            </span>
          </div>

          <textarea
            rows={2}
            maxLength={220}
            value={noticeDraft}
            onChange={(e) => setNoticeDraft(e.target.value)}
            placeholder={DEFAULT_DISABLED_AI_NOTICE_VI}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#FF6B00] focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/20"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Chỉ tài khoản Quản trị viên đã xác thực mới có quyền thay đổi cấu hình này.
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNoticeDraft(DEFAULT_DISABLED_AI_NOTICE_VI)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Mặc định
              </button>
              <button
                type="submit"
                disabled={savingNotice || !noticeChanged}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B00] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#FF7E1F] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {savingNotice ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Lưu thông báo
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
