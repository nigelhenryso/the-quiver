-- A product is a catalog pre-order if it has pre-order dates (new) or already has reservations (old rule).
create or replace function private.has_catalog_preorder(candidate_product_id uuid, candidate_organization_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public."Student" s where s.student_id = (select auth.uid()))
    and (
      exists (
        select 1 from public."Product" p
        where p.product_id = candidate_product_id and p.preorder_start_date is not null
      )
      or exists (
        select 1 from public."PreOrder" r
        join public."ProductVariant" v on v.variant_id = r.variant_id
        where v.product_id = candidate_product_id and r.organization_id = candidate_organization_id
      )
    );
$$;
