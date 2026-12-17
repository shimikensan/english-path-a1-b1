import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  Plane,
  RefreshCw,
  RotateCw,
  Trophy,
} from 'lucide-react';
import { HudOverlay } from '../components/HudOverlay';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useApp } from '../context/AppContext';
import { APP_BRAND, AUTH_HERO_IMAGE } from '../data';
import type { LearnerCEFRLevel } from '../types';
import { forceAppUpdateAndReload } from '../utils/appReload';

type AuthMode = 'login' | 'register' | 'reset';

const SIGNUP_LEVEL_LABELS: Record<LearnerCEFRLevel, string> = {
  A1: 'Cơ bản',
  A2: 'Sơ cấp',
  B1: 'Trung cấp',
  B2: 'Trung cao',
  C1: 'Cao cấp',
};

export function AuthPage() {
  const {
    firebaseUser,
    needsEmailVerification,
    revokedNotice,
    clearRevokedNotice,
    signInWithEmail,
    signUpWithEmail,
    sendResetPasswordEmail,
    resendVerificationEmail,
    refreshVerificationStatus,
    signOutUser,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [level, setLevel] = useState<LearnerCEFRLevel>('A1');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const [reloadingApp, setReloadingApp] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    clearRevokedNotice();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (mode === 'register') {
        if (!fullName.trim()) {
          setErrorMsg('Vui lòng nhập họ và tên của bạn.');
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Mật khẩu cần tối thiểu 6 ký tự.');
          return;
        }
        await signUpWithEmail(fullName, email, password, level);
      } else {
        await sendResetPasswordEmail(email);
        setInfoMsg('Liên kết đặt lại mật khẩu đã được gửi tới email của bạn.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đã xảy ra lỗi. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  // Dedicated verified-email gate for newly registered email/password users
  if (needsEmailVerification && firebaseUser) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <div className="w-12 h-12 rounded-xl bg-[#FF6B00]/15 text-[#FF6B00] dark:text-[#FF8524] border border-[#FF6B00]/30 flex items-center justify-center mb-5">
            <Mail className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Xác thực địa chỉ email
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
            Chúng tôi đã gửi email xác thực tới{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {firebaseUser.email}
            </span>
            . Vui lòng mở hộp thư và nhấn vào liên kết xác thực để kích hoạt đồng bộ tiến độ trên Cloud Firestore.
          </p>

          <div className="space-y-3">
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await refreshVerificationStatus();
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FF6B00] text-white text-sm font-semibold hover:bg-[#FF7E1F] transition-colors disabled:opacity-60 shadow-[0_0_20px_rgba(255,107,0,0.24)]"
            >
              <CheckCircle2 className="w-4 h-4" />
              Tôi đã xác thực — Vào học ngay
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void resendVerificationEmail()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Gửi lại email xác thực
            </button>

            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Quay lại trang đăng nhập
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Subtle Cockpit Heads-Up Display (HUD) Overlay */}
      <HudOverlay variant="fullscreen" />

      {/* Minimal 3-zone top bar */}
      <header className="relative z-30 pt-[env(safe-area-inset-top)] border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-14 sm:h-16 px-3 sm:px-6 lg:px-10 flex items-center justify-between gap-2 sm:gap-6 overflow-x-clip">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#FF6B00] to-[#D94E00] text-white flex items-center justify-center shrink-0 ring-1 ring-[#FF8C2E]/50 shadow-[0_0_14px_rgba(255,107,0,0.3)]">
            <Plane className="w-4 h-4" />
          </div>
          <span className="text-xs sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            {APP_BRAND.fullName}
          </span>
        </div>

        <div className="hidden md:flex items-center gap-4 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
          <span>Lộ trình CEFR A1–C1 & Chuyên ngành</span>
          <span aria-hidden="true">·</span>
          <span>51 bài học & 765 từ vựng IPA</span>
          <span aria-hidden="true">·</span>
          <span>Đồng bộ Firebase</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton iconOnlyOnMobile />
          <button
            type="button"
            disabled={reloadingApp}
            onClick={async () => {
              if (reloadingApp) return;
              setReloadingApp(true);
              try {
                await forceAppUpdateAndReload();
              } finally {
                setReloadingApp(false);
              }
            }}
            title="Tải lại ứng dụng & cập nhật phiên bản mới nhất"
            aria-label="Tải lại để cập nhật phiên bản mới"
            className="inline-flex items-center justify-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RotateCw className={`w-3.5 h-3.5 shrink-0 ${reloadingApp ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{reloadingApp ? 'Đang tải...' : 'Reload'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              document.getElementById('public-leaderboard')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#FF6B00]/50 bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/20 transition-colors whitespace-nowrap"
          >
            <Trophy className="w-3.5 h-3.5 text-[#FF6B00] dark:text-[#FF8524] shrink-0" />
            <span className="sm:hidden">BXH</span>
            <span className="hidden sm:inline">Bảng xếp hạng</span>
          </button>
        </div>
        </div>
      </header>

      {/* Split Editorial Auth Layout */}
      <div className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-stretch">
        {/* Left Visual Showcase */}
        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-[#07111F] min-h-[280px] lg:min-h-[580px] flex flex-col justify-end">
          {!imgError ? (
            <img
              src={AUTH_HERO_IMAGE}
              alt="Cậu bé Pilot vui vẻ trong buồng lái máy bay cùng sổ tay học tiếng Anh trên nền trời xanh"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-top"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#0D1C30] via-[#09182E] to-[#07111F]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#07111F]/95 via-[#07111F]/50 to-transparent" />

          <div className="relative z-10 p-5 sm:p-8 text-white space-y-3.5 sm:space-y-4">
            <p className="text-xs font-semibold text-[#FF8524] tracking-wide">
              Học tiếng Anh cùng Cậu bé Pilot · Chặng bay CEFR A1 → C1 & Chuyên ngành
            </p>
            <h1 className="text-xl sm:text-3xl font-extrabold leading-tight text-balance">
              Cất cánh cùng Cậu bé Pilot — Chinh phục tiếng Anh từ A1 đến C1 & Chuyên ngành.
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-lg">
              Mỗi chặng bay gồm 4 phần trọn vẹn: Flashcard phát âm chuẩn IPA, Mẫu câu kèm hội thoại thực tế, Ngữ pháp giải thích dễ hiểu bằng tiếng Việt và Bài kiểm tra 15 câu lưu điểm tự động.
            </p>
            <div className="pt-3 border-t border-white/15 grid grid-cols-3 gap-3 sm:gap-4 tabular-nums">
              <div>
                <div className="text-lg sm:text-xl font-bold text-white">51</div>
                <div className="text-[11px] sm:text-xs text-slate-300">Chặng bài A1–C1 & ESP</div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-bold text-white">765</div>
                <div className="text-[11px] sm:text-xs text-slate-300">Từ vựng & IPA</div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-bold text-white">765</div>
                <div className="text-[11px] sm:text-xs text-slate-300">Câu trắc nghiệm</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Form Card */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 sm:p-8 lg:p-10 flex flex-col justify-center">
          {/* Pilot Aviation Wings & Horizon Compass Emblem */}
          <div className="flex flex-col items-center text-center mb-6 sm:mb-7 select-none">
            <div className="relative w-full max-w-[260px] flex items-center justify-center">
              <svg
                viewBox="0 0 280 112"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-60 sm:w-64 h-auto drop-shadow-[0_6px_18px_rgba(255,107,0,0.16)]"
                role="img"
                aria-label="Huy hiệu Đôi cánh Phi công Cậu bé Pilot"
              >
                <defs>
                  <linearGradient id="pilotWingGradL" x1="18" y1="42" x2="112" y2="66" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FDE047" />
                    <stop offset="45%" stopColor="#FF8524" />
                    <stop offset="100%" stopColor="#D94E00" />
                  </linearGradient>
                  <linearGradient id="pilotWingGradR" x1="262" y1="42" x2="168" y2="66" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FDE047" />
                    <stop offset="45%" stopColor="#FF8524" />
                    <stop offset="100%" stopColor="#D94E00" />
                  </linearGradient>
                  <linearGradient id="pilotCrestBg" x1="140" y1="18" x2="140" y2="94" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#16325C" />
                    <stop offset="100%" stopColor="#091528" />
                  </linearGradient>
                  <linearGradient id="pilotCrestRing" x1="108" y1="22" x2="172" y2="90" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FDE047" />
                    <stop offset="50%" stopColor="#FF6B00" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                  <radialGradient id="pilotSkyGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#FF6B00" stopOpacity="0.22" />
                    <stop offset="65%" stopColor="#38BDF8" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Subtle atmospheric radial glow behind crest */}
                <circle cx="140" cy="56" r="52" fill="url(#pilotSkyGlow)" />

                {/* Outer dashed radar / compass arc */}
                <circle
                  cx="140"
                  cy="56"
                  r="46"
                  className="stroke-slate-300 dark:stroke-slate-700"
                  strokeWidth="1"
                  strokeDasharray="3 5"
                />
                {/* Cardinal compass ticks */}
                <path
                  d="M140 5V11M140 101V107M89 56H95M185 56H191"
                  className="stroke-slate-400 dark:stroke-slate-500"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />

                {/* Left Swept Pilot Wing (3 aerodynamic feathers) */}
                <path
                  d="M103 45L20 34C23 41 31 46 43 48L101 53Z"
                  fill="url(#pilotWingGradL)"
                />
                <path
                  d="M101 56L34 52C38 58 46 62 58 63L103 64Z"
                  fill="url(#pilotWingGradL)"
                  fillOpacity="0.88"
                />
                <path
                  d="M104 67L52 67C57 72 65 75 76 75L108 73Z"
                  fill="url(#pilotWingGradL)"
                  fillOpacity="0.72"
                />
                {/* Left wing sky-accent highlight */}
                <path
                  d="M27 37L98 46.5"
                  stroke="#FFF7ED"
                  strokeOpacity="0.55"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />

                {/* Right Swept Pilot Wing (3 aerodynamic feathers) */}
                <path
                  d="M177 45L260 34C257 41 249 46 237 48L179 53Z"
                  fill="url(#pilotWingGradR)"
                />
                <path
                  d="M179 56L246 52C242 58 234 62 222 63L177 64Z"
                  fill="url(#pilotWingGradR)"
                  fillOpacity="0.88"
                />
                <path
                  d="M176 67L228 67C223 72 215 75 204 75L172 73Z"
                  fill="url(#pilotWingGradR)"
                  fillOpacity="0.72"
                />
                {/* Right wing sky-accent highlight */}
                <path
                  d="M253 37L182 46.5"
                  stroke="#FFF7ED"
                  strokeOpacity="0.55"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />

                {/* Center Cockpit Medallion */}
                <circle
                  cx="140"
                  cy="56"
                  r="35"
                  fill="url(#pilotCrestBg)"
                  stroke="url(#pilotCrestRing)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="140"
                  cy="56"
                  r="29"
                  stroke="#38BDF8"
                  strokeOpacity="0.32"
                  strokeWidth="1"
                />

                {/* Horizon attitude indicator lines inside medallion */}
                <path
                  d="M116 58H126M154 58H164"
                  stroke="#38BDF8"
                  strokeOpacity="0.6"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <path
                  d="M120 71C127 66 153 66 160 71"
                  stroke="#FF8524"
                  strokeOpacity="0.55"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />

                {/* Crisp Climbing Airplane Silhouette */}
                <g transform="translate(140 53) rotate(-18)">
                  <path
                    d="M0 -17C1.9 -17 3.2 -14.2 3.2 -9.5V-3.2L16.5 4.4V8L3.2 4.1V11.2L7.4 14.3V16.8L0 14.8L-7.4 16.8V14.3L-3.2 11.2V4.1L-16.5 8V4.4L-3.2 -3.2V-9.5C-3.2 -14.2 -1.9 -17 0 -17Z"
                    fill="#FFFFFF"
                  />
                  <path
                    d="M0 -14.5C0.9 -14.5 1.5 -12.6 1.5 -9.5V12.5L0 12L-1.5 12.5V-9.5C-1.5 -12.6 -0.9 -14.5 0 -14.5Z"
                    fill="#FF8524"
                    fillOpacity="0.35"
                  />
                </g>

                {/* Top Pilot Captain Star */}
                <path
                  d="M140 13.5L141.6 17L145.4 17.5L142.6 20.1L143.3 23.9L140 22.1L136.7 23.9L137.4 20.1L134.6 17.5L138.4 17L140 13.5Z"
                  fill="#FDE047"
                />
              </svg>
            </div>
            <p className="mt-1.5 text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              Buồng lái Phi công Anh ngữ
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>CEFR A1–C1</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>Chuyên ngành</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>Cậu bé Pilot</span>
            </p>
          </div>

          {/* Segmented Mode Switch */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Đăng ký mới
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'reset'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Quên mật khẩu
            </button>
          </div>

          {(errorMsg || revokedNotice) && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm text-rose-700 dark:text-rose-300 leading-relaxed"
            >
              {errorMsg || revokedNotice}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 leading-relaxed">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Họ và tên
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  maxLength={100}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh Anh"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Địa chỉ Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Mật khẩu
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                />
              </div>
            )}

            {mode === 'register' && (
              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Trình độ xuất phát của bạn
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {(['A1', 'A2', 'B1', 'B2', 'C1'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevel(lvl)}
                      className={`py-2 px-2 rounded-xl border text-xs font-semibold transition-colors text-center ${
                        level === lvl
                          ? 'border-[#FF6B00] bg-[#FF6B00]/12 dark:bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div>{lvl}</div>
                      <div className="text-[10px] font-normal opacity-80">{SIGNUP_LEVEL_LABELS[lvl]}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FF6B00] text-white text-sm font-bold hover:bg-[#FF7E1F] transition-colors disabled:opacity-60 shadow-[0_0_20px_rgba(255,107,0,0.24)]"
            >
              {mode === 'reset' ? (
                <>
                  <KeyRound className="w-4 h-4" />
                  {submitting ? 'Đang gửi...' : 'Gửi email đặt lại mật khẩu'}
                </>
              ) : (
                <>
                  {submitting
                    ? 'Đang xử lý...'
                    : mode === 'login'
                      ? 'Đăng nhập ngay'
                      : 'Tạo tài khoản & Bắt đầu học'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Public Live Completion Leaderboard (Accessible Before Sign-In) */}
      <section
        id="public-leaderboard"
        className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-12"
      >
        <LeaderboardPanel
          onRequireLogin={() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      </section>

      <footer className="relative z-10 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4 px-6 lg:px-10">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{APP_BRAND.fullName} · Nền tảng học tiếng Anh chuẩn CEFR A1–C1 & Chuyên ngành</span>
          <span className="font-mono font-medium text-slate-600 dark:text-slate-300">
            {APP_BRAND.copyright}
          </span>
        </div>
      </footer>
    </div>
  );
}
