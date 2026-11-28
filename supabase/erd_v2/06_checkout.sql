-- ERD v2 — student checkout and ratings.
-- place_order: turns selected cart items (one organization) into an Order. Payment is not recorded here:
--   Face-to-Face orders stay unpaid until pickup; online payment (Maya sandbox) will add the Payment row later.

create or replace function public.place_order(p_cart_item_ids uuid[])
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

  insert into public."Order" (student_id) values (v_student) returning order_id into v_order;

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

revoke all on function public.place_order(uuid[]) from public, anon;
grant execute on function public.place_order(uuid[]) to authenticated;

-- One rating per order, only once the order has been claimed.
create unique index if not exists rating_order_id_key on public."Rating" (order_id);

drop policy if exists "Students rate own orders" on public."Rating";
create policy "Students rate own claimed orders" on public."Rating"
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1 from public."Order" o
      where o.order_id = "Rating".order_id and o.student_id = (select auth.uid()) and o.status = 'Claimed'
    )
  );
