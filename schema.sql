-- ===========================================================================
-- معرض الأمين — Postgres schema (Supabase)
-- The app runs this file on every boot; every statement is idempotent.
-- You can also paste it into the Supabase SQL editor by hand.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS admins (
  id            serial PRIMARY KEY,
  username      text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  category    text NOT NULL,
  brand       text NOT NULL DEFAULT '',
  price       numeric(12,2) NOT NULL,
  old_price   numeric(12,2),
  condition   text NOT NULL DEFAULT 'فرز أول',
  status      text NOT NULL DEFAULT 'متوفر',
  description text NOT NULL DEFAULT '',
  specs       text NOT NULL DEFAULT '',
  model       text NOT NULL DEFAULT '',
  image       text NOT NULL DEFAULT '',
  photos      jsonb NOT NULL DEFAULT '[]'::jsonb,
  visible     boolean NOT NULL DEFAULT true,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- A shop that already exists when this file runs gets the two columns it is
-- missing; CREATE TABLE IF NOT EXISTS alone would leave them out.
ALTER TABLE products ADD COLUMN IF NOT EXISTS model  text  NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS photos jsonb NOT NULL DEFAULT '[]'::jsonb;
-- حالة التوفر: متوفر (الافتراضي) / محجوز / اتباع
ALTER TABLE products ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'متوفر';

CREATE INDEX IF NOT EXISTS products_visible_created_idx ON products (visible, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS products_category_idx        ON products (category);

-- One-time markers ("the demo products were already seeded", later: migrations).
-- The unique key is what makes a first boot safe when two serverless instances
-- start at the same moment.
CREATE TABLE IF NOT EXISTS app_meta (
  key        text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
