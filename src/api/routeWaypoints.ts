import { supabase } from '../lib/supabase';

export interface RouteWaypointData {
  routeId: string;
  navigationWaypoints: Array<{
    sequenceNumber: number;
    lat: number;
    lon: number;
    distanceFromStart: number;
    baseDrivingTime: number;
    googleMapsWaypointUrl: string;
  }>;
  majorPoints: Array<{
    id: string;
    type: string;
    name: string;
    description?: string;
    lat: number;
    lon: number;
    distanceFromStart: number;
    baseDrivingTime: number;
    stopDuration: number;
  }>;
  baseDrivingDuration: number;
  totalDistance: number;
  routeName: string;
}

export interface ArrivalTimeCalculation {
  pointId: string;
  pointName: string;
  pointType: 'navigation' | 'major';
  distanceFromStart: number;
  arrivalTime: string;
  departureTime?: string;
  stopDuration?: number;
}

export const getRouteWaypoints = async (routeId: string): Promise<RouteWaypointData | null> => {
  try {
    // Fetch route data
    const { data: route, error: routeError } = await supabase
      .from('routes')
      .select('id, name, distance, base_driving_duration')
      .eq('id', routeId)
      .single();

    if (routeError || !route) {
      console.error('Route not found:', routeError);
      return null;
    }

    // Fetch navigation waypoints
    const { data: navigationWaypoints, error: waypointsError } = await supabase
      .from('route_navigation_waypoints')
      .select('*')
      .eq('route_id', routeId)
      .order('sequence_number');

    if (waypointsError) {
      console.error('Error fetching waypoints:', waypointsError);
    }

    // Fetch major points
    const { data: majorPoints, error: majorPointsError } = await supabase
      .from('route_major_points')
      .select('*')
      .eq('route_id', routeId)
      .order('distance_from_start');

    if (majorPointsError) {
      console.error('Error fetching major points:', majorPointsError);
    }

    return {
      routeId,
      navigationWaypoints: (navigationWaypoints || []).map(wp => ({
        sequenceNumber: wp.sequence_number,
        lat: wp.lat,
        lon: wp.lon,
        distanceFromStart: wp.distance_from_start,
        baseDrivingTime: wp.base_driving_time,
        googleMapsWaypointUrl: wp.google_maps_waypoint_url
      })),
      majorPoints: (majorPoints || []).map(mp => ({
        id: mp.id,
        type: mp.point_type,
        name: mp.name,
        description: mp.description,
        lat: mp.lat,
        lon: mp.lon,
        distanceFromStart: mp.distance_from_start,
        baseDrivingTime: mp.base_driving_time,
        stopDuration: mp.stop_duration
      })),
      baseDrivingDuration: route.base_driving_duration || 0,
      totalDistance: route.distance,
      routeName: route.name
    };
  } catch (error) {
    console.error('Error fetching route waypoints:', error);
    return null;
  }
};

export const calculateArrivalTimes = (
  startTime: string, // "08:30" format
  waypointData: RouteWaypointData
): ArrivalTimeCalculation[] => {
  const startDateTime = parseStartTime(startTime);
  const arrivalTimes: ArrivalTimeCalculation[] = [];
  
  // Combine and sort all points by distance
  const allPoints = [
    ...waypointData.navigationWaypoints.map(w => ({ 
      ...w, 
      type: 'navigation' as const, 
      id: `nav_${w.sequenceNumber}`,
      name: `Waypoint ${w.sequenceNumber}`,
      stopDuration: 0
    })),
    ...waypointData.majorPoints.map(p => ({ 
      ...p, 
      type: 'major' as const, 
      name: p.name,
      baseDrivingTime: p.baseDrivingTime
    }))
  ].sort((a, b) => a.distanceFromStart - b.distanceFromStart);
  
  let currentTime = startDateTime;
  
  for (const point of allPoints) {
    // Add driving time to reach this point
    currentTime = new Date(currentTime.getTime() + (point.baseDrivingTime * 60 * 1000));
    
    const arrivalTime = formatTime(currentTime);
    let departureTime: string | undefined;
    
    // Add stop duration for major points
    if (point.type === 'major' && point.stopDuration > 0) {
      currentTime = new Date(currentTime.getTime() + (point.stopDuration * 60 * 1000));
      departureTime = formatTime(currentTime);
    }
    
    arrivalTimes.push({
      pointId: point.id,
      pointName: point.name,
      pointType: point.type,
      distanceFromStart: point.distanceFromStart,
      arrivalTime,
      departureTime,
      stopDuration: point.stopDuration
    });
  }
  
  return arrivalTimes;
};

const parseStartTime = (timeStr: string): Date => {
  const today = new Date();
  const [hours, minutes] = timeStr.split(':').map(Number);
  today.setHours(hours, minutes, 0, 0);
  return today;
};

const formatTime = (date: Date): string => {
  return date.toLocaleTimeString('en-US', { 
    hour: '2-digit', 
    minute: '2-digit',
    hour12: true 
  });
};