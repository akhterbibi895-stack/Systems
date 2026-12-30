import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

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

export interface DirectAdmissionPayload {
  referenceNo: string;
  studentName: string;
  dateOfBirth: string;
  guardianName: string;
  parentContact: string;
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
      ok: true,
      savedToSupabase: false,
      notice: 'Saved locally in this browser (Supabase environment variables are not set for this build).',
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
      if (error.code === 'PGRST205' || error.code === '42P01') {
        return {
          ok: true,
          savedToSupabase: false,
          notice: 'Supabase is connected, but admission tables have not been created yet. Run the SQL script in your Supabase SQL Editor.',
        };
      }
      if (error.code === '23505') {
        return { ok: false, savedToSupabase: false, error: 'An application with this reference number already exists.' };
      }
      return { ok: false, savedToSupabase: false, error: error.message };
    }
    return { ok: true, savedToSupabase: true };
  } catch {
    return { ok: true, savedToSupabase: false, notice: 'Unable to reach Supabase right now; saved locally.' };
  }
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
