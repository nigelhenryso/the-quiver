-- ERD v2 — pickup details shown on the student Orders page ("Pick up by … at …", "Claimed: [DATE]").
-- Set by the org when an order becomes Ready for Pick up / Claimed; null until then.

alter table public."Order"
  add column if not exists pickup_deadline timestamptz,
  add column if not exists pickup_location text,
  add column if not exists claimed_at timestamptz;
