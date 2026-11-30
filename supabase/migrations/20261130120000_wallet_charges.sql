-- Apple Pay charges, sent by an iPhone Shortcuts automation ("Transaction") the moment a card in Wallet is
-- used. The Shortcut cannot sign in, so it carries a personal key made by the app; only a hash of the key is
-- kept here. The Shortcut calls the `wallet-charge` server function, which calls add_wallet_charge with the
-- server key: no function here is callable anonymously. Charges wait here until the app confirms them into the budget (or skips them), then they are
-- deleted: the budget itself stays on the phone.

create extension if not exists pgcrypto with schema extensions;

create table public.wallet_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token_hash text not null unique,       -- sha256 of the key; the key itself is shown once and never stored
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.wallet_tokens enable row level security;
revoke all on public.wallet_tokens from anon, authenticated;

create table public.wallet_charges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0 and amount < 100000),
  refund boolean not null default false,  -- money back (the Shortcut sends a negative amount)
  merchant text not null default '',
  card text not null default '',
  charged_at timestamptz not null default now()
);
create index wallet_charges_user_time on public.wallet_charges (user_id, charged_at);
alter table public.wallet_charges enable row level security;
revoke all on public.wallet_charges from anon, authenticated;

-- A new key for the signed-in user; replaces the old one, so a lost or shared key stops working
create function public.create_wallet_token() returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  token text;
begin
  if me is null then raise exception 'not signed in'; end if;
  token := 'shw_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.wallet_tokens (user_id, token_hash)
  values (me, encode(extensions.digest(token, 'sha256'), 'hex'))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return token;
end $$;

create function public.wallet_token_status() returns table (created_at timestamptz, last_used_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.created_at, t.last_used_at from public.wallet_tokens t where t.user_id = auth.uid();
$$;

-- Turns the automation off: the key stops working and charges still waiting are removed
create function public.revoke_wallet_token() returns void
language sql security definer set search_path = '' as $$
  delete from public.wallet_tokens where user_id = auth.uid();
  delete from public.wallet_charges where user_id = auth.uid();
$$;

-- "$12.34", "12.34 $", "₪12,34", "1,234.56", "-$5.00" → a number (negative = refund); null when unreadable
create function public.parse_wallet_amount(p text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  s text := regexp_replace(coalesce(p, ''), '[^0-9.,-]', '', 'g');
  neg boolean := s like '-%';
  n numeric;
begin
  s := replace(s, '-', '');
  if s ~ ',' and s ~ '\.' then s := replace(s, ',', '');      -- 1,234.56
  elsif s ~ ',[0-9]{1,2}$' then s := replace(s, ',', '.');    -- 12,34 (comma as decimal point)
  else s := replace(s, ',', '');                              -- 1,234
  end if;
  if s !~ '^[0-9]+(\.[0-9]+)?$' then return null; end if;
  n := round(s::numeric, 2);
  return case when neg then -n else n end;
end $$;

-- Called by the wallet-charge server function on the Shortcut's behalf, with the personal key
create function public.add_wallet_charge(p_token text, p_amount text, p_merchant text default '', p_card text default '')
returns text
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  amt numeric;
  shop text := left(btrim(regexp_replace(coalesce(p_merchant, ''), '[[:cntrl:]]+', ' ', 'g')), 120);
  card text := left(btrim(regexp_replace(coalesce(p_card, ''), '[[:cntrl:]]+', ' ', 'g')), 60);
begin
  if p_token is null or length(p_token) > 100 then raise exception 'bad key' using errcode = '28000'; end if;
  select t.user_id into owner from public.wallet_tokens t where t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if owner is null then raise exception 'unknown key' using errcode = '28000'; end if;
  amt := public.parse_wallet_amount(p_amount);
  if amt is null or amt = 0 or abs(amt) >= 100000 then raise exception 'unreadable amount' using errcode = '22023'; end if;
  if (select count(*) from public.wallet_charges c where c.user_id = owner) >= 300 then
    raise exception 'too many charges waiting; open the app' using errcode = '54000';
  end if;
  -- the same tap reported twice (an automation can fire again) is kept once
  if exists (select 1 from public.wallet_charges c where c.user_id = owner and c.amount = abs(amt) and c.refund = (amt < 0)
             and c.merchant = shop and c.charged_at > now() - interval '1 minute') then
    return 'duplicate';
  end if;
  insert into public.wallet_charges (user_id, amount, refund, merchant, card) values (owner, abs(amt), amt < 0, shop, card);
  update public.wallet_tokens set last_used_at = now() where user_id = owner;
  return 'ok';
end $$;

-- The app reads what is waiting and removes what it booked or skipped
create function public.list_wallet_charges()
returns table (id uuid, amount numeric, refund boolean, merchant text, card text, charged_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.amount, c.refund, c.merchant, c.card, c.charged_at from public.wallet_charges c
  where c.user_id = auth.uid() order by c.charged_at;
$$;

create function public.resolve_wallet_charges(p_ids uuid[]) returns integer
language sql security definer set search_path = '' as $$
  with gone as (delete from public.wallet_charges where user_id = auth.uid() and id = any (p_ids) returning 1)
  select count(*)::integer from gone;
$$;

revoke execute on function public.create_wallet_token(), public.wallet_token_status(), public.revoke_wallet_token(),
  public.parse_wallet_amount(text), public.add_wallet_charge(text, text, text, text), public.list_wallet_charges(),
  public.resolve_wallet_charges(uuid[]) from public, anon, authenticated;
grant execute on function public.create_wallet_token(), public.wallet_token_status(), public.revoke_wallet_token(),
  public.list_wallet_charges(), public.resolve_wallet_charges(uuid[]) to authenticated;
grant execute on function public.add_wallet_charge(text, text, text, text), public.parse_wallet_amount(text) to service_role;
grant all on public.wallet_tokens, public.wallet_charges to service_role;
