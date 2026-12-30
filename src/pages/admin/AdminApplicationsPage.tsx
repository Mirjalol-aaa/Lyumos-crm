import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  FileText,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { showToast } from '../../components/common/Toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useCRM } from '../../context/CRMContext';
import { formatSupabaseError } from '../../lib/crmUtils';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

interface LeadApplication {
  id: string;
  fullName: string;
  phone: string;
  course: string;
  createdAt: string;
  status: 'Yangi' | 'Bog‘lanildi' | 'Sinov darsida' | 'Qabul qilindi' | 'Rad etildi';
  notes?: string;
}

const STATUS_LIST: LeadApplication['status'][] = [
  'Yangi',
  'Bog‘lanildi',
  'Sinov darsida',
  'Qabul qilindi',
  'Rad etildi',
];

export const AdminApplicationsPage: React.FC = () => {
  const { setIsAddStudentModalOpen } = useCRM();
  const [applications, setApplications] = useState<LeadApplication[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('+998');
  const [newCourse, setNewCourse] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deletingApp, setDeletingApp] = useState<LeadApplication | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchApplications = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoadError('Supabase ulanmagan.');
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const { data, error } = await supabase
        .from('applications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) {
        throw formatSupabaseError(
          error,
          'Arizalar jadvalini (`applications`) o‘qishda xatolik. Migratsiya qo‘llanganini tekshiring.'
        );
      }

      setApplications(
        (data || []).map((row: any) => ({
          id: row.id,
          fullName: row.full_name,
          phone: row.phone,
          course: row.course || 'Ko‘rsatilmagan',
          createdAt: (row.created_at || '').slice(0, 10),
          status: row.status || 'Yangi',
          notes: row.notes || undefined,
        }))
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Arizalarni yuklab bo‘lmadi.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchApplications();
  }, [fetchApplications]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (q) {
        return (
          app.fullName.toLowerCase().includes(q) ||
          app.phone.includes(searchQuery.trim()) ||
          app.course.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [applications, statusFilter, searchQuery]);

  const handleUpdateStatus = async (id: string, newStatus: LeadApplication['status']) => {
    if (!supabase) return;
    try {
      const { error } = await supabase
        .from('applications')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', id);

      if (error) throw formatSupabaseError(error, 'Holatni yangilab bo‘lmadi.');
      setApplications((prev) =>
        prev.map((app) => (app.id === id ? { ...app, status: newStatus } : app))
      );
      showToast({ type: 'success', title: 'Holat yangilandi', message: newStatus });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Xatolik',
        message: err instanceof Error ? err.message : 'Yangilab bo‘lmadi.',
      });
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || isSubmitting || !newName.trim() || !newPhone.trim()) return;
    setIsSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('applications')
        .insert({
          full_name: newName.trim(),
          phone: newPhone.trim(),
          course: newCourse.trim() || null,
          notes: newNotes.trim() || null,
          status: 'Yangi',
          source: 'crm',
        })
        .select()
        .single();

      if (error) throw formatSupabaseError(error, 'Arizani saqlab bo‘lmadi.');
      setApplications((prev) => [
        {
          id: data.id,
          fullName: data.full_name,
          phone: data.phone,
          course: data.course || 'Ko‘rsatilmagan',
          createdAt: (data.created_at || '').slice(0, 10),
          status: data.status,
          notes: data.notes || undefined,
        },
        ...prev,
      ]);
      showToast({ type: 'success', title: 'Ariza qo‘shildi' });
      setNewName('');
      setNewPhone('+998');
      setNewCourse('');
      setNewNotes('');
      setIsAddOpen(false);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Ariza saqlanmadi',
        message: err instanceof Error ? err.message : 'Xatolik yuz berdi.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingApp || !supabase || isDeleting) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase.from('applications').delete().eq('id', deletingApp.id);
      if (error) throw formatSupabaseError(error, 'Arizani o‘chirib bo‘lmadi.');
      setApplications((prev) => prev.filter((a) => a.id !== deletingApp.id));
      showToast({ type: 'success', title: 'Ariza o‘chirildi' });
      setDeletingApp(null);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'O‘chirib bo‘lmadi',
        message: err instanceof Error ? err.message : 'Xatolik yuz berdi.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-full bg-[#F8F6F2] text-[#1F2937] p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2937]">Arizalar va qabul</h1>
          <p className="text-sm text-[#667085] mt-1">
            Yangi o‘quvchilarning murojaatlarini bazadan boshqarish (`applications`)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchApplications()}
            disabled={isLoading}
            leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
          >
            Yangilash
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsAddOpen(true)}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Ariza qo‘shish
          </Button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B] flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ism, telefon yoki kurs bo‘yicha qidirish..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E7E1D8] text-sm text-[#1F2937] focus:outline-none focus:border-[#6F1028]"
          />
        </div>
        <select
          aria-label="Ariza holati"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[#E7E1D8] bg-white text-sm text-[#1F2937]"
        >
          <option value="all">Barcha holatlar</option>
          {STATUS_LIST.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {filteredApps.length === 0 ? (
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-10 text-center space-y-2">
          <FileText className="w-9 h-9 text-[#6F1028] mx-auto opacity-60" />
          <p className="text-sm font-bold text-[#1F2937]">Arizalar topilmadi</p>
          <p className="text-xs text-[#667085]">
            Hozircha bazada ushbu filtr bo‘yicha arizalar mavjud emas.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredApps.map((app) => (
            <div
              key={app.id}
              className="bg-white border border-[#E7E1D8] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-[#1F2937]">{app.fullName}</h3>
                  <Badge variant={app.status === 'Qabul qilindi' ? 'success' : 'gold'} size="sm">
                    {app.status}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-[#667085]">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" /> {app.phone}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> {app.createdAt}
                  </span>
                  <span className="font-semibold text-[#6F1028]">{app.course}</span>
                </div>
                {app.notes && <p className="text-xs text-[#667085] pt-1">{app.notes}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Holatni o‘zgartirish"
                  value={app.status}
                  onChange={(e) =>
                    void handleUpdateStatus(app.id, e.target.value as LeadApplication['status'])
                  }
                  className="h-9 px-2.5 rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] text-xs font-semibold text-[#1F2937]"
                >
                  {STATUS_LIST.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsAddStudentModalOpen(true)}
                  leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                >
                  O‘quvchiga aylantirish
                </Button>
                <button
                  type="button"
                  onClick={() => setDeletingApp(app)}
                  className="p-2 rounded-xl text-[#667085] hover:text-[#C0392B] hover:bg-[#FDF2F2] cursor-pointer"
                  title="O‘chirish"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={isAddOpen}
        onClose={() => {
          if (!isSubmitting) setIsAddOpen(false);
        }}
        title="Yangi ariza qo‘shish"
        maxWidth="md"
      >
        <form onSubmit={handleCreateLead} className="space-y-4">
          <Input
            label="F.I.O."
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            disabled={isSubmitting}
          />
          <Input
            label="Telefon"
            required
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            disabled={isSubmitting}
          />
          <Input
            label="Qiziqqan kursi"
            value={newCourse}
            onChange={(e) => setNewCourse(e.target.value)}
            placeholder="IELTS / Matematika"
            disabled={isSubmitting}
          />
          <Input
            label="Izoh"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            disabled={isSubmitting}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E7E1D8]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAddOpen(false)}
              disabled={isSubmitting}
            >
              Bekor qilish
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting} disabled={isSubmitting}>
              Saqlash
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingApp)}
        onClose={() => {
          if (!isDeleting) setDeletingApp(null);
        }}
        onConfirm={() => void handleDeleteConfirm()}
        variant="danger"
        isLoading={isDeleting}
        title="Arizani o‘chirish"
        confirmLabel="Ha, o‘chirish"
        cancelLabel="Bekor qilish"
        message={
          deletingApp ? `${deletingApp.fullName}ning arizasini o‘chirishni tasdiqlaysizmi?` : ''
        }
      />
    </div>
  );
};
