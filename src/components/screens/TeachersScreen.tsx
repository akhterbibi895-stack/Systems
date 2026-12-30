import React, { useMemo, useState } from 'react';
import { Edit2, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { Teacher } from '../../types/school';
import { TODAY_DATE } from '../../utils/schoolData';
import { validatePakistaniPhone } from '../../utils/schoolRules';
import {
  Button,
  Card,
  FieldLabel,
  Input,
  Modal,
  ScreenHeader,
  SegmentedTabs,
  Select,
} from '../ui/Primitives';

export const TeachersScreen: React.FC = () => {
  const {
    db,
    t,
    currentUser,
    addTeacher,
    updateTeacher,
    deleteTeacher,
    addFemaleStaff,
    deleteFemaleStaff,
    requestConfirm,
  } = useSchool();

  const [tab, setTab] = useState<'teaching' | 'staff'>('teaching');
  const [search, setSearch] = useState('');
  const [viewing, setViewing] = useState<Teacher | null>(null);
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [teacherForm, setTeacherForm] = useState({
    name: '',
    email: '',
    phone: '',
    qualification: '',
    subject: '',
    assignedClassIds: [] as string[],
    joiningDate: TODAY_DATE,
  });
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    name: '',
    roleTitle: '',
    phone: '',
    shift: 'Morning',
    joiningDate: TODAY_DATE,
  });
  const [error, setError] = useState('');

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.teachers.filter(
      (tch) =>
        !q ||
        tch.name.toLowerCase().includes(q) ||
        tch.subject.toLowerCase().includes(q) ||
        tch.qualification.toLowerCase().includes(q)
    );
  }, [db.teachers, search]);

  const openAddTeacher = () => {
    setEditingTeacher(null);
    setError('');
    setTeacherForm({
      name: '',
      email: '',
      phone: '',
      qualification: '',
      subject: '',
      assignedClassIds: ['cls-1'],
      joiningDate: TODAY_DATE,
    });
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (tch: Teacher) => {
    setEditingTeacher(tch);
    setError('');
    setTeacherForm({
      name: tch.name,
      email: tch.email,
      phone: tch.phone,
      qualification: tch.qualification,
      subject: tch.subject,
      assignedClassIds: [...tch.assignedClassIds],
      joiningDate: tch.joiningDate,
    });
    setTeacherModalOpen(true);
  };

  const toggleClassId = (classId: string) => {
    setTeacherForm((prev) => ({
      ...prev,
      assignedClassIds: prev.assignedClassIds.includes(classId)
        ? prev.assignedClassIds.filter((id) => id !== classId)
        : [...prev.assignedClassIds, classId],
    }));
  };

  const handleSaveTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!teacherForm.name.trim() || !teacherForm.subject.trim()) {
      setError('Teacher name and subject are required.');
      return;
    }
    if (!validatePakistaniPhone(teacherForm.phone)) {
      setError('Please enter a valid Pakistani phone number.');
      return;
    }
    if (editingTeacher) {
      updateTeacher({ ...editingTeacher, ...teacherForm, gender: 'Female' });
    } else {
      const res = addTeacher(teacherForm);
      if (!res.ok) {
        setError(res.error || 'Could not add teacher.');
        return;
      }
    }
    setTeacherModalOpen(false);
  };

  const handleSaveStaff = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!staffForm.name.trim() || !staffForm.roleTitle.trim()) {
      setError('Name and role are required.');
      return;
    }
    const res = addFemaleStaff(staffForm);
    if (!res.ok) {
      setError(res.error || 'Could not add staff member.');
      return;
    }
    setStaffModalOpen(false);
    setStaffForm({ name: '', roleTitle: '', phone: '', shift: 'Morning', joiningDate: TODAY_DATE });
  };

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.teachers.title}
        subtitle={`${t.teachers.subtitle} (Female-Only Policy Enforced)`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedTabs
              activeId={tab}
              onChange={(id) => setTab(id as 'teaching' | 'staff')}
              tabs={[
                { id: 'teaching', label: t.teachers.teachingTab, count: db.teachers.length },
                { id: 'staff', label: t.teachers.staffTab, count: db.femaleStaff.length },
              ]}
            />
            {currentUser.role === 'admin' && (
              <Button
                variant="primary"
                onClick={tab === 'teaching' ? openAddTeacher : () => { setError(''); setStaffModalOpen(true); }}
              >
                <Plus className="w-4 h-4" />
                {tab === 'teaching' ? t.teachers.addTeacher : t.teachers.addStaff}
              </Button>
            )}
          </div>
        }
      />

      {tab === 'teaching' ? (
        <>
          <Card className="p-4">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 absolute top-3 start-3 text-[var(--text-muted)]" />
              <Input
                aria-label="Search teachers"
                className="ps-9"
                placeholder="Search female teachers by name, subject, or qualification..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredTeachers.map((tch) => (
              <Card key={tch.id} className="p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-bold text-sm flex items-center justify-center shrink-0">
                    {tch.name.replace(/Mrs\.|Miss/g, '').trim().slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-[var(--text-primary)] truncate">{tch.name}</h3>
                    <div className="text-xs text-[var(--accent)] font-medium">{tch.subject}</div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{tch.qualification}</div>
                  </div>
                </div>
                <div className="text-xs text-[var(--text-secondary)] space-y-1 border-t theme-border pt-2.5">
                  <div className="truncate font-mono-num">{tch.phone} · Joined {tch.joiningDate}</div>
                  <div className="truncate">
                    Classes:{' '}
                    {tch.assignedClassIds
                      .map((id) => db.classes.find((c) => c.id === id)?.name ?? id)
                      .join(', ') || 'Unassigned'}
                  </div>
                </div>
                <div className="flex items-center justify-end gap-1 pt-1">
                  <Button size="sm" variant="ghost" onClick={() => setViewing(tch)}>
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </Button>
                  {currentUser.role === 'admin' && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => openEditTeacher(tch)}>
                        <Edit2 className="w-3.5 h-3.5" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${tch.name}`}
                        onClick={() =>
                          requestConfirm({
                            title: 'Delete Teacher Record',
                            message: `Remove ${tch.name} from faculty records?`,
                            confirmLabel: 'Delete',
                            danger: true,
                            onConfirm: () => deleteTeacher(tch.id),
                          })
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                  <th className="py-3 px-4 text-start font-medium">Name (Female)</th>
                  <th className="py-3 px-4 text-start font-medium">Role</th>
                  <th className="py-3 px-4 text-start font-medium">Phone</th>
                  <th className="py-3 px-4 text-start font-medium">Shift</th>
                  <th className="py-3 px-4 text-start font-medium">Joining Date</th>
                  <th className="py-3 px-4 text-end font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {db.femaleStaff.map((stf) => (
                  <tr key={stf.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="py-3 px-4 font-medium text-[var(--text-primary)]">{stf.name}</td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">{stf.roleTitle}</td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[var(--text-secondary)]">{stf.phone}</td>
                    <td className="py-3 px-4 text-xs text-[var(--text-secondary)]">{stf.shift}</td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[var(--text-muted)]">{stf.joiningDate}</td>
                    <td className="py-3 px-4 text-end">
                      {currentUser.role === 'admin' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            requestConfirm({
                              title: 'Remove Staff Member',
                              message: `Remove ${stf.name}?`,
                              danger: true,
                              confirmLabel: 'Remove',
                              onConfirm: () => deleteFemaleStaff(stf.id),
                            })
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* View Teacher Modal */}
      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title="Faculty Profile">
        {viewing && (
          <div className="space-y-3 text-sm">
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">{viewing.name}</h3>
            <p className="text-xs text-[var(--text-muted)]">Gender: Female · Primary Subject: {viewing.subject}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {[
                ['Qualification', viewing.qualification],
                ['Email', viewing.email],
                ['Phone', viewing.phone],
                ['Joining Date', viewing.joiningDate],
              ].map(([k, v]) => (
                <div key={k} className="p-3 rounded-lg theme-subtle">
                  <div className="text-[11px] text-[var(--text-muted)]">{k}</div>
                  <div className="font-medium text-[var(--text-primary)] break-all">{v}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Add/Edit Teacher Modal */}
      <Modal
        open={teacherModalOpen}
        onClose={() => setTeacherModalOpen(false)}
        title={editingTeacher ? 'Edit Female Teacher' : 'Add Female Teacher'}
      >
        <form onSubmit={handleSaveTeacher} className="space-y-4">
          {error && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Teacher Name" required />
              <Input value={teacherForm.name} onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })} required />
            </div>
            <div>
              <FieldLabel label="Gender (Fixed)" />
              <Input value="Female" readOnly disabled className="opacity-70" />
            </div>
            <div>
              <FieldLabel label="Email" required />
              <Input type="email" value={teacherForm.email} onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })} required />
            </div>
            <div>
              <FieldLabel label="Phone" required />
              <Input value={teacherForm.phone} onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })} required />
            </div>
            <div>
              <FieldLabel label="Qualification" required />
              <Input value={teacherForm.qualification} onChange={(e) => setTeacherForm({ ...teacherForm, qualification: e.target.value })} required />
            </div>
            <div>
              <FieldLabel label="Subject" required />
              <Input value={teacherForm.subject} onChange={(e) => setTeacherForm({ ...teacherForm, subject: e.target.value })} required />
            </div>
            <div>
              <FieldLabel label="Joining Date" />
              <Input type="date" value={teacherForm.joiningDate} onChange={(e) => setTeacherForm({ ...teacherForm, joiningDate: e.target.value })} />
            </div>
          </div>
          <div>
            <FieldLabel label="Assigned Classes" />
            <div className="flex flex-wrap gap-1.5">
              {db.classes.map((c) => {
                const active = teacherForm.assignedClassIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleClassId(c.id)}
                    className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                      active
                        ? 'theme-accent-btn border-transparent'
                        : 'border-[var(--border-color)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setTeacherModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Teacher</Button>
          </div>
        </form>
      </Modal>

      {/* Add Non-Teaching Female Staff Modal */}
      <Modal open={staffModalOpen} onClose={() => setStaffModalOpen(false)} title="Add Non-Teaching Female Staff" maxWidthClass="max-w-md">
        <form onSubmit={handleSaveStaff} className="space-y-4">
          {error && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">{error}</div>}
          <div>
            <FieldLabel label="Full Name" required />
            <Input value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} required />
          </div>
          <div>
            <FieldLabel label="Gender (Fixed)" />
            <Input value="Female" readOnly disabled className="opacity-70" />
          </div>
          <div>
            <FieldLabel label="Role / Designation" required />
            <Input value={staffForm.roleTitle} onChange={(e) => setStaffForm({ ...staffForm, roleTitle: e.target.value })} placeholder="e.g. Clerk, Lab Attendant" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Phone" required />
              <Input value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} required />
            </div>
            <div>
              <FieldLabel label="Shift" />
              <Select value={staffForm.shift} onChange={(e) => setStaffForm({ ...staffForm, shift: e.target.value })}>
                <option value="Morning">Morning</option>
                <option value="Afternoon">Afternoon</option>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setStaffModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Staff</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
