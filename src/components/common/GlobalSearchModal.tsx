import React, { useState, useEffect } from 'react';
import { useCRM } from '../../context/CRMContext';
import { Search, X, User, GraduationCap, BookOpen, ArrowRight } from 'lucide-react';

export const GlobalSearchModal: React.FC = () => {
  const {
    isGlobalSearchOpen,
    setIsGlobalSearchOpen,
    students,
    teachers,
    groups,
    setSelectedStudentId,
    setSelectedTeacherId,
    setSelectedGroupId,
    setActivePage,
  } = useCRM();

  const [term, setTerm] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen(true);
      }
      if (e.key === 'Escape' && isGlobalSearchOpen) {
        setIsGlobalSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGlobalSearchOpen, setIsGlobalSearchOpen]);

  if (!isGlobalSearchOpen) return null;

  const q = term.trim().toLowerCase();

  const matchedStudents = q
    ? students
        .filter(
          (s) =>
            s.fullName.toLowerCase().includes(q) ||
            s.id.toLowerCase().includes(q) ||
            s.phone.includes(term.trim()) ||
            s.groupName.toLowerCase().includes(q)
        )
        .slice(0, 5)
    : students.slice(0, 3);

  const matchedTeachers = q
    ? teachers
        .filter(
          (t) =>
            t.fullName.toLowerCase().includes(q) ||
            t.subjects.some((sub) => sub.toLowerCase().includes(q))
        )
        .slice(0, 4)
    : teachers.slice(0, 2);

  const matchedGroups = q
    ? groups
        .filter(
          (g) =>
            g.name.toLowerCase().includes(q) ||
            g.subject.toLowerCase().includes(q) ||
            g.teacherName.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : groups.slice(0, 2);

  const hasResults =
    matchedStudents.length > 0 || matchedTeachers.length > 0 || matchedGroups.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-6 sm:pt-20 px-3 sm:px-4 bg-[#1F2937]/35 backdrop-blur-xs"
      onClick={() => setIsGlobalSearchOpen(false)}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-[#E7E1D8] overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[#E7E1D8] bg-[#F8F6F2]/70">
          <Search className="w-5 h-5 text-[#667085] shrink-0" />
          <input
            autoFocus
            type="text"
            placeholder="O‘quvchi, ustoz, guruh yoki telefon bo‘yicha qidirish…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[#1F2937] placeholder:text-[#98A2B3] outline-none"
          />
          {term && (
            <button
              type="button"
              onClick={() => setTerm('')}
              aria-label="Matnni tozalash"
              className="p-1 text-[#98A2B3] hover:text-[#1F2937] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsGlobalSearchOpen(false)}
            className="px-2 py-1 text-[11px] font-semibold text-[#667085] bg-white border border-[#E7E1D8] rounded-lg hover:text-[#1F2937] cursor-pointer"
          >
            Esc
          </button>
        </div>

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!hasResults ? (
            <div className="py-10 text-center text-sm text-[#667085]">
              «{term}» so‘rovi bo‘yicha hech narsa topilmadi.
            </div>
          ) : (
            <>
              {matchedStudents.length > 0 && (
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#667085] px-2 mb-1.5">
                    O‘quvchilar ({matchedStudents.length})
                  </h3>
                  <div className="space-y-1">
                    {matchedStudents.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedStudentId(s.id);
                          setActivePage('students');
                          setIsGlobalSearchOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#FCF8F5] border border-transparent hover:border-[#E7E1D8] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#F7E9ED] text-[#6F1028] flex items-center justify-center shrink-0">
                            <User className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1F2937] truncate">
                              {s.fullName}
                            </p>
                            <p className="text-xs text-[#667085] truncate">
                              {s.groupName || 'Guruh biriktirilmagan'} · {s.phone}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#98A2B3] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedTeachers.length > 0 && (
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#667085] px-2 mb-1.5">
                    O‘qituvchilar ({matchedTeachers.length})
                  </h3>
                  <div className="space-y-1">
                    {matchedTeachers.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedTeacherId(t.id);
                          setActivePage('teachers');
                          setIsGlobalSearchOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#FCF8F5] border border-transparent hover:border-[#E7E1D8] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#F7F0E2] text-[#8A641C] flex items-center justify-center shrink-0">
                            <GraduationCap className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1F2937] truncate">
                              {t.fullName}
                            </p>
                            <p className="text-xs text-[#667085] truncate">
                              {t.subjects.join(', ') || 'Fan belgilanmagan'} · {t.phone}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#98A2B3] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedGroups.length > 0 && (
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#667085] px-2 mb-1.5">
                    Guruhlar ({matchedGroups.length})
                  </h3>
                  <div className="space-y-1">
                    {matchedGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setSelectedGroupId(g.id);
                          setActivePage('groups');
                          setIsGlobalSearchOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#FCF8F5] border border-transparent hover:border-[#E7E1D8] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#F3EEE7] text-[#6F1028] flex items-center justify-center shrink-0">
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1F2937] truncate">
                              {g.name}
                            </p>
                            <p className="text-xs text-[#667085] truncate">
                              {g.subject} · {g.teacherName} · {g.scheduleDays}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#98A2B3] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
