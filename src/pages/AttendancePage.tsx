import React, {
  useEffect,
  useMemo,
  useState,
} from 'react';

import { useCRM } from '../context/CRMContext';
import { showToast } from '../components/common/Toast';

import {
  CheckCheck,
  Save,
  CheckCircle2,
  Users,
  CalendarDays,
  Send,
  Smartphone,
} from 'lucide-react';

import type {
  AttendanceStatus,
} from '../types/crm';

import {
  sendTelegramMessage,
  formatAttendanceAlertMessage,
  formatAttendanceSummaryMessage,
  getTelegramShareUrl,
} from '../services/telegramService';

import {
  sendEskizSms,
  formatAttendanceSms,
  getDirectSmsUrl,
} from '../services/eskizSmsService';

import confetti from 'canvas-confetti';


const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'Present',
  'Absent',
  'Late',
  'Excused',
];

const STATUS_UZ: Record<AttendanceStatus, { label: string; icon: string }> = {
  Present: { label: 'Keldi', icon: '🟢' },
  Absent: { label: 'Kelmagan', icon: '🔴' },
  Late: { label: 'Kechikdi', icon: '🟡' },
  Excused: { label: 'Sababli', icon: '🔵' },
};


export const AttendancePage: React.FC = () => {
  const {
    groups,
    students,
    attendanceRecords,
    saveAttendance,
    settings,
  } = useCRM();


  const [
    selectedGroupId,
    setSelectedGroupId,
  ] = useState('');


  const [
    selectedDate,
    setSelectedDate,
  ] = useState(
    new Date()
      .toISOString()
      .split('T')[0]
  );


  const [
    attendanceState,
    setAttendanceState,
  ] = useState<
    Record<
      string,
      AttendanceStatus
    >
  >({});


  const [
    justSaved,
    setJustSaved,
  ] = useState(false);

  const [
    isSendingTelegram,
    setIsSendingTelegram,
  ] = useState(false);

  const [
    telegramSentCount,
    setTelegramSentCount,
  ] = useState<number | null>(null);

  const [
    isSendingSms,
    setIsSendingSms,
  ] = useState(false);

  const [
    smsSentCount,
    setSmsSentCount,
  ] = useState<number | null>(null);


  // ─────────────────────────────────────────────────────────────────────────
  // SELECT FIRST AVAILABLE GROUP
  // ─────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (groups.length === 0) {
      return;
    }

    const selectedStillExists =
      groups.some(
        group =>
          group.id ===
          selectedGroupId
      );

    if (
      !selectedGroupId ||
      !selectedStillExists
    ) {
      setSelectedGroupId(
        groups[0].id
      );
    }
  }, [
    groups,
    selectedGroupId,
  ]);


  // ─────────────────────────────────────────────────────────────────────────
  // ACTIVE GROUP
  // ─────────────────────────────────────────────────────────────────────────

  const activeGroup =
    useMemo(() => {
      return groups.find(
        group =>
          group.id ===
          selectedGroupId
      );
    }, [
      groups,
      selectedGroupId,
    ]);


  // ─────────────────────────────────────────────────────────────────────────
  // GROUP STUDENTS
  // ─────────────────────────────────────────────────────────────────────────

  const groupStudents =
    useMemo(() => {
      if (!activeGroup) {
        return [];
      }

      return students.filter(
        student =>
          student.groupId ===
          activeGroup.id
      );
    }, [
      students,
      activeGroup,
    ]);


  // ─────────────────────────────────────────────────────────────────────────
  // LOAD SAVED ATTENDANCE
  // ─────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!activeGroup) {
      setAttendanceState({});
      return;
    }

    const nextState:
      Record<
        string,
        AttendanceStatus
      > = {};

    groupStudents.forEach(
      student => {
        const savedRecord =
          attendanceRecords.find(
            record =>
              record.studentId ===
                student.id &&
              record.date ===
                selectedDate
          );

        nextState[
          student.id
        ] =
          savedRecord?.status ??
          'Present';
      }
    );

    setAttendanceState(
      nextState
    );

    setJustSaved(false);
  }, [
    activeGroup,
    groupStudents,
    selectedDate,
    attendanceRecords,
  ]);


  // ─────────────────────────────────────────────────────────────────────────
  // STATUS CHANGE
  // ─────────────────────────────────────────────────────────────────────────

  const handleStatusChange = (
    studentId: string,
    status: AttendanceStatus
  ) => {
    setAttendanceState(
      previous => ({
        ...previous,
        [studentId]:
          status,
      })
    );

    setJustSaved(false);
  };


  // ─────────────────────────────────────────────────────────────────────────
  // MARK ALL PRESENT
  // ─────────────────────────────────────────────────────────────────────────

  const markAllPresent = () => {
    const updated:
      Record<
        string,
        AttendanceStatus
      > = {};

    groupStudents.forEach(
      student => {
        updated[
          student.id
        ] = 'Present';
      }
    );

    setAttendanceState(
      updated
    );

    setJustSaved(false);
  };


  // ─────────────────────────────────────────────────────────────────────────
  // SAVE
  // ─────────────────────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!activeGroup || groupStudents.length === 0) {
      return;
    }

    const records = groupStudents.map((student) => ({
      date: selectedDate,
      groupId: activeGroup.id,
      studentId: student.id,
      studentName: student.fullName,
      status: attendanceState[student.id] ?? 'Present',
    }));

    try {
      await saveAttendance(records);

      // Auto-send telegram alerts for absent students only after DB confirms save
      if (settings.enableTelegramAttendance && settings.telegramBotToken && settings.telegramChatId) {
        const absentStudents = groupStudents.filter(
          (s) => (attendanceState[s.id] ?? 'Present') === 'Absent'
        );
        for (const s of absentStudents) {
          const alertText = formatAttendanceAlertMessage({
            studentName: s.fullName,
            groupName: activeGroup.name,
            date: selectedDate,
            status: 'Absent',
            centerPhone: settings.phone,
            centerName: settings.centerName,
          });
          sendTelegramMessage(
            settings.telegramBotToken,
            settings.telegramChatId,
            alertText
          ).catch((err) => console.warn('Telegram attendance alert error:', err));
        }
      }

      // Auto-send Eskiz SMS alerts for absent students only after DB confirms save
      if (settings.enableSmsAttendance && (settings.eskizToken || settings.eskizEmail)) {
        const absentStudents = groupStudents.filter(
          (s) => (attendanceState[s.id] ?? 'Present') === 'Absent'
        );
        for (const s of absentStudents) {
          const phone = s.parentPhone || s.phone;
          if (phone) {
            const smsText = formatAttendanceSms({
              studentName: s.fullName,
              groupName: activeGroup.name,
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
            }).catch((err) => console.warn('Eskiz SMS attendance alert error:', err));
          }
        }
      }

      setJustSaved(true);
      showToast({
        type: 'success',
        title: 'Davomat saqlandi',
        message: `${activeGroup.name} (${selectedDate}) uchun ${records.length} nafar o‘quvchi davomati bazaga yozildi.`,
      });

      window.setTimeout(() => {
        setJustSaved(false);
      }, 2500);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Davomat saqlanmadi',
        message:
          err instanceof Error ? err.message : 'Bazaga saqlashda xatolik yuz berdi.',
      });
    }
  };


  // ─────────────────────────────────────────────────────────────────────────
  // STATISTICS
  // ─────────────────────────────────────────────────────────────────────────

  const presentCount =
    groupStudents.filter(
      student =>
        (
          attendanceState[
            student.id
          ] ??
          'Present'
        ) ===
        'Present'
    ).length;


  const absentCount =
    groupStudents.filter(
      student =>
        attendanceState[
          student.id
        ] ===
        'Absent'
    ).length;


  const lateCount =
    groupStudents.filter(
      student =>
        attendanceState[
          student.id
        ] ===
        'Late'
    ).length;


  const excusedCount =
    groupStudents.filter(
      student =>
        attendanceState[
          student.id
        ] ===
        'Excused'
    ).length;


  const attendancePercentage =
    groupStudents.length > 0
      ? (
          (
            presentCount /
            groupStudents.length
          ) *
          100
        ).toFixed(1)
      : '0.0';


  // ─────────────────────────────────────────────────────────────────────────
  // TELEGRAM DISPATCH HANDLER
  // ─────────────────────────────────────────────────────────────────────────

  const handleSendTelegramAttendance = async () => {
    if (!activeGroup || groupStudents.length === 0) return;
    setIsSendingTelegram(true);

    const absentStudents = groupStudents.filter(
      (s) => (attendanceState[s.id] ?? 'Present') === 'Absent'
    );
    const lateStudents = groupStudents.filter(
      (s) => (attendanceState[s.id] ?? 'Present') === 'Late'
    );

    const summaryText = formatAttendanceSummaryMessage({
      groupName: activeGroup.name,
      teacherName: activeGroup.subject || 'Ustoz',
      date: selectedDate,
      totalStudents: groupStudents.length,
      presentCount,
      absentCount,
      lateCount,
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
          groupName: activeGroup.name,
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

  const handleSendSmsAttendance = async () => {
    if (!activeGroup || groupStudents.length === 0) return;

    const absentStudents = groupStudents.filter(
      (s) => (attendanceState[s.id] ?? 'Present') === 'Absent'
    );
    const lateStudents = groupStudents.filter(
      (s) => (attendanceState[s.id] ?? 'Present') === 'Late'
    );

    const targetStudents = [...absentStudents, ...lateStudents];

    if (targetStudents.length === 0) {
      setSmsSentCount(0);
      setTimeout(() => setSmsSentCount(null), 3500);
      return;
    }

    setIsSendingSms(true);
    let sentCount = 0;

    for (const s of targetStudents) {
      const phone = s.parentPhone || s.phone;
      if (phone) {
        const isAbsent = (attendanceState[s.id] ?? 'Present') === 'Absent';
        const smsText = formatAttendanceSms({
          studentName: s.fullName,
          groupName: activeGroup.name,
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
        sentCount++;
      }
    }

    setSmsSentCount(sentCount);
    setTimeout(() => setSmsSentCount(null), 4000);
    setIsSendingSms(false);
  };


  // ─────────────────────────────────────────────────────────────────────────
  // STATUS BUTTON STYLE
  // ─────────────────────────────────────────────────────────────────────────

  const getStatusButtonClass = (
    status: AttendanceStatus,
    currentStatus: AttendanceStatus
  ) => {
    const isActive =
      currentStatus === status;

    if (!isActive) {
      return `
        border
        border-slate-200/70
        bg-slate-100
        text-slate-500

        hover:bg-slate-200
        hover:text-slate-700

        dark:border-slate-700
        dark:bg-slate-800
        dark:text-slate-400
        dark:hover:bg-slate-700
        dark:hover:text-white
      `;
    }

    switch (status) {
      case 'Present':
        return `
          border
          border-emerald-600
          bg-emerald-600
          text-white
          shadow-sm
          shadow-emerald-600/20
        `;

      case 'Absent':
        return `
          border
          border-rose-600
          bg-rose-600
          text-white
          shadow-sm
          shadow-rose-600/20
        `;

      case 'Late':
        return `
          border
          border-amber-500
          bg-amber-500
          text-white
          shadow-sm
          shadow-amber-500/20
        `;

      default:
        return `
          border
          border-[#5A0B1C]
          bg-[#5A0B1C]
          text-white
          shadow-sm
          shadow-[#5A0B1C]/20
        `;
    }
  };


  return (
    <div
      className="
        mx-auto
        w-full
        max-w-7xl
        space-y-4
        px-3
        py-4

        sm:space-y-5
        sm:px-5
        sm:py-5

        lg:space-y-6
        lg:px-6
        lg:py-6

        xl:px-8
        xl:py-8
      "
    >
      {/* HEADER */}

      <div
        className="
          flex
          flex-col
          gap-4

          sm:flex-row
          sm:items-center
          sm:justify-between
        "
      >
        <div
          className="
            min-w-0
          "
        >
          <h1
            className="
              text-xl
              font-black
              tracking-tight
              text-slate-900

              dark:text-white

              sm:text-2xl
            "
          >
            Davomat Nazorati & Jurnali
          </h1>

          <p
            className="
              mt-1
              text-[11px]
              leading-relaxed
              text-slate-500

              sm:text-xs
            "
          >
            Guruhlar va dars sanalari bo‘yicha o‘quvchilar davomatini yuritish hamda tasdiqlash.
          </p>
        </div>


        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleSendTelegramAttendance}
            disabled={!activeGroup || groupStudents.length === 0 || isSendingTelegram}
            className="
              flex w-full sm:w-auto
              cursor-pointer
              items-center
              justify-center
              gap-2
              rounded-xl
              border border-[#5A0B1C]/20
              bg-[#FAF0F2]
              hover:bg-[#F3E2E6]
              dark:border-[#5A0B1C]/40
              dark:bg-[#5A0B1C]/20
              dark:hover:bg-[#5A0B1C]/30
              active:scale-[0.98]
              px-4 py-2.5
              text-xs
              font-bold
              text-[#5A0B1C]
              dark:text-[#D9A62E]
              transition-all
              shadow-sm
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
            title="Davomat hisobotini va kelmaganlar xabarini Telegramga yuborish"
          >
            <Send className="h-4 w-4 shrink-0 text-[#5A0B1C] dark:text-[#D9A62E]" />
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
            onClick={handleSendSmsAttendance}
            disabled={!activeGroup || groupStudents.length === 0 || isSendingSms}
            className="
              flex w-full sm:w-auto
              cursor-pointer
              items-center
              justify-center
              gap-2
              rounded-xl
              border border-emerald-500/30
              bg-emerald-500/10
              hover:bg-emerald-500/20
              active:scale-[0.98]
              px-4 py-2.5
              text-xs
              font-bold
              text-emerald-700
              dark:text-emerald-400
              transition-all
              shadow-sm
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
            title="Kelmagan va kechikkan o‘quvchilar ota-onalariga SMS ogohlantirish yuborish"
          >
            <Smartphone className="h-4 w-4 shrink-0 text-emerald-500" />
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
            onClick={
              handleSave
            }
            disabled={
              !activeGroup ||
              groupStudents.length ===
                0
            }
            className={`
              flex w-full
              items-center
              justify-center
              gap-2
              rounded-xl
              px-5 py-2.5
              text-xs
              font-bold
              text-white
              shadow-lg
              transition-all

              active:scale-[0.98]

              sm:w-auto

              ${
                justSaved
                  ? `
                    bg-emerald-600
                    shadow-emerald-500/20
                  `
                  : `
                    bg-gradient-to-r from-amber-500 to-amber-600
                    shadow-amber-500/20

                    hover:from-amber-600 hover:to-amber-700
                  `
              }

              ${
                !activeGroup ||
                groupStudents.length ===
                  0
                  ? `
                    cursor-not-allowed
                    opacity-50
                  `
                  : `
                    cursor-pointer
                  `
              }
            `}
          >
            {justSaved ? (
              <>
                <CheckCircle2
                  className="
                    h-4 w-4
                    shrink-0
                  "
                />

                Saqlandi ✓
              </>
            ) : (
              <>
                <Save
                  className="
                    h-4 w-4
                    shrink-0
                  "
                />

                Davomatni Saqlash
              </>
            )}
          </button>
        </div>
      </div>


      {/* CONTROLS */}

      <div
        className="
          rounded-2xl
          border
          border-slate-200/60
          bg-white
          p-4
          shadow-sm

          dark:border-slate-800
          dark:bg-slate-900

          sm:p-5
        "
      >
        <div
          className="
            flex
            flex-col
            gap-4

            lg:flex-row
            lg:items-end
            lg:justify-between
          "
        >
          <div
            className="
              grid
              w-full
              grid-cols-1
              gap-3

              sm:grid-cols-2

              lg:max-w-2xl
            "
          >
            {/* GROUP */}

            <div
              className="
                min-w-0
              "
            >
              <label
                className="
                  mb-1.5
                  block
                  text-[10px]
                  font-bold
                  uppercase
                  tracking-wider
                  text-slate-400
                "
              >
                Guruhni Tanlang
              </label>

              <select
                value={
                  selectedGroupId
                }
                onChange={
                  event =>
                    setSelectedGroupId(
                      event.target.value
                    )
                }
                className="
                  h-10
                  w-full
                  cursor-pointer
                  rounded-xl
                  border
                  border-slate-200/80
                  bg-slate-50
                  px-3.5
                  text-xs
                  font-bold
                  text-slate-900
                  outline-none
                  transition-all

                  focus:border-[#5A0B1C]
                  focus:ring-2
                  focus:ring-[#5A0B1C]/15

                  dark:border-slate-700
                  dark:bg-slate-800
                  dark:text-white
                "
              >
                {groups.map(
                  group => (
                    <option
                      key={
                        group.id
                      }
                      value={
                        group.id
                      }
                    >
                      {group.name}
                      {' — '}
                      {
                        group.teacherName
                      }
                    </option>
                  )
                )}
              </select>
            </div>


            {/* DATE */}

            <div>
              <label
                className="
                  mb-1.5
                  block
                  text-[10px]
                  font-bold
                  uppercase
                  tracking-wider
                  text-slate-400
                "
              >
                Dars Sanasi
              </label>

              <input
                type="date"
                value={
                  selectedDate
                }
                onChange={
                  event =>
                    setSelectedDate(
                      event.target.value
                    )
                }
                className="
                  h-10
                  w-full
                  cursor-pointer
                  rounded-xl
                  border
                  border-slate-200/80
                  bg-slate-50
                  px-3.5
                  text-xs
                  font-bold
                  text-slate-900
                  outline-none
                  transition-all

                  focus:border-[#5A0B1C]
                  focus:ring-2
                  focus:ring-[#5A0B1C]/15

                  dark:border-slate-700
                  dark:bg-slate-800
                  dark:text-white
                "
              />
            </div>
          </div>


          {/* MARK ALL */}

          <button
            type="button"
            onClick={
              markAllPresent
            }
            disabled={
              groupStudents.length ===
              0
            }
            className="
              flex w-full
              cursor-pointer
              items-center
              justify-center
              gap-2
              rounded-xl
              border
              border-emerald-200/60
              bg-emerald-50
              px-4 py-2.5
              text-xs
              font-bold
              text-emerald-700
              transition-all

              hover:bg-emerald-100

              disabled:cursor-not-allowed
              disabled:opacity-50

              dark:border-emerald-900
              dark:bg-emerald-950/50
              dark:text-emerald-300

              lg:w-auto
            "
          >
            <CheckCheck
              className="
                h-4 w-4
                shrink-0
                text-emerald-600
              "
            />

            ✓ Barchasini Kelgan Deb Belgilash
          </button>
        </div>
      </div>


      {/* GROUP INFO */}

      {activeGroup && (
        <div
          className="
            flex
            flex-col
            gap-3
            rounded-2xl
            border
            border-[#F0D5DC]
            bg-[#FAF0F2]
            px-4 py-3

            dark:border-[#5A0B1C]/40
            dark:bg-[#5A0B1C]/15

            sm:flex-row
            sm:items-center
            sm:justify-between
          "
        >
          <div
            className="
              flex
              min-w-0
              items-center
              gap-3
            "
          >
            <div
              className="
                flex h-9 w-9
                shrink-0
                items-center
                justify-center
                rounded-xl
                bg-[#5A0B1C]
                text-white
              "
            >
              <Users
                className="
                  h-4 w-4
                "
              />
            </div>

            <div
              className="
                min-w-0
              "
            >
              <p
                className="
                  truncate
                  text-xs
                  font-bold
                  text-slate-900

                  dark:text-white
                "
              >
                {activeGroup.name}
              </p>

              <p
                className="
                  mt-0.5
                  truncate
                  text-[10px]
                  text-slate-500
                "
              >
                O‘qituvchi:{' '}
                {
                  activeGroup.teacherName
                }
              </p>
            </div>
          </div>

          <div
            className="
              flex items-center
              gap-2
              text-[10px]
              font-semibold
              text-slate-500

              sm:text-xs
            "
          >
            <CalendarDays
              className="
                h-4 w-4
                text-[#5A0B1C] dark:text-[#D9A62E]
              "
            />

            {selectedDate}
            {' • '}
            {groupStudents.length}
            {' nafar o‘quvchi'}
          </div>
        </div>
      )}


      {/* STATS */}

      <div
        className="
          grid
          grid-cols-2
          gap-3

          sm:grid-cols-3

          lg:grid-cols-5
          lg:gap-4
        "
      >
        {/* RATE */}

        <div
          className="
            rounded-2xl
            border
            border-slate-200/60
            bg-white
            p-4
            text-center

            dark:border-slate-800
            dark:bg-slate-900
          "
        >
          <span
            className="
              text-[9px]
              font-bold
              uppercase
              tracking-wider
              text-slate-400

              sm:text-[10px]
            "
          >
            Davomat Ko‘rsatkichi
          </span>

          <p
            className="
              mt-1
              text-xl
              font-black
              text-emerald-600

              dark:text-emerald-400

              sm:text-2xl
            "
          >
            {attendancePercentage}%
          </p>
        </div>


        {/* PRESENT */}

        <div
          className="
            rounded-2xl
            border
            border-slate-200/60
            bg-white
            p-4
            text-center

            dark:border-slate-800
            dark:bg-slate-900
          "
        >
          <span
            className="
              text-[9px]
              font-bold
              uppercase
              tracking-wider
              text-slate-400

              sm:text-[10px]
            "
          >
            Kelgan
          </span>

          <p
            className="
              mt-1
              text-xl
              font-black
              text-emerald-600

              dark:text-emerald-400

              sm:text-2xl
            "
          >
            {presentCount}
          </p>
        </div>


        {/* ABSENT */}

        <div
          className="
            rounded-2xl
            border
            border-slate-200/60
            bg-white
            p-4
            text-center

            dark:border-slate-800
            dark:bg-slate-900
          "
        >
          <span
            className="
              text-[9px]
              font-bold
              uppercase
              tracking-wider
              text-slate-400

              sm:text-[10px]
            "
          >
            Kelmagan
          </span>

          <p
            className="
              mt-1
              text-xl
              font-black
              text-rose-600

              dark:text-rose-400

              sm:text-2xl
            "
          >
            {absentCount}
          </p>
        </div>


        {/* LATE */}

        <div
          className="
            rounded-2xl
            border
            border-slate-200/60
            bg-white
            p-4
            text-center

            dark:border-slate-800
            dark:bg-slate-900
          "
        >
          <span
            className="
              text-[9px]
              font-bold
              uppercase
              tracking-wider
              text-slate-400

              sm:text-[10px]
            "
          >
            Kechikkan
          </span>

          <p
            className="
              mt-1
              text-xl
              font-black
              text-amber-600

              dark:text-amber-400

              sm:text-2xl
            "
          >
            {lateCount}
          </p>
        </div>


        {/* EXCUSED */}

        <div
          className="
            col-span-2
            rounded-2xl
            border
            border-slate-200/60
            bg-white
            p-4
            text-center

            dark:border-slate-800
            dark:bg-slate-900

            sm:col-span-1
          "
        >
          <span
            className="
              text-[9px]
              font-bold
              uppercase
              tracking-wider
              text-slate-400

              sm:text-[10px]
            "
          >
            Sababli
          </span>

          <p
            className="
              mt-1
              text-xl
              font-black
              text-[#5A0B1C]

              dark:text-[#D9A62E]

              sm:text-2xl
            "
          >
            {excusedCount}
          </p>
        </div>
      </div>


      {/* MOBILE STUDENT CARDS */}

      <div
        className="
          space-y-3

          md:hidden
        "
      >
        {groupStudents.length ===
        0 ? (
          <div
            className="
              rounded-2xl
              border
              border-dashed
              border-slate-300
              bg-white
              px-4 py-12
              text-center

              dark:border-slate-700
              dark:bg-slate-900
            "
          >
            <Users
              className="
                mx-auto
                h-8 w-8
                text-slate-300
              "
            />

            <p
              className="
                mt-3
                text-xs
                font-bold
                text-slate-500
              "
            >
              Ushbu guruhda o‘quvchilar mavjud emas.
            </p>
          </div>
        ) : (
          groupStudents.map(
            student => {
              const currentStatus =
                attendanceState[
                  student.id
                ] ??
                'Present';

              return (
                <div
                  key={
                    student.id
                  }
                  className="
                    rounded-2xl
                    border
                    border-slate-200/60
                    bg-white
                    p-4
                    shadow-sm

                    dark:border-slate-800
                    dark:bg-slate-900
                  "
                >
                  <div
                    className="
                      flex
                      items-center
                      gap-3
                    "
                  >
                    <img
                      src={
                        student.avatar
                      }
                      alt={
                        student.fullName
                      }
                      className="
                        h-11 w-11
                        shrink-0
                        rounded-full
                        object-cover
                      "
                    />

                    <div
                      className="
                        min-w-0
                        flex-1
                      "
                    >
                      <p
                        className="
                          truncate
                          text-sm
                          font-bold
                          text-slate-900

                          dark:text-white
                        "
                      >
                        {
                          student.fullName
                        }
                      </p>

                      <p
                        className="
                          mt-0.5
                          truncate
                          text-[10px]
                          font-mono
                          text-slate-400
                        "
                      >
                        {student.id}
                      </p>

                      <p
                        className="
                          mt-0.5
                          text-[10px]
                          text-slate-500
                        "
                      >
                        {student.phone}
                      </p>
                    </div>


                    <span
                      className={`
                        shrink-0
                        rounded-full
                        px-2.5 py-1
                        text-[9px]
                        font-bold

                        ${
                          currentStatus ===
                          'Present'
                            ? `
                              bg-emerald-100
                              text-emerald-700

                              dark:bg-emerald-950
                              dark:text-emerald-300
                            `
                            : currentStatus ===
                              'Absent'
                            ? `
                              bg-rose-100
                              text-rose-700

                              dark:bg-rose-950
                              dark:text-rose-300
                            `
                            : currentStatus ===
                              'Late'
                            ? `
                              bg-amber-100
                              text-amber-700

                              dark:bg-amber-950
                              dark:text-amber-300
                            `
                            : `
                              bg-[#FAF0F2]
                              text-[#5A0B1C]
                              border border-[#F0D5DC]

                              dark:bg-[#5A0B1C]/20
                              dark:border-[#5A0B1C]/30
                              dark:text-[#D9A62E]
                            `
                        }
                      `}
                    >
                      {STATUS_UZ[currentStatus]?.icon} {STATUS_UZ[currentStatus]?.label}
                    </span>
                  </div>


                  <div
                    className="
                      mt-4
                      grid
                      grid-cols-2
                      gap-2
                    "
                  >
                    {ATTENDANCE_STATUSES.map(
                      status => (
                        <button
                          type="button"
                          key={
                            status
                          }
                          onClick={() =>
                            handleStatusChange(
                              student.id,
                              status
                            )
                          }
                          className={`
                            flex
                            min-h-10
                            cursor-pointer
                            items-center
                            justify-center
                            rounded-xl
                            px-3 py-2
                            text-[10px]
                            font-bold
                            transition-all

                            active:scale-[0.97]

                            ${getStatusButtonClass(
                              status,
                              currentStatus
                            )}
                          `}
                        >
                          {STATUS_UZ[status]?.icon} {STATUS_UZ[status]?.label}
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            }
          )
        )}
      </div>


      {/* TABLET / DESKTOP TABLE */}

      <div
        className="
          hidden
          overflow-hidden
          rounded-2xl
          border
          border-slate-200/60
          bg-white
          p-2
          shadow-sm

          dark:border-slate-800
          dark:bg-slate-900

          md:block
        "
      >
        <div
          className="
            overflow-x-auto
          "
        >
          <table
            className="
              w-full
              min-w-[720px]
              text-left
              text-xs
            "
          >
            <thead
              className="
                border-b
                border-slate-200/60
                bg-slate-50
                font-bold
                uppercase
                tracking-wider
                text-slate-500

                dark:border-slate-800
                dark:bg-slate-800/80
              "
            >
              <tr>
                <th
                  className="
                    p-3.5
                  "
                >
                  O‘quvchi FISH
                </th>

                <th
                  className="
                    p-3.5
                  "
                >
                  Telefon Raqami
                </th>

                <th
                  className="
                    p-3.5
                    text-center
                  "
                >
                  Davomat Holati
                </th>
              </tr>
            </thead>


            <tbody
              className="
                divide-y
                divide-slate-100

                dark:divide-slate-800
              "
            >
              {groupStudents.length ===
              0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="
                      p-10
                      text-center
                      font-semibold
                      text-slate-400
                    "
                  >
                    Ushbu guruhda o‘quvchilar mavjud emas.
                  </td>
                </tr>
              ) : (
                groupStudents.map(
                  student => {
                    const currentStatus =
                      attendanceState[
                        student.id
                      ] ??
                      'Present';

                    return (
                      <tr
                        key={
                          student.id
                        }
                        className="
                          transition-colors

                          hover:bg-slate-50/80

                          dark:hover:bg-slate-800/40
                        "
                      >
                        <td
                          className="
                            p-3.5
                          "
                        >
                          <div
                            className="
                              flex
                              items-center
                              gap-3
                            "
                          >
                            <img
                              src={
                                student.avatar
                              }
                              alt={
                                student.fullName
                              }
                              className="
                                h-9 w-9
                                shrink-0
                                rounded-full
                                object-cover
                              "
                            />

                            <div
                              className="
                                min-w-0
                              "
                            >
                              <span
                                className="
                                  block
                                  max-w-[220px]
                                  truncate
                                  font-bold
                                  text-slate-900

                                  dark:text-white
                                "
                              >
                                {
                                  student.fullName
                                }
                              </span>

                              <span
                                className="
                                  text-[10px]
                                  font-mono
                                  text-slate-400
                                "
                              >
                                {
                                  student.id
                                }
                              </span>
                            </div>
                          </div>
                        </td>


                        <td
                          className="
                            whitespace-nowrap
                            p-3.5
                            font-mono
                            text-slate-500
                          "
                        >
                          {
                            student.phone
                          }
                        </td>


                        <td
                          className="
                            p-3.5
                          "
                        >
                          <div
                            className="
                              flex
                              flex-wrap
                              items-center
                              justify-center
                              gap-2
                            "
                          >
                            {ATTENDANCE_STATUSES.map(
                              status => (
                                <button
                                  type="button"
                                  key={
                                    status
                                  }
                                  onClick={() =>
                                    handleStatusChange(
                                      student.id,
                                      status
                                    )
                                  }
                                  className={`
                                    min-w-[78px]
                                    cursor-pointer
                                    rounded-xl
                                    px-3 py-1.5
                                    text-[10px]
                                    font-bold
                                    transition-all

                                    active:scale-95

                                    ${getStatusButtonClass(
                                      status,
                                      currentStatus
                                    )}
                                  `}
                                >
                                  {STATUS_UZ[status]?.icon} {STATUS_UZ[status]?.label}
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  }
                )
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};