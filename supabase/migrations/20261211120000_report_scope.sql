alter table public.issued_reports add column if not exists scope text not null default 'carrera' check (scope in ('carrera','facultad','institucional'));
