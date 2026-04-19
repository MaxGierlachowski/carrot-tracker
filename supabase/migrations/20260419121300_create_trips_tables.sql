-- Create trips table
CREATE TABLE IF NOT EXISTS trips (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    tracker_id INTEGER NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    cover_photo_url TEXT,
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create trip_transactions junction table to link trips with expenses and incomes
CREATE TABLE IF NOT EXISTS trip_transactions (
    id SERIAL PRIMARY KEY,
    trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('expense', 'income')),
    transaction_id INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    -- Ensure unique combinations
    UNIQUE(trip_id, transaction_type, transaction_id)
);

-- Create indexes for better query performance
CREATE INDEX idx_trips_user_id ON trips(user_id);
CREATE INDEX idx_trips_tracker_id ON trips(tracker_id);
CREATE INDEX idx_trip_transactions_trip_id ON trip_transactions(trip_id);
CREATE INDEX idx_trip_transactions_expense ON trip_transactions(transaction_type, transaction_id) WHERE transaction_type = 'expense';
CREATE INDEX idx_trip_transactions_income ON trip_transactions(transaction_type, transaction_id) WHERE transaction_type = 'income';

-- Enable Row Level Security
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_transactions ENABLE ROW LEVEL SECURITY;

-- RLS policies for trips table
CREATE POLICY "Users can view their own trips"
    ON trips FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Users can insert their own trips"
    ON trips FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own trips"
    ON trips FOR UPDATE
    USING (user_id = auth.uid());

CREATE POLICY "Users can delete their own trips"
    ON trips FOR DELETE
    USING (user_id = auth.uid());

-- RLS policies for trip_transactions table
CREATE POLICY "Users can view trip transactions for their trips"
    ON trip_transactions FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM trips 
            WHERE trips.id = trip_transactions.trip_id 
            AND trips.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert trip transactions for their trips"
    ON trip_transactions FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM trips 
            WHERE trips.id = trip_transactions.trip_id 
            AND trips.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can delete trip transactions for their trips"
    ON trip_transactions FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM trips 
            WHERE trips.id = trip_transactions.trip_id 
            AND trips.user_id = auth.uid()
        )
    );

-- Create updated_at trigger function if it doesn't exist
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for trips table
CREATE TRIGGER update_trips_updated_at
    BEFORE UPDATE ON trips
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
