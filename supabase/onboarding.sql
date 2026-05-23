create table if not exists public.purchase_drafts (
	user_id uuid not null references auth.users(id) on delete cascade,
	tenant_id text not null,
	payload jsonb not null default '{}'::jsonb,
	updated_at timestamptz not null default now(),
	primary key (user_id, tenant_id)
);

alter table public.purchase_drafts enable row level security;

drop policy if exists "purchase drafts are owned by user" on public.purchase_drafts;
create policy "purchase drafts are owned by user"
	on public.purchase_drafts
	for all
	using (auth.uid() = user_id)
	with check (auth.uid() = user_id);
