-- SchoolMate AI — Government Girls High School, Okhli Mohla
-- Idempotent Supabase PostgreSQL Schema & Row-Level Security (RLS) Migration
-- Safe to run multiple times in Supabase SQL Editor.

create extension if not exists "pgcrypto";

do $$ begin
  create type user_role as enum ('admin', 'teacher', 'student', 'parent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type attendance_status as enum ('present', 'absent', 'late', 'leave');
exception when duplicate_object then null; end $$;

do $$ begin
  create type application_status as enum ('pending', 'under_review', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role user_role not null default 'parent',
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.school_settings (
  id int primary key default 1 check (id = 1),
  school_name text not null default 'Government Girls High School, Okhli Mohla',
  school_type text not null default 'Government Girls High School',
  address text not null default 'Okhli Mohla',
  contact_number text not null default '0302-3456782',
  whatsapp_number text not null default '0302-3456782',
  monthly_fee numeric(10,2) not null default 20,
  admission_fee numeric(10,2) not null default 0,
  girls_only_policy boolean not null default true,
  female_staff_only_policy boolean not null default true,
  logo_url text,
  updated_at timestamptz not null default now()
);

create table if not exists public.classes (
  id text primary key,
  name text not null unique,
  name_ur text not null,
  sort_order int not null
);

-- Seed all 12 school class levels so admission_applications FK always succeeds
insert into public.classes (id, name, name_ur, sort_order) values
  ('cls-nursery', 'Nursery', 'نرسری', 1),
  ('cls-prep', 'Prep', 'پریپ', 2),
  ('cls-1', 'Class 1', 'جماعت اول', 3),
  ('cls-2', 'Class 2', 'جماعت دوم', 4),
  ('cls-3', 'Class 3', 'جماعت سوم', 5),
  ('cls-4', 'Class 4', 'جماعت چہارم', 6),
  ('cls-5', 'Class 5', 'جماعت پنجم', 7),
  ('cls-6', 'Class 6', 'جماعت ششم', 8),
  ('cls-7', 'Class 7', 'جماعت ہفتم', 9),
  ('cls-8', 'Class 8', 'جماعت ہشتم', 10),
  ('cls-9', 'Class 9', 'جماعت نہم', 11),
  ('cls-10', 'Class 10', 'جماعت دہم', 12)
on conflict (id) do nothing;

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  class_id text not null references public.classes(id) on delete cascade,
  name text not null,
  unique (class_id, name)
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  class_id text not null references public.classes(id) on delete cascade,
  name text not null,
  unique (class_id, name)
);

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  name text not null,
  gender text not null default 'Female' check (gender = 'Female'),
  email text not null unique,
  phone text not null,
  qualification text not null,
  subject text not null,
  joining_date date not null,
  photo_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.female_staff (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  gender text not null default 'Female' check (gender = 'Female'),
  role_title text not null,
  phone text not null,
  shift text not null default 'Morning',
  joining_date date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.teacher_assignments (
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_id text not null references public.classes(id) on delete cascade,
  primary key (teacher_id, class_id)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  admission_no text not null unique,
  roll_no text not null,
  name text not null,
  guardian_name text not null,
  gender text not null default 'Female' check (gender = 'Female'),
  date_of_birth date not null,
  class_id text not null references public.classes(id),
  section text not null,
  parent_contact text not null,
  parent_email text,
  whatsapp text,
  address text not null,
  admission_date date not null,
  b_form_no text,
  photo_path text,
  created_at timestamptz not null default now(),
  unique (name, date_of_birth, guardian_name)
);

create table if not exists public.parent_student_links (
  parent_profile_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  primary key (parent_profile_id, student_id)
);

create table if not exists public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique,
  student_name text not null,
  gender text not null default 'Female' check (gender = 'Female'),
  date_of_birth date not null,
  guardian_name text not null,
  parent_contact text not null,
  parent_email text,
  whatsapp text,
  address text not null,
  class_id text not null references public.classes(id),
  preferred_section text not null default 'A',
  previous_school text,
  previous_class text,
  admission_date date not null default current_date,
  photo_path text,
  b_form_path text,
  guardian_consent boolean not null default false check (guardian_consent = true),
  status application_status not null default 'pending',
  rejection_reason text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id text not null references public.classes(id),
  section text not null,
  attendance_date date not null,
  status attendance_status not null,
  marked_by uuid references public.profiles(id),
  unique (student_id, attendance_date)
);

create table if not exists public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  billing_month text not null,
  monthly_fee numeric(10,2) not null default 20,
  admission_fee numeric(10,2) not null default 0,
  total_due numeric(10,2) not null,
  due_date date not null,
  unique (student_id, billing_month)
);

create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  invoice_id uuid not null references public.fee_invoices(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  amount numeric(10,2) not null check (amount > 0),
  payment_date date not null,
  method text not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  term text not null,
  class_id text not null references public.classes(id),
  subject text not null,
  exam_date date not null,
  total_marks numeric(6,2) not null check (total_marks > 0),
  passing_marks numeric(6,2) not null check (passing_marks >= 0)
);

create table if not exists public.exam_marks (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  obtained_marks numeric(6,2) not null check (obtained_marks >= 0),
  unique (exam_id, student_id)
);

create table if not exists public.weekly_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id text not null references public.classes(id),
  week_start date not null,
  week_end date not null check (week_end >= week_start),
  attendance_score numeric(5,2) check (attendance_score between 0 and 100),
  academic_score numeric(5,2) check (academic_score between 0 and 100),
  behavior_note text,
  teacher_remarks text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, week_start)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text not null,
  rating int not null check (rating between 1 and 5),
  comment text not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  actor text not null,
  category text not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security across all tables
alter table public.profiles enable row level security;
alter table public.school_settings enable row level security;
alter table public.classes enable row level security;
alter table public.sections enable row level security;
alter table public.subjects enable row level security;
alter table public.teachers enable row level security;
alter table public.female_staff enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.students enable row level security;
alter table public.parent_student_links enable row level security;
alter table public.admission_applications enable row level security;
alter table public.attendance enable row level security;
alter table public.fee_invoices enable row level security;
alter table public.fee_payments enable row level security;
alter table public.exams enable row level security;
alter table public.exam_marks enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;

-- Helper function checking admin role
create or replace function public.is_admin()
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Safe public admission status tracker (returns ONLY non-sensitive fields, never PII)
create or replace function public.track_admission_status(ref_no text)
returns table (
  reference_no text,
  class_id text,
  preferred_section text,
  status application_status,
  submitted_at timestamptz,
  rejection_reason text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    a.reference_no,
    a.class_id,
    a.preferred_section,
    a.status,
    a.submitted_at,
    a.rejection_reason
  from public.admission_applications a
  where upper(a.reference_no) = upper(trim(ref_no))
  limit 1;
$$;

grant usage on schema public to anon, authenticated;
grant select on public.classes to anon, authenticated;
grant insert on public.admission_applications to anon, authenticated;
grant execute on function public.track_admission_status(text) to anon, authenticated;

-- RLS Policies (idempotent)
drop policy if exists "Public read classes" on public.classes;
create policy "Public read classes" on public.classes for select using (true);

drop policy if exists "Public read approved reviews" on public.reviews;
create policy "Public read approved reviews" on public.reviews for select using (approved = true or public.is_admin());

drop policy if exists "Anyone can submit review pending approval" on public.reviews;
create policy "Anyone can submit review pending approval" on public.reviews for insert with check (approved = false);

drop policy if exists "Anyone can submit female admission application" on public.admission_applications;
create policy "Anyone can submit female admission application"
  on public.admission_applications
  for insert
  to anon, authenticated
  with check (gender = 'Female' and status = 'pending' and guardian_consent = true);

drop policy if exists "Admin manages admissions" on public.admission_applications;
create policy "Admin manages admissions" on public.admission_applications for all using (public.is_admin());

drop policy if exists "Admin manages students" on public.students;
create policy "Admin manages students" on public.students for all using (public.is_admin());

drop policy if exists "Student or parent reads linked student" on public.students;
create policy "Student or parent reads linked student" on public.students for select using (
  profile_id = auth.uid()
  or exists (select 1 from public.parent_student_links l where l.parent_profile_id = auth.uid() and l.student_id = students.id)
  or exists (select 1 from public.teachers t join public.teacher_assignments ta on ta.teacher_id = t.id where t.profile_id = auth.uid() and ta.class_id = students.class_id)
);

drop policy if exists "Admin manages teachers" on public.teachers;
create policy "Admin manages teachers" on public.teachers for all using (public.is_admin());

drop policy if exists "Admin manages staff" on public.female_staff;
create policy "Admin manages staff" on public.female_staff for all using (public.is_admin());

drop policy if exists "Admin manages invoices" on public.fee_invoices;
create policy "Admin manages invoices" on public.fee_invoices for all using (public.is_admin());

drop policy if exists "Admin manages payments" on public.fee_payments;
create policy "Admin manages payments" on public.fee_payments for all using (public.is_admin());

drop policy if exists "Admin manages exams" on public.exams;
create policy "Admin manages exams" on public.exams for all using (public.is_admin());

drop policy if exists "Admin manages marks" on public.exam_marks;
create policy "Admin manages marks" on public.exam_marks for all using (public.is_admin());
