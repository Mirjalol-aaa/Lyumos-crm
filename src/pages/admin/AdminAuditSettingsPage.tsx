import React, { useEffect, useState } from 'react';
import { INITIAL_RBAC_ROLES } from '../../data/rewardsData';
import { AuditLog, RolePermission } from '../../types/admin';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Column } from '../../components/ui/DataTable';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { formatSupabaseError } from '../../lib/crmUtils';
import { CheckCircle2, XCircle, AlertTriangle, Loader2 } from 'lucide-react';

const TEMPLATES_STORAGE_KEY = 'lumos_notification_templates_v1';

const DEFAULT_PAYMENT_TEMPLATE =
  'Hurmatli {OTA_ONA_ISMI}, farzandingiz {TALABA_ISMI} ning {GURUH_NOMI} guruhi uchun {OY_NOMI} oyi to‘lovi ({SUMMA} so‘m) muddati yetib keldi.';
const DEFAULT_GRADE_TEMPLATE =
  '{TALABA_ISMI}, sizning "{VAZIFA_NOMI}" bo‘yicha topshirgan ishingiz {BAHO} / 100 ball bilan baholandi! Ustoz izohi: {IZOH}';

export const AdminAuditSettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'rbac' | 'audit' | 'notifications'>('rbac');
  const [roles] = useState<RolePermission[]>(INITIAL_RBAC_ROLES);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [paymentTemplate, setPaymentTemplate] = useState(DEFAULT_PAYMENT_TEMPLATE);
  const [gradeTemplate, setGradeTemplate] = useState(DEFAULT_GRADE_TEMPLATE);
  const [templateSaved, setTemplateSaved] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.paymentTemplate) setPaymentTemplate(parsed.paymentTemplate);
        if (parsed.gradeTemplate) setGradeTemplate(parsed.gradeTemplate);
      }
    } catch {
      // Ignore malformed local template cache
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'audit') return;
    if (!isSupabaseConfigured || !supabase) {
      setAuditError('Supabase ulanishi sozlanmaganligi sababli audit jurnali mavjud emas.');
      setAuditLogs([]);
      return;
    }

    let cancelled = false;
    const client = supabase;

    const loadLogs = async () => {
      setIsLoadingLogs(true);
      setAuditError(null);
      try {
        const { data, error } = await client
          .from('audit_logs')
          .select('id, user_id, user_name, role, action, target_entity, details, created_at')
          .order('created_at', { ascending: false })
          .limit(100);

        if (cancelled) return;
        if (error) {
          const msg = error.message.toLowerCase();
          if (msg.includes('audit_logs') || msg.includes('does not exist') || msg.includes('42p01')) {
            setAuditError(
              'Bazada `audit_logs` jadvali hali yaratilmagan. Uni faollashtirish uchun `20260910000000_branches_roles_rls_upgrade.sql` migratsiyasini Supabase’da qo‘llang.'
            );
          } else {
            setAuditError(
              formatSupabaseError(error, 'Audit jurnalini yuklashda xatolik yuz berdi.').message
            );
          }
          setAuditLogs([]);
        } else {
          const rows: AuditLog[] = (data || []).map((row: any) => ({
            id: String(row.id),
            userId: row.user_id || '',
            userName: row.user_name || 'Noma’lum foydalanuvchi',
            role: row.role || 'user',
            action: row.action || 'UPDATE',
            targetEntity: row.target_entity || '—',
            details: row.details || '',
            timestamp: row.created_at || new Date().toISOString(),
          }));
          setAuditLogs(rows);
        }
      } finally {
        if (!cancelled) setIsLoadingLogs(false);
      }
    };

    void loadLogs();

    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const handleSaveTemplates = (kind: string) => {
    localStorage.setItem(
      TEMPLATES_STORAGE_KEY,
      JSON.stringify({ paymentTemplate, gradeTemplate })
    );
    setTemplateSaved(`${kind} shabloni brauzer xotirasida saqlandi.`);
    setTimeout(() => setTemplateSaved(null), 3500);
  };

  const auditColumns: Column<AuditLog>[] = [
    {
      key: 'timestamp',
      header: 'Vaqt',
      sortable: true,
      render: (log) => (
        <span className="text-xs text-[#667085]">
          {new Date(log.timestamp).toLocaleString('uz-UZ')}
        </span>
      ),
    },
    {
      key: 'userName',
      header: 'Foydalanuvchi & Rol',
      sortable: true,
      render: (log) => (
        <div>
          <span className="font-bold text-[#1F2937]">{log.userName}</span>
          <p className="text-[10px] text-[#98A2B3]">{log.role}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Amal Turi',
      align: 'center',
      render: (log) => {
        const variant =
          log.action === 'CREATE'
            ? 'success'
            : log.action === 'PAYMENT'
            ? 'gold'
            : log.action === 'DELETE'
            ? 'danger'
            : 'burgundy';
        return <Badge variant={variant}>{log.action}</Badge>;
      },
    },
    {
      key: 'targetEntity',
      header: 'Ob’ekt',
      render: (log) => (
        <span className="font-semibold text-[#1F2937]">{log.targetEntity}</span>
      ),
    },
    {
      key: 'details',
      header: 'Tafsilotlar',
      render: (log) => <span className="text-xs text-[#667085]">{log.details}</span>,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-[#F0D5DC] bg-[#F7E9ED] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6F1028]">
              Xavfsizlik & Boshqaruv
            </span>
            <span className="text-xs text-[#667085]">RBAC, Audit Jurnali & Shablonlar</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1F2937]">
            Rollar, Xavfsizlik & Tizim Jurnali
          </h1>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E7E1D8] pb-3">
        {[
          { id: 'rbac' as const, label: 'Rollar & Huquqlar Matritsasi (RBAC)' },
          { id: 'audit' as const, label: 'Audit Log (Xavfsizlik Jurnali)' },
          { id: 'notifications' as const, label: 'SMS & Telegram Shablonlari' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              activeTab === tab.id
                ? 'bg-[#6F1028] text-white shadow-xs'
                : 'border border-[#E7E1D8] bg-white text-[#667085] hover:bg-[#FCF8F5] hover:text-[#1F2937]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* RBAC View */}
      {activeTab === 'rbac' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E8D8B8] bg-[#F7F0E2] px-4 py-3 text-xs text-[#6F1028]">
            Haqiqiy kirish nazorati Supabase Auth va <code>public.profiles.role</code> ustidagi Row Level Security (RLS) qoidalari orqali ta’minlanadi. Quyidagi matritsa tizim rollari ruxsatlarini aks ettiradi.
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {roles.map((role) => (
              <Card key={role.id}>
                <CardHeader
                  title={role.label}
                  subtitle={role.description}
                  action={<Badge variant="gold">{role.roleName}</Badge>}
                />
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E7E1D8] text-[10px] font-bold uppercase text-[#98A2B3]">
                        <tr>
                          <th className="pb-2">Modul</th>
                          <th className="pb-2 text-center">Ko‘rish</th>
                          <th className="pb-2 text-center">Tahrirlash</th>
                          <th className="pb-2 text-center">O‘chirish</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E1D8]">
                        {role.permissions.map((p, idx) => (
                          <tr key={idx}>
                            <td className="py-2.5 font-semibold text-[#1F2937]">{p.module}</td>
                            <td className="py-2.5 text-center">
                              {p.canView ? (
                                <CheckCircle2 className="mx-auto h-4 w-4 text-[#16A36A]" />
                              ) : (
                                <XCircle className="mx-auto h-4 w-4 text-[#98A2B3]" />
                              )}
                            </td>
                            <td className="py-2.5 text-center">
                              {p.canEdit ? (
                                <CheckCircle2 className="mx-auto h-4 w-4 text-[#16A36A]" />
                              ) : (
                                <XCircle className="mx-auto h-4 w-4 text-[#98A2B3]" />
                              )}
                            </td>
                            <td className="py-2.5 text-center">
                              {p.canDelete ? (
                                <CheckCircle2 className="mx-auto h-4 w-4 text-[#16A36A]" />
                              ) : (
                                <XCircle className="mx-auto h-4 w-4 text-[#98A2B3]" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Audit Log View */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          {auditError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#C89B3C]/40 bg-[#F7F0E2] px-4 py-3 text-xs text-[#6F1028]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C89B3C]" />
              <span>{auditError}</span>
            </div>
          )}

          {isLoadingLogs ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E1D8] bg-white py-14">
              <Loader2 className="h-6 w-6 animate-spin text-[#6F1028]" />
              <p className="mt-2 text-xs text-[#667085]">Audit yozuvlari yuklanmoqda...</p>
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="rounded-2xl border border-[#E7E1D8] bg-white py-12 text-center text-xs text-[#98A2B3]">
              Hozircha `audit_logs` jadvalida qayd etilgan amallar mavjud emas.
            </div>
          ) : (
            <DataTable
              data={auditLogs}
              columns={auditColumns}
              searchPlaceholder="Foydalanuvchi yoki amal bo‘yicha qidirish..."
            />
          )}
        </div>
      )}

      {/* Notification Templates */}
      {activeTab === 'notifications' && (
        <div className="space-y-4">
          {templateSaved && (
            <div className="flex items-center gap-2 rounded-xl border border-[#16A36A]/30 bg-[#E8F7F0] px-4 py-2.5 text-xs font-semibold text-[#16A36A]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{templateSaved}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardHeader
                title="SMS / Telegram To‘lov Eslatmasi"
                subtitle="Qarz muddati o‘tganda yuboriladigan xabar matni"
              />
              <CardContent className="space-y-3">
                <textarea
                  rows={4}
                  value={paymentTemplate}
                  onChange={(e) => setPaymentTemplate(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] p-3 text-xs text-[#1F2937] focus:border-[#6F1028] focus:bg-white focus:outline-none"
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleSaveTemplates('To‘lov eslatmasi')}
                >
                  Shablonni Saqlash
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                title="Yangi Baho & Vazifa Xabarnomasi"
                subtitle="Ustoz baho qo‘yganda o‘quvchiga boradigan xabar"
              />
              <CardContent className="space-y-3">
                <textarea
                  rows={4}
                  value={gradeTemplate}
                  onChange={(e) => setGradeTemplate(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] p-3 text-xs text-[#1F2937] focus:border-[#6F1028] focus:bg-white focus:outline-none"
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleSaveTemplates('Baho xabarnomasi')}
                >
                  Shablonni Saqlash
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
