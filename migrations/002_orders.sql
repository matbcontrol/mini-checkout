CREATE TABLE orders (
  id               uuid        PRIMARY KEY,
  number           integer     GENERATED ALWAYS AS IDENTITY (START WITH 1001) UNIQUE,
  idempotency_key  uuid        NOT NULL UNIQUE,
  status           text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  customer_name    text        NOT NULL,
  customer_email   text        NOT NULL,
  customer_address text        NOT NULL,
  subtotal_cents   integer     NOT NULL CHECK (subtotal_cents > 0),
  shipping_cents   integer     NOT NULL CHECK (shipping_cents >= 0),
  total_cents      integer     NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (total_cents = subtotal_cents + shipping_cents)
);

-- product_name and unit_price_cents are copies from the moment of purchase:
-- an old order must not change when the product does.
CREATE TABLE order_items (
  order_id         uuid    NOT NULL REFERENCES orders (id),
  product_id       integer NOT NULL REFERENCES products (id),
  product_name     text    NOT NULL,
  unit_price_cents integer NOT NULL CHECK (unit_price_cents > 0),
  quantity         integer NOT NULL CHECK (quantity > 0),
  -- Also the index for loading the items of one order.
  PRIMARY KEY (order_id, product_id)
);
