create table if not exists public.issued_reports (
 id uuid primary key,
 version_id uuid not null,
 issued_by uuid not null,
 tipo text not null check (tipo in ('Docente','Estudiantil')),
 facultad text not null, carrera text not null, periodo text not null, dedicacion text not null,
 sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
 estado text not null default 'vigente' check (estado in ('vigente','reemplazado','anulado')),
 created_at timestamptz not null default now()
);
alter table public.issued_reports enable row level security;
revoke all on public.issued_reports from anon, authenticated;
grant all on public.issued_reports to service_role;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('issued-reports','issued-reports',false,10485760,array['application/pdf'])
on conflict (id) do nothing;
