-- Add reconciled column to incomes table for bank statement reconciliation
ALTER TABLE incomes 
ADD COLUMN IF NOT EXISTS reconciled BOOLEAN DEFAULT FALSE;

-- Add comment to explain the column
COMMENT ON COLUMN incomes.reconciled IS 'Indicates if this income has been matched and verified against a bank statement';

-- Create index for faster queries on reconciled status
CREATE INDEX IF NOT EXISTS idx_incomes_reconciled 
ON incomes(reconciled) 
WHERE reconciled = TRUE;
