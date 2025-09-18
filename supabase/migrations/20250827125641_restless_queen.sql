/*
  # Add max elevation support to routes table

  1. Schema Changes
    - Add `max_elevation` column to routes table for storing maximum elevation data

  2. Notes
    - Column is nullable to maintain compatibility with existing routes
    - Values stored in meters for consistency with elevation_gain
*/

-- Add max elevation column to routes table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'routes' AND column_name = 'max_elevation'
  ) THEN
    ALTER TABLE routes ADD COLUMN max_elevation INTEGER;
  END IF;
END $$;