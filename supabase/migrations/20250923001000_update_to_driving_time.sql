/*
  # Update Waypoint System: Change from Hiking Time to Driving Time
  
  This migration updates the existing waypoint system to use driving time calculations 
  instead of hiking time, making it suitable for driving route navigation.
*/

-- Update routes table column name
DO $$
BEGIN
  -- Check if base_hiking_duration exists and base_driving_duration doesn't
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'routes' AND column_name = 'base_hiking_duration'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'routes' AND column_name = 'base_driving_duration'
  ) THEN
    ALTER TABLE routes RENAME COLUMN base_hiking_duration TO base_driving_duration;
  END IF;
END $$;

-- Update navigation waypoints table column name
DO $$
BEGIN
  -- Check if base_hiking_time exists and base_driving_time doesn't
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'route_navigation_waypoints' AND column_name = 'base_hiking_time'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'route_navigation_waypoints' AND column_name = 'base_driving_time'
  ) THEN
    ALTER TABLE route_navigation_waypoints RENAME COLUMN base_hiking_time TO base_driving_time;
  END IF;
END $$;

-- Update major points table column name
DO $$
BEGIN
  -- Check if base_hiking_time exists and base_driving_time doesn't
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'route_major_points' AND column_name = 'base_hiking_time'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'route_major_points' AND column_name = 'base_driving_time'
  ) THEN
    ALTER TABLE route_major_points RENAME COLUMN base_hiking_time TO base_driving_time;
  END IF;
END $$;

-- Add comments to clarify the purpose
COMMENT ON COLUMN routes.base_driving_duration IS 'Pure driving time for the entire route without any stops (in minutes)';
COMMENT ON COLUMN route_navigation_waypoints.base_driving_time IS 'Driving time from route start to reach this waypoint (in minutes)';
COMMENT ON COLUMN route_major_points.base_driving_time IS 'Driving time from route start to reach this major point (in minutes)';