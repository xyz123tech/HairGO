-- HAIRGO DATABASE + STORAGE SECURITY
-- Run this entire script in Supabase Dashboard > SQL Editor.
-- Public visitors can view published styles. Only the two approved emails can manage content.

create extension if not exists pgcrypto;

create table if not exists public.hairstyles (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 90),
  category text not null check (char_length(trim(category)) between 1 and 50),
  description text not null default '' check (char_length(description) <= 300),
  media_path text not null,
  media_type text not null check (media_type in ('image','video')),
  rank integer not null default 10 check (rank between 1 and 100),
  is_best boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists hairstyles_public_order_idx
on public.hairstyles (is_published, rank, created_at desc);

create unique index if not exists hairstyles_one_best_idx
on public.hairstyles (is_best) where is_best = true;

alter table public.hairstyles enable row level security;

drop policy if exists "HairGO public can read published styles" on public.hairstyles;
create policy "HairGO public can read published styles"
on public.hairstyles for select to anon, authenticated
using (
  is_published = true
  or lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
);

drop policy if exists "HairGO admins can insert styles" on public.hairstyles;
create policy "HairGO admins can insert styles"
on public.hairstyles for insert to authenticated
with check (lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com'));

drop policy if exists "HairGO admins can update styles" on public.hairstyles;
create policy "HairGO admins can update styles"
on public.hairstyles for update to authenticated
using (lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com'))
with check (lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com'));

drop policy if exists "HairGO admins can delete styles" on public.hairstyles;
create policy "HairGO admins can delete styles"
on public.hairstyles for delete to authenticated
using (lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com'));

revoke all on table public.hairstyles from anon, authenticated;
grant select on table public.hairstyles to anon, authenticated;
grant insert, update, delete on table public.hairstyles to authenticated;

-- Public media URLs let the inspiration gallery display images and videos.
-- Storage writes remain restricted to the two approved admin email addresses.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values (
  'hairgo-media',
  'hairgo-media',
  true,
  52428800,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "HairGO gallery media is publicly readable" on storage.objects;
create policy "HairGO gallery media is publicly readable"
on storage.objects for select to anon, authenticated
using (bucket_id = 'hairgo-media');

drop policy if exists "HairGO admins can upload media" on storage.objects;
create policy "HairGO admins can upload media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'hairgo-media'
  and lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
);

drop policy if exists "HairGO admins can update media" on storage.objects;
create policy "HairGO admins can update media"
on storage.objects for update to authenticated
using (
  bucket_id = 'hairgo-media'
  and lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
)
with check (
  bucket_id = 'hairgo-media'
  and lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
);

drop policy if exists "HairGO admins can delete media" on storage.objects;
create policy "HairGO admins can delete media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'hairgo-media'
  and lower(coalesce((select auth.jwt() ->> 'email'),'')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
);

-- PINTEREST-STYLE BOARDS MIGRATION (also available separately as boards.sql)
-- HAIRGO BOARDS MIGRATION
-- Run this once in Supabase Dashboard > SQL Editor.
-- Creates admin-managed boards and attaches existing hairstyles to matching boards.

create extension if not exists pgcrypto;

create table if not exists public.boards (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '' check (char_length(description) <= 300),
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists boards_name_lower_unique_idx
on public.boards (lower(name));

alter table public.hairstyles
  add column if not exists board_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'hairstyles_board_id_fkey'
      and conrelid = 'public.hairstyles'::regclass
  ) then
    alter table public.hairstyles
      add constraint hairstyles_board_id_fkey
      foreign key (board_id) references public.boards(id) on delete restrict;
  end if;
end
$$;

-- Create one board for each distinct legacy category that does not already have one.
insert into public.boards (name, slug, description, is_published)
select
  min(trim(h.category)) as name,
  coalesce(nullif(trim(both '-' from regexp_replace(lower(trim(h.category)), '[^a-z0-9]+', '-', 'g')), ''), 'board')
    || '-' || substr(md5(lower(trim(h.category))), 1, 6) as slug,
  'A HairGO collection for ' || min(trim(h.category)) || '.' as description,
  true
from public.hairstyles h
where trim(coalesce(h.category, '')) <> ''
  and not exists (
    select 1 from public.boards b
    where lower(trim(b.name)) = lower(trim(h.category))
  )
group by lower(trim(h.category))
on conflict (slug) do nothing;

-- Attach all existing styles to the board matching their current category.
update public.hairstyles h
set board_id = b.id
from public.boards b
where h.board_id is null
  and lower(trim(h.category)) = lower(trim(b.name));

create index if not exists hairstyles_board_order_idx
on public.hairstyles (board_id, is_published, rank, created_at desc);

alter table public.boards enable row level security;

drop policy if exists "HairGO public can read published boards" on public.boards;
create policy "HairGO public can read published boards"
on public.boards for select to anon, authenticated
using (
  is_published = true
  or lower(coalesce((select auth.jwt() ->> 'email'), '')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
);

drop policy if exists "HairGO admins can create boards" on public.boards;
create policy "HairGO admins can create boards"
on public.boards for insert to authenticated
with check (
  lower(coalesce((select auth.jwt() ->> 'email'), '')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
);

drop policy if exists "HairGO admins can update boards" on public.boards;
create policy "HairGO admins can update boards"
on public.boards for update to authenticated
using (
  lower(coalesce((select auth.jwt() ->> 'email'), '')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
)
with check (
  lower(coalesce((select auth.jwt() ->> 'email'), '')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
);

drop policy if exists "HairGO admins can delete boards" on public.boards;
create policy "HairGO admins can delete boards"
on public.boards for delete to authenticated
using (
  lower(coalesce((select auth.jwt() ->> 'email'), '')) in ('uk7186979@gmail.com','xyz970440@gmail.com')
);

revoke all on table public.boards from anon, authenticated;
grant select on table public.boards to anon, authenticated;
grant insert, update, delete on table public.boards to authenticated;

-- Require each future uploaded hairstyle to belong to a board.
-- If this fails, review any legacy rows with a blank category before retrying.
alter table public.hairstyles alter column board_id set not null;

grant select on table public.hairstyles to anon, authenticated;
grant insert, update, delete on table public.hairstyles to authenticated;