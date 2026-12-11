begin;
alter table public.issued_reports add column if not exists fingerprint text;
create unique index if not exists issued_reports_identity_unique on public.issued_reports(version_id,tipo,scope,facultad,carrera,periodo,dedicacion,fingerprint) where fingerprint is not null and estado='vigente';
create or replace function public.delete_dataset_version(p_version_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d uuid; v record;
begin
 select dataset_id into d from public.dataset_versions where id=p_version_id;
 if d is null then raise exception 'Versión inexistente'; end if;
 perform 1 from public.datasets where id=d and user_id=auth.uid() for update;
 if not found then raise exception 'No autorizado para eliminar esta versión'; end if;
 -- Remove dependent operational records; issued PDFs and their registry remain immutable.
 delete from public.analisis_comentarios where version_id=p_version_id;
 update public.analisis_comentarios set version_anterior_id=null,cambio_total=null where version_anterior_id=p_version_id;
 delete from public.dataset_rows where version_id=p_version_id;
 delete from public.dataset_analysis where version_id=p_version_id;
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='share_links' and column_name='version_id') then
   execute 'delete from public.share_links where version_id=$1' using p_version_id;
 end if;
 delete from public.dataset_versions where id=p_version_id;
 for v in select id, row_number() over(order by version_number,created_at,id)::integer as n from public.dataset_versions where dataset_id=d order by version_number,created_at,id loop
   update public.dataset_versions set version_number=v.n where id=v.id and version_number<>v.n;
 end loop;
end; $$;
revoke all on function public.delete_dataset_version(uuid) from public,anon;
grant execute on function public.delete_dataset_version(uuid) to authenticated;
commit;
