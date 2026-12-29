import React, { useEffect } from 'react';
import { GraduationCap } from 'lucide-react';
import { UsernameLoginShell } from '../../components/auth/UsernameLoginShell';

interface StudentLoginProps {
  onSwitchToAdmin: () => void;
  onBackToHome?: () => void;
}

export const StudentLogin: React.FC<StudentLoginProps> = ({
  onSwitchToAdmin,
  onBackToHome,
}) => {
  useEffect(() => {
    document.title = 'LUMOS LMS — Talaba va Ota-ona kabineti';
  }, []);

  const handleBackToHome = () => {
    if (onBackToHome) {
      onBackToHome();
    } else {
      window.location.hash = '#/';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <UsernameLoginShell
      badgeIcon={<GraduationCap className="w-4 h-4 text-[#C89B3C]" />}
      badgeText="Talaba va Ota-ona kabineti"
      heroTitle="Darslar, uyga vazifalar, davomat va to‘lov holatini kuzatib boring"
      heroSubtitle="O‘quvchilar va ota-onalar uchun shaxsiy xavfsiz kabinet. Har bir foydalanuvchi faqat o‘ziga ruxsat etilgan ma’lumotlarni ko‘radi."
      brandFooter={`© ${new Date().getFullYear()} LUMOS LMS`}
      cardTitle="Talaba / Ota-ona kirishi"
      cardSubtitle="Markaz tomonidan berilgan login va parolingizni kiriting."
      usernamePlaceholder="Login (masalan: azizbek)"
      submitLabel="Kabinetga kirish"
      bottomHint="Login va parol olish uchun markaz administratoriga murojaat qiling."
      switchLabel="Admin / Ustoz kirishi"
      onSwitchPortal={onSwitchToAdmin}
      onBackToHome={handleBackToHome}
      allowedScope="student"
      onLoginSuccess={(role) => {
        if (role === 'parent') {
          window.location.hash = '#/parent';
        } else {
          window.location.hash = '#/student-portal';
        }
      }}
    />
  );
};
