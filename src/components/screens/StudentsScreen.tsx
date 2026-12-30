import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Edit2, Eye, Search, Trash2, UserPlus } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { Student } from '../../types/school';
import { buildCsv } from '../../utils/schoolRules';
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  ScreenHeader,
  Select,
  triggerCsvDownload,
} from '../ui/Primitives';

const PAGE_SIZE = 15;

export const StudentsScreen: React.FC = () => {
  const {
    db,
    language,
    t,
    currentUser,
    studentClassFilter,
    setStudentClassFilter,
    setActiveScreen,
    updateStudent,
    deleteStudent,
    requestConfirm,
  } = useSchool();

  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<Student | null>(null);
  const [editing, setEditing] = useState<Student | null>(null);
  const [editError, setEditError] = useState('');

  const scopedStudents = useMemo(() => {
    if (currentUser.role === 'teacher' && currentUser.assignedClassIds?.length) {
      return db.students.filter((s) => currentUser.assignedClassIds!.includes(s.classId));
    }
    if ((currentUser.role === 'student' || currentUser.role === 'parent') && currentUser.linkedStudentIds?.length) {
      return db.students.filter((s) => currentUser.linkedStudentIds!.includes(s.id));
    }
    return db.students;
  }, [db.students, currentUser]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedStudents.filter((s) => {
      if (studentClassFilter !== 'all' && s.classId !== studentClassFilter) return false;
      if (sectionFilter !== 'all' && s.section !== sectionFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.guardianName.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q) ||
        s.rollNo.toLowerCase().includes(q) ||
        s.parentContact.includes(q)
      );
    });
  }, [scopedStudents, studentClassFilter, sectionFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleExport = () => {
    const csv = buildCsv(
      ['Admission No', 'Roll No', 'Student Name', 'Guardian', 'Gender', 'DOB', 'Class', 'Section', 'Contact', 'Address', 'Admission Date'],
      filtered.map((s) => [
        s.admissionNo,
        s.rollNo,
        s.name,
        s.guardianName,
        s.gender,
        s.dateOfBirth,
        db.classes.find((c) => c.id === s.classId)?.name ?? s.classId,
        s.section,
        s.parentContact,
        s.address,
        s.admissionDate,
      ])
    );
    triggerCsvDownload('gghs-okhli-mohla-students.csv', csv);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() || !editing.guardianName.trim()) {
      setEditError('Student name and guardian name are required.');
      return;
    }
    const res = updateStudent(editing);
    if (!res.ok) {
      setEditError(res.error || 'Could not update student.');
      return;
    }
    setEditing(null);
    setEditError('');
  };

  const getClassName = (id: string) => {
    const c = db.classes.find((x) => x.id === id);
    return c ? (language === 'ur' ? c.nameUr : c.name) : id;
  };

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.students.title}
        subtitle={`${t.students.subtitle} (${filtered.length} shown · Girls-Only)`}
        actions={
          <>
            <Button onClick={handleExport}>
              <Download className="w-4 h-4" />
              {t.exportCsv}
            </Button>
            <Button variant="primary" onClick={() => setActiveScreen('admissions')}>
              <UserPlus className="w-4 h-4" />
              {t.students.addViaAdmission}
            </Button>
          </>
        }
      />

      {/* Search & Filters */}
      <Card className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 absolute top-3 start-3 text-[var(--text-muted)]" />
          <Input
            aria-label="Search students"
            className="ps-9"
            placeholder="Search by name, guardian, admission no, roll no, or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          aria-label="Filter by class"
          value={studentClassFilter}
          onChange={(e) => {
            setStudentClassFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">{t.allClasses}</option>
          {db.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {language === 'ur' ? c.nameUr : c.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by section"
          value={sectionFilter}
          onChange={(e) => {
            setSectionFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">{t.allSections}</option>
          <option value="A">Section A</option>
          <option value="B">Section B</option>
          <option value="C">Section C</option>
        </Select>
      </Card>

      {pageRows.length === 0 ? (
        <EmptyState
          title={t.students.empty}
          description="Try clearing the search query or selecting All Classes."
          action={
            <Button
              onClick={() => {
                setSearch('');
                setStudentClassFilter('all');
                setSectionFilter('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                  <th className="py-3 px-4 text-start font-medium">Admission / Roll</th>
                  <th className="py-3 px-4 text-start font-medium">Student Name</th>
                  <th className="py-3 px-4 text-start font-medium">Guardian</th>
                  <th className="py-3 px-4 text-start font-medium">Class / Sec</th>
                  <th className="py-3 px-4 text-start font-medium">Contact</th>
                  <th className="py-3 px-4 text-end font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {pageRows.map((stu) => (
                  <tr key={stu.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                    <td className="py-3 px-4 font-mono-num text-xs whitespace-nowrap">
                      <div className="font-semibold text-[var(--text-primary)]">{stu.admissionNo}</div>
                      <div className="text-[var(--text-muted)]">Roll: {stu.rollNo}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {stu.photoDataUrl ? (
                          <img
                            src={stu.photoDataUrl}
                            alt={stu.name}
                            className="w-8 h-8 rounded-full object-cover border theme-border shrink-0"
                          />
                        ) : (
                          <span className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-bold flex items-center justify-center shrink-0">
                            {stu.name.slice(0, 1)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--text-primary)] truncate">{stu.name}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">Female · DOB {stu.dateOfBirth}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">{stu.guardianName}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-[var(--text-primary)] font-medium">{getClassName(stu.classId)}</span>
                      <span className="text-[var(--text-muted)]"> · {stu.section}</span>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {stu.parentContact}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`View profile for ${stu.name}`}
                          onClick={() => setViewing(stu)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {currentUser.role !== 'student' && currentUser.role !== 'parent' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Edit ${stu.name}`}
                            onClick={() => {
                              setEditing({ ...stu });
                              setEditError('');
                            }}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        {currentUser.role === 'admin' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Delete ${stu.name}`}
                            onClick={() =>
                              requestConfirm({
                                title: 'Delete Student Record',
                                message: `Remove ${stu.name} (${stu.admissionNo}) and associated invoices/attendance?`,
                                confirmLabel: 'Delete Student',
                                danger: true,
                                onConfirm: () => deleteStudent(stu.id),
                              })
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-4 py-3 border-t theme-border flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span className="font-mono-num">
              Page {safePage} of {totalPages} · Showing {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </Button>
              <Button
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* View Profile Modal */}
      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title="Student Profile">
        {viewing && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 pb-4 border-b theme-border">
              <div className="w-16 h-16 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xl font-bold flex items-center justify-center shrink-0 overflow-hidden">
                {viewing.photoDataUrl ? (
                  <img src={viewing.photoDataUrl} alt={viewing.name} className="w-full h-full object-cover" />
                ) : (
                  viewing.name.slice(0, 1)
                )}
              </div>
              <div>
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">{viewing.name}</h3>
                <p className="text-xs text-[var(--text-secondary)] font-mono-num">
                  {viewing.admissionNo} · Roll {viewing.rollNo} · {getClassName(viewing.classId)} ({viewing.section})
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">Gender: Female (Girls-Only School)</p>
              </div>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {[
                ['Father / Guardian', viewing.guardianName],
                ['Date of Birth', viewing.dateOfBirth],
                ['Admission Date', viewing.admissionDate],
                ['Parent Contact', viewing.parentContact],
                ['WhatsApp', viewing.whatsapp || '—'],
                ['B-Form / CRC', viewing.bFormNo || '—'],
                ['Address', viewing.address],
                ['Monthly Fee', `PKR ${db.settings.monthlyFee}`],
              ].map(([label, val]) => (
                <div key={label} className="p-3 rounded-lg theme-subtle">
                  <dt className="text-[11px] text-[var(--text-muted)]">{label}</dt>
                  <dd className="font-medium text-[var(--text-primary)] mt-0.5">{val}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </Modal>

      {/* Edit Student Modal */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Student Record">
        {editing && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            {editError && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">
                {editError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel label="Student Name" required />
                <Input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  required
                />
              </div>
              <div>
                <FieldLabel label="Father / Guardian Name" required />
                <Input
                  value={editing.guardianName}
                  onChange={(e) => setEditing({ ...editing, guardianName: e.target.value })}
                  required
                />
              </div>
              <div>
                <FieldLabel label="Gender (Fixed)" />
                <Input value="Female" disabled readOnly className="opacity-70" />
              </div>
              <div>
                <FieldLabel label="Date of Birth" />
                <Input
                  type="date"
                  value={editing.dateOfBirth}
                  onChange={(e) => setEditing({ ...editing, dateOfBirth: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel label="Class" />
                <Select
                  value={editing.classId}
                  onChange={(e) => setEditing({ ...editing, classId: e.target.value })}
                >
                  {db.classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel label="Section" />
                <Input
                  value={editing.section}
                  onChange={(e) => setEditing({ ...editing, section: e.target.value.toUpperCase().slice(0, 2) })}
                />
              </div>
              <div>
                <FieldLabel label="Parent Contact" />
                <Input
                  value={editing.parentContact}
                  onChange={(e) => setEditing({ ...editing, parentContact: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel label="Admission Date" />
                <Input
                  type="date"
                  value={editing.admissionDate}
                  onChange={(e) => setEditing({ ...editing, admissionDate: e.target.value })}
                />
              </div>
            </div>
            <div>
              <FieldLabel label="Address" />
              <Input
                value={editing.address}
                onChange={(e) => setEditing({ ...editing, address: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" variant="primary">Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
