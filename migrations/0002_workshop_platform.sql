-- NOVA workshop platform schema
-- Apply after 0001_workshop_intelligence.sql on a fresh database.
-- This migration is source-controlled for reproducible pilot and production setup.

CREATE TABLE IF NOT EXISTS workshops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
  plan TEXT NOT NULL DEFAULT 'trial',
  service_limit INTEGER NOT NULL DEFAULT 500,
  user_limit INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at TEXT,
  session_version INTEGER NOT NULL DEFAULT 1
);

ALTER TABLE service_records ADD COLUMN record_fingerprint TEXT NOT NULL DEFAULT '';
ALTER TABLE service_records ADD COLUMN analytics_status TEXT NOT NULL DEFAULT 'pending' CHECK(analytics_status IN ('pending','approved','rejected'));
ALTER TABLE service_records ADD COLUMN reviewed_at TEXT;
ALTER TABLE service_records ADD COLUMN reviewed_by TEXT;
ALTER TABLE service_records ADD COLUMN consent_marketing INTEGER NOT NULL DEFAULT 0 CHECK(consent_marketing IN (0,1));
ALTER TABLE service_records ADD COLUMN workshop_id TEXT;
ALTER TABLE service_records ADD COLUMN customer_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_records_fingerprint
  ON service_records(owner_id, record_fingerprint) WHERE record_fingerprint <> '';
CREATE INDEX IF NOT EXISTS idx_service_records_analytics_status
  ON service_records(consent_analytics, analytics_status, city, district);
CREATE INDEX IF NOT EXISTS idx_service_records_shop_date
  ON service_records(shop_id, service_date DESC);
CREATE INDEX IF NOT EXISTS idx_service_records_workshop_customer
  ON service_records(workshop_id, customer_id, service_date DESC);
CREATE INDEX IF NOT EXISTS idx_service_records_workshop_date
  ON service_records(workshop_id, service_date DESC);
CREATE INDEX IF NOT EXISTS idx_workshops_status ON workshops(status);

CREATE TABLE IF NOT EXISTS workshop_audit (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_workshop_audit_shop
  ON workshop_audit(workshop_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workshop_customers (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  vehicle_note TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_wc_shop_phone ON workshop_customers(workshop_id, phone);

CREATE TABLE IF NOT EXISTS workshop_suppliers (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS workshop_inventory (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  sku TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  unit TEXT NOT NULL DEFAULT 'عدد',
  quantity REAL NOT NULL DEFAULT 0 CHECK(quantity >= 0),
  min_quantity REAL NOT NULL DEFAULT 0 CHECK(min_quantity >= 0),
  average_cost_toman INTEGER NOT NULL DEFAULT 0 CHECK(average_cost_toman >= 0),
  sale_price_toman INTEGER NOT NULL DEFAULT 0 CHECK(sale_price_toman >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(workshop_id, sku),
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_wi_shop_name ON workshop_inventory(workshop_id, name);

CREATE TABLE IF NOT EXISTS workshop_invoices (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  invoice_no TEXT NOT NULL,
  customer_id TEXT,
  service_record_id TEXT,
  status TEXT NOT NULL DEFAULT 'issued'
    CHECK(status IN ('draft','issued','part_paid','paid','void')),
  invoice_date TEXT NOT NULL,
  subtotal_toman INTEGER NOT NULL DEFAULT 0,
  discount_toman INTEGER NOT NULL DEFAULT 0,
  total_toman INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(workshop_id, invoice_no),
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE,
  FOREIGN KEY(customer_id) REFERENCES workshop_customers(id)
);
CREATE INDEX IF NOT EXISTS idx_win_shop_customer ON workshop_invoices(workshop_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_win_shop_date ON workshop_invoices(workshop_id, invoice_date DESC);

CREATE TABLE IF NOT EXISTS workshop_inventory_movements (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  movement_type TEXT NOT NULL
    CHECK(movement_type IN ('purchase','consumption','adjustment_in','adjustment_out','return_in','return_out')),
  quantity REAL NOT NULL CHECK(quantity > 0),
  unit_cost_toman INTEGER NOT NULL DEFAULT 0 CHECK(unit_cost_toman >= 0),
  supplier_id TEXT,
  service_record_id TEXT,
  invoice_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE,
  FOREIGN KEY(item_id) REFERENCES workshop_inventory(id),
  FOREIGN KEY(supplier_id) REFERENCES workshop_suppliers(id)
);
CREATE INDEX IF NOT EXISTS idx_wim_shop_item_date
  ON workshop_inventory_movements(workshop_id, item_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workshop_expenses (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  title TEXT NOT NULL,
  amount_toman INTEGER NOT NULL CHECK(amount_toman > 0),
  expense_date TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'cash',
  supplier_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE,
  FOREIGN KEY(supplier_id) REFERENCES workshop_suppliers(id)
);
CREATE INDEX IF NOT EXISTS idx_we_shop_date
  ON workshop_expenses(workshop_id, expense_date DESC);

CREATE TABLE IF NOT EXISTS workshop_invoice_lines (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  line_type TEXT NOT NULL CHECK(line_type IN ('labor','part','fee','discount')),
  inventory_item_id TEXT,
  title TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price_toman INTEGER NOT NULL DEFAULT 0,
  unit_cost_toman INTEGER NOT NULL DEFAULT 0,
  line_total_toman INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE,
  FOREIGN KEY(invoice_id) REFERENCES workshop_invoices(id) ON DELETE CASCADE,
  FOREIGN KEY(inventory_item_id) REFERENCES workshop_inventory(id)
);
CREATE INDEX IF NOT EXISTS idx_wil_invoice ON workshop_invoice_lines(workshop_id, invoice_id);

CREATE TABLE IF NOT EXISTS workshop_payments (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL,
  customer_id TEXT,
  invoice_id TEXT,
  amount_toman INTEGER NOT NULL CHECK(amount_toman > 0),
  direction TEXT NOT NULL DEFAULT 'received' CHECK(direction IN ('received','refund')),
  method TEXT NOT NULL DEFAULT 'cash' CHECK(method IN ('cash','card','transfer','credit','other')),
  payment_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE,
  FOREIGN KEY(customer_id) REFERENCES workshop_customers(id),
  FOREIGN KEY(invoice_id) REFERENCES workshop_invoices(id)
);
CREATE INDEX IF NOT EXISTS idx_wp_invoice ON workshop_payments(workshop_id, invoice_id);
CREATE INDEX IF NOT EXISTS idx_wp_shop_date ON workshop_payments(workshop_id, payment_date DESC);

CREATE TABLE IF NOT EXISTS workshop_settings (
  workshop_id TEXT NOT NULL,
  setting_key TEXT NOT NULL,
  setting_value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(workshop_id, setting_key),
  FOREIGN KEY(workshop_id) REFERENCES workshops(id) ON DELETE CASCADE
);

CREATE TRIGGER IF NOT EXISTS trg_workshop_inventory_movement_validate
BEFORE INSERT ON workshop_inventory_movements
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1 FROM workshop_inventory
      WHERE id=NEW.item_id AND workshop_id=NEW.workshop_id AND active=1
    ) THEN RAISE(ABORT, 'invalid workshop inventory item')
  END;
  SELECT CASE
    WHEN NEW.movement_type IN ('consumption','adjustment_out','return_out')
     AND COALESCE((
       SELECT quantity FROM workshop_inventory
       WHERE id=NEW.item_id AND workshop_id=NEW.workshop_id
     ),0) < NEW.quantity
    THEN RAISE(ABORT, 'insufficient stock')
  END;
END;

CREATE TRIGGER IF NOT EXISTS workshop_inventory_movement_apply
AFTER INSERT ON workshop_inventory_movements
BEGIN
  UPDATE workshop_inventory
  SET
    quantity=quantity+CASE
      WHEN NEW.movement_type IN ('purchase','adjustment_in','return_in') THEN NEW.quantity
      ELSE -NEW.quantity
    END,
    average_cost_toman=CASE
      WHEN NEW.movement_type='purchase' AND quantity+NEW.quantity>0
      THEN CAST(ROUND((quantity*average_cost_toman+NEW.quantity*NEW.unit_cost_toman)/(quantity+NEW.quantity)) AS INTEGER)
      WHEN NEW.movement_type IN ('adjustment_in','return_in')
       AND quantity+NEW.quantity>0 AND average_cost_toman=0
      THEN NEW.unit_cost_toman
      ELSE average_cost_toman
    END,
    updated_at=CURRENT_TIMESTAMP
  WHERE id=NEW.item_id AND workshop_id=NEW.workshop_id;
END;


-- NOVA-owned audit trail for consent and market-data review decisions.
CREATE TABLE IF NOT EXISTS nova_audit (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_nova_audit_entity
  ON nova_audit(entity_type, entity_id, created_at DESC);
