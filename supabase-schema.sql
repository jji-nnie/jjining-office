-- 찌닝 오피스 Supabase DB 테이블 + 본인 전용 RLS 정책 + Realtime 동기화 스크립트
-- Supabase Dashboard > SQL Editor에 전체 붙여넣고 Run 하세요.

-- 1. 문서 저장 테이블 (기존 store.js의 home + 16개 LISTS 컬렉션 1:1 호환)
create table if not exists public.office_docs (
  user_id uuid not null references auth.users(id) on delete cascade,
  col text not null,
  doc_id text not null,
  at bigint not null default 0,
  data jsonb not null default '{}'::jsonb,
  search_text text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, col, doc_id)
);

-- 2. 최신순 페이징([이전 기록 더보기]) 및 통합 검색용 인덱스
create index if not exists idx_office_docs_user_col_at
  on public.office_docs (user_id, col, at desc);

create index if not exists idx_office_docs_user_col_updated
  on public.office_docs (user_id, col, updated_at desc);

-- 3. Row Level Security(RLS) 활성화 — 로그인한 본인(auth.uid() = user_id)만 읽기/쓰기/수정/삭제 가능
alter table public.office_docs enable row level security;

drop policy if exists "office_docs_select_own" on public.office_docs;
create policy "office_docs_select_own"
  on public.office_docs
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "office_docs_insert_own" on public.office_docs;
create policy "office_docs_insert_own"
  on public.office_docs
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "office_docs_update_own" on public.office_docs;
create policy "office_docs_update_own"
  on public.office_docs
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "office_docs_delete_own" on public.office_docs;
create policy "office_docs_delete_own"
  on public.office_docs
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 4. PC·모바일 실시간 자동 동기화를 위한 Realtime publication 등록
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'office_docs'
  ) then
    alter publication supabase_realtime add table public.office_docs;
  end if;
end $$;
