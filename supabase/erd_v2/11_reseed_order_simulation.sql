-- 2026-11-29 — Repopulate LSCS, DSS and GGFM from "STSWENG Group 3 Mastersheet - DB Order Simulation".
-- Wipes those orgs' old catalog and everything tied to it (orders, payments, ratings, carts, pre-orders,
-- notifications); other orgs are untouched. Full copies of the affected tables: schema backup_20261129.
-- Yuan (yuan_panlilio@dlsu.edu.ph) becomes a member of GGFM and DSS. Prices weren't in the sheet (agreed defaults).

begin;

-- ── Backup ──────────────────────────────────────────────────────────────────────────────────
create schema if not exists backup_20261129;
create table backup_20261129."Product" as table public."Product";
create table backup_20261129."ProductImage" as table public."ProductImage";
create table backup_20261129."ProductVariant" as table public."ProductVariant";
create table backup_20261129."Inventory" as table public."Inventory";
create table backup_20261129."Order" as table public."Order";
create table backup_20261129."OrderInventory" as table public."OrderInventory";
create table backup_20261129."Payment" as table public."Payment";
create table backup_20261129."Rating" as table public."Rating";
create table backup_20261129."RatingImage" as table public."RatingImage";
create table backup_20261129."OrderCart" as table public."OrderCart";
create table backup_20261129."OrderCartItem" as table public."OrderCartItem";
create table backup_20261129."PreOrder" as table public."PreOrder";
create table backup_20261129."Notification" as table public."Notification";
create table backup_20261129."StudentAffiliation" as table public."StudentAffiliation";
create table backup_20261129."Category" as table public."Category";
revoke all on all tables in schema backup_20261129 from public, anon, authenticated;

-- ── Wipe the three orgs ─────────────────────────────────────────────────────────────────────
create temp table reseed_orgs on commit drop as
  select organization_id, acronym from public."Organization" where acronym in ('LSCS', 'DSS', 'GGFM');

delete from public."Order" o                        -- cascades OrderInventory, Payment, Rating, RatingImage
where exists (
  select 1 from public."OrderInventory" oi
  join public."Inventory" i on i.inventory_id = oi.inventory_id
  join public."ProductVariant" v on v.variant_id = i.variant_id
  join public."Product" p on p.product_id = v.product_id
  where oi.order_id = o.order_id and p.organization_id in (select organization_id from reseed_orgs)
);
delete from public."Notification"
where sender_org_id in (select organization_id from reseed_orgs)
   or recipient_org_id in (select organization_id from reseed_orgs);
delete from public."OrderCart" where organization_id in (select organization_id from reseed_orgs);   -- + items
delete from public."PreOrder" where organization_id in (select organization_id from reseed_orgs);
delete from public."Product" where organization_id in (select organization_id from reseed_orgs);     -- + images, variants, inventory

-- ── New catalog ─────────────────────────────────────────────────────────────────────────────
insert into public."Category" (name) values ('Stickers'), ('Caps') on conflict do nothing;

-- One row per variant × size (null name = no named variant, null size = not sized, null stock = 0).
create temp table reseed_rows (
  acronym text, product text, price numeric, members_only boolean, category text,
  preorder_start date, preorder_end date, cover text,
  variant text, size public.product_size, stock integer, variant_image text, sort integer
) on commit drop;

insert into reseed_rows values
  -- LSCS
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Cute Macky','S',10,null,1),
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Cute Macky','M',10,null,2),
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Cute Macky','L',10,null,3),
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Evil Macky','S',10,'images/evil_macky.jpg',4),
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Evil Macky','M',10,'images/evil_macky.jpg',5),
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Evil Macky','L',10,'images/evil_macky.jpg',6),
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Frolicking Macky','S',10,'images/frolicking_macky.jpg',7),
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Frolicking Macky','M',0,'images/frolicking_macky.jpg',8),
  ('LSCS','Macky Code T-Shirt',350,false,'Shirts',null,null,'images/evil_macky.jpg','Frolicking Macky','L',0,'images/frolicking_macky.jpg',9),
  ('LSCS','Officer Shirt',400,true,'Shirts',null,null,'images/tag_shirt.jpg',null,'S',30,null,1),
  ('LSCS','Officer Shirt',400,true,'Shirts',null,null,'images/tag_shirt.jpg',null,'M',20,null,2),
  ('LSCS','Officer Shirt',400,true,'Shirts',null,null,'images/tag_shirt.jpg',null,'L',20,null,3),
  ('LSCS','Officer Shirt',400,true,'Shirts',null,null,'images/tag_shirt.jpg',null,'XL',10,null,4),
  ('LSCS','Stickers 1',50,false,'Stickers',null,null,'images/happy_sticker.jpg','Cute',null,0,'images/happy_sticker.jpg',1),
  ('LSCS','Stickers 1',50,false,'Stickers',null,null,'images/happy_sticker.jpg','Evil',null,2,'images/evil_sticker.jpg',2),
  ('LSCS','Stickers 1',50,false,'Stickers',null,null,'images/happy_sticker.jpg','Frolicking',null,0,'images/frolicking_sticker.jpg',3),
  ('LSCS','Stickers 2',50,false,'Stickers',null,null,'images/happy_sticker.jpg','Cute',null,3,'images/happy_sticker.jpg',1),
  ('LSCS','Stickers 2',50,false,'Stickers',null,null,'images/happy_sticker.jpg','Evil',null,0,'images/evil_sticker.jpg',2),
  ('LSCS','Stickers 2',50,false,'Stickers',null,null,'images/happy_sticker.jpg','Frolicking',null,3,'images/frolicking_sticker.jpg',3),
  -- DSS (Data in Bits: pre-order Nov 25 – Dec 30, 2026; members only; no stock yet)
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 1','S',0,null,1),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 1','M',0,null,2),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 1','L',0,null,3),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 1','XL',0,null,4),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 2','S',0,null,5),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 2','M',0,null,6),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 2','L',0,null,7),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 2','XL',0,null,8),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 3','S',0,null,9),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 3','M',0,null,10),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 3','L',0,null,11),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 3','XL',0,null,12),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 4','S',0,null,13),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 4','M',0,null,14),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 4','L',0,null,15),
  ('DSS','Data in Bits T-Shirt',380,true,'Shirts','2026-11-25','2026-12-30','images/tag_shirt.jpg','Version 4','XL',0,null,16),
  ('DSS','DSS ID Lace',120,false,'ID Laces',null,null,'images/tag_id_lace.jpg','Design 1',null,0,'images/lace1.jpg',1),
  ('DSS','DSS ID Lace',120,false,'ID Laces',null,null,'images/tag_id_lace.jpg','Design 2',null,10,'images/lace2.jpg',2),
  ('DSS','Data Science Stickers',60,false,'Stickers',null,null,'images/tag_magnets.jpg','Bundle 1',null,5,null,1),
  ('DSS','Data Science Stickers',60,false,'Stickers',null,null,'images/tag_magnets.jpg','Bundle 2',null,5,null,2),
  ('DSS','Data Science Stickers',60,false,'Stickers',null,null,'images/tag_magnets.jpg','Bundle 3',null,5,null,3),
  -- GGFM
  ('GGFM','Dino Cap',300,false,'Caps',null,null,null,null,null,20,null,1),
  ('GGFM','DSS Cool Shirt',350,false,'Shirts',null,null,'images/tag_shirt.jpg',null,'S',20,null,1),
  ('GGFM','DSS Cool Shirt',350,false,'Shirts',null,null,'images/tag_shirt.jpg',null,'M',20,null,2),
  ('GGFM','DSS Cool Shirt',350,false,'Shirts',null,null,'images/tag_shirt.jpg',null,'L',5,null,3);

create temp table reseed_products on commit drop as
  select distinct on (r.acronym, r.product)
    gen_random_uuid() as product_id, o.organization_id, o.acronym, o.name as org_name, o.contact_person,
    o.organization_email, o.contact_number, o.social_media_link,
    r.product, r.price, r.members_only, r.category, r.preorder_start, r.preorder_end, r.cover
  from reseed_rows r join public."Organization" o on o.acronym = r.acronym
  order by r.acronym, r.product;

insert into public."Product" (
  product_id, organization_id, category_id, name, price, description, is_active, is_for_members_only,
  pickup_contact_person, pickup_contact_email, pickup_contact_number, pickup_social_url,
  preorder_start_date, preorder_end_date
)
select p.product_id, p.organization_id, (select category_id from public."Category" where name = p.category),
  p.product, p.price, p.product || ' from ' || p.org_name || '.', true, p.members_only,
  p.contact_person, p.organization_email, p.contact_number, p.social_media_link,
  p.preorder_start, p.preorder_end
from reseed_products p;

insert into public."ProductImage" (product_id, image_url, position)
select product_id, cover, 0 from reseed_products where cover is not null;

create temp table reseed_variants on commit drop as
  select gen_random_uuid() as variant_id, p.product_id, p.acronym, p.product,
    coalesce(r.variant, 'Default') as name, r.size, coalesce(r.stock, 0) as stock, r.variant_image, r.sort
  from reseed_rows r join reseed_products p on p.acronym = r.acronym and p.product = r.product;

insert into public."ProductVariant" (variant_id, product_id, name, size, image_url)
select variant_id, product_id, name, size, variant_image from reseed_variants;

insert into public."Inventory" (variant_id, stock_quantity, sku)
select variant_id, stock, inventory_private.variant_sku(acronym, product, name, size, variant_id) from reseed_variants;

-- ── Yuan's memberships ──────────────────────────────────────────────────────────────────────
insert into public."StudentAffiliation" (student_id, organization_id)
select s.student_id, o.organization_id
from public."Student" s cross join public."Organization" o
where s.dlsu_email = 'yuan_panlilio@dlsu.edu.ph' and o.acronym in ('GGFM', 'DSS')
on conflict do nothing;

commit;
