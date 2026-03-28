-- Add reconciled column to expenses table for bank statement reconciliation
ALTER TABLE expenses 
ADD COLUMN IF NOT EXISTS reconciled BOOLEAN DEFAULT FALSE;

-- Add comment to explain the column
COMMENT ON COLUMN expenses.reconciled IS 'Indicates if this expense has been matched and verified against a bank statement';

-- Create index for faster queries on reconciled status
CREATE INDEX IF NOT EXISTS idx_expenses_reconciled 
ON expenses(reconciled) 
WHERE reconciled = TRUE;
