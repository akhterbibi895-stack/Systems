import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ActivityLog,
  AdmissionApplication,
  AttendanceRecord,
  AuthUser,
  DeviceViewMode,
  Exam,
  ExamMark,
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
  UserRole,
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
} from '../utils/schoolRules';
import { getTranslations } from '../utils/i18n';
import {
  getSupabaseHost,
  isSupabaseConfigured,
  probeSupabaseDirect,
  submitAdmissionDirect,
} from '../utils/supabaseClient';

const STORAGE_DB_KEY = 'schoolmate_ai_demo_db_v1';
const STORAGE_THEME_KEY = 'schoolmate_ai_theme_v1';
const STORAGE_LANG_KEY = 'schoolmate_ai_lang_v1';
const STORAGE_DEVICE_KEY = 'schoolmate_ai_device_v1';
const STORAGE_AUTH_KEY = 'schoolmate_ai_auth_user_v1';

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
  onConfirm: () => void;
}

export const DEMO_ACCOUNTS: Array<AuthUser & { passwordHint: string }> = [
  {
    id: 'usr-admin',
    name: 'Mrs. Akhter Bibi (Admin)',
    email: 'admin@gghs-okhlimohla.edu.pk',
    role: 'admin',
    avatarInitials: 'AB',
    isDemo: true,
    passwordHint: 'Demo Admin',
  },
  {
    id: 'usr-teacher',
    name: 'Miss Rubina Kausar',
    email: 'rubina.kausar@gghs-okhlimohla.edu.pk',
    role: 'teacher',
    assignedClassIds: ['cls-9', 'cls-10'],
    avatarInitials: 'RK',
    isDemo: true,
    passwordHint: 'Demo Teacher (Class 9–10)',
  },
  {
    id: 'usr-student',
    name: 'Ayesha Siddiqui (Class 10)',
    email: 'student.demo@gghs-okhlimohla.edu.pk',
    role: 'student',
    linkedStudentIds: ['stu-0371'],
    avatarInitials: 'AS',
    isDemo: true,
    passwordHint: 'Demo Student',
  },
  {
    id: 'usr-parent',
    name: 'Muhammad Akram (Parent)',
    email: 'parent.demo@gghs-okhlimohla.edu.pk',
    role: 'parent',
    linkedStudentIds: ['stu-0371', 'stu-0340'],
    avatarInitials: 'MA',
    isDemo: true,
    passwordHint: 'Demo Parent',
  },
];

function loadInitialDb(): SchoolDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SchoolDatabase;
      if (parsed?.students?.length && parsed?.classes?.length && parsed?.settings) {
        return {
          ...parsed,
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
  authModalOpen: boolean;
  authModalTab: 'login' | 'signup';
  openAuthModal: (tab?: 'login' | 'signup') => void;
  closeAuthModal: () => void;
  loginDemo: (account: AuthUser, remember?: boolean) => void;
  loginWithCredentials: (email: string, password: string, remember: boolean) => { ok: boolean; error?: string };
  signUpPublic: (name: string, email: string, password: string, role: Exclude<UserRole, 'admin'>) => { ok: boolean; error?: string };
  logout: () => void;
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
  updateStudent: (student: Student) => { ok: boolean; error?: string };
  deleteStudent: (studentId: string) => void;
  submitAdmission: (
    data: Omit<AdmissionApplication, 'id' | 'referenceNo' | 'status' | 'submittedAt' | 'gender'>
  ) => Promise<{
    ok: boolean;
    error?: string;
    application?: AdmissionApplication;
    savedToSupabase?: boolean;
    notice?: string;
  }>;
  updateApplicationStatus: (appId: string, status: AdmissionApplication['status'], reason?: string) => {
    ok: boolean;
    error?: string;
    student?: Student;
  };
  addTeacher: (teacher: Omit<Teacher, 'id' | 'gender'>) => { ok: boolean; error?: string };
  updateTeacher: (teacher: Teacher) => { ok: boolean; error?: string };
  deleteTeacher: (teacherId: string) => void;
  addFemaleStaff: (staff: Omit<FemaleStaff, 'id' | 'gender'>) => { ok: boolean; error?: string };
  deleteFemaleStaff: (staffId: string) => void;
  updateClassDetails: (classId: string, patch: { sections?: string[]; subjects?: string[]; teacherIds?: string[] }) => void;
  saveAttendanceBatch: (records: AttendanceRecord[]) => void;
  recordFeePayment: (invoiceId: string, amount: number, method: PaymentRecord['method'], note?: string) => {
    ok: boolean;
    error?: string;
    payment?: PaymentRecord;
  };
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

  const [currentUser, setCurrentUser] = useState<AuthUser>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_AUTH_KEY);
      if (saved) return JSON.parse(saved) as AuthUser;
    } catch {
      // ignore
    }
    return DEMO_ACCOUNTS[0];
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'signup'>('login');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmOptions | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerStatus>({
    mode: 'demo',
    geminiConfigured: false,
    geminiModel: 'gemini-helium',
    supabaseConfigured: false,
    supabaseTablesReady: false,
    supabaseProjectHost: null,
  });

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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
    } catch {
      // ignore storage quota errors gracefully
    }
  }, [db]);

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

  const addToast = useCallback((text: string, kind: ToastMessage['kind'] = 'success') => {
    const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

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

  const loginDemo = useCallback(
    (account: AuthUser, remember = true) => {
      setCurrentUser(account);
      if (remember) localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(account));
      setAuthModalOpen(false);
      addToast(`Signed in as ${account.name}`, 'success');
    },
    [addToast]
  );

  const loginWithCredentials = useCallback(
    (email: string, password: string, remember: boolean) => {
      if (!email.trim() || !email.includes('@')) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (password.length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }
      const matched = DEMO_ACCOUNTS.find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
      const user: AuthUser = matched ?? {
        id: `usr-${Date.now()}`,
        name: email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        email: email.trim().toLowerCase(),
        role: 'parent',
        linkedStudentIds: ['stu-0371'],
        avatarInitials: email.slice(0, 2).toUpperCase(),
        isDemo: true,
      };
      loginDemo(user, remember);
      return { ok: true };
    },
    [loginDemo]
  );

  const signUpPublic = useCallback(
    (name: string, email: string, password: string, role: Exclude<UserRole, 'admin'>) => {
      if (!name.trim()) return { ok: false, error: 'Full name is required.' };
      if (!email.includes('@')) return { ok: false, error: 'Valid email address is required.' };
      if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
      const initials = name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0])
        .join('')
        .toUpperCase();
      const user: AuthUser = {
        id: `usr-${Date.now()}`,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        linkedStudentIds: role === 'student' || role === 'parent' ? ['stu-0371'] : undefined,
        assignedClassIds: role === 'teacher' ? ['cls-1', 'cls-2'] : undefined,
        avatarInitials: initials || 'SM',
        isDemo: true,
      };
      loginDemo(user, true);
      return { ok: true };
    },
    [loginDemo]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_AUTH_KEY);
    // Return to public parent demo view so the portal stays browseable without locking the user out
    setCurrentUser({
      id: 'usr-guest',
      name: 'Guest Visitor',
      email: '',
      role: 'parent',
      linkedStudentIds: [],
      avatarInitials: 'GV',
      isDemo: true,
    });
    addToast('Signed out of current session.', 'info');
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

  const updateStudent = useCallback(
    (student: Student) => {
      if (!isFemaleGender(student.gender)) {
        return { ok: false, error: 'Only female students may be enrolled at this girls-only school.' };
      }
      setDb((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === student.id ? { ...student, gender: 'Female' } : s)),
        activityLogs: logActivity(`Updated student profile: ${student.name}`, 'student', prev.activityLogs),
      }));
      addToast(`Updated ${student.name}`, 'success');
      return { ok: true };
    },
    [addToast, logActivity]
  );

  const deleteStudent = useCallback(
    (studentId: string) => {
      if (currentUser.role !== 'admin') {
        addToast('Only administrators can delete student records.', 'error');
        return;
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
          activityLogs: logActivity(
            `Removed student record: ${target?.name ?? studentId}`,
            'student',
            prev.activityLogs
          ),
        };
      });
      addToast('Student record removed.', 'info');
    },
    [addToast, currentUser.role, logActivity]
  );

  const submitAdmission = useCallback(
    async (data: Omit<AdmissionApplication, 'id' | 'referenceNo' | 'status' | 'submittedAt' | 'gender'>) => {
      if (checkDuplicateApplication(db.applications, {
        studentName: data.studentName,
        dateOfBirth: data.dateOfBirth,
        guardianName: data.guardianName,
      })) {
        return { ok: false, error: 'An active admission application already exists for this student.' };
      }
      if (checkDuplicateStudent(db.students, {
        name: data.studentName,
        dateOfBirth: data.dateOfBirth,
        guardianName: data.guardianName,
      })) {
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
          if (!resp.ok) {
            return {
              ok: false,
              error: String(payload?.error || 'Could not submit admission application.'),
            };
          }

          savedToSupabase = Boolean(payload?.savedToSupabase);
          if (!savedToSupabase && payload?.message) {
            notice = String(payload.message);
          }

          if (savedToSupabase) {
            setServerStatus((prev) => ({
              ...prev,
              mode: 'supabase',
              supabaseTablesReady: true,
              supabaseHint: undefined,
            }));
          }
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
        if (!direct.ok) {
          return { ok: false, error: direct.error || 'Could not submit admission application.' };
        }
        savedToSupabase = direct.savedToSupabase;
        notice = direct.notice;
        if (savedToSupabase) {
          setServerStatus((prev) => ({
            ...prev,
            mode: 'supabase',
            supabaseTablesReady: true,
            supabaseHint: undefined,
          }));
        }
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
          `${application.studentName} applied for admission${savedToSupabase ? ' (saved to Supabase)' : ''}.`,
          `${application.studentName} نے داخلے کے لیے درخواست دی ہے۔`,
          prev.notifications
        ),
        activityLogs: logActivity(
          `Submitted online admission ${referenceNo} for ${application.studentName}${savedToSupabase ? ' [Supabase]' : ' [Local]'}`,
          'admission',
          prev.activityLogs
        ),
      }));

      if (savedToSupabase) {
        addToast(`Saved to Supabase! Reference: ${referenceNo}`, 'success');
      } else {
        addToast(`Application saved locally (${referenceNo}). ${notice || ''}`.trim(), 'info');
      }
      return { ok: true, application, savedToSupabase, notice };
    },
    [addToast, db.applications, db.students, logActivity, pushNotification]
  );

  const updateApplicationStatus = useCallback(
    (appId: string, status: AdmissionApplication['status'], reason?: string) => {
      if (currentUser.role !== 'admin') {
        return { ok: false, error: 'Only authorized school administrators can review admissions.' };
      }

      let createdStudent: Student | undefined;

      setDb((prev) => {
        const app = prev.applications.find((a) => a.id === appId);
        if (!app) return prev;

        if (status === 'approved') {
          if (app.status === 'approved') return prev;
          const admissionNo = generateAdmissionNumber(prev.students);
          const rollNo = generateRollNumber(prev.students, app.classId, app.preferredSection);
          const newStudentId = `stu-${Date.now()}`;
          createdStudent = {
            id: newStudentId,
            admissionNo,
            rollNo,
            name: app.studentName,
            guardianName: app.guardianName,
            gender: 'Female',
            dateOfBirth: app.dateOfBirth,
            classId: app.classId,
            section: app.preferredSection,
            parentContact: app.parentContact,
            whatsapp: app.whatsapp,
            address: app.address,
            admissionDate: app.admissionDate || TODAY_DATE,
            photoDataUrl: app.photoDataUrl,
            previousSchool: app.previousSchool,
            previousClass: app.previousClass,
            isDemo: false,
          };

          const monthlyFee = prev.settings.monthlyFee;
          const admissionFee = prev.settings.admissionFee;
          const newInvoice = {
            id: `inv-${CURRENT_BILLING_MONTH}-${newStudentId}`,
            studentId: newStudentId,
            billingMonth: CURRENT_BILLING_MONTH,
            monthlyFee,
            admissionFee,
            totalDue: monthlyFee + admissionFee,
            dueDate: `${CURRENT_BILLING_MONTH}-28`,
            paidAmount: 0,
          };

          return {
            ...prev,
            students: [createdStudent, ...prev.students],
            invoices: [newInvoice, ...prev.invoices],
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
              `Assigned ${admissionNo} (Roll ${rollNo}) and generated PKR ${monthlyFee} monthly invoice.`,
              `داخلہ نمبر ${admissionNo} جاری کر دیا گیا اور ماہانہ فیس انوائس بنائی گئی۔`,
              prev.notifications
            ),
            activityLogs: logActivity(
              `Approved admission ${app.referenceNo} -> ${admissionNo} (${app.studentName})`,
              'admission',
              prev.activityLogs
            ),
          };
        }

        return {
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
            `Updated admission ${app.referenceNo} status to ${status}`,
            'admission',
            prev.activityLogs
          ),
        };
      });

      addToast(`Application updated to ${status.replace('_', ' ')}.`, 'success');
      return { ok: true, student: createdStudent };
    },
    [addToast, currentUser.role, logActivity, pushNotification]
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
    (records: AttendanceRecord[]) => {
      if (!records.length) return;
      setDb((prev) => ({
        ...prev,
        attendance: upsertAttendanceBatch(prev.attendance, records),
        activityLogs: logActivity(
          `Saved attendance for ${records.length} students on ${records[0].date}`,
          'attendance',
          prev.activityLogs
        ),
      }));
      addToast(`Attendance saved for ${records.length} students.`, 'success');
    },
    [addToast, logActivity]
  );

  const recordFeePayment = useCallback(
    (invoiceId: string, amount: number, method: PaymentRecord['method'], note?: string) => {
      const inv = db.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      const remaining = inv.totalDue - inv.paidAmount;
      if (amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
      if (amount > remaining) return { ok: false, error: `Amount exceeds remaining balance (PKR ${remaining}).` };

      const payment: PaymentRecord = {
        id: `pay-${Date.now()}`,
        receiptNo: generateReceiptNumber(db.payments),
        invoiceId: inv.id,
        studentId: inv.studentId,
        billingMonth: inv.billingMonth,
        amount,
        paymentDate: TODAY_DATE,
        method,
        note,
      };

      setDb((prev) => {
        const stu = prev.students.find((s) => s.id === inv.studentId);
        return {
          ...prev,
          invoices: prev.invoices.map((i) =>
            i.id === invoiceId ? { ...i, paidAmount: i.paidAmount + amount } : i
          ),
          payments: [payment, ...prev.payments],
          activityLogs: logActivity(
            `Collected PKR ${amount} from ${stu?.name ?? inv.studentId} (${payment.receiptNo})`,
            'fee',
            prev.activityLogs
          ),
        };
      });

      addToast(`Payment recorded — Receipt ${payment.receiptNo}`, 'success');
      return { ok: true, payment };
    },
    [addToast, db.invoices, db.payments, logActivity]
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
    const fresh = createDemoDatabase();
    setDb(fresh);
    localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(fresh));
    addToast('Demo data reset to 400 female students, 17 female teachers, and PKR 8,000 billing.', 'info');
  }, [addToast]);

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
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
      loginDemo,
      loginWithCredentials,
      signUpPublic,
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
      recordFeePayment,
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
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
      loginDemo,
      loginWithCredentials,
      signUpPublic,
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
      recordFeePayment,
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
