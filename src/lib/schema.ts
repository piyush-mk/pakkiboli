export const SCHEMA = `
create table if not exists worker (
  id uuid primary key, token_hash text not null unique, lang text not null,
  consent_at timestamptz not null, created_at timestamptz not null default now());
create table if not exists job (
  id uuid primary key, worker_id uuid not null references worker(id), created_at timestamptz not null default now());
create table if not exists clip (
  id uuid primary key, worker_id uuid not null references worker(id), sha256 text not null, bytes bytea not null,
  duration_ms int not null, transcript text, created_at timestamptz not null default now());
create index if not exists clip_worker on clip(worker_id, created_at);
create table if not exists draft (
  job_id uuid primary key references job(id), id uuid not null, state text not null, updated_at timestamptz not null default now());
create table if not exists event (
  id uuid primary key, job_id uuid not null references job(id), seq int not null, created_at text not null,
  body text not null, prev_hash text not null, hash text not null, unique(job_id, seq));
alter table worker add column if not exists name text;
alter table job drop constraint if exists job_worker_id_key;
create index if not exists job_worker on job(worker_id, created_at);
alter table worker add column if not exists current_job uuid references job(id);
create table if not exists share (
  id uuid primary key, token_hash text not null unique, job_id uuid not null references job(id), kind text not null,
  with_audio boolean not null default false, created_at timestamptz not null, expires_at timestamptz not null);
create table if not exists shown_name (
  job_id uuid not null references job(id), lang text not null, contractor text not null, site text, primary key(job_id, lang));
create table if not exists record_key (
  worker_id uuid primary key references worker(id), code_hash text not null unique, created_at timestamptz not null default now());
create table if not exists session (
  token_hash text primary key, worker_id uuid not null references worker(id), created_at timestamptz not null default now());
create table if not exists paper (
  id uuid primary key, worker_id uuid not null references worker(id), job_id uuid not null references job(id), sha256 text not null, mime text not null,
  bytes bytea not null, reading text not null, state text not null, days text, created_at timestamptz not null default now());
create index if not exists paper_worker on paper(worker_id, created_at);
create table if not exists translated (event_id uuid not null references event(id), lang text not null, text text not null, primary key(event_id, lang));
create table if not exists used (day date not null, what text not null, n int not null, primary key(day, what));
-- Events can never be changed. They can be removed only while a worker is deleting their whole record (see erase.ts).
create or replace function event_is_append_only() returns trigger language plpgsql as $$
  begin
    if tg_op = 'DELETE' and current_setting('pakkiboli.erasing', true) = 'on' then return old; end if;
    raise exception 'ledger events cannot be changed';
  end $$;
create or replace trigger event_no_change before update or delete on event
  for each row execute function event_is_append_only();
`;
