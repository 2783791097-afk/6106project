-- Amounts are integer MockUSDC base units (10^6 per token). Chain times are seconds.
CREATE TABLE IF NOT EXISTS orders (
  chain_id text NOT NULL,
  contract_address text NOT NULL,
  id text NOT NULL,
  employer_address text NOT NULL,
  freelancer_address text NOT NULL,
  primary_arbitrator text NOT NULL,
  backup_arbitrator text NOT NULL,
  terms_hash text NOT NULL,
  review_window numeric NOT NULL,
  arbitration_window numeric NOT NULL,
  total_amount numeric(78,0) NOT NULL CHECK (total_amount > 0),
  milestone_count int NOT NULL CHECK (milestone_count BETWEEN 1 AND 10),
  settled_count int NOT NULL CHECK (settled_count BETWEEN 0 AND milestone_count),
  status smallint NOT NULL CHECK (status BETWEEN 0 AND 3),
  employer_claimable numeric(78,0) NOT NULL CHECK (employer_claimable >= 0),
  freelancer_claimable numeric(78,0) NOT NULL CHECK (freelancer_claimable >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, contract_address, id)
);

CREATE INDEX IF NOT EXISTS orders_recent_idx
  ON orders (chain_id, contract_address, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS milestones (
  chain_id text NOT NULL,
  contract_address text NOT NULL,
  order_id text NOT NULL,
  idx int NOT NULL CHECK (idx BETWEEN 0 AND 9),
  amount numeric(78,0) NOT NULL CHECK (amount > 0),
  due_at numeric NOT NULL,
  delivery_hash text NOT NULL,
  review_end numeric NOT NULL,
  to_freelancer numeric(78,0) NOT NULL CHECK (to_freelancer >= 0),
  to_employer numeric(78,0) NOT NULL CHECK (to_employer >= 0),
  status smallint NOT NULL CHECK (status BETWEEN 0 AND 4),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, contract_address, order_id, idx),
  FOREIGN KEY (chain_id, contract_address, order_id)
    REFERENCES orders (chain_id, contract_address, id) ON DELETE CASCADE
);

-- Backend uses a trusted server-only database connection; no public client write policy.
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE milestones ENABLE ROW LEVEL SECURITY;
