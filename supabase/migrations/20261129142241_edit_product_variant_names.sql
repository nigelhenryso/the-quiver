CREATE OR REPLACE FUNCTION inventory_private.edit_inventory_product(listing jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  seller_id uuid := auth.uid();
  requested_id uuid := (listing->>'product_id')::uuid;
  edit_id uuid := (listing->>'edit_id')::uuid;
  current_version timestamptz;
  last_edit_id uuid;
  seller_acronym text;
  chosen_category uuid;
  product_name text := btrim(listing->>'name');
  product_description text := nullif(btrim(listing->>'description'), '');
  product_price numeric := (listing->>'price')::numeric;
  media_prefix text := seller_id::text || '/' || requested_id::text || '/';
  media record;
  combination record;
  current_variant uuid;
  kept_ids uuid[] := '{}';
begin
  select p.updated_at, p.last_inventory_edit_id, o.acronym into current_version, last_edit_id, seller_acronym
  from public."Product" p join public."Organization" o using (organization_id)
  where p.product_id = requested_id and p.organization_id = seller_id
  for update of p;
  if not found then
    raise exception 'This product is unavailable or belongs to another organization.' using errcode = '42501';
  end if;
  if edit_id is null then raise exception 'An edit ID is required.' using errcode = '22023'; end if;
  if last_edit_id = edit_id then return requested_id; end if;
  if current_version is distinct from (listing->>'expected_updated_at')::timestamptz then
    raise exception 'This listing changed. Reload the edit page before saving again.' using errcode = '22023';
  end if;

  if coalesce(length(product_name), 0) not between 1 and 100
    or length(product_description) > 250
    or product_price is null or product_price < 0 or product_price >= 100000000
    or (listing->>'is_for_members_only') is null
    or coalesce(jsonb_typeof(listing->'images'), '') <> 'array'
    or coalesce(jsonb_typeof(listing->'combinations'), '') <> 'array'
  then
    raise exception 'Check the product details and try again.' using errcode = '22023';
  end if;
  if jsonb_array_length(listing->'combinations') = 0 then
    raise exception 'Stock details are required.' using errcode = '22023';
  end if;

  for media in
    select value as path, 'image/%' as mime from jsonb_array_elements_text(listing->'images')
    union select listing->>'video_path', 'video/mp4' where listing->>'video_path' is not null
    union select entry->>'image_path', 'image/%' from jsonb_array_elements(listing->'combinations') entry
      where entry->>'image_path' is not null
  loop
    if media.mime = 'video/mp4' and exists (
      select from public."Product" where product_id = requested_id and cover_video_path = media.path
    ) then continue; end if;
    if media.mime = 'image/%' and (
      exists (select from public."ProductImage" where product_id = requested_id and image_url = media.path)
      or exists (select from public."ProductVariant" where product_id = requested_id and image_url = media.path)
    ) then continue; end if;
    if media.path is null or not starts_with(media.path, 'product-media/' || media_prefix) or not exists (
      select from storage.objects so where so.bucket_id = 'product-media'
        and 'product-media/' || so.name = media.path and so.metadata->>'mimetype' like media.mime
    ) then
      raise exception 'One of the uploaded files is unavailable.' using errcode = '22023';
    end if;
  end loop;

  chosen_category := inventory_private.resolve_category(listing);

  update public."Product" set name = product_name, description = product_description, price = product_price,
    category_id = coalesce(chosen_category, category_id),
    is_for_members_only = (listing->>'is_for_members_only')::boolean,
    cover_video_path = listing->>'video_path',
    preorder_start_date = (listing->>'preorder_start_date')::date,
    preorder_end_date = (listing->>'preorder_end_date')::date,
    updated_at = clock_timestamp(), last_inventory_edit_id = edit_id
  where product_id = requested_id;

  delete from public."ProductImage" where product_id = requested_id;
  insert into public."ProductImage" (product_id, image_url, position)
    select requested_id, path, (ordinality - 1)::smallint
    from jsonb_array_elements_text(listing->'images') with ordinality as images(path, ordinality);

  select coalesce(array_agg(variant_id), '{}'::uuid[]) into kept_ids
  from jsonb_to_recordset(listing->'combinations') as fields(variant_id uuid)
  where variant_id is not null;

  if exists (
    select 1
    from jsonb_to_recordset(listing->'combinations') as fields(variant_id uuid)
    where variant_id is not null
    group by variant_id having count(*) > 1
  ) then
    raise exception 'Invalid existing variant.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(listing->'combinations') as fields(color text, size text)
    group by lower(coalesce(nullif(btrim(color), ''), 'Default')), inventory_private.require_product_size(size)
    having count(*) > 1
  ) then
    raise exception 'Each variant name and size combination must be unique.' using errcode = '22023';
  end if;

  if exists (
    select from public."ProductVariant" v
    join public."Inventory" i on i.variant_id = v.variant_id
    join public."OrderInventory" oi on oi.inventory_id = i.inventory_id
    where v.product_id = requested_id and v.variant_id <> all(kept_ids)
  ) or exists (
    select from public."ProductVariant" v
    join public."PreOrder" r on r.variant_id = v.variant_id
    where v.product_id = requested_id and v.variant_id <> all(kept_ids)
  ) then
    raise exception 'Variants with orders or preorders cannot be removed.' using errcode = '23503';
  end if;
  delete from public."ProductVariant" where product_id = requested_id and variant_id <> all(kept_ids);

  -- Temporarily release names so two existing variants can swap names under the unique index.
  update public."ProductVariant" v
  set name = '__variant_rename_' || gen_random_uuid()::text
  from jsonb_to_recordset(listing->'combinations') as fields(variant_id uuid, color text)
  where v.product_id = requested_id and v.variant_id = fields.variant_id
    and lower(btrim(v.name)) <> lower(coalesce(nullif(btrim(fields.color), ''), 'Default'));

  for combination in
    select variant_id, coalesce(nullif(btrim(color), ''), 'Default') as name,
      inventory_private.require_product_size(size) as size, stock, previous_stock, price, image_path
    from jsonb_to_recordset(listing->'combinations')
      as fields(variant_id uuid, color text, size text, stock integer, previous_stock integer, price numeric, image_path text)
    order by variant_id
  loop
    if combination.stock is null or combination.stock < 0
      or (combination.price is not null and (combination.price < 0 or combination.price >= 100000000))
    then
      raise exception 'Variant prices and stock must be valid nonnegative amounts.' using errcode = '22023';
    end if;
    current_variant := combination.variant_id;
    if current_variant is not null then
      if combination.previous_stock is null then
        raise exception 'Invalid existing variant.' using errcode = '22023';
      end if;
      update public."ProductVariant"
        set name = combination.name, price_override = combination.price,
            image_url = combination.image_path, updated_at = clock_timestamp()
      where variant_id = current_variant and product_id = requested_id;
      if not found then raise exception 'A variant no longer belongs to this product.' using errcode = '22023'; end if;
      if combination.stock <> combination.previous_stock then
        insert into public."Inventory" (variant_id, stock_quantity) values (current_variant, combination.stock)
          on conflict (variant_id) do update set stock_quantity = excluded.stock_quantity, updated_at = clock_timestamp()
          where "Inventory".stock_quantity in (combination.previous_stock, combination.stock);
        if not found then raise exception 'Stock changed since this page loaded. Reload before editing stock.' using errcode = '22023'; end if;
      end if;
    else
      current_variant := gen_random_uuid();
      insert into public."ProductVariant" (variant_id, product_id, name, size, price_override, image_url)
        values (current_variant, requested_id, combination.name, combination.size, combination.price, combination.image_path);
      insert into public."Inventory" (variant_id, stock_quantity, sku)
        values (current_variant, combination.stock,
          inventory_private.variant_sku(seller_acronym, product_name, combination.name, combination.size, current_variant));
    end if;
  end loop;

  return requested_id;
end;
$function$;
