/*
  # Enhanced GPX Data Storage for Routes

  1. Schema Changes
    - Add `start_point_name` and `end_point_name` columns for location names
    - Add `elevation_profile` column to store elevation data as JSONB
    - Ensure all GPX-related columns exist with proper types

  2. New Columns
    - `start_point_name` (text) - Name/description of starting point
    - `end_point_name` (text) - Name/description of ending point  
    - `elevation_profile` (jsonb) - Array of elevation points with distance, elevation, lat, lon
    - Ensure `max_elevation` exists from previous migration

  3. Notes
    - All columns are nullable for backward compatibility
    - JSONB format allows efficient querying of elevation data
    - Location names can be extracted from GPX metadata or reverse geocoding
*/

-- Add start and end point names
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'routes' AND column_name = 'start_point_name'
  ) THEN
    ALTER TABLE routes ADD COLUMN start_point_name TEXT;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'routes' AND column_name = 'end_point_name'
  ) THEN
    ALTER TABLE routes ADD COLUMN end_point_name TEXT;
  END IF;
END $$;

-- Add elevation profile storage
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'routes' AND column_name = 'elevation_profile'
  ) THEN
    ALTER TABLE routes ADD COLUMN elevation_profile JSONB;
  END IF;
END $$;

-- Ensure max_elevation exists (in case previous migration didn't run)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'routes' AND column_name = 'max_elevation'
  ) THEN
    ALTER TABLE routes ADD COLUMN max_elevation INTEGER;
  END IF;
END $$;

-- Add index on elevation_profile for better query performance
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE tablename = 'routes' AND indexname = 'idx_routes_elevation_profile'
  ) THEN
    CREATE INDEX idx_routes_elevation_profile ON routes USING GIN (elevation_profile);
  END IF;
END $$;