-- Add unique constraint to categorization_log for upsert conflict resolution.
-- The table was created via dashboard without the proper constraint.
-- (tracker_id, transaction_type, transaction_id) is the natural key: one log
-- entry per transaction per tracker.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'categorization_log_tracker_type_tx_key'
      AND conrelid = 'categorization_log'::regclass
  ) THEN
    ALTER TABLE categorization_log
      ADD CONSTRAINT categorization_log_tracker_type_tx_key
      UNIQUE (tracker_id, transaction_type, transaction_id);
  END IF;
END $$;
