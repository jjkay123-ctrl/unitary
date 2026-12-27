-- Memos expiry cleanup scheduling.
-- pg_cron and pg_net are enabled. The hourly job is active but safely no-ops
-- until the project secret key is stored in Vault under memos_cleanup_api_key.
do $
begin
  if not exists (select 1 from vault.secrets where name = 'memos_project_url') then
    perform vault.create_secret(
      'https://xyjpstrnyeiqhbajkxbs.supabase.co',
      'memos_project_url',
      'Unitary Memos cleanup endpoint base URL'
    );
  end if;
end;
$;

create or replace function public.invoke_memos_cleanup_if_configured()
returns void
language plpgsql
security definer
set search_path = public, vault, net
as $$
declare
  project_url text;
  api_key text;
begin
  select decrypted_secret into project_url
  from vault.decrypted_secrets
  where name = 'memos_project_url'
  limit 1;

  select decrypted_secret into api_key
  from vault.decrypted_secrets
  where name = 'memos_cleanup_api_key'
  limit 1;

  if project_url is null or api_key is null then
    return;
  end if;

  perform net.http_post(
    url := project_url || '/functions/v1/memos-cleanup',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', api_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;

revoke all on function public.invoke_memos_cleanup_if_configured() from public, anon, authenticated;

select cron.schedule(
  'unitary-memos-expiry-cleanup',
  '0 * * * *',
  'select public.invoke_memos_cleanup_if_configured();'
);
