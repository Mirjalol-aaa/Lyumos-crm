import React from 'react';
import { useCRM } from '../../context/CRMContext';
import { X, Bell, CheckCheck, Trash2, Banknote, User, Cake, Calendar } from 'lucide-react';

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationDrawer: React.FC<DrawerProps> = ({ isOpen, onClose }) => {
  const {
    notifications,
    markNotificationRead,
    clearAllNotifications,
    setActivePage,
    setSelectedStudentId,
  } = useCRM();

  if (!isOpen) return null;

  const getIcon = (type: string) => {
    switch (type) {
      case 'payment':
        return <Banknote className="w-4 h-4 text-[#16A36A]" />;
      case 'student':
        return <User className="w-4 h-4 text-[#6F1028]" />;
      case 'birthday':
        return <Cake className="w-4 h-4 text-[#C89B3C]" />;
      case 'attendance':
        return <Calendar className="w-4 h-4 text-[#6F1028]" />;
      default:
        return <Bell className="w-4 h-4 text-[#667085]" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-[#1F2937]/30 backdrop-blur-xs"
      onClick={onClose}
    >
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-0 sm:pl-10">
        <div
          className="w-screen max-w-full sm:max-w-md bg-white shadow-2xl border-l border-[#E7E1D8] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-[#E7E1D8] bg-[#F8F6F2]/60 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F7E9ED] text-[#6F1028] flex items-center justify-center">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-[#1F2937]">
                  Bildirishnomalar
                </h2>
                <p className="text-[11px] text-[#667085]">
                  Tizim yangilanishlari va eslatmalar
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => void clearAllNotifications()}
                  className="p-2 rounded-lg text-[#667085] hover:text-[#C0392B] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
                  title="Barchasini tozalash"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Yopish"
                className="p-2 rounded-lg text-[#667085] hover:text-[#1F2937] hover:bg-[#F3EEE7] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 scrollbar-thin">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-center text-[#667085]">
                <CheckCheck className="w-10 h-10 mb-2 text-[#16A36A] opacity-70" />
                <p className="text-sm font-semibold text-[#1F2937]">Barchasi o‘qilgan</p>
                <p className="text-xs mt-0.5">Hozircha yangi bildirishnomalar mavjud emas.</p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    void markNotificationRead(n.id);
                    if (n.linkTo) {
                      setActivePage(n.linkTo.page);
                      if (n.linkTo.id) setSelectedStudentId(n.linkTo.id);
                    }
                    onClose();
                  }}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer relative ${
                    !n.read
                      ? 'bg-[#FCF8F5] border-[#6F1028]/25 hover:border-[#6F1028]/45'
                      : 'bg-white border-[#E7E1D8] hover:bg-[#FCF8F5]'
                  }`}
                >
                  {!n.read && (
                    <span className="absolute top-4 right-4 w-2 h-2 bg-[#6F1028] rounded-full" />
                  )}
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-[#F3EEE7] shrink-0">
                      {getIcon(n.type)}
                    </div>
                    <div className="flex-1 pr-3">
                      <h4 className="text-xs font-bold text-[#1F2937]">{n.title}</h4>
                      <p className="text-xs text-[#667085] mt-0.5 leading-relaxed">
                        {n.message}
                      </p>
                      <span className="text-[10px] text-[#98A2B3] mt-2 block font-medium">
                        {n.time}
                      </span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
