import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Edit2,
  Eye,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { Student, WeeklyProgressRecord } from '../../types/school';
import { TODAY_DATE } from '../../utils/schoolData';
import {
  buildCsv,
  generateAdmissionNumber,
  generateRollNumber,
  validateEmail,
  validatePakistaniPhone,
  validateWeeklyProgress,
} from '../../utils/schoolRules';
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  ScreenHeader,
  SegmentedTabs,
  Select,
  Textarea,
  triggerCsvDownload,
} from '../ui/Primitives';

const PAGE_SIZE = 15;

function getDefaultWeekDates(): { start: string; end: string } {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const saturday = new Date(monday);
  saturday.setDate(monday.getDate() + 5);
  return {
    start: monday.toISOString().slice(0, 10),
    end: saturday.toISOString().slice(0, 10),
  };
}

export const StudentsScreen: React.FC = () => {
  const {
    db,
    language,
    t,
    currentUser,
    supabaseLoading,
    studentClassFilter,
    setStudentClassFilter,
    setActiveScreen,
    addStudent,
    updateStudent,
    deleteStudent,
    saveWeeklyProgress,
    deleteWeeklyProgress,
    requestConfirm,
  } = useSchool();

  const [tab, setTab] = useState<'directory' | 'progress'>('directory');
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<Student | null>(null);
  const [editing, setEditing] = useState<Student | null>(null);
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Add Student Modal
  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState('');
  const [addSaving, setAddSaving] = useState(false);
  const [newStudent, setNewStudent] = useState({
    name: '',
    guardianName: '',
    dateOfBirth: '',
    classId: 'cls-1',
    section: 'A',
    parentContact: '',
    parentEmail: '',
    whatsapp: '',
    address: '',
    admissionDate: TODAY_DATE,
    bFormNo: '',
  });

  // Weekly Progress state (inside Students tab)
  const defaultWeek = useMemo(() => getDefaultWeekDates(), []);
  const [wpFilterStudent, setWpFilterStudent] = useState('all');
  const [wpStudentId, setWpStudentId] = useState('');
  const [wpWeekStart, setWpWeekStart] = useState(defaultWeek.start);
  const [wpWeekEnd, setWpWeekEnd] = useState(defaultWeek.end);
  const [wpAttendanceScore, setWpAttendanceScore] = useState('');
  const [wpAcademicScore, setWpAcademicScore] = useState('');
  const [wpBehaviorNote, setWpBehaviorNote] = useState('');
  const [wpTeacherRemarks, setWpTeacherRemarks] = useState('');
  const [wpError, setWpError] = useState('');
  const [wpSaving, setWpSaving] = useState(false);

  const scopedStudents = useMemo(() => {
    if (!currentUser.isDemo) return db.students;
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
        s.parentContact.includes(q) ||
        (s.parentEmail || '').toLowerCase().includes(q)
      );
    });
  }, [scopedStudents, studentClassFilter, sectionFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredProgress = useMemo(() => {
    return db.weeklyProgress.filter((w) => {
      if (wpFilterStudent !== 'all' && w.studentId !== wpFilterStudent) return false;
      return true;
    });
  }, [db.weeklyProgress, wpFilterStudent]);

  const canManageProgress =
    !currentUser.isDemo && (currentUser.role === 'admin' || currentUser.role === 'teacher');

  const handleExport = () => {
    const csv = buildCsv(
      [
        'Admission No',
        'Roll No',
        'Student Name',
        'Guardian',
        'Gender',
        'DOB',
        'Class',
        'Section',
        'Contact',
        'Parent Email',
        'Address',
        'Admission Date',
      ],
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
        s.parentEmail ?? '',
        s.address,
        s.admissionDate,
      ])
    );
    triggerCsvDownload('gghs-okhli-mohla-students.csv', csv);
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    if (!newStudent.name.trim() || !newStudent.guardianName.trim() || !newStudent.dateOfBirth || !newStudent.address.trim()) {
      setAddError('Please fill in all required student and guardian fields.');
      return;
    }
    if (!validatePakistaniPhone(newStudent.parentContact)) {
      setAddError('Please enter a valid Pakistani contact number (e.g. 0302-3456782).');
      return;
    }
    if (newStudent.parentEmail.trim() && !validateEmail(newStudent.parentEmail)) {
      setAddError('Please enter a valid parent email address.');
      return;
    }
    setAddSaving(true);
    try {
      const admissionNo = generateAdmissionNumber(db.students);
      const rollNo = generateRollNumber(db.students, newStudent.classId, newStudent.section);
      const res = await addStudent({
        admissionNo,
        rollNo,
        name: newStudent.name.trim(),
        guardianName: newStudent.guardianName.trim(),
        dateOfBirth: newStudent.dateOfBirth,
        classId: newStudent.classId,
        section: newStudent.section.toUpperCase().slice(0, 2) || 'A',
        parentContact: newStudent.parentContact.trim(),
        parentEmail: newStudent.parentEmail.trim().toLowerCase() || undefined,
        whatsapp: newStudent.whatsapp.trim() || undefined,
        address: newStudent.address.trim(),
        admissionDate: newStudent.admissionDate,
        bFormNo: newStudent.bFormNo.trim() || undefined,
        isDemo: false,
      });
      if (!res.ok) {
        setAddError(res.error || 'Failed to save student.');
        return;
      }
      setAddOpen(false);
      setNewStudent({
        name: '',
        guardianName: '',
        dateOfBirth: '',
        classId: 'cls-1',
        section: 'A',
        parentContact: '',
        parentEmail: '',
        whatsapp: '',
        address: '',
        admissionDate: TODAY_DATE,
        bFormNo: '',
      });
    } finally {
      setAddSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditError('');
    if (!editing.name.trim() || !editing.guardianName.trim()) {
      setEditError('Student name and guardian name are required.');
      return;
    }
    if (editing.parentEmail && !validateEmail(editing.parentEmail)) {
      setEditError('Please enter a valid parent email address.');
      return;
    }
    setEditSaving(true);
    try {
      const res = await updateStudent(editing);
      if (!res.ok) {
        setEditError(res.error || 'Could not update student.');
        return;
      }
      setEditing(null);
      setEditError('');
    } finally {
      setEditSaving(false);
    }
  };

  const handleSaveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    setWpError('');
    const selectedStudent = db.students.find((s) => s.id === wpStudentId);
    if (!selectedStudent) {
      setWpError('Please select a student.');
      return;
    }
    const attendanceScore = wpAttendanceScore.trim() === '' ? undefined : Number(wpAttendanceScore);
    const academicScore = wpAcademicScore.trim() === '' ? undefined : Number(wpAcademicScore);
    const validationErr = validateWeeklyProgress({
      studentId: wpStudentId,
      weekStart: wpWeekStart,
      weekEnd: wpWeekEnd,
      attendanceScore,
      academicScore,
    });
    if (validationErr) {
      setWpError(validationErr);
      return;
    }
    setWpSaving(true);
    try {
      const res = await saveWeeklyProgress({
        studentId: selectedStudent.id,
        classId: selectedStudent.classId,
        weekStart: wpWeekStart,
        weekEnd: wpWeekEnd,
        attendanceScore,
        academicScore,
        behaviorNote: wpBehaviorNote.trim() || undefined,
        teacherRemarks: wpTeacherRemarks.trim() || undefined,
      });
      if (!res.ok) {
        setWpError(res.error || 'Failed to save weekly progress.');
        return;
      }
      setWpAttendanceScore('');
      setWpAcademicScore('');
      setWpBehaviorNote('');
      setWpTeacherRemarks('');
    } finally {
      setWpSaving(false);
    }
  };

  const loadProgressIntoForm = (rec: WeeklyProgressRecord) => {
    setWpStudentId(rec.studentId);
    setWpWeekStart(rec.weekStart);
    setWpWeekEnd(rec.weekEnd);
    setWpAttendanceScore(rec.attendanceScore !== undefined ? String(rec.attendanceScore) : '');
    setWpAcademicScore(rec.academicScore !== undefined ? String(rec.academicScore) : '');
    setWpBehaviorNote(rec.behaviorNote || '');
    setWpTeacherRemarks(rec.teacherRemarks || '');
    setWpError('');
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
            {!currentUser.isDemo && currentUser.role === 'admin' && (
              <Button variant="primary" onClick={() => { setAddError(''); setAddOpen(true); }}>
                <Plus className="w-4 h-4" />
                Add Student
              </Button>
            )}
            <Button variant={currentUser.isDemo ? 'primary' : 'secondary'} onClick={() => setActiveScreen('admissions')}>
              <UserPlus className="w-4 h-4" />
              {t.students.addViaAdmission}
            </Button>
          </>
        }
      />

      <SegmentedTabs
        activeId={tab}
        onChange={(id) => setTab(id as 'directory' | 'progress')}
        tabs={[
          { id: 'directory', label: 'Directory', count: scopedStudents.length },
          { id: 'progress', label: 'Weekly Progress', count: db.weeklyProgress.length },
        ]}
      />

      {supabaseLoading && (
        <div className="p-3 rounded-lg theme-subtle text-xs text-[var(--text-secondary)] flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading live records from Supabase...
        </div>
      )}

      {tab === 'directory' ? (
        <>
          {/* Search & Filters */}
          <Card className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 absolute top-3 start-3 text-[var(--text-muted)]" />
              <Input
                aria-label="Search students"
                className="ps-9"
                placeholder="Search by name, guardian, email, admission no, roll no, or phone..."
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
              description={
                !currentUser.isDemo && db.students.length === 0
                  ? 'No students saved in Supabase yet. Add a student or approve an admission application.'
                  : 'Try clearing the search query or selecting All Classes.'
              }
              action={
                !currentUser.isDemo && currentUser.role === 'admin' && db.students.length === 0 ? (
                  <Button variant="primary" onClick={() => setAddOpen(true)}>
                    <Plus className="w-4 h-4" />
                    Add Student
                  </Button>
                ) : (
                  <Button
                    onClick={() => {
                      setSearch('');
                      setStudentClassFilter('all');
                      setSectionFilter('all');
                    }}
                  >
                    Reset Filters
                  </Button>
                )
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
                      <th className="py-3 px-4 text-start font-medium">Contact / Email</th>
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
                        <td className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          <div className="font-mono-num">{stu.parentContact}</div>
                          {stu.parentEmail && (
                            <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[190px]">{stu.parentEmail}</div>
                          )}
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
                                    onConfirm: async () => {
                                      await deleteStudent(stu.id);
                                    },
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
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Weekly Progress Form */}
          <Card className="p-5 h-fit space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Record Weekly Progress</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {canManageProgress
                  ? 'Saved directly to Supabase (weekly_progress table).'
                  : 'Sign in as an authorized Admin or Teacher to save weekly progress.'}
              </p>
            </div>
            {wpError && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">
                {wpError}
              </div>
            )}
            <form onSubmit={handleSaveProgress} className="space-y-3">
              <div>
                <FieldLabel label="Student" htmlFor="wp-student" required />
                <Select
                  id="wp-student"
                  value={wpStudentId}
                  onChange={(e) => setWpStudentId(e.target.value)}
                  required
                >
                  <option value="">Select student...</option>
                  {db.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.rollNo} · {getClassName(s.classId)})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <FieldLabel label="Week Start" htmlFor="wp-start" required />
                  <Input
                    id="wp-start"
                    type="date"
                    value={wpWeekStart}
                    onChange={(e) => setWpWeekStart(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <FieldLabel label="Week End" htmlFor="wp-end" required />
                  <Input
                    id="wp-end"
                    type="date"
                    value={wpWeekEnd}
                    onChange={(e) => setWpWeekEnd(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <FieldLabel label="Attendance % (0–100)" htmlFor="wp-att" />
                  <Input
                    id="wp-att"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={wpAttendanceScore}
                    onChange={(e) => setWpAttendanceScore(e.target.value)}
                    placeholder="e.g. 95"
                  />
                </div>
                <div>
                  <FieldLabel label="Academic % (0–100)" htmlFor="wp-acad" />
                  <Input
                    id="wp-acad"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={wpAcademicScore}
                    onChange={(e) => setWpAcademicScore(e.target.value)}
                    placeholder="e.g. 88"
                  />
                </div>
              </div>
              <div>
                <FieldLabel label="Behavior / Participation" htmlFor="wp-behavior" />
                <Input
                  id="wp-behavior"
                  value={wpBehaviorNote}
                  onChange={(e) => setWpBehaviorNote(e.target.value)}
                  placeholder="e.g. Attentive, helpful in class"
                />
              </div>
              <div>
                <FieldLabel label="Teacher Remarks" htmlFor="wp-remarks" />
                <Textarea
                  id="wp-remarks"
                  rows={3}
                  value={wpTeacherRemarks}
                  onChange={(e) => setWpTeacherRemarks(e.target.value)}
                  placeholder="Summary of student's weekly progress..."
                />
              </div>
              <Button type="submit" variant="primary" className="w-full" disabled={wpSaving}>
                {wpSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{wpSaving ? 'Saving...' : 'Save Weekly Progress'}</span>
              </Button>
            </form>
          </Card>

          {/* Weekly Progress Records */}
          <div className="lg:col-span-2 space-y-4">
            <Card className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Saved Progress Reports ({filteredProgress.length})
              </div>
              <Select
                aria-label="Filter weekly progress by student"
                className="sm:max-w-[260px]"
                value={wpFilterStudent}
                onChange={(e) => setWpFilterStudent(e.target.value)}
              >
                <option value="all">All Students</option>
                {db.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.rollNo})
                  </option>
                ))}
              </Select>
            </Card>

            {filteredProgress.length === 0 ? (
              <EmptyState
                title="No weekly progress records yet"
                description={
                  currentUser.isDemo
                    ? 'Sign in with your Supabase account to load and save weekly student progress reports.'
                    : 'Use the form to record a student’s first weekly progress summary.'
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredProgress.map((rec) => {
                  const stu = db.students.find((s) => s.id === rec.studentId);
                  return (
                    <Card key={rec.id} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-[var(--text-primary)]">
                            {stu?.name ?? rec.studentId}{' '}
                            <span className="text-xs font-normal text-[var(--text-muted)]">
                              · {getClassName(rec.classId)}
                            </span>
                          </div>
                          <div className="text-xs font-mono-num text-[var(--text-secondary)]">
                            Week: {rec.weekStart} to {rec.weekEnd}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {rec.attendanceScore !== undefined && (
                            <span className="px-2 py-0.5 rounded-md text-xs font-mono-num bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Att: {rec.attendanceScore}%
                            </span>
                          )}
                          {rec.academicScore !== undefined && (
                            <span className="px-2 py-0.5 rounded-md text-xs font-mono-num bg-blue-50 text-blue-700 border border-blue-200">
                              Acad: {rec.academicScore}%
                            </span>
                          )}
                          {canManageProgress && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Edit weekly progress"
                                onClick={() => loadProgressIntoForm(rec)}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Delete weekly progress"
                                onClick={() =>
                                  requestConfirm({
                                    title: 'Delete Weekly Progress',
                                    message: `Delete the weekly report for ${stu?.name ?? 'student'} (${rec.weekStart})?`,
                                    confirmLabel: 'Delete',
                                    danger: true,
                                    onConfirm: async () => {
                                      await deleteWeeklyProgress(rec.id);
                                    },
                                  })
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                      {rec.behaviorNote && (
                        <div className="text-xs text-[var(--text-secondary)]">
                          <strong>Behavior:</strong> {rec.behaviorNote}
                        </div>
                      )}
                      {rec.teacherRemarks && (
                        <div className="text-xs text-[var(--text-primary)] p-2.5 rounded-lg theme-subtle">
                          {rec.teacherRemarks}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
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
                ['Parent Email', viewing.parentEmail || '—'],
                ['WhatsApp', viewing.whatsapp || '—'],
                ['B-Form / CRC', viewing.bFormNo || '—'],
                ['Address', viewing.address],
                ['Monthly Fee', `PKR ${db.settings.monthlyFee}`],
              ].map(([label, val]) => (
                <div key={label} className="p-3 rounded-lg theme-subtle">
                  <dt className="text-[11px] text-[var(--text-muted)]">{label}</dt>
                  <dd className="font-medium text-[var(--text-primary)] mt-0.5 break-all">{val}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </Modal>

      {/* Add Student Modal (Supabase) */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Student (Supabase)">
        <form onSubmit={handleCreateStudent} className="space-y-4">
          {addError && (
            <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">
              {addError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Student Name" required />
              <Input
                value={newStudent.name}
                onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                placeholder="e.g. Ayesha Noor"
                required
              />
            </div>
            <div>
              <FieldLabel label="Father / Guardian Name" required />
              <Input
                value={newStudent.guardianName}
                onChange={(e) => setNewStudent({ ...newStudent, guardianName: e.target.value })}
                placeholder="e.g. Muhammad Tariq"
                required
              />
            </div>
            <div>
              <FieldLabel label="Gender (Fixed)" />
              <Input value="Female" disabled readOnly className="opacity-70" />
            </div>
            <div>
              <FieldLabel label="Date of Birth" required />
              <Input
                type="date"
                value={newStudent.dateOfBirth}
                onChange={(e) => setNewStudent({ ...newStudent, dateOfBirth: e.target.value })}
                required
              />
            </div>
            <div>
              <FieldLabel label="Class" required />
              <Select
                value={newStudent.classId}
                onChange={(e) => setNewStudent({ ...newStudent, classId: e.target.value })}
              >
                {db.classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel label="Section" required />
              <Input
                value={newStudent.section}
                onChange={(e) => setNewStudent({ ...newStudent, section: e.target.value.toUpperCase().slice(0, 2) })}
                required
              />
            </div>
            <div>
              <FieldLabel label="Parent Contact" required />
              <Input
                value={newStudent.parentContact}
                onChange={(e) => setNewStudent({ ...newStudent, parentContact: e.target.value })}
                placeholder="0302-3456782"
                required
              />
            </div>
            <div>
              <FieldLabel label="Parent Email" />
              <Input
                type="email"
                value={newStudent.parentEmail}
                onChange={(e) => setNewStudent({ ...newStudent, parentEmail: e.target.value })}
                placeholder="parent@example.com"
              />
            </div>
            <div>
              <FieldLabel label="WhatsApp (Optional)" />
              <Input
                value={newStudent.whatsapp}
                onChange={(e) => setNewStudent({ ...newStudent, whatsapp: e.target.value })}
                placeholder="0302-3456782"
              />
            </div>
            <div>
              <FieldLabel label="Admission Date" />
              <Input
                type="date"
                value={newStudent.admissionDate}
                onChange={(e) => setNewStudent({ ...newStudent, admissionDate: e.target.value })}
              />
            </div>
          </div>
          <div>
            <FieldLabel label="Address" required />
            <Input
              value={newStudent.address}
              onChange={(e) => setNewStudent({ ...newStudent, address: e.target.value })}
              placeholder="Street, Mohalla, City"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={addSaving}>
              {addSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{addSaving ? 'Saving...' : 'Save Student'}</span>
            </Button>
          </div>
        </form>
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
                <FieldLabel label="Parent Email" />
                <Input
                  type="email"
                  value={editing.parentEmail || ''}
                  onChange={(e) => setEditing({ ...editing, parentEmail: e.target.value })}
                  placeholder="parent@example.com"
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
              <Button type="submit" variant="primary" disabled={editSaving}>
                {editSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{editSaving ? 'Saving...' : 'Save Changes'}</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
