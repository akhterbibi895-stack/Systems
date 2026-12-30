// Idempotent SQL snippet for creating the Supabase admission booking tables.
// Users can copy this directly into Supabase Dashboard -> SQL Editor -> Run.
export const ADMISSION_SETUP_SQL = `-- SchoolMate AI — Admission Booking Tables Setup
create extension if not exists "pgcrypto";

do $$ begin
  create type application_status as enum ('pending', 'under_review', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

create table if not exists public.classes (
  id text primary key,
  name text not null unique,
  name_ur text not null,
  sort_order int not null
);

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

create table if not exists public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique,
  student_name text not null,
  gender text not null default 'Female' check (gender = 'Female'),
  date_of_birth date not null,
  guardian_name text not null,
  parent_contact text not null,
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

alter table public.classes enable row level security;
alter table public.admission_applications enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.classes to anon, authenticated;
grant insert on public.admission_applications to anon, authenticated;

drop policy if exists "Public read classes" on public.classes;
create policy "Public read classes" on public.classes for select using (true);

drop policy if exists "Anyone can submit female admission application" on public.admission_applications;
create policy "Anyone can submit female admission application"
  on public.admission_applications
  for insert
  to anon, authenticated
  with check (gender = 'Female' and status = 'pending' and guardian_consent = true);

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

grant execute on function public.track_admission_status(text) to anon, authenticated;`;
