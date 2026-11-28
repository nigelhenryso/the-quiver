-- ERD v2 — online payments (Maya Checkout sandbox).
-- The Next.js server verifies a payment with Maya (secret key) and then records it through
-- record_online_payment. Students can't insert Payment rows themselves, so the RPC requires a
-- server-only token (PAYMENT_SERVER_TOKEN in .env); only its sha256 is stored here.

alter table public."Payment" add column if not exists reference text; -- provider payment id (Maya)

create table if not exists private.server_secrets (
  name text primary key,
  sha256 text not null
);
revoke all on table private.server_secrets from public, anon, authenticated;

insert into private.server_secrets (name, sha256)
values ('payment_server_token', '98a83e0326c9d286a340603570078ff59ac69a83cec225f628e1f778a5821900')
on conflict (name) do update set sha256 = excluded.sha256;

-- Records a verified online payment for an order (idempotent). Returns the payment_id.
create or replace function public.record_online_payment(
  p_token text, p_order_id uuid, p_amount numeric, p_reference text, p_mode text default 'Maya'
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_expected text := (select sha256 from private.server_secrets where name = 'payment_server_token');
  v_total numeric;
  v_mode uuid;
  v_payment uuid;
begin
  if v_expected is null or p_token is null
    or encode(extensions.digest(p_token, 'sha256'), 'hex') <> v_expected then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;

  select sum(oi.total_cost) - coalesce(max(o.discount), 0) into v_total
  from public."Order" o join public."OrderInventory" oi on oi.order_id = o.order_id
  where o.order_id = p_order_id;
  if v_total is null then
    raise exception 'Order not found.' using errcode = '22023';
  end if;
  if p_amount is distinct from v_total then
    raise exception 'Paid amount (%) does not match the order total (%).', p_amount, v_total using errcode = '22023';
  end if;

  select payment_id into v_payment from public."Payment" where order_id = p_order_id limit 1;
  if v_payment is not null then return v_payment; end if;

  select payment_mode_id into v_mode from public."PaymentMode" where name = p_mode;
  if v_mode is null then
    raise exception 'Unknown payment mode %.', p_mode using errcode = '22023';
  end if;

  insert into public."Payment" (order_id, payment_mode_id, amount, reference)
    values (p_order_id, v_mode, p_amount, p_reference)
    returning payment_id into v_payment;
  return v_payment;
end;
$$;

revoke all on function public.record_online_payment(text, uuid, numeric, text, text) from public, anon;
grant execute on function public.record_online_payment(text, uuid, numeric, text, text) to authenticated;
