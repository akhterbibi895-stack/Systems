import type {
  ActivityLog,
  AdmissionApplication,
  AttendanceRecord,
  AttendanceStatus,
  ClassLevel,
  Exam,
  ExamMark,
  FeeInvoice,
  FemaleStaff,
  NotificationItem,
  PaymentRecord,
  ReviewItem,
  SchoolDatabase,
  SchoolSettings,
  Student,
  Teacher,
} from '../types/school';
import { DEFAULT_GRADING_RULES } from './schoolRules';

export const CURRENT_BILLING_MONTH = '2026-12';
export const TODAY_DATE = '2026-12-30';

export const DEMO_REVIEWER_AVATARS: Record<string, string> = {
  'rev-01': '/src/assets/images/reviewer_muhammad_akram_1798636747969.jpg',
  'rev-02': '/src/assets/images/reviewer_nasreen_akhtar_1798636748517.jpg',
  'rev-03': '/src/assets/images/reviewer_hira_fatima_1798636748822.jpg',
  'rev-04': '/src/assets/images/reviewer_zafar_iqbal_1798636749267.jpg',
  'rev-05': '/src/assets/images/reviewer_sajjad_hussain_1798636749346.jpg',
};

// Seeded PRNG for 100% deterministic demo records across reloads
function mulberry32(seed: number) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const FEMALE_FIRST_NAMES = [
  'Ayesha', 'Fatima', 'Zainab', 'Maryam', 'Hira', 'Sana', 'Iqra', 'Amina',
  'Khadija', 'Noor', 'Maham', 'Areeba', 'Nimra', 'Sidra', 'Rabia', 'Sadia',
  'Bushra', 'Fiza', 'Mehwish', 'Humaira', 'Tahira', 'Sobia', 'Kiran', 'Shazia',
  'Farah', 'Lubna', 'Nadia', 'Rukhsana', 'Saima', 'Zoya', 'Alishba', 'Mahnoor',
  'Kinza', 'Anaya', 'Eman', 'Aimen', 'Laiba', 'Hafsa', 'Rimsha', 'Sumbal',
  'Momina', 'Ume Habiba', 'Javeria', 'Komel', 'Samina', 'Salma', 'Nasreen', 'Parveen',
];

const FEMALE_LAST_NAMES = [
  'Bibi', 'Khatoon', 'Bano', 'Noor', 'Rani', 'Siddiqui', 'Tariq', 'Malik',
  'Chaudhry', 'Butt', 'Raza', 'Akhtar', 'Sheikh', 'Qureshi', 'Javed', 'Aslam',
  'Yousaf', 'Mahmood', 'Nawaz', 'Saeed', 'Hassan', 'Hussain', 'Farooq', 'Ashraf',
  'Zafar', 'Imran', 'Arshad', 'Khalid', 'Shahzad', 'Latif', 'Manzoor', 'Rashid',
];

const GUARDIAN_NAMES = [
  'Muhammad Akram', 'Abdul Majeed', 'Tariq Mahmood', 'Ghulam Rasool', 'Shaukat Ali',
  'Rashid Minhas', 'Nisar Ahmed', 'Muhammad Yousaf', 'Hafiz Saeed', 'Pervez Iqbal',
  'Aslam Pervaiz', 'Zafar Iqbal', 'Sajjad Hussain', 'Farooq Ahmed', 'Imran Qureshi',
  'Sadia Begum', 'Nasreen Akhtar', 'Kausar Parveen', 'Muhammad Boota', 'Abdul Sattar',
  'Khalid Mehmood', 'Liaqat Ali', 'Bashir Ahmed', 'Riaz Hussain', 'Muhammad Sharif',
];

const MOHALLAS = [
  'Okhli Mohla Main Bazar',
  'Street 2, Okhli Mohla',
  'Street 5, Okhli Mohla',
  'Near Jamia Masjid, Okhli Mohla',
  'Mohalla Ghosia, Okhli Mohla',
  'Chak Road, Okhli Mohla',
  'Nai Abadi, Okhli Mohla',
  'College Road Link, Okhli Mohla',
];

const CLASS_DEFS: Array<{
  id: string;
  name: string;
  nameUr: string;
  order: number;
  count: number;
  sections: string[];
  subjects: string[];
}> = [
  { id: 'cls-nursery', name: 'Nursery', nameUr: 'نرسری', order: 1, count: 25, sections: ['A'], subjects: ['Urdu', 'English', 'Mathematics', 'Nazra Quran', 'Drawing'] },
  { id: 'cls-prep', name: 'Prep', nameUr: 'پریپ', order: 2, count: 30, sections: ['A'], subjects: ['Urdu', 'English', 'Mathematics', 'General Knowledge', 'Islamiat'] },
  { id: 'cls-1', name: 'Class 1', nameUr: 'جماعت اول', order: 3, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'General Knowledge', 'Islamiat'] },
  { id: 'cls-2', name: 'Class 2', nameUr: 'جماعت دوم', order: 4, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'General Knowledge', 'Islamiat'] },
  { id: 'cls-3', name: 'Class 3', nameUr: 'جماعت سوم', order: 5, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'General Science', 'Islamiat'] },
  { id: 'cls-4', name: 'Class 4', nameUr: 'جماعت چہارم', order: 6, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'General Science', 'Social Studies', 'Islamiat'] },
  { id: 'cls-5', name: 'Class 5', nameUr: 'جماعت پنجم', order: 7, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'General Science', 'Social Studies', 'Islamiat'] },
  { id: 'cls-6', name: 'Class 6', nameUr: 'جماعت ششم', order: 8, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'Science', 'History & Geography', 'Computer Science', 'Islamiat'] },
  { id: 'cls-7', name: 'Class 7', nameUr: 'جماعت ہفتم', order: 9, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'Science', 'History & Geography', 'Computer Science', 'Islamiat'] },
  { id: 'cls-8', name: 'Class 8', nameUr: 'جماعت ہشتم', order: 10, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'Science', 'History & Geography', 'Computer Science', 'Islamiat'] },
  { id: 'cls-9', name: 'Class 9', nameUr: 'جماعت نہم', order: 11, count: 35, sections: ['A', 'B'], subjects: ['Urdu', 'English', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'Islamiat', 'Pakistan Studies'] },
  { id: 'cls-10', name: 'Class 10', nameUr: 'جماعت دہم', order: 12, count: 30, sections: ['A'], subjects: ['Urdu', 'English', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'Islamiat', 'Pakistan Studies'] },
];

const TEACHER_SEED: Array<{
  name: string;
  qualification: string;
  subject: string;
  assignedClassIds: string[];
  joiningDate: string;
}> = [
  { name: 'Mrs. Akhter Bibi', qualification: 'M.A. Education, M.Ed', subject: 'Urdu', assignedClassIds: ['cls-9', 'cls-10'], joiningDate: '2014-03-10' },
  { name: 'Miss Rubina Kausar', qualification: 'M.Sc. Mathematics, B.Ed', subject: 'Mathematics', assignedClassIds: ['cls-9', 'cls-10'], joiningDate: '2016-08-22' },
  { name: 'Mrs. Shabana Parveen', qualification: 'M.Sc. Physics, B.Ed', subject: 'Physics', assignedClassIds: ['cls-9', 'cls-10'], joiningDate: '2017-01-15' },
  { name: 'Miss Farah Deeba', qualification: 'M.Sc. Chemistry, M.Ed', subject: 'Chemistry', assignedClassIds: ['cls-9', 'cls-10'], joiningDate: '2018-04-02' },
  { name: 'Mrs. Samina Yasmeen', qualification: 'M.Sc. Botany, B.Ed', subject: 'Biology', assignedClassIds: ['cls-8', 'cls-9', 'cls-10'], joiningDate: '2015-09-12' },
  { name: 'Miss Nadia Sultana', qualification: 'M.A. English, B.Ed', subject: 'English', assignedClassIds: ['cls-8', 'cls-9', 'cls-10'], joiningDate: '2019-02-18' },
  { name: 'Mrs. Tahira Manzoor', qualification: 'M.A. Islamiat, B.Ed', subject: 'Islamiat', assignedClassIds: ['cls-6', 'cls-7', 'cls-8', 'cls-9', 'cls-10'], joiningDate: '2013-11-05' },
  { name: 'Miss Humaira Rashid', qualification: 'BS Computer Science', subject: 'Computer Science', assignedClassIds: ['cls-6', 'cls-7', 'cls-8'], joiningDate: '2021-05-10' },
  { name: 'Mrs. Rukhsana Bibi', qualification: 'M.A. Pakistan Studies', subject: 'Pakistan Studies', assignedClassIds: ['cls-7', 'cls-8', 'cls-9', 'cls-10'], joiningDate: '2016-03-01' },
  { name: 'Miss Sobia Javed', qualification: 'M.Sc. General Science', subject: 'Science', assignedClassIds: ['cls-6', 'cls-7', 'cls-8'], joiningDate: '2020-09-01' },
  { name: 'Mrs. Lubna Tariq', qualification: 'M.A. Urdu, B.Ed', subject: 'Urdu', assignedClassIds: ['cls-5', 'cls-6', 'cls-7'], joiningDate: '2018-10-14' },
  { name: 'Miss Mehwish Zafar', qualification: 'BS Mathematics', subject: 'Mathematics', assignedClassIds: ['cls-5', 'cls-6', 'cls-7'], joiningDate: '2022-01-20' },
  { name: 'Mrs. Sadia Nawaz', qualification: 'M.A. English, B.Ed', subject: 'English', assignedClassIds: ['cls-4', 'cls-5', 'cls-6'], joiningDate: '2019-08-05' },
  { name: 'Miss Kiran Shahzad', qualification: 'B.Ed (Hons)', subject: 'General Science', assignedClassIds: ['cls-3', 'cls-4', 'cls-5'], joiningDate: '2021-03-22' },
  { name: 'Mrs. Bushra Khalid', qualification: 'M.A. Education', subject: 'Social Studies', assignedClassIds: ['cls-3', 'cls-4'], joiningDate: '2017-07-08' },
  { name: 'Miss Ayesha Siddiqui', qualification: 'ADE, B.Ed', subject: 'General Knowledge', assignedClassIds: ['cls-1', 'cls-2'], joiningDate: '2022-08-15' },
  { name: 'Mrs. Shazia Begum', qualification: 'M.A. Early Childhood Ed.', subject: 'Urdu', assignedClassIds: ['cls-nursery', 'cls-prep'], joiningDate: '2015-04-01' },
];

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: 'Government Girls High School, Okhli Mohla',
  schoolNameUr: 'گورنمنٹ گرلز ہائی سکول، اوکھلی محلہ',
  schoolType: 'Government Girls High School',
  address: 'Okhli Mohla, Distt. Lahore, Punjab, Pakistan',
  addressUr: 'اوکھلی محلہ، ضلع لاہور، پنجاب، پاکستان',
  contactNumber: '0302-3456782',
  whatsappNumber: '0302-3456782',
  logoUrl: '/assets/school-logo.jpg',
  monthlyFee: 20,
  admissionFee: 0,
  girlsOnlyPolicy: true,
  femaleStaffOnlyPolicy: true,
  notificationsEnabled: {
    admissions: true,
    attendance: true,
    fees: true,
    exams: true,
  },
  gradingRules: DEFAULT_GRADING_RULES,
};

export function createDemoDatabase(): SchoolDatabase {
  const rand = mulberry32(20261230);

  // 17 female teachers
  const teachers: Teacher[] = TEACHER_SEED.map((t, idx) => ({
    id: `tch-${String(idx + 1).padStart(2, '0')}`,
    name: t.name,
    gender: 'Female',
    email: `${t.name.toLowerCase().replace(/mrs\.|miss|\./g, '').trim().replace(/\s+/g, '.')}@gghs-okhlimohla.edu.pk`,
    phone: `030${idx % 4}-${String(2100000 + idx * 17321).slice(0, 7)}`,
    qualification: t.qualification,
    subject: t.subject,
    assignedClassIds: [...t.assignedClassIds],
    joiningDate: t.joiningDate,
    isDemo: true,
  }));

  // 12 classes mapped with assigned teachers
  const classes: ClassLevel[] = CLASS_DEFS.map((c) => ({
    id: c.id,
    name: c.name,
    nameUr: c.nameUr,
    order: c.order,
    initialCount: c.count,
    sections: [...c.sections],
    subjects: [...c.subjects],
    teacherIds: teachers.filter((t) => t.assignedClassIds.includes(c.id)).map((t) => t.id),
  }));

  // Non-teaching female staff
  const femaleStaff: FemaleStaff[] = [
    { id: 'stf-01', name: 'Mrs. Razia Sultana', gender: 'Female', roleTitle: 'Head Clerk', phone: '0301-4512890', joiningDate: '2012-06-15', shift: 'Morning', isDemo: true },
    { id: 'stf-02', name: 'Ms. Kausar Bibi', gender: 'Female', roleTitle: 'Lab Attendant', phone: '0302-6621340', joiningDate: '2018-03-01', shift: 'Morning', isDemo: true },
    { id: 'stf-03', name: 'Mrs. Hanifa Begum', gender: 'Female', roleTitle: 'Ayah / Caretaker', phone: '0303-7789120', joiningDate: '2016-09-20', shift: 'Morning', isDemo: true },
    { id: 'stf-04', name: 'Ms. Shamim Akhtar', gender: 'Female', roleTitle: 'Library Assistant', phone: '0300-8834219', joiningDate: '2020-02-11', shift: 'Morning', isDemo: true },
    { id: 'stf-05', name: 'Mrs. Zubeda Khatoon', gender: 'Female', roleTitle: 'Sanitation Worker', phone: '0304-9123405', joiningDate: '2019-11-01', shift: 'Morning', isDemo: true },
  ];

  // Exactly 400 fictional female students
  const students: Student[] = [];
  let seq = 1;
  for (const cls of CLASS_DEFS) {
    const ageBase = cls.order + 3; // Nursery ~4, Class 10 ~15
    for (let i = 0; i < cls.count; i++) {
      const section = cls.sections.length > 1 ? cls.sections[i % cls.sections.length] : 'A';
      const firstName = FEMALE_FIRST_NAMES[Math.floor(rand() * FEMALE_FIRST_NAMES.length)];
      const lastName = FEMALE_LAST_NAMES[Math.floor(rand() * FEMALE_LAST_NAMES.length)];
      const guardian = GUARDIAN_NAMES[Math.floor(rand() * GUARDIAN_NAMES.length)];
      const birthYear = 2026 - ageBase - (rand() > 0.65 ? 1 : 0);
      const birthMonth = String(1 + Math.floor(rand() * 12)).padStart(2, '0');
      const birthDay = String(1 + Math.floor(rand() * 27)).padStart(2, '0');
      const admYear = Math.max(2019, 2026 - Math.min(cls.order, 6) + Math.floor(rand() * 2));
      const admMonth = String(1 + Math.floor(rand() * 10)).padStart(2, '0');
      const admDay = String(1 + Math.floor(rand() * 25)).padStart(2, '0');
      const classCode = cls.id.replace('cls-', '').toUpperCase();
      const sectionIndex = Math.floor(i / cls.sections.length) + 1;
      const phoneMid = String(1000000 + Math.floor(rand() * 8999999));

      students.push({
        id: `stu-${String(seq).padStart(4, '0')}`,
        admissionNo: `GGHS-2026-${String(seq).padStart(4, '0')}`,
        rollNo: `${classCode}-${section}-${String(sectionIndex).padStart(2, '0')}`,
        name: `${firstName} ${lastName}`,
        guardianName: guardian,
        gender: 'Female',
        dateOfBirth: `${birthYear}-${birthMonth}-${birthDay}`,
        classId: cls.id,
        section,
        parentContact: `030${Math.floor(rand() * 5)}-${phoneMid}`,
        whatsapp: `030${Math.floor(rand() * 5)}-${phoneMid}`,
        address: MOHALLAS[Math.floor(rand() * MOHALLAS.length)],
        admissionDate: `${admYear}-${admMonth}-${admDay}`,
        bFormNo: `35202-${String(1000000 + seq * 1937).slice(0, 7)}-${seq % 9}`,
        isDemo: true,
      });
      seq += 1;
    }
  }

  // Fee invoices & payments for December 2026 (PKR 20 per student -> 400 x 20 = PKR 8,000 exact)
  const invoices: FeeInvoice[] = [];
  const payments: PaymentRecord[] = [];
  let rcpSeq = 1;

  for (const stu of students) {
    const roll = rand();
    let paidAmount = 0;
    if (roll < 0.72) paidAmount = 20; // Paid
    else if (roll < 0.84) paidAmount = 10; // Partial
    else paidAmount = 0; // Unpaid

    const invoiceId = `inv-${CURRENT_BILLING_MONTH}-${stu.id}`;
    invoices.push({
      id: invoiceId,
      studentId: stu.id,
      billingMonth: CURRENT_BILLING_MONTH,
      monthlyFee: 20,
      admissionFee: 0,
      totalDue: 20,
      dueDate: `${CURRENT_BILLING_MONTH}-15`,
      paidAmount,
    });

    if (paidAmount > 0) {
      const methods: PaymentRecord['method'][] = ['Cash', 'Cash', 'Cash', 'EasyPaisa', 'JazzCash', 'Bank Transfer'];
      const payDay = String(1 + Math.floor(rand() * 24)).padStart(2, '0');
      payments.push({
        id: `pay-${String(rcpSeq).padStart(5, '0')}`,
        receiptNo: `RCP-2026-${String(rcpSeq).padStart(5, '0')}`,
        invoiceId,
        studentId: stu.id,
        billingMonth: CURRENT_BILLING_MONTH,
        amount: paidAmount,
        paymentDate: `${CURRENT_BILLING_MONTH}-${payDay}`,
        method: methods[Math.floor(rand() * methods.length)],
        note: paidAmount === 20 ? 'Full monthly tuition fee' : 'Partial installment received',
      });
      rcpSeq += 1;
    }
  }

  // Attendance records for recent 5 school days (including today 2026-12-30)
  const recentDates = ['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-29', TODAY_DATE];
  const attendance: AttendanceRecord[] = [];
  for (const date of recentDates) {
    for (const stu of students) {
      const r = rand();
      let status: AttendanceStatus = 'present';
      if (r < 0.86) status = 'present';
      else if (r < 0.93) status = 'absent';
      else if (r < 0.97) status = 'late';
      else status = 'leave';
      attendance.push({
        id: `att-${date}-${stu.id}`,
        studentId: stu.id,
        classId: stu.classId,
        section: stu.section,
        date,
        status,
      });
    }
  }

  // Exams & marks for core classes so Exams & AI Performance Analyzer have rich real records
  const exams: Exam[] = [
    { id: 'exm-01', title: 'Winter Term Mathematics', term: 'Winter 2026', classId: 'cls-10', subject: 'Mathematics', examDate: '2026-12-10', totalMarks: 100, passingMarks: 40 },
    { id: 'exm-02', title: 'Winter Term English', term: 'Winter 2026', classId: 'cls-10', subject: 'English', examDate: '2026-12-12', totalMarks: 100, passingMarks: 40 },
    { id: 'exm-03', title: 'Winter Term Physics', term: 'Winter 2026', classId: 'cls-10', subject: 'Physics', examDate: '2026-12-14', totalMarks: 100, passingMarks: 40 },
    { id: 'exm-04', title: 'Winter Term Urdu', term: 'Winter 2026', classId: 'cls-10', subject: 'Urdu', examDate: '2026-12-16', totalMarks: 100, passingMarks: 40 },
    { id: 'exm-05', title: 'Winter Term Biology', term: 'Winter 2026', classId: 'cls-9', subject: 'Biology', examDate: '2026-12-15', totalMarks: 100, passingMarks: 40 },
    { id: 'exm-06', title: 'Winter Term Mathematics', term: 'Winter 2026', classId: 'cls-9', subject: 'Mathematics', examDate: '2026-12-17', totalMarks: 100, passingMarks: 40 },
    { id: 'exm-07', title: 'Winter Term Science', term: 'Winter 2026', classId: 'cls-8', subject: 'Science', examDate: '2026-12-18', totalMarks: 100, passingMarks: 40 },
    { id: 'exm-08', title: 'Winter Term English', term: 'Winter 2026', classId: 'cls-8', subject: 'English', examDate: '2026-12-19', totalMarks: 100, passingMarks: 40 },
    // Upcoming exams
    { id: 'exm-09', title: 'Spring Assessment Urdu', term: 'Spring 2027', classId: 'cls-9', subject: 'Urdu', examDate: '2027-01-14', totalMarks: 100, passingMarks: 40 },
    { id: 'exm-10', title: 'Pre-Board Chemistry', term: 'Spring 2027', classId: 'cls-10', subject: 'Chemistry', examDate: '2027-01-18', totalMarks: 100, passingMarks: 40 },
  ];

  const marks: ExamMark[] = [];
  for (const exam of exams.slice(0, 8)) {
    const classStudents = students.filter((s) => s.classId === exam.classId);
    for (const stu of classStudents) {
      // Realistic bell-ish distribution between 32 and 97
      const score = Math.min(98, Math.max(28, Math.round(48 + rand() * 35 + (rand() > 0.5 ? 10 : -5))));
      marks.push({
        id: `mrk-${exam.id}-${stu.id}`,
        examId: exam.id,
        studentId: stu.id,
        obtainedMarks: score,
      });
    }
  }

  // Sample pending admissions
  const applications: AdmissionApplication[] = [
    {
      id: 'app-01',
      referenceNo: 'ADM-2026-1001',
      studentName: 'Anum Shehzadi',
      gender: 'Female',
      dateOfBirth: '2016-05-14',
      guardianName: 'Muhammad Irfan',
      parentContact: '0301-9845123',
      whatsapp: '0301-9845123',
      address: 'Street 3, Okhli Mohla, Lahore',
      classId: 'cls-5',
      preferredSection: 'A',
      previousSchool: 'Government Girls Primary School, Baghbanpura',
      previousClass: 'Class 4',
      admissionDate: TODAY_DATE,
      bFormDocName: 'bform_anum_demo.pdf',
      guardianConsent: true,
      status: 'pending',
      submittedAt: '2026-12-28T09:15:00Z',
    },
    {
      id: 'app-02',
      referenceNo: 'ADM-2026-1002',
      studentName: 'Zunaira Malik',
      gender: 'Female',
      dateOfBirth: '2021-03-08',
      guardianName: 'Tariq Malik',
      parentContact: '0302-5512987',
      whatsapp: '0302-5512987',
      address: 'Near Jamia Masjid, Okhli Mohla',
      classId: 'cls-nursery',
      preferredSection: 'A',
      admissionDate: TODAY_DATE,
      guardianConsent: true,
      status: 'under_review',
      submittedAt: '2026-12-29T11:30:00Z',
    },
  ];

  // Reviews (clearly labeled fictional demo testimonials)
  const reviews: ReviewItem[] = [
    {
      id: 'rev-01',
      name: 'Muhammad Akram',
      role: 'Parent / Guardian',
      rating: 5,
      comment: 'Teachers are dedicated, punctual, and deeply caring toward our daughters. Very clean school environment and affordable PKR 20 monthly fee.',
      date: '2026-12-18',
      approved: true,
      avatarUrl: DEMO_REVIEWER_AVATARS['rev-01'],
      isDemo: true,
    },
    {
      id: 'rev-02',
      name: 'Nasreen Akhtar',
      role: 'Parent / Guardian',
      rating: 5,
      comment: 'My two daughters study in Class 6 and Class 9. Their confidence in Mathematics and English improved noticeably this term.',
      date: '2026-12-11',
      approved: true,
      avatarUrl: DEMO_REVIEWER_AVATARS['rev-02'],
      isDemo: true,
    },
    {
      id: 'rev-03',
      name: 'Hira Fatima',
      role: 'Alumni',
      rating: 5,
      comment: 'Proud alumna of Government Girls High School, Okhli Mohla. The supportive female faculty encouraged me to pursue higher science studies.',
      date: '2026-11-28',
      approved: true,
      avatarUrl: DEMO_REVIEWER_AVATARS['rev-03'],
      isDemo: true,
    },
    {
      id: 'rev-04',
      name: 'Zafar Iqbal',
      role: 'Community Member',
      rating: 4,
      comment: 'Disciplined school with transparent fee records and regular parent communication. Would love more library storybooks for primary classes.',
      date: '2026-12-05',
      approved: true,
      avatarUrl: DEMO_REVIEWER_AVATARS['rev-04'],
      isDemo: true,
    },
    {
      id: 'rev-05',
      name: 'Sajjad Hussain',
      role: 'Parent / Guardian',
      rating: 5,
      comment: 'Online admission tracking makes it very easy for working parents to follow up without missing school office hours.',
      date: '2026-12-27',
      approved: false,
      avatarUrl: DEMO_REVIEWER_AVATARS['rev-05'],
      isDemo: true,
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'ntf-01',
      category: 'admission',
      title: '2 Pending Admission Applications',
      titleUr: '2 داخلہ درخواستیں زیر غور ہیں',
      message: 'Anum Shehzadi (Class 5) and Zunaira Malik (Nursery) are awaiting admin review.',
      messageUr: 'انعم شہزادی (جماعت پنجم) اور زنیرہ ملک (نرسری) ایڈمن کی منظوری کے منتظر ہیں۔',
      date: '2026-12-29',
      read: false,
    },
    {
      id: 'ntf-02',
      category: 'fee',
      title: 'December 2026 Fee Collection Active',
      titleUr: 'دسمبر 2026 فیس کی وصولی جاری ہے',
      message: 'Monthly tuition is PKR 20 per student (PKR 8,000 total billed across 400 students).',
      messageUr: 'ماہانہ فیس فی طالبہ 20 روپے ہے (400 طالبات کی کل بل شدہ رقم 8,000 روپے)۔',
      date: '2026-12-25',
      read: false,
    },
    {
      id: 'ntf-03',
      category: 'exam',
      title: 'Pre-Board Chemistry Exam Scheduled',
      titleUr: 'پری بورڈ کیمسٹری امتحان کا شیڈول جاری',
      message: 'Class 10 Chemistry assessment is scheduled for January 18, 2027.',
      messageUr: 'جماعت دہم کا کیمسٹری امتحان 18 جنوری 2027 کو منعقد ہوگا۔',
      date: '2026-12-22',
      read: false,
    },
    {
      id: 'ntf-04',
      category: 'attendance',
      title: 'Daily Attendance Recorded',
      titleUr: 'روزانہ حاضری مکمل درج کر لی گئی',
      message: 'All 12 class levels completed morning attendance for 2026-12-30.',
      messageUr: 'تمام 12 جماعتوں کی صبح کی حاضری 30 دسمبر 2026 کو مکمل ہو چکی ہے۔',
      date: TODAY_DATE,
      read: true,
    },
  ];

  const activityLogs: ActivityLog[] = [
    { id: 'act-01', action: 'Daily attendance recorded across 12 classes (400 students)', actor: 'Mrs. Akhter Bibi', category: 'attendance', timestamp: '2026-12-30 08:45 AM' },
    { id: 'act-02', action: 'Admission application ADM-2026-1002 moved to Under Review', actor: 'School Admin', category: 'admission', timestamp: '2026-12-29 11:40 AM' },
    { id: 'act-03', action: 'December fee receipts issued for batch payments', actor: 'Mrs. Razia Sultana', category: 'fee', timestamp: '2026-12-28 01:15 PM' },
    { id: 'act-04', action: 'Winter Term Class 10 results finalized', actor: 'Miss Rubina Kausar', category: 'exam', timestamp: '2026-12-22 10:30 AM' },
    { id: 'act-05', action: 'New parent review submitted for admin approval', actor: 'Sajjad Hussain', category: 'review', timestamp: '2026-12-27 04:05 PM' },
  ];

  return {
    settings: DEFAULT_SCHOOL_SETTINGS,
    classes,
    students,
    teachers,
    femaleStaff,
    applications,
    attendance,
    invoices,
    payments,
    exams,
    marks,
    weeklyProgress: [],
    reviews,
    notifications,
    activityLogs,
  };
}

export const ENROLLMENT_HISTORY = [
  { month: 'Jul', students: 368 },
  { month: 'Aug', students: 376 },
  { month: 'Sep', students: 384 },
  { month: 'Oct', students: 391 },
  { month: 'Nov', students: 396 },
  { month: 'Dec', students: 400 },
];

export const MONTHLY_ATTENDANCE_TREND = [
  { month: 'Jul', attendance: 91.2 },
  { month: 'Aug', attendance: 92.8 },
  { month: 'Sep', attendance: 94.1 },
  { month: 'Oct', attendance: 93.4 },
  { month: 'Nov', attendance: 90.8 },
  { month: 'Dec', attendance: 92.6 },
];
