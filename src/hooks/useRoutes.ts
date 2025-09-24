import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { NavigationWaypoint, MajorPoint } from '../utils/gpxParser';
import { Database } from '../lib/supabase';

type Route = Database['public']['Tables']['routes']['Row'];
type RouteInsert = Database['public']['Tables']['routes']['Insert'];
type RouteUpdate = Database['public']['Tables']['routes']['Update'];

export const useRoutes = () => {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRoutes = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('routes')
        .select(`
          *,
          categories (
            id,
            name
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRoutes(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const createRoute = async (route: RouteInsert) => {
    try {
      const { data, error } = await supabase
        .from('routes')
        .insert([{ ...route, updated_at: new Date().toISOString() }])
        .select(`
          *,
          categories (
            id,
            name
          )
        `)
        .single();

      if (error) throw error;
      setRoutes(prev => [data, ...prev]);
      return { data, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { data: null, error };
    }
  };

  const updateRoute = async (id: string, updates: RouteUpdate) => {
    try {
      const { data, error } = await supabase
        .from('routes')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select(`
          *,
          categories (
            id,
            name
          )
        `)
        .single();

      if (error) throw error;
      setRoutes(prev =>
        prev.map(route => route.id === id ? data : route)
      );
      return { data, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { data: null, error };
    }
  };

  const deleteRoute = async (id: string) => {
    try {
      const { error } = await supabase
        .from('routes')
        .delete()
        .eq('id', id);

      if (error) throw error;
      setRoutes(prev => prev.filter(route => route.id !== id));
      return { error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { error };
    }
  };

  const uploadRouteImage = async (file: File): Promise<{ url: string | null; error: string | null }> => {
    try {
      const fileName = `${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('route-images')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('route-images')
        .getPublicUrl(fileName);

      return { url: data.publicUrl, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { url: null, error };
    }
  };

  const uploadGpxFile = async (file: File): Promise<{ url: string | null; error: string | null }> => {
    try {
      const fileName = `${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('gpx-files')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('gpx-files')
        .getPublicUrl(fileName);

      return { url: data.publicUrl, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { url: null, error };
    }
  };

  const createRouteWithWaypoints = async (routeData: {
    name: string;
    description?: string;
    distance: number;
    duration: number;
    difficulty: 'easy' | 'intermediate' | 'hard';
    elevation_gain?: number | null;
    max_elevation?: number | null;
    start_point_name?: string | null;
    end_point_name?: string | null;
    elevation_profile?: Record<string, unknown> | null;
    base_driving_duration?: number;
    category_id?: string | null;
    tags?: string[];
    images?: string[];
    gpx_file_url?: string | null;
    google_maps_url?: string | null;
    navigationWaypoints?: NavigationWaypoint[];
    majorPoints?: MajorPoint[];
  }) => {
    try {
      // 1. Create the main route
      const { data: route, error: routeError } = await supabase
        .from('routes')
        .insert({
          name: routeData.name,
          description: routeData.description,
          distance: routeData.distance,
          duration: routeData.duration,
          difficulty: routeData.difficulty,
          elevation_gain: routeData.elevation_gain,
          max_elevation: routeData.max_elevation,
          start_point_name: routeData.start_point_name,
          end_point_name: routeData.end_point_name,
          elevation_profile: routeData.elevation_profile,
          base_driving_duration: routeData.base_driving_duration || routeData.duration,
          category_id: routeData.category_id,
          tags: routeData.tags,
          images: routeData.images,
          gpx_file_url: routeData.gpx_file_url,
          google_maps_url: routeData.google_maps_url
        })
        .select()
        .single();

      if (routeError) throw routeError;

      // 2. Insert navigation waypoints
      if (routeData.navigationWaypoints && routeData.navigationWaypoints.length > 0) {
        const { error: waypointsError } = await supabase
          .from('route_navigation_waypoints')
          .insert(
            routeData.navigationWaypoints.map((wp: NavigationWaypoint) => ({
              route_id: route.id,
              sequence_number: wp.sequenceNumber,
              lat: wp.lat,
              lon: wp.lon,
              distance_from_start: wp.distanceFromStart,
              base_driving_time: wp.baseDrivingTime,
              google_maps_waypoint_url: wp.googleMapsWaypointUrl
            }))
          );

        if (waypointsError) throw waypointsError;
      }

      // 3. Insert major points
      if (routeData.majorPoints && routeData.majorPoints.length > 0) {
        const { error: majorPointsError } = await supabase
          .from('route_major_points')
          .insert(
            routeData.majorPoints.map((mp: MajorPoint) => ({
              route_id: route.id,
              point_type: mp.type,
              name: mp.name,
              description: mp.description,
              lat: mp.lat,
              lon: mp.lon,
              distance_from_start: mp.distanceFromStart,
              base_driving_time: mp.baseDrivingTime,
              stop_duration: mp.stopDuration
            }))
          );

        if (majorPointsError) throw majorPointsError;
      }

      await fetchRoutes(); // Refresh the routes list
      return { data: route, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { data: null, error };
    }
  };

  useEffect(() => {
    fetchRoutes();
  }, []);

  return {
    routes,
    loading,
    error,
    fetchRoutes,
    createRoute,
    updateRoute,
    deleteRoute,
    uploadRouteImage,
    uploadGpxFile,
    createRouteWithWaypoints
  };
};