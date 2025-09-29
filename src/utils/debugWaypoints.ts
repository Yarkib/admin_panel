// Debug utility to check waypoint generation
import { MajorPoint, GPXPoint } from './gpxParser';

// Test function to debug waypoint generation
export const debugComprehensiveGoogleMapsUrl = (
  points: GPXPoint[], 
  majorPoints: MajorPoint[]
): { url: string; waypointCount: number; errorMessage?: string } => {
  try {
    console.log('Debug: Generating comprehensive Google Maps URL');
    console.log('GPX Points count:', points.length);
    console.log('Major Points count:', majorPoints.length);
    
    if (points.length === 0) {
      return { url: '', waypointCount: 0, errorMessage: 'No GPX points provided' };
    }

    if (majorPoints.length === 0) {
      return { url: '', waypointCount: 0, errorMessage: 'No major points provided' };
    }

    const startPoint = points[0];
    const endPoint = points[points.length - 1];
    
    // Sort major points by distance from start to ensure correct order
    const sortedMajorPoints = [...majorPoints].sort((a, b) => a.distanceFromStart - b.distanceFromStart);
    
    console.log('Sorted major points:', sortedMajorPoints.map(p => ({
      name: p.name,
      lat: p.lat,
      lon: p.lon,
      distanceFromStart: p.distanceFromStart
    })));
    
    // Create waypoints from major points
    const waypoints = sortedMajorPoints.map(point => 
      `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`
    );
    
    console.log('Generated waypoints:', waypoints);
    
    // Build Google Maps URL with all major points as waypoints
    const baseUrl = 'https://www.google.com/maps/dir/';
    const origin = `${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)}`;
    const destination = `${endPoint.lat.toFixed(6)},${endPoint.lon.toFixed(6)}`;
    
    let url = `${baseUrl}${origin}`;
    
    // Add all waypoints
    if (waypoints.length > 0) {
      url += `/${waypoints.join('/')}`;
    }
    
    url += `/${destination}`;
    
    // Add parameters for driving directions and appropriate zoom
    url += `/@${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e0`;
    
    console.log('Final URL length:', url.length);
    
    // Check if URL is too long (Google Maps has limits)
    if (url.length > 8192) {
      console.warn('Warning: Generated URL exceeds Google Maps limit of 8192 characters');
      return { 
        url: '', 
        waypointCount: waypoints.length, 
        errorMessage: `URL too long (${url.length} characters). Google Maps has a limit of 8192 characters.` 
      };
    }
    
    return { url, waypointCount: waypoints.length };
  } catch (error) {
    console.error('Error generating comprehensive Google Maps URL:', error);
    return { 
      url: '', 
      waypointCount: 0, 
      errorMessage: error instanceof Error ? error.message : 'Unknown error' 
    };
  }
};