-- Companies, employers, and billing orders (schema only; no live payments).
-- Provider is constrained to Paddle (recommended merchant of record) or
-- Stripe Managed Payments. Lemon Squeezy is intentionally excluded.
-- Existing jobs.compensation free text is retained as the display fallback
-- while the structured salary columns are empty.
CREATE TABLE IF NOT EXISTS companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  website text,
  logo_path text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS employers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'owner',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS employer_id uuid REFERENCES employers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS region text,
  ADD COLUMN IF NOT EXISTS salary_min_cents integer,
  ADD COLUMN IF NOT EXISTS salary_max_cents integer,
  ADD COLUMN IF NOT EXISTS salary_currency text,
  ADD COLUMN IF NOT EXISTS salary_period text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS billing_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employer_id uuid NOT NULL REFERENCES employers(id),
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  provider text NOT NULL CHECK (provider IN ('paddle', 'stripe')),
  provider_order_id text UNIQUE,
  status text NOT NULL DEFAULT 'pending',
  currency text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  job_id uuid REFERENCES jobs(id) ON DELETE SET NULL,
  period_days integer NOT NULL DEFAULT 30 CHECK (period_days > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_billing_orders_status_employer
  ON billing_orders (status, employer_id);
