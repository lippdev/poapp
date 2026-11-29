alter table public.mcp_tokens
  add column scope text not null default 'legacy',
  add column workspace_id uuid,
  add constraint mcp_tokens_scope_workspace check (
    (scope = 'legacy' and workspace_id is null) or
    (scope = 'synapse' and workspace_id is not null)
  ),
  add constraint mcp_tokens_workspace_member foreign key (workspace_id, user_id)
    references public.synapse_workspace_members(workspace_id, user_id) on delete cascade;

create index mcp_tokens_workspace_member_idx on public.mcp_tokens(workspace_id, user_id)
  where workspace_id is not null;

create function public.mcp_keep_synapse_revocation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.scope = 'synapse' and old.revoked_at is not null then
    new.revoked_at := old.revoked_at;
  end if;
  return new;
end;
$$;

create trigger mcp_keep_synapse_revocation
before update of revoked_at on public.mcp_tokens
for each row execute function public.mcp_keep_synapse_revocation();

create function public.synapse_mcp_create_token(
  p_workspace_id uuid, p_name text, p_token_hash text, p_prefix text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(p_name, E' \t\r\n');
  v_token public.mcp_tokens%rowtype;
begin
  perform 1 from public.synapse_workspace_members m
    where m.workspace_id = p_workspace_id and m.user_id = v_user for key share;
  if not found then
    raise exception 'workspace membership required' using errcode = '42501';
  end if;

  if v_name is null or char_length(v_name) not between 1 and 60
    or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
    or p_prefix is null or p_prefix !~ '^syn_[A-Za-z0-9_-]{4}$'
  then
    raise exception 'invalid token metadata' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if (select count(*) from public.mcp_tokens t where t.user_id = v_user
    and t.revoked_at is null and t.expires_at > statement_timestamp()) >= 10
  then
    raise exception 'active token limit reached' using errcode = '23514';
  end if;

  insert into public.mcp_tokens (workspace_id, user_id, scope, name, token_hash, prefix, expires_at)
    values (p_workspace_id, v_user, 'synapse', v_name, p_token_hash, p_prefix, now() + interval '90 days')
    returning * into v_token;

  return jsonb_build_object(
    'id', v_token.id, 'workspace', v_token.workspace_id, 'scope', v_token.scope,
    'name', v_token.name, 'prefix', v_token.prefix, 'expires_at', v_token.expires_at,
    'created_at', v_token.created_at
  );
end;
$$;

create or replace function public.mcp_resolve(p_token text, p_tool text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_user uuid;
begin
  if p_token is null or char_length(p_token) not between 20 and 200 then
    raise exception 'invalid_token' using errcode = '28000';
  end if;

  select t.id, t.user_id into v_id, v_user
  from public.mcp_tokens t
  where t.token_hash = encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
    and t.scope = 'legacy' and t.revoked_at is null and t.expires_at > now();

  if v_id is null then
    raise exception 'invalid_token' using errcode = '28000';
  end if;

  update public.mcp_tokens set last_used_at = now(), use_count = use_count + 1 where id = v_id;
  insert into public.mcp_token_events (token_id, tool) values (v_id, left(coalesce(p_tool, 'unknown'), 40));
  if random() < 0.02 then
    delete from public.mcp_token_events where at < now() - interval '30 days';
  end if;

  return v_user;
end;
$$;

create or replace function public.mcp_check_token(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token is null or char_length(p_token) not between 20 and 200 then
    raise exception 'invalid_token' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.mcp_tokens t
    where t.token_hash = encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
      and t.scope = 'legacy' and t.revoked_at is null and t.expires_at > now()
  ) then
    raise exception 'invalid_token' using errcode = '28000';
  end if;
  return true;
end;
$$;

create function public.mcp_resolve_synapse(p_token text)
returns table (token_id uuid, workspace_id uuid, user_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token is null or p_token !~ '^syn_[A-Za-z0-9_-]{43}$' then
    raise exception 'invalid_token' using errcode = '28000';
  end if;
  return query
    select t.id, t.workspace_id, t.user_id
    from public.mcp_tokens t
    join public.synapse_workspace_members m
      on m.workspace_id = t.workspace_id and m.user_id = t.user_id
    where t.token_hash = encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
      and t.scope = 'synapse' and t.revoked_at is null and t.expires_at > statement_timestamp();
  if not found then
    raise exception 'invalid_token' using errcode = '28000';
  end if;
end;
$$;

create function public.mcp_check_synapse_token(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.mcp_resolve_synapse(p_token);
  return true;
end;
$$;

create function public.mcp_get_product_context(p_token text, p_project_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token record;
  v_context jsonb;
begin
  if p_project_id is null then
    raise exception 'project id required' using errcode = '22023';
  end if;

  select * into v_token from public.mcp_resolve_synapse(p_token);
  update public.mcp_tokens as t
    set last_used_at = statement_timestamp(), use_count = t.use_count + 1
    where t.id = v_token.token_id and t.revoked_at is null and t.expires_at > statement_timestamp();
  if not found then
    raise exception 'invalid_token' using errcode = '28000';
  end if;

  insert into public.mcp_token_events (token_id, tool) values (v_token.token_id, 'get_product_context');
  if random() < 0.02 then
    delete from public.mcp_token_events where at < statement_timestamp() - interval '30 days';
  end if;

  with visible as not materialized (
    select r.notion_id as id, r.source_id, r.kind, r.title, r.source_url, r.edited_at, r.fields, r.relations
    from public.synapse_notion_records r
    join public.synapse_notion_mappings m using (workspace_id, user_id, source_id, kind)
    join public.synapse_notion_connections c using (workspace_id, user_id)
    join public.synapse_workspace_members member using (workspace_id, user_id)
    where r.workspace_id = v_token.workspace_id and r.user_id = v_token.user_id
      and c.connected_at is not null and m.visible_until > statement_timestamp()
  ), project as (
    select * from visible
    where id = p_project_id and kind = 'product'
    order by edited_at desc, source_id
    limit 1
  ), candidates as (
    select distinct on (r.id) r.*
    from visible r cross join project p
    where r.id <> p.id and (
      r.relations @> jsonb_build_array(jsonb_build_object('role', 'product', 'target_id', p.id)) or
      r.relations @> jsonb_build_array(jsonb_build_object('role', 'related', 'target_id', p.id)) or
      p.relations @> jsonb_build_array(jsonb_build_object('role', 'product', 'target_id', r.id)) or
      p.relations @> jsonb_build_array(jsonb_build_object('role', 'related', 'target_id', r.id))
    )
    order by r.id, r.edited_at desc, r.source_id
  ), newest as materialized (
    select * from candidates order by edited_at desc, id limit 13
  )
  select jsonb_build_object(
    'project', to_jsonb(p) - array['source_id', 'relations'],
    'related', coalesce((
      select jsonb_agg(to_jsonb(n) - array['source_id', 'relations'] order by n.edited_at desc, n.id)
      from (select * from newest order by edited_at desc, id limit 12) n
    ), '[]'::jsonb),
    'truncated', (select count(*) > 12 from newest)
  ) into v_context
  from project p;
  return v_context;
end;
$$;

revoke all on function public.mcp_resolve(text, text),
  public.mcp_resolve_synapse(text), public.mcp_keep_synapse_revocation(),
  public.mcp_check_token(text), public.mcp_check_synapse_token(text),
  public.mcp_get_product_context(text, uuid), public.synapse_mcp_create_token(uuid, text, text, text)
  from public, anon, authenticated, service_role;

grant execute on function public.mcp_check_token(text), public.mcp_check_synapse_token(text),
  public.mcp_get_product_context(text, uuid) to anon, authenticated;
grant execute on function public.synapse_mcp_create_token(uuid, text, text, text) to authenticated;
