import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActivityLog,
  AdmissionApplication,
  AttendanceRecord,
  AuthUser,
  DeviceViewMode,
  Exam,
  ExamMark,
  FeeInvoice,
  FemaleStaff,
  Language,
  NotificationItem,
  PaymentRecord,
  ReviewItem,
  SchoolDatabase,
  SchoolSettings,
  ScreenId,
  Student,
  Teacher,
  ThemeId,
  WeeklyProgressRecord,
} from '../types/school';
import { createDemoDatabase, CURRENT_BILLING_MONTH, DEMO_REVIEWER_AVATARS, TODAY_DATE } from '../utils/schoolData';
import {
  checkDuplicateApplication,
  checkDuplicateStudent,
  generateAdmissionNumber,
  generateReceiptNumber,
  generateReferenceNumber,
  generateRollNumber,
  isFemaleGender,
  upsertAttendanceBatch,
  validateEmail,
  validateWeeklyProgress,
} from '../utils/schoolRules';
import { getTranslations } from '../utils/i18n';
import {
  createStudentInSupabase,
  deleteStudentInSupabase,
  deleteWeeklyProgressInSupabase,
  fetchSchoolDataFromSupabase,
  getSupabaseClient,
  getSupabaseHost,
  isSupabaseConfigured,
  loadCurrentSupabaseUser,
  probeSupabaseDirect,
  recordFeePaymentInSupabase,
  resetPasswordSupabase,
  signInWithSupabase,
  signOutSupabase,
  signUpWithSupabase,
  submitAdmissionDirect,
  updateAdmissionStatusInSupabase,
  updateFeeInvoiceDueDateInSupabase,
  updateStudentInSupabase,
  upsertAttendanceBatchInSupabase,
  upsertFeeInvoiceInSupabase,
  upsertWeeklyProgressInSupabase,
} from '../utils/supabaseClient';

const STORAGE_DB_KEY = 'schoolmate_ai_demo_db_v1';
const STORAGE_THEME_KEY = 'schoolmate_ai_theme_v1';
const STORAGE_LANG_KEY = 'schoolmate_ai_lang_v1';
const STORAGE_DEVICE_KEY = 'schoolmate_ai_device_v1';

const GUEST_USER: AuthUser = {
  id: 'usr-guest',
  name: 'Guest Visitor',
  email: '',
  role: 'parent',
  linkedStudentIds: [],
  avatarInitials: 'GV',
  isDemo: true,
};

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export interface ServerStatus {
  mode: 'demo' | 'supabase';
  geminiConfigured: boolean;
  geminiModel: string;
  supabaseConfigured: boolean;
  supabaseTablesReady: boolean;
  supabaseProjectHost: string | null;
  supabaseHint?: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

function loadInitialDb(): SchoolDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SchoolDatabase;
      if (parsed?.students?.length && parsed?.classes?.length && parsed?.settings) {
        return {
          ...parsed,
          weeklyProgress: Array.isArray(parsed.weeklyProgress) ? parsed.weeklyProgress : [],
          reviews: Array.isArray(parsed.reviews)
            ? parsed.reviews.map((rev) =>
                !rev.avatarUrl && DEMO_REVIEWER_AVATARS[rev.id]
                  ? { ...rev, avatarUrl: DEMO_REVIEWER_AVATARS[rev.id] }
                  : rev
              )
            : [],
        };
      }
    }
  } catch {
    // ignore corrupt localStorage
  }
  return createDemoDatabase();
}

interface SchoolContextValue {
  db: SchoolDatabase;
  activeScreen: ScreenId;
  setActiveScreen: (screen: ScreenId) => void;
  studentClassFilter: string;
  setStudentClassFilter: (classId: string) => void;
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: ReturnType<typeof getTranslations>;
  deviceView: DeviceViewMode;
  setDeviceView: (mode: DeviceViewMode) => void;
  currentUser: AuthUser;
  authReady: boolean;
  supabaseLoading: boolean;
  supabaseSyncError: string | null;
  refreshSupabaseData: () => Promise<void>;
  authModalOpen: boolean;
  authModalTab: 'login' | 'signup';
  openAuthModal: (tab?: 'login' | 'signup') => void;
  closeAuthModal: () => void;
  loginWithCredentials: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUpPublic: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; needsEmailConfirm?: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  toasts: ToastMessage[];
  addToast: (text: string, kind?: ToastMessage['kind']) => void;
  dismissToast: (id: string) => void;
  confirmDialog: ConfirmOptions | null;
  requestConfirm: (options: ConfirmOptions) => void;
  closeConfirm: () => void;
  serverStatus: ServerStatus;
  refreshServerStatus: () => Promise<void>;
  unreadNotificationsCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  // CRUD Mutations
  updateSettings: (patch: Partial<SchoolSettings>) => void;
  addStudent: (student: Omit<Student, 'id' | 'gender'>) => Promise<{ ok: boolean; error?: string; student?: Student }>;
  updateStudent: (student: Student) => Promise<{ ok: boolean; error?: string }>;
  deleteStudent: (studentId: string) => Promise<{ ok: boolean; error?: string }>;
  submitAdmission: (
    data: Omit<AdmissionApplication, 'id' | 'referenceNo' | 'status' | 'submittedAt' | 'gender'>
  ) => Promise<{
    ok: boolean;
    error?: string;
    application?: AdmissionApplication;
    savedToSupabase?: boolean;
    notice?: string;
  }>;
  updateApplicationStatus: (
    appId: string,
    status: AdmissionApplication['status'],
    reason?: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    student?: Student;
  }>;
  addTeacher: (teacher: Omit<Teacher, 'id' | 'gender'>) => { ok: boolean; error?: string };
  updateTeacher: (teacher: Teacher) => { ok: boolean; error?: string };
  deleteTeacher: (teacherId: string) => void;
  addFemaleStaff: (staff: Omit<FemaleStaff, 'id' | 'gender'>) => { ok: boolean; error?: string };
  deleteFemaleStaff: (staffId: string) => void;
  updateClassDetails: (classId: string, patch: { sections?: string[]; subjects?: string[]; teacherIds?: string[] }) => void;
  saveAttendanceBatch: (records: AttendanceRecord[]) => Promise<{ ok: boolean; error?: string }>;
  createOrUpdateFeeInvoice: (input: {
    studentId: string;
    billingMonth: string;
    monthlyFee: number;
    admissionFee: number;
    dueDate: string;
  }) => Promise<{ ok: boolean; error?: string; invoice?: FeeInvoice }>;
  updateFeeInvoiceDueDate: (invoiceId: string, dueDate: string) => Promise<{ ok: boolean; error?: string }>;
  recordFeePayment: (
    invoiceId: string,
    amount: number,
    method: PaymentRecord['method'],
    note?: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    payment?: PaymentRecord;
  }>;
  saveWeeklyProgress: (
    input: Omit<WeeklyProgressRecord, 'id' | 'updatedAt'>
  ) => Promise<{ ok: boolean; error?: string; record?: WeeklyProgressRecord }>;
  deleteWeeklyProgress: (id: string) => Promise<{ ok: boolean; error?: string }>;
  addExam: (exam: Omit<Exam, 'id'>) => void;
  saveExamMarksBatch: (examId: string, entries: Array<{ studentId: string; obtainedMarks: number }>) => {
    ok: boolean;
    error?: string;
  };
  submitReview: (review: Omit<ReviewItem, 'id' | 'date' | 'approved'>) => void;
  moderateReview: (reviewId: string, approved: boolean) => void;
  deleteReview: (reviewId: string) => void;
  resetDemoData: () => void;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);

export const SchoolProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<SchoolDatabase>(() => loadInitialDb());
  const [activeScreen, setActiveScreen] = useState<ScreenId>('dashboard');
  const [studentClassFilter, setStudentClassFilter] = useState<string>('all');

  const [theme, setThemeState] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY) as ThemeId | null;
      if (saved && ['light-pink', 'light-orange', 'dark-blue', 'light-blue'].includes(saved)) {
        return saved;
      }
    } catch {
      // ignore restricted storage
    }
    return 'light-blue';
  });

  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY) as Language | null;
      return saved === 'ur' ? 'ur' : 'en';
    } catch {
      return 'en';
    }
  });

  const [deviceView, setDeviceViewState] = useState<DeviceViewMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_DEVICE_KEY) as DeviceViewMode | null;
      if (saved && ['auto', 'mobile', 'tablet', 'laptop'].includes(saved)) return saved;
    } catch {
      // ignore restricted storage
    }
    return 'auto';
  });

  const [currentUser, setCurrentUser] = useState<AuthUser>(GUEST_USER);
  const [authReady, setAuthReady] = useState(false);
  const [supabaseLoading, setSupabaseLoading] = useState(false);
  const [supabaseSyncError, setSupabaseSyncError] = useState<string | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'signup'>('login');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmOptions | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerStatus>({
    mode: isSupabaseConfigured ? 'supabase' : 'demo',
    geminiConfigured: false,
    geminiModel: 'gemini-helium',
    supabaseConfigured: isSupabaseConfigured,
    supabaseTablesReady: false,
    supabaseProjectHost: getSupabaseHost(),
  });

  const isRealAuthRef = useRef(false);
  isRealAuthRef.current = !currentUser.isDemo;

  // Sync theme and RTL direction to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (theme === 'dark-blue') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('lang', language);
    root.setAttribute('dir', language === 'ur' ? 'rtl' : 'ltr');
    try {
      localStorage.setItem(STORAGE_LANG_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DEVICE_KEY, deviceView);
    } catch {
      // ignore storage errors
    }
  }, [deviceView]);

  // Only persist preview demo database locally when signed out — never store real Supabase PII in localStorage
  useEffect(() => {
    if (!currentUser.isDemo) return;
    try {
      localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
    } catch {
      // ignore storage quota errors gracefully
    }
  }, [db, currentUser.isDemo]);

  const addToast = useCallback((text: string, kind: ToastMessage['kind'] = 'success') => {
    const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Load real school records from Supabase when signed in via Supabase Auth (never mixes or inserts demo data)
  const refreshSupabaseData = useCallback(async () => {
    if (!isRealAuthRef.current) return;
    setSupabaseLoading(true);
    setSupabaseSyncError(null);
    try {
      const result = await fetchSchoolDataFromSupabase();
      if (result.errors.length > 0) {
        const msg = result.errors.join(' · ');
        setSupabaseSyncError(msg);
        addToast(`Failed to load some Supabase records: ${msg}`, 'error');
      }
      setDb((prev) => ({
        ...prev,
        students: result.students,
        applications: result.applications,
        attendance: result.attendance,
        invoices: result.invoices,
        payments: result.payments,
        weeklyProgress: result.weeklyProgress,
      }));
    } finally {
      setSupabaseLoading(false);
    }
  }, [addToast]);

  // Restore real Supabase Auth session & listen to auth changes
  useEffect(() => {
    let active = true;
    const sb = getSupabaseClient();
    if (!sb) {
      setAuthReady(true);
      return;
    }

    const hydrateSession = async () => {
      try {
        const user = await loadCurrentSupabaseUser();
        if (!active) return;
        if (user) {
          setCurrentUser(user);
          isRealAuthRef.current = true;
          await refreshSupabaseData();
        } else {
          setCurrentUser(GUEST_USER);
          isRealAuthRef.current = false;
        }
      } finally {
        if (active) setAuthReady(true);
      }
    };

    void hydrateSession();

    const { data: authSub } = sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setCurrentUser(GUEST_USER);
        isRealAuthRef.current = false;
        setSupabaseSyncError(null);
        setDb(loadInitialDb());
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void (async () => {
          const user = await loadCurrentSupabaseUser();
          if (!active || !user) return;
          setCurrentUser(user);
          isRealAuthRef.current = true;
          if (event === 'SIGNED_IN') {
            await refreshSupabaseData();
          }
        })();
      }
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [refreshSupabaseData]);

  // Fetch honest server configuration status (Gemini & Supabase), falling back cleanly on static hosts like GitHub Pages
  const refreshServerStatus = useCallback(async (force = false) => {
    try {
      const r = await fetch(force ? '/api/status?refresh=1' : '/api/status');
      const ct = r.headers.get('content-type') || '';
      if (r.ok && ct.includes('application/json')) {
        const data = await r.json();
        if (data) {
          setServerStatus({
            mode: data.mode === 'supabase' ? 'supabase' : 'demo',
            geminiConfigured: Boolean(data.geminiConfigured),
            geminiModel: String(data.geminiModel || 'gemini-helium'),
            supabaseConfigured: Boolean(data.supabaseConfigured),
            supabaseTablesReady: Boolean(data.supabaseTablesReady),
            supabaseProjectHost: data.supabaseProjectHost ? String(data.supabaseProjectHost) : null,
            supabaseHint: data.supabaseHint ? String(data.supabaseHint) : undefined,
          });
          return;
        }
      }
    } catch {
      // Running on static host (e.g. GitHub Pages) without Express /api backend
    }

    if (isSupabaseConfigured) {
      const probe = await probeSupabaseDirect();
      setServerStatus({
        mode: probe.ready ? 'supabase' : 'demo',
        geminiConfigured: false,
        geminiModel: 'gemini-helium',
        supabaseConfigured: true,
        supabaseTablesReady: probe.ready,
        supabaseProjectHost: getSupabaseHost(),
        supabaseHint: probe.hint,
      });
    }
  }, []);

  useEffect(() => {
    void refreshServerStatus(false);
  }, [refreshServerStatus]);

  const logActivity = useCallback(
    (action: string, category: ActivityLog['category'], prevLogs: ActivityLog[]): ActivityLog[] => [
      {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        action,
        actor: currentUser.name,
        category,
        timestamp: new Date().toLocaleString('en-PK', {
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
      ...prevLogs.slice(0, 49),
    ],
    [currentUser.name]
  );

  const pushNotification = useCallback(
    (
      category: NotificationItem['category'],
      title: string,
      titleUr: string,
      message: string,
      messageUr: string,
      prev: NotificationItem[]
    ): NotificationItem[] => [
      {
        id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        category,
        title,
        titleUr,
        message,
        messageUr,
        date: TODAY_DATE,
        read: false,
      },
      ...prev.slice(0, 39),
    ],
    []
  );

  const setTheme = useCallback((tId: ThemeId) => setThemeState(tId), []);
  const setLanguage = useCallback((l: Language) => setLanguageState(l), []);
  const setDeviceView = useCallback((m: DeviceViewMode) => setDeviceViewState(m), []);

  const openAuthModal = useCallback((tab: 'login' | 'signup' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  const loginWithCredentials = useCallback(
    async (email: string, password: string) => {
      if (!email.trim() || !validateEmail(email)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (!password) {
        return { ok: false, error: 'Please enter your password.' };
      }
      const res = await signInWithSupabase(email, password);
      if (!res.ok || !res.user) {
        return { ok: false, error: res.error || 'Unable to sign in.' };
      }
      setCurrentUser(res.user);
      isRealAuthRef.current = true;
      setAuthModalOpen(false);
      await refreshSupabaseData();
      addToast(`Signed in as ${res.user.name} (${res.user.role})`, 'success');
      return { ok: true };
    },
    [addToast, refreshSupabaseData]
  );

  // Public sign-ups always become parent role via Supabase trigger/defaults — never admin
  const signUpPublic = useCallback(
    async (name: string, email: string, password: string) => {
      if (!name.trim()) return { ok: false, error: 'Full name is required.' };
      if (!validateEmail(email)) return { ok: false, error: 'Valid email address is required.' };
      if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };

      const res = await signUpWithSupabase(name, email, password);
      if (!res.ok) {
        return { ok: false, error: res.error || 'Unable to create account.' };
      }
      if (res.needsEmailConfirm) {
        addToast('Account created! Please check your email to confirm before signing in.', 'info');
        return { ok: true, needsEmailConfirm: true };
      }
      if (res.user) {
        setCurrentUser(res.user);
        isRealAuthRef.current = true;
        setAuthModalOpen(false);
        await refreshSupabaseData();
        addToast(`Account created and signed in as ${res.user.name}.`, 'success');
      }
      return { ok: true };
    },
    [addToast, refreshSupabaseData]
  );

  const resetPassword = useCallback(async (email: string) => {
    if (!validateEmail(email)) return { ok: false, error: 'Enter a valid email address.' };
    return resetPasswordSupabase(email);
  }, []);

  const logout = useCallback(async () => {
    await signOutSupabase();
    setCurrentUser(GUEST_USER);
    isRealAuthRef.current = false;
    setSupabaseSyncError(null);
    setDb(loadInitialDb());
    addToast('Signed out of your Supabase account.', 'info');
  }, [addToast]);

  const requestConfirm = useCallback((options: ConfirmOptions) => setConfirmDialog(options), []);
  const closeConfirm = useCallback(() => setConfirmDialog(null), []);

  const markNotificationRead = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<SchoolSettings>) => {
      if (currentUser.role !== 'admin') {
        addToast('Only administrators can change school settings.', 'error');
        return;
      }
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
        activityLogs: logActivity('Updated school configuration settings', 'settings', prev.activityLogs),
      }));
      addToast('School settings saved.', 'success');
    },
    [addToast, currentUser.role, logActivity]
  );

  const requireAuthForWrite = useCallback((): string | null => {
    if (currentUser.isDemo || !currentUser.email) {
      return 'Please sign in with an authorized Supabase account to save changes.';
    }
    return null;
  }, [currentUser.email, currentUser.isDemo]);

  const addStudent = useCallback(
    async (studentData: Omit<Student, 'id' | 'gender'>) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      if (currentUser.role !== 'admin') {
        const msg = 'Only administrators can add student records.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }
      if (studentData.parentEmail && !validateEmail(studentData.parentEmail)) {
        const msg = 'Please enter a valid parent email address.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }

      const res = await createStudentInSupabase(studentData);
      if (!res.ok || !res.student) {
        const msg = res.error || 'Failed to save student to Supabase.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }

      setDb((prev) => ({
        ...prev,
        students: [res.student!, ...prev.students],
        activityLogs: logActivity(`Added student to Supabase: ${res.student!.name}`, 'student', prev.activityLogs),
      }));
      addToast(`Saved ${res.student.name} to Supabase.`, 'success');
      return { ok: true, student: res.student };
    },
    [addToast, currentUser.role, logActivity, requireAuthForWrite]
  );

  const updateStudent = useCallback(
    async (student: Student) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      if (!isFemaleGender(student.gender)) {
        return { ok: false, error: 'Only female students may be enrolled at this girls-only school.' };
      }
      if (student.parentEmail && !validateEmail(student.parentEmail)) {
        return { ok: false, error: 'Please enter a valid parent email address.' };
      }

      const res = await updateStudentInSupabase({ ...student, gender: 'Female' });
      if (!res.ok) {
        const msg = res.error || 'Failed to update student in Supabase.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }

      setDb((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === student.id ? { ...student, gender: 'Female' } : s)),
        activityLogs: logActivity(`Updated student profile: ${student.name}`, 'student', prev.activityLogs),
      }));
      addToast(`Updated ${student.name} in Supabase.`, 'success');
      return { ok: true };
    },
    [addToast, logActivity, requireAuthForWrite]
  );

  const deleteStudent = useCallback(
    async (studentId: string) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      if (currentUser.role !== 'admin') {
        const msg = 'Only administrators can delete student records.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }
      const res = await deleteStudentInSupabase(studentId);
      if (!res.ok) {
        const msg = res.error || 'Failed to delete student from Supabase.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }
      setDb((prev) => {
        const target = prev.students.find((s) => s.id === studentId);
        return {
          ...prev,
          students: prev.students.filter((s) => s.id !== studentId),
          invoices: prev.invoices.filter((i) => i.studentId !== studentId),
          payments: prev.payments.filter((p) => p.studentId !== studentId),
          attendance: prev.attendance.filter((a) => a.studentId !== studentId),
          marks: prev.marks.filter((m) => m.studentId !== studentId),
          weeklyProgress: prev.weeklyProgress.filter((w) => w.studentId !== studentId),
          activityLogs: logActivity(
            `Removed student record: ${target?.name ?? studentId}`,
            'student',
            prev.activityLogs
          ),
        };
      });
      addToast('Student record deleted from Supabase.', 'info');
      return { ok: true };
    },
    [addToast, currentUser.role, logActivity, requireAuthForWrite]
  );

  const submitAdmission = useCallback(
    async (data: Omit<AdmissionApplication, 'id' | 'referenceNo' | 'status' | 'submittedAt' | 'gender'>) => {
      if (data.parentEmail && !validateEmail(data.parentEmail)) {
        return { ok: false, error: 'Please enter a valid parent email address.' };
      }
      if (
        checkDuplicateApplication(db.applications, {
          studentName: data.studentName,
          dateOfBirth: data.dateOfBirth,
          guardianName: data.guardianName,
        })
      ) {
        return { ok: false, error: 'An active admission application already exists for this student.' };
      }
      if (
        checkDuplicateStudent(db.students, {
          name: data.studentName,
          dateOfBirth: data.dateOfBirth,
          guardianName: data.guardianName,
        })
      ) {
        return { ok: false, error: 'This student is already enrolled in the school.' };
      }

      const referenceNo = generateReferenceNumber(db.applications);
      let savedToSupabase = false;
      let notice: string | undefined;
      let apiHandled = false;

      try {
        const resp = await fetch('/api/admissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            referenceNo,
            studentName: data.studentName,
            gender: 'Female',
            dateOfBirth: data.dateOfBirth,
            guardianName: data.guardianName,
            parentContact: data.parentContact,
            parentEmail: data.parentEmail,
            whatsapp: data.whatsapp,
            address: data.address,
            classId: data.classId,
            preferredSection: data.preferredSection,
            previousSchool: data.previousSchool,
            previousClass: data.previousClass,
            admissionDate: data.admissionDate,
            bFormDocName: data.bFormDocName,
            guardianConsent: data.guardianConsent,
          }),
        });

        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          apiHandled = true;
          const payload = await resp.json().catch(() => ({}));
          if (!resp.ok || !payload?.savedToSupabase) {
            return {
              ok: false,
              error: String(payload?.error || payload?.message || 'Could not save admission application to Supabase.'),
            };
          }
          savedToSupabase = true;
          setServerStatus((prev) => ({
            ...prev,
            mode: 'supabase',
            supabaseTablesReady: true,
            supabaseHint: undefined,
          }));
        }
      } catch {
        // Static host fallback handled below
      }

      if (!apiHandled) {
        const direct = await submitAdmissionDirect({
          referenceNo,
          studentName: data.studentName,
          dateOfBirth: data.dateOfBirth,
          guardianName: data.guardianName,
          parentContact: data.parentContact,
          parentEmail: data.parentEmail,
          whatsapp: data.whatsapp,
          address: data.address,
          classId: data.classId,
          preferredSection: data.preferredSection,
          previousSchool: data.previousSchool,
          previousClass: data.previousClass,
          admissionDate: data.admissionDate,
          bFormDocName: data.bFormDocName,
          guardianConsent: data.guardianConsent,
        });
        if (!direct.ok || !direct.savedToSupabase) {
          return { ok: false, error: direct.error || 'Could not save admission application to Supabase.' };
        }
        savedToSupabase = true;
        notice = direct.notice;
        setServerStatus((prev) => ({
          ...prev,
          mode: 'supabase',
          supabaseTablesReady: true,
          supabaseHint: undefined,
        }));
      }

      const application: AdmissionApplication = {
        ...data,
        id: `app-${Date.now()}`,
        referenceNo,
        gender: 'Female',
        status: 'pending',
        submittedAt: new Date().toISOString(),
        savedToSupabase,
      };

      setDb((prev) => ({
        ...prev,
        applications: [application, ...prev.applications],
        notifications: pushNotification(
          'admission',
          `New Admission Application: ${referenceNo}`,
          `نئی داخلہ درخواست: ${referenceNo}`,
          `${application.studentName} applied for admission (saved to Supabase).`,
          `${application.studentName} نے داخلے کے لیے درخواست دی ہے۔`,
          prev.notifications
        ),
        activityLogs: logActivity(
          `Submitted online admission ${referenceNo} for ${application.studentName} [Supabase]`,
          'admission',
          prev.activityLogs
        ),
      }));

      addToast(`Saved to Supabase! Reference: ${referenceNo}`, 'success');
      return { ok: true, application, savedToSupabase, notice };
    },
    [addToast, db.applications, db.students, logActivity, pushNotification]
  );

  const updateApplicationStatus = useCallback(
    async (appId: string, status: AdmissionApplication['status'], reason?: string) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      if (currentUser.role !== 'admin') {
        const msg = 'Only authorized school administrators can review admissions.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }

      const app = db.applications.find((a) => a.id === appId);
      if (!app) return { ok: false, error: 'Application not found.' };

      if (status === 'approved') {
        if (app.status === 'approved') return { ok: true };
        const admissionNo = generateAdmissionNumber(db.students);
        const rollNo = generateRollNumber(db.students, app.classId, app.preferredSection);

        const stuRes = await createStudentInSupabase({
          admissionNo,
          rollNo,
          name: app.studentName,
          guardianName: app.guardianName,
          dateOfBirth: app.dateOfBirth,
          classId: app.classId,
          section: app.preferredSection,
          parentContact: app.parentContact,
          parentEmail: app.parentEmail,
          whatsapp: app.whatsapp,
          address: app.address,
          admissionDate: app.admissionDate || TODAY_DATE,
          bFormNo: app.bFormDocName,
          previousSchool: app.previousSchool,
          previousClass: app.previousClass,
          isDemo: false,
        });
        if (!stuRes.ok || !stuRes.student) {
          const msg = stuRes.error || 'Failed to create enrolled student in Supabase.';
          addToast(msg, 'error');
          return { ok: false, error: msg };
        }

        const invRes = await upsertFeeInvoiceInSupabase({
          studentId: stuRes.student.id,
          billingMonth: CURRENT_BILLING_MONTH,
          monthlyFee: db.settings.monthlyFee,
          admissionFee: db.settings.admissionFee,
          dueDate: `${CURRENT_BILLING_MONTH}-28`,
        });
        if (!invRes.ok || !invRes.invoice) {
          addToast(
            `Student created, but failed to create initial invoice: ${invRes.error || 'Unknown error'}`,
            'error'
          );
        }

        const statusRes = await updateAdmissionStatusInSupabase(appId, 'approved');
        if (!statusRes.ok) {
          addToast(statusRes.error || 'Student created, but failed to update application status.', 'error');
          return { ok: false, error: statusRes.error };
        }

        setDb((prev) => ({
          ...prev,
          students: [stuRes.student!, ...prev.students],
          invoices: invRes.invoice ? [invRes.invoice, ...prev.invoices] : prev.invoices,
          applications: prev.applications.map((a) =>
            a.id === appId
              ? {
                  ...a,
                  status: 'approved',
                  reviewedAt: new Date().toISOString(),
                  generatedAdmissionNo: admissionNo,
                  generatedRollNo: rollNo,
                  rejectionReason: undefined,
                }
              : a
          ),
          notifications: pushNotification(
            'admission',
            `Admission Approved: ${app.studentName}`,
            `داخلہ منظور: ${app.studentName}`,
            `Assigned ${admissionNo} (Roll ${rollNo}) and saved to Supabase.`,
            `داخلہ نمبر ${admissionNo} جاری کر دیا گیا اور Supabase میں محفوظ ہو گیا۔`,
            prev.notifications
          ),
          activityLogs: logActivity(
            `Approved admission ${app.referenceNo} -> ${admissionNo} (${app.studentName}) [Supabase]`,
            'admission',
            prev.activityLogs
          ),
        }));

        addToast(`Approved ${app.studentName} (${admissionNo}) in Supabase.`, 'success');
        return { ok: true, student: stuRes.student };
      }

      const res = await updateAdmissionStatusInSupabase(appId, status, reason);
      if (!res.ok) {
        addToast(res.error || 'Failed to update application status in Supabase.', 'error');
        return { ok: false, error: res.error };
      }

      setDb((prev) => ({
        ...prev,
        applications: prev.applications.map((a) =>
          a.id === appId
            ? {
                ...a,
                status,
                reviewedAt: new Date().toISOString(),
                rejectionReason: status === 'rejected' ? reason : undefined,
              }
            : a
        ),
        activityLogs: logActivity(
          `Updated admission ${app.referenceNo} status to ${status} [Supabase]`,
          'admission',
          prev.activityLogs
        ),
      }));
      addToast(`Application updated to ${status.replace('_', ' ')} in Supabase.`, 'success');
      return { ok: true };
    },
    [addToast, currentUser.role, db.applications, db.settings.admissionFee, db.settings.monthlyFee, db.students, logActivity, pushNotification, requireAuthForWrite]
  );

  const addTeacher = useCallback(
    (teacher: Omit<Teacher, 'id' | 'gender'>) => {
      if (currentUser.role !== 'admin') {
        return { ok: false, error: 'Only administrators can add faculty records.' };
      }
      const newTeacher: Teacher = {
        ...teacher,
        id: `tch-${Date.now()}`,
        gender: 'Female',
      };
      setDb((prev) => ({
        ...prev,
        teachers: [...prev.teachers, newTeacher],
        classes: prev.classes.map((c) =>
          newTeacher.assignedClassIds.includes(c.id) && !c.teacherIds.includes(newTeacher.id)
            ? { ...c, teacherIds: [...c.teacherIds, newTeacher.id] }
            : c
        ),
        activityLogs: logActivity(`Added female teacher: ${newTeacher.name}`, 'teacher', prev.activityLogs),
      }));
      addToast(`Added ${newTeacher.name}`, 'success');
      return { ok: true };
    },
    [addToast, currentUser.role, logActivity]
  );

  const updateTeacher = useCallback(
    (teacher: Teacher) => {
      if (!isFemaleGender(teacher.gender)) {
        return { ok: false, error: 'Only female teachers are permitted by school policy.' };
      }
      setDb((prev) => ({
        ...prev,
        teachers: prev.teachers.map((t) => (t.id === teacher.id ? { ...teacher, gender: 'Female' } : t)),
        classes: prev.classes.map((c) => {
          const shouldInclude = teacher.assignedClassIds.includes(c.id);
          const hasIt = c.teacherIds.includes(teacher.id);
          if (shouldInclude && !hasIt) return { ...c, teacherIds: [...c.teacherIds, teacher.id] };
          if (!shouldInclude && hasIt) return { ...c, teacherIds: c.teacherIds.filter((id) => id !== teacher.id) };
          return c;
        }),
        activityLogs: logActivity(`Updated teacher profile: ${teacher.name}`, 'teacher', prev.activityLogs),
      }));
      addToast(`Updated ${teacher.name}`, 'success');
      return { ok: true };
    },
    [addToast, logActivity]
  );

  const deleteTeacher = useCallback(
    (teacherId: string) => {
      if (currentUser.role !== 'admin') {
        addToast('Only administrators can delete faculty records.', 'error');
        return;
      }
      setDb((prev) => {
        const target = prev.teachers.find((t) => t.id === teacherId);
        return {
          ...prev,
          teachers: prev.teachers.filter((t) => t.id !== teacherId),
          classes: prev.classes.map((c) => ({
            ...c,
            teacherIds: c.teacherIds.filter((id) => id !== teacherId),
          })),
          activityLogs: logActivity(
            `Removed teacher record: ${target?.name ?? teacherId}`,
            'teacher',
            prev.activityLogs
          ),
        };
      });
      addToast('Teacher profile removed.', 'info');
    },
    [addToast, currentUser.role, logActivity]
  );

  const addFemaleStaff = useCallback(
    (staff: Omit<FemaleStaff, 'id' | 'gender'>) => {
      if (currentUser.role !== 'admin') {
        return { ok: false, error: 'Only administrators can add staff members.' };
      }
      const item: FemaleStaff = { ...staff, id: `stf-${Date.now()}`, gender: 'Female' };
      setDb((prev) => ({
        ...prev,
        femaleStaff: [...prev.femaleStaff, item],
        activityLogs: logActivity(`Added non-teaching female staff: ${item.name}`, 'teacher', prev.activityLogs),
      }));
      addToast(`Added ${item.name}`, 'success');
      return { ok: true };
    },
    [addToast, currentUser.role, logActivity]
  );

  const deleteFemaleStaff = useCallback(
    (staffId: string) => {
      setDb((prev) => ({
        ...prev,
        femaleStaff: prev.femaleStaff.filter((s) => s.id !== staffId),
      }));
      addToast('Staff record removed.', 'info');
    },
    [addToast]
  );

  const updateClassDetails = useCallback(
    (classId: string, patch: { sections?: string[]; subjects?: string[]; teacherIds?: string[] }) => {
      setDb((prev) => ({
        ...prev,
        classes: prev.classes.map((c) => (c.id === classId ? { ...c, ...patch } : c)),
        teachers: patch.teacherIds
          ? prev.teachers.map((t) => {
              const shouldAssign = patch.teacherIds!.includes(t.id);
              const assigned = t.assignedClassIds.includes(classId);
              if (shouldAssign && !assigned) return { ...t, assignedClassIds: [...t.assignedClassIds, classId] };
              if (!shouldAssign && assigned) return { ...t, assignedClassIds: t.assignedClassIds.filter((id) => id !== classId) };
              return t;
            })
          : prev.teachers,
        activityLogs: logActivity(`Updated class settings for ${classId}`, 'settings', prev.activityLogs),
      }));
      addToast('Class details updated.', 'success');
    },
    [addToast, logActivity]
  );

  const saveAttendanceBatch = useCallback(
    async (records: AttendanceRecord[]) => {
      if (!records.length) return { ok: false, error: 'No students to save attendance for.' };
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }

      const res = await upsertAttendanceBatchInSupabase(records, currentUser.id);
      if (!res.ok || !res.rows) {
        const msg = res.error || 'Failed to save attendance to Supabase.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }

      setDb((prev) => ({
        ...prev,
        attendance: upsertAttendanceBatch(prev.attendance, res.rows!),
        activityLogs: logActivity(
          `Saved attendance for ${res.rows!.length} students on ${res.rows![0].date} [Supabase]`,
          'attendance',
          prev.activityLogs
        ),
      }));
      addToast(`Attendance saved to Supabase for ${res.rows.length} students.`, 'success');
      return { ok: true };
    },
    [addToast, currentUser.id, logActivity, requireAuthForWrite]
  );

  const createOrUpdateFeeInvoice = useCallback(
    async (input: {
      studentId: string;
      billingMonth: string;
      monthlyFee: number;
      admissionFee: number;
      dueDate: string;
    }) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      if (currentUser.role !== 'admin') {
        const msg = 'Only administrators can create or edit fee invoices.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }
      if (!input.studentId || !/^\d{4}-\d{2}$/.test(input.billingMonth) || !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) {
        return { ok: false, error: 'Select a student, billing month (YYYY-MM), and valid due date.' };
      }

      const res = await upsertFeeInvoiceInSupabase(input);
      if (!res.ok || !res.invoice) {
        const msg = res.error || 'Failed to save fee invoice to Supabase.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }

      setDb((prev) => {
        const existingPaid = prev.payments
          .filter((p) => p.invoiceId === res.invoice!.id)
          .reduce((sum, p) => sum + p.amount, 0);
        const mergedInvoice = { ...res.invoice!, paidAmount: existingPaid };
        const exists = prev.invoices.some((i) => i.id === mergedInvoice.id);
        return {
          ...prev,
          invoices: exists
            ? prev.invoices.map((i) => (i.id === mergedInvoice.id ? mergedInvoice : i))
            : [mergedInvoice, ...prev.invoices],
          activityLogs: logActivity(
            `Saved fee invoice (${mergedInvoice.billingMonth}, due ${mergedInvoice.dueDate}) [Supabase]`,
            'fee',
            prev.activityLogs
          ),
        };
      });
      addToast(`Fee invoice saved to Supabase (due ${input.dueDate}).`, 'success');
      return { ok: true, invoice: res.invoice };
    },
    [addToast, currentUser.role, logActivity, requireAuthForWrite]
  );

  const updateFeeInvoiceDueDate = useCallback(
    async (invoiceId: string, dueDate: string) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        return { ok: false, error: 'Enter a valid due date (YYYY-MM-DD).' };
      }
      const res = await updateFeeInvoiceDueDateInSupabase(invoiceId, dueDate);
      if (!res.ok) {
        const msg = res.error || 'Failed to update due date in Supabase.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }
      setDb((prev) => ({
        ...prev,
        invoices: prev.invoices.map((i) => (i.id === invoiceId ? { ...i, dueDate } : i)),
        activityLogs: logActivity(`Updated invoice due date to ${dueDate} [Supabase]`, 'fee', prev.activityLogs),
      }));
      addToast(`Due date updated to ${dueDate}.`, 'success');
      return { ok: true };
    },
    [addToast, logActivity, requireAuthForWrite]
  );

  const recordFeePayment = useCallback(
    async (invoiceId: string, amount: number, method: PaymentRecord['method'], note?: string) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      if (currentUser.role !== 'admin') {
        const msg = 'Only administrators can record fee payments.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }
      const inv = db.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      const remaining = inv.totalDue - inv.paidAmount;
      if (amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
      if (amount > remaining) return { ok: false, error: `Amount exceeds remaining balance (PKR ${remaining}).` };

      const receiptNo = generateReceiptNumber(db.payments);
      const res = await recordFeePaymentInSupabase({
        receiptNo,
        invoiceId: inv.id,
        studentId: inv.studentId,
        billingMonth: inv.billingMonth,
        amount,
        paymentDate: TODAY_DATE,
        method,
        note,
      });

      if (!res.ok || !res.payment) {
        const msg = res.error || 'Failed to save fee payment to Supabase.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }

      setDb((prev) => {
        const stu = prev.students.find((s) => s.id === inv.studentId);
        return {
          ...prev,
          invoices: prev.invoices.map((i) =>
            i.id === invoiceId ? { ...i, paidAmount: i.paidAmount + amount } : i
          ),
          payments: [res.payment!, ...prev.payments],
          activityLogs: logActivity(
            `Collected PKR ${amount} from ${stu?.name ?? inv.studentId} (${res.payment!.receiptNo}) [Supabase]`,
            'fee',
            prev.activityLogs
          ),
        };
      });

      addToast(`Payment saved to Supabase — Receipt ${res.payment.receiptNo}`, 'success');
      return { ok: true, payment: res.payment };
    },
    [addToast, currentUser.role, db.invoices, db.payments, logActivity, requireAuthForWrite]
  );

  const saveWeeklyProgress = useCallback(
    async (input: Omit<WeeklyProgressRecord, 'id' | 'updatedAt'>) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      const validationErr = validateWeeklyProgress({
        studentId: input.studentId,
        weekStart: input.weekStart,
        weekEnd: input.weekEnd,
        attendanceScore: input.attendanceScore,
        academicScore: input.academicScore,
      });
      if (validationErr) return { ok: false, error: validationErr };

      const res = await upsertWeeklyProgressInSupabase(input, currentUser.id);
      if (!res.ok || !res.record) {
        const msg = res.error || 'Failed to save weekly progress to Supabase.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }

      setDb((prev) => {
        const filtered = prev.weeklyProgress.filter(
          (w) => !(w.studentId === res.record!.studentId && w.weekStart === res.record!.weekStart)
        );
        return {
          ...prev,
          weeklyProgress: [res.record!, ...filtered].sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
          activityLogs: logActivity(
            `Saved weekly progress (${res.record!.weekStart}) [Supabase]`,
            'student',
            prev.activityLogs
          ),
        };
      });
      addToast('Weekly progress saved to Supabase.', 'success');
      return { ok: true, record: res.record };
    },
    [addToast, currentUser.id, logActivity, requireAuthForWrite]
  );

  const deleteWeeklyProgress = useCallback(
    async (id: string) => {
      const authErr = requireAuthForWrite();
      if (authErr) {
        addToast(authErr, 'error');
        return { ok: false, error: authErr };
      }
      const res = await deleteWeeklyProgressInSupabase(id);
      if (!res.ok) {
        const msg = res.error || 'Failed to delete weekly progress record.';
        addToast(msg, 'error');
        return { ok: false, error: msg };
      }
      setDb((prev) => ({
        ...prev,
        weeklyProgress: prev.weeklyProgress.filter((w) => w.id !== id),
      }));
      addToast('Weekly progress entry removed.', 'info');
      return { ok: true };
    },
    [addToast, requireAuthForWrite]
  );

  const addExam = useCallback(
    (exam: Omit<Exam, 'id'>) => {
      const newExam: Exam = { ...exam, id: `exm-${Date.now()}` };
      setDb((prev) => ({
        ...prev,
        exams: [newExam, ...prev.exams],
        notifications: pushNotification(
          'exam',
          `New Exam Scheduled: ${exam.title}`,
          `نیا امتحان مقرر: ${exam.title}`,
          `${exam.subject} on ${exam.examDate} (${exam.totalMarks} marks).`,
          `${exam.subject} بتاریخ ${exam.examDate}۔`,
          prev.notifications
        ),
        activityLogs: logActivity(`Created exam: ${exam.title}`, 'exam', prev.activityLogs),
      }));
      addToast(`Exam "${exam.title}" scheduled.`, 'success');
    },
    [addToast, logActivity, pushNotification]
  );

  const saveExamMarksBatch = useCallback(
    (examId: string, entries: Array<{ studentId: string; obtainedMarks: number }>) => {
      const exam = db.exams.find((e) => e.id === examId);
      if (!exam) return { ok: false, error: 'Exam not found.' };
      for (const entry of entries) {
        if (entry.obtainedMarks < 0 || entry.obtainedMarks > exam.totalMarks) {
          return {
            ok: false,
            error: `Invalid marks (${entry.obtainedMarks}) — must be between 0 and ${exam.totalMarks}.`,
          };
        }
      }

      setDb((prev) => {
        const key = (m: ExamMark) => `${m.examId}::${m.studentId}`;
        const map = new Map<string, ExamMark>();
        for (const m of prev.marks) map.set(key(m), m);
        for (const entry of entries) {
          const item: ExamMark = {
            id: `mrk-${examId}-${entry.studentId}`,
            examId,
            studentId: entry.studentId,
            obtainedMarks: entry.obtainedMarks,
          };
          map.set(key(item), item);
        }
        return {
          ...prev,
          marks: Array.from(map.values()),
          activityLogs: logActivity(
            `Saved ${entries.length} marks entries for ${exam.title}`,
            'exam',
            prev.activityLogs
          ),
        };
      });
      addToast(`Saved marks for ${entries.length} students.`, 'success');
      return { ok: true };
    },
    [addToast, db.exams, logActivity]
  );

  const submitReview = useCallback(
    (review: Omit<ReviewItem, 'id' | 'date' | 'approved'>) => {
      const newReview: ReviewItem = {
        ...review,
        id: `rev-${Date.now()}`,
        date: TODAY_DATE,
        approved: false,
        isDemo: false,
      };
      setDb((prev) => ({
        ...prev,
        reviews: [newReview, ...prev.reviews],
        activityLogs: logActivity(`New review submitted by ${review.name} (pending approval)`, 'review', prev.activityLogs),
      }));
      addToast('Thank you! Your feedback has been submitted for admin approval.', 'success');
    },
    [addToast, logActivity]
  );

  const moderateReview = useCallback(
    (reviewId: string, approved: boolean) => {
      setDb((prev) => ({
        ...prev,
        reviews: prev.reviews.map((r) => (r.id === reviewId ? { ...r, approved } : r)),
        activityLogs: logActivity(`Review ${approved ? 'approved' : 'hidden'} by admin`, 'review', prev.activityLogs),
      }));
      addToast(approved ? 'Review approved for public display.' : 'Review moved to pending.', 'info');
    },
    [addToast, logActivity]
  );

  const deleteReview = useCallback(
    (reviewId: string) => {
      setDb((prev) => ({
        ...prev,
        reviews: prev.reviews.filter((r) => r.id !== reviewId),
      }));
      addToast('Review removed.', 'info');
    },
    [addToast]
  );

  const resetDemoData = useCallback(() => {
    if (!currentUser.isDemo) {
      addToast('Cannot reset Supabase data from demo reset button.', 'error');
      return;
    }
    const fresh = createDemoDatabase();
    setDb(fresh);
    localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(fresh));
    addToast('Local preview demo data reset.', 'info');
  }, [addToast, currentUser.isDemo]);

  const unreadNotificationsCount = useMemo(
    () => db.notifications.filter((n) => !n.read).length,
    [db.notifications]
  );

  const t = useMemo(() => getTranslations(language), [language]);

  const value = useMemo<SchoolContextValue>(
    () => ({
      db,
      activeScreen,
      setActiveScreen,
      studentClassFilter,
      setStudentClassFilter,
      theme,
      setTheme,
      language,
      setLanguage,
      t,
      deviceView,
      setDeviceView,
      currentUser,
      authReady,
      supabaseLoading,
      supabaseSyncError,
      refreshSupabaseData,
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
      loginWithCredentials,
      signUpPublic,
      resetPassword,
      logout,
      toasts,
      addToast,
      dismissToast,
      confirmDialog,
      requestConfirm,
      closeConfirm,
      serverStatus,
      refreshServerStatus: () => refreshServerStatus(true),
      unreadNotificationsCount,
      markNotificationRead,
      markAllNotificationsRead,
      updateSettings,
      addStudent,
      updateStudent,
      deleteStudent,
      submitAdmission,
      updateApplicationStatus,
      addTeacher,
      updateTeacher,
      deleteTeacher,
      addFemaleStaff,
      deleteFemaleStaff,
      updateClassDetails,
      saveAttendanceBatch,
      createOrUpdateFeeInvoice,
      updateFeeInvoiceDueDate,
      recordFeePayment,
      saveWeeklyProgress,
      deleteWeeklyProgress,
      addExam,
      saveExamMarksBatch,
      submitReview,
      moderateReview,
      deleteReview,
      resetDemoData,
    }),
    [
      db,
      activeScreen,
      studentClassFilter,
      theme,
      setTheme,
      language,
      setLanguage,
      t,
      deviceView,
      setDeviceView,
      currentUser,
      authReady,
      supabaseLoading,
      supabaseSyncError,
      refreshSupabaseData,
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
      loginWithCredentials,
      signUpPublic,
      resetPassword,
      logout,
      toasts,
      addToast,
      dismissToast,
      confirmDialog,
      requestConfirm,
      closeConfirm,
      serverStatus,
      refreshServerStatus,
      unreadNotificationsCount,
      markNotificationRead,
      markAllNotificationsRead,
      updateSettings,
      addStudent,
      updateStudent,
      deleteStudent,
      submitAdmission,
      updateApplicationStatus,
      addTeacher,
      updateTeacher,
      deleteTeacher,
      addFemaleStaff,
      deleteFemaleStaff,
      updateClassDetails,
      saveAttendanceBatch,
      createOrUpdateFeeInvoice,
      updateFeeInvoiceDueDate,
      recordFeePayment,
      saveWeeklyProgress,
      deleteWeeklyProgress,
      addExam,
      saveExamMarksBatch,
      submitReview,
      moderateReview,
      deleteReview,
      resetDemoData,
    ]
  );

  return <SchoolContext.Provider value={value}>{children}</SchoolContext.Provider>;
};

export function useSchool() {
  const ctx = useContext(SchoolContext);
  if (!ctx) throw new Error('useSchool must be used inside SchoolProvider');
  return ctx;
}
