import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdmissionApplication,
  AttendanceRecord,
  AttendanceStatus,
  AuthUser,
  FeeInvoice,
  PaymentRecord,
  Student,
  UserRole,
  WeeklyProgressRecord,
} from '../types/school';

// Supabase publishable keys are designed for public browser clients and protected by RLS.
// Build-time VITE_SUPABASE_* env vars always take precedence when provided.
const DEFAULT_SUPABASE_URL = 'https://gniwrwwgoseqeabjdkrt.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable__SFTzYfvy6za8Bi5LFFBxg_vHg9njCg';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || DEFAULT_SUPABASE_URL;
const anonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(
  url && url.startsWith('https://') && anonKey && anonKey.length > 15
);

export function getSupabaseHost(): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured || !url || !anonKey) return null;
  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

function makeInitials(name: string, email: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase();
  return (email.slice(0, 2) || 'SM').toUpperCase();
}

function formatSupabaseError(err: unknown, fallback: string): string {
  if (!err || typeof err !== 'object') return fallback;
  const obj = err as { message?: string; code?: string; hint?: string };
  if (obj.code === '42501') {
    return 'Permission denied by database security rules (RLS). Please sign in with an authorized account.';
  }
  if (obj.code === '23505') {
    return obj.message || 'A duplicate record already exists.';
  }
  if (obj.code === 'PGRST205' || obj.code === '42P01') {
    return 'Required database table is missing in Supabase.';
  }
  return obj.message || fallback;
}

// ---------- Health Probe ----------

export async function probeSupabaseDirect(): Promise<{ ready: boolean; hint?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ready: false };
  try {
    const { error: classesErr } = await sb.from('classes').select('id').limit(1);
    if (classesErr) {
      const missing = classesErr.code === 'PGRST205' || classesErr.code === '42P01';
      return {
        ready: false,
        hint: missing
          ? 'Connected to Supabase, but table public.classes does not exist yet. Run the SQL setup script in Supabase SQL Editor.'
          : classesErr.message,
      };
    }
    const { error: appsErr } = await sb.from('admission_applications').select('id').limit(1);
    if (appsErr && appsErr.code !== '42501') {
      const missing = appsErr.code === 'PGRST205' || appsErr.code === '42P01';
      return {
        ready: false,
        hint: missing
          ? 'Connected to Supabase, but table public.admission_applications does not exist yet. Run the SQL setup script in Supabase SQL Editor.'
          : appsErr.message,
      };
    }
    return { ready: true };
  } catch (err: unknown) {
    return { ready: false, hint: err instanceof Error ? err.message : 'Unable to reach Supabase.' };
  }
}

// ---------- Real Supabase Auth (never trusts client input for admin role) ----------

export async function loadCurrentSupabaseUser(): Promise<AuthUser | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
  if (sessionErr || !sessionData.session?.user) return null;

  const authUser = sessionData.session.user;
  const email = authUser.email || '';

  // Role comes strictly from public.profiles (never from user_metadata or client state).
  let role: UserRole = 'parent';
  let fullName =
    String(authUser.user_metadata?.full_name || '').trim() ||
    email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) ||
    'School User';

  const { data: profile } = await sb
    .from('profiles')
    .select('id, full_name, email, role')
    .eq('id', authUser.id)
    .maybeSingle();

  if (profile) {
    if (profile.full_name) fullName = String(profile.full_name);
    if (
      profile.role === 'admin' ||
      profile.role === 'teacher' ||
      profile.role === 'student' ||
      profile.role === 'parent'
    ) {
      role = profile.role;
    }
  }

  let assignedClassIds: string[] | undefined;
  let linkedStudentIds: string[] | undefined;

  if (role === 'teacher') {
    const { data: teacherRow } = await sb
      .from('teachers')
      .select('id')
      .eq('profile_id', authUser.id)
      .maybeSingle();
    if (teacherRow?.id) {
      const { data: assigns } = await sb
        .from('teacher_assignments')
        .select('class_id')
        .eq('teacher_id', teacherRow.id);
      assignedClassIds = (assigns || []).map((a) => String(a.class_id));
    } else {
      assignedClassIds = [];
    }
  } else if (role === 'parent') {
    const { data: links } = await sb
      .from('parent_student_links')
      .select('student_id')
      .eq('parent_profile_id', authUser.id);
    linkedStudentIds = (links || []).map((l) => String(l.student_id));
  } else if (role === 'student') {
    const { data: stuRows } = await sb
      .from('students')
      .select('id')
      .eq('profile_id', authUser.id);
    linkedStudentIds = (stuRows || []).map((s) => String(s.id));
  }

  return {
    id: authUser.id,
    name: fullName,
    email,
    role,
    assignedClassIds,
    linkedStudentIds,
    avatarInitials: makeInitials(fullName, email),
    isDemo: false,
  };
}

export async function signInWithSupabase(
  email: string,
  password: string
): Promise<{ ok: boolean; user?: AuthUser; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) return { ok: false, error: error.message };
  const user = await loadCurrentSupabaseUser();
  if (!user) return { ok: false, error: 'Signed in, but unable to load account session.' };
  return { ok: true, user };
}

// Public sign-ups NEVER choose a role or grant admin access.
export async function signUpWithSupabase(
  fullName: string,
  email: string,
  password: string
): Promise<{ ok: boolean; user?: AuthUser; needsEmailConfirm?: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };

  const cleanName = fullName.trim();
  const cleanEmail = email.trim().toLowerCase();

  const { data, error } = await sb.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        full_name: cleanName,
      },
    },
  });
  if (error) return { ok: false, error: error.message };

  if (!data.session) {
    return { ok: true, needsEmailConfirm: true };
  }

  const user = await loadCurrentSupabaseUser();
  return { ok: true, user: user ?? undefined };
}

export async function resetPasswordSupabase(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase());
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function signOutSupabase(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.auth.signOut();
}

// ---------- Data Hydration ----------

export interface HydratedSupabaseData {
  students: Student[];
  applications: AdmissionApplication[];
  attendance: AttendanceRecord[];
  invoices: FeeInvoice[];
  payments: PaymentRecord[];
  weeklyProgress: WeeklyProgressRecord[];
  errors: string[];
}

export async function fetchSchoolDataFromSupabase(): Promise<HydratedSupabaseData> {
  const sb = getSupabaseClient();
  const empty: HydratedSupabaseData = {
    students: [],
    applications: [],
    attendance: [],
    invoices: [],
    payments: [],
    weeklyProgress: [],
    errors: [],
  };
  if (!sb) {
    return { ...empty, errors: ['Supabase is not configured.'] };
  }

  const errors: string[] = [];

  const [stuRes, appRes, attRes, invRes, payRes, wpRes] = await Promise.all([
    sb.from('students').select('*').order('created_at', { ascending: false }),
    sb.from('admission_applications').select('*').order('submitted_at', { ascending: false }),
    sb.from('attendance').select('*').order('attendance_date', { ascending: false }),
    sb.from('fee_invoices').select('*').order('due_date', { ascending: false }),
    sb.from('fee_payments').select('*').order('created_at', { ascending: false }),
    sb.from('weekly_progress').select('*').order('week_start', { ascending: false }),
  ]);

  if (stuRes.error) errors.push(`Students: ${stuRes.error.message}`);
  if (appRes.error && appRes.error.code !== '42501') errors.push(`Admissions: ${appRes.error.message}`);
  if (attRes.error) errors.push(`Attendance: ${attRes.error.message}`);
  if (invRes.error) errors.push(`Fee invoices: ${invRes.error.message}`);
  if (payRes.error) errors.push(`Fee payments: ${payRes.error.message}`);
  if (wpRes.error) errors.push(`Weekly progress: ${wpRes.error.message}`);

  const students: Student[] = (stuRes.data || []).map((r) => ({
    id: String(r.id),
    admissionNo: String(r.admission_no),
    rollNo: String(r.roll_no),
    name: String(r.name),
    guardianName: String(r.guardian_name),
    gender: 'Female',
    dateOfBirth: String(r.date_of_birth),
    classId: String(r.class_id),
    section: String(r.section),
    parentContact: String(r.parent_contact),
    parentEmail: r.parent_email ? String(r.parent_email) : undefined,
    whatsapp: r.whatsapp ? String(r.whatsapp) : undefined,
    address: String(r.address),
    admissionDate: String(r.admission_date),
    bFormNo: r.b_form_no ? String(r.b_form_no) : undefined,
    photoDataUrl: r.photo_path ? String(r.photo_path) : undefined,
    isDemo: false,
  }));

  const applications: AdmissionApplication[] = (appRes.data || []).map((r) => ({
    id: String(r.id),
    referenceNo: String(r.reference_no),
    studentName: String(r.student_name),
    gender: 'Female',
    dateOfBirth: String(r.date_of_birth),
    guardianName: String(r.guardian_name),
    parentContact: String(r.parent_contact),
    parentEmail: r.parent_email ? String(r.parent_email) : undefined,
    whatsapp: r.whatsapp ? String(r.whatsapp) : undefined,
    address: String(r.address),
    classId: String(r.class_id),
    preferredSection: String(r.preferred_section || 'A'),
    previousSchool: r.previous_school ? String(r.previous_school) : undefined,
    previousClass: r.previous_class ? String(r.previous_class) : undefined,
    admissionDate: String(r.admission_date),
    bFormDocName: r.b_form_path ? String(r.b_form_path) : undefined,
    guardianConsent: Boolean(r.guardian_consent),
    status: r.status as AdmissionApplication['status'],
    submittedAt: String(r.submitted_at),
    reviewedAt: r.reviewed_at ? String(r.reviewed_at) : undefined,
    rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    savedToSupabase: true,
  }));

  const attendance: AttendanceRecord[] = (attRes.data || []).map((r) => ({
    id: String(r.id),
    studentId: String(r.student_id),
    classId: String(r.class_id),
    section: String(r.section),
    date: String(r.attendance_date),
    status: r.status as AttendanceStatus,
  }));

  const invoiceMonthMap = new Map<string, string>();
  const paidByInvoice = new Map<string, number>();

  for (const inv of invRes.data || []) {
    invoiceMonthMap.set(String(inv.id), String(inv.billing_month));
  }

  const payments: PaymentRecord[] = (payRes.data || []).map((r) => {
    const invId = String(r.invoice_id);
    const amount = Number(r.amount || 0);
    paidByInvoice.set(invId, (paidByInvoice.get(invId) || 0) + amount);
    return {
      id: String(r.id),
      receiptNo: String(r.receipt_no),
      invoiceId: invId,
      studentId: String(r.student_id),
      billingMonth: invoiceMonthMap.get(invId) || String(r.payment_date || '').slice(0, 7),
      amount,
      paymentDate: String(r.payment_date),
      method: (r.method || 'Cash') as PaymentRecord['method'],
      note: r.note ? String(r.note) : undefined,
    };
  });

  const invoices: FeeInvoice[] = (invRes.data || []).map((r) => {
    const id = String(r.id);
    return {
      id,
      studentId: String(r.student_id),
      billingMonth: String(r.billing_month),
      monthlyFee: Number(r.monthly_fee || 0),
      admissionFee: Number(r.admission_fee || 0),
      totalDue: Number(r.total_due || 0),
      dueDate: String(r.due_date),
      paidAmount: paidByInvoice.get(id) || 0,
    };
  });

  const weeklyProgress: WeeklyProgressRecord[] = (wpRes.data || []).map((r) => ({
    id: String(r.id),
    studentId: String(r.student_id),
    classId: String(r.class_id),
    weekStart: String(r.week_start),
    weekEnd: String(r.week_end),
    attendanceScore: r.attendance_score !== null && r.attendance_score !== undefined ? Number(r.attendance_score) : undefined,
    academicScore: r.academic_score !== null && r.academic_score !== undefined ? Number(r.academic_score) : undefined,
    behaviorNote: r.behavior_note ? String(r.behavior_note) : undefined,
    teacherRemarks: r.teacher_remarks ? String(r.teacher_remarks) : undefined,
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
  }));

  return { students, applications, attendance, invoices, payments, weeklyProgress, errors };
}

// ---------- Students CRUD ----------

export async function createStudentInSupabase(
  student: Omit<Student, 'id' | 'gender'>
): Promise<{ ok: boolean; student?: Student; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { data, error } = await sb
    .from('students')
    .insert([
      {
        admission_no: student.admissionNo,
        roll_no: student.rollNo,
        name: student.name,
        guardian_name: student.guardianName,
        gender: 'Female',
        date_of_birth: student.dateOfBirth,
        class_id: student.classId,
        section: student.section,
        parent_contact: student.parentContact,
        parent_email: student.parentEmail?.trim().toLowerCase() || null,
        whatsapp: student.whatsapp || null,
        address: student.address,
        admission_date: student.admissionDate,
        b_form_no: student.bFormNo || null,
        photo_path: student.photoDataUrl || null,
      },
    ])
    .select('*')
    .single();
  if (error || !data) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to save student to Supabase.') };
  }
  return {
    ok: true,
    student: {
      id: String(data.id),
      admissionNo: String(data.admission_no),
      rollNo: String(data.roll_no),
      name: String(data.name),
      guardianName: String(data.guardian_name),
      gender: 'Female',
      dateOfBirth: String(data.date_of_birth),
      classId: String(data.class_id),
      section: String(data.section),
      parentContact: String(data.parent_contact),
      parentEmail: data.parent_email ? String(data.parent_email) : undefined,
      whatsapp: data.whatsapp ? String(data.whatsapp) : undefined,
      address: String(data.address),
      admissionDate: String(data.admission_date),
      bFormNo: data.b_form_no ? String(data.b_form_no) : undefined,
      photoDataUrl: data.photo_path ? String(data.photo_path) : undefined,
      isDemo: false,
    },
  };
}

export async function updateStudentInSupabase(
  student: Student
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { error } = await sb
    .from('students')
    .update({
      name: student.name,
      guardian_name: student.guardianName,
      gender: 'Female',
      date_of_birth: student.dateOfBirth,
      class_id: student.classId,
      section: student.section,
      parent_contact: student.parentContact,
      parent_email: student.parentEmail?.trim().toLowerCase() || null,
      whatsapp: student.whatsapp || null,
      address: student.address,
      admission_date: student.admissionDate,
      b_form_no: student.bFormNo || null,
    })
    .eq('id', student.id);
  if (error) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to update student in Supabase.') };
  }
  return { ok: true };
}

export async function deleteStudentInSupabase(
  studentId: string
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { error } = await sb.from('students').delete().eq('id', studentId);
  if (error) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to delete student from Supabase.') };
  }
  return { ok: true };
}

// ---------- Admissions ----------

export interface DirectAdmissionPayload {
  referenceNo: string;
  studentName: string;
  dateOfBirth: string;
  guardianName: string;
  parentContact: string;
  parentEmail?: string;
  whatsapp?: string;
  address: string;
  classId: string;
  preferredSection: string;
  previousSchool?: string;
  previousClass?: string;
  admissionDate: string;
  bFormDocName?: string;
  guardianConsent: boolean;
}

export async function submitAdmissionDirect(
  payload: DirectAdmissionPayload
): Promise<{ ok: boolean; savedToSupabase: boolean; notice?: string; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) {
    return {
      ok: false,
      savedToSupabase: false,
      error: 'Supabase is not configured.',
    };
  }
  try {
    const { error } = await sb.from('admission_applications').insert([
      {
        reference_no: payload.referenceNo,
        student_name: payload.studentName,
        gender: 'Female',
        date_of_birth: payload.dateOfBirth,
        guardian_name: payload.guardianName,
        parent_contact: payload.parentContact,
        parent_email: payload.parentEmail?.trim().toLowerCase() || null,
        whatsapp: payload.whatsapp || null,
        address: payload.address,
        class_id: payload.classId,
        preferred_section: payload.preferredSection,
        previous_school: payload.previousSchool || null,
        previous_class: payload.previousClass || null,
        admission_date: payload.admissionDate,
        b_form_path: payload.bFormDocName?.replace(/[^\w.\-\s()]/g, '').slice(0, 120) || null,
        guardian_consent: true,
        status: 'pending',
      },
    ]);
    if (error) {
      if (error.code === '23505') {
        return { ok: false, savedToSupabase: false, error: 'An application with this reference number already exists.' };
      }
      return { ok: false, savedToSupabase: false, error: formatSupabaseError(error, 'Failed to save admission to Supabase.') };
    }
    return { ok: true, savedToSupabase: true };
  } catch (err: unknown) {
    return {
      ok: false,
      savedToSupabase: false,
      error: err instanceof Error ? err.message : 'Unable to reach Supabase right now.',
    };
  }
}

export async function updateAdmissionStatusInSupabase(
  appId: string,
  status: AdmissionApplication['status'],
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { error } = await sb
    .from('admission_applications')
    .update({
      status,
      reviewed_at: new Date().toISOString(),
      rejection_reason: status === 'rejected' ? reason || null : null,
    })
    .eq('id', appId);
  if (error) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to update admission status in Supabase.') };
  }
  return { ok: true };
}

export async function trackAdmissionDirect(refNo: string) {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data, error } = await sb.rpc('track_admission_status', { ref_no: refNo });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    return {
      referenceNo: String(row.reference_no),
      classId: String(row.class_id),
      preferredSection: String(row.preferred_section || 'A'),
      status: row.status as 'pending' | 'under_review' | 'approved' | 'rejected',
      submittedAt: String(row.submitted_at),
      rejectionReason: row.rejection_reason ? String(row.rejection_reason) : undefined,
      savedToSupabase: true,
    };
  } catch {
    return null;
  }
}

// ---------- Attendance ----------

export async function upsertAttendanceBatchInSupabase(
  records: AttendanceRecord[],
  markedBy?: string
): Promise<{ ok: boolean; rows?: AttendanceRecord[]; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const payload = records.map((r) => ({
    student_id: r.studentId,
    class_id: r.classId,
    section: r.section,
    attendance_date: r.date,
    status: r.status,
    marked_by: markedBy || null,
  }));
  const { data, error } = await sb
    .from('attendance')
    .upsert(payload, { onConflict: 'student_id,attendance_date' })
    .select('*');
  if (error) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to save attendance to Supabase.') };
  }
  const rows: AttendanceRecord[] = (data || []).map((r) => ({
    id: String(r.id),
    studentId: String(r.student_id),
    classId: String(r.class_id),
    section: String(r.section),
    date: String(r.attendance_date),
    status: r.status as AttendanceStatus,
  }));
  return { ok: true, rows };
}

// ---------- Fee Invoices (with due dates) & Payments ----------

export async function upsertFeeInvoiceInSupabase(input: {
  studentId: string;
  billingMonth: string;
  monthlyFee: number;
  admissionFee: number;
  dueDate: string;
}): Promise<{ ok: boolean; invoice?: FeeInvoice; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const totalDue = Math.max(0, Number(input.monthlyFee) || 0) + Math.max(0, Number(input.admissionFee) || 0);
  const { data, error } = await sb
    .from('fee_invoices')
    .upsert(
      [
        {
          student_id: input.studentId,
          billing_month: input.billingMonth,
          monthly_fee: Math.max(0, Number(input.monthlyFee) || 0),
          admission_fee: Math.max(0, Number(input.admissionFee) || 0),
          total_due: totalDue,
          due_date: input.dueDate,
        },
      ],
      { onConflict: 'student_id,billing_month' }
    )
    .select('*')
    .single();
  if (error || !data) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to save fee invoice to Supabase.') };
  }
  return {
    ok: true,
    invoice: {
      id: String(data.id),
      studentId: String(data.student_id),
      billingMonth: String(data.billing_month),
      monthlyFee: Number(data.monthly_fee || 0),
      admissionFee: Number(data.admission_fee || 0),
      totalDue: Number(data.total_due || 0),
      dueDate: String(data.due_date),
      paidAmount: 0,
    },
  };
}

export async function updateFeeInvoiceDueDateInSupabase(
  invoiceId: string,
  dueDate: string
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { error } = await sb.from('fee_invoices').update({ due_date: dueDate }).eq('id', invoiceId);
  if (error) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to update invoice due date in Supabase.') };
  }
  return { ok: true };
}

export async function recordFeePaymentInSupabase(input: {
  receiptNo: string;
  invoiceId: string;
  studentId: string;
  billingMonth: string;
  amount: number;
  paymentDate: string;
  method: PaymentRecord['method'];
  note?: string;
}): Promise<{ ok: boolean; payment?: PaymentRecord; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { data, error } = await sb
    .from('fee_payments')
    .insert([
      {
        receipt_no: input.receiptNo,
        invoice_id: input.invoiceId,
        student_id: input.studentId,
        amount: input.amount,
        payment_date: input.paymentDate,
        method: input.method,
        note: input.note || null,
      },
    ])
    .select('*')
    .single();
  if (error || !data) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to save fee payment to Supabase.') };
  }
  return {
    ok: true,
    payment: {
      id: String(data.id),
      receiptNo: String(data.receipt_no),
      invoiceId: String(data.invoice_id),
      studentId: String(data.student_id),
      billingMonth: input.billingMonth,
      amount: Number(data.amount || 0),
      paymentDate: String(data.payment_date),
      method: (data.method || input.method) as PaymentRecord['method'],
      note: data.note ? String(data.note) : undefined,
    },
  };
}

// ---------- Weekly Progress ----------

export async function upsertWeeklyProgressInSupabase(
  input: Omit<WeeklyProgressRecord, 'id' | 'updatedAt'>,
  recordedBy?: string
): Promise<{ ok: boolean; record?: WeeklyProgressRecord; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { data, error } = await sb
    .from('weekly_progress')
    .upsert(
      [
        {
          student_id: input.studentId,
          class_id: input.classId,
          week_start: input.weekStart,
          week_end: input.weekEnd,
          attendance_score: input.attendanceScore ?? null,
          academic_score: input.academicScore ?? null,
          behavior_note: input.behaviorNote?.trim() || null,
          teacher_remarks: input.teacherRemarks?.trim() || null,
          recorded_by: recordedBy || null,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'student_id,week_start' }
    )
    .select('*')
    .single();
  if (error || !data) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to save weekly progress to Supabase.') };
  }
  return {
    ok: true,
    record: {
      id: String(data.id),
      studentId: String(data.student_id),
      classId: String(data.class_id),
      weekStart: String(data.week_start),
      weekEnd: String(data.week_end),
      attendanceScore: data.attendance_score !== null && data.attendance_score !== undefined ? Number(data.attendance_score) : undefined,
      academicScore: data.academic_score !== null && data.academic_score !== undefined ? Number(data.academic_score) : undefined,
      behaviorNote: data.behavior_note ? String(data.behavior_note) : undefined,
      teacherRemarks: data.teacher_remarks ? String(data.teacher_remarks) : undefined,
      updatedAt: data.updated_at ? String(data.updated_at) : undefined,
    },
  };
}

export async function deleteWeeklyProgressInSupabase(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase is not configured.' };
  const { error } = await sb.from('weekly_progress').delete().eq('id', id);
  if (error) {
    return { ok: false, error: formatSupabaseError(error, 'Failed to delete weekly progress record.') };
  }
  return { ok: true };
}
