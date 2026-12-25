import React, { useState, useEffect } from 'react';
import { useLMS } from '../../context/LMSContext';
import { Eye, EyeOff, ArrowRight, ArrowLeft, GraduationCap, AlertCircle } from 'lucide-react';
import lumosLogoMark from '../../assets/branding/lumos-logo-mark.png';

interface StudentLoginProps {
  onSwitchToAdmin: () => void;
  onBackToHome?: () => void;
}

export const StudentLogin: React.FC<StudentLoginProps> = ({
  onSwitchToAdmin,
  onBackToHome,
}) => {
  const { loginWithCredentials } = useLMS();
  const [studentEmailInput, setStudentEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    document.title = 'LUMOS LMS — Talaba va Ota-ona portali';
  }, []);

  const handleBackToHome = () => {
    if (onBackToHome) {
      onBackToHome();
    } else {
      window.location.hash = '#/';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setError('');

    if (!studentEmailInput.trim() || !passwordInput.trim()) {
      setError('Iltimos, email va parolni kiriting.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await loginWithCredentials(studentEmailInput, passwordInput, 'student');
      if (!res.success) {
        setError(res.message || 'Email yoki parol noto‘g‘ri.');
        return;
      }

      if (res.role === 'parent') {
        window.location.hash = '#/parent';
      } else {
        window.location.hash = '#/student-portal';
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#F8F6F2] font-sans antialiased text-[#1F2937] selection:bg-[#6F1028] selection:text-white">
      {/* LEFT PANEL */}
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
            <GraduationCap className="w-4 h-4 text-[#C89B3C]" />
            <span>Talaba va Ota-ona kabineti</span>
          </div>
          <h1 className="text-3xl font-bold leading-snug text-white">
            Darslar, uyga vazifalar, davomat va to‘lov holatini kuzatib boring
          </h1>
          <p className="text-sm text-[#F7F0E2]/80 leading-relaxed">
            O‘quvchilar va ota-onalar uchun shaxsiy xavfsiz kabinet. Har bir foydalanuvchi faqat o‘ziga ruxsat etilgan ma’lumotlarni ko‘radi.
          </p>
        </div>

        <div className="relative z-10 text-xs text-[#F7F0E2]/60">
          © {new Date().getFullYear()} LUMOS LMS
        </div>
      </div>

      {/* RIGHT PANEL */}
      <div className="flex-1 flex flex-col justify-between p-5 sm:p-10 lg:p-16 max-w-lg mx-auto w-full">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBackToHome}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#667085] hover:text-[#6F1028] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Asosiy sahifaga qaytish
          </button>

          <button
            type="button"
            onClick={onSwitchToAdmin}
            className="px-3 py-1.5 rounded-xl bg-white border border-[#E7E1D8] text-xs font-semibold text-[#6F1028] hover:bg-[#F7E9ED] transition-colors cursor-pointer"
          >
            Xodimlar kirishi
          </button>
        </div>

        <div className="my-auto py-8">
          <div className="bg-white border border-[#E7E1D8] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[#1F2937]">
                Talaba / Ota-ona kirishi
              </h2>
              <p className="text-sm text-[#667085] mt-1">
                Markaz tomonidan biriktirilgan email va parolingizni kiriting.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Email manzil
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={studentEmailInput}
                  onChange={(e) => setStudentEmailInput(e.target.value)}
                  placeholder="talaba@lumos.uz"
                  disabled={isLoading}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#6F1028] focus:ring-2 focus:ring-[#6F1028]/15"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Parol
                </label>
                <div className="relative">
                  <input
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
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#1F2937] cursor-pointer"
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
                <span>{isLoading ? 'Tekshirilmoqda…' : 'Kabinetga kirish'}</span>
                {!isLoading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </div>

        <p className="text-center text-xs text-[#98A2B3]">
          Kirish ma’lumotlarini olish uchun markaz administratoriga murojaat qiling.
        </p>
      </div>
    </div>
  );
};
