/*
  # Routes Management System Schema

  1. New Tables
    - `categories`
      - `id` (uuid, primary key)
      - `name` (varchar, unique category name)
      - `description` (text, optional description)
      - `icon` (varchar, icon identifier)
      - `created_at` and `updated_at` (timestamps)
    
    - `routes`
      - `id` (uuid, primary key)
      - `name` (varchar, route name)
      - `description` (text, route description)
      - `distance` (decimal, route distance)
      - `duration` (integer, duration in minutes)
      - `difficulty` (varchar, easy/intermediate/hard)
      - `elevation_gain` (integer, elevation in meters)
      - `start_location` and `end_location` (jsonb, coordinates)
      - `route_points` (jsonb, route path coordinates)
      - `category_id` (uuid, foreign key to categories)
      - `images` (text array, image URLs)
      - `rating` and `review_count` (rating system)
      - `tags` (text array, route tags)
      - `created_at` and `updated_at` (timestamps)
    
    - `admins`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `name` and `email` (admin details)
      - `created_at` (timestamp)

  2. Security
    - Enable RLS on all tables
    - Add policies for admin-only access to all tables
    - Admin policies check against admins table

  3. Storage
    - Create route-images bucket for file uploads
    - Set up public access for route images
*/

-- Categories Table
CREATE TABLE IF NOT EXISTS categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT,
  icon VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Routes Table  
CREATE TABLE IF NOT EXISTS routes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  distance DECIMAL(8,2) NOT NULL,
  duration INTEGER NOT NULL,
  difficulty VARCHAR(20) CHECK (difficulty IN ('easy', 'intermediate', 'hard')),
  elevation_gain INTEGER,
  start_location JSONB,
  end_location JSONB,
  route_points JSONB,
  category_id UUID REFERENCES categories(id),
  images TEXT[],
  rating DECIMAL(3,2) DEFAULT 0,
  review_count INTEGER DEFAULT 0,
  tags TEXT[],
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Admins Table
CREATE TABLE IF NOT EXISTS admins (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE admins ENABLE ROW LEVEL SECURITY;

-- Categories Policies
CREATE POLICY "Admins can manage categories"
  ON categories
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admins 
      WHERE admins.user_id = auth.uid()
    )
  );

-- Routes Policies
CREATE POLICY "Admins can manage routes"
  ON routes
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admins 
      WHERE admins.user_id = auth.uid()
    )
  );

-- Admins Policies
CREATE POLICY "Admins can view admins table"
  ON admins
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admins 
      WHERE admins.user_id = auth.uid()
    )
  );

-- Create Storage Bucket for Route Images
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public) 
  VALUES ('route-images', 'route-images', true)
  ON CONFLICT (id) DO NOTHING;
END $$;

-- Storage Policy for Route Images
CREATE POLICY "Admins can upload route images"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'route-images' AND
    EXISTS (
      SELECT 1 FROM admins 
      WHERE admins.user_id = auth.uid()
    )
  );