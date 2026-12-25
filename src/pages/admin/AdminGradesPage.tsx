import React, { useMemo, useState } from 'react';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';
import { Search, Trophy, Loader2, Award } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';

interface StudentGradeRecord {
  id: string;
  studentName: string;
  groupId: string;
  groupName: string;
  attendanceScore: number | null;
  attendanceCount: number;
  homeworkScore: number | null;
  gradedCount: number;
  submittedCount: number;
  totalScore: number;
  hasActivity: boolean;
  rank: number;
}

export const AdminGradesPage: React.FC = () => {
  const { students, groups, attendanceRecords, isLoading } = useCRM();
  const { submissions } = useLMS();

  const [selectedGroup, setSelectedGroup] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const gradeRecords: StudentGradeRecord[] = useMemo(() => {
    const activeStudents = students.filter(
      (s) => s.status === 'Active' || s.status === 'Trial'
    );

    const mapped = activeStudents.map((student) => {
      const group = groups.find((g) => g.id === student.groupId);

      const attRecs = attendanceRecords.filter((r) => r.studentId === student.id);
      const attendedCount = attRecs.filter(
        (r) => r.status === 'Present' || r.status === 'Late'
      ).length;
      const attendanceScore =
        attRecs.length > 0 ? Math.round((attendedCount / attRecs.length) * 100) : null;

      const studentSubs = submissions.filter((s) => s.studentId === student.id);
      const gradedSubs = studentSubs.filter(
        (s) => s.status === 'graded' && typeof s.score === 'number'
      );
      const homeworkScore =
        gradedSubs.length > 0
          ? Math.round(
              gradedSubs.reduce((sum, s) => sum + (s.score || 0), 0) / gradedSubs.length
            )
          : null;

      let totalScore = 0;
      if (attendanceScore !== null && homeworkScore !== null) {
        totalScore = Math.round(attendanceScore * 0.35 + homeworkScore * 0.65);
      } else if (homeworkScore !== null) {
        totalScore = homeworkScore;
      } else if (attendanceScore !== null) {
        totalScore = attendanceScore;
      }

      return {
        id: student.id,
        studentName: student.fullName,
        groupId: student.groupId,
        groupName: group?.name || 'Biriktirilmagan guruh',
        attendanceScore,
        attendanceCount: attRecs.length,
        homeworkScore,
        gradedCount: gradedSubs.length,
        submittedCount: studentSubs.length,
        totalScore,
        hasActivity: attRecs.length > 0 || gradedSubs.length > 0,
        rank: 0,
      };
    });

    return mapped
      .sort((a, b) => {
        if (a.hasActivity !== b.hasActivity) return a.hasActivity ? -1 : 1;
        return b.totalScore - a.totalScore;
      })
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [students, groups, attendanceRecords, submissions]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return gradeRecords.filter((rec) => {
      if (selectedGroup !== 'all' && rec.groupId !== selectedGroup) return false;
      if (
        q &&
        !rec.studentName.toLowerCase().includes(q) &&
        !rec.groupName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [gradeRecords, selectedGroup, searchQuery]);

  const podiumItems = useMemo(
    () => filtered.filter((r) => r.hasActivity).slice(0, 3),
    [filtered]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 font-sans sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#C89B3C]/30 bg-[#F7F0E2] px-3 py-1 text-xs font-bold text-[#8A641C]">
            <Trophy className="h-3.5 w-3.5 text-[#C89B3C]" />
            <span>Akademik Natijalar</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2937] sm:text-3xl">
            Baholar & O‘zlashtirish Reytingi
          </h1>
          <p className="mt-1 text-xs text-[#667085] sm:text-sm">
            Haqiqiy davomat va baholangan uyga vazifalar natijalari bo‘yicha 100 ballik shkala.
          </p>
        </div>
      </div>

      {/* Top 3 Podium Cards */}
      {podiumItems.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {podiumItems.map((podium, index) => (
            <div
              key={podium.id}
              className={`flex flex-col justify-between space-y-4 rounded-2xl border p-5 shadow-xs ${
                index === 0
                  ? 'border-[#C89B3C]/50 bg-[#F7F0E2]/70'
                  : 'border-[#E7E1D8] bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold ${
                      index === 0
                        ? 'bg-[#C89B3C] text-white'
                        : index === 1
                        ? 'bg-[#E7E1D8] text-[#1F2937]'
                        : 'bg-[#6F1028] text-white'
                    }`}
                  >
                    #{podium.rank}
                  </span>
                  <span className="text-xs font-semibold text-[#667085]">
                    {index === 0
                      ? '1-o‘rin (Oltin)'
                      : index === 1
                      ? '2-o‘rin (Kumush)'
                      : '3-o‘rin (Bronza)'}
                  </span>
                </div>
                <Badge variant="gold">{podium.totalScore} ball</Badge>
              </div>

              <div>
                <h3 className="text-base font-bold text-[#1F2937]">{podium.studentName}</h3>
                <p className="mt-0.5 text-xs text-[#667085]">{podium.groupName}</p>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-[#E7E1D8] pt-3 text-center text-[11px]">
                <div>
                  <span className="block text-[#98A2B3]">Davomat</span>
                  <strong className="font-mono text-[#1F2937]">
                    {podium.attendanceScore !== null ? `${podium.attendanceScore}%` : '—'}
                  </strong>
                </div>
                <div>
                  <span className="block text-[#98A2B3]">Vazifa o‘rt.</span>
                  <strong className="font-mono text-[#1F2937]">
                    {podium.homeworkScore !== null ? `${podium.homeworkScore} b` : '—'}
                  </strong>
                </div>
                <div>
                  <span className="block text-[#98A2B3]">Tekshirilgan</span>
                  <strong className="font-mono text-[#1F2937]">
                    {podium.gradedCount}/{podium.submittedCount}
                  </strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-[#E7E1D8] bg-white px-5 py-4 text-xs text-[#667085]">
          <Award className="h-5 w-5 shrink-0 text-[#C89B3C]" />
          <span>
            Top-3 o‘quvchilar reytingi davomat belgilangach va ustozlar uyga vazifalarni baholagach avtomatik shakllanadi.
          </span>
        </div>
      )}

      {/* Full Grades Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E7E1D8] bg-white shadow-xs">
        <div className="flex flex-col justify-between gap-3 border-b border-[#E7E1D8] p-5 sm:flex-row sm:items-center">
          <h2 className="text-base font-bold text-[#1F2937]">
            Barcha O‘quvchilar Reytingi ({filtered.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              className="rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] px-3 py-2 text-xs font-medium text-[#1F2937] focus:border-[#6F1028] focus:bg-white focus:outline-none"
            >
              <option value="all">Barcha guruhlar</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="O‘quvchi ismini qidirish..."
                className="w-full rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] py-2 pl-9 pr-3 text-xs text-[#1F2937] placeholder-[#98A2B3] focus:border-[#6F1028] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#6F1028]" />
            <p className="mt-2 text-xs text-[#667085]">Reyting ma’lumotlari yuklanmoqda...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#98A2B3]">
            Ko‘rsatish uchun o‘quvchilar topilmadi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E7E1D8] bg-[#F3EEE7] text-[11px] font-semibold uppercase tracking-wider text-[#1F2937]">
                <tr>
                  <th className="px-5 py-3.5">O‘rin</th>
                  <th className="px-5 py-3.5">O‘quvchi F.I.O</th>
                  <th className="px-5 py-3.5">Guruh</th>
                  <th className="px-5 py-3.5 text-center">Davomat</th>
                  <th className="px-5 py-3.5 text-center">Uy Vazifasi</th>
                  <th className="px-5 py-3.5 text-center">Topshiriqlar</th>
                  <th className="px-5 py-3.5 text-right">Umumiy Natija</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E1D8]">
                {filtered.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-[#FCF8F5]">
                    <td className="px-5 py-3.5 font-mono font-bold text-[#667085]">
                      #{item.rank}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-[#1F2937]">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#6F1028] text-xs font-bold text-white">
                          {item.studentName.charAt(0).toUpperCase()}
                        </div>
                        <span>{item.studentName}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-[#667085]">
                      {item.groupName}
                    </td>
                    <td className="px-5 py-3.5 text-center font-mono">
                      {item.attendanceScore !== null ? (
                        <span className="font-bold text-[#16A36A]">{item.attendanceScore}%</span>
                      ) : (
                        <span className="text-[#98A2B3]">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-center font-mono">
                      {item.homeworkScore !== null ? (
                        <span className="font-bold text-[#6F1028]">{item.homeworkScore} ball</span>
                      ) : (
                        <span className="text-[#98A2B3]">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-center font-mono text-[#667085]">
                      {item.gradedCount} / {item.submittedCount}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-sm font-bold text-[#8A641C]">
                      {item.hasActivity ? `${item.totalScore} / 100` : 'Ma’lumot yo‘q'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
