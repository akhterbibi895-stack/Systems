import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoDatabase, CURRENT_BILLING_MONTH, TODAY_DATE } from './schoolData';
import {
  calculateGrade,
  checkDuplicateApplication,
  checkDuplicateStudent,
  csvCell,
  generateAdmissionNumber,
  generateRollNumber,
  isFemaleGender,
  summarizeAttendance,
  summarizeFees,
  upsertAttendanceBatch,
  validateMarks,
  validatePakistaniPhone,
} from './schoolRules';

test('demo database has exact required counts (400 female students, 17 female teachers, 12 classes)', () => {
  const db = createDemoDatabase();
  assert.equal(db.students.length, 400);
  assert.equal(db.teachers.length, 17);
  assert.equal(db.classes.length, 12);

  // Enforce girls-only and female-only staff policies
  assert.ok(db.students.every((s) => s.gender === 'Female'));
  assert.ok(db.teachers.every((t) => t.gender === 'Female'));
  assert.ok(db.femaleStaff.every((st) => st.gender === 'Female'));

  // Exact per-class enrollment distribution
  const counts = Object.fromEntries(
    db.classes.map((c) => [c.name, db.students.filter((s) => s.classId === c.id).length])
  );
  assert.deepEqual(counts, {
    Nursery: 25,
    Prep: 30,
    'Class 1': 35,
    'Class 2': 35,
    'Class 3': 35,
    'Class 4': 35,
    'Class 5': 35,
    'Class 6': 35,
    'Class 7': 35,
    'Class 8': 35,
    'Class 9': 35,
    'Class 10': 30,
  });
});

test('monthly fee billing matches 400 students x PKR 20 = PKR 8,000', () => {
  const db = createDemoDatabase();
  assert.equal(db.settings.monthlyFee, 20);
  const feeSummary = summarizeFees(db.invoices, db.payments, CURRENT_BILLING_MONTH);
  assert.equal(feeSummary.invoiceCount, 400);
  assert.equal(feeSummary.totalBilled, 8000);
  assert.equal(feeSummary.totalCollected + feeSummary.totalPending, 8000);
  assert.ok(feeSummary.collectionRate > 0 && feeSummary.collectionRate <= 100);
});

test('gender, phone, duplicate, and marks validations work properly', () => {
  assert.equal(isFemaleGender('Female'), true);
  assert.equal(isFemaleGender('Male'), false);
  assert.equal(validatePakistaniPhone('0302-3456782'), true);
  assert.equal(validatePakistaniPhone('12345'), false);

  assert.equal(validateMarks(85, 100), null);
  assert.ok(validateMarks(105, 100)?.includes('exceed'));
  assert.ok(validateMarks(-3, 100)?.includes('negative'));

  const db = createDemoDatabase();
  const sample = db.students[0];
  assert.equal(
    checkDuplicateStudent(db.students, {
      name: sample.name,
      dateOfBirth: sample.dateOfBirth,
      guardianName: sample.guardianName,
    }),
    true
  );
  assert.equal(
    checkDuplicateApplication(db.applications, {
      studentName: 'Anum Shehzadi',
      dateOfBirth: '2016-05-14',
      guardianName: 'Muhammad Irfan',
    }),
    true
  );
});

test('attendance deduplication and grade calculation', () => {
  const db = createDemoDatabase();
  const todayRecords = db.attendance.filter((a) => a.date === TODAY_DATE);
  assert.equal(todayRecords.length, 400);
  const summary = summarizeAttendance(todayRecords);
  assert.equal(summary.present + summary.absent + summary.late + summary.leave, 400);

  // Updating an existing student/date must not duplicate the record
  const updated = upsertAttendanceBatch(todayRecords, [
    { ...todayRecords[0], status: 'absent' },
  ]);
  assert.equal(updated.length, 400);
  assert.equal(updated.find((r) => r.studentId === todayRecords[0].studentId)?.status, 'absent');

  const aPlus = calculateGrade(94, 100, 40);
  assert.equal(aPlus.grade, 'A+');
  assert.equal(aPlus.passed, true);

  const fail = calculateGrade(32, 100, 40);
  assert.equal(fail.grade, 'F');
  assert.equal(fail.passed, false);
});

test('ID generators and CSV formula sanitization', () => {
  const db = createDemoDatabase();
  const admNo = generateAdmissionNumber(db.students, 2026);
  assert.equal(admNo, 'GGHS-2026-0401');

  const rollNo = generateRollNumber(db.students, 'cls-10', 'A');
  assert.equal(rollNo, '10-A-31');

  assert.equal(csvCell('=SUM(A1:A5)'), `"'=SUM(A1:A5)"`);
  assert.equal(csvCell('Ayesha "A"'), '"Ayesha ""A"""');
});

test('email, UUID, and weekly progress validations work properly', async () => {
  const { isValidUuid, validateEmail, validateWeeklyProgress } = await import('./schoolRules');
  assert.equal(validateEmail('parent@example.com'), true);
  assert.equal(validateEmail('invalid-email'), false);
  assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidUuid('stu-0001'), false);

  assert.equal(
    validateWeeklyProgress({
      studentId: '550e8400-e29b-41d4-a716-446655440000',
      weekStart: '2026-12-21',
      weekEnd: '2026-12-26',
      attendanceScore: 95,
      academicScore: 88,
    }),
    null
  );
  assert.ok(
    validateWeeklyProgress({
      studentId: '550e8400-e29b-41d4-a716-446655440000',
      weekStart: '2026-12-26',
      weekEnd: '2026-12-21',
    })?.includes('before')
  );
  assert.ok(
    validateWeeklyProgress({
      studentId: '550e8400-e29b-41d4-a716-446655440000',
      weekStart: '2026-12-21',
      weekEnd: '2026-12-26',
      academicScore: 120,
    })?.includes('0 and 100')
  );
});
