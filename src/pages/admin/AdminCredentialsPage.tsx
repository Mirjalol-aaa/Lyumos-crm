import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';
import type { DbUserRole, ManagedUserRecord } from '../../types/lms';
import {
  formatDbRoleLabel,
  isInternalAuthEmail,
  isValidUsername,
  normalizeUsername,
  validatePasswordStrength,
} from '../../lib/authUtils';
import {
  createManagedUser,
  deleteManagedUser,
  listManagedUsers,
  resetManagedUserPassword,
  toggleManagedUserStatus,
  updateManagedUser,
} from '../../services/adminUsersService';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ActionDropdown } from '../../components/ui/ActionDropdown';
import {
  ShieldCheck,
  Plus,
  Building2,
  Phone,
  KeyRound,
  Copy,
  Check,
  Edit2,
  Trash2,
  RefreshCw,
  UserCheck,
  Lock,
  Crown,
  AlertCircle,
  Loader2,
  AtSign,
} from 'lucide-react';

export const AdminCredentialsPage: React.FC = () => {
  const { branches, teachers, students } = useCRM();
  const { currentUser } = useLMS();

  const isSuperOrAdmin =
    currentUser?.dbRole === 'super_admin' || currentUser?.dbRole === 'admin';

  const [users, setUsers] = useState<ManagedUserRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string>('all');

  // Modals & action state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUserRecord | null>(null);
  const [blockingUser, setBlockingUser] = useState<ManagedUserRecord | null>(null);
  const [deletingUser, setDeletingUser] = useState<ManagedUserRecord | null>(null);
  const [resetUser, setResetUser] = useState<ManagedUserRecord | null>(null);

  const [customResetPassword, setCustomResetPassword] = useState('');
  const [oneTimeCredentials, setOneTimeCredentials] = useState<{
    fullName: string;
    username: string;
    password: string;
    mode: 'created' | 'reset';
  } | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    fullName: '',
    username: '',
    password: '',
    dbRole: 'teacher' as DbUserRole,
    phone: '+998',
    email: '',
    branchId: '',
    teacherId: '',
    studentId: '',
    studentIds: [] as string[],
  });

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const list = await listManagedUsers();
      setUsers(list);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Foydalanuvchilar ro‘yxatini yuklab bo‘lmadi.'
      );
      setUsers([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const branchNameMap = useMemo(() => {
    const map = new Map<string, string>();
    branches.forEach((b) => map.set(b.id, b.name));
    return map;
  }, [branches]);

  const filteredUsers = useMemo(() => {
    if (roleFilter === 'all') return users;
    return users.filter((u) => u.dbRole === roleFilter);
  }, [users, roleFilter]);

  const availableRoles: Array<{ value: DbUserRole; label: string }> = isSuperOrAdmin
    ? [
        { value: 'super_admin', label: 'Super Admin' },
        { value: 'manager', label: 'Filial Menejeri' },
        { value: 'teacher', label: 'O‘qituvchi' },
        { value: 'student', label: 'O‘quvchi' },
        { value: 'parent', label: 'Ota-ona' },
      ]
    : [
        { value: 'teacher', label: 'O‘qituvchi' },
        { value: 'student', label: 'O‘quvchi' },
        { value: 'parent', label: 'Ota-ona' },
      ];

  const handleOpenAddModal = () => {
    setFormError(null);
    setFormData({
      fullName: '',
      username: '',
      password: '',
      dbRole: 'teacher',
      phone: '+998',
      email: '',
      branchId: currentUser?.branchId || branches[0]?.id || '',
      teacherId: '',
      studentId: '',
      studentIds: [],
    });
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (u: ManagedUserRecord) => {
    setFormError(null);
    setFormData({
      fullName: u.fullName,
      username: u.username,
      password: '',
      dbRole: u.dbRole,
      phone: u.phone || '+998',
      email: isInternalAuthEmail(u.email) ? '' : u.email,
      branchId: u.branchId || '',
      teacherId: u.teacherId || '',
      studentId: u.studentId || '',
      studentIds: u.studentIds || [],
    });
    setEditingUser(u);
  };

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.fullName.trim()) {
      setFormError('F.I.O kiritilishi shart.');
      return;
    }

    const normalizedLogin = normalizeUsername(formData.username);
    if (!isValidUsername(normalizedLogin)) {
      setFormError(
        'Login 3–32 ta belgi bo‘lib, faqat lotin harflari, raqamlar va . _ - belgilaridan iborat bo‘lishi kerak.'
      );
      return;
    }

    if (formData.password.trim()) {
      const pCheck = validatePasswordStrength(formData.password);
      if (!pCheck.ok) {
        setFormError(pCheck.message || 'Parol talabga javob bermaydi.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const result = await createManagedUser({
        fullName: formData.fullName.trim(),
        username: normalizedLogin,
        password: formData.password.trim() || undefined,
        dbRole: formData.dbRole,
        phone: formData.phone.trim() || undefined,
        email: formData.email.trim() || undefined,
        branchId: formData.branchId || null,
        teacherId: formData.dbRole === 'teacher' ? formData.teacherId || null : null,
        studentId: formData.dbRole === 'student' ? formData.studentId || null : null,
        studentIds: formData.dbRole === 'parent' ? formData.studentIds : [],
      });

      setIsAddModalOpen(false);
      setIsCopied(false);
      setOneTimeCredentials({
        fullName: result.user.fullName,
        username: result.user.username,
        password: result.temporaryPassword,
        mode: 'created',
      });
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Foydalanuvchini yaratib bo‘lmadi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFormError(null);

    const normalizedLogin = normalizeUsername(formData.username);
    if (!isValidUsername(normalizedLogin)) {
      setFormError('Login formati noto‘g‘ri.');
      return;
    }

    setIsSubmitting(true);
    try {
      await updateManagedUser({
        userId: editingUser.id,
        fullName: formData.fullName.trim(),
        username: normalizedLogin,
        dbRole: formData.dbRole,
        phone: formData.phone.trim() || undefined,
        branchId: formData.branchId || null,
        teacherId: formData.dbRole === 'teacher' ? formData.teacherId || null : null,
        studentId: formData.dbRole === 'student' ? formData.studentId || null : null,
        studentIds: formData.dbRole === 'parent' ? formData.studentIds : [],
      });
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'O‘zgarishlarni saqlab bo‘lmadi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!blockingUser) return;
    setIsSubmitting(true);
    try {
      await toggleManagedUserStatus(blockingUser.id, !blockingUser.isActive);
      setBlockingUser(null);
      await loadUsers();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Statusni o‘zgartirib bo‘lmadi.');
      setBlockingUser(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setFormError(null);

    if (customResetPassword.trim()) {
      const check = validatePasswordStrength(customResetPassword);
      if (!check.ok) {
        setFormError(check.message || 'Parol kamida 8 ta belgi bo‘lishi kerak.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const res = await resetManagedUserPassword(
        resetUser.id,
        customResetPassword.trim() || undefined
      );
      const target = resetUser;
      setResetUser(null);
      setCustomResetPassword('');
      setIsCopied(false);
      setOneTimeCredentials({
        fullName: target.fullName,
        username: target.username,
        password: res.temporaryPassword,
        mode: 'reset',
      });
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Parolni tiklab bo‘lmadi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    setIsSubmitting(true);
    try {
      await deleteManagedUser(deletingUser.id);
      setDeletingUser(null);
      await loadUsers();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Foydalanuvchini o‘chirib bo‘lmadi.');
      setDeletingUser(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyOneTime = () => {
    if (!oneTimeCredentials) return;
    navigator.clipboard.writeText(
      `Login: ${oneTimeCredentials.username}\nParol: ${oneTimeCredentials.password}`
    );
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  const toggleParentStudent = (studentId: string) => {
    setFormData((prev) => ({
      ...prev,
      studentIds: prev.studentIds.includes(studentId)
        ? prev.studentIds.filter((id) => id !== studentId)
        : [...prev.studentIds, studentId],
    }));
  };

  const columns: Column<ManagedUserRecord>[] = [
    {
      key: 'id',
      header: '№',
      align: 'center',
      width: '56px',
      render: (_, index) => (
        <span className="text-xs font-semibold text-[#667085]">{(index ?? 0) + 1}</span>
      ),
    },
    {
      key: 'fullName',
      header: 'F.I.O & Rol',
      sortable: true,
      render: (u) => (
        <div className="flex items-center gap-3">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#6F1028] text-xs font-bold text-white shadow-xs">
            {u.fullName.charAt(0).toUpperCase()}
            {u.dbRole === 'super_admin' && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#C89B3C]/40 bg-[#F7F0E2] text-[#C89B3C] shadow-xs">
                <Crown className="h-2.5 w-2.5 fill-[#C89B3C]" />
              </span>
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-[#1F2937]">{u.fullName}</span>
              <Badge
                variant={
                  u.dbRole === 'super_admin'
                    ? 'gold'
                    : u.dbRole === 'manager' || u.dbRole === 'admin'
                    ? 'burgundy'
                    : u.dbRole === 'teacher'
                    ? 'info'
                    : 'neutral'
                }
                size="sm"
              >
                {formatDbRoleLabel(u.dbRole)}
              </Badge>
            </div>
            {u.mustChangePassword && (
              <span className="text-[10px] font-semibold text-[#C89B3C]">
                Vaqtinchalik parol almashtirilishi kutilmoqda
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'username',
      header: 'Login',
      sortable: true,
      render: (u) => (
        <div>
          <span className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#6F1028]">
            <AtSign className="h-3.5 w-3.5 text-[#C89B3C]" />
            {u.username || '—'}
          </span>
          {!isInternalAuthEmail(u.email) && u.email && (
            <p className="text-[10px] text-[#98A2B3]">{u.email}</p>
          )}
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Telefon',
      render: (u) => (
        <span className="flex items-center gap-1.5 text-xs text-[#667085]">
          <Phone className="h-3.5 w-3.5 text-[#667085]" />
          {u.phone || '—'}
        </span>
      ),
    },
    {
      key: 'branchId',
      header: 'Filial',
      render: (u) => (
        <span className="flex w-fit items-center gap-1.5 rounded-lg border border-[#E8D8B8] bg-[#F7F0E2] px-2.5 py-1 text-xs font-bold text-[#6F1028]">
          <Building2 className="h-3.5 w-3.5 text-[#C89B3C]" />
          {u.dbRole === 'super_admin' && !u.branchId
            ? 'Barcha filiallar'
            : (u.branchId && branchNameMap.get(u.branchId)) || 'Markaziy'}
        </span>
      ),
    },
    {
      key: 'isActive',
      header: 'Holat',
      align: 'center',
      render: (u) => (
        <Badge variant={u.isActive ? 'success' : 'danger'} hasDot>
          {u.isActive ? 'Faol' : 'Bloklangan'}
        </Badge>
      ),
    },
    {
      key: 'id' as any,
      header: 'Amallar',
      align: 'right',
      render: (u) => {
        const isSelf = u.id === currentUser?.id;
        return (
          <ActionDropdown
            items={[
              {
                label: 'Tahrirlash',
                icon: Edit2,
                onClick: () => handleOpenEditModal(u),
              },
              {
                label: 'Parolni tiklash',
                icon: KeyRound,
                onClick: () => {
                  setFormError(null);
                  setCustomResetPassword('');
                  setResetUser(u);
                },
              },
              {
                label: u.isActive ? 'Bloklash' : 'Faollashtirish',
                icon: u.isActive ? Lock : UserCheck,
                variant: u.isActive ? 'warning' : 'success',
                disabled: isSelf,
                onClick: () => setBlockingUser(u),
              },
              {
                label: 'O‘chirish',
                icon: Trash2,
                variant: 'danger',
                disabled: isSelf || (u.dbRole === 'super_admin' && !isSuperOrAdmin),
                onClick: () => setDeletingUser(u),
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <div className="min-h-screen space-y-6 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C]/30 bg-[#F7F0E2] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8A641C]">
            <ShieldCheck className="h-3 w-3 text-[#C89B3C]" />
            Xavfsiz Supabase Auth Boshqaruvi
          </span>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#1F2937] sm:text-3xl">
            Foydalanuvchilar &amp; Loginlar
          </h1>
          <p className="mt-1 text-xs text-[#667085] sm:text-sm">
            Xodimlar, o‘qituvchilar, o‘quvchilar va ota-onalar uchun login hamda vaqtinchalik parollarni boshqarish.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void loadUsers()}
            disabled={isLoading}
          >
            Yangilash
          </Button>
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={handleOpenAddModal}
          >
            Foydalanuvchi qo‘shish
          </Button>
        </div>
      </div>

      {/* Role Filter Pills */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E7E1D8] bg-white p-2 shadow-xs">
        {[
          { id: 'all', label: `Barchasi (${users.length})` },
          { id: 'super_admin', label: 'Super Admin' },
          { id: 'manager', label: 'Menejerlar' },
          { id: 'teacher', label: 'O‘qituvchilar' },
          { id: 'student', label: 'O‘quvchilar' },
          { id: 'parent', label: 'Ota-onalar' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setRoleFilter(item.id)}
            className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
              roleFilter === item.id
                ? 'bg-[#6F1028] text-white'
                : 'text-[#667085] hover:bg-[#FCF8F5] hover:text-[#1F2937]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loadError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#C0392B]/25 bg-[#FDECEC] p-4 text-xs text-[#C0392B]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-bold">Foydalanuvchilar server xizmati bilan muammo:</p>
            <p>{loadError}</p>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="overflow-x-auto rounded-2xl border border-[#E7E1D8] bg-white p-4 shadow-xs sm:p-5">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#6F1028]" />
            <p className="mt-2 text-xs text-[#667085]">
              Foydalanuvchilar Supabase bazasidan yuklanmoqda...
            </p>
          </div>
        ) : (
          <DataTable
            data={filteredUsers}
            columns={columns}
            searchPlaceholder="F.I.O, login yoki telefon bo‘yicha qidirish..."
          />
        )}
      </div>

      {/* CREATE USER MODAL */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Yangi Foydalanuvchi Yaratish"
        maxWidth="md"
      >
        <form onSubmit={handleSaveCreate} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#F5C6C2] bg-[#FDF2F2] p-3 text-xs text-[#C0392B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-[#1F2937]">F.I.O *</label>
            <Input
              required
              placeholder="Masalan: Dilshod Karimov"
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">
                Login (username) *
              </label>
              <Input
                required
                placeholder="masalan: dilshod_k"
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
              />
              <p className="mt-1 text-[10px] text-[#98A2B3]">
                Lotin harflari, raqam, nuqta, chiziqcha va _ (3–32 belgi)
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">
                Vaqtinchalik parol (ixtiyoriy)
              </label>
              <Input
                type="text"
                placeholder="Bo‘sh qoldirilsa avtomatik yaratiladi"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">Rol *</label>
              <Select
                value={formData.dbRole}
                onChange={(e) =>
                  setFormData({ ...formData, dbRole: e.target.value as DbUserRole })
                }
              >
                {availableRoles.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">Filial</label>
              <Select
                value={formData.branchId}
                onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
              >
                <option value="">Barcha filiallar / Umumiy</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">Telefon</label>
              <Input
                placeholder="+998901234567"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">
                Email (ixtiyoriy — Gmail shart emas)
              </label>
              <Input
                type="email"
                placeholder="ixtiyoriy@lumos.uz"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>
          </div>

          {formData.dbRole === 'teacher' && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">
                CRM O‘qituvchi kartasiga bog‘lash
              </label>
              <Select
                value={formData.teacherId}
                onChange={(e) => setFormData({ ...formData, teacherId: e.target.value })}
              >
                <option value="">— Tanlanmagan —</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName} ({t.id})
                  </option>
                ))}
              </Select>
            </div>
          )}

          {formData.dbRole === 'student' && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">
                CRM O‘quvchi kartasiga bog‘lash
              </label>
              <Select
                value={formData.studentId}
                onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
              >
                <option value="">— Tanlanmagan —</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.groupName})
                  </option>
                ))}
              </Select>
            </div>
          )}

          {formData.dbRole === 'parent' && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">
                Farzandlarini biriktirish ({formData.studentIds.length} ta tanlandi)
              </label>
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] p-2.5">
                {students.map((s) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center gap-2 text-xs text-[#1F2937]"
                  >
                    <input
                      type="checkbox"
                      checked={formData.studentIds.includes(s.id)}
                      onChange={() => toggleParentStudent(s.id)}
                      className="h-3.5 w-3.5 accent-[#6F1028]"
                    />
                    <span>
                      {s.fullName} <span className="text-[#667085]">({s.groupName})</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 border-t border-[#E7E1D8] pt-4">
            <Button
              variant="secondary"
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              disabled={isSubmitting}
            >
              Bekor qilish
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Yaratilmoqda...' : 'Hisob yaratish'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* EDIT USER MODAL */}
      <Modal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Foydalanuvchini Tahrirlash"
        maxWidth="md"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#F5C6C2] bg-[#FDF2F2] p-3 text-xs text-[#C0392B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-[#1F2937]">F.I.O *</label>
            <Input
              required
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">Login *</label>
              <Input
                required
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">Telefon</label>
              <Input
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">Rol</label>
              <Select
                value={formData.dbRole}
                disabled={editingUser?.id === currentUser?.id}
                onChange={(e) =>
                  setFormData({ ...formData, dbRole: e.target.value as DbUserRole })
                }
              >
                {availableRoles.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#1F2937]">Filial</label>
              <Select
                value={formData.branchId}
                onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
              >
                <option value="">Barcha filiallar / Umumiy</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-[#E7E1D8] pt-4">
            <Button
              variant="secondary"
              type="button"
              onClick={() => setEditingUser(null)}
              disabled={isSubmitting}
            >
              Bekor qilish
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saqlanmoqda...' : 'O‘zgarishlarni saqlash'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* RESET PASSWORD MODAL */}
      <Modal
        isOpen={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        title="Parolni Yangilash / Tiklash"
        maxWidth="sm"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#F5C6C2] bg-[#FDF2F2] p-3 text-xs text-[#C0392B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <p className="text-xs leading-relaxed text-[#667085]">
            <strong className="text-[#1F2937]">{resetUser?.fullName}</strong> (@{resetUser?.username}) uchun yangi vaqtinchalik parol o‘rnating. Email talab qilinmaydi; keyingi kirishda foydalanuvchi o‘z parolini yangilashi so‘raladi.
          </p>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#1F2937]">
              Yangi vaqtinchalik parol (ixtiyoriy)
            </label>
            <Input
              type="text"
              placeholder="Bo‘sh qoldirilsa kuchli parol yaratiladi"
              value={customResetPassword}
              onChange={(e) => setCustomResetPassword(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-[#E7E1D8] pt-3">
            <Button
              variant="secondary"
              type="button"
              onClick={() => setResetUser(null)}
              disabled={isSubmitting}
            >
              Bekor qilish
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Yangilanmoqda...' : 'Parolni tiklash'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ONE-TIME CREDENTIAL REVEAL */}
      <Modal
        isOpen={Boolean(oneTimeCredentials)}
        onClose={() => setOneTimeCredentials(null)}
        title={
          oneTimeCredentials?.mode === 'created'
            ? 'Yangi Hisob Yaratildi'
            : 'Yangi Vaqtinchalik Parol'
        }
        maxWidth="sm"
      >
        {oneTimeCredentials && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#667085]">
              <strong className="text-[#1F2937]">{oneTimeCredentials.fullName}</strong> uchun kirish ma’lumotlari tayyor. Xavfsizlik uchun ushbu parol bazada ochiq saqlanmaydi va faqat hozir ko‘rsatiladi.
            </p>

            <div className="flex items-center justify-between rounded-xl border border-[#C89B3C]/35 bg-[#F7F0E2] p-4">
              <div className="space-y-1">
                <p className="text-xs text-[#667085]">
                  Login:{' '}
                  <strong className="font-mono text-[#1F2937]">
                    {oneTimeCredentials.username}
                  </strong>
                </p>
                <p className="text-xs text-[#667085]">
                  Parol:{' '}
                  <strong className="select-all font-mono text-sm text-[#6F1028]">
                    {oneTimeCredentials.password}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopyOneTime}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E7E1D8] bg-white px-3 py-2 text-xs font-bold text-[#1F2937] shadow-xs transition-all hover:border-[#6F1028]/30 hover:bg-[#F7E9ED] hover:text-[#6F1028]"
              >
                {isCopied ? (
                  <>
                    <Check className="h-4 w-4 text-[#16A36A]" />
                    <span className="text-[#16A36A]">Nusxalandi</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Nusxalash</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex justify-end border-t border-[#E7E1D8] pt-3">
              <Button variant="primary" onClick={() => setOneTimeCredentials(null)}>
                Saqlab oldim, yopish
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(blockingUser)}
        onClose={() => setBlockingUser(null)}
        onConfirm={() => void handleConfirmToggleStatus()}
        title={blockingUser?.isActive ? 'Hisobni bloklash' : 'Hisobni faollashtirish'}
        message={
          blockingUser?.isActive
            ? `"${blockingUser.fullName}" (@${blockingUser.username}) hisobini bloklaysizmi? Foydalanuvchi tizimga kira olmaydi.`
            : `"${blockingUser?.fullName}" hisobini qayta faollashtirasizmi?`
        }
        confirmLabel={blockingUser?.isActive ? 'Bloklash' : 'Faollashtirish'}
        variant={blockingUser?.isActive ? 'warning' : 'info'}
        isLoading={isSubmitting}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Foydalanuvchini o‘chirish"
        message={`Haqiqatan ham "${deletingUser?.fullName}" (@${deletingUser?.username}) hisobini tizimdan o‘chirmoqchimisiz?`}
        confirmLabel="O‘chirish"
        variant="danger"
        isLoading={isSubmitting}
      />
    </div>
  );
};
