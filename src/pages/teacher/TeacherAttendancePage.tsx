import React, { useEffect, useMemo, useState } from 'react';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';
import { showToast } from '../../components/common/Toast';
import { AttendanceStatus } from '../../types/crm';
import {
  AlertCircle,
  CalendarCheck2,
  Save,
  CheckCircle2,
  XCircle,
  Clock,
  HelpCircle,
  Users,
  Send,
  Smartphone,
} from 'lucide-react';

import {
  sendTelegramMessage,
  formatAttendanceAlertMessage,
  formatAttendanceSummaryMessage,
  getTelegramShareUrl,
} from '../../services/telegramService';

import {
  sendEskizSms,
  formatAttendanceSms,
  getDirectSmsUrl,
} from '../../services/eskizSmsService';

export const TeacherAttendancePage: React.FC = () => {
  const { groups, students, attendanceRecords, saveAttendance, teachers, settings } = useCRM();
  const { activeTeacherId } = useLMS();

  const currentTeacher = teachers.find((t) => t.id === activeTeacherId) || null;
  const myGroups = useMemo(
    () => (currentTeacher ? groups.filter((g) => g.teacherId === currentTeacher.id) : []),
    [groups, currentTeacher]
  );

  const [selectedGroupId, setSelectedGroupId] = useState<string>('');

  useEffect(() => {
    if ((!selectedGroupId || !myGroups.some((g) => g.id === selectedGroupId)) && myGroups[0]?.id) {
      setSelectedGroupId(myGroups[0].id);
    }
  }, [myGroups, selectedGroupId]);
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [localStatuses, setLocalStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [isSaved, setIsSaved] = useState(false);
  const [isSendingTelegram, setIsSendingTelegram] = useState(false);
  const [telegramSentCount, setTelegramSentCount] = useState<number | null>(null);
  const [isSendingSms, setIsSendingSms] = useState(false);
  const [smsSentCount, setSmsSentCount] = useState<number | null>(null);

  const currentGroup = myGroups.find((g) => g.id === selectedGroupId) || null;
  const groupStudents = students.filter((s) => Boolean(selectedGroupId) && s.groupId === selectedGroupId);

  if (!currentTeacher) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-9 h-9 text-[#C89B3C] mx-auto" />
          <h2 className="text-lg font-bold text-[#1F2937]">Ustoz profili biriktirilmagan</h2>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Davomat olish uchun hisobingizga o‘qituvchi profili (`teacher_id`) bog‘langan bo‘lishi kerak.
          </p>
        </div>
      </div>
    );
  }

  const getStudentStatus = (studentId: string): AttendanceStatus => {
    if (localStatuses[studentId]) return localStatuses[studentId];
    const existing = attendanceRecords.find(
      r => r.studentId === studentId && r.date === selectedDate
    );
    return existing?.status || 'Present';
  };

  const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
    setLocalStatuses(prev => ({
      ...prev,
      [studentId]: status,
    }));
    setIsSaved(false);
  };

  const handleSendTelegram = async () => {
    if (!currentGroup || groupStudents.length === 0) return;
    setIsSendingTelegram(true);

    const absentStudents = groupStudents.filter(
      (s) => getStudentStatus(s.id) === 'Absent'
    );
    const presentStudents = groupStudents.filter(
      (s) => getStudentStatus(s.id) === 'Present'
    );
    const lateStudents = groupStudents.filter(
      (s) => getStudentStatus(s.id) === 'Late'
    );

    const summaryText = formatAttendanceSummaryMessage({
      groupName: currentGroup.name,
      teacherName: currentTeacher?.fullName || 'Ustoz',
      date: selectedDate,
      totalStudents: groupStudents.length,
      presentCount: presentStudents.length,
      absentCount: absentStudents.length,
      lateCount: lateStudents.length,
    });

    if (settings.telegramBotToken && settings.telegramChatId) {
      await sendTelegramMessage(
        settings.telegramBotToken,
        settings.telegramChatId,
        summaryText
      );

      for (const s of absentStudents) {
        const alertText = formatAttendanceAlertMessage({
          studentName: s.fullName,
          groupName: currentGroup.name,
          date: selectedDate,
          status: 'Absent',
          centerPhone: settings.phone,
          centerName: settings.centerName,
        });
        await sendTelegramMessage(
          settings.telegramBotToken,
          settings.telegramChatId,
          alertText
        );
      }

      setTelegramSentCount(absentStudents.length + 1);
      setTimeout(() => setTelegramSentCount(null), 4000);
    } else {
      window.open(getTelegramShareUrl(summaryText), '_blank');
    }

    setIsSendingTelegram(false);
  };

  const handleSendSms = async () => {
    if (!currentGroup || groupStudents.length === 0) return;

    const absentStudents = groupStudents.filter((s) => getStudentStatus(s.id) === 'Absent');
    const lateStudents = groupStudents.filter((s) => getStudentStatus(s.id) === 'Late');
    const targetStudents = [...absentStudents, ...lateStudents];

    if (targetStudents.length === 0) {
      setSmsSentCount(0);
      setTimeout(() => setSmsSentCount(null), 3500);
      return;
    }

    setIsSendingSms(true);
    let sent = 0;

    for (const s of targetStudents) {
      const phone = s.parentPhone || s.phone;
      if (phone) {
        const isAbsent = getStudentStatus(s.id) === 'Absent';
        const smsText = formatAttendanceSms({
          studentName: s.fullName,
          groupName: currentGroup?.name || 'Guruh',
          date: selectedDate,
          status: isAbsent ? 'Absent' : 'Late',
          centerPhone: settings.phone,
          centerName: settings.centerName,
        });
        await sendEskizSms({
          phone,
          message: smsText,
          token: settings.eskizToken,
          email: settings.eskizEmail,
          password: settings.eskizPassword,
          from: settings.eskizFrom,
        });
        sent++;
      }
    }

    setSmsSentCount(sent);
    setTimeout(() => setSmsSentCount(null), 4000);
    setIsSendingSms(false);
  };

  const handleSaveAll = async () => {
    if (groupStudents.length === 0) return;

    const recordsToSave = groupStudents.map(student => ({
      date: selectedDate,
      groupId: selectedGroupId,
      groupName: currentGroup?.name || 'Guruh',
      studentId: student.id,
      studentName: student.fullName,
      status: getStudentStatus(student.id),
    }));

    try {
      await saveAttendance(recordsToSave);

      // Auto-alert absent via telegram only after DB confirms save
      if (settings.enableTelegramAttendance && settings.telegramBotToken && settings.telegramChatId) {
        const absentStudents = groupStudents.filter((s) => getStudentStatus(s.id) === 'Absent');
        for (const s of absentStudents) {
          const alertText = formatAttendanceAlertMessage({
            studentName: s.fullName,
            groupName: currentGroup?.name || 'Guruh',
            date: selectedDate,
            status: 'Absent',
            centerPhone: settings.phone,
            centerName: settings.centerName,
          });
          sendTelegramMessage(settings.telegramBotToken, settings.telegramChatId, alertText).catch(() => {});
        }
      }

      // Auto-alert absent via Eskiz SMS only after DB confirms save
      if (settings.enableSmsAttendance && (settings.eskizToken || settings.eskizEmail)) {
        const absentStudents = groupStudents.filter((s) => getStudentStatus(s.id) === 'Absent');
        for (const s of absentStudents) {
          const phone = s.parentPhone || s.phone;
          if (phone) {
            const smsText = formatAttendanceSms({
              studentName: s.fullName,
              groupName: currentGroup?.name || 'Guruh',
              date: selectedDate,
              status: 'Absent',
              centerPhone: settings.phone,
              centerName: settings.centerName,
            });
            sendEskizSms({
              phone,
              message: smsText,
              token: settings.eskizToken,
              email: settings.eskizEmail,
              password: settings.eskizPassword,
              from: settings.eskizFrom,
            }).catch(() => {});
          }
        }
      }

      setIsSaved(true);
      showToast({
        type: 'success',
        title: 'Davomat saqlandi',
        message: `${currentGroup?.name || 'Guruh'} (${selectedDate}) bo‘yicha davomat bazaga yozildi.`,
      });
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Davomat saqlanmadi',
        message: err instanceof Error ? err.message : 'Bazaga saqlashda xatolik yuz berdi.',
      });
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Guruh Davomatini Olish
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Darsda qatnashgan o‘quvchilarni belgilang va saqlang. Bu o‘quvchilarning umumiy reytingiga ta’sir qiladi.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleSendTelegram}
            disabled={!currentGroup || groupStudents.length === 0 || isSendingTelegram}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#5A0B1C]/20 bg-[#FAF0F2] px-4 py-2.5 text-xs font-bold text-[#5A0B1C] dark:border-[#5A0B1C]/40 dark:bg-[#5A0B1C]/20 dark:text-[#D9A62E] hover:bg-[#F3E2E6] dark:hover:bg-[#5A0B1C]/30 active:scale-95 transition-all shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
            title="Davomat hisobotini Telegramga yuborish"
          >
            <Send className="h-4 w-4 text-[#5A0B1C] dark:text-[#D9A62E]" />
            <span>
              {isSendingTelegram
                ? 'Yuborilmoqda...'
                : telegramSentCount !== null
                ? `Yuborildi! (${telegramSentCount} ta)`
                : 'Telegramga Xabar'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSendSms}
            disabled={!currentGroup || groupStudents.length === 0 || isSendingSms}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 active:scale-95 transition-all shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
            title="Kelmagan va kechikkan o‘quvchilar ota-onalariga SMS ogohlantirish yuborish"
          >
            <Smartphone className="h-4 w-4 text-emerald-500" />
            <span>
              {isSendingSms
                ? 'SMS Yuborilmoqda...'
                : smsSentCount !== null
                ? smsSentCount === 0
                  ? 'Barcha qatnashgan'
                  : `SMS Yuborildi! (${smsSentCount} ta)`
                : 'SMSga Xabar'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSaveAll}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#5A0B1C] px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-[#5A0B1C]/20 transition-all hover:bg-[#450815] active:scale-95"
          >
            <Save className="h-4 w-4" />
            {isSaved ? 'Saqlandi! ✓' : 'Davomatni Saqlash'}
          </button>
        </div>
      </div>

      {/* Selectors */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="text-[11px] font-bold text-slate-500">Guruhni tanlang:</label>
          <select
            value={selectedGroupId}
            onChange={(e) => {
              setSelectedGroupId(e.target.value);
              setLocalStatuses({});
            }}
            className="mt-1 block rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-[#5A0B1C] focus:ring-2 focus:ring-[#5A0B1C]/10 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {myGroups.map(g => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.subject})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-500">Dars sanasi:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setLocalStatuses({});
            }}
            className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800 focus:border-[#5A0B1C] focus:ring-2 focus:ring-[#5A0B1C]/10 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
          </input>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const allPresent: Record<string, AttendanceStatus> = {};
              groupStudents.forEach(s => {
                allPresent[s.id] = 'Present';
              });
              setLocalStatuses(allPresent);
            }}
            className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            Barchani "Keldi" qilish
          </button>
        </div>
      </div>

      {/* Students Attendance Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-5 py-3">O‘quvchi</th>
                <th className="px-5 py-3">Holat (Status)</th>
                <th className="px-5 py-3 text-right">Tezkor Belgilash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {groupStudents.map((student) => {
                const currentStatus = getStudentStatus(student.id);

                return (
                  <tr key={student.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={student.avatar}
                          alt={student.fullName}
                          className="h-9 w-9 rounded-full object-cover"
                        />
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            {student.fullName}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {student.phone}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          currentStatus === 'Present'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : currentStatus === 'Absent'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : currentStatus === 'Late'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {currentStatus === 'Present' && <CheckCircle2 className="h-3 w-3" />}
                        {currentStatus === 'Absent' && <XCircle className="h-3 w-3" />}
                        {currentStatus === 'Late' && <Clock className="h-3 w-3" />}
                        {currentStatus === 'Excused' && <HelpCircle className="h-3 w-3" />}
                        {currentStatus === 'Present' ? 'Keldi' : currentStatus === 'Absent' ? 'Kelmadi' : currentStatus === 'Late' ? 'Kechikdi' : 'Sababli'}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => handleStatusChange(student.id, 'Present')}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                            currentStatus === 'Present'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 hover:text-emerald-600 dark:text-slate-400'
                          }`}
                        >
                          Keldi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStatusChange(student.id, 'Absent')}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                            currentStatus === 'Absent'
                              ? 'bg-rose-600 text-white'
                              : 'text-slate-600 hover:text-rose-600 dark:text-slate-400'
                          }`}
                        >
                          Kelmadi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStatusChange(student.id, 'Late')}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                            currentStatus === 'Late'
                              ? 'bg-amber-600 text-white'
                              : 'text-slate-600 hover:text-amber-600 dark:text-slate-400'
                          }`}
                        >
                          Kechikdi
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
