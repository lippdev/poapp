create sequence public.synapse_notion_revision as bigint;

create table public.synapse_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name, E' \t\r\n')) between 1 and 120)
);

create table public.synapse_workspace_members (
  workspace_id uuid not null references public.synapse_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  primary key (workspace_id, user_id)
);

create index synapse_workspace_members_user_idx on public.synapse_workspace_members (user_id);

create table public.synapse_notion_connections (
  workspace_id uuid not null,
  user_id uuid not null,
  notion_workspace_id uuid,
  notion_workspace_name text,
  encrypted_token text check (encrypted_token <> ''),
  oauth_state_hash text unique check (oauth_state_hash ~ '^[0-9a-f]{64}$'),
  oauth_state_expires_at timestamptz check (isfinite(oauth_state_expires_at)),
  revision bigint not null default nextval('public.synapse_notion_revision') check (revision > 0),
  connected_at timestamptz,
  primary key (workspace_id, user_id),
  foreign key (workspace_id, user_id)
    references public.synapse_workspace_members(workspace_id, user_id) on delete cascade,
  check ((oauth_state_hash is null) = (oauth_state_expires_at is null)),
  check ((connected_at is null) = (encrypted_token is null)
     and (connected_at is null) = (notion_workspace_id is null)),
  check (connected_at is not null or notion_workspace_name is null)
);

create table public.synapse_notion_mappings (
  workspace_id uuid not null,
  user_id uuid not null,
  source_id uuid not null,
  kind text not null check (kind in ('product', 'meeting', 'memory', 'discovery', 'feedback',
    'user_story', 'task', 'decision', 'stakeholder', 'acceptance_criterion')),
  properties jsonb not null check (jsonb_typeof(properties) = 'object'),
  revision bigint not null default nextval('public.synapse_notion_revision') check (revision > 0),
  watermark timestamptz check (isfinite(watermark)),
  visible_until timestamptz check (isfinite(visible_until)),
  primary key (workspace_id, user_id, source_id),
  unique (workspace_id, user_id, source_id, kind),
  foreign key (workspace_id, user_id)
    references public.synapse_notion_connections(workspace_id, user_id) on delete cascade
);

create table public.synapse_notion_records (
  workspace_id uuid not null,
  user_id uuid not null,
  source_id uuid not null,
  notion_id uuid not null,
  kind text not null,
  title text not null,
  source_url text not null,
  edited_at timestamptz not null check (isfinite(edited_at)),
  fields jsonb not null check (
    jsonb_typeof(fields) = 'object'
    and fields - array['summary', 'status', 'objectives', 'business_context', 'business_rules',
      'acceptance_criteria', 'due_date', 'occurred_at', 'priority'] = '{}'::jsonb
    and not jsonb_path_exists(fields, 'strict $.* ? (@.type() != "string")')
  ),
  relations jsonb not null check (
    jsonb_typeof(relations) = 'array'
    and relations = jsonb_path_query_array(relations, 'strict $[*] ? (
      @.type() == "object"
      && @.property_id.type() == "string" && @.property_id != ""
      && @.target_id.type() == "string"
      && @.target_id like_regex "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
      && (@.role == "product" || @.role == "related")
    )')
  ),
  primary key (workspace_id, user_id, source_id, notion_id),
  foreign key (workspace_id, user_id, source_id, kind)
    references public.synapse_notion_mappings(workspace_id, user_id, source_id, kind) on delete cascade
);

alter table public.synapse_workspaces enable row level security;
alter table public.synapse_workspace_members enable row level security;
alter table public.synapse_notion_connections enable row level security;
alter table public.synapse_notion_mappings enable row level security;
alter table public.synapse_notion_records enable row level security;

create policy synapse_workspaces_select on public.synapse_workspaces for select to authenticated using (
  exists (
    select 1 from public.synapse_workspace_members m
    where m.workspace_id = synapse_workspaces.id and m.user_id = (select auth.uid())
  )
);

create policy synapse_workspace_members_select on public.synapse_workspace_members
  for select to authenticated using (user_id = (select auth.uid()));

create policy synapse_notion_connections_select on public.synapse_notion_connections
  for select to authenticated using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.synapse_workspace_members m
      where m.workspace_id = synapse_notion_connections.workspace_id and m.user_id = synapse_notion_connections.user_id
    )
  );

create policy synapse_notion_mappings_select on public.synapse_notion_mappings
  for select to authenticated using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.synapse_notion_connections c
      where c.workspace_id = synapse_notion_mappings.workspace_id
        and c.user_id = synapse_notion_mappings.user_id and c.connected_at is not null
    )
  );

create policy synapse_notion_records_select on public.synapse_notion_records
  for select to authenticated using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.synapse_notion_mappings m
      where m.workspace_id = synapse_notion_records.workspace_id and m.user_id = synapse_notion_records.user_id
        and m.source_id = synapse_notion_records.source_id and m.visible_until > statement_timestamp()
    )
  );

revoke all on public.synapse_workspaces, public.synapse_workspace_members, public.synapse_notion_connections,
  public.synapse_notion_mappings, public.synapse_notion_records from public, anon, authenticated, service_role;
revoke all on sequence public.synapse_notion_revision from public, anon, authenticated, service_role;

grant select (id, name) on public.synapse_workspaces to authenticated;
grant select (workspace_id, user_id, role) on public.synapse_workspace_members to authenticated;
grant select (workspace_id, user_id, notion_workspace_id, notion_workspace_name, revision, connected_at)
  on public.synapse_notion_connections to authenticated;
grant select (workspace_id, user_id, source_id, kind, properties, revision, watermark, visible_until)
  on public.synapse_notion_mappings to authenticated;
grant select (workspace_id, user_id, source_id, notion_id, kind, title, source_url, edited_at, fields)
  on public.synapse_notion_records to authenticated;
grant select on public.synapse_workspaces, public.synapse_workspace_members, public.synapse_notion_connections,
  public.synapse_notion_mappings, public.synapse_notion_records to service_role;

create function public.synapse_create_workspace(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_workspace uuid;
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  insert into public.synapse_workspaces (name) values (btrim(p_name, E' \t\r\n'))
    returning id into v_workspace;
  insert into public.synapse_workspace_members (workspace_id, user_id, role)
    values (v_workspace, v_user, 'owner');
  return v_workspace;
end;
$$;

create function public.synapse_notion_edges(p_workspace_id uuid)
returns table (source_id uuid, target_id uuid, role text)
language sql
stable
security definer
set search_path = ''
as $$
  with visible as materialized (
    select r.notion_id, r.relations
    from public.synapse_notion_records r
    join public.synapse_notion_mappings m using (workspace_id, user_id, source_id)
    join public.synapse_notion_connections c using (workspace_id, user_id)
    join public.synapse_workspace_members member using (workspace_id, user_id)
    where r.workspace_id = p_workspace_id and r.user_id = (select auth.uid())
      and c.connected_at is not null and m.visible_until > statement_timestamp()
  )
  select distinct src.notion_id, dst.notion_id, edge.value->>'role'
  from visible src
  cross join lateral jsonb_array_elements(src.relations) as edge(value)
  join visible dst on dst.notion_id = (edge.value->>'target_id')::uuid;
$$;

create function public.synapse_begin_notion_oauth(
  p_workspace_id uuid, p_user_id uuid, p_oauth_state_hash text, p_oauth_state_expires_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_oauth_state_hash is null or p_oauth_state_expires_at is null
     or p_oauth_state_expires_at <= statement_timestamp() then
    raise exception 'invalid Notion OAuth state' using errcode = '22023';
  end if;

  perform 1 from public.synapse_workspace_members
    where workspace_id = p_workspace_id and user_id = p_user_id for key share;
  if not found then return false; end if;

  insert into public.synapse_notion_connections (workspace_id, user_id, oauth_state_hash, oauth_state_expires_at)
    values (p_workspace_id, p_user_id, p_oauth_state_hash, p_oauth_state_expires_at)
  on conflict (workspace_id, user_id) do update
    set oauth_state_hash = excluded.oauth_state_hash, oauth_state_expires_at = excluded.oauth_state_expires_at;
  return true;
end;
$$;

create function public.synapse_complete_notion_oauth(
  p_workspace_id uuid, p_user_id uuid, p_oauth_state_hash text,
  p_notion_workspace_id uuid, p_notion_workspace_name text, p_encrypted_token text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_workspace_id uuid;
begin
  if p_notion_workspace_id is null or p_encrypted_token is null then
    raise exception 'invalid Notion credentials' using errcode = '22023';
  end if;

  perform 1 from public.synapse_workspace_members
    where workspace_id = p_workspace_id and user_id = p_user_id for key share;
  if not found then return false; end if;

  select notion_workspace_id into v_previous_workspace_id
  from public.synapse_notion_connections
  where workspace_id = p_workspace_id and user_id = p_user_id
    and oauth_state_hash = p_oauth_state_hash and oauth_state_expires_at > clock_timestamp()
  for update;
  if not found then return false; end if;

  update public.synapse_notion_connections
  set notion_workspace_id = p_notion_workspace_id, notion_workspace_name = p_notion_workspace_name,
    encrypted_token = p_encrypted_token, oauth_state_hash = null, oauth_state_expires_at = null,
    revision = nextval('public.synapse_notion_revision'), connected_at = statement_timestamp()
  where workspace_id = p_workspace_id and user_id = p_user_id and oauth_state_expires_at > clock_timestamp();
  if not found then return false; end if;

  if v_previous_workspace_id is distinct from p_notion_workspace_id then
    delete from public.synapse_notion_mappings where workspace_id = p_workspace_id and user_id = p_user_id;
  else
    delete from public.synapse_notion_records where workspace_id = p_workspace_id and user_id = p_user_id;
    update public.synapse_notion_mappings
    set watermark = null, visible_until = null, revision = nextval('public.synapse_notion_revision')
    where workspace_id = p_workspace_id and user_id = p_user_id;
  end if;
  return true;
end;
$$;

create function public.synapse_disconnect_notion(
  p_workspace_id uuid, p_user_id uuid, p_connection_revision bigint default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.synapse_workspace_members
    where workspace_id = p_workspace_id and user_id = p_user_id for key share;
  if not found then return false; end if;

  delete from public.synapse_notion_connections
    where workspace_id = p_workspace_id and user_id = p_user_id
      and (p_connection_revision is null or revision = p_connection_revision);
  return found;
end;
$$;

create function public.synapse_set_notion_mapping(
  p_workspace_id uuid, p_user_id uuid, p_source_id uuid, p_kind text, p_properties jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revision bigint;
begin
  perform 1 from public.synapse_workspace_members
    where workspace_id = p_workspace_id and user_id = p_user_id for key share;
  if not found then return null; end if;

  perform 1 from public.synapse_notion_connections
    where workspace_id = p_workspace_id and user_id = p_user_id and connected_at is not null for update;
  if not found then return null; end if;

  select revision into v_revision from public.synapse_notion_mappings
  where workspace_id = p_workspace_id and user_id = p_user_id and source_id = p_source_id
    and kind = p_kind and properties = p_properties;
  if found then return v_revision; end if;

  delete from public.synapse_notion_records
    where workspace_id = p_workspace_id and user_id = p_user_id and source_id = p_source_id;

  insert into public.synapse_notion_mappings (workspace_id, user_id, source_id, kind, properties)
    values (p_workspace_id, p_user_id, p_source_id, p_kind, p_properties)
  on conflict (workspace_id, user_id, source_id) do update
    set kind = excluded.kind, properties = excluded.properties, revision = excluded.revision,
        watermark = null, visible_until = null
  returning revision into v_revision;
  return v_revision;
end;
$$;

create function public.synapse_remove_notion_mapping(p_workspace_id uuid, p_user_id uuid, p_source_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.synapse_workspace_members
    where workspace_id = p_workspace_id and user_id = p_user_id for key share;
  if not found then return false; end if;

  perform 1 from public.synapse_notion_connections
    where workspace_id = p_workspace_id and user_id = p_user_id for update;
  if not found then return false; end if;

  delete from public.synapse_notion_mappings
    where workspace_id = p_workspace_id and user_id = p_user_id and source_id = p_source_id;
  return found;
end;
$$;

create function public.synapse_invalidate_notion_source(
  p_workspace_id uuid, p_user_id uuid, p_source_id uuid, p_mapping_revision bigint
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.synapse_workspace_members
    where workspace_id = p_workspace_id and user_id = p_user_id for key share;
  if not found then return false; end if;

  perform 1 from public.synapse_notion_connections
    where workspace_id = p_workspace_id and user_id = p_user_id for share;
  if not found then return false; end if;

  update public.synapse_notion_mappings
  set revision = nextval('public.synapse_notion_revision'), watermark = null, visible_until = null
  where workspace_id = p_workspace_id and user_id = p_user_id and source_id = p_source_id
    and revision = p_mapping_revision;
  if not found then return false; end if;

  delete from public.synapse_notion_records
    where workspace_id = p_workspace_id and user_id = p_user_id and source_id = p_source_id;
  return true;
end;
$$;

create function public.synapse_apply_notion_sync(
  p_workspace_id uuid, p_user_id uuid, p_source_id uuid, p_mapping_revision bigint,
  p_connection_revision bigint, p_watermark timestamptz, p_visible_until timestamptz,
  p_records jsonb, p_complete boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  if jsonb_typeof(p_records) is distinct from 'array' or p_complete is null then
    raise exception 'invalid Notion sync payload' using errcode = '22023';
  end if;

  perform 1 from public.synapse_workspace_members
    where workspace_id = p_workspace_id and user_id = p_user_id for key share;
  if not found then return false; end if;

  perform 1 from public.synapse_notion_connections
    where workspace_id = p_workspace_id and user_id = p_user_id and connected_at is not null
      and revision = p_connection_revision for share;
  if not found then return false; end if;

  update public.synapse_notion_mappings
  set revision = nextval('public.synapse_notion_revision'), watermark = greatest(watermark, p_watermark),
    visible_until = case when p_complete then p_visible_until else visible_until end
  where workspace_id = p_workspace_id and user_id = p_user_id and source_id = p_source_id
    and revision = p_mapping_revision
    and case when p_complete then p_visible_until > clock_timestamp() else visible_until > clock_timestamp() end
  returning kind into v_kind;
  if not found then return false; end if;

  if exists (
    select 1 from jsonb_array_elements(p_records) as item(value)
    where jsonb_typeof(item.value) is distinct from 'object'
      or item.value - array['notion_id', 'kind', 'title', 'source_url', 'edited_at', 'fields', 'relations'] <> '{}'::jsonb
      or item.value->>'kind' is distinct from v_kind
  ) then
    raise exception 'Notion record does not match mapping' using errcode = '22023';
  end if;

  insert into public.synapse_notion_records as current_record
    (workspace_id, user_id, source_id, notion_id, kind, title, source_url, edited_at, fields, relations)
  select p_workspace_id, p_user_id, p_source_id, r.notion_id, v_kind, r.title, r.source_url,
    r.edited_at, r.fields, r.relations
  from jsonb_to_recordset(p_records) as r(
    notion_id uuid, title text, source_url text, edited_at timestamptz, fields jsonb, relations jsonb
  )
  on conflict (workspace_id, user_id, source_id, notion_id) do update
    set title = excluded.title, source_url = excluded.source_url, edited_at = excluded.edited_at,
      fields = excluded.fields, relations = excluded.relations
    where current_record.edited_at <= excluded.edited_at;

  if p_complete then
    delete from public.synapse_notion_records r
    where r.workspace_id = p_workspace_id and r.user_id = p_user_id and r.source_id = p_source_id
      and not exists (
        select 1 from jsonb_to_recordset(p_records) as incoming(notion_id uuid) where incoming.notion_id = r.notion_id
      );
  end if;
  return true;
end;
$$;

revoke all on function public.synapse_create_workspace(text), public.synapse_notion_edges(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.synapse_create_workspace(text), public.synapse_notion_edges(uuid)
  to authenticated;

revoke all on function public.synapse_begin_notion_oauth(uuid, uuid, text, timestamptz),
  public.synapse_complete_notion_oauth(uuid, uuid, text, uuid, text, text),
  public.synapse_disconnect_notion(uuid, uuid, bigint),
  public.synapse_set_notion_mapping(uuid, uuid, uuid, text, jsonb),
  public.synapse_remove_notion_mapping(uuid, uuid, uuid),
  public.synapse_invalidate_notion_source(uuid, uuid, uuid, bigint),
  public.synapse_apply_notion_sync(uuid, uuid, uuid, bigint, bigint, timestamptz, timestamptz, jsonb, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.synapse_begin_notion_oauth(uuid, uuid, text, timestamptz),
  public.synapse_complete_notion_oauth(uuid, uuid, text, uuid, text, text),
  public.synapse_disconnect_notion(uuid, uuid, bigint),
  public.synapse_set_notion_mapping(uuid, uuid, uuid, text, jsonb),
  public.synapse_remove_notion_mapping(uuid, uuid, uuid),
  public.synapse_invalidate_notion_source(uuid, uuid, uuid, bigint),
  public.synapse_apply_notion_sync(uuid, uuid, uuid, bigint, bigint, timestamptz, timestamptz, jsonb, boolean)
  to service_role;
