-- Serialize only when acquiring a worker slot. Existing jobs continue to publish progress independently.
create function public.limit_analysis_concurrency() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'running' or new.started_at is not distinct from old.started_at then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(122974, 1);
  if (select count(*) from public.analyses
      where status = 'running' and id <> new.id and started_at > now() - interval '5 minutes'
      and organization_id = new.organization_id) >= 2
     or (select count(*) from public.analyses
      where status = 'running' and id <> new.id and started_at > now() - interval '5 minutes') >= 8 then
    raise exception using errcode = 'PCA01', message = 'Analysis capacity reached. Try again after a running analysis finishes.';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_analysis_concurrency() from public, anon, authenticated;
create trigger limit_analysis_concurrency before update of started_at on public.analyses
for each row execute function public.limit_analysis_concurrency();
