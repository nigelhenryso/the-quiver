-- ERD v2 — safeguards for many users at once.
-- 1. Maya webhooks arrive without a user session: record_online_payment (token-protected) is callable by anon too.
-- 3. place_order takes a checkout request id; repeating it (double click, second tab) returns the same order.
-- 4. add_to_order_cart adds to the cart in one statement, so simultaneous adds can't overwrite each other.

-- 1 ─────────────────────────────────────────────────────────────────────────────────────────
grant execute on function public.record_online_payment(text, uuid, numeric, text, text) to anon;

-- 3 ─────────────────────────────────────────────────────────────────────────────────────────
alter table public."Order" add column if not exists checkout_request_id uuid;
create unique index if not exists order_checkout_request_id_key
  on public."Order" (student_id, checkout_request_id) where checkout_request_id is not null;

drop function if exists public.place_order(uuid[]);
create or replace function public.place_order(p_cart_item_ids uuid[], p_request_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_student uuid := (select auth.uid());
  v_requested int := (select count(distinct id) from unnest(p_cart_item_ids) as ids(id));
  v_found int;
  v_org_count int;
  v_org uuid;
  v_order uuid;
  item record;
begin
  if not exists (select 1 from public."Student" s where s.student_id = v_student) then
    raise exception 'A student account is required.' using errcode = '42501';
  end if;

  -- Same checkout submitted again → the order it already created.
  if p_request_id is not null then
    -- Waits for a concurrent call with the same id to finish before looking.
    perform pg_advisory_xact_lock(hashtextextended(v_student::text || p_request_id::text, 0));
    select order_id into v_order from public."Order"
      where student_id = v_student and checkout_request_id = p_request_id;
    if v_order is not null then return v_order; end if;
  end if;

  if coalesce(v_requested, 0) = 0 then
    raise exception 'Select at least one item to check out.' using errcode = '22023';
  end if;

  select count(*), count(distinct c.organization_id), (array_agg(c.organization_id))[1]
    into v_found, v_org_count, v_org
  from public."OrderCartItem" ci
  join public."OrderCart" c on c.order_cart_id = ci.order_cart_id
  where ci.cart_item_id = any(p_cart_item_ids) and c.student_id = v_student;

  if v_found <> v_requested then
    raise exception 'Some items are no longer in your cart. Review your cart and try again.' using errcode = '22023';
  end if;
  if v_org_count <> 1 then
    raise exception 'Check out items from one organization at a time.' using errcode = '22023';
  end if;

  insert into public."Order" (student_id, checkout_request_id) values (v_student, p_request_id)
    returning order_id into v_order;

  for item in
    select ci.inventory_id, ci.quantity, i.stock_quantity, p.name, p.is_active,
      coalesce(v.price_override, p.price) as unit_price
    from public."OrderCartItem" ci
    join public."Inventory" i on i.inventory_id = ci.inventory_id
    join public."ProductVariant" v on v.variant_id = i.variant_id
    join public."Product" p on p.product_id = v.product_id
    where ci.cart_item_id = any(p_cart_item_ids)
    order by i.inventory_id
    for update of i
  loop
    if not item.is_active then
      raise exception '% is no longer available.', item.name using errcode = '22023';
    end if;
    if item.quantity > item.stock_quantity then
      raise exception 'Only % left of %.', item.stock_quantity, item.name using errcode = '22023';
    end if;
    insert into public."OrderInventory" (inventory_id, order_id, quantity, total_cost)
      values (item.inventory_id, v_order, item.quantity, item.unit_price * item.quantity);
    update public."Inventory"
      set stock_quantity = stock_quantity - item.quantity, updated_at = now()
      where inventory_id = item.inventory_id;
  end loop;

  delete from public."OrderCartItem" where cart_item_id = any(p_cart_item_ids);

  insert into public."Notification" (sender_student_id, recipient_org_id, title, body, notification_type)
    values (v_student, v_org, 'New order',
      'Order #' || upper(left(v_order::text, 8)) || ' was placed and is waiting to be processed.', 'ORDER_UPDATE');

  return v_order;
end;
$$;
revoke all on function public.place_order(uuid[], uuid) from public, anon;
grant execute on function public.place_order(uuid[], uuid) to authenticated;

-- 4 ─────────────────────────────────────────────────────────────────────────────────────────
-- Runs as the student (RLS applies: only visible products, only their own cart).
-- Returns the cart line and the org cart's new unit count, or raises 22023 when stock would be exceeded.
create or replace function public.add_to_order_cart(p_inventory_id uuid, p_quantity integer)
returns table (cart_item_id uuid, cart_count bigint) language plpgsql security invoker set search_path = '' as $$
declare
  v_student uuid := (select auth.uid());
  v_org uuid;
  v_stock integer;
  v_cart uuid;
  v_item uuid;
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Choose a valid quantity.' using errcode = '22023';
  end if;

  select p.organization_id, i.stock_quantity into v_org, v_stock
  from public."Inventory" i
  join public."ProductVariant" v on v.variant_id = i.variant_id
  join public."Product" p on p.product_id = v.product_id
  where i.inventory_id = p_inventory_id and p.is_active;
  if v_org is null then
    raise exception 'This option isn''t available.' using errcode = '22023';
  end if;

  insert into public."OrderCart" (student_id, organization_id) values (v_student, v_org)
    on conflict (student_id, organization_id) do update set organization_id = excluded.organization_id
    returning order_cart_id into v_cart;

  -- One statement: concurrent adds queue on the row instead of overwriting each other.
  insert into public."OrderCartItem" as line (order_cart_id, inventory_id, quantity)
    select v_cart, p_inventory_id, p_quantity where p_quantity <= v_stock
    on conflict (order_cart_id, inventory_id) do update
      set quantity = line.quantity + excluded.quantity, updated_at = now()
      where line.quantity + excluded.quantity <= v_stock
    returning line.cart_item_id into v_item;

  if v_item is null then
    raise exception 'Only % left (including what''s already in your cart).', v_stock using errcode = '22023';
  end if;

  return query select v_item, coalesce(sum(ci.quantity), 0)::bigint
    from public."OrderCartItem" ci where ci.order_cart_id = v_cart;
end;
$$;
revoke all on function public.add_to_order_cart(uuid, integer) from public, anon;
grant execute on function public.add_to_order_cart(uuid, integer) to authenticated;
