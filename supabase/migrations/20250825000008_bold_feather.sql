/*
  # Add GPX and Google Maps support to routes table

  1. Schema Changes
    - Add `gpx_file_url` column to routes table for storing GPX file URLs
    - Add `google_maps_url` column for storing Google Maps links

  2. Storage
    - Create gpx-files bucket for GPX file uploads
    - Set up policies for admin access to GPX files
*/

-- Add GPX support columns to routes table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'routes' AND column_name = 'gpx_file_url'
  ) THEN
    ALTER TABLE routes ADD COLUMN gpx_file_url TEXT;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'routes' AND column_name = 'google_maps_url'
  ) THEN
    ALTER TABLE routes ADD COLUMN google_maps_url TEXT;
  END IF;
END $$;

-- Create Storage Bucket for GPX Files
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public) 
  VALUES ('gpx-files', 'gpx-files', true)
  ON CONFLICT (id) DO NOTHING;
END $$;

-- Storage Policy for GPX Files
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'storage' 
    AND tablename = 'objects' 
    AND policyname = 'Admins can upload gpx files'
  ) THEN
    CREATE POLICY "Admins can upload gpx files"
      ON storage.objects
      FOR ALL
      TO authenticated
      USING (
        bucket_id = 'gpx-files' AND
        EXISTS (
          SELECT 1 FROM admins 
          WHERE admins.user_id = auth.uid()
        )
      );
  END IF;
END $$;