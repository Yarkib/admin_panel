import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing Supabase environment variables. Please set up your Supabase connection.');
}

export const supabase = createClient(supabaseUrl, supabaseKey);

export type Database = {
  public: {
    Tables: {
      categories: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          icon: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          icon?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          icon?: string | null;
          updated_at?: string;
        };
      };
      routes: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          distance: number;
          duration: number;
          difficulty: 'easy' | 'intermediate' | 'hard';
          elevation_gain: number | null;
          max_elevation: number | null;
          start_location: Record<string, unknown> | null;
          end_location: Record<string, unknown> | null;
          route_points: Record<string, unknown> | null;
          start_point_name: string | null;
          end_point_name: string | null;
          elevation_profile: Record<string, unknown> | null;
          category_id: string | null;
          images: string[] | null;
          rating: number;
          review_count: number;
          tags: string[] | null;
          created_at: string;
          updated_at: string;
          gpx_file_url: string | null;
          google_maps_url: string | null;
          base_driving_duration: number | null;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          distance: number;
          duration: number;
          difficulty: 'easy' | 'intermediate' | 'hard';
          elevation_gain?: number | null;
          max_elevation?: number | null;
          start_location?: Record<string, unknown> | null;
          end_location?: Record<string, unknown> | null;
          route_points?: Record<string, unknown> | null;
          start_point_name?: string | null;
          end_point_name?: string | null;
          elevation_profile?: Record<string, unknown> | null;
          category_id?: string | null;
          images?: string[] | null;
          rating?: number;
          review_count?: number;
          tags?: string[] | null;
          created_at?: string;
          updated_at?: string;
          gpx_file_url?: string | null;
          google_maps_url?: string | null;
          base_driving_duration?: number | null;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          distance?: number;
          duration?: number;
          difficulty?: 'easy' | 'intermediate' | 'hard';
          elevation_gain?: number | null;
          max_elevation?: number | null;
          start_location?: Record<string, unknown> | null;
          end_location?: Record<string, unknown> | null;
          route_points?: Record<string, unknown> | null;
          start_point_name?: string | null;
          end_point_name?: string | null;
          elevation_profile?: Record<string, unknown> | null;
          category_id?: string | null;
          images?: string[] | null;
          rating?: number;
          review_count?: number;
          tags?: string[] | null;
          updated_at?: string;
          gpx_file_url?: string | null;
          google_maps_url?: string | null;
        };
      };
      route_navigation_waypoints: {
        Row: {
          id: string;
          route_id: string;
          sequence_number: number;
          lat: number;
          lon: number;
          distance_from_start: number;
          base_driving_time: number;
          google_maps_waypoint_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          route_id: string;
          sequence_number: number;
          lat: number;
          lon: number;
          distance_from_start: number;
          base_driving_time: number;
          google_maps_waypoint_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          route_id?: string;
          sequence_number?: number;
          lat?: number;
          lon?: number;
          distance_from_start?: number;
          base_driving_time?: number;
          google_maps_waypoint_url?: string | null;
        };
      };
      route_major_points: {
        Row: {
          id: string;
          route_id: string;
          point_type: string;
          name: string;
          description: string | null;
          lat: number;
          lon: number;
          distance_from_start: number;
          base_driving_time: number;
          stop_duration: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          route_id: string;
          point_type: string;
          name: string;
          description?: string | null;
          lat: number;
          lon: number;
          distance_from_start: number;
          base_driving_time: number;
          stop_duration?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          route_id?: string;
          point_type?: string;
          name?: string;
          description?: string | null;
          lat?: number;
          lon?: number;
          distance_from_start?: number;
          base_driving_time?: number;
          stop_duration?: number;
        };
      };
      admins: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          email: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          email: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          email?: string;
        };
      };
    };
  };
};