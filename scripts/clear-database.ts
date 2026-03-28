import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY environment variable');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function deleteAllData() {
  console.log('Deleting all expenses...');
  const { data: expensesData, error: expensesError } = await supabase
    .from('expenses')
    .delete()
    .neq('id', 0); // Delete all rows
  
  if (expensesError) {
    console.error('Error deleting expenses:', expensesError);
  } else {
    console.log('✓ All expenses deleted');
  }

  console.log('Deleting all incomes...');
  const { data: incomesData, error: incomesError } = await supabase
    .from('incomes')
    .delete()
    .neq('id', 0); // Delete all rows
  
  if (incomesError) {
    console.error('Error deleting incomes:', incomesError);
  } else {
    console.log('✓ All incomes deleted');
  }

  console.log('\nDatabase cleared! Ready for testing.');
}

deleteAllData();
