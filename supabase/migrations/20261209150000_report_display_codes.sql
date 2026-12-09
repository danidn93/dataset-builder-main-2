begin;
create sequence if not exists public.report_display_code_seq;
create or replace function public.next_report_display_code(p_date timestamptz default now())
returns text language sql volatile set search_path = '' as $$
 select 'DAC-' || to_char(p_date at time zone 'America/Guayaquil','YYYY') || '-' ||
 case when length(n::text)<6 then lpad(n::text,6,'0') else n::text end
 from (select nextval('public.report_display_code_seq'::regclass) as n) s;
$$;
revoke all on function public.next_report_display_code(timestamptz) from public, anon, authenticated;
grant execute on function public.next_report_display_code(timestamptz) to service_role;
grant usage on sequence public.report_display_code_seq to service_role;
alter table public.issued_reports add column if not exists code text;
update public.issued_reports set code=public.next_report_display_code(created_at) where code is null;
alter table public.issued_reports alter column code set not null;
create unique index if not exists issued_reports_code_unique on public.issued_reports(code);
create table if not exists public.report_code_reservations (
 id uuid primary key,
 issued_by uuid not null,
 version_id uuid not null,
 code text not null unique default public.next_report_display_code(),
 created_at timestamptz not null default now()
);
alter table public.report_code_reservations enable row level security;
revoke all on public.report_code_reservations from anon, authenticated;
grant all on public.report_code_reservations to service_role;
commit;
