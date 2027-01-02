import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_CLASS_IDS = new Set([
  'cls-nursery', 'cls-prep',
  'cls-1', 'cls-2', 'cls-3', 'cls-4', 'cls-5',
  'cls-6', 'cls-7', 'cls-8', 'cls-9', 'cls-10',
]);
const ALLOWED_SECTIONS = new Set(['A', 'B']);
const PK_PHONE_REGEX = /^(\+92|92|0)?3\d{9}$|^0\d{2,3}\d{6,8}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function hasValidGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.length > 10);
}

function getSupabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { url, key };
}

function hasSupabaseServerConfig(): boolean {
  const { url, key } = getSupabaseEnv();
  return Boolean(url.startsWith('https://') && key.length > 15);
}

function getSupabaseProjectHost(): string | null {
  const { url } = getSupabaseEnv();
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

function getSupabaseClient(): SupabaseClient | null {
  if (!hasSupabaseServerConfig()) return null;
  const { url, key } = getSupabaseEnv();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let cachedTableProbe: { at: number; ready: boolean; hint?: string } | null = null;

async function probeSupabaseTables(forceRefresh = false): Promise<{ ready: boolean; hint?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ready: false, hint: 'Supabase credentials are not configured on the server.' };

  if (!forceRefresh && cachedTableProbe && Date.now() - cachedTableProbe.at < 8000) {
    return { ready: cachedTableProbe.ready, hint: cachedTableProbe.hint };
  }

  try {
    const { error: classesErr } = await sb.from('classes').select('id').limit(1);
    if (classesErr) {
      const missing = classesErr.code === 'PGRST205' || classesErr.code === '42P01';
      const hint = missing
        ? 'Connected to Supabase, but table public.classes does not exist yet. Run the SQL setup script in Supabase SQL Editor.'
        : classesErr.message;
      cachedTableProbe = { at: Date.now(), ready: false, hint };
      return { ready: false, hint };
    }

    const { error: appsErr } = await sb.from('admission_applications').select('id').limit(1);
    if (appsErr) {
      const missing = appsErr.code === 'PGRST205' || appsErr.code === '42P01';
      if (missing) {
        const hint = 'Connected to Supabase, but table public.admission_applications does not exist yet. Run the SQL setup script in Supabase SQL Editor.';
        cachedTableProbe = { at: Date.now(), ready: false, hint };
        return { ready: false, hint };
      }
      // Note: 42501 (permission denied for select under strict insert-only RLS) means the table DOES exist!
      if (appsErr.code !== '42501') {
        cachedTableProbe = { at: Date.now(), ready: false, hint: appsErr.message };
        return { ready: false, hint: appsErr.message };
      }
    }

    cachedTableProbe = { at: Date.now(), ready: true };
    return { ready: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to reach Supabase project.';
    cachedTableProbe = { at: Date.now(), ready: false, hint: msg };
    return { ready: false, hint: msg };
  }
}

function getGeminiClient(): GoogleGenAI | null {
  if (!hasValidGeminiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Honest integration status endpoint (never exposes secrets)
  app.get('/api/status', async (req, res) => {
    const geminiConfigured = hasValidGeminiKey();
    const supabaseConfigured = hasSupabaseServerConfig();
    const forceRefresh = req.query.refresh === '1';
    const probe = supabaseConfigured
      ? await probeSupabaseTables(forceRefresh)
      : { ready: false, hint: undefined };

    res.json({
      school: 'Government Girls High School, Okhli Mohla',
      mode: supabaseConfigured && probe.ready ? 'supabase' : 'demo',
      geminiConfigured,
      geminiModel: process.env.GEMINI_MODEL || 'gemini-helium',
      supabaseConfigured,
      supabaseTablesReady: probe.ready,
      supabaseProjectHost: getSupabaseProjectHost(),
      supabaseHint: probe.hint,
      policies: {
        girlsOnlyStudents: true,
        femaleOnlyStaff: true,
        defaultMonthlyFeePkr: 20,
      },
    });
  });

  // Validated admission booking submission endpoint -> persists to Supabase public.admission_applications
  app.post('/api/admissions', async (req, res) => {
    const body = req.body ?? {};
    const errors: string[] = [];

    const studentName = String(body.studentName ?? '').trim().slice(0, 120);
    const guardianName = String(body.guardianName ?? '').trim().slice(0, 120);
    const gender = String(body.gender ?? 'Female').trim();
    const dateOfBirth = String(body.dateOfBirth ?? '').trim();
    const parentContact = String(body.parentContact ?? '').trim().slice(0, 30);
    const parentEmail = String(body.parentEmail ?? '').trim().toLowerCase().slice(0, 160);
    const whatsapp = String(body.whatsapp ?? '').trim().slice(0, 30);
    const address = String(body.address ?? '').trim().slice(0, 300);
    const classId = String(body.classId ?? '').trim();
    const preferredSection = String(body.preferredSection ?? 'A').trim().toUpperCase();
    const previousSchool = String(body.previousSchool ?? '').trim().slice(0, 160);
    const previousClass = String(body.previousClass ?? '').trim().slice(0, 60);
    const admissionDate = String(body.admissionDate ?? '').trim() || new Date().toISOString().slice(0, 10);
    const bFormDocName = String(body.bFormDocName ?? '').trim().replace(/[^\w.\-\s()]/g, '').slice(0, 120);
    const guardianConsent = Boolean(body.guardianConsent);
    const rawRef = String(body.referenceNo ?? '').trim().toUpperCase();

    if (gender.toLowerCase() !== 'female') {
      errors.push('Government Girls High School, Okhli Mohla enrolls female students only.');
    }
    if (!studentName) errors.push('Student full name is required.');
    if (!guardianName) errors.push('Father / Guardian name is required.');
    if (!address) errors.push('Home address is required.');
    if (!ISO_DATE_REGEX.test(dateOfBirth)) {
      errors.push('Enter a valid date of birth (YYYY-MM-DD).');
    } else if (dateOfBirth > new Date().toISOString().slice(0, 10)) {
      errors.push('Date of birth cannot be in the future.');
    }
    if (!PK_PHONE_REGEX.test(parentContact.replace(/[\s-]/g, ''))) {
      errors.push('Enter a valid Pakistani parent contact number (e.g. 0302-3456782).');
    }
    if (whatsapp && !PK_PHONE_REGEX.test(whatsapp.replace(/[\s-]/g, ''))) {
      errors.push('Enter a valid Pakistani WhatsApp number.');
    }
    if (parentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) {
      errors.push('Enter a valid parent email address.');
    }
    if (!ALLOWED_CLASS_IDS.has(classId)) {
      errors.push('Selected class level is invalid.');
    }
    if (!ALLOWED_SECTIONS.has(preferredSection)) {
      errors.push('Preferred section must be A or B.');
    }
    if (!guardianConsent) {
      errors.push('Guardian consent is required.');
    }

    if (errors.length > 0) {
      return res.status(400).json({ ok: false, error: errors[0], errors });
    }

    const referenceNo = /^ADM-\d{4}-[A-Z0-9-]+$/.test(rawRef)
      ? rawRef
      : `ADM-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

    const safeAdmissionDate = ISO_DATE_REGEX.test(admissionDate)
      ? admissionDate
      : new Date().toISOString().slice(0, 10);

    const sb = getSupabaseClient();
    if (!sb) {
      return res.status(202).json({
        ok: true,
        savedToSupabase: false,
        code: 'SUPABASE_NOT_CONFIGURED',
        referenceNo,
        message: 'Supabase credentials are not configured; application saved locally.',
      });
    }

    try {
      // Insert without .select() so strict insert-only RLS policies succeed without exposing other records
      const { error } = await sb.from('admission_applications').insert([
        {
          reference_no: referenceNo,
          student_name: studentName,
          gender: 'Female',
          date_of_birth: dateOfBirth,
          guardian_name: guardianName,
          parent_contact: parentContact,
          parent_email: parentEmail || null,
          whatsapp: whatsapp || null,
          address,
          class_id: classId,
          preferred_section: preferredSection,
          previous_school: previousSchool || null,
          previous_class: previousClass || null,
          admission_date: safeAdmissionDate,
          b_form_path: bFormDocName || null,
          guardian_consent: true,
          status: 'pending',
        },
      ]);

      if (error) {
        if (error.code === 'PGRST205' || error.code === '42P01') {
          cachedTableProbe = {
            at: Date.now(),
            ready: false,
            hint: 'Table public.admission_applications does not exist yet. Run the SQL setup script in Supabase SQL Editor.',
          };
          return res.status(202).json({
            ok: true,
            savedToSupabase: false,
            code: 'TABLE_MISSING',
            referenceNo,
            message: 'Supabase is connected, but the admission tables have not been created yet. Run the SQL script in Settings > Database Setup.',
          });
        }
        if (error.code === '23505') {
          return res.status(409).json({
            ok: false,
            error: 'An application with this reference number already exists.',
          });
        }
        console.error('Supabase admission insert error:', error.code, error.message);
        return res.status(502).json({
          ok: false,
          error: 'Could not save to Supabase database. Please check table permissions and RLS policies.',
        });
      }

      cachedTableProbe = { at: Date.now(), ready: true };
      return res.status(201).json({
        ok: true,
        savedToSupabase: true,
        referenceNo,
        message: 'Admission booking saved to Supabase database.',
      });
    } catch (err: unknown) {
      console.error('Supabase admission unexpected error:', err instanceof Error ? err.message : err);
      return res.status(502).json({
        ok: false,
        error: 'Unable to reach Supabase right now. Please try again shortly.',
      });
    }
  });

  // Safe public admission tracking endpoint (returns non-PII status fields only)
  app.get('/api/admissions/track/:refNo', async (req, res) => {
    const refNo = String(req.params.refNo ?? '').trim().toUpperCase();
    if (!/^ADM-\d{4}-[A-Z0-9-]+$/.test(refNo)) {
      return res.status(400).json({ ok: false, error: 'Invalid reference number format.' });
    }

    const sb = getSupabaseClient();
    if (!sb) {
      return res.status(503).json({ ok: false, code: 'SUPABASE_NOT_CONFIGURED' });
    }

    try {
      const { data, error } = await sb.rpc('track_admission_status', { ref_no: refNo });
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883' || error.code === 'PGRST205') {
          return res.status(404).json({ ok: false, code: 'RPC_MISSING' });
        }
        return res.status(502).json({ ok: false, error: 'Unable to check Supabase status.' });
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) return res.status(404).json({ ok: false, notFound: true });
      return res.json({
        ok: true,
        application: {
          referenceNo: row.reference_no,
          classId: row.class_id,
          preferredSection: row.preferred_section,
          status: row.status,
          submittedAt: row.submitted_at,
          rejectionReason: row.rejection_reason || undefined,
          savedToSupabase: true,
        },
      });
    } catch {
      return res.status(502).json({ ok: false, error: 'Unable to check Supabase status.' });
    }
  });

  // Server-side validation endpoint for girls-only student and female-only staff rules
  app.post('/api/validate/enrollment', (req, res) => {
    const { type, gender, name, phone } = req.body ?? {};
    const errors: string[] = [];

    if (type !== 'student' && type !== 'teacher' && type !== 'staff') {
      errors.push('Invalid profile type.');
    }
    if (String(gender ?? '').trim().toLowerCase() !== 'female') {
      errors.push(
        type === 'student'
          ? 'Government Girls High School, Okhli Mohla enrolls female students only.'
          : 'School policy permits female teachers and female staff profiles only.'
      );
    }
    if (!String(name ?? '').trim()) {
      errors.push('Full name is required.');
    }
    if (phone && !PK_PHONE_REGEX.test(String(phone).replace(/[\s-]/g, ''))) {
      errors.push('Enter a valid Pakistani phone number.');
    }

    if (errors.length > 0) {
      return res.status(400).json({ valid: false, errors });
    }
    return res.json({ valid: true, errors: [] });
  });

  // Server-side Gemini AI Performance Analyzer endpoint using Interactions API
  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const { scope, label, language, subjects, attendancePct, totalStudents } = req.body ?? {};

      if (!Array.isArray(subjects) || subjects.length === 0) {
        return res.status(400).json({
          error: 'No recorded subject exam marks were provided for analysis.',
        });
      }

      const sanitizedSubjects = subjects.slice(0, 16).map((s: Record<string, unknown>) => ({
        subject: String(s.subject ?? '').slice(0, 60),
        averagePct: Number(s.averagePct ?? s.percentage ?? 0),
        obtainedMarks: Number(s.obtainedMarks ?? 0),
        totalMarks: Number(s.totalMarks ?? 100),
      }));

      const targetLang = language === 'ur' ? 'Urdu' : 'English';
      const ai = getGeminiClient();

      if (!ai) {
        return res.status(503).json({
          error: 'Gemini API is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets to enable live AI analysis.',
          code: 'GEMINI_NOT_CONFIGURED',
        });
      }

      const model = process.env.GEMINI_MODEL || 'gemini-helium';
      const prompt = [
        `You are an academic advisor for Government Girls High School, Okhli Mohla (a Pakistani girls high school).`,
        `Write the response in ${targetLang}.`,
        `Analyze ONLY the real performance data below. Do NOT invent any grades, marks, or attendance numbers.`,
        `Scope: ${scope === 'class' ? 'Class Summary' : 'Individual Student'} — ${String(label ?? '').slice(0, 120)}`,
        scope === 'class' ? `Students analyzed: ${Number(totalStudents || 0)}` : '',
        attendancePct !== undefined ? `Recorded Attendance Rate: ${Number(attendancePct)}%` : '',
        `Recorded Subject Scores: ${JSON.stringify(sanitizedSubjects)}`,
        `Provide strictly a JSON object with keys: "summary" (2 concise sentences), "strongSubjects" (array of strings from the data), "weakSubjects" (array of strings from the data), and "recommendations" (array of 3 practical study actions).`,
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        store: false,
        system_instruction:
          'Return concise, encouraging, factual educational guidance grounded strictly in the provided marks and attendance values.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              strongSubjects: { type: 'array', items: { type: 'string' } },
              weakSubjects: { type: 'array', items: { type: 'string' } },
              recommendations: { type: 'array', items: { type: 'string' } },
            },
            required: ['summary', 'strongSubjects', 'weakSubjects', 'recommendations'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'The AI model returned an empty response. Please try again.',
        });
      }

      const parsed = JSON.parse(rawText);
      return res.json({
        source: 'gemini',
        model,
        analysis: parsed,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unexpected server error during AI analysis.';
      console.error('Gemini analyze error:', message);
      return res.status(500).json({
        error: 'Unable to complete live Gemini analysis right now.',
        details: message,
      });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SchoolMate AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SchoolMate AI server:', err);
  process.exit(1);
});
