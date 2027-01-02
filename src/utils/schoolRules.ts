import type {
  AttendanceRecord,
  FeeInvoice,
  FeeStatus,
  GradeRule,
  PaymentRecord,
  Student,
  AdmissionApplication,
} from '../types/school';

export const DEFAULT_GRADING_RULES: GradeRule[] = [
  { grade: 'A+', minPercentage: 90, label: 'Outstanding' },
  { grade: 'A', minPercentage: 80, label: 'Excellent' },
  { grade: 'B', minPercentage: 70, label: 'Very Good' },
  { grade: 'C', minPercentage: 60, label: 'Good' },
  { grade: 'D', minPercentage: 50, label: 'Satisfactory' },
  { grade: 'E', minPercentage: 40, label: 'Pass' },
  { grade: 'F', minPercentage: 0, label: 'Fail' },
];

export function isFemaleGender(gender: string | undefined | null): boolean {
  return String(gender ?? '').trim().toLowerCase() === 'female';
}

export function validatePakistaniPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s-]/g, '');
  return /^(\+92|92|0)?3\d{9}$/.test(cleaned) || /^0\d{2,3}\d{6,8}$/.test(cleaned);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function validateEmail(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function isValidUuid(id: string | undefined | null): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id ?? '').trim());
}

export function validateWeeklyProgress(input: {
  studentId: string;
  weekStart: string;
  weekEnd: string;
  attendanceScore?: number;
  academicScore?: number;
}): string | null {
  if (!input.studentId.trim()) return 'Please select a student.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.weekStart) || !/^\d{4}-\d{2}-\d{2}$/.test(input.weekEnd)) {
    return 'Please select valid week start and end dates.';
  }
  if (input.weekEnd < input.weekStart) {
    return 'Week end date cannot be before week start date.';
  }
  if (
    input.attendanceScore !== undefined &&
    (Number.isNaN(input.attendanceScore) || input.attendanceScore < 0 || input.attendanceScore > 100)
  ) {
    return 'Attendance score must be between 0 and 100.';
  }
  if (
    input.academicScore !== undefined &&
    (Number.isNaN(input.academicScore) || input.academicScore < 0 || input.academicScore > 100)
  ) {
    return 'Academic score must be between 0 and 100.';
  }
  return null;
}

export function getInvoiceStatus(invoice: Pick<FeeInvoice, 'totalDue' | 'paidAmount'>): FeeStatus {
  if (invoice.paidAmount >= invoice.totalDue && invoice.totalDue > 0) return 'paid';
  if (invoice.paidAmount > 0) return 'partial';
  return 'unpaid';
}

export function summarizeFees(
  invoices: FeeInvoice[],
  payments: PaymentRecord[],
  billingMonth?: string
) {
  const filteredInvoices = billingMonth
    ? invoices.filter((inv) => inv.billingMonth === billingMonth)
    : invoices;
  const filteredPayments = billingMonth
    ? payments.filter((p) => p.billingMonth === billingMonth)
    : payments;

  const totalBilled = filteredInvoices.reduce((sum, inv) => sum + inv.totalDue, 0);
  const totalCollected = filteredPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalPending = Math.max(0, totalBilled - totalCollected);
  const collectionRate = totalBilled > 0 ? Number(((totalCollected / totalBilled) * 100).toFixed(1)) : 0;

  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;
  for (const inv of filteredInvoices) {
    const status = getInvoiceStatus(inv);
    if (status === 'paid') paidCount += 1;
    else if (status === 'partial') partialCount += 1;
    else unpaidCount += 1;
  }

  return {
    invoiceCount: filteredInvoices.length,
    totalBilled,
    totalCollected,
    totalPending,
    collectionRate,
    paidCount,
    partialCount,
    unpaidCount,
  };
}

export function summarizeAttendance(records: AttendanceRecord[]) {
  const total = records.length;
  const present = records.filter((r) => r.status === 'present').length;
  const absent = records.filter((r) => r.status === 'absent').length;
  const late = records.filter((r) => r.status === 'late').length;
  const leave = records.filter((r) => r.status === 'leave').length;
  // Present and Late count toward physical attendance rate
  const attendancePct = total > 0 ? Number((((present + late) / total) * 100).toFixed(1)) : 0;
  return { total, present, absent, late, leave, attendancePct };
}

export function upsertAttendanceBatch(
  existing: AttendanceRecord[],
  updates: AttendanceRecord[]
): AttendanceRecord[] {
  const key = (r: AttendanceRecord) => `${r.studentId}::${r.date}`;
  const map = new Map<string, AttendanceRecord>();
  for (const rec of existing) map.set(key(rec), rec);
  for (const upd of updates) map.set(key(upd), upd);
  return Array.from(map.values());
}

export function calculateGrade(
  obtainedMarks: number,
  totalMarks: number,
  passingMarks: number,
  rules: GradeRule[] = DEFAULT_GRADING_RULES
): { percentage: number; grade: string; label: string; passed: boolean } {
  if (totalMarks <= 0) {
    return { percentage: 0, grade: 'F', label: 'Invalid', passed: false };
  }
  const safeObtained = Math.max(0, Math.min(obtainedMarks, totalMarks));
  const percentage = Number(((safeObtained / totalMarks) * 100).toFixed(1));
  const passed = safeObtained >= passingMarks;
  const sorted = [...rules].sort((a, b) => b.minPercentage - a.minPercentage);
  const matched = passed
    ? sorted.find((r) => percentage >= r.minPercentage) ?? sorted[sorted.length - 1]
    : { grade: 'F', minPercentage: 0, label: 'Fail' };
  return { percentage, grade: matched.grade, label: matched.label, passed };
}

export function validateMarks(obtainedMarks: number, totalMarks: number): string | null {
  if (Number.isNaN(obtainedMarks)) return 'Obtained marks must be a valid number.';
  if (obtainedMarks < 0) return 'Obtained marks cannot be negative.';
  if (obtainedMarks > totalMarks) return `Obtained marks cannot exceed total marks (${totalMarks}).`;
  return null;
}

export function checkDuplicateStudent(
  students: Student[],
  candidate: { name: string; dateOfBirth: string; guardianName: string }
): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return students.some(
    (s) =>
      norm(s.name) === norm(candidate.name) &&
      s.dateOfBirth === candidate.dateOfBirth &&
      norm(s.guardianName) === norm(candidate.guardianName)
  );
}

export function checkDuplicateApplication(
  applications: AdmissionApplication[],
  candidate: { studentName: string; dateOfBirth: string; guardianName: string }
): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return applications.some(
    (a) =>
      a.status !== 'rejected' &&
      norm(a.studentName) === norm(candidate.studentName) &&
      a.dateOfBirth === candidate.dateOfBirth &&
      norm(a.guardianName) === norm(candidate.guardianName)
  );
}

export function generateAdmissionNumber(existingStudents: Student[], year = 2026): string {
  let maxNum = 0;
  for (const s of existingStudents) {
    const match = s.admissionNo.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `GGHS-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function generateRollNumber(existingStudents: Student[], classId: string, section: string): string {
  const classStudents = existingStudents.filter((s) => s.classId === classId && s.section === section);
  let maxNum = 0;
  for (const s of classStudents) {
    const match = s.rollNo.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const classCode = classId.replace('cls-', '').toUpperCase();
  return `${classCode}-${section}-${String(maxNum + 1).padStart(2, '0')}`;
}

export function generateReferenceNumber(existingApps: AdmissionApplication[], year = 2026): string {
  const next = existingApps.length + 1001;
  return `ADM-${year}-${next}`;
}

export function generateReceiptNumber(existingPayments: PaymentRecord[], year = 2026): string {
  let maxNum = 0;
  for (const p of existingPayments) {
    const match = p.receiptNo.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `RCP-${year}-${String(maxNum + 1).padStart(5, '0')}`;
}

export function csvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(csvCell).join(',');
  const bodyLines = rows.map((row) => row.map(csvCell).join(','));
  return [headerLine, ...bodyLines].join('\n');
}

export function formatPKR(amount: number): string {
  return `PKR ${Number(amount || 0).toLocaleString('en-PK')}`;
}
