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

  const updateRoute = async (id: string, updates: RouteUpdate & { 
    navigationWaypoints?: NavigationWaypoint[]; 
    majorPoints?: MajorPoint[] 
  }) => {
    try {
      // Separate route updates from waypoint updates
      const { navigationWaypoints, majorPoints, ...routeUpdates } = updates;
      
      console.log('Updating route with data:', { id, routeUpdates, navigationWaypoints, majorPoints });
      
      // Validate and clean route updates
      const cleanedRouteUpdates: Partial<RouteUpdate> = { ...routeUpdates };
      
      // Ensure numeric fields are actually numbers
      if ('distance' in cleanedRouteUpdates && cleanedRouteUpdates.distance !== undefined) {
        cleanedRouteUpdates.distance = typeof cleanedRouteUpdates.distance === 'string' 
          ? parseFloat(cleanedRouteUpdates.distance) 
          : typeof cleanedRouteUpdates.distance === 'number' 
          ? cleanedRouteUpdates.distance 
          : 0;
      }
      if ('duration' in cleanedRouteUpdates && cleanedRouteUpdates.duration !== undefined) {
        cleanedRouteUpdates.duration = typeof cleanedRouteUpdates.duration === 'string' 
          ? parseInt(cleanedRouteUpdates.duration) 
          : typeof cleanedRouteUpdates.duration === 'number' 
          ? cleanedRouteUpdates.duration 
          : 0;
      }
      if ('elevation_gain' in cleanedRouteUpdates && cleanedRouteUpdates.elevation_gain !== undefined) {
        cleanedRouteUpdates.elevation_gain = cleanedRouteUpdates.elevation_gain 
          ? (typeof cleanedRouteUpdates.elevation_gain === 'string' 
            ? parseInt(cleanedRouteUpdates.elevation_gain) 
            : typeof cleanedRouteUpdates.elevation_gain === 'number' 
            ? cleanedRouteUpdates.elevation_gain 
            : 0)
          : null;
      }
      if ('max_elevation' in cleanedRouteUpdates && cleanedRouteUpdates.max_elevation !== undefined) {
        cleanedRouteUpdates.max_elevation = cleanedRouteUpdates.max_elevation 
          ? (typeof cleanedRouteUpdates.max_elevation === 'string' 
            ? parseInt(cleanedRouteUpdates.max_elevation) 
            : typeof cleanedRouteUpdates.max_elevation === 'number' 
            ? cleanedRouteUpdates.max_elevation 
            : 0)
          : null;
      }
      if ('base_driving_duration' in cleanedRouteUpdates && cleanedRouteUpdates.base_driving_duration !== undefined) {
        cleanedRouteUpdates.base_driving_duration = cleanedRouteUpdates.base_driving_duration 
          ? (typeof cleanedRouteUpdates.base_driving_duration === 'string' 
            ? parseInt(cleanedRouteUpdates.base_driving_duration) 
            : typeof cleanedRouteUpdates.base_driving_duration === 'number' 
            ? cleanedRouteUpdates.base_driving_duration 
            : 0)
          : null;
      }
      
      // Update the main route
      const { data, error: routeError } = await supabase
        .from('routes')
        .update({ ...cleanedRouteUpdates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select(`
          *,
          categories (
            id,
            name
          )
        `)
        .single();

      if (routeError) {
        console.error('Route update error:', routeError);
        throw routeError;
      }

      // Update navigation waypoints if provided
      if (navigationWaypoints) {
        console.log('Updating navigation waypoints for route:', id);
        // First, delete existing waypoints for this route
        const { error: deleteError } = await supabase
          .from('route_navigation_waypoints')
          .delete()
          .eq('route_id', id);

        if (deleteError) {
          console.error('Error deleting existing navigation waypoints:', deleteError);
          throw deleteError;
        }

        // Then insert new waypoints
        if (navigationWaypoints.length > 0) {
          // Validate and clean navigation waypoints
          const cleanedWaypoints = navigationWaypoints.map(wp => ({
            route_id: id,
            sequence_number: typeof wp.sequenceNumber === 'string' 
              ? parseInt(wp.sequenceNumber) 
              : typeof wp.sequenceNumber === 'number' 
              ? wp.sequenceNumber 
              : 0,
            lat: typeof wp.lat === 'string' 
              ? parseFloat(wp.lat) 
              : typeof wp.lat === 'number' 
              ? wp.lat 
              : 0,
            lon: typeof wp.lon === 'string' 
              ? parseFloat(wp.lon) 
              : typeof wp.lon === 'number' 
              ? wp.lon 
              : 0,
            distance_from_start: typeof wp.distanceFromStart === 'string' 
              ? parseFloat(wp.distanceFromStart) 
              : typeof wp.distanceFromStart === 'number' 
              ? wp.distanceFromStart 
              : 0,
            base_driving_time: typeof wp.baseDrivingTime === 'string' 
              ? parseInt(wp.baseDrivingTime) 
              : typeof wp.baseDrivingTime === 'number' 
              ? wp.baseDrivingTime 
              : 0,
            google_maps_waypoint_url: wp.googleMapsWaypointUrl || null
          }));
          
          const { error: waypointsError } = await supabase
            .from('route_navigation_waypoints')
            .insert(cleanedWaypoints);

          if (waypointsError) {
            console.error('Navigation waypoints insertion error:', waypointsError);
            throw waypointsError;
          }
        }
      }

      // Update major points if provided
      if (majorPoints) {
        console.log('Updating major points for route:', id);
        // First, delete existing major points for this route
        const { error: deleteError } = await supabase
          .from('route_major_points')
          .delete()
          .eq('route_id', id);

        if (deleteError) {
          console.error('Error deleting existing major points:', deleteError);
          throw deleteError;
        }

        // Then insert new major points
        if (majorPoints.length > 0) {
          // Validate and clean major points
          const cleanedMajorPoints = majorPoints.map(mp => ({
            route_id: id,
            point_type: mp.type || 'unknown',
            name: mp.name || 'Unnamed Point',
            description: mp.description || null,
            lat: typeof mp.lat === 'string' 
              ? parseFloat(mp.lat) 
              : typeof mp.lat === 'number' 
              ? mp.lat 
              : 0,
            lon: typeof mp.lon === 'string' 
              ? parseFloat(mp.lon) 
              : typeof mp.lon === 'number' 
              ? mp.lon 
              : 0,
            distance_from_start: typeof mp.distanceFromStart === 'string' 
              ? parseFloat(mp.distanceFromStart) 
              : typeof mp.distanceFromStart === 'number' 
              ? mp.distanceFromStart 
              : 0,
            base_driving_time: typeof mp.baseDrivingTime === 'string' 
              ? parseInt(mp.baseDrivingTime) 
              : typeof mp.baseDrivingTime === 'number' 
              ? mp.baseDrivingTime 
              : 0,
            stop_duration: typeof mp.stopDuration === 'string' 
              ? parseInt(mp.stopDuration) 
              : typeof mp.stopDuration === 'number' 
              ? mp.stopDuration 
              : 0
          }));
          
          const { error: majorPointsError } = await supabase
            .from('route_major_points')
            .insert(cleanedMajorPoints);

          if (majorPointsError) {
            console.error('Major points insertion error:', majorPointsError);
            throw majorPointsError;
          }
        }
      }

      setRoutes(prev =>
        prev.map(route => route.id === id ? data : route)
      );
      return { data, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      console.error('Update route error:', err);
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
      const routeInsertData = {
        name: routeData.name,
        description: routeData.description,
        distance: typeof routeData.distance === 'string' ? parseFloat(routeData.distance) : routeData.distance,
        duration: typeof routeData.duration === 'string' ? parseInt(routeData.duration) : routeData.duration,
        difficulty: routeData.difficulty,
        elevation_gain: routeData.elevation_gain ? (typeof routeData.elevation_gain === 'string' ? parseInt(routeData.elevation_gain) : routeData.elevation_gain) : null,
        max_elevation: routeData.max_elevation ? (typeof routeData.max_elevation === 'string' ? parseInt(routeData.max_elevation) : routeData.max_elevation) : null,
        start_point_name: routeData.start_point_name,
        end_point_name: routeData.end_point_name,
        elevation_profile: routeData.elevation_profile,
        base_driving_duration: routeData.base_driving_duration ? (typeof routeData.base_driving_duration === 'string' ? parseInt(routeData.base_driving_duration) : routeData.base_driving_duration) : (typeof routeData.duration === 'string' ? parseInt(routeData.duration) : routeData.duration),
        category_id: routeData.category_id,
        tags: routeData.tags,
        images: routeData.images,
        gpx_file_url: routeData.gpx_file_url,
        google_maps_url: routeData.google_maps_url
      };
      
      const { data: route, error: routeError } = await supabase
        .from('routes')
        .insert(routeInsertData)
        .select()
        .single();

      if (routeError) {
        console.error('Route creation error:', routeError);
        throw routeError;
      }

      // 2. Insert navigation waypoints
      if (routeData.navigationWaypoints && routeData.navigationWaypoints.length > 0) {
        const cleanedWaypoints = routeData.navigationWaypoints.map(wp => ({
          route_id: route.id,
          sequence_number: typeof wp.sequenceNumber === 'string' 
            ? parseInt(wp.sequenceNumber) 
            : typeof wp.sequenceNumber === 'number' 
            ? wp.sequenceNumber 
            : 0,
          lat: typeof wp.lat === 'string' 
            ? parseFloat(wp.lat) 
            : typeof wp.lat === 'number' 
            ? wp.lat 
            : 0,
          lon: typeof wp.lon === 'string' 
            ? parseFloat(wp.lon) 
            : typeof wp.lon === 'number' 
            ? wp.lon 
            : 0,
          distance_from_start: typeof wp.distanceFromStart === 'string' 
            ? parseFloat(wp.distanceFromStart) 
            : typeof wp.distanceFromStart === 'number' 
            ? wp.distanceFromStart 
            : 0,
          base_driving_time: typeof wp.baseDrivingTime === 'string' 
            ? parseInt(wp.baseDrivingTime) 
            : typeof wp.baseDrivingTime === 'number' 
            ? wp.baseDrivingTime 
            : 0,
          google_maps_waypoint_url: wp.googleMapsWaypointUrl || null
        }));

        const { error: waypointsError } = await supabase
          .from('route_navigation_waypoints')
          .insert(cleanedWaypoints);

        if (waypointsError) {
          console.error('Navigation waypoints insertion error:', waypointsError);
          throw waypointsError;
        }
      }

      // 3. Insert major points
      if (routeData.majorPoints && routeData.majorPoints.length > 0) {
        const cleanedMajorPoints = routeData.majorPoints.map(mp => ({
          route_id: route.id,
          point_type: mp.type || 'unknown',
          name: mp.name || 'Unnamed Point',
          description: mp.description || null,
          lat: typeof mp.lat === 'string' 
            ? parseFloat(mp.lat) 
            : typeof mp.lat === 'number' 
            ? mp.lat 
            : 0,
          lon: typeof mp.lon === 'string' 
            ? parseFloat(mp.lon) 
            : typeof mp.lon === 'number' 
            ? mp.lon 
            : 0,
          distance_from_start: typeof mp.distanceFromStart === 'string' 
            ? parseFloat(mp.distanceFromStart) 
            : typeof mp.distanceFromStart === 'number' 
            ? mp.distanceFromStart 
            : 0,
          base_driving_time: typeof mp.baseDrivingTime === 'string' 
            ? parseInt(mp.baseDrivingTime) 
            : typeof mp.baseDrivingTime === 'number' 
            ? mp.baseDrivingTime 
            : 0,
          stop_duration: typeof mp.stopDuration === 'string' 
            ? parseInt(mp.stopDuration) 
            : typeof mp.stopDuration === 'number' 
            ? mp.stopDuration 
            : 0
        }));

        const { error: majorPointsError } = await supabase
          .from('route_major_points')
          .insert(cleanedMajorPoints);

        if (majorPointsError) {
          console.error('Major points insertion error:', majorPointsError);
          throw majorPointsError;
        }
      }

      await fetchRoutes(); // Refresh the routes list
      return { data: route, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      console.error('Create route with waypoints error:', err);
      return { data: null, error };
    }
  };

  useEffect(() => {
    fetchRoutes();
  }, []);

  // Add the missing fetchRouteWaypoints function
  const fetchRouteWaypoints = async (routeId: string) => {
    try {
      // Fetch navigation waypoints
      const { data: navigationWaypoints, error: navError } = await supabase
        .from('route_navigation_waypoints')
        .select('*')
        .eq('route_id', routeId)
        .order('sequence_number', { ascending: true });

      if (navError) throw navError;

      // Fetch major points
      const { data: majorPoints, error: majorError } = await supabase
        .from('route_major_points')
        .select('*')
        .eq('route_id', routeId)
        .order('distance_from_start', { ascending: true });

      if (majorError) throw majorError;

      return { navigationWaypoints: navigationWaypoints || [], majorPoints: majorPoints || [] };
    } catch (err) {
      console.error('Error fetching route waypoints:', err);
      throw err;
    }
  };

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
    createRouteWithWaypoints,
    fetchRouteWaypoints // Add this to the return object
  };
};