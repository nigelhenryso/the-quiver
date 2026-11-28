# ERD v2 (STSWENG_ERD_1.pdf) — applied 2026-11-28

Run in order: 01_schema.sql → 02_access.sql → 03_rpcs.sql → 04_seed.sql → 06_checkout.sql → 07_order_pickup.sql → 08_design_fields.sql → 09_online_payment.sql.

- Live project: applied as migrations erd_v2_01a … erd_v2_04e.
- Pre-change copy of every public table, plus function and policy definitions: schema `backup_20261128`.
- These files replace the catalog/order parts of ../policies/*.sql (Tag, ProductTag, VariantTypes, VariantOption,
  ProductVariantCombination, CombinationOption are gone).
- Image columns hold storage paths: `images/…` (stock catalog photos) or `product-media/…` (org uploads).
  `resolveProductMedia` signs both.

- 06_checkout.sql (migration erd_v2_06_checkout): `place_order(p_cart_item_ids uuid[])` RPC for student checkout
  (one org per order, stock check + deduction, clears the cart lines, notifies the org; no Payment row),
  one Rating per order (unique index) and ratings only for Claimed orders.
- 07/08: empty columns the Figma screens need (Order pickup_deadline / pickup_location / claimed_at / discount,
  Product product_line / size_chart_url).
- 09_online_payment.sql: Payment.reference, private.server_secrets (sha256 of PAYMENT_SERVER_TOKEN) and
  `record_online_payment(token, order_id, amount, reference, mode)` — the server records a Maya payment only after
  confirming it with Maya (src/services/onlinePaymentService.ts). Rotating the token: put a new PAYMENT_SERVER_TOKEN
  in .env and update private.server_secrets with its sha256.
- 10_concurrency.sql: place_order(cart_item_ids, request_id) is idempotent per checkout (Order.checkout_request_id);
  add_to_order_cart adds atomically with a stock check; record_online_payment is also callable by anon (webhook).
- 11_reseed_order_simulation.sql (data, 2026-11-29): LSCS/DSS/GGFM catalog from the Order Simulation sheet; old
  orders/carts/pre-orders/ratings/notifications for them wiped (backup schema backup_20261129).
- 12_preorder_by_dates.sql: products with pre-order dates count as pre-orders even before the first reservation.
