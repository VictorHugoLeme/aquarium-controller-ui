-- Presets de gradiente da iluminação. Rodar uma vez no SQL Editor do Supabase.
create table if not exists gradient_presets (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 40),
  brilho      smallint not null default 80 check (brilho between 0 and 100),
  stops       jsonb not null check (jsonb_typeof(stops) = 'array'),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists gradient_presets_order_idx
  on gradient_presets (sort_order, created_at);

-- Acesso só pelo backend (DATABASE_URL); bloqueia a API REST pública do Supabase.
alter table gradient_presets enable row level security;
