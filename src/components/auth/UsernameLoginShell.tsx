import React, { useState } from 'react';
import { useLMS } from '../../context/LMSContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { UserRole } from '../../types/lms';
import {
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  KeyRound,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import lumosLogoMark from '../../assets/branding/lumos-logo-mark.png';

interface UsernameLoginShellProps {
  badgeIcon: React.ReactNode;
  badgeText: string;
  heroTitle: string;
  heroSubtitle: string;
  brandFooter: string;
  cardTitle: string;
  cardSubtitle: string;
  usernamePlaceholder: string;
  submitLabel: string;
  bottomHint: string;
  switchLabel: string;
  onSwitchPortal: () => void;
  onBackToHome: () => void;
  allowedScope: 'admin_teacher' | 'student';
  onLoginSuccess: (role: UserRole) => void;
}

export const UsernameLoginShell: React.FC<UsernameLoginShellProps> = ({
  badgeIcon,
  badgeText,
  heroTitle,
  heroSubtitle,
  brandFooter,
  cardTitle,
  cardSubtitle,
  usernamePlaceholder,
  submitLabel,
  bottomHint,
  switchLabel,
  onSwitchPortal,
  onBackToHome,
  allowedScope,
  onLoginSuccess,
}) => {
  const { loginWithCredentials, authError, clearAuthError } = useLMS();
  const [loginInput, setLoginInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Optional password recovery helper (supports email-free instructions + optional email reset)
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [isSendingRecovery, setIsSendingRecovery] = useState(false);

  const displayedError = localError || authError || '';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLocalError('');
    clearAuthError();

    if (!loginInput.trim() || !passwordInput.trim()) {
      setLocalError('Iltimos, login va parolni kiriting.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await loginWithCredentials(loginInput, passwordInput, allowedScope);
      if (!res.success) {
        setLocalError(res.message || 'Login yoki parol noto‘g‘ri.');
        return;
      }
      onLoginSuccess(res.role || 'student');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = recoveryEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      setRecoveryMessage('Email orqali tiklash uchun to‘g‘ri email kiriting yoki administratorga murojaat qiling.');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setRecoveryMessage('Server ulanishi sozlanmagan.');
      return;
    }
    setIsSendingRecovery(true);
    try {
      await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname + '#/login',
      });
      setRecoveryMessage(
        'Agar ushbu email tizimga biriktirilgan bo‘lsa, parolni tiklash havolasi yuborildi.'
      );
    } catch {
      setRecoveryMessage('So‘rov yuborishda xatolik yuz berdi.');
    } finally {
      setIsSendingRecovery(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#F8F6F2] font-sans antialiased text-[#1F2937] selection:bg-[#6F1028] selection:text-white">
      {/* LEFT PANEL: Burgundy & Gold Lumos Brand Panel */}
      <div className="hidden lg:flex lg:w-1/2 min-h-screen bg-[#4A0B1B] text-[#F7F0E2] flex-col justify-between p-12 relative overflow-hidden">
        <div className="relative z-10 flex items-center gap-3">
          <img
            src={lumosLogoMark}
            alt="LUMOS"
            className="h-11 w-11 object-contain drop-shadow-[0_2px_10px_rgba(200,155,60,0.45)]"
          />
          <span className="text-2xl font-black tracking-wider text-[#C89B3C] font-serif">
            LUMOS
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#6F1028] border border-[#C89B3C]/35 px-3.5 py-1.5 text-xs font-semibold text-[#F7F0E2]">
            {badgeIcon}
            <span>{badgeText}</span>
          </div>
          <h1 className="text-3xl font-bold leading-snug text-white">
            {heroTitle}
          </h1>
          <p className="text-sm text-[#F7F0E2]/80 leading-relaxed">
            {heroSubtitle}
          </p>
        </div>

        <div className="relative z-10 text-xs text-[#F7F0E2]/60">
          {brandFooter}
        </div>
      </div>

      {/* RIGHT PANEL: Clean Login Card */}
      <div className="flex-1 flex flex-col justify-between p-5 sm:p-10 lg:p-16 max-w-lg mx-auto w-full">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#667085] hover:text-[#6F1028] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Asosiy sahifaga qaytish
          </button>

          <button
            type="button"
            onClick={onSwitchPortal}
            className="px-3 py-1.5 rounded-xl bg-white border border-[#E7E1D8] text-xs font-semibold text-[#6F1028] hover:bg-[#F7E9ED] transition-colors cursor-pointer"
          >
            {switchLabel}
          </button>
        </div>

        <div className="my-auto py-8">
          <div className="bg-white border border-[#E7E1D8] rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex items-center gap-3 lg:hidden pb-2 border-b border-[#F3EEE7]">
              <img src={lumosLogoMark} alt="LUMOS" className="h-9 w-9 object-contain" />
              <div>
                <span className="text-base font-black text-[#4A0B1B] font-serif">LUMOS</span>
                <p className="text-[11px] text-[#667085]">{badgeText}</p>
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-bold text-[#1F2937]">{cardTitle}</h2>
              <p className="text-sm text-[#667085] mt-1">{cardSubtitle}</p>
            </div>

            {displayedError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{displayedError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor={`login-input-${allowedScope}`}
                  className="block text-xs font-semibold text-[#1F2937]"
                >
                  Login
                </label>
                <input
                  id={`login-input-${allowedScope}`}
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  value={loginInput}
                  onChange={(e) => setLoginInput(e.target.value)}
                  placeholder={usernamePlaceholder}
                  disabled={isLoading}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#6F1028] focus:ring-2 focus:ring-[#6F1028]/15"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor={`password-input-${allowedScope}`}
                    className="block text-xs font-semibold text-[#1F2937]"
                  >
                    Parol
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsRecoveryOpen((prev) => !prev);
                      setRecoveryMessage('');
                    }}
                    className="text-[11px] font-semibold text-[#6F1028] hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <HelpCircle className="w-3 h-3" />
                    Parolni unutdingizmi?
                  </button>
                </div>

                <div className="relative">
                  <input
                    id={`password-input-${allowedScope}`}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    disabled={isLoading}
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#6F1028] focus:ring-2 focus:ring-[#6F1028]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#1F2937] cursor-pointer p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-11 rounded-xl bg-[#6F1028] hover:bg-[#4A0B1B] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>{isLoading ? 'Tekshirilmoqda…' : submitLabel}</span>
                {!isLoading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {isRecoveryOpen && (
              <div className="rounded-xl border border-[#E8D8B8] bg-[#F7F0E2] p-4 space-y-3 text-xs text-[#6F1028]">
                <div className="flex items-start gap-2">
                  <KeyRound className="w-4 h-4 shrink-0 text-[#C89B3C] mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">Parolni tiklash tartibi (emailsiz):</p>
                    <p className="text-[#1F2937] leading-relaxed">
                      Login nomingizni markaz administratoriga ayting — Admin panelidagi
                      <strong> «Foydalanuvchilar &amp; Loginlar» </strong>
                      bo‘limidan sizga darhol yangi bir martalik parol tiklab beriladi.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleEmailRecovery} className="pt-2 border-t border-[#E8D8B8] space-y-2">
                  <p className="text-[11px] font-semibold text-[#667085]">
                    Agar hisobingizga shaxsiy email biriktirilgan bo‘lsa (ixtiyoriy):
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="Email manzilingiz (ixtiyoriy)"
                      className="flex-1 h-9 px-3 rounded-lg bg-white border border-[#E7E1D8] text-xs text-[#1F2937] focus:outline-none focus:border-[#6F1028]"
                    />
                    <button
                      type="submit"
                      disabled={isSendingRecovery}
                      className="px-3 h-9 rounded-lg bg-[#6F1028] text-white text-[11px] font-semibold hover:bg-[#4A0B1B] disabled:opacity-60 cursor-pointer shrink-0"
                    >
                      {isSendingRecovery ? '...' : 'Yuborish'}
                    </button>
                  </div>
                  {recoveryMessage && (
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#16A36A]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{recoveryMessage}</span>
                    </p>
                  )}
                </form>
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-[#98A2B3]">{bottomHint}</p>
      </div>
    </div>
  );
};
