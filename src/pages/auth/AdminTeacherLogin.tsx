import React, { useEffect } from 'react';
import { ShieldCheck } from 'lucide-react';
import { UsernameLoginShell } from '../../components/auth/UsernameLoginShell';

interface AdminTeacherLoginProps {
  onSwitchToStudent: () => void;
  onBackToHome?: () => void;
}

export const AdminTeacherLogin: React.FC<AdminTeacherLoginProps> = ({
  onSwitchToStudent,
  onBackToHome,
}) => {
  useEffect(() => {
    document.title = 'LUMOS ERP — Tizimga kirish';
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
      badgeIcon={<ShieldCheck className="w-4 h-4 text-[#C89B3C]" />}
      badgeText="O‘quv markazini boshqarish tizimi"
      heroTitle="Administrator, menejer va o‘qituvchilar uchun yagona boshqaruv portali"
      heroSubtitle="Guruhlar, dars jadvali, davomat, to‘lovlar va o‘quvchilar faoliyatini shaxsiy login hamda parol orqali xavfsiz boshqaring."
      brandFooter={`© ${new Date().getFullYear()} LUMOS Education Management System`}
      cardTitle="Tizimga kirish"
      cardSubtitle="Shaxsiy login nomingiz va parolingizni kiriting."
      usernamePlaceholder="Login (masalan: Mirjalol)"
      submitLabel="Tizimga kirish"
      bottomHint="Hisobingiz bo‘lmasa, markaz bosh administratoriga murojaat qiling."
      switchLabel="Talaba / Ota-ona"
      onSwitchPortal={onSwitchToStudent}
      onBackToHome={handleBackToHome}
      allowedScope="admin_teacher"
      onLoginSuccess={(role) => {
        if (role === 'teacher') {
          window.location.hash = '#/teacher';
        } else {
          window.location.hash = '#/dashboard';
        }
      }}
    />
  );
};
