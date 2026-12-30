import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Calendar, FileCheck, MapPin, Phone, UserPlus, Wallet } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import {
  CURRENT_BILLING_MONTH,
  ENROLLMENT_HISTORY,
  MONTHLY_ATTENDANCE_TREND,
  TODAY_DATE,
} from '../../utils/schoolData';
import { formatPKR, summarizeAttendance, summarizeFees } from '../../utils/schoolRules';
import { resolveAssetUrl } from '../../utils/assetUrl';
import { Button, Card, Select, StatTile } from '../ui/Primitives';

export const DashboardScreen: React.FC = () => {
  const { db, language, t, currentUser, setActiveScreen, setStudentClassFilter } = useSchool();
  const [selectedDate, setSelectedDate] = useState(TODAY_DATE);

  const availableDates = useMemo(() => {
    const set = new Set(db.attendance.map((a) => a.date));
    return Array.from(set).sort().reverse();
  }, [db.attendance]);

  const roleScopedStudents = useMemo(() => {
    if (currentUser.role === 'teacher' && currentUser.assignedClassIds?.length) {
      return db.students.filter((s) => currentUser.assignedClassIds!.includes(s.classId));
    }
    if ((currentUser.role === 'student' || currentUser.role === 'parent') && currentUser.linkedStudentIds?.length) {
      return db.students.filter((s) => currentUser.linkedStudentIds!.includes(s.id));
    }
    return db.students;
  }, [db.students, currentUser]);

  const attendanceForDate = useMemo(() => {
    const ids = new Set(roleScopedStudents.map((s) => s.id));
    return db.attendance.filter((a) => a.date === selectedDate && ids.has(a.studentId));
  }, [db.attendance, roleScopedStudents, selectedDate]);

  const attSummary = useMemo(() => summarizeAttendance(attendanceForDate), [attendanceForDate]);

  const feeSummary = useMemo(() => {
    const ids = new Set(roleScopedStudents.map((s) => s.id));
    const scopedInv = db.invoices.filter((i) => ids.has(i.studentId));
    const scopedPay = db.payments.filter((p) => ids.has(p.studentId));
    return summarizeFees(scopedInv, scopedPay, CURRENT_BILLING_MONTH);
  }, [db.invoices, db.payments, roleScopedStudents]);

  const classDistributionData = useMemo(
    () =>
      db.classes.map((c) => ({
        name: c.name.replace('Class ', 'C'),
        fullName: language === 'ur' ? c.nameUr : c.name,
        students: db.students.filter((s) => s.classId === c.id).length,
      })),
    [db.classes, db.students, language]
  );

  const attendancePieData = useMemo(
    () => [
      { name: t.attendance.present, value: attSummary.present, color: '#16a34a' },
      { name: t.attendance.absent, value: attSummary.absent, color: '#dc2626' },
      { name: t.attendance.late, value: attSummary.late, color: '#d97706' },
      { name: t.attendance.leave, value: attSummary.leave, color: '#2563eb' },
    ],
    [attSummary, t]
  );

  const enrollmentSeries = useMemo(() => {
    const copy = ENROLLMENT_HISTORY.map((item) => ({ ...item }));
    if (copy.length) copy[copy.length - 1].students = db.students.length;
    return copy;
  }, [db.students.length]);

  const upcomingExams = useMemo(
    () => [...db.exams].filter((e) => e.examDate >= TODAY_DATE).sort((a, b) => a.examDate.localeCompare(b.examDate)).slice(0, 5),
    [db.exams]
  );

  const recentPayments = useMemo(
    () =>
      db.payments.slice(0, 5).map((p) => ({
        ...p,
        studentName: db.students.find((s) => s.id === p.studentId)?.name ?? p.studentId,
      })),
    [db.payments, db.students]
  );

  const pendingApps = db.applications.filter((a) => a.status === 'pending' || a.status === 'under_review').length;

  return (
    <div className="space-y-6">
      {/* Full-width Hero Showcase using the user's attached school photo with integrated Location & Call Now bar */}
      <section
        className="rounded-2xl overflow-hidden shadow-sm border theme-border"
        style={{ backgroundColor: 'var(--header-bg)', color: 'var(--header-text)' }}
      >
        <div className="relative w-full overflow-hidden bg-slate-900">
          <img
            src={resolveAssetUrl('/assets/school-hero-final.jpg')}
            alt="Government Girls High School, Okhli Mohla students and campus"
            className="block w-full h-auto"
            referrerPolicy="no-referrer"
          />
        </div>

        <div className="px-5 py-4 sm:px-6 sm:py-4 border-t border-white/10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="font-medium text-emerald-300 tracking-wide">
                {t.girlsOnlyBadge} · {currentUser.role === 'admin' ? 'Administrator View' : currentUser.role === 'teacher' ? 'Faculty View' : currentUser.role === 'student' ? 'Student View' : 'Parent / Guardian View'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-white/95 font-medium">
                <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>{language === 'ur' ? 'اوکھلی محلہ' : 'Okhli Mohla'}</span>
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
              {language === 'ur' ? db.settings.schoolNameUr : db.settings.schoolName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="tel:03082345678"
              className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-xs whitespace-nowrap"
            >
              <Phone className="w-4 h-4 shrink-0" />
              <span>{language === 'ur' ? 'ابھی کال کریں' : 'Call Now'}</span>
              <span className="font-mono-num" dir="ltr">0308-2345678</span>
            </a>

            <div className="flex items-center gap-2 bg-white/15 rounded-lg px-3 py-2 text-xs">
              <Calendar className="w-3.5 h-3.5" />
              <label htmlFor="dash-date" className="sr-only">Attendance date</label>
              <select
                id="dash-date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-white font-mono-num focus:outline-none cursor-pointer"
              >
                {availableDates.map((d) => (
                  <option key={d} value={d} className="text-slate-900">
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="secondary"
              onClick={() => setActiveScreen('admissions')}
              className="!bg-white/15 hover:!bg-white/25 !text-white !border-white/25"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t.dashboard.newAdmission}</span>
            </Button>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid — all totals computed live from actual underlying records */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        <StatTile
          label={t.dashboard.totalStudents}
          value={db.students.length}
          detail={currentUser.role === 'admin' ? `${pendingApps} pending applications` : `${roleScopedStudents.length} in your view`}
          tone="accent"
        />
        <StatTile
          label={t.dashboard.femaleTeachers}
          value={db.teachers.length}
          detail={`${db.femaleStaff.length} non-teaching staff`}
        />
        <StatTile
          label={t.dashboard.classLevels}
          value={db.classes.length}
          detail="Nursery – Class 10"
        />
        <StatTile
          label={t.dashboard.presentToday}
          value={attSummary.present}
          detail={`${selectedDate} · ${attSummary.late} late`}
          tone="positive"
        />
        <StatTile
          label={t.dashboard.absentToday}
          value={attSummary.absent}
          detail={`${attSummary.leave} on leave`}
          tone={attSummary.absent > 0 ? 'danger' : 'default'}
        />
        <StatTile
          label={t.dashboard.attendanceRate}
          value={`${attSummary.attendancePct}%`}
          detail="Present + Late / Marked"
          tone="positive"
        />
        <StatTile
          label={t.dashboard.monthlyFee}
          value={formatPKR(db.settings.monthlyFee)}
          detail="Standard monthly tuition"
        />
        <StatTile
          label={t.dashboard.monthlyBilled}
          value={formatPKR(feeSummary.totalBilled)}
          detail={`${feeSummary.invoiceCount} invoices · ${CURRENT_BILLING_MONTH}`}
        />
        <StatTile
          label={t.dashboard.feesCollected}
          value={formatPKR(feeSummary.totalCollected)}
          detail={`${feeSummary.collectionRate}% collection rate`}
          tone="positive"
        />
        <StatTile
          label={t.dashboard.pendingFees}
          value={formatPKR(feeSummary.totalPending)}
          detail={`${feeSummary.unpaidCount} unpaid · ${feeSummary.partialCount} partial`}
          tone={feeSummary.totalPending > 0 ? 'warning' : 'positive'}
        />
      </section>

      {/* Quick Actions Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-semibold text-[var(--text-primary)]">{t.dashboard.quickActions}</span>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={() => setActiveScreen('exams')}>
            <Calendar className="w-3.5 h-3.5" />
            {t.exams.title}
          </Button>
          <Button size="sm" onClick={() => setActiveScreen('attendance')}>
            <FileCheck className="w-3.5 h-3.5" />
            {t.attendance.title}
          </Button>
          <Button size="sm" onClick={() => setActiveScreen('fees')}>
            <Wallet className="w-3.5 h-3.5" />
            {t.fees.recordPayment}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setStudentClassFilter('all');
              setActiveScreen('students');
            }}
          >
            <span>{t.students.title}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </Card>

      {/* 4 Responsive Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            {t.dashboard.enrollmentTrend}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={enrollmentSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="month" stroke="var(--text-muted)" fontSize={12} />
                <YAxis stroke="var(--text-muted)" fontSize={12} domain={[340, 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 8,
                    color: 'var(--text-primary)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="students"
                  stroke="var(--chart-1)"
                  fill="var(--chart-1)"
                  fillOpacity={0.18}
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            {t.dashboard.monthlyAttendance}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={MONTHLY_ATTENDANCE_TREND}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="month" stroke="var(--text-muted)" fontSize={12} />
                <YAxis stroke="var(--text-muted)" fontSize={12} domain={[85, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 8,
                    color: 'var(--text-primary)',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="attendance"
                  stroke="var(--chart-2)"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            {t.dashboard.studentsByClass}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classDistributionData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={11} />
                <YAxis stroke="var(--text-muted)" fontSize={12} />
                <Tooltip
                  formatter={(v: unknown) => [String(v), t.dashboard.totalStudents]}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 8,
                    color: 'var(--text-primary)',
                  }}
                />
                <Bar dataKey="students" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            {t.dashboard.todayDistribution} ({selectedDate})
          </h2>
          <div className="h-64 w-full flex flex-col sm:flex-row items-center gap-4">
            <div className="h-52 w-full sm:w-1/2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={attendancePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {attendancePieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 8,
                      color: 'var(--text-primary)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-full sm:w-1/2 space-y-2.5 text-sm">
              {attendancePieData.map((item) => (
                <div key={item.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                    <span>{item.name}</span>
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </section>

      {/* Bottom Operational Tables */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Recent Activity */}
        <Card className="p-4 sm:p-5 xl:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t.dashboard.recentActivity}</h2>
            <span className="text-xs text-[var(--text-muted)] font-mono-num">{db.activityLogs.length} events</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b theme-border text-xs text-[var(--text-muted)]">
                  <th className="py-2 text-start font-medium">Action</th>
                  <th className="py-2 text-start font-medium">By</th>
                  <th className="py-2 text-end font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {db.activityLogs.slice(0, 6).map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="py-2.5 pe-3 text-[var(--text-primary)]">{log.action}</td>
                    <td className="py-2.5 pe-3 text-[var(--text-secondary)] whitespace-nowrap text-xs">{log.actor}</td>
                    <td className="py-2.5 text-end text-[var(--text-muted)] whitespace-nowrap text-xs font-mono-num">
                      {log.timestamp}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Right Stack: Upcoming Exams & Recent Payments */}
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t.dashboard.upcomingExams}</h2>
              <button
                type="button"
                onClick={() => setActiveScreen('exams')}
                className="text-xs text-[var(--accent)] font-medium hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
            <div className="space-y-2.5">
              {upcomingExams.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)]">No upcoming exams scheduled.</div>
              ) : (
                upcomingExams.map((ex) => {
                  const clsName = db.classes.find((c) => c.id === ex.classId)?.name ?? ex.classId;
                  return (
                    <div key={ex.id} className="flex items-center justify-between text-xs py-1.5 border-b theme-border last:border-0">
                      <div className="min-w-0 pe-2">
                        <div className="font-semibold text-[var(--text-primary)] truncate">{ex.title}</div>
                        <div className="text-[var(--text-muted)]">
                          {clsName} · {ex.subject}
                        </div>
                      </div>
                      <span className="font-mono-num text-[var(--text-secondary)] shrink-0">{ex.examDate}</span>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t.dashboard.recentPayments}</h2>
              <button
                type="button"
                onClick={() => setActiveScreen('fees')}
                className="text-xs text-[var(--accent)] font-medium hover:underline cursor-pointer"
              >
                Fees
              </button>
            </div>
            <div className="space-y-2.5">
              {recentPayments.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs py-1.5 border-b theme-border last:border-0">
                  <div className="min-w-0 pe-2">
                    <div className="font-medium text-[var(--text-primary)] truncate">{p.studentName}</div>
                    <div className="text-[var(--text-muted)] font-mono-num">{p.receiptNo} · {p.method}</div>
                  </div>
                  <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                    {formatPKR(p.amount)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </section>

      {/* Latest Notifications Strip */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t.notifications}</h2>
          <Select
            aria-label="Jump to screen"
            className="max-w-[180px] !py-1 !min-h-[32px] text-xs"
            value=""
            onChange={(e) => {
              if (e.target.value) setActiveScreen(e.target.value as 'ai_reports');
            }}
          >
            <option value="">Manage Alerts...</option>
            <option value="ai_reports">Open Notification Center</option>
          </Select>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {db.notifications.slice(0, 4).map((n) => (
            <div key={n.id} className="p-3 rounded-lg theme-subtle border theme-border">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {language === 'ur' ? n.titleUr : n.title}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                {language === 'ur' ? n.messageUr : n.message}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1.5 font-mono-num">{n.date}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
