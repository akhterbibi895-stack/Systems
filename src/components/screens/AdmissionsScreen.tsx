import React, { useState } from 'react';
import { CheckCircle2, CloudCheck, Database, Loader2, Printer, Search, XCircle } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { AdmissionApplication } from '../../types/school';
import { TODAY_DATE } from '../../utils/schoolData';
import { formatPKR, validateEmail, validatePakistaniPhone } from '../../utils/schoolRules';
import { trackAdmissionDirect } from '../../utils/supabaseClient';
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  ScreenHeader,
  SegmentedTabs,
  Select,
  Textarea,
} from '../ui/Primitives';

const INITIAL_FORM = {
  studentName: '',
  dateOfBirth: '',
  photoDataUrl: '',
  guardianName: '',
  parentContact: '',
  parentEmail: '',
  whatsapp: '',
  address: '',
  classId: 'cls-1',
  preferredSection: 'A',
  previousSchool: '',
  previousClass: '',
  admissionDate: TODAY_DATE,
  bFormDocName: '',
  guardianConsent: false,
};

export const AdmissionsScreen: React.FC = () => {
  const { db, language, t, currentUser, serverStatus, submitAdmission, updateApplicationStatus, addToast } = useSchool();
  const [tab, setTab] = useState<'apply' | 'track' | 'review'>('apply');
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<AdmissionApplication | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string>('');

  const [trackRef, setTrackRef] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [trackedResult, setTrackedResult] = useState<Partial<AdmissionApplication> | null | undefined>(undefined);

  const [rejectModalApp, setRejectModalApp] = useState<AdmissionApplication | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const pendingCount = db.applications.filter((a) => a.status === 'pending' || a.status === 'under_review').length;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Student photo must be an image file (JPG/PNG).');
      return;
    }
    if (file.size > 1_500_000) {
      setFormError('Student photo must be smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, photoDataUrl: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitNotice('');

    if (!form.studentName.trim() || !form.guardianName.trim() || !form.dateOfBirth || !form.address.trim()) {
      setFormError('Please fill in all required student and guardian fields.');
      return;
    }
    if (!validatePakistaniPhone(form.parentContact)) {
      setFormError('Please enter a valid Pakistani contact number (e.g. 0302-3456782).');
      return;
    }
    if (form.whatsapp && !validatePakistaniPhone(form.whatsapp)) {
      setFormError('Please enter a valid Pakistani WhatsApp number.');
      return;
    }
    if (form.parentEmail.trim() && !validateEmail(form.parentEmail)) {
      setFormError('Please enter a valid parent / guardian email address.');
      return;
    }
    if (form.dateOfBirth > TODAY_DATE) {
      setFormError('Date of birth cannot be in the future.');
      return;
    }
    if (!form.guardianConsent) {
      setFormError('Please tick the guardian consent checkbox before submitting.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitAdmission({
        studentName: form.studentName.trim(),
        dateOfBirth: form.dateOfBirth,
        photoDataUrl: form.photoDataUrl || undefined,
        guardianName: form.guardianName.trim(),
        parentContact: form.parentContact.trim(),
        parentEmail: form.parentEmail.trim().toLowerCase() || undefined,
        whatsapp: form.whatsapp.trim() || undefined,
        address: form.address.trim(),
        classId: form.classId,
        preferredSection: form.preferredSection,
        previousSchool: form.previousSchool.trim() || undefined,
        previousClass: form.previousClass.trim() || undefined,
        admissionDate: form.admissionDate,
        bFormDocName: form.bFormDocName || undefined,
        guardianConsent: true,
      });

      if (!res.ok) {
        setFormError(res.error || 'Could not submit application.');
        return;
      }
      setSubmittedApp(res.application || null);
      setSubmitNotice(res.notice || '');
      setForm(INITIAL_FORM);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = trackRef.trim().toUpperCase();
    if (!q) return;

    setIsTracking(true);
    try {
      if (serverStatus.supabaseConfigured && serverStatus.supabaseTablesReady) {
        let fetchedFromApi = false;
        try {
          const resp = await fetch(`/api/admissions/track/${encodeURIComponent(q)}`);
          const ct = resp.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            fetchedFromApi = true;
            if (resp.ok) {
              const data = await resp.json();
              if (data?.application) {
                setTrackedResult(data.application);
                return;
              }
            }
          }
        } catch {
          // Static host fallback below
        }

        if (!fetchedFromApi) {
          const direct = await trackAdmissionDirect(q);
          if (direct) {
            setTrackedResult(direct);
            return;
          }
        }
      }
    } finally {
      setIsTracking(false);
    }

    const found = db.applications.find((a) => a.referenceNo.toUpperCase() === q);
    setTrackedResult(found || null);
  };

  const getClassName = (id: string) => {
    const c = db.classes.find((x) => x.id === id);
    return c ? (language === 'ur' ? c.nameUr : c.name) : id;
  };

  const statusTone = (status: AdmissionApplication['status']) =>
    status === 'approved'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
      : status === 'rejected'
      ? 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
      : status === 'under_review'
      ? 'text-blue-700 bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
      : 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.admissions.title}
        subtitle={t.admissions.subtitle}
        actions={
          <SegmentedTabs
            activeId={tab}
            onChange={(id) => setTab(id as 'apply' | 'track' | 'review')}
            tabs={[
              { id: 'apply', label: t.admissions.applyTab },
              { id: 'track', label: t.admissions.trackTab },
              { id: 'review', label: t.admissions.reviewTab, count: pendingCount },
            ]}
          />
        }
      />

      {tab === 'apply' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="p-5 lg:col-span-2">
            {submittedApp ? (
              <div className="print-only-area space-y-4 py-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                      Application Submitted Successfully
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Save your reference number to track admission approval status.
                    </p>
                  </div>
                </div>
                <div className="p-4 rounded-xl theme-subtle border theme-border grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Reference Number</div>
                    <div className="font-mono-num font-bold text-lg text-[var(--accent)]">
                      {submittedApp.referenceNo}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Student Name</div>
                    <div className="font-semibold text-[var(--text-primary)]">{submittedApp.studentName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Class Applied</div>
                    <div className="text-[var(--text-primary)]">{getClassName(submittedApp.classId)} ({submittedApp.preferredSection})</div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Database Sync</div>
                    <div className={`inline-flex items-center gap-1.5 font-medium text-xs mt-0.5 ${
                      submittedApp.savedToSupabase ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                    }`}>
                      {submittedApp.savedToSupabase ? (
                        <>
                          <CloudCheck className="w-4 h-4" />
                          <span>Saved to Supabase</span>
                        </>
                      ) : (
                        <>
                          <Database className="w-4 h-4" />
                          <span>Saved locally (table setup pending)</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {!submittedApp.savedToSupabase && submitNotice && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2 no-print">
                    <span>{submitNotice}</span>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 no-print">
                  <Button variant="primary" onClick={() => window.print()}>
                    <Printer className="w-4 h-4" />
                    Print Confirmation
                  </Button>
                  <Button onClick={() => {
                    setTrackRef(submittedApp.referenceNo);
                    setTrackedResult(submittedApp);
                    setTab('track');
                  }}>
                    Track Application
                  </Button>
                  <Button variant="ghost" onClick={() => { setSubmittedApp(null); setSubmitNotice(''); }}>
                    Submit Another
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {formError && (
                  <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Student Full Name" htmlFor="adm-name" required />
                    <Input
                      id="adm-name"
                      value={form.studentName}
                      onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                      placeholder="e.g. Ayesha Noor"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel label="Gender (Fixed)" htmlFor="adm-gender" />
                    <Input id="adm-gender" value="Female" readOnly disabled className="opacity-75 font-medium" />
                  </div>
                  <div>
                    <FieldLabel label="Date of Birth" htmlFor="adm-dob" required />
                    <Input
                      id="adm-dob"
                      type="date"
                      value={form.dateOfBirth}
                      onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel label="Father / Guardian Name" htmlFor="adm-guardian" required />
                    <Input
                      id="adm-guardian"
                      value={form.guardianName}
                      onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                      placeholder="e.g. Muhammad Tariq"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel label="Parent Contact Number" htmlFor="adm-phone" required />
                    <Input
                      id="adm-phone"
                      value={form.parentContact}
                      onChange={(e) => setForm({ ...form, parentContact: e.target.value })}
                      placeholder="0302-3456782"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel label="WhatsApp Number (Optional)" htmlFor="adm-wa" />
                    <Input
                      id="adm-wa"
                      value={form.whatsapp}
                      onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                      placeholder="0302-3456782"
                    />
                  </div>
                  <div>
                    <FieldLabel label="Parent / Guardian Email (Optional)" htmlFor="adm-parent-email" />
                    <Input
                      id="adm-parent-email"
                      type="email"
                      value={form.parentEmail}
                      onChange={(e) => setForm({ ...form, parentEmail: e.target.value })}
                      placeholder="parent@example.com"
                    />
                  </div>
                  <div>
                    <FieldLabel label="Class Applying For" htmlFor="adm-class" required />
                    <Select
                      id="adm-class"
                      value={form.classId}
                      onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    >
                      {db.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {language === 'ur' ? c.nameUr : c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <FieldLabel label="Preferred Section" htmlFor="adm-sec" />
                    <Select
                      id="adm-sec"
                      value={form.preferredSection}
                      onChange={(e) => setForm({ ...form, preferredSection: e.target.value })}
                    >
                      <option value="A">Section A</option>
                      <option value="B">Section B</option>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel label="Previous School (Optional)" htmlFor="adm-prev-sch" />
                    <Input
                      id="adm-prev-sch"
                      value={form.previousSchool}
                      onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Previous Class (Optional)" htmlFor="adm-prev-cls" />
                    <Input
                      id="adm-prev-cls"
                      value={form.previousClass}
                      onChange={(e) => setForm({ ...form, previousClass: e.target.value })}
                    />
                  </div>
                  <div>
                    <FieldLabel label="Admission Date" htmlFor="adm-date" />
                    <Input
                      id="adm-date"
                      type="date"
                      value={form.admissionDate}
                      onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
                    />
                  </div>
                  <div>
                    <FieldLabel label="B-Form / Birth Certificate (Optional)" htmlFor="adm-bform" />
                    <Input
                      id="adm-bform"
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) => setForm({ ...form, bFormDocName: e.target.files?.[0]?.name || '' })}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel label="Home Address" htmlFor="adm-addr" required />
                  <Textarea
                    id="adm-addr"
                    rows={2}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Street, Mohalla, City"
                    required
                  />
                </div>

                <div>
                  <FieldLabel label="Student Photo (Optional, max 1.5 MB)" htmlFor="adm-photo" />
                  <Input id="adm-photo" type="file" accept="image/*" onChange={handlePhotoUpload} />
                  {form.photoDataUrl && (
                    <img
                      src={form.photoDataUrl}
                      alt="Uploaded student preview"
                      className="mt-2 w-16 h-16 rounded-lg object-cover border theme-border"
                    />
                  )}
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer p-3 rounded-lg theme-subtle">
                  <input
                    type="checkbox"
                    checked={form.guardianConsent}
                    onChange={(e) => setForm({ ...form, guardianConsent: e.target.checked })}
                    className="mt-0.5 rounded"
                  />
                  <span>{t.admissions.consentLabel}</span>
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button type="submit" variant="primary" disabled={isSubmitting}>
                    {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSubmitting ? 'Saving...' : t.admissions.submitBtn}</span>
                  </Button>
                  <Button type="button" variant="secondary" disabled={isSubmitting} onClick={() => { setForm(INITIAL_FORM); setFormError(''); }}>
                    {t.admissions.resetBtn}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setTab('track')}>
                    {t.admissions.trackBtn}
                  </Button>
                </div>
              </form>
            )}
          </Card>

          <Card className="p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Admission Fee & Instructions</h2>
            <div className={`p-3 rounded-lg border text-xs space-y-1 ${
              serverStatus.supabaseConfigured && serverStatus.supabaseTablesReady
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200'
            }`}>
              <div className="flex items-center gap-1.5 font-semibold">
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {serverStatus.supabaseConfigured && serverStatus.supabaseTablesReady
                    ? 'Supabase Live Backend Active'
                    : serverStatus.supabaseConfigured
                    ? 'Supabase Connected — Table Setup Needed'
                    : 'Local Demo Storage'}
                </span>
              </div>
            </div>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between py-2 border-b theme-border">
                <span className="text-[var(--text-secondary)]">Monthly Tuition Fee</span>
                <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                  {formatPKR(db.settings.monthlyFee)}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b theme-border">
                <span className="text-[var(--text-secondary)]">Admission Fee</span>
                <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                  {formatPKR(db.settings.admissionFee)}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[var(--text-secondary)]">Eligibility</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">Female Students Only</span>
              </div>
            </div>
            <ol className="text-xs text-[var(--text-secondary)] space-y-2 list-decimal ps-4">
              <li>Submit accurate student and guardian details online.</li>
              <li>Save the generated reference number (e.g. ADM-2026-1003).</li>
              <li>School Admin reviews the application and approves or requests clarification.</li>
              <li>Upon approval, unique admission & roll numbers plus the first monthly fee invoice are generated automatically.</li>
            </ol>
          </Card>
        </div>
      )}

      {tab === 'track' && (
        <Card className="p-5 max-w-2xl">
          <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1">Track Application Status</h2>
          <p className="text-xs text-[var(--text-secondary)] mb-4">
            Enter your reference number to check status safely without exposing other students' records.
          </p>
          <form onSubmit={handleTrack} className="flex gap-2">
            <Input
              aria-label="Application reference number"
              placeholder="e.g. ADM-2026-1001"
              value={trackRef}
              onChange={(e) => setTrackRef(e.target.value)}
            />
            <Button type="submit" variant="primary" disabled={isTracking}>
              {isTracking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Check
            </Button>
          </form>

          {trackedResult === null && (
            <div className="mt-4 p-3 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs">
              No application matched reference number "{trackRef}".
            </div>
          )}
          {trackedResult && (
            <div className="mt-4 p-4 rounded-xl theme-subtle border theme-border space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-mono-num font-bold text-[var(--text-primary)]">{trackedResult.referenceNo}</span>
                <span className={`px-2.5 py-0.5 text-xs font-medium rounded-md border capitalize ${statusTone(trackedResult.status || 'pending')}`}>
                  {(trackedResult.status || 'pending').replace('_', ' ')}
                </span>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Class: {getClassName(trackedResult.classId || 'cls-1')} · Submitted: {(trackedResult.submittedAt || '').slice(0, 10)}
              </div>
              {trackedResult.savedToSupabase && (
                <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                  <CloudCheck className="w-3.5 h-3.5" />
                  <span>Verified in Supabase database</span>
                </div>
              )}
              {trackedResult.generatedAdmissionNo && (
                <div className="text-xs font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                  Admission No: {trackedResult.generatedAdmissionNo} · Roll No: {trackedResult.generatedRollNo}
                </div>
              )}
              {trackedResult.rejectionReason && (
                <div className="text-xs text-rose-700 dark:text-rose-400">
                  Reason: {trackedResult.rejectionReason}
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {tab === 'review' && (
        currentUser.role !== 'admin' ? (
          <EmptyState
            title="Administrator Access Required"
            description="Only authorized school administrators can review, approve, or reject admission applications. Sign in with the Admin demo account to test approval."
          />
        ) : db.applications.length === 0 ? (
          <EmptyState title="No Applications" description="Submitted online admissions will appear here." />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="theme-subtle border-b theme-border text-xs text-[var(--text-secondary)]">
                    <th className="py-3 px-4 text-start font-medium">Reference</th>
                    <th className="py-3 px-4 text-start font-medium">Applicant (Female)</th>
                    <th className="py-3 px-4 text-start font-medium">Guardian / Phone</th>
                    <th className="py-3 px-4 text-start font-medium">Class</th>
                    <th className="py-3 px-4 text-start font-medium">Status</th>
                    <th className="py-3 px-4 text-end font-medium">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {db.applications.map((app) => (
                    <tr key={app.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {app.referenceNo}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--text-primary)]">{app.studentName}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">DOB {app.dateOfBirth}</div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="text-[var(--text-primary)]">{app.guardianName}</div>
                        <div className="font-mono-num text-[var(--text-muted)]">{app.parentContact}</div>
                        {app.parentEmail && (
                          <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[180px]">{app.parentEmail}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {getClassName(app.classId)} ({app.preferredSection})
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 text-xs font-medium rounded-md border capitalize ${statusTone(app.status)}`}>
                          {app.status.replace('_', ' ')}
                        </span>
                        {app.generatedAdmissionNo && (
                          <div className="text-[10px] font-mono-num text-[var(--text-muted)] mt-0.5">
                            {app.generatedAdmissionNo}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {app.status !== 'approved' && app.status !== 'rejected' && (
                            <>
                              {app.status === 'pending' && (
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    const res = await updateApplicationStatus(app.id, 'under_review');
                                    if (!res.ok) addToast(res.error || 'Failed to update status', 'error');
                                  }}
                                >
                                  Review
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={async () => {
                                  const res = await updateApplicationStatus(app.id, 'approved');
                                  if (!res.ok) addToast(res.error || 'Failed to approve', 'error');
                                }}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {t.approve}
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => {
                                  setRejectModalApp(app);
                                  setRejectReason('');
                                }}
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                {t.reject}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      )}

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectModalApp)}
        onClose={() => setRejectModalApp(null)}
        title="Reject Admission Application"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Provide a brief reason for rejecting <strong>{rejectModalApp?.studentName}</strong>.
          </p>
          <Textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Incomplete B-Form documentation or class capacity reached."
          />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRejectModalApp(null)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!rejectModalApp) return;
                const res = await updateApplicationStatus(
                  rejectModalApp.id,
                  'rejected',
                  rejectReason.trim() || 'Requirements not met'
                );
                if (res.ok) setRejectModalApp(null);
              }}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
