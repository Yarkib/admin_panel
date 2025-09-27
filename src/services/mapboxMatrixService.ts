// Mapbox Matrix API service for accurate travel time calculations
// Best for calculating travel times between multiple points efficiently

interface MatrixCoordinate {
  lat: number;
  lon: number;
  name?: string;
}

interface MatrixResponse {
  durations: number[][]; // Duration matrix in seconds
  distances: number[][]; // Distance matrix in meters  
  destinations: Array<{
    name: string;
    location: [number, number];  
  }>;
  sources: Array<{
    name: string;
    location: [number, number];
  }>;
}

interface TravelTimeResult {
  fromIndex: number;
  toIndex: number;
  duration: number; // minutes
  distance: number; // meters
}

const MAPBOX_ACCESS_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw';

const isValidToken = (token: string): boolean => {
  return !!token && !token.includes('pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ');
};

const isUsingDemoToken = !isValidToken(MAPBOX_ACCESS_TOKEN);

export class MapboxMatrixService {
  
  /**
   * Calculate travel times and distances between multiple waypoints
   * @param waypoints Array of coordinates (max 25 points for free tier)
   * @param profile Travel profile: 'driving', 'walking', 'cycling', 'driving-traffic'
   * @returns Matrix of travel times and distances
   */
  static async calculateTravelMatrix(
    waypoints: MatrixCoordinate[],
    profile: 'driving' | 'walking' | 'cycling' | 'driving-traffic' = 'driving'
  ): Promise<TravelTimeResult[]> {
    
    if (isUsingDemoToken) {
      console.warn('🚫 Demo token detected - using fallback calculations to prevent 403 errors');
      return this.calculateFallbackMatrix(waypoints);
    }

    if (waypoints.length < 2) {
      throw new Error('At least 2 waypoints are required for matrix calculation');
    }

    if (waypoints.length > 25) {
      console.warn('⚠️ Too many waypoints for single request. Using first 25 waypoints.');
      waypoints = waypoints.slice(0, 25);
    }

    try {
      // Format coordinates for Mapbox API (longitude,latitude)
      const coordinates = waypoints
        .map(wp => `${wp.lon},${wp.lat}`)
        .join(';');

      const url = `https://api.mapbox.com/directions-matrix/v1/mapbox/${profile}/${coordinates}?sources=0&annotations=duration,distance&access_token=${MAPBOX_ACCESS_TOKEN}`;

      console.log(`🚗 Calculating travel matrix for ${waypoints.length} waypoints using ${profile} profile`);

      const response = await fetch(url);
      
      if (!response.ok) {
        if (response.status === 403) {
          console.warn('🚫 Mapbox API access denied - falling back to estimated calculations');
          return this.calculateFallbackMatrix(waypoints);
        }
        throw new Error(`Mapbox Matrix API error: ${response.status} ${response.statusText}`);
      }

      const data: MatrixResponse = await response.json();
      
      if (!data.durations || !data.distances) {
        throw new Error('Invalid response from Mapbox Matrix API');
      }

      console.log(`✅ Matrix calculation complete: ${data.durations.length} routes calculated`);

      // Convert matrix to result array
      const results: TravelTimeResult[] = [];
      
      // Since we're using sources=0 (only first waypoint as source), we get travel times from start to all destinations
      for (let toIndex = 1; toIndex < waypoints.length; toIndex++) {
        const duration = data.durations[0][toIndex]; // seconds
        const distance = data.distances[0][toIndex]; // meters
        
        if (duration !== null && distance !== null) {
          results.push({
            fromIndex: 0,
            toIndex,
            duration: Math.round(duration / 60), // convert to minutes
            distance: Math.round(distance)
          });
        }
      }

      return results;

    } catch (error) {
      console.error('💥 Mapbox Matrix API error:', error);
      console.log('🔄 Falling back to estimated travel time calculations');
      return this.calculateFallbackMatrix(waypoints);
    }
  }

  /**
   * Calculate cumulative travel times from start point to each waypoint
   * @param waypoints Array of waypoints in route order
   * @param profile Travel profile
   * @returns Array of cumulative travel times from start
   */
  static async calculateCumulativeTravelTimes(
    waypoints: MatrixCoordinate[],
    profile: 'driving' | 'walking' | 'cycling' | 'driving-traffic' = 'driving'
  ): Promise<Array<{ waypointIndex: number; cumulativeTime: number; cumulativeDistance: number }>> {
    
    if (waypoints.length < 2) return [];

    try {
      const matrixResults = await this.calculateTravelMatrix(waypoints, profile);
      
      // Convert to cumulative times
      return matrixResults.map(result => ({
        waypointIndex: result.toIndex,
        cumulativeTime: result.duration,
        cumulativeDistance: result.distance
      }));

    } catch (error) {
      console.error('Error calculating cumulative travel times:', error);
      return [];
    }
  }

  /**
   * Fallback calculation when Mapbox API is unavailable
   * Uses Haversine distance formula and estimated speeds
   */
  private static calculateFallbackMatrix(waypoints: MatrixCoordinate[]): TravelTimeResult[] {
    const results: TravelTimeResult[] = [];
    const startWaypoint = waypoints[0];
    
    // Estimated driving speeds based on distance (highway vs local roads)
    const getEstimatedSpeed = (distanceKm: number): number => {
      if (distanceKm > 50) return 90; // km/h - highway
      if (distanceKm > 10) return 60; // km/h - mixed roads  
      return 45; // km/h - local roads
    };

    for (let i = 1; i < waypoints.length; i++) {
      const toWaypoint = waypoints[i];
      
      // Calculate straight-line distance using Haversine formula
      const distance = this.calculateHaversineDistance(
        startWaypoint.lat, 
        startWaypoint.lon, 
        toWaypoint.lat, 
        toWaypoint.lon
      );

      // Estimate driving distance (typically 1.3-1.5x straight line for roads)
      const drivingDistance = distance * 1.4;
      const distanceKm = drivingDistance / 1000;
      
      // Calculate travel time based on estimated speed
      const averageSpeed = getEstimatedSpeed(distanceKm);
      const timeInHours = distanceKm / averageSpeed;
      const timeInMinutes = Math.round(timeInHours * 60);

      results.push({
        fromIndex: 0,
        toIndex: i,
        duration: timeInMinutes,
        distance: Math.round(drivingDistance)
      });
    }

    console.log(`🔄 Fallback matrix calculation complete for ${waypoints.length} waypoints`);
    return results;
  }

  /**
   * Calculate distance between two points using Haversine formula
   */
  private static calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3; // Earth's radius in meters  
    const φ1 = lat1 * Math.PI/180;
    const φ2 = lat2 * Math.PI/180;
    const Δφ = (lat2-lat1) * Math.PI/180;
    const Δλ = (lon2-lon1) * Math.PI/180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c; // Distance in meters
  }

  /**
   * Update waypoint travel times using Matrix API results
   * @param waypoints Array of waypoints to update
   * @param matrixResults Results from Matrix API calculation
   * @returns Updated waypoints with accurate travel times
   */
  static updateWaypointTimes<T extends { baseDrivingTime?: number; distanceFromStart?: number }>(
    waypoints: T[],
    matrixResults: TravelTimeResult[]
  ): T[] {
    return waypoints.map((waypoint, index) => {
      const matrixResult = matrixResults.find(result => result.toIndex === index);
      
      if (matrixResult) {
        return {
          ...waypoint,
          baseDrivingTime: matrixResult.duration,
          distanceFromStart: matrixResult.distance / 1000 // convert to km
        };
      }
      
      return waypoint;
    });
  }
}

export type { MatrixCoordinate, TravelTimeResult };