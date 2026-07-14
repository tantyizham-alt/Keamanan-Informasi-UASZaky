-- -------------------------------------------------------------
-- SQL SCHEMA & SECURITY POLICIES FOR SUPABASE RBAC DEMO
-- -------------------------------------------------------------

-- Enable UUID extension if not already enabled
create extension if not exists "uuid-ossp";

-- 1. Create Profiles Table (user roles)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  full_name text,
  role text not null default 'user' check (role in ('admin', 'moderator', 'user')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Create Documents Table (protected resources)
create table if not exists public.documents (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  content text,
  owner_id uuid references public.profiles(id) on delete cascade not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Create Audit Logs Table (immutable logs)
create table if not exists public.audit_logs (
  id uuid default gen_random_uuid() primary key,
  action text not null,
  table_name text not null,
  performed_by uuid references public.profiles(id) on delete set null,
  details jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security (RLS) on all tables
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.audit_logs enable row level security;

-- Drop existing triggers/functions if they exist (clean setup)
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists on_document_change on public.documents;
drop trigger if exists on_profile_change on public.profiles;
drop trigger if exists check_role_change on public.profiles;

drop function if exists public.handle_new_user();
drop function if exists public.log_document_changes();
drop function if exists public.log_profile_changes();
drop function if exists public.preserve_role_on_update();
drop function if exists public.get_my_role();

-- 4. Security Definer Helper Function to query user role
-- (Runs with database owner privileges to bypass RLS and avoid infinite recursion)
create or replace function public.get_my_role()
returns text security definer as $$
declare
  user_role text;
begin
  select role into user_role from public.profiles where id = auth.uid();
  return coalesce(user_role, 'user');
end;
$$ language plpgsql;

-- 5. Trigger: Auto-create Profile Row when user registers in Supabase Auth
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    -- Seed initial admin/mod by email, others default to 'user'
    case
      when new.email = 'admin@example.com' or new.email = 'admin@test.com' then 'admin'
      when new.email = 'moderator@example.com' or new.email = 'moderator@test.com' then 'moderator'
      else 'user'
    end
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 6. Trigger: Prevent non-admin users from changing user roles
create or replace function public.preserve_role_on_update()
returns trigger as $$
begin
  if old.role <> new.role and (public.get_my_role() is null or public.get_my_role() <> 'admin') then
    raise exception 'Only administrators can change user roles.';
  end if;
  return new;
end;
$$ language plpgsql security definer;

create trigger check_role_change
  before update on public.profiles
  for each row execute procedure public.preserve_role_on_update();

-- 7. Trigger: Automatically write audit logs for document modifications
create or replace function public.log_document_changes()
returns trigger as $$
begin
  if (TG_OP = 'INSERT') then
    insert into public.audit_logs (action, table_name, performed_by, details)
    values ('INSERT', 'documents', auth.uid(), jsonb_build_object('id', new.id, 'title', new.title, 'owner_id', new.owner_id));
    return new;
  elsif (TG_OP = 'UPDATE') then
    insert into public.audit_logs (action, table_name, performed_by, details)
    values ('UPDATE', 'documents', auth.uid(), jsonb_build_object('id', new.id, 'old_title', old.title, 'new_title', new.title, 'old_content', old.content, 'new_content', new.content));
    return new;
  elsif (TG_OP = 'DELETE') then
    insert into public.audit_logs (action, table_name, performed_by, details)
    values ('DELETE', 'documents', auth.uid(), jsonb_build_object('id', old.id, 'title', old.title, 'owner_id', old.owner_id));
    return old;
  end if;
  return null;
end;
$$ language plpgsql security definer;

create trigger on_document_change
  after insert or update or delete on public.documents
  for each row execute procedure public.log_document_changes();

-- 8. Trigger: Automatically write audit logs for user role modifications
create or replace function public.log_profile_changes()
returns trigger as $$
begin
  if (TG_OP = 'UPDATE' and old.role <> new.role) then
    insert into public.audit_logs (action, table_name, performed_by, details)
    values ('ROLE_CHANGE', 'profiles', auth.uid(), jsonb_build_object('user_id', new.id, 'email', new.email, 'old_role', old.role, 'new_role', new.role));
  end if;
  return new;
end;
$$ language plpgsql security definer;

create trigger on_profile_change
  after update on public.profiles
  for each row execute procedure public.log_profile_changes();


-- -------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-- -------------------------------------------------------------

-- A. Policies for 'profiles' table
create policy "Allow users and admins to view profiles" on public.profiles
  for select using (
    auth.uid() = id or public.get_my_role() = 'admin'
  );

create policy "Allow users to update own profile metadata (not role)" on public.profiles
  for update using (
    auth.uid() = id or public.get_my_role() = 'admin'
  );

-- B. Policies for 'documents' table
create policy "View documents policy" on public.documents
  for select using (
    auth.uid() = owner_id or public.get_my_role() in ('admin', 'moderator')
  );

create policy "Create documents policy" on public.documents
  for insert with check (
    auth.uid() = owner_id and public.get_my_role() in ('admin', 'user')
  );

create policy "Update documents policy" on public.documents
  for update using (
    auth.uid() = owner_id or public.get_my_role() in ('admin', 'moderator')
  ) with check (
    auth.uid() = owner_id or public.get_my_role() in ('admin', 'moderator')
  );

create policy "Delete documents policy" on public.documents
  for delete using (
    public.get_my_role() = 'admin' or (auth.uid() = owner_id and public.get_my_role() = 'user')
  );

-- C. Policies for 'audit_logs' table
create policy "Only admins can view audit logs" on public.audit_logs
  for select using (
    public.get_my_role() = 'admin'
  );

-- (Notice: no update/delete policies for audit_logs, making it immutable!)
