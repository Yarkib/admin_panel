import { getMapboxPOIService } from '../services/mapboxPOIService';
import { identifyWaypoint, identifyWaypointsBatch } from '../services/mapboxGeocodeService';
import { FallbackPOIService, FallbackPOI } from '../services/fallbackPOIService';

// Enhanced waypoint structure with identification results
interface IdentifiedWaypoint {
  lat: number;
  lon: number;
  name?: string;
  description?: string;
  category: string;
  confidence: 'high' | 'medium' | 'low' | 'none';
  source: 'mapbox_searchbox' | 'mapbox_geocoding' | 'gpx_name' | 'fallback' | 'manual_correction';
  distance?: number;
  drivingTimeFromStart?: number;
  drivingDistanceFromStart?: number;
}

export interface ParsedGPXData {
  name: string;
  waypoints: IdentifiedWaypoint[];
  distance: number;
  elevationGain: number;
  bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
}

// Enhanced GPX parsing with batch waypoint identification
export const parseGPXWithIdentifiedWaypoints = async (
  gpxContent: string,
  onProgress?: (completed: number, total: number, status: string) => void
): Promise<ParsedGPXData> => {
  try {
    console.log('📋 Starting enhanced GPX parsing with waypoint identification');
    
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(gpxContent, 'application/xml');
    
    // Check for parsing errors
    const parseError = xmlDoc.querySelector('parsererror');
    if (parseError) {
      throw new Error('Invalid GPX file format');
    }
    
    // Extract route name
    const nameElement = xmlDoc.querySelector('metadata > name') || xmlDoc.querySelector('trk > name') || xmlDoc.querySelector('rte > name');
    const routeName = nameElement?.textContent || 'Unnamed Route';
    
    console.log(`🏷️ Route name: ${routeName}`);
    
    // Extract waypoints from <wpt> elements (these are the major waypoints)
    const waypointElements = xmlDoc.querySelectorAll('wpt');
    console.log(`📋 Found ${waypointElements.length} waypoints in GPX file`);
    
    if (onProgress) {
      onProgress(0, waypointElements.length, 'Extracting waypoint coordinates...');
    }
    
    // Extract coordinate data first
    const waypointCoords: Array<{ lat: number; lon: number; index: number; name?: string; description?: string }> = [];
    
    waypointElements.forEach((wpt, index) => {
      const lat = parseFloat(wpt.getAttribute('lat') || '0');
      const lon = parseFloat(wpt.getAttribute('lon') || '0');
      
      if (lat !== 0 && lon !== 0) {
        const nameEl = wpt.querySelector('name');
        const descEl = wpt.querySelector('desc');
        
        waypointCoords.push({
          lat,
          lon,
          index,
          name: nameEl?.textContent?.trim() || undefined,
          description: descEl?.textContent?.trim() || undefined
        });
      }
    });
    
    console.log(`📍 Valid waypoint coordinates extracted: ${waypointCoords.length}`);
    
    if (waypointCoords.length === 0) {
      // Fallback to track points if no waypoints found
      console.log('🔍 No waypoints found, extracting from track points...');
      const trackPoints = xmlDoc.querySelectorAll('trkpt');
      
      if (trackPoints.length > 0) {
        // Sample every 20th track point to avoid overwhelming the system
        const samplingRate = Math.max(1, Math.floor(trackPoints.length / 20));
        
        trackPoints.forEach((trkpt, index) => {
          if (index % samplingRate === 0) {
            const lat = parseFloat(trkpt.getAttribute('lat') || '0');
            const lon = parseFloat(trkpt.getAttribute('lon') || '0');
            
            if (lat !== 0 && lon !== 0) {
              waypointCoords.push({
                lat,
                lon,
                index: waypointCoords.length,
                name: `Track Point ${index + 1}`
              });
            }
          }
        });
        
        console.log(`📍 Sampled ${waypointCoords.length} track points`);
      }
    }
    
    if (waypointCoords.length === 0) {
      throw new Error('No valid waypoints or track points found in GPX file');
    }
    
    // Batch identify waypoints using the enhanced service
    if (onProgress) {
      onProgress(0, waypointCoords.length, 'Identifying waypoints with Mapbox...');
    }
    
    const identificationResults = await identifyWaypointsBatch(
      waypointCoords,
      (completed, total) => {
        if (onProgress) {
          onProgress(completed, total, `Identifying waypoints... ${completed}/${total}`);
        }
      }
    );
    
    console.log(`🎯 Waypoint identification complete: ${identificationResults.length} results`);
    
    // Create the final waypoint list with all identification data
    const identifiedWaypoints: IdentifiedWaypoint[] = waypointCoords.map((coord) => {
      const identResult = identificationResults.find(r => r.index === coord.index);
      
      // Determine the best name to use
      let finalName = coord.name;
      if (!finalName || finalName.trim() === '') {
        if (identResult?.name && identResult.name !== 'No POI found nearby') {
          finalName = identResult.name;
        } else {
          finalName = `Waypoint ${coord.index + 1}`;
        }
      }
      
      return {
        lat: coord.lat,
        lon: coord.lon,
        name: finalName,
        description: coord.description,
        category: identResult?.category || 'Unknown',
        confidence: identResult?.confidence || 'none',
        source: identResult?.source || 'fallback',
        distance: identResult?.distance
      };
    });
    
    // Calculate route metrics using track points
    const { distance, elevationGain, bounds } = calculateRouteMetrics(xmlDoc);
    
    // Calculate driving times from start point if we have waypoints
    if (identifiedWaypoints.length > 0) {
      if (onProgress) {
        onProgress(identifiedWaypoints.length, identifiedWaypoints.length, 'Calculating driving times...');
      }
      
      // Get the route points for accurate distance/time calculation
      // Calculate route metrics using track points to get the GPX points
      const routePoints: Array<{ lat: number; lon: number; distance: number; elevation: number }> = [];
      const trackPoints = xmlDoc.querySelectorAll('trkpt');
      let cumulativeDistance = 0;
      let lastLat: number | null = null;
      let lastLon: number | null = null;
      
      console.log(`📍 Found ${trackPoints.length} track points for route calculation`);
      
      trackPoints.forEach((point) => {
        const lat = parseFloat(point.getAttribute('lat') || '0');
        const lon = parseFloat(point.getAttribute('lon') || '0');
        const eleElement = point.querySelector('ele');
        const elevation = eleElement ? parseFloat(eleElement.textContent || '0') : 0;
        
        if (lat !== 0 && lon !== 0) {
          if (lastLat !== null && lastLon !== null) {
            cumulativeDistance += calculateDistance(lastLat, lastLon, lat, lon);
          }
          
          routePoints.push({
            lat,
            lon,
            distance: cumulativeDistance,
            elevation: isNaN(elevation) ? 0 : elevation
          });
          
          lastLat = lat;
          lastLon = lon;
        }
      });
      
      console.log(`📏 Generated ${routePoints.length} route points for distance calculation`);
      
      for (let i = 0; i < identifiedWaypoints.length; i++) {
        const waypoint = identifiedWaypoints[i];
        
        // Check if we have route points for distance calculation
        if (routePoints.length === 0) {
          // Fallback: use straight-line distance from start waypoint
          const startWaypoint = identifiedWaypoints[0];
          const straightLineDistance = calculateDistance(
            startWaypoint.lat, 
            startWaypoint.lon, 
            waypoint.lat, 
            waypoint.lon
          );
          waypoint.drivingDistanceFromStart = Math.round(straightLineDistance);
          
          const distanceKm = straightLineDistance / 1000;
          const averageSpeed = 45; // km/h for intermediate difficulty
          waypoint.drivingTimeFromStart = Math.round((distanceKm / averageSpeed) * 60); // minutes
          continue;
        }
        
        // Find closest point on route to the waypoint
        let closestPoint = routePoints[0];
        let minDistance = calculateDistance(waypoint.lat, waypoint.lon, closestPoint.lat, closestPoint.lon);
        
        for (const point of routePoints) {
          const distance = calculateDistance(waypoint.lat, waypoint.lon, point.lat, point.lon);
          if (distance < minDistance) {
            minDistance = distance;
            closestPoint = point;
          }
        }
        
        // Set accurate route-following distance and time
        waypoint.drivingDistanceFromStart = Math.round(closestPoint.distance);
        
        // Calculate driving time based on distance along route and difficulty
        const distanceKm = closestPoint.distance / 1000;
        const averageSpeed = 45; // km/h for intermediate difficulty
        waypoint.drivingTimeFromStart = Math.round((distanceKm / averageSpeed) * 60); // minutes
      }
    }
    
    console.log(`✅ Enhanced GPX parsing complete:`);
    console.log(`   - Route: ${routeName}`);
    console.log(`   - Waypoints: ${identifiedWaypoints.length}`);
    console.log(`   - Distance: ${(distance / 1000).toFixed(1)} km`);
    console.log(`   - Elevation: ${elevationGain.toFixed(0)} m`);
    
    const categorySummary = identifiedWaypoints.reduce((acc, wp) => {
      acc[wp.category] = (acc[wp.category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    console.log('   - Categories found:', categorySummary);
    
    if (onProgress) {
      onProgress(identifiedWaypoints.length, identifiedWaypoints.length, 'Complete!');
    }
    
    return {
      name: routeName,
      waypoints: identifiedWaypoints,
      distance,
      elevationGain,
      bounds
    };
    
  } catch (error) {
    console.error('💥 Enhanced GPX parsing error:', error);
    throw error;
  }
};

// Helper function to calculate route metrics from track data
const calculateRouteMetrics = (xmlDoc: Document) => {
  const trackPoints = xmlDoc.querySelectorAll('trkpt');
  let distance = 0;
  let elevationGain = 0;
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  let lastPoint: { lat: number; lon: number; ele?: number } | null = null;
  
  trackPoints.forEach((point) => {
    const lat = parseFloat(point.getAttribute('lat') || '0');
    const lon = parseFloat(point.getAttribute('lon') || '0');
    const eleElement = point.querySelector('ele');
    const ele = eleElement ? parseFloat(eleElement.textContent || '0') : undefined;
    
    if (lat !== 0 && lon !== 0) {
      // Update bounds
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
      
      if (lastPoint) {
        // Calculate distance
        distance += calculateDistance(lastPoint.lat, lastPoint.lon, lat, lon);
        
        // Calculate elevation gain
        if (ele !== undefined && lastPoint.ele !== undefined && ele > lastPoint.ele) {
          elevationGain += (ele - lastPoint.ele);
        }
      }
      
      lastPoint = { lat, lon, ele };
    }
  });
  
  return {
    distance,
    elevationGain,
    bounds: {
      north: maxLat,
      south: minLat,
      east: maxLon,
      west: minLon
    }
  };
};

// Helper function to calculate distance between two points
const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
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
};

export interface GPXPoint {
  lat: number;
  lon: number;
  elevation: number;
  time?: Date;
  distance: number; // cumulative distance from start
}

export interface GPXStats {
  totalDistance: number; // in kilometers
  duration: number; // in minutes
  elevationGain: number; // in meters
  maxElevation: number; // in meters
  minElevation: number; // in meters
  points: GPXPoint[];
  startPointName?: string;
  endPointName?: string;
  googleMapsUrl: string;
}

export interface NavigationWaypoint {
  sequenceNumber: number;
  lat: number;
  lon: number;
  distanceFromStart: number;
  baseDrivingTime: number; // minutes from start (no stops)
  googleMapsWaypointUrl: string;
}

export interface MajorPoint {
  id?: string;
  type: 'gas_station' | 'restaurant' | 'coffee_shop' | 'scenic_point' | 'rest_area' | 'custom';
  name: string;
  description?: string;
  lat: number;
  lon: number;
  distanceFromStart: number;
  baseDrivingTime: number; // minutes from start to reach this point
  stopDuration: number;
}

export interface GPXWaypoint {
  id: string;
  name?: string;
  description?: string;
  lat: number;
  lon: number;
  elevation?: number;
  sequenceNumber: number;
  distanceFromStart: number;
  baseDrivingTime: number; // minutes from start
  category?: 'gas_station' | 'restaurant' | 'coffee_shop' | 'scenic_point' | 'rest_area' | 'unknown';
  identifiedName?: string;
  identifiedAddress?: string;
  confidence?: number;
}

export interface GPXStatsWithWaypoints extends GPXStats {
  navigationWaypoints: NavigationWaypoint[];
  baseDrivingDuration: number; // Pure driving time without stops
  detectedPOIs?: DetectedPOI[]; // Auto-detected POIs along route
  fallbackPOIs?: FallbackPOI[]; // Strategic fallback POIs when detection fails
}

export interface GPXStatsWithIdentifiedWaypoints extends GPXStats {
  waypoints: GPXWaypoint[];
  baseDrivingDuration: number;
  canGenerateNavigationWaypoints: boolean;
}

export interface DetectedPOI {
  id: string;
  name: string;
  category: 'gas_station' | 'restaurant' | 'coffee_shop' | 'rest_area' | 'scenic_point';
  lat: number;
  lon: number;
  address: string;
  distanceFromStart: number; // km from route start
  baseDrivingTime: number; // minutes from start to reach this POI
  nearestWaypointSequence: number; // which navigation waypoint this is near
  distanceFromWaypoint: number; // meters from nearest waypoint
  confidence: number; // 0-1 relevance score
}

export class WaypointGenerator {
  static generateNavigationWaypoints(
    gpxPoints: GPXPoint[], 
    routeDifficulty: string,
    intervalKm: number = 8.047 // 5 miles
  ): NavigationWaypoint[] {
    const navigationWaypoints: NavigationWaypoint[] = [];
    let waypointSequence = 1;
    
    // Generate waypoints every 5 miles
    for (let targetDistance = intervalKm; targetDistance < gpxPoints[gpxPoints.length - 1].distance; targetDistance += intervalKm) {
      // Find GPS point closest to target distance
      const waypointPoint = this.findClosestPointAtDistance(gpxPoints, targetDistance);
      
      // Calculate base driving time to this point (road-aware)
      const drivingTime = this.calculateRoadAwareDrivingTime(
        gpxPoints.filter(p => p.distance <= waypointPoint.distance),
        routeDifficulty
      );
      
      const waypoint: NavigationWaypoint = {
        sequenceNumber: waypointSequence++,
        lat: waypointPoint.lat,
        lon: waypointPoint.lon,
        distanceFromStart: waypointPoint.distance,
        baseDrivingTime: Math.round(drivingTime),
        googleMapsWaypointUrl: this.generateWaypointUrl(gpxPoints[0], waypointPoint)
      };
      
      navigationWaypoints.push(waypoint);
    }
    
    return navigationWaypoints;
  }
  
  static async detectPOIsAlongRoute(
    navigationWaypoints: NavigationWaypoint[],
    gpxPoints: GPXPoint[],
    routeDifficulty: string,
    mapboxToken?: string
  ): Promise<DetectedPOI[]> {
    if (!mapboxToken) {
      console.warn('Mapbox token not provided - skipping POI detection');
      return [];
    }

    // Immediately return empty array if demo token is detected
    if (mapboxToken === 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw') {
      console.warn('Demo Mapbox token detected in detectPOIsAlongRoute - skipping POI detection to avoid 403 errors');
      return [];
    }

    try {
      const poiService = getMapboxPOIService(mapboxToken);
      const allDetectedPOIs: DetectedPOI[] = [];

      // Check for POIs near each navigation waypoint
      for (const waypoint of navigationWaypoints) {
        const nearbyPOIs = await poiService.findPOIsNearWaypoint(
          waypoint.lat, 
          waypoint.lon, 
          2000 // 2km search radius
        );

        // Convert POI results to DetectedPOI format
        for (const poi of nearbyPOIs) {
          // Calculate driving time to this POI
          const poiDrivingTime = this.calculateDrivingTimeToPOI(
            gpxPoints,
            poi.lat,
            poi.lon,
            routeDifficulty
          );

          const detectedPOI: DetectedPOI = {
            id: poi.id,
            name: poi.name,
            category: poi.category,
            lat: poi.lat,
            lon: poi.lon,
            address: poi.address,
            distanceFromStart: this.calculateDistanceFromStart(gpxPoints, poi.lat, poi.lon),
            baseDrivingTime: poiDrivingTime,
            nearestWaypointSequence: waypoint.sequenceNumber,
            distanceFromWaypoint: poi.distance,
            confidence: poi.confidence
          };

          allDetectedPOIs.push(detectedPOI);
        }
      }

      // Remove duplicates and sort by distance from start
      return this.removeDuplicatePOIs(allDetectedPOIs)
        .sort((a: DetectedPOI, b: DetectedPOI) => a.distanceFromStart - b.distanceFromStart);

    } catch (error) {
      console.error('Error detecting POIs along route:', error);
      return [];
    }
  }
  
  private static calculateDrivingTimeToPOI(
    gpxPoints: GPXPoint[],
    poiLat: number,
    poiLon: number,
    routeDifficulty: string
  ): number {
    // Find closest point on route to the POI
    let closestPoint = gpxPoints[0];
    let minDistance = this.calculatePOIDistance(poiLat, poiLon, closestPoint.lat, closestPoint.lon);
    
    for (const point of gpxPoints) {
      const distance = this.calculatePOIDistance(poiLat, poiLon, point.lat, point.lon);
      if (distance < minDistance) {
        minDistance = distance;
        closestPoint = point;
      }
    }
    
    // Calculate driving time to the closest point on route
    const routeSegment = gpxPoints.filter(p => p.distance <= closestPoint.distance);
    return this.calculateRoadAwareDrivingTime(routeSegment, routeDifficulty);
  }
  
  private static calculateDistanceFromStart(
    gpxPoints: GPXPoint[],
    poiLat: number,
    poiLon: number
  ): number {
    // Find closest point on route to the POI
    let closestPoint = gpxPoints[0];
    let minDistance = this.calculatePOIDistance(poiLat, poiLon, closestPoint.lat, closestPoint.lon);
    
    for (const point of gpxPoints) {
      const distance = this.calculatePOIDistance(poiLat, poiLon, point.lat, point.lon);
      if (distance < minDistance) {
        minDistance = distance;
        closestPoint = point;
      }
    }
    
    return closestPoint.distance;
  }
  
  private static removeDuplicatePOIs(pois: DetectedPOI[]): DetectedPOI[] {
    const seen = new Set<string>();
    return pois.filter(poi => {
      const key = `${poi.name}_${Math.round(poi.lat * 1000)}_${Math.round(poi.lon * 1000)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  
  private static calculatePOIDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
  
  private static toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }
  
  private static findClosestPointAtDistance(points: GPXPoint[], targetDistance: number): GPXPoint {
    let closest = points[0];
    let minDiff = Math.abs(points[0].distance - targetDistance);
    
    for (const point of points) {
      const diff = Math.abs(point.distance - targetDistance);
      if (diff < minDiff) {
        minDiff = diff;
        closest = point;
      }
    }
    
    return closest;
  }
  
  private static calculateRoadAwareDrivingTime(points: GPXPoint[], difficulty: string): number {
    // Base speeds by route difficulty (km/h)
    const baseSpeeds = {
      easy: 60,    // Easy roads - highway/main roads
      intermediate: 45, // Mixed roads - some curves and hills
      hard: 30     // Difficult roads - mountain/winding roads
    };
    
    let totalTime = 0; // minutes
    const baseSpeed = baseSpeeds[difficulty as keyof typeof baseSpeeds] || baseSpeeds.intermediate;
    
    for (let i = 1; i < points.length; i++) {
      const segmentDistance = points[i].distance - points[i-1].distance;
      const elevationChange = points[i].elevation - points[i-1].elevation;
      
      // Adjust speed based on elevation grade and road conditions
      const grade = Math.abs(elevationChange) / (segmentDistance * 1000) * 100; // percentage
      let speedFactor = 1.0;
      
      if (grade > 15) speedFactor = 0.6;      // Very steep mountain roads
      else if (grade > 10) speedFactor = 0.75; // Steep hills
      else if (grade > 5) speedFactor = 0.9;   // Moderate hills
      // Flat or gentle grades maintain full speed
      
      const adjustedSpeed = baseSpeed * speedFactor;
      const segmentTime = (segmentDistance / adjustedSpeed) * 60; // minutes
      totalTime += segmentTime;
    }
    
    return totalTime;
  }
  
  private static generateWaypointUrl(startPoint: GPXPoint, waypointPoint: GPXPoint): string {
    const origin = `${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)}`;
    const destination = `${waypointPoint.lat.toFixed(6)},${waypointPoint.lon.toFixed(6)}`;
    
    return `https://www.google.com/maps/dir/${origin}/${destination}/@${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e2`;
  }
}

export class GPXParser {
  static async parseGPXFile(file: File): Promise<GPXStats> {
    const text = await file.text();
    return this.parseGPXText(text);
  }

  static async parseGPXWithWaypoints(
    gpxText: string, 
    difficulty: string = 'intermediate',
    mapboxToken?: string
  ): Promise<GPXStatsWithWaypoints> {
    const basicStats = this.parseGPXText(gpxText);
    
    // Generate navigation waypoints every 5 miles
    const navigationWaypoints = WaypointGenerator.generateNavigationWaypoints(
      basicStats.points,
      difficulty
    );
    
    // Detect POIs along the route if Mapbox token is provided and valid
    let detectedPOIs: DetectedPOI[] = [];
    let fallbackPOIs: FallbackPOI[] = [];
    
    // Check if we have a valid (non-demo) Mapbox token
    const isDemoToken = mapboxToken === 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw';
    const isValidMapboxToken = mapboxToken && 
      !isDemoToken &&
      mapboxToken.startsWith('pk.');
    
    if (isDemoToken) {
      console.log('Demo Mapbox token detected - skipping all API calls to prevent 403 errors');
    }
    
    if (isValidMapboxToken && navigationWaypoints.length > 0) {
      try {
        console.log('Starting POI detection with valid Mapbox token');
        detectedPOIs = await WaypointGenerator.detectPOIsAlongRoute(
          navigationWaypoints,
          basicStats.points,
          difficulty,
          mapboxToken
        );
        console.log(`Detected ${detectedPOIs.length} POIs along the route`);
        
        // Generate fallback POIs if we didn't find enough major waypoints
        const totalDistance = basicStats.points[basicStats.points.length - 1]?.distance || 0;
        const minimumPOIsNeeded = Math.floor(totalDistance / 100); // 1 POI per 100km
        
        if (detectedPOIs.length < minimumPOIsNeeded) {
          console.log(`Only found ${detectedPOIs.length} POIs, generating ${minimumPOIsNeeded - detectedPOIs.length} strategic fallback POIs`);
          
          // Convert detected POIs to format expected by fallback service
          const existingPOIs = detectedPOIs.map(poi => ({
            category: poi.category,
            distanceFromStart: poi.distanceFromStart
          }));
          
          fallbackPOIs = FallbackPOIService.generateFallbackPOIs(
            basicStats.points,
            difficulty,
            existingPOIs
          );
          
          console.log(`Generated ${fallbackPOIs.length} strategic fallback POIs`);
        }
        
      } catch (error) {
        console.warn('POI detection failed, generating fallback POIs:', error);
        
        // If POI detection completely fails, generate strategic fallback POIs
        fallbackPOIs = FallbackPOIService.generateFallbackPOIs(
          basicStats.points,
          difficulty,
          []
        );
        console.log(`Generated ${fallbackPOIs.length} fallback POIs due to detection failure`);
      }
    } else {
      // No valid Mapbox token or demo token - skip API calls and go straight to fallback POIs
      if (navigationWaypoints.length > 0) {
        const totalDistance = basicStats.points[basicStats.points.length - 1]?.distance || 0;
        if (totalDistance > 100) {
          const reason = isDemoToken ? 'Demo token detected' : 'No valid Mapbox token';
          console.log(`${reason} - generating strategic POIs only`);
          fallbackPOIs = FallbackPOIService.generateFallbackPOIs(
            basicStats.points,
            difficulty,
            []
          );
          console.log(`Generated ${fallbackPOIs.length} strategic POIs (${reason.toLowerCase()})`);
        }
      }
    }
    
    // Calculate pure driving duration (no stops)
    const baseDrivingDuration = navigationWaypoints.length > 0 
      ? navigationWaypoints[navigationWaypoints.length - 1].baseDrivingTime
      : basicStats.duration;
    
    return {
      ...basicStats,
      navigationWaypoints,
      baseDrivingDuration,
      detectedPOIs,
      fallbackPOIs
    };
  }

  static async parseGPXFromUrl(url: string): Promise<GPXStats> {
    const response = await fetch(url);
    const text = await response.text();
    return this.parseGPXText(text);
  }

  static async parseGPXWithIdentifiedWaypoints(
    gpxText: string, 
    difficulty: string = 'intermediate',
    mapboxToken?: string
  ): Promise<GPXStatsWithIdentifiedWaypoints> {
    const parser = new DOMParser();
    const gpxDoc = parser.parseFromString(gpxText, 'application/xml');
    
    // Check for parsing errors
    const parserError = gpxDoc.querySelector('parsererror');
    if (parserError) {
      throw new Error('Invalid GPX file format');
    }

    // Get basic route stats first
    const basicStats = this.parseGPXText(gpxText);
    
    // Extract waypoints from GPX file
    const waypointElements = gpxDoc.querySelectorAll('wpt');
    console.log(`Found ${waypointElements.length} waypoints in GPX file`);
    
    const waypoints: GPXWaypoint[] = [];
    let waypointSequence = 1;
    
    // Check if we have a valid (non-demo) Mapbox token for identification
    const isDemoToken = mapboxToken === 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw';
    const isValidMapboxToken = mapboxToken && !isDemoToken && mapboxToken.startsWith('pk.');
    
    console.log(`Waypoint identification setup:`);
    console.log(`- Demo token detected: ${isDemoToken}`);
    console.log(`- Valid Mapbox token: ${isValidMapboxToken}`);
    console.log(`- Token starts with pk.: ${mapboxToken?.startsWith('pk.') || false}`);
    
    if (isDemoToken) {
      console.log('Demo Mapbox token detected - will use GPX-based identification only');
    } else if (!isValidMapboxToken) {
      console.log('No valid Mapbox token - will use GPX-based identification only');
    }
    
    // Process each waypoint
    for (const wptElement of waypointElements) {
      const lat = parseFloat(wptElement.getAttribute('lat') || '0');
      const lon = parseFloat(wptElement.getAttribute('lon') || '0');
      
      if (isNaN(lat) || isNaN(lon)) {
        continue; // Skip invalid waypoints
      }
      
      const nameElement = wptElement.querySelector('name');
      const descElement = wptElement.querySelector('desc');
      const eleElement = wptElement.querySelector('ele');
      
      const originalName = nameElement?.textContent || undefined;
      const description = descElement?.textContent || undefined;
      const elevation = eleElement ? parseFloat(eleElement.textContent || '0') : undefined;
      
      // Calculate distance from start and driving time
      const distanceFromStart = this.calculateDistanceFromStart(basicStats.points, lat, lon);
      const baseDrivingTime = this.calculateDrivingTimeToPoint(
        basicStats.points,
        lat,
        lon,
        difficulty
      );
      
      // Create basic waypoint
      const waypoint: GPXWaypoint = {
        id: `wpt_${waypointSequence}`,
        name: originalName,
        description,
        lat,
        lon,
        elevation,
        sequenceNumber: waypointSequence++,
        distanceFromStart,
        baseDrivingTime: baseDrivingTime,
        category: 'unknown'
      };
      
      // Try to identify the waypoint using multiple methods
      let identified = false;
      
      // Method 1: Try Mapbox identification first (to see what's actually at the coordinates)
      if (isValidMapboxToken || isDemoToken) {
        try {
          console.log(`Attempting Mapbox identification for waypoint at (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
          const geocodeResult = await identifyWaypoint(lat, lon);
          
          if (geocodeResult.category !== 'Unknown' && geocodeResult.category !== 'unknown') {
            // Map new service categories to legacy categories
            const categoryMap: Record<string, 'gas_station' | 'restaurant' | 'coffee_shop' | 'scenic_point' | 'rest_area'> = {
              'Gas Station': 'gas_station',
              'Restaurant': 'restaurant', 
              'Coffee Shop': 'coffee_shop',
              'Hotel': 'rest_area',
              'Point of Interest': 'scenic_point',
              'Shopping': 'scenic_point',
              'Medical': 'scenic_point'
            };
            
            waypoint.category = categoryMap[geocodeResult.category] || 'unknown';
            waypoint.identifiedName = geocodeResult.name;
            // Note: new service doesn't provide address, using name as fallback
            waypoint.identifiedAddress = geocodeResult.name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
            // Convert confidence string to number for backward compatibility
            const confidenceMap = { 'high': 0.9, 'medium': 0.7, 'low': 0.5, 'none': 0.1 };
            waypoint.confidence = confidenceMap[geocodeResult.confidence];
            identified = true;
            
            console.log(`✅ Mapbox identified: ${geocodeResult.name} (${geocodeResult.category})`);
          } else {
            console.log(`❌ Mapbox could not identify location at (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
          }
        } catch (error) {
          console.warn(`Failed to identify waypoint ${waypointSequence - 1} via Mapbox:`, error);
        }
      }
      
      // Method 2: Fallback to GPX waypoint name/description analysis if Mapbox didn't work
      if (!identified && (originalName || description)) {
        const textToAnalyze = `${originalName || ''} ${description || ''}`.toLowerCase();
        
        if (textToAnalyze.includes('gas') || textToAnalyze.includes('fuel') || textToAnalyze.includes('quiktrip') || textToAnalyze.includes('shell') || textToAnalyze.includes('exxon')) {
          waypoint.category = 'gas_station';
          identified = true;
        } else if (textToAnalyze.includes('restaurant') || textToAnalyze.includes('mcdonald') || textToAnalyze.includes('burger') || textToAnalyze.includes('pizza') || textToAnalyze.includes('food')) {
          waypoint.category = 'restaurant';
          identified = true;
        } else if (textToAnalyze.includes('coffee') || textToAnalyze.includes('starbucks') || textToAnalyze.includes('cafe') || textToAnalyze.includes('dunkin')) {
          waypoint.category = 'coffee_shop';
          identified = true;
        } else if (textToAnalyze.includes('rest') || textToAnalyze.includes('hotel') || textToAnalyze.includes('inn') || textToAnalyze.includes('motel') || textToAnalyze.includes('lodging')) {
          waypoint.category = 'rest_area';
          identified = true;
        } else if (textToAnalyze.includes('scenic') || textToAnalyze.includes('overlook') || textToAnalyze.includes('view') || textToAnalyze.includes('park') || textToAnalyze.includes('river')) {
          waypoint.category = 'scenic_point';
          identified = true;
        }
        
        if (identified) {
          waypoint.identifiedName = originalName;
          waypoint.confidence = 0.7; // Lower confidence than Mapbox
          console.log(`📝 Identified from GPX data: ${originalName} (${waypoint.category})`);
        }
      }
      
      // If still not identified, log for debugging
      if (!identified) {
        console.log(`Waypoint remains unidentified: ${originalName || 'Unnamed'} at (${lat}, ${lon})`);
      }
      
      waypoints.push(waypoint);
    }
    
    // Sort waypoints by distance from start
    waypoints.sort((a, b) => a.distanceFromStart - b.distanceFromStart);
    
    // Calculate total driving time for the route
    const baseDrivingDuration = waypoints.length > 0 
      ? Math.max(...waypoints.map(w => w.baseDrivingTime))
      : basicStats.duration;
    
    const result: GPXStatsWithIdentifiedWaypoints = {
      ...basicStats,
      waypoints,
      baseDrivingDuration,
      canGenerateNavigationWaypoints: basicStats.points.length > 0
    };
    
    console.log(`Processed ${waypoints.length} waypoints with ${waypoints.filter(w => w.category !== 'unknown').length} identified`);
    
    return result;
  }
  
  static async generateNavigationWaypointsFromRoute(
    gpxText: string, 
    difficulty: string = 'intermediate'
  ): Promise<NavigationWaypoint[]> {
    const basicStats = this.parseGPXText(gpxText);
    
    // Generate navigation waypoints every 5 miles using existing logic
    return WaypointGenerator.generateNavigationWaypoints(
      basicStats.points,
      difficulty
    );
  }

  private static parseGPXText(gpxText: string): GPXStats {
    const parser = new DOMParser();
    const gpxDoc = parser.parseFromString(gpxText, 'application/xml');
    
    // Check for parsing errors
    const parserError = gpxDoc.querySelector('parsererror');
    if (parserError) {
      throw new Error('Invalid GPX file format');
    }

    // Extract track name and waypoints for start/end point names
    const trackName = gpxDoc.querySelector('trk name')?.textContent || '';
    const waypoints = gpxDoc.querySelectorAll('wpt');
    
    let startPointName = '';
    let endPointName = '';
    
    // Try to extract start/end point names from waypoints or track name
    if (waypoints.length >= 2) {
      startPointName = waypoints[0].querySelector('name')?.textContent || 'Start Point';
      endPointName = waypoints[waypoints.length - 1].querySelector('name')?.textContent || 'End Point';
    } else if (trackName) {
      startPointName = `${trackName} - Start`;
      endPointName = `${trackName} - End`;
    }

    // Try different GPS data types: track points, route points, or waypoints
    const trackPoints = gpxDoc.querySelectorAll('trkpt');
    const routePoints = gpxDoc.querySelectorAll('rtept');
    const waypointElements = gpxDoc.querySelectorAll('wpt');
    
    // Determine which type of GPS data to use (priority: track > route > waypoints)
    let pointsToProcess;
    let pointType = '';
    
    if (trackPoints.length > 0) {
      pointsToProcess = trackPoints;
      pointType = 'track';
    } else if (routePoints.length > 0) {
      pointsToProcess = routePoints;
      pointType = 'route';
    } else if (waypointElements.length > 0) {
      pointsToProcess = waypointElements;
      pointType = 'waypoint';
    } else {
      throw new Error('No GPS points found in GPX file. The file must contain track points (<trkpt>), route points (<rtept>), or waypoints (<wpt>).');
    }
    
    console.log(`Processing ${pointsToProcess.length} ${pointType} points from GPX file`);

    const points: GPXPoint[] = [];
    let totalDistance = 0;
    let lastLat: number | null = null;
    let lastLon: number | null = null;

    pointsToProcess.forEach((point, index) => {
      const lat = parseFloat(point.getAttribute('lat') || '0');
      const lon = parseFloat(point.getAttribute('lon') || '0');
      
      if (isNaN(lat) || isNaN(lon)) {
        return; // Skip invalid points
      }

      const eleElement = point.querySelector('ele');
      const elevation = eleElement ? parseFloat(eleElement.textContent || '0') : 0;

      const timeElement = point.querySelector('time');
      const time = timeElement ? new Date(timeElement.textContent || '') : undefined;

      // Calculate distance from previous point using Haversine formula
      if (lastLat !== null && lastLon !== null && index > 0) {
        const distance = this.calculateDistance(lastLat, lastLon, lat, lon);
        totalDistance += distance;
      }

      points.push({
        lat,
        lon,
        elevation: isNaN(elevation) ? 0 : elevation,
        time,
        distance: totalDistance
      });

      lastLat = lat;
      lastLon = lon;
    });

    if (points.length === 0) {
      throw new Error('No valid GPS points found in GPX file');
    }

    // Set default start/end point names if not found
    if (!startPointName && points.length > 0) {
      startPointName = `Start (${points[0].lat.toFixed(4)}, ${points[0].lon.toFixed(4)})`;
    }
    if (!endPointName && points.length > 0) {
      const lastPoint = points[points.length - 1];
      endPointName = `End (${lastPoint.lat.toFixed(4)}, ${lastPoint.lon.toFixed(4)})`;
    }

    // Calculate elevation statistics
    const elevations = points.map(p => p.elevation).filter(e => !isNaN(e) && e > 0);
    const maxElevation = elevations.length > 0 ? Math.max(...elevations) : 0;
    const minElevation = elevations.length > 0 ? Math.min(...elevations) : 0;

    // Calculate elevation gain (sum of positive elevation changes)
    let elevationGain = 0;
    for (let i = 1; i < points.length; i++) {
      const elevationDiff = points[i].elevation - points[i - 1].elevation;
      if (elevationDiff > 0) {
        elevationGain += elevationDiff;
      }
    }

    // Calculate duration
    let duration = 0; // in minutes
    const validTimes = points.filter(p => p.time && !isNaN(p.time.getTime()));
    
    if (validTimes.length >= 2) {
      const startTime = validTimes[0].time!;
      const endTime = validTimes[validTimes.length - 1].time!;
      duration = Math.round((endTime.getTime() - startTime.getTime()) / (1000 * 60));
    } else {
      // Estimate duration based on distance (assume 50 km/h average driving speed)
      duration = Math.round((totalDistance / 50) * 60);
    }

    // Generate Google Maps URL
    const googleMapsUrl = this.generateGoogleMapsUrl(points);

    return {
      totalDistance: Math.round(totalDistance * 100) / 100, // Round to 2 decimal places
      duration: Math.max(duration, 1), // Minimum 1 minute
      elevationGain: Math.round(elevationGain),
      maxElevation: Math.round(maxElevation),
      minElevation: Math.round(minElevation),
      points,
      startPointName,
      endPointName,
      googleMapsUrl
    };
  }

  public static calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private static toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  public static calculateDistanceFromStart(
    gpxPoints: GPXPoint[],
    waypointLat: number,
    waypointLon: number
  ): number {
    // Find closest point on route to the waypoint
    let closestPoint = gpxPoints[0];
    let minDistance = this.calculateDistance(waypointLat, waypointLon, closestPoint.lat, closestPoint.lon);
    
    for (const point of gpxPoints) {
      const distance = this.calculateDistance(waypointLat, waypointLon, point.lat, point.lon);
      if (distance < minDistance) {
        minDistance = distance;
        closestPoint = point;
      }
    }
    
    return closestPoint.distance;
  }
  
  public static calculateDrivingTimeToPoint(
    gpxPoints: GPXPoint[],
    waypointLat: number,
    waypointLon: number,
    routeDifficulty: string
  ): number {
    // Find closest point on route to the waypoint
    let closestPoint = gpxPoints[0];
    let minDistance = this.calculateDistance(waypointLat, waypointLon, closestPoint.lat, closestPoint.lon);
    
    for (const point of gpxPoints) {
      const distance = this.calculateDistance(waypointLat, waypointLon, point.lat, point.lon);
      if (distance < minDistance) {
        minDistance = distance;
        closestPoint = point;
      }
    }
    
    // Calculate driving time using our own method since WaypointGenerator's is private
    const routeSegment = gpxPoints.filter(p => p.distance <= closestPoint.distance);
    return this.calculateRoadAwareDrivingTime(routeSegment, routeDifficulty);
  }
  
  public static calculateRoadAwareDrivingTime(points: GPXPoint[], difficulty: string): number {
    // Base speeds by route difficulty (km/h)
    const baseSpeeds = {
      easy: 60,    // Easy roads - highway/main roads
      intermediate: 45, // Mixed roads - some curves and hills
      hard: 30     // Difficult roads - mountain/winding roads
    };
    
    let totalTime = 0; // minutes
    const baseSpeed = baseSpeeds[difficulty as keyof typeof baseSpeeds] || baseSpeeds.intermediate;
    
    for (let i = 1; i < points.length; i++) {
      const segmentDistance = points[i].distance - points[i-1].distance;
      const elevationChange = points[i].elevation - points[i-1].elevation;
      
      // Adjust speed based on elevation grade and road conditions
      const grade = Math.abs(elevationChange) / (segmentDistance * 1000) * 100; // percentage
      let speedFactor = 1.0;
      
      if (grade > 15) speedFactor = 0.6;      // Very steep mountain roads
      else if (grade > 10) speedFactor = 0.75; // Steep hills
      else if (grade > 5) speedFactor = 0.9;   // Moderate hills
      // Flat or gentle grades maintain full speed
      
      const adjustedSpeed = baseSpeed * speedFactor;
      const segmentTime = (segmentDistance / adjustedSpeed) * 60; // minutes
      totalTime += segmentTime;
    }
    
    return totalTime;
  }

  static generateGoogleMapsUrl(points: GPXPoint[]): string {
    if (points.length === 0) {
      return '';
    }

    const startPoint = points[0];
    const endPoint = points[points.length - 1];

    // Use minimal waypoints (3-5 key points) to avoid URL length issues
    const maxWaypoints = 3;
    const waypoints: string[] = [];

    if (points.length > 2) {
      // Select key waypoints evenly distributed along the route
      const waypointInterval = Math.floor(points.length / (maxWaypoints + 1));
      
      for (let i = 1; i <= maxWaypoints; i++) {
        const index = i * waypointInterval;
        if (index < points.length - 1) {
          waypoints.push(`${points[index].lat.toFixed(6)},${points[index].lon.toFixed(6)}`);
        }
      }
    }

    // Build Google Maps URL
    const baseUrl = 'https://www.google.com/maps/dir/';
    const origin = `${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)}`;
    const destination = `${endPoint.lat.toFixed(6)},${endPoint.lon.toFixed(6)}`;
    
    let url = `${baseUrl}${origin}`;
    
    if (waypoints.length > 0) {
      url += `/${waypoints.join('/')}`;
    }
    
    url += `/${destination}`;
    
    // Add parameters for walking directions and appropriate zoom
    url += `/@${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e2`;
    
    return url;
  }

  /**
   * Generate a comprehensive Google Maps URL that includes all major points as stops along a route
   * @param points Array of GPX points representing the route
   * @param majorPoints Array of major points (stops) to include in the route
   * @returns Google Maps URL with all major points as waypoints
   */
  static generateComprehensiveGoogleMapsUrl(points: GPXPoint[], majorPoints: MajorPoint[]): string {
    if (points.length === 0) {
      return '';
    }

    const startPoint = points[0];
    const endPoint = points[points.length - 1];

    // Build Google Maps URL with all major points as waypoints
    const baseUrl = 'https://www.google.com/maps/dir/';
    const origin = `${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)}`;
    const destination = `${endPoint.lat.toFixed(6)},${endPoint.lon.toFixed(6)}`;
    
    // Sort major points by distance from start to ensure correct order
    const sortedMajorPoints = [...majorPoints].sort((a, b) => a.distanceFromStart - b.distanceFromStart);
    
    // Create waypoints from major points
    let waypoints = sortedMajorPoints.map(point => 
      `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`
    );
    
    // Google Maps has a URL length limit of approximately 8192 characters
    // If we have too many waypoints, we need to reduce them
    let url = `${baseUrl}${origin}`;
    
    // Add waypoints, but be mindful of URL length limits
    if (waypoints.length > 0) {
      // First try with all waypoints
      const testUrl = `${url}/${waypoints.join('/')}/${destination}/@${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e0`;
      
      // If the URL is too long, reduce the number of waypoints
      if (testUrl.length > 8000) { // Leave some buffer
        // Reduce waypoints to fit within limits
        const maxWaypoints = Math.floor((8000 - url.length - destination.length - 100) / 25); // Rough estimate
        if (maxWaypoints > 0 && sortedMajorPoints.length > maxWaypoints) {
          // Sample the waypoints evenly
          const step = Math.ceil(sortedMajorPoints.length / maxWaypoints);
          waypoints = [];
          for (let i = 0; i < sortedMajorPoints.length; i += step) {
            const point = sortedMajorPoints[i];
            waypoints.push(`${point.lat.toFixed(6)},${point.lon.toFixed(6)}`);
          }
        }
      }
      
      url += `/${waypoints.join('/')}`;
    }
    
    url += `/${destination}`;
    
    // Add parameters for driving directions and appropriate zoom
    url += `/@${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e0`;
    
    // Final check - if still too long, return a simplified version
    if (url.length > 8192) {
      // Return a basic route without waypoints if URL is too long
      return `${baseUrl}${origin}/${destination}/@${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e0`;
    }
    
    return url;
  }
}
