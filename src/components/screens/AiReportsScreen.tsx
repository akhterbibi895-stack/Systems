import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCheck, Download, Loader2, Printer, Sparkles } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { CURRENT_BILLING_MONTH } from '../../utils/schoolData';
import { buildCsv, summarizeAttendance, summarizeFees } from '../../utils/schoolRules';
import {
  Button,
  Card,
  FieldLabel,
  ScreenHeader,
  SegmentedTabs,
  Select,
  triggerCsvDownload,
} from '../ui/Primitives';

interface AiAnalysisResult {
  summary: string;
  strongSubjects: string[];
  weakSubjects: string[];
  recommendations: string[];
}

export const AiReportsScreen: React.FC = () => {
  const {
    db,
    language,
    t,
    serverStatus,
    markNotificationRead,
    markAllNotificationsRead,
  } = useSchool();

  const [tab, setTab] = useState<'ai' | 'reports' | 'notifications'>('ai');
  const [scope, setScope] = useState<'class' | 'student'>('class');
  const [selectedClassId, setSelectedClassId] = useState('cls-10');
  const [selectedStudentId, setSelectedStudentId] = useState('stu-0371');
  const [loading, setLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<{ source: 'gemini' | 'simulated'; analysis: AiAnalysisResult } | null>(null);
  const [reportType, setReportType] = useState<'students' | 'teachers' | 'admissions' | 'attendance' | 'fees' | 'exams'>('students');

  // Compute REAL subject performance strictly from recorded exam marks
  const performanceData = useMemo(() => {
    if (scope === 'class') {
      const classExams = db.exams.filter((e) => e.classId === selectedClassId);
      const subjectStats = classExams
        .map((ex) => {
          const recs = db.marks.filter((m) => m.examId === ex.id);
          if (!recs.length) return null;
          const avgObt = recs.reduce((s, r) => s + r.obtainedMarks, 0) / recs.length;
          const pct = Number(((avgObt / ex.totalMarks) * 100).toFixed(1));
          return {
            subject: ex.subject,
            obtainedMarks: Number(avgObt.toFixed(1)),
            totalMarks: ex.totalMarks,
            averagePct: pct,
          };
        })
        .filter(Boolean) as Array<{ subject: string; obtainedMarks: number; totalMarks: number; averagePct: number }>;

      const att = summarizeAttendance(db.attendance.filter((a) => a.classId === selectedClassId));
      const label = db.classes.find((c) => c.id === selectedClassId)?.name ?? selectedClassId;
      const count = db.students.filter((s) => s.classId === selectedClassId).length;
      return { subjects: subjectStats, attendancePct: att.attendancePct, label, count };
    }

    const stu = db.students.find((s) => s.id === selectedStudentId);
    const stuMarks = db.marks
      .filter((m) => m.studentId === selectedStudentId)
      .map((m) => {
        const ex = db.exams.find((e) => e.id === m.examId);
        if (!ex) return null;
        return {
          subject: ex.subject,
          obtainedMarks: m.obtainedMarks,
          totalMarks: ex.totalMarks,
          averagePct: Number(((m.obtainedMarks / ex.totalMarks) * 100).toFixed(1)),
        };
      })
      .filter(Boolean) as Array<{ subject: string; obtainedMarks: number; totalMarks: number; averagePct: number }>;

    const att = summarizeAttendance(db.attendance.filter((a) => a.studentId === selectedStudentId));
    return { subjects: stuMarks, attendancePct: att.attendancePct, label: stu?.name ?? selectedStudentId, count: 1 };
  }, [scope, selectedClassId, selectedStudentId, db]);

  const buildLocalAnalysis = (): AiAnalysisResult => {
    const sorted = [...performanceData.subjects].sort((a, b) => b.averagePct - a.averagePct);
    const strong = sorted.filter((s) => s.averagePct >= 70).map((s) => `${s.subject} (${s.averagePct}%)`);
    const weak = sorted.filter((s) => s.averagePct < 60).map((s) => `${s.subject} (${s.averagePct}%)`);
    const top = sorted[0];
    const lowest = sorted[sorted.length - 1];

    return {
      summary: `${performanceData.label} has an overall attendance rate of ${performanceData.attendancePct}% across recorded days. ${
        top ? `Highest recorded performance is in ${top.subject} (${top.averagePct}%).` : 'No exam scores recorded yet.'
      } ${lowest && lowest !== top ? `Lowest recorded score is in ${lowest.subject} (${lowest.averagePct}%).` : ''}`,
      strongSubjects: strong.length ? strong : top ? [`${top.subject} (${top.averagePct}%)`] : [],
      weakSubjects: weak.length ? weak : lowest && lowest.averagePct < 75 ? [`${lowest.subject} (${lowest.averagePct}%)`] : [],
      recommendations: [
        lowest ? `Schedule targeted revision sessions for ${lowest.subject} focusing on past paper questions.` : 'Record subject exam marks to unlock targeted study guidance.',
        'Maintain daily morning attendance above 93% to reinforce classroom continuity.',
        'Pair peer study groups using top-scoring classmates in core science and language subjects.',
      ],
    };
  };

  const runAnalysis = async () => {
    if (!performanceData.subjects.length) {
      setAiError('No recorded exam marks exist for this selection. Choose Class 8, 9, or 10, or enter marks under Exams & Results.');
      return;
    }
    setLoading(true);
    setAiError('');
    setAiResult(null);

    try {
      const resp = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope,
          label: performanceData.label,
          language,
          subjects: performanceData.subjects,
          attendancePct: performanceData.attendancePct,
          totalStudents: performanceData.count,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        // Honest fallback clearly labeled as simulated/local when Gemini key is unconfigured
        setAiError(data.error || 'Live Gemini analysis unavailable right now.');
        setAiResult({ source: 'simulated', analysis: buildLocalAnalysis() });
        return;
      }

      setAiResult({ source: 'gemini', analysis: data.analysis });
    } catch {
      setAiError('Could not reach the server AI endpoint. Showing clearly labeled local rule-based analysis.');
      setAiResult({ source: 'simulated', analysis: buildLocalAnalysis() });
    } finally {
      setLoading(false);
    }
  };

  const downloadSelectedReport = () => {
    if (reportType === 'students') {
      triggerCsvDownload(
        'report-students.csv',
        buildCsv(['Admission No', 'Roll', 'Name', 'Guardian', 'Class', 'Section', 'Phone'], db.students.map((s) => [s.admissionNo, s.rollNo, s.name, s.guardianName, db.classes.find((c) => c.id === s.classId)?.name ?? '', s.section, s.parentContact]))
      );
    } else if (reportType === 'teachers') {
      triggerCsvDownload(
        'report-teachers.csv',
        buildCsv(['Name', 'Subject', 'Qualification', 'Phone', 'Joining Date'], db.teachers.map((tc) => [tc.name, tc.subject, tc.qualification, tc.phone, tc.joiningDate]))
      );
    } else if (reportType === 'admissions') {
      triggerCsvDownload(
        'report-admissions.csv',
        buildCsv(['Reference', 'Student', 'Guardian', 'Class', 'Status', 'Submitted'], db.applications.map((a) => [a.referenceNo, a.studentName, a.guardianName, a.classId, a.status, a.submittedAt]))
      );
    } else if (reportType === 'attendance') {
      triggerCsvDownload(
        'report-attendance-summary.csv',
        buildCsv(['Class', 'Total Records', 'Present', 'Absent', 'Late', 'Leave', 'Attendance %'], db.classes.map((c) => {
          const s = summarizeAttendance(db.attendance.filter((a) => a.classId === c.id));
          return [c.name, s.total, s.present, s.absent, s.late, s.leave, s.attendancePct];
        }))
      );
    } else if (reportType === 'fees') {
      const sum = summarizeFees(db.invoices, db.payments, CURRENT_BILLING_MONTH);
      triggerCsvDownload(
        'report-fees-summary.csv',
        buildCsv(['Month', 'Invoices', 'Billed PKR', 'Collected PKR', 'Pending PKR', 'Collection %'], [[CURRENT_BILLING_MONTH, sum.invoiceCount, sum.totalBilled, sum.totalCollected, sum.totalPending, sum.collectionRate]])
      );
    } else {
      triggerCsvDownload(
        'report-exams.csv',
        buildCsv(['Exam', 'Class', 'Subject', 'Date', 'Total Marks', 'Passing Marks'], db.exams.map((e) => [e.title, e.classId, e.subject, e.examDate, e.totalMarks, e.passingMarks]))
      );
    }
  };

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.aiReports.title}
        subtitle={t.aiReports.subtitle}
        actions={
          <SegmentedTabs
            activeId={tab}
            onChange={(id) => setTab(id as typeof tab)}
            tabs={[
              { id: 'ai', label: 'AI Performance Analyzer' },
              { id: 'reports', label: 'Reports' },
              { id: 'notifications', label: t.notifications, count: db.notifications.filter((n) => !n.read).length },
            ]}
          />
        }
      />

      {tab === 'ai' && (
        <div className="space-y-4">
          <Card className="p-4 flex flex-col lg:flex-row lg:items-end gap-3">
            <div className="w-full lg:w-44">
              <FieldLabel label="Analyze Scope" />
              <Select value={scope} onChange={(e) => { setScope(e.target.value as 'class' | 'student'); setAiResult(null); setAiError(''); }}>
                <option value="class">Class Level</option>
                <option value="student">Individual Student</option>
              </Select>
            </div>
            {scope === 'class' ? (
              <div className="flex-1">
                <FieldLabel label="Select Class" />
                <Select value={selectedClassId} onChange={(e) => { setSelectedClassId(e.target.value); setAiResult(null); }}>
                  {db.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </div>
            ) : (
              <div className="flex-1">
                <FieldLabel label="Select Student" />
                <Select value={selectedStudentId} onChange={(e) => { setSelectedStudentId(e.target.value); setAiResult(null); }}>
                  {db.students.filter((s) => ['cls-8', 'cls-9', 'cls-10'].includes(s.classId)).map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({db.classes.find((c) => c.id === s.classId)?.name})</option>
                  ))}
                </Select>
              </div>
            )}
            <Button variant="primary" onClick={runAnalysis} disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? 'Analyzing...' : 'Run Performance Analysis'}
            </Button>
          </Card>

          <div className="text-xs text-[var(--text-muted)]">
            Server Gemini status:{' '}
            <strong className={serverStatus.geminiConfigured ? 'text-emerald-600' : 'text-amber-600'}>
              {serverStatus.geminiConfigured ? `Connected (${serverStatus.geminiModel})` : 'Not configured (will clearly label local rule-based analysis)'}
            </strong>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-3">
                Recorded Subject Performance — {performanceData.label}
              </h2>
              {performanceData.subjects.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-10 text-center">
                  No recorded exam marks yet for this class. Select Class 8, Class 9, or Class 10.
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={performanceData.subjects}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                      <XAxis dataKey="subject" stroke="var(--text-muted)" fontSize={11} />
                      <YAxis stroke="var(--text-muted)" fontSize={12} domain={[0, 100]} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px solid var(--border-color)',
                          borderRadius: 8,
                        }}
                      />
                      <Bar dataKey="averagePct" name="Score %" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Analysis Summary</h2>
                {aiResult && (
                  <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                    aiResult.source === 'gemini'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}>
                    {aiResult.source === 'gemini' ? 'Live Gemini AI' : 'Simulated Local Analysis (Gemini unavailable)'}
                  </span>
                )}
              </div>

              {aiError && (
                <div className="p-2.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-xs">
                  {aiError}
                </div>
              )}

              {!aiResult && !loading && (
                <p className="text-xs text-[var(--text-secondary)] py-8 text-center">
                  Click "Run Performance Analysis" to evaluate recorded exam marks and attendance.
                </p>
              )}

              {aiResult && (
                <div className="space-y-3 text-sm">
                  <p className="text-[var(--text-secondary)]">{aiResult.analysis.summary}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                      <div className="font-semibold text-emerald-800 dark:text-emerald-300 mb-1">Strong Subjects</div>
                      {aiResult.analysis.strongSubjects.length ? (
                        <ul className="list-disc ps-4 space-y-0.5">{aiResult.analysis.strongSubjects.map((s) => <li key={s}>{s}</li>)}</ul>
                      ) : (
                        <span className="text-[var(--text-muted)]">None above threshold</span>
                      )}
                    </div>
                    <div className="p-3 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                      <div className="font-semibold text-rose-800 dark:text-rose-300 mb-1">Needs Support</div>
                      {aiResult.analysis.weakSubjects.length ? (
                        <ul className="list-disc ps-4 space-y-0.5">{aiResult.analysis.weakSubjects.map((s) => <li key={s}>{s}</li>)}</ul>
                      ) : (
                        <span className="text-[var(--text-muted)]">No weak subjects flagged</span>
                      )}
                    </div>
                  </div>
                  <div className="text-xs">
                    <div className="font-semibold text-[var(--text-primary)] mb-1">Recommended Study Actions</div>
                    <ul className="list-disc ps-4 space-y-1 text-[var(--text-secondary)]">
                      {aiResult.analysis.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 justify-between">
            <div className="max-w-xs flex-1">
              <FieldLabel label="Report Category" />
              <Select value={reportType} onChange={(e) => setReportType(e.target.value as typeof reportType)}>
                <option value="students">Student Enrollment Report ({db.students.length})</option>
                <option value="teachers">Female Teachers Report ({db.teachers.length})</option>
                <option value="admissions">Admissions Report ({db.applications.length})</option>
                <option value="attendance">Attendance Summary Report</option>
                <option value="fees">Monthly Fee Report ({CURRENT_BILLING_MONTH})</option>
                <option value="exams">Exams & Schedule Report ({db.exams.length})</option>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button onClick={downloadSelectedReport}>
                <Download className="w-4 h-4" />
                {t.exportCsv}
              </Button>
              <Button variant="primary" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </Button>
            </div>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            All exported CSV reports neutralize spreadsheet formula characters and reflect live school state.
          </p>
        </Card>
      )}

      {tab === 'notifications' && (
        <Card className="overflow-hidden">
          <div className="px-5 py-3 border-b theme-border flex items-center justify-between">
            <span className="text-sm font-semibold text-[var(--text-primary)]">Notification History</span>
            <Button size="sm" onClick={markAllNotificationsRead}>
              <CheckCheck className="w-3.5 h-3.5" />
              {t.markAllRead}
            </Button>
          </div>
          <div className="divide-y divide-[var(--border-color)]">
            {db.notifications.map((n) => (
              <div
                key={n.id}
                className={`px-5 py-3.5 flex items-start justify-between gap-4 ${!n.read ? 'bg-[var(--accent-soft)]/30' : ''}`}
              >
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    {language === 'ur' ? n.titleUr : n.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {language === 'ur' ? n.messageUr : n.message}
                  </div>
                  <div className="text-[11px] font-mono-num text-[var(--text-muted)] mt-1">
                    {n.category} · {n.date}
                  </div>
                </div>
                {!n.read && (
                  <Button size="sm" variant="ghost" onClick={() => markNotificationRead(n.id)}>
                    Mark read
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
