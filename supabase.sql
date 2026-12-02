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