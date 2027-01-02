export type ScreenId =
  | 'dashboard'
  | 'students'
  | 'admissions'
  | 'teachers'
  | 'classes'
  | 'attendance'
  | 'fees'
  | 'exams'
  | 'ai_reports'
  | 'reviews'
  | 'settings';

export type ThemeId = 'light-pink' | 'light-orange' | 'dark-blue' | 'light-blue';
export type Language = 'en' | 'ur';
export type DeviceViewMode = 'auto' | 'mobile' | 'tablet' | 'laptop';
export type UserRole = 'admin' | 'teacher' | 'student' | 'parent';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'leave';
export type ApplicationStatus = 'pending' | 'under_review' | 'approved' | 'rejected';
export type FeeStatus = 'paid' | 'partial' | 'unpaid';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  assignedClassIds?: string[];
  linkedStudentIds?: string[];
  avatarInitials: string;
  isDemo: boolean;
}

export interface ClassLevel {
  id: string;
  name: string;
  nameUr: string;
  order: number;
  initialCount: number;
  sections: string[];
  subjects: string[];
  teacherIds: string[];
}

export interface Student {
  id: string;
  admissionNo: string;
  rollNo: string;
  name: string;
  guardianName: string;
  gender: 'Female';
  dateOfBirth: string;
  classId: string;
  section: string;
  parentContact: string;
  parentEmail?: string;
  whatsapp?: string;
  address: string;
  admissionDate: string;
  photoDataUrl?: string;
  bFormNo?: string;
  previousSchool?: string;
  previousClass?: string;
  isDemo?: boolean;
}

export interface Teacher {
  id: string;
  name: string;
  gender: 'Female';
  email: string;
  phone: string;
  qualification: string;
  subject: string;
  assignedClassIds: string[];
  joiningDate: string;
  photoDataUrl?: string;
  isDemo?: boolean;
}

export interface FemaleStaff {
  id: string;
  name: string;
  gender: 'Female';
  roleTitle: string;
  phone: string;
  joiningDate: string;
  shift: string;
  isDemo?: boolean;
}

export interface AdmissionApplication {
  id: string;
  referenceNo: string;
  studentName: string;
  gender: 'Female';
  dateOfBirth: string;
  photoDataUrl?: string;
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
  status: ApplicationStatus;
  submittedAt: string;
  reviewedAt?: string;
  rejectionReason?: string;
  generatedAdmissionNo?: string;
  generatedRollNo?: string;
  savedToSupabase?: boolean;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  classId: string;
  section: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
}

export interface FeeInvoice {
  id: string;
  studentId: string;
  billingMonth: string; // YYYY-MM
  monthlyFee: number;
  admissionFee: number;
  totalDue: number;
  dueDate: string;
  paidAmount: number;
}

export interface PaymentRecord {
  id: string;
  receiptNo: string;
  invoiceId: string;
  studentId: string;
  billingMonth: string;
  amount: number;
  paymentDate: string;
  method: 'Cash' | 'EasyPaisa' | 'JazzCash' | 'Bank Transfer';
  note?: string;
}

export interface Exam {
  id: string;
  title: string;
  term: string;
  classId: string;
  subject: string;
  examDate: string;
  totalMarks: number;
  passingMarks: number;
}

export interface ExamMark {
  id: string;
  examId: string;
  studentId: string;
  obtainedMarks: number;
}

export interface WeeklyProgressRecord {
  id: string;
  studentId: string;
  classId: string;
  weekStart: string; // YYYY-MM-DD
  weekEnd: string;   // YYYY-MM-DD
  attendanceScore?: number;
  academicScore?: number;
  behaviorNote?: string;
  teacherRemarks?: string;
  updatedAt?: string;
}

export interface GradeRule {
  grade: string;
  minPercentage: number;
  label: string;
}

export interface ReviewItem {
  id: string;
  name: string;
  role: 'Parent / Guardian' | 'Alumni' | 'Community Member' | 'Teacher';
  rating: number;
  comment: string;
  date: string;
  approved: boolean;
  avatarUrl?: string;
  isDemo?: boolean;
}

export interface NotificationItem {
  id: string;
  category: 'admission' | 'attendance' | 'fee' | 'exam' | 'result' | 'system';
  title: string;
  titleUr: string;
  message: string;
  messageUr: string;
  date: string;
  read: boolean;
}

export interface ActivityLog {
  id: string;
  action: string;
  actor: string;
  category: 'admission' | 'student' | 'teacher' | 'attendance' | 'fee' | 'exam' | 'review' | 'settings';
  timestamp: string;
}

export interface SchoolSettings {
  schoolName: string;
  schoolNameUr: string;
  schoolType: string;
  address: string;
  addressUr: string;
  contactNumber: string;
  whatsappNumber: string;
  logoUrl: string;
  monthlyFee: number;
  admissionFee: number;
  girlsOnlyPolicy: boolean;
  femaleStaffOnlyPolicy: boolean;
  notificationsEnabled: {
    admissions: boolean;
    attendance: boolean;
    fees: boolean;
    exams: boolean;
  };
  gradingRules: GradeRule[];
}

export interface SchoolDatabase {
  settings: SchoolSettings;
  classes: ClassLevel[];
  students: Student[];
  teachers: Teacher[];
  femaleStaff: FemaleStaff[];
  applications: AdmissionApplication[];
  attendance: AttendanceRecord[];
  invoices: FeeInvoice[];
  payments: PaymentRecord[];
  exams: Exam[];
  marks: ExamMark[];
  weeklyProgress: WeeklyProgressRecord[];
  reviews: ReviewItem[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
}
