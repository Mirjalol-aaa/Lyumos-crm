import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarCheck,
  CreditCard,
  Download,
  FileSpreadsheet,
  Printer,
  Receipt,
  TrendingUp,
  Users,
} from 'lucide-react';
import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';
import { Button } from '../components/ui/Button';
import { useCRM } from '../context/CRMContext';
import {
  calculateReportByTimeframe,
  formatUzs,
  ReportTimeframe,
} from '../lib/crmUtils';

const TIMEFRAME_LABELS: Record<ReportTimeframe, string> = {
  Daily: 'Kunlik',
  Weekly: 'Haftalik',
  Monthly: 'Oylik',
  Yearly: 'Yillik',
};

export const ReportsPage: React.FC = () => {
  const {
    financials,
    students,
    groups,
    teachers,
    expenses,
    attendanceRecords,
    settings,
  } = useCRM();

  const [timeframe, setTimeframe] = useState<ReportTimeframe>('Monthly');

  const report = useMemo(
    () =>
      calculateReportByTimeframe(
        students,
        expenses,
        attendanceRecords,
        timeframe,
        financials.currentAcademicMonth
      ),
    [students, expenses, attendanceRecords, timeframe, financials.currentAcademicMonth]
  );

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    report.filteredExpenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) ?? 0) + (Number(e.amount) || 0));
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [report.filteredExpenses]);

  const handleExportPDF = () => {
    const doc = new jsPDF();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(settings.centerName || 'LUMOS O‘quv Markazi', 14, 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.text(
      `Moliyaviy va akademik hisobot (${TIMEFRAME_LABELS[timeframe]}: ${report.fromDate} - ${report.toDate})`,
      14,
      28
    );
    doc.line(14, 33, 196, 33);

    let y = 44;
    const rows = [
      ['Jami o‘quvchilar / Faol:', `${financials.totalStudents} / ${financials.activeStudents}`],
      ['Jami o‘qituvchilar / Guruhlar:', `${teachers.length} / ${groups.length}`],
      [`Qabul qilingan tushum (${report.paymentTransactionsCount} ta):`, formatUzs(report.paidIncome)],
      [`Joriy oy qarzdorlik (${report.unpaidCount} ta):`, formatUzs(report.unpaidIncome)],
      [`Davr xarajatlari (${report.expensesCount} ta):`, formatUzs(report.expensesTotal)],
      ['Sof natija (Tushum - Xarajat):', formatUzs(report.netProfit)],
      [`Davomat ko‘rsatkichi (${report.attendanceCount} yozuv):`, `${report.attendanceRate}%`],
    ];

    rows.forEach(([label, val]) => {
      doc.setFont('helvetica', 'normal');
      doc.text(label, 14, y);
      doc.setFont('helvetica', 'bold');
      doc.text(val, 196, y, { align: 'right' });
      y += 9;
    });

    doc.save(`LUMOS_Hisobot_${timeframe}_${report.toDate}.pdf`);
  };

  const handleExportExcel = () => {
    const month = financials.currentAcademicMonth;

    const studentRows = students.map((student) => {
      const monthPayment = student.payments?.[month];
      const totalPaidAllMonths = Object.values(student.payments || {}).reduce((sum, p) => {
        if (p && (p.status === 'Paid' || p.status === 'Discount')) {
          return sum + (Number(p.amountPaid) || 0);
        }
        return sum;
      }, 0);

      return {
        ID: student.id,
        FIO: student.fullName,
        Guruh: student.groupName,
        Ustoz: student.teacherName,
        Telefon: student.phone,
        OtaOnaTelefoni: student.parentPhone,
        OylikTolov: student.monthlyFee,
        Holat: student.status,
        [`${month}_Holat`]: monthPayment?.status || 'Unpaid',
        [`${month}_Summa`]: monthPayment?.amountPaid || 0,
        JamiTolangan: totalPaidAllMonths,
      };
    });

    const expenseRows = report.filteredExpenses.map((e) => ({
      ID: e.id,
      Nomi: e.title,
      Kategoriya: e.category,
      Summa: e.amount,
      Sana: e.date,
      Usul: e.paymentMethod,
      Masul: e.requestedBy,
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(studentRows),
      'Oquvchilar va Tolovlar'
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(expenseRows.length > 0 ? expenseRows : [{ Eslatma: 'Bu davrda xarajat yo‘q' }]),
      'Xarajatlar'
    );

    XLSX.writeFile(workbook, `LUMOS_Hisobot_${timeframe}_${report.toDate}.xlsx`);
  };

  return (
    <div className="min-h-full bg-[#F8F6F2] text-[#1F2937] p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2937] tracking-tight">Hisobotlar</h1>
          <p className="text-sm text-[#667085] mt-1">
            Haqiqiy to‘lovlar, xarajatlar va davomat ko‘rsatkichlari ({report.fromDate} — {report.toDate})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex bg-white border border-[#E7E1D8] rounded-xl p-1">
            {(['Daily', 'Weekly', 'Monthly', 'Yearly'] as ReportTimeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  timeframe === tf
                    ? 'bg-[#6F1028] text-white'
                    : 'text-[#667085] hover:text-[#1F2937]'
                }`}
              >
                {TIMEFRAME_LABELS[tf]}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={handleExportPDF}
            leftIcon={<Download className="w-4 h-4" />}
          >
            PDF eksport
          </Button>
          <Button
            variant="gold"
            size="sm"
            onClick={handleExportExcel}
            leftIcon={<FileSpreadsheet className="w-4 h-4" />}
          >
            Excel eksport
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            leftIcon={<Printer className="w-4 h-4" />}
          >
            Chop etish
          </Button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#16A36A]">
            <span className="text-xs font-semibold text-[#667085]">Davr tushumi</span>
            <CreditCard className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-[#16A36A] mt-2">{formatUzs(report.paidIncome)}</p>
          <p className="text-xs text-[#667085] mt-1">
            {report.paymentTransactionsCount} ta tasdiqlangan to‘lov
          </p>
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#C0392B]">
            <span className="text-xs font-semibold text-[#667085]">Davr xarajatlari</span>
            <Receipt className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-[#C0392B] mt-2">{formatUzs(report.expensesTotal)}</p>
          <p className="text-xs text-[#667085] mt-1">{report.expensesCount} ta xarajat yozuvi</p>
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#6F1028]">
            <span className="text-xs font-semibold text-[#667085]">Sof foyda</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-[#6F1028] mt-2">{formatUzs(report.netProfit)}</p>
          <p className="text-xs text-[#667085] mt-1">
            Joriy qarzdorlik: {formatUzs(report.unpaidIncome)} ({report.unpaidCount} ta)
          </p>
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#8A641C]">
            <span className="text-xs font-semibold text-[#667085]">Davr davomati</span>
            <CalendarCheck className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-[#1F2937] mt-2">{report.attendanceRate}%</p>
          <p className="text-xs text-[#667085] mt-1">
            {report.attendanceCount} ta belgilangan davomat
          </p>
        </div>
      </div>

      {/* Category Breakdown & Enrollment Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F3EEE7] border-b border-[#E7E1D8] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1F2937] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#6F1028]" />
              Xarajatlar kategoriyasi ({TIMEFRAME_LABELS[timeframe]})
            </h3>
          </div>
          <div className="p-5">
            {expenseByCategory.length === 0 ? (
              <p className="text-xs text-[#667085] text-center py-6">
                Tanlangan davrda xarajatlar qayd etilmagan.
              </p>
            ) : (
              <div className="space-y-3">
                {expenseByCategory.map(([cat, amount]) => {
                  const pct =
                    report.expensesTotal > 0
                      ? Math.round((amount / report.expensesTotal) * 100)
                      : 0;
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-[#1F2937]">{cat}</span>
                        <span className="font-bold text-[#6F1028]">
                          {formatUzs(amount)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F3EEE7] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#6F1028]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F3EEE7] border-b border-[#E7E1D8] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1F2937] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#8A641C]" />
              Guruhlar kesimida qamrov
            </h3>
          </div>
          <div className="divide-y divide-[#E7E1D8]">
            {groups.length === 0 ? (
              <p className="p-6 text-xs text-[#667085] text-center">Guruhlar mavjud emas.</p>
            ) : (
              groups.slice(0, 8).map((g) => {
                const count = students.filter(
                  (s) => s.groupId === g.id && (s.status === 'Active' || s.status === 'Trial')
                ).length;
                return (
                  <div key={g.id} className="px-5 py-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#1F2937]">{g.name}</p>
                      <p className="text-[#667085]">
                        {g.teacherName} · {g.subject}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#6F1028]">
                        {count} / {g.maxCapacity}
                      </p>
                      <p className="text-[#667085]">{formatUzs(g.monthlyFee)}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
