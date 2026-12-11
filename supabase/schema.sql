-- ============================================================================
-- MI TURNO - SUPABASE SQL SCHEMA, RLS, REALTIME & SEED DATA
-- Ejecutar completo en el SQL Editor de Supabase
-- ============================================================================

create extension if not exists "uuid-ossp";

-- 1. Workspaces
create table if not exists public.workspaces (
  id uuid primary key default uuid_generate_v4(),
  slug text unique not null,
  name text not null,
  owner_id uuid references auth.users(id) on delete set null,
  brand_color text default '#2563eb',
  created_at timestamptz default now()
);

-- 2. Workspace Members
create table if not exists public.workspace_members (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text check (role in ('owner', 'admin', 'operator')) not null default 'operator',
  created_at timestamptz default now(),
  unique (workspace_id, user_id)
);

-- 3. Queues
create table if not exists public.queues (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  slug text not null,
  status text check (status in ('active', 'paused', 'closed')) not null default 'active',
  ticket_prefix text default '',
  avg_service_minutes integer default 5,
  settings_json jsonb not null default '{}'::jsonb,
  services_json jsonb not null default '[]'::jsonb,
  created_at timestamptz default now(),
  unique (workspace_id, slug)
);

-- 4. Queue Visits
create table if not exists public.queue_visits (
  id uuid primary key default uuid_generate_v4(),
  queue_id uuid not null references public.queues(id) on delete cascade,
  ticket_code text not null,
  visitor_name text not null,
  visitor_contact text default '',
  visitor_email text default '',
  service_name text default 'Servicio General',
  counter_label text,
  operator_name text,
  status text check (status in ('waiting', 'called', 'serving', 'completed', 'skipped', 'cancelled')) not null default 'waiting',
  position integer not null default 0,
  joined_at timestamptz not null default now(),
  called_at timestamptz,
  completed_at timestamptz,
  notes text default ''
);

-- 5. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  timestamp timestamptz not null default now(),
  action_type text not null,
  status_badge text check (status_badge in ('Correcto', 'Advertencia', 'Error')) default 'Correcto',
  author text not null,
  author_role text not null,
  queue_name text,
  details text default ''
);

-- Índices para consultas rápidas y tiempo real
create index if not exists idx_queues_workspace_id on public.queues(workspace_id);
create index if not exists idx_visits_queue_status on public.queue_visits(queue_id, status, joined_at);
create index if not exists idx_audit_workspace_ts on public.audit_logs(workspace_id, timestamp desc);

-- Función auxiliar para validar pertenencia de staff al workspace
create or replace function public.is_workspace_staff(ws_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = ws_id and w.owner_id = auth.uid()
  ) or exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = ws_id and wm.user_id = auth.uid()
  );
$$;

-- Habilitar Row Level Security (RLS)
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.queues enable row level security;
alter table public.queue_visits enable row level security;
alter table public.audit_logs enable row level security;

-- Políticas RLS: Workspaces
drop policy if exists "Lectura pública de workspaces" on public.workspaces;
create policy "Lectura pública de workspaces"
  on public.workspaces for select using (true);

drop policy if exists "Gestión de workspace por staff" on public.workspaces;
create policy "Gestión de workspace por staff"
  on public.workspaces for all
  using (auth.uid() = owner_id or public.is_workspace_staff(id))
  with check (auth.uid() = owner_id);

-- Políticas RLS: Workspace Members
drop policy if exists "Staff ve miembros de su workspace" on public.workspace_members;
create policy "Staff ve miembros de su workspace"
  on public.workspace_members for select
  using (public.is_workspace_staff(workspace_id));

drop policy if exists "Admins gestionan miembros" on public.workspace_members;
create policy "Admins gestionan miembros"
  on public.workspace_members for all
  using (public.is_workspace_staff(workspace_id))
  with check (public.is_workspace_staff(workspace_id));

-- Políticas RLS: Queues
drop policy if exists "Visitantes leen colas activas" on public.queues;
create policy "Visitantes leen colas activas"
  on public.queues for select using (true);

drop policy if exists "Staff gestiona colas del workspace" on public.queues;
create policy "Staff gestiona colas del workspace"
  on public.queues for all
  using (public.is_workspace_staff(workspace_id))
  with check (public.is_workspace_staff(workspace_id));

-- Políticas RLS: Queue Visits
drop policy if exists "Lectura pública de tickets en cola" on public.queue_visits;
create policy "Lectura pública de tickets en cola"
  on public.queue_visits for select using (true);

drop policy if exists "Visitantes pueden unirse a colas activas" on public.queue_visits;
create policy "Visitantes pueden unirse a colas activas"
  on public.queue_visits for insert
  with check (
    exists (
      select 1 from public.queues q
      where q.id = queue_id and q.status = 'active'
    )
  );

drop policy if exists "Visitantes pueden cancelar su ticket en espera" on public.queue_visits;
create policy "Visitantes pueden cancelar su ticket en espera"
  on public.queue_visits for update
  using (true)
  with check (
    public.is_workspace_staff((select q.workspace_id from public.queues q where q.id = queue_id))
    or status = 'cancelled'
  );

-- Políticas RLS: Audit Logs
drop policy if exists "Staff lee auditoría de su workspace" on public.audit_logs;
create policy "Staff lee auditoría de su workspace"
  on public.audit_logs for select
  using (public.is_workspace_staff(workspace_id));

drop policy if exists "Registro de auditoría" on public.audit_logs;
create policy "Registro de auditoría"
  on public.audit_logs for insert with check (true);

-- Habilitar Supabase Realtime para colas y visitas
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queue_visits'
  ) then
    alter publication supabase_realtime add table public.queue_visits;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queues'
  ) then
    alter publication supabase_realtime add table public.queues;
  end if;
end $$;

-- ============================================================================
-- DATOS DE PRUEBA (SEED) PARA MI TURNO
-- ============================================================================
insert into public.workspaces (id, slug, name, brand_color)
values ('11111111-1111-1111-1111-111111111111', 'mi-espacio', 'Mi espacio de trabajo', '#2563eb')
on conflict (slug) do nothing;

insert into public.queues (id, workspace_id, name, slug, status, ticket_prefix, avg_service_minutes, settings_json, services_json)
values (
  '22222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  'Impresiones',
  'impresiones',
  'active',
  '',
  5,
  '{
    "allow_visitor_registration": true,
    "timezone": "America/Caracas",
    "schedule_enabled": true,
    "opening_time": "08:00",
    "closing_time": "18:00",
    "operating_days": [1,2,3,4,5],
    "counters_enabled": true,
    "auto_assign_enabled": true,
    "auto_assign_strategy": "round_robin"
  }'::jsonb,
  '[
    {"id": "srv-1", "name": "Impresión B/N", "duration_minutes": 3, "priority": "normal"},
    {"id": "srv-2", "name": "Impresión Color & Diseño", "duration_minutes": 7, "priority": "normal"},
    {"id": "srv-3", "name": "Plastificado & Encuadernado", "duration_minutes": 10, "priority": "vip"}
  ]'::jsonb
)
on conflict (workspace_id, slug) do nothing;
