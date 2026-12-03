-- ============================================================
-- Migration 0023: Pricing System, Setup Wizard, Roles
-- ============================================================

-- ── translation_service_pricing ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS translation_service_pricing (
  id               uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  service_type     text         NOT NULL
    CHECK (service_type IN ('translation','interpretation','simultaneous','notary','livescan','document_assistance','general')),
  language_key     text         NOT NULL DEFAULT 'default',
  pricing_key      text         NOT NULL,
  value_numeric    numeric(14,4),
  value_text       text,
  unit             text
    CHECK (unit IN ('word','page','document','hour','per_act','per_card','flat','custom') OR unit IS NULL),
  label            text         NOT NULL,
  is_customer_facing boolean    NOT NULL DEFAULT true,
  notes            text,
  status           text         NOT NULL DEFAULT 'approved'
    CHECK (status IN ('draft','approved')),
  submitted_by     uuid         REFERENCES translation_employees(id),
  approved_by      uuid         REFERENCES translation_employees(id),
  submitted_at     timestamptz,
  approved_at      timestamptz,
  created_at       timestamptz  NOT NULL DEFAULT now(),
  updated_at       timestamptz  NOT NULL DEFAULT now(),
  UNIQUE(service_type, language_key, pricing_key)
);

-- ── translation_pricing_history ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS translation_pricing_history (
  id                uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_id        uuid         NOT NULL REFERENCES translation_service_pricing(id) ON DELETE CASCADE,
  old_value_numeric numeric(14,4),
  old_value_text    text,
  new_value_numeric numeric(14,4),
  new_value_text    text,
  changed_by        uuid         REFERENCES translation_employees(id),
  changed_at        timestamptz  NOT NULL DEFAULT now()
);

-- ── translation_wizard_sections ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS translation_wizard_sections (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  section_key   text        NOT NULL UNIQUE,
  status        text        NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','in_progress','done')),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- ── Extend translation_translators ────────────────────────────────────────
ALTER TABLE translation_translators ADD COLUMN IF NOT EXISTS is_preferred        boolean      NOT NULL DEFAULT false;
ALTER TABLE translation_translators ADD COLUMN IF NOT EXISTS is_backup           boolean      NOT NULL DEFAULT false;
ALTER TABLE translation_translators ADD COLUMN IF NOT EXISTS vendor_min_hours    numeric(4,1);
ALTER TABLE translation_translators ADD COLUMN IF NOT EXISTS vendor_court_rate   numeric(10,2);
ALTER TABLE translation_translators ADD COLUMN IF NOT EXISTS vendor_simultaneous_rate numeric(10,2);
ALTER TABLE translation_translators ADD COLUMN IF NOT EXISTS payment_terms       text;
ALTER TABLE translation_translators ADD COLUMN IF NOT EXISTS availability_notes  text;

-- ── Indexes ───────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_service_pricing_type    ON translation_service_pricing(service_type);
CREATE INDEX IF NOT EXISTS idx_service_pricing_lang    ON translation_service_pricing(language_key);
CREATE INDEX IF NOT EXISTS idx_service_pricing_status  ON translation_service_pricing(status);
CREATE INDEX IF NOT EXISTS idx_pricing_history_pid     ON translation_pricing_history(pricing_id);
CREATE INDEX IF NOT EXISTS idx_wizard_sections_key     ON translation_wizard_sections(section_key);

-- ── Triggers ─────────────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TRIGGER trg_service_pricing_updated
    BEFORE UPDATE ON translation_service_pricing FOR EACH ROW EXECUTE FUNCTION set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER trg_wizard_sections_updated
    BEFORE UPDATE ON translation_wizard_sections FOR EACH ROW EXECUTE FUNCTION set_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── RLS ───────────────────────────────────────────────────────────────────
ALTER TABLE translation_service_pricing  ENABLE ROW LEVEL SECURITY;
ALTER TABLE translation_pricing_history  ENABLE ROW LEVEL SECURITY;
ALTER TABLE translation_wizard_sections  ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN CREATE POLICY "employees_all" ON translation_service_pricing
  TO authenticated USING (is_employee()) WITH CHECK (is_employee());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE POLICY "employees_all" ON translation_pricing_history
  TO authenticated USING (is_employee()) WITH CHECK (is_employee());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE POLICY "employees_all" ON translation_wizard_sections
  TO authenticated USING (is_employee()) WITH CHECK (is_employee());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── Seed wizard sections ──────────────────────────────────────────────────
INSERT INTO translation_wizard_sections (section_key, status) VALUES
  ('translation_pricing',    'pending'),
  ('interpretation_pricing', 'pending'),
  ('simultaneous',           'pending'),
  ('notary_pricing',         'pending'),
  ('livescan_pricing',       'pending'),
  ('document_assistance',    'pending'),
  ('general_pricing',        'pending'),
  ('vendor_directory',       'pending')
ON CONFLICT (section_key) DO NOTHING;

-- ── Seed roles config ─────────────────────────────────────────────────────
INSERT INTO translation_system_settings (key, value, description) VALUES (
  'roles_config',
  '{"inwoo":{"name":"Inwoo","title":"Remote Operations & Business Administration","responsibilities":["Answer incoming phone calls and emails","Handle customer inquiries and follow-ups","Provide quotes and schedule appointments","Assign and manage translation and interpretation projects","Coordinate vendors, deadlines, quality control, and deliveries","Handle accounting, bookkeeping, invoicing, collections, and vendor payments","Manage digital records and business administration","Direct Korean-speaking customers to John or Jenny as appropriate"],"default_job_types":["translation","interpretation","equipment_rental"]},"john":{"name":"John","title":"Office Operations","responsibilities":["Greet and assist walk-in customers","Handle Korean-speaking customer inquiries as needed","Receive, scan, and process physical documents","Perform notary, Live Scan, and fingerprinting services","Handle authorized document assistance and court filings","Collect and record in-person payments","Manage office supplies, equipment, and physical records","Handle physical document pickups, mailing, and deliveries"],"default_job_types":["notary"]},"mom":{"name":"Jenny","title":"Korean Language Services","responsibilities":["Handle Korean translation and interpretation assignments","Proofread and review Korean translations","Handle Korean-speaking customer inquiries, particularly complex matters","Communicate availability, deadlines, and project completion"],"default_job_types":["translation","interpretation"],"notes":"Default for Korean language assignments"},"workflow_rules":["Inwoo is the primary contact for phone calls and emails","Korean-language inquiries are transferred to John or Jenny as appropriate","John handles in-person office services","Inwoo coordinates translation and interpretation assignments","Korean translation and interpretation assignments default to Jenny","John records all in-person payments","Inwoo manages accounting and financial records","Everyone updates job statuses, deadlines, payments, and completion information in the dashboard"]}',
  'Team roles and responsibilities configuration'
) ON CONFLICT (key) DO NOTHING;

INSERT INTO translation_system_settings (key, value, description) VALUES (
  'cancellation_policy_interpretation',
  'Cancellations within 24 hours are charged 100% of the applicable booked interpretation fee.',
  'Default cancellation policy shown in interpretation quotes'
) ON CONFLICT (key) DO NOTHING;
