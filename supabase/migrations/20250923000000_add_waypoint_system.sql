/*
  # Add Waypoint System for Route Navigation
  
  1. Navigation waypoints every 5 miles for GPS recalculation
  2. Major points for user-added stops with services
  3. Base timing calculations for app usage (DRIVING TIME)
*/

-- Navigation waypoints table (auto-generated every 5 miles)
CREATE TABLE IF NOT EXISTS route_navigation_waypoints (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  route_id UUID REFERENCES routes(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL,
  lat DECIMAL(10, 8) NOT NULL,
  lon DECIMAL(11, 8) NOT NULL,
  distance_from_start DECIMAL(8, 2) NOT NULL,
  base_driving_time INTEGER NOT NULL, -- minutes from route start (no stops)
  google_maps_waypoint_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Major points table (user-added stops)
CREATE TABLE IF NOT EXISTS route_major_points (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  route_id UUID REFERENCES routes(id) ON DELETE CASCADE,
  point_type VARCHAR(50) CHECK (point_type IN ('gas_station', 'restaurant', 'coffee_shop', 'scenic_point', 'rest_area', 'custom')),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  lat DECIMAL(10, 8) NOT NULL,
  lon DECIMAL(11, 8) NOT NULL,
  distance_from_start DECIMAL(8, 2) NOT NULL,
  base_driving_time INTEGER NOT NULL, -- minutes from route start to reach this point
  stop_duration INTEGER NOT NULL DEFAULT 0, -- minutes to spend at this point
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add timing data to routes table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'routes' AND column_name = 'base_driving_duration'
  ) THEN
    ALTER TABLE routes ADD COLUMN base_driving_duration INTEGER; -- Pure driving time without any stops
  END IF;
END $$;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_navigation_waypoints_route_id ON route_navigation_waypoints(route_id);
CREATE INDEX IF NOT EXISTS idx_navigation_waypoints_sequence ON route_navigation_waypoints(route_id, sequence_number);
CREATE INDEX IF NOT EXISTS idx_major_points_route_id ON route_major_points(route_id);
CREATE INDEX IF NOT EXISTS idx_major_points_distance ON route_major_points(route_id, distance_from_start);