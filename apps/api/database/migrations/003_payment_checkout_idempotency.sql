ALTER TABLE escrow_transactions ADD COLUMN IF NOT EXISTS authorization_url TEXT;
ALTER TABLE escrow_transactions ADD COLUMN IF NOT EXISTS access_code TEXT;
