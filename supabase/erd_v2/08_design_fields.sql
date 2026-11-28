-- ERD v2 — fields shown in the Figma designs that the schema didn't have. Columns only; no data is written.
-- First undo the sample values an earlier version of 07 wrote into the Order pickup columns.
update public."Order" set pickup_deadline = null, pickup_location = null, claimed_at = null
where pickup_deadline is not null or pickup_location is not null or claimed_at is not null;

-- Product details: "Org Name | Org's Product Line or Collection Name", and the Size Chart image.
alter table public."Product"
  add column if not exists product_line text,
  add column if not exists size_chart_url text; -- storage path like the other image columns

-- Checkout: "Merchandise Total / Discount". Null = no discount.
alter table public."Order"
  add column if not exists discount numeric check (discount >= 0);
