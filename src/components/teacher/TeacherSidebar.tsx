import React, { useState } from 'react';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';
import { LogoutConfirmModal } from '../modals/LogoutConfirmModal';
import lumosLogoMark from '../../assets/branding/lumos-logo-mark.png';
import {
  LayoutDashboard,
  Video,
  FileCheck2,
  CalendarCheck2,
  Users,
  ChevronRight,
  LogOut,
  X,
  Globe,
  Sun,
  Moon,
} from 'lucide-react';

export type TeacherPageType = 'dashboard' | 'lessons' | 'homework' | 'attendance' | 'students';

interface TeacherSidebarProps {
  activePage: TeacherPageType;
  setActivePage: (page: TeacherPageType) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}

export const TeacherSidebar: React.FC<TeacherSidebarProps> = ({
  activePage,
  setActivePage,
  collapsed,
  setCollapsed,
}) => {
  const { teachers, groups, settings, updateSettings } = useCRM();
  const { activeTeacherId, currentUser, homeworkTasks, submissions } = useLMS();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const currentTeacher = teachers.find((t) => t.id === activeTeacherId) || null;
  const myGroupIds = new Set(
    currentTeacher ? groups.filter((g) => g.teacherId === currentTeacher.id).map((g) => g.id) : []
  );
  const myTaskIds = new Set(
    homeworkTasks
      .filter((t) => (currentTeacher && t.teacherId === currentTeacher.id) || myGroupIds.has(t.groupId))
      .map((t) => t.id)
  );

  const pendingSubmissions = submissions.filter(
    (s) => s.status === 'pending' && myTaskIds.has(s.taskId)
  ).length;

  const navItems: {
    id: TeacherPageType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeColor?: string;
  }[] = [
    {
      id: 'dashboard',
      label: 'Bosh sahifa',
      icon: LayoutDashboard,
    },
    {
      id: 'lessons',
      label: 'Darslar & Videolar',
      icon: Video,
    },
    {
      id: 'homework',
      label: 'Uyga vazifalar (100 ball)',
      icon: FileCheck2,
      badge: pendingSubmissions > 0 ? pendingSubmissions : undefined,
      badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    },
    {
      id: 'attendance',
      label: 'Davomat olish',
      icon: CalendarCheck2,
    },
    {
      id: 'students',
      label: 'O‘quvchilarim',
      icon: Users,
    },
  ];

  return (
    <>
      {!collapsed && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setCollapsed(true)}
          className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen flex-col border-r border-slate-200/80 bg-white/95 backdrop-blur-xl transition-all duration-300 ease-out dark:border-slate-800/80 dark:bg-slate-900/95 lg:relative lg:z-20 lg:translate-x-0 ${
          collapsed ? '-translate-x-full w-72 lg:w-20 lg:translate-x-0' : 'translate-x-0 w-72 lg:w-64'
        }`}
      >
        {/* Brand */}
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-slate-100 px-4 dark:border-slate-800/60">
          <button
            type="button"
            onClick={() => {
              window.location.hash = '#/landing';
            }}
            className="flex min-w-0 items-center gap-3 overflow-hidden text-left group cursor-pointer"
            title="LUMOS Asosiy saytiga o‘tish"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500/20 via-yellow-500/10 to-amber-300/20 p-1.5 border border-amber-400/30 shadow-md shadow-amber-500/10 group-hover:scale-105 transition-transform">
              <img
                src={lumosLogoMark}
                alt="LUMOS Emblem"
                className="h-full w-full object-contain filter drop-shadow-[0_2px_8px_rgba(217,166,46,0.35)]"
              />
            </div>

            <div className={`min-w-0 flex-col ${collapsed ? 'lg:hidden' : 'flex'}`}>
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-black tracking-tight text-slate-900 dark:text-white group-hover:text-amber-600 transition-colors">
                  LUMOS
                </span>
                <span className="rounded-full bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Ustoz
                </span>
              </div>
              <span className="max-w-[170px] truncate text-[10px] font-medium text-slate-400">
                Ustoz LMS Portali
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
          <p className={`mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 ${collapsed ? 'lg:hidden' : ''}`}>
            O‘qituvchi Menusi
          </p>

          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActivePage(item.id);
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                      setCollapsed(true);
                    }
                  }}
                  title={collapsed ? item.label : undefined}
                  className={`group relative flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-200 ${
                    isActive
                      ? 'bg-[#5A0B1C] font-semibold text-white shadow-md shadow-[#5A0B1C]/20'
                      : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                  } ${collapsed ? 'lg:justify-center lg:px-0' : ''}`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 transition-all duration-200 ${
                      isActive ? 'text-white' : 'text-slate-500 group-hover:text-[#5A0B1C] dark:text-slate-400 dark:group-hover:text-[#D9A62E]'
                    }`}
                  />

                  <span className={`min-w-0 flex-1 truncate text-left ${collapsed ? 'lg:hidden' : ''}`}>
                    {item.label}
                  </span>

                  {item.badge !== undefined && (
                    <span
                      className={`min-w-[26px] rounded-full px-2 py-0.5 text-center text-[11px] font-bold ${
                        isActive ? 'bg-white/20 text-white' : item.badgeColor
                      } ${collapsed ? 'lg:hidden' : ''}`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {isActive && (
                    <ChevronRight className={`h-4 w-4 shrink-0 text-white/80 ${collapsed ? 'lg:hidden' : ''}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer with Active Teacher Profile & Logout Modal trigger */}
        <div className="shrink-0 border-t border-slate-100 p-3 dark:border-slate-800/60 space-y-2">
          {/* Main Website / Public Page Button */}
          <button
            type="button"
            onClick={() => {
              window.location.hash = '#/landing';
            }}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/60 transition-all shadow-xs"
            title="LUMOS Asosiy saytiga o‘tish"
          >
            <Globe className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className={collapsed ? 'lg:hidden' : ''}>🌐 Asosiy Sayt & Kurslar</span>
          </button>

          <div className={`flex items-center gap-3 rounded-2xl border border-slate-200/60 bg-slate-50/80 p-2.5 dark:border-slate-700/50 dark:bg-slate-800/50 ${collapsed ? 'lg:justify-center' : ''}`}>
            <img
              src={currentTeacher?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=250'}
              alt={currentTeacher?.fullName}
              className="h-9 w-9 rounded-full object-cover ring-2 ring-[#5A0B1C]/20 dark:ring-amber-500/20"
            />

            <div className={`min-w-0 flex-1 ${collapsed ? 'lg:hidden' : ''}`}>
              <p className="truncate text-xs font-bold text-slate-800 dark:text-white">
                {currentTeacher?.fullName || currentUser?.name || 'O‘qituvchi'}
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                Ustoz Paneli
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                updateSettings({
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                });
              }}
              title={settings.theme === 'dark' ? "Yorug' rejimga o'tish" : "Qorong'i rejimga o'tish"}
              className={`rounded-xl p-2 text-slate-400 hover:bg-slate-200/60 hover:text-amber-500 dark:hover:bg-slate-700/60 dark:hover:text-amber-400 transition-colors ${collapsed ? 'lg:hidden' : ''}`}
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsLogoutModalOpen(true)}
              title="Tizimdan chiqish"
              className={`rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 transition-colors ${collapsed ? 'lg:hidden' : ''}`}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Logout Confirmation Modal */}
      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
      />
    </>
  );
};
