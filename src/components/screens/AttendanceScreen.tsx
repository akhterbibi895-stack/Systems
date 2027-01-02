import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2, Save } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { AttendanceStatus } from '../../types/school';
import { TODAY_DATE } from '../../utils/schoolData';
import { summarizeAttendance } from '../../utils/schoolRules';
import { Button, Card, ScreenHeader, SegmentedTabs, Select, Input, StatTile } from '../ui/Primitives';

export const AttendanceScreen: React.FC = () => {
  const { db, language, t, saveAttendanceBatch } = useSchool();
  const [tab, setTab] = useState<'mark' | 'report'>('mark');
  const [classId, setClassId] = useState('cls-10');
  const [section, setSection] = useState('all');
  const [date, setDate] = useState(TODAY_DATE);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const classStudents = useMemo(
    () =>
      db.students.filter(
        (s) => s.classId === classId && (section === 'all' || s.section === section)
      ),
    [db.students, classId, section]
  );

  const [draft, setDraft] = useState<Record<string, AttendanceStatus>>({});

  // Hydrate draft from existing saved records for the selected date/class (prevents duplicates)
  useEffect(() => {
    const next: Record<string, AttendanceStatus> = {};
    for (const s of classStudents) {
      const existing = db.attendance.find((a) => a.studentId === s.id && a.date === date);
      next[s.id] = existing?.status ?? 'present';
    }
    setDraft(next);
  }, [classStudents, db.attendance, date]);

  const draftSummary = useMemo(() => {
    const values = Object.values(draft);
    const total = values.length;
    const present = values.filter((v) => v === 'present').length;
    const absent = values.filter((v) => v === 'absent').length;
    const late = values.filter((v) => v === 'late').length;
    const leave = values.filter((v) => v === 'leave').length;
    const pct = total > 0 ? Number((((present + late) / total) * 100).toFixed(1)) : 0;
    return { total, present, absent, late, leave, pct };
  }, [draft]);

  const handleSave = async () => {
    setSaveError('');
    setSaving(true);
    try {
      const res = await saveAttendanceBatch(
        classStudents.map((s) => ({
          id: `att-${date}-${s.id}`,
          studentId: s.id,
          classId: s.classId,
          section: s.section,
          date,
          status: draft[s.id] ?? 'present',
        }))
      );
      if (!res.ok) setSaveError(res.error || 'Failed to save attendance to Supabase.');
    } finally {
      setSaving(false);
    }
  };

  const setAll = (status: AttendanceStatus) => {
    const next: Record<string, AttendanceStatus> = {};
    for (const s of classStudents) next[s.id] = status;
    setDraft(next);
  };

  const monthlyByClass = useMemo(
    () =>
      db.classes.map((c) => {
        const recs = db.attendance.filter((a) => a.classId === c.id);
        const s = summarizeAttendance(recs);
        return {
          name: c.name.replace('Class ', 'C'),
          attendancePct: s.attendancePct,
          present: s.present,
          absent: s.absent,
        };
      }),
    [db.classes, db.attendance]
  );

  const statuses: Array<{ id: AttendanceStatus; label: string; activeCls: string }> = [
    { id: 'present', label: t.attendance.present, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
    { id: 'absent', label: t.attendance.absent, activeCls: 'bg-rose-600 text-white border-rose-600' },
    { id: 'late', label: t.attendance.late, activeCls: 'bg-amber-500 text-white border-amber-500' },
    { id: 'leave', label: t.attendance.leave, activeCls: 'bg-blue-600 text-white border-blue-600' },
  ];

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.attendance.title}
        subtitle={t.attendance.subtitle}
        actions={
          <SegmentedTabs
            activeId={tab}
            onChange={(id) => setTab(id as 'mark' | 'report')}
            tabs={[
              { id: 'mark', label: 'Mark / Edit Daily' },
              { id: 'report', label: 'Monthly Report & Charts' },
            ]}
          />
        }
      />

      {tab === 'mark' ? (
        <>
          <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="att-class" className="block text-xs text-[var(--text-secondary)] mb-1">Class</label>
              <Select id="att-class" value={classId} onChange={(e) => { setClassId(e.target.value); setSection('all'); }}>
                {db.classes.map((c) => (
                  <option key={c.id} value={c.id}>{language === 'ur' ? c.nameUr : c.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="att-sec" className="block text-xs text-[var(--text-secondary)] mb-1">Section</label>
              <Select id="att-sec" value={section} onChange={(e) => setSection(e.target.value)}>
                <option value="all">{t.allSections}</option>
                <option value="A">Section A</option>
                <option value="B">Section B</option>
              </Select>
            </div>
            <div>
              <label htmlFor="att-date" className="block text-xs text-[var(--text-secondary)] mb-1">Date</label>
              <Input id="att-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => setAll('present')}>All Present</Button>
              <Button variant="primary" size="sm" onClick={() => void handleSave()} disabled={saving} className="flex-1">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {saving ? 'Saving...' : t.attendance.saveAttendance}
              </Button>
            </div>
          </Card>

          {saveError && (
            <div className="p-3 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">
              {saveError}
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <StatTile label="Students Listed" value={draftSummary.total} />
            <StatTile label={t.attendance.present} value={draftSummary.present} tone="positive" />
            <StatTile label={t.attendance.absent} value={draftSummary.absent} tone="danger" />
            <StatTile label={t.attendance.late} value={draftSummary.late} tone="warning" />
            <StatTile label="Attendance %" value={`${draftSummary.pct}%`} tone="accent" />
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                    <th className="py-3 px-4 text-start font-medium">Roll No</th>
                    <th className="py-3 px-4 text-start font-medium">Student Name (Female)</th>
                    <th className="py-3 px-4 text-end font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {classStudents.map((stu) => {
                    const current = draft[stu.id] ?? 'present';
                    return (
                      <tr key={stu.id} className="hover:bg-[var(--bg-subtle)]/40">
                        <td className="py-2.5 px-4 font-mono-num text-xs text-[var(--text-secondary)]">{stu.rollNo}</td>
                        <td className="py-2.5 px-4 font-medium text-[var(--text-primary)]">{stu.name}</td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {statuses.map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => setDraft((prev) => ({ ...prev, [stu.id]: st.id }))}
                                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                                  current === st.id
                                    ? st.activeCls
                                    : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : (
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
              Attendance Percentage by Class (All Recorded Days)
            </h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyByClass}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} />
                  <YAxis stroke="var(--text-muted)" fontSize={12} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 8,
                    }}
                  />
                  <Bar dataKey="attendancePct" name="Attendance %" fill="var(--chart-2)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
