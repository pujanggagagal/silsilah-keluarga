-- ============================================================
-- Silsilah Keluarga — Skema Database PostgreSQL (Supabase)
-- Model Graf: Directed Acyclic Graph (DAG)
-- ============================================================

create extension if not exists pgcrypto;

-- 1. Cabang Keluarga (branches)
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  root_person_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 2. Individu (persons) — satu ID tunggal untuk semua cabang
create table if not exists public.persons (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  nickname text,
  title_prefix text,
  title_suffix text,
  gender text not null default 'unknown' check (gender in ('L', 'P', 'unknown')),
  birth_date date,
  birth_year integer check (birth_year is null or (birth_year >= 1000 and birth_year <= 2100)),
  is_living boolean not null default true,
  death_date date,
  death_year integer check (death_year is null or (death_year >= 1000 and death_year <= 2100)),
  address text,
  phone_wa text,
  instagram text,
  tiktok text,
  photo_path text, -- hanya path relatif, mis: avatars/<person_id>/<ts>.webp
  primary_branch_id uuid references public.branches(id) on delete set null,
  notes text,
  created_by_label text, -- nama pengisi opsional (mode tanpa PIN)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- FK opsional dari branches ke root_person_id
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fk_branches_root_person'
  ) then
    alter table public.branches
      add constraint fk_branches_root_person
      foreign key (root_person_id) references public.persons(id) on delete set null;
  end if;
end $$;

-- 3. Relasi Banyak-ke-Banyak Individu & Cabang (bridge person)
create table if not exists public.person_branches (
  person_id uuid not null references public.persons(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  role_in_branch text not null default 'asal' check (role_in_branch in ('asal', 'bridge', 'pasangan')),
  joined_at timestamptz not null default now(),
  primary key (person_id, branch_id)
);

-- 4. Titik Pernikahan / Pasangan (unions)
create table if not exists public.unions (
  id uuid primary key default gen_random_uuid(),
  partner_a_id uuid not null references public.persons(id) on delete restrict,
  partner_b_id uuid references public.persons(id) on delete restrict, -- boleh null jika belum diketahui
  status text not null default 'menikah' check (status in ('menikah', 'cerai', 'wafat', 'tidak_diketahui')),
  marriage_date date,
  marriage_year integer check (marriage_year is null or (marriage_year >= 1000 and marriage_year <= 2100)),
  union_order integer not null default 1,
  branch_id uuid references public.branches(id) on delete set null,
  notes text,
  created_by_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint chk_union_distinct_partners check (partner_b_id is null or partner_a_id <> partner_b_id)
);

-- 5. Anak dari Sebuah Union (union_children)
create table if not exists public.union_children (
  id uuid primary key default gen_random_uuid(),
  union_id uuid not null references public.unions(id) on delete restrict,
  child_id uuid not null references public.persons(id) on delete restrict,
  relation_type text not null default 'kandung' check (relation_type in ('kandung', 'angkat', 'tiri')),
  birth_order integer,
  created_by_label text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index if not exists idx_union_children_unique_active
  on public.union_children (union_id, child_id)
  where deleted_at is null;

-- 6. Anggota & Peran Cabang (siap dipakai di Tahap 3)
create table if not exists public.branch_members (
  branch_id uuid not null references public.branches(id) on delete cascade,
  account_id uuid not null,
  role text not null default 'contributor' check (role in ('owner', 'branch_admin', 'contributor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (branch_id, account_id)
);

-- 7. Pengajuan Sambung Cabang (Link Request — Tahap 3)
create table if not exists public.link_requests (
  id uuid primary key default gen_random_uuid(),
  source_branch_id uuid not null references public.branches(id) on delete cascade,
  target_branch_id uuid not null references public.branches(id) on delete cascade,
  target_person_id uuid references public.persons(id) on delete set null,
  target_union_id uuid references public.unions(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text,
  requested_by_label text,
  reviewed_by_label text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- 8. Antrean Perubahan Sensitif (change_requests — Tahap 3)
create table if not exists public.change_requests (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  action text not null check (action in ('create', 'update', 'delete', 'merge')),
  payload_json jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by_label text,
  reviewed_by_label text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- 9. Riwayat Perubahan / Audit Log (append-only)
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid,
  branch_id uuid,
  actor_label text,
  action text not null,
  old_value_json jsonb,
  new_value_json jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================
-- INDEX KINERJA
-- ============================================================
create index if not exists idx_persons_branch on public.persons (primary_branch_id) where deleted_at is null;
create index if not exists idx_persons_name on public.persons (lower(full_name)) where deleted_at is null;
create index if not exists idx_persons_living on public.persons (is_living) where deleted_at is null;
create index if not exists idx_unions_partner_a on public.unions (partner_a_id) where deleted_at is null;
create index if not exists idx_unions_partner_b on public.unions (partner_b_id) where deleted_at is null;
create index if not exists idx_union_children_union on public.union_children (union_id) where deleted_at is null;
create index if not exists idx_union_children_child on public.union_children (child_id) where deleted_at is null;
create index if not exists idx_person_branches_branch on public.person_branches (branch_id, person_id);
create index if not exists idx_audit_log_entity on public.audit_log (entity_type, entity_id, created_at desc);

-- ============================================================
-- TRIGGER: updated_at otomatis
-- ============================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_branches_updated_at on public.branches;
create trigger trg_branches_updated_at before update on public.branches
  for each row execute function public.set_updated_at();

drop trigger if exists trg_persons_updated_at on public.persons;
create trigger trg_persons_updated_at before update on public.persons
  for each row execute function public.set_updated_at();

drop trigger if exists trg_unions_updated_at on public.unions;
create trigger trg_unions_updated_at before update on public.unions
  for each row execute function public.set_updated_at();

-- ============================================================
-- TRIGGER: Validasi Anti-Siklus (Cycle Detection) pada union_children
-- ============================================================
create or replace function public.prevent_ancestry_cycle()
returns trigger
language plpgsql
as $$
declare
  v_partner_a uuid;
  v_partner_b uuid;
  v_found_cycle boolean := false;
begin
  if new.deleted_at is not null then
    return new;
  end if;

  select partner_a_id, partner_b_id
    into v_partner_a, v_partner_b
  from public.unions
  where id = new.union_id and deleted_at is null;

  if new.child_id = v_partner_a or (v_partner_b is not null and new.child_id = v_partner_b) then
    raise exception 'Siklus terdeteksi: seseorang tidak bisa menjadi anak dari dirinya sendiri.';
  end if;

  with recursive ancestors(person_id, depth) as (
    select p.person_id, 1
    from (
      select v_partner_a as person_id
      union
      select v_partner_b as person_id where v_partner_b is not null
    ) p
    union
    select parents.p_id, a.depth + 1
    from ancestors a
    join public.union_children uc on uc.child_id = a.person_id and uc.deleted_at is null
    join public.unions u on u.id = uc.union_id and u.deleted_at is null
    cross join lateral (values (u.partner_a_id), (u.partner_b_id)) as parents(p_id)
    where parents.p_id is not null and a.depth < 30
  )
  select exists (
    select 1 from ancestors where person_id = new.child_id
  ) into v_found_cycle;

  if v_found_cycle then
    raise exception 'Siklus terdeteksi: seseorang tidak bisa menjadi leluhur dari dirinya sendiri.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_ancestry_cycle on public.union_children;
create trigger trg_prevent_ancestry_cycle
  before insert or update on public.union_children
  for each row execute function public.prevent_ancestry_cycle();

-- ============================================================
-- ROW LEVEL SECURITY (Tahap 1: Tautan Keluarga Tanpa PIN)
-- Catatan: Di Tahap 3, policy dapat diperketat berbasis auth.uid() & branch_members.
-- ============================================================
alter table public.branches enable row level security;
alter table public.persons enable row level security;
alter table public.person_branches enable row level security;
alter table public.unions enable row level security;
alter table public.union_children enable row level security;
alter table public.audit_log enable row level security;

create policy "family_read_branches" on public.branches for select using (true);
create policy "family_write_branches" on public.branches for insert with check (true);
create policy "family_update_branches" on public.branches for update using (true);

create policy "family_read_persons" on public.persons for select using (true);
create policy "family_write_persons" on public.persons for insert with check (true);
create policy "family_update_persons" on public.persons for update using (true);

create policy "family_read_person_branches" on public.person_branches for select using (true);
create policy "family_write_person_branches" on public.person_branches for insert with check (true);

create policy "family_read_unions" on public.unions for select using (true);
create policy "family_write_unions" on public.unions for insert with check (true);
create policy "family_update_unions" on public.unions for update using (true);

create policy "family_read_union_children" on public.union_children for select using (true);
create policy "family_write_union_children" on public.union_children for insert with check (true);
create policy "family_update_union_children" on public.union_children for update using (true);

create policy "family_read_audit_log" on public.audit_log for select using (true);
create policy "family_write_audit_log" on public.audit_log for insert with check (true);

-- Data cabang awal contoh (opsional, bisa diubah dari aplikasi)
insert into public.branches (name, description)
select 'Keluarga Utama', 'Cabang awal jaringan silsilah keluarga'
where not exists (select 1 from public.branches);
