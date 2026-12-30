import React, { useState } from 'react';
import { BookOpen, Users } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { ClassLevel } from '../../types/school';
import { TODAY_DATE } from '../../utils/schoolData';
import { summarizeAttendance } from '../../utils/schoolRules';
import { Button, Card, FieldLabel, Input, Modal, ScreenHeader } from '../ui/Primitives';

export const ClassesScreen: React.FC = () => {
  const {
    db,
    language,
    t,
    currentUser,
    setStudentClassFilter,
    setActiveScreen,
    updateClassDetails,
  } = useSchool();

  const [editingClass, setEditingClass] = useState<ClassLevel | null>(null);
  const [sectionsText, setSectionsText] = useState('');
  const [subjectsText, setSubjectsText] = useState('');
  const [selectedTeachers, setSelectedTeachers] = useState<string[]>([]);

  const openManage = (cls: ClassLevel) => {
    setEditingClass(cls);
    setSectionsText(cls.sections.join(', '));
    setSubjectsText(cls.subjects.join(', '));
    setSelectedTeachers([...cls.teacherIds]);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClass) return;
    const sections = sectionsText.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    const subjects = subjectsText.split(',').map((s) => s.trim()).filter(Boolean);
    updateClassDetails(editingClass.id, {
      sections: sections.length ? sections : ['A'],
      subjects: subjects.length ? subjects : editingClass.subjects,
      teacherIds: selectedTeachers,
    });
    setEditingClass(null);
  };

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.classes.title}
        subtitle={`${t.classes.subtitle} · ${db.students.length} total enrolled students`}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {db.classes.map((cls) => {
          const count = db.students.filter((s) => s.classId === cls.id).length;
          const todayRecs = db.attendance.filter((a) => a.classId === cls.id && a.date === TODAY_DATE);
          const att = summarizeAttendance(todayRecs);
          const teachers = cls.teacherIds
            .map((id) => db.teachers.find((tch) => tch.id === id)?.name)
            .filter(Boolean) as string[];

          return (
            <Card key={cls.id} className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                      {language === 'ur' ? cls.nameUr : cls.name}
                    </h2>
                    <div className="text-xs text-[var(--text-muted)]">
                      Sections: {cls.sections.join(', ')} · {cls.subjects.length} subjects
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="text-2xl font-bold font-mono-num text-[var(--accent)]">{count}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Students</div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t theme-border space-y-2 text-xs">
                  <div>
                    <span className="text-[var(--text-muted)]">Attendance ({TODAY_DATE}): </span>
                    <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                      {att.attendancePct}%
                    </span>
                    <span className="text-[var(--text-muted)]"> ({att.present}P / {att.absent}A)</span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Teachers: </span>
                    <span className="text-[var(--text-primary)]">
                      {teachers.length ? teachers.slice(0, 3).join(', ') : 'Unassigned'}
                      {teachers.length > 3 ? ` +${teachers.length - 3} more` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Subjects: </span>
                    <span className="text-[var(--text-secondary)]">{cls.subjects.join(' · ')}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t theme-border">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setStudentClassFilter(cls.id);
                    setActiveScreen('students');
                  }}
                >
                  <Users className="w-3.5 h-3.5" />
                  View Students
                </Button>
                {currentUser.role === 'admin' && (
                  <Button size="sm" onClick={() => openManage(cls)}>
                    <BookOpen className="w-3.5 h-3.5" />
                    Manage Class
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={Boolean(editingClass)}
        onClose={() => setEditingClass(null)}
        title={`Manage ${editingClass?.name ?? ''}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <FieldLabel label="Sections (comma-separated)" />
            <Input value={sectionsText} onChange={(e) => setSectionsText(e.target.value)} placeholder="A, B" />
          </div>
          <div>
            <FieldLabel label="Subjects (comma-separated)" />
            <Input value={subjectsText} onChange={(e) => setSubjectsText(e.target.value)} placeholder="Urdu, English, Math" />
          </div>
          <div>
            <FieldLabel label="Assign Female Teachers" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto p-2 rounded-lg theme-subtle">
              {db.teachers.map((tch) => {
                const checked = selectedTeachers.includes(tch.id);
                return (
                  <label key={tch.id} className="flex items-center gap-2 text-xs p-1.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedTeachers((prev) =>
                          prev.includes(tch.id) ? prev.filter((id) => id !== tch.id) : [...prev, tch.id]
                        )
                      }
                    />
                    <span className="truncate text-[var(--text-primary)]">{tch.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setEditingClass(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Changes</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
