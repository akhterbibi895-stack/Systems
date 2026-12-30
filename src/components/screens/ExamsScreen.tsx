import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Printer, Save } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { TODAY_DATE } from '../../utils/schoolData';
import { calculateGrade, validateMarks } from '../../utils/schoolRules';
import { resolveAssetUrl } from '../../utils/assetUrl';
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

export const ExamsScreen: React.FC = () => {
  const { db, t, currentUser, addExam, saveExamMarksBatch, updateSettings } = useSchool();
  const [tab, setTab] = useState<'exams' | 'schedule' | 'marks' | 'results' | 'cards'>('exams');
  const [selectedExamId, setSelectedExamId] = useState(db.exams[0]?.id ?? '');
  const [selectedStudentId, setSelectedStudentId] = useState('stu-0371');

  const [examModalOpen, setExamModalOpen] = useState(false);
  const [newExam, setNewExam] = useState({
    title: '',
    term: 'Spring 2027',
    classId: 'cls-10',
    subject: 'Mathematics',
    examDate: '2027-01-25',
    totalMarks: '100',
    passingMarks: '40',
  });

  const activeExam = db.exams.find((e) => e.id === selectedExamId) ?? db.exams[0];
  const examStudents = useMemo(
    () => (activeExam ? db.students.filter((s) => s.classId === activeExam.classId) : []),
    [db.students, activeExam]
  );

  const [marksDraft, setMarksDraft] = useState<Record<string, string>>({});
  const [marksError, setMarksError] = useState('');

  useEffect(() => {
    if (!activeExam) return;
    const next: Record<string, string> = {};
    for (const s of examStudents) {
      const m = db.marks.find((x) => x.examId === activeExam.id && x.studentId === s.id);
      next[s.id] = m !== undefined ? String(m.obtainedMarks) : '';
    }
    setMarksDraft(next);
    setMarksError('');
  }, [activeExam, examStudents, db.marks]);

  const handleSaveMarks = () => {
    if (!activeExam) return;
    setMarksError('');
    const entries: Array<{ studentId: string; obtainedMarks: number }> = [];
    for (const s of examStudents) {
      const raw = marksDraft[s.id];
      if (raw === '' || raw === undefined) continue;
      const num = Number(raw);
      const err = validateMarks(num, activeExam.totalMarks);
      if (err) {
        setMarksError(`${s.name}: ${err}`);
        return;
      }
      entries.push({ studentId: s.id, obtainedMarks: num });
    }
    if (!entries.length) {
      setMarksError('Enter at least one student mark before saving.');
      return;
    }
    const res = saveExamMarksBatch(activeExam.id, entries);
    if (!res.ok) setMarksError(res.error || 'Failed to save marks.');
  };

  const handleCreateExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExam.title.trim()) return;
    addExam({
      title: newExam.title.trim(),
      term: newExam.term.trim(),
      classId: newExam.classId,
      subject: newExam.subject.trim(),
      examDate: newExam.examDate,
      totalMarks: Math.max(10, Number(newExam.totalMarks) || 100),
      passingMarks: Math.max(1, Number(newExam.passingMarks) || 40),
    });
    setExamModalOpen(false);
    setNewExam({ ...newExam, title: '' });
  };

  const cardStudent = db.students.find((s) => s.id === selectedStudentId) ?? db.students[0];
  const cardMarks = useMemo(() => {
    if (!cardStudent) return [];
    return db.marks
      .filter((m) => m.studentId === cardStudent.id)
      .map((m) => {
        const exam = db.exams.find((e) => e.id === m.examId);
        if (!exam) return null;
        const calc = calculateGrade(m.obtainedMarks, exam.totalMarks, exam.passingMarks, db.settings.gradingRules);
        return { exam, mark: m, calc };
      })
      .filter(Boolean) as Array<{
      exam: (typeof db.exams)[number];
      mark: (typeof db.marks)[number];
      calc: ReturnType<typeof calculateGrade>;
    }>;
  }, [db.marks, db.exams, db.settings.gradingRules, cardStudent]);

  const totalObtainedCard = cardMarks.reduce((s, r) => s + r.mark.obtainedMarks, 0);
  const totalMaxCard = cardMarks.reduce((s, r) => s + r.exam.totalMarks, 0);
  const overallCardCalc = calculateGrade(totalObtainedCard, totalMaxCard || 100, Math.round((totalMaxCard || 100) * 0.4), db.settings.gradingRules);

  const [gradingOpen, setGradingOpen] = useState(false);

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.exams.title}
        subtitle={t.exams.subtitle}
        actions={
          <div className="flex flex-wrap gap-2">
            {currentUser.role === 'admin' && (
              <>
                <Button onClick={() => setGradingOpen(true)}>Grading Rules</Button>
                <Button variant="primary" onClick={() => setExamModalOpen(true)}>
                  <Plus className="w-4 h-4" />
                  Create Exam
                </Button>
              </>
            )}
          </div>
        }
      />

      <SegmentedTabs
        activeId={tab}
        onChange={(id) => setTab(id as typeof tab)}
        tabs={[
          { id: 'exams', label: 'Examinations', count: db.exams.length },
          { id: 'schedule', label: 'Exam Schedule' },
          { id: 'marks', label: 'Marks Entry' },
          { id: 'results', label: 'Results' },
          { id: 'cards', label: 'Result Cards' },
        ]}
      />

      {tab === 'exams' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                  <th className="py-3 px-4 text-start font-medium">Exam Title</th>
                  <th className="py-3 px-4 text-start font-medium">Class</th>
                  <th className="py-3 px-4 text-start font-medium">Subject</th>
                  <th className="py-3 px-4 text-start font-medium">Date</th>
                  <th className="py-3 px-4 text-end font-medium">Total / Pass</th>
                  <th className="py-3 px-4 text-end font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {db.exams.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="py-3 px-4 font-medium text-[var(--text-primary)]">{ex.title}</td>
                    <td className="py-3 px-4 text-xs text-[var(--text-secondary)]">{db.classes.find((c) => c.id === ex.classId)?.name}</td>
                    <td className="py-3 px-4 text-xs">{ex.subject}</td>
                    <td className="py-3 px-4 font-mono-num text-xs">{ex.examDate}</td>
                    <td className="py-3 px-4 text-end font-mono-num text-xs">{ex.totalMarks} / {ex.passingMarks}</td>
                    <td className="py-3 px-4 text-end">
                      <Button size="sm" onClick={() => { setSelectedExamId(ex.id); setTab('marks'); }}>
                        Enter Marks
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'schedule' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...db.exams]
            .sort((a, b) => a.examDate.localeCompare(b.examDate))
            .map((ex) => {
              const upcoming = ex.examDate >= TODAY_DATE;
              return (
                <Card key={ex.id} className="p-4 space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <h3 className="font-semibold text-[var(--text-primary)] text-sm">{ex.title}</h3>
                    <span className={`text-[11px] font-medium ${upcoming ? 'text-blue-600 dark:text-blue-400' : 'text-[var(--text-muted)]'}`}>
                      {upcoming ? 'Upcoming' : 'Completed'}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {db.classes.find((c) => c.id === ex.classId)?.name} · {ex.subject} · {ex.term}
                  </div>
                  <div className="text-xs font-mono-num text-[var(--text-muted)]">
                    Date: {ex.examDate} · Max {ex.totalMarks} (Pass {ex.passingMarks})
                  </div>
                </Card>
              );
            })}
        </div>
      )}

      {tab === 'marks' && activeExam && (
        <div className="space-y-4">
          <Card className="p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1 max-w-md">
              <FieldLabel label="Select Examination" />
              <Select value={selectedExamId} onChange={(e) => setSelectedExamId(e.target.value)}>
                {db.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} ({db.classes.find((c) => c.id === ex.classId)?.name})
                  </option>
                ))}
              </Select>
            </div>
            <Button variant="primary" onClick={handleSaveMarks}>
              <Save className="w-4 h-4" />
              Save Marks
            </Button>
          </Card>

          {marksError && (
            <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {marksError}
            </div>
          )}

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                    <th className="py-3 px-4 text-start font-medium">Roll</th>
                    <th className="py-3 px-4 text-start font-medium">Student</th>
                    <th className="py-3 px-4 text-end font-medium">Obtained / {activeExam.totalMarks}</th>
                    <th className="py-3 px-4 text-end font-medium">%</th>
                    <th className="py-3 px-4 text-end font-medium">Grade / Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {examStudents.map((stu) => {
                    const val = marksDraft[stu.id] ?? '';
                    const num = val === '' ? NaN : Number(val);
                    const calc = !Number.isNaN(num) && num >= 0 && num <= activeExam.totalMarks
                      ? calculateGrade(num, activeExam.totalMarks, activeExam.passingMarks, db.settings.gradingRules)
                      : null;
                    return (
                      <tr key={stu.id}>
                        <td className="py-2 px-4 font-mono-num text-xs text-[var(--text-muted)]">{stu.rollNo}</td>
                        <td className="py-2 px-4 font-medium text-[var(--text-primary)]">{stu.name}</td>
                        <td className="py-2 px-4 text-end">
                          <Input
                            type="number"
                            min={0}
                            max={activeExam.totalMarks}
                            className="!w-24 ms-auto text-end font-mono-num !min-h-[34px] !py-1"
                            value={val}
                            onChange={(e) => setMarksDraft((prev) => ({ ...prev, [stu.id]: e.target.value }))}
                          />
                        </td>
                        <td className="py-2 px-4 text-end font-mono-num text-xs">
                          {calc ? `${calc.percentage}%` : '—'}
                        </td>
                        <td className="py-2 px-4 text-end text-xs font-semibold">
                          {calc ? (
                            <span className={calc.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                              {calc.grade} · {calc.passed ? 'Pass' : 'Fail'}
                            </span>
                          ) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'results' && activeExam && (
        <div className="space-y-4">
          <Card className="p-4 max-w-md">
            <FieldLabel label="Select Examination" />
            <Select value={selectedExamId} onChange={(e) => setSelectedExamId(e.target.value)}>
              {db.exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title}</option>
              ))}
            </Select>
          </Card>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                    <th className="py-3 px-4 text-start font-medium">Student</th>
                    <th className="py-3 px-4 text-end font-medium">Marks</th>
                    <th className="py-3 px-4 text-end font-medium">Percentage</th>
                    <th className="py-3 px-4 text-start font-medium">Grade</th>
                    <th className="py-3 px-4 text-start font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {examStudents.map((stu) => {
                    const m = db.marks.find((x) => x.examId === activeExam.id && x.studentId === stu.id);
                    if (!m) return null;
                    const calc = calculateGrade(m.obtainedMarks, activeExam.totalMarks, activeExam.passingMarks, db.settings.gradingRules);
                    return (
                      <tr key={stu.id}>
                        <td className="py-2.5 px-4 font-medium">{stu.name}</td>
                        <td className="py-2.5 px-4 text-end font-mono-num">{m.obtainedMarks} / {activeExam.totalMarks}</td>
                        <td className="py-2.5 px-4 text-end font-mono-num">{calc.percentage}%</td>
                        <td className="py-2.5 px-4 font-semibold">{calc.grade}</td>
                        <td className={`py-2.5 px-4 font-semibold ${calc.passed ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {calc.passed ? 'Pass' : 'Fail'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'cards' && (
        <div className="space-y-4">
          <Card className="p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3 no-print">
            <div className="flex-1 max-w-md">
              <FieldLabel label="Select Student (with recorded exams)" />
              <Select value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)}>
                {db.students
                  .filter((s) => ['cls-8', 'cls-9', 'cls-10'].includes(s.classId))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({db.classes.find((c) => c.id === s.classId)?.name} · {s.rollNo})
                    </option>
                  ))}
              </Select>
            </div>
            <Button variant="primary" onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              Print Result Card
            </Button>
          </Card>

          {cardStudent && (
            <Card className="print-only-area p-6 max-w-2xl mx-auto bg-white text-slate-900 border-2 border-slate-200 space-y-5">
              <div className="text-center border-b border-slate-200 pb-4">
                <img src={resolveAssetUrl(db.settings.logoUrl, 'assets/school-logo.jpg')} alt="School crest" className="w-16 h-16 rounded-full mx-auto mb-2 object-cover" />
                <h2 className="text-lg font-bold">{db.settings.schoolName}</h2>
                <p className="text-xs text-slate-500">Official Student Result Card · Academic Session 2026</p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg">
                <div><span className="text-slate-500">Student:</span> <strong>{cardStudent.name}</strong></div>
                <div><span className="text-slate-500">Guardian:</span> <strong>{cardStudent.guardianName}</strong></div>
                <div><span className="text-slate-500">Admission No:</span> <strong className="font-mono-num">{cardStudent.admissionNo}</strong></div>
                <div><span className="text-slate-500">Class / Roll:</span> <strong>{db.classes.find((c) => c.id === cardStudent.classId)?.name} ({cardStudent.rollNo})</strong></div>
              </div>
              {cardMarks.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No exam marks recorded for this student yet.</p>
              ) : (
                <>
                  <table className="w-full text-xs border border-slate-200">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="py-2 px-3 text-start">Subject</th>
                        <th className="py-2 px-3 text-end">Total</th>
                        <th className="py-2 px-3 text-end">Obtained</th>
                        <th className="py-2 px-3 text-end">%</th>
                        <th className="py-2 px-3 text-center">Grade</th>
                        <th className="py-2 px-3 text-center">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {cardMarks.map(({ exam, mark, calc }) => (
                        <tr key={mark.id}>
                          <td className="py-2 px-3 font-medium">{exam.subject}</td>
                          <td className="py-2 px-3 text-end font-mono-num">{exam.totalMarks}</td>
                          <td className="py-2 px-3 text-end font-mono-num">{mark.obtainedMarks}</td>
                          <td className="py-2 px-3 text-end font-mono-num">{calc.percentage}%</td>
                          <td className="py-2 px-3 text-center font-semibold">{calc.grade}</td>
                          <td className={`py-2 px-3 text-center font-semibold ${calc.passed ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {calc.passed ? 'Pass' : 'Fail'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="flex justify-between items-center p-3 rounded-lg bg-slate-100 text-xs font-semibold">
                    <span>Overall: {totalObtainedCard} / {totalMaxCard}</span>
                    <span>{overallCardCalc.percentage}% · Grade {overallCardCalc.grade} ({overallCardCalc.passed ? 'PASS' : 'FAIL'})</span>
                  </div>
                </>
              )}
            </Card>
          )}
        </div>
      )}

      {/* Create Exam Modal */}
      <Modal open={examModalOpen} onClose={() => setExamModalOpen(false)} title="Create New Exam" maxWidthClass="max-w-md">
        <form onSubmit={handleCreateExam} className="space-y-3">
          <div>
            <FieldLabel label="Exam Title" required />
            <Input value={newExam.title} onChange={(e) => setNewExam({ ...newExam, title: e.target.value })} placeholder="e.g. Monthly Test Urdu" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel label="Class" />
              <Select value={newExam.classId} onChange={(e) => setNewExam({ ...newExam, classId: e.target.value })}>
                {db.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <FieldLabel label="Subject" />
              <Input value={newExam.subject} onChange={(e) => setNewExam({ ...newExam, subject: e.target.value })} required />
            </div>
            <div>
              <FieldLabel label="Exam Date" />
              <Input type="date" value={newExam.examDate} onChange={(e) => setNewExam({ ...newExam, examDate: e.target.value })} required />
            </div>
            <div>
              <FieldLabel label="Term" />
              <Input value={newExam.term} onChange={(e) => setNewExam({ ...newExam, term: e.target.value })} />
            </div>
            <div>
              <FieldLabel label="Total Marks" />
              <Input type="number" min={10} value={newExam.totalMarks} onChange={(e) => setNewExam({ ...newExam, totalMarks: e.target.value })} />
            </div>
            <div>
              <FieldLabel label="Passing Marks" />
              <Input type="number" min={1} value={newExam.passingMarks} onChange={(e) => setNewExam({ ...newExam, passingMarks: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setExamModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Schedule Exam</Button>
          </div>
        </form>
      </Modal>

      {/* Configurable Grading Rules Modal */}
      <Modal open={gradingOpen} onClose={() => setGradingOpen(false)} title="Grading Rules" maxWidthClass="max-w-sm">
        <div className="space-y-2">
          {db.settings.gradingRules.map((rule, idx) => (
            <div key={rule.grade} className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold w-8">{rule.grade}</span>
              <span className="flex-1 text-[var(--text-secondary)]">{rule.label}</span>
              <Input
                type="number"
                className="!w-20 font-mono-num !min-h-[32px] !py-1"
                value={rule.minPercentage}
                onChange={(e) => {
                  const next = [...db.settings.gradingRules];
                  next[idx] = { ...next[idx], minPercentage: Number(e.target.value) };
                  updateSettings({ gradingRules: next });
                }}
              />
              <span className="text-[var(--text-muted)]">%</span>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};
