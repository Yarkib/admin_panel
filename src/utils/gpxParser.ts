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

export class GPXParser {
  static async parseGPXFile(file: File): Promise<GPXStats> {
    const text = await file.text();
    return this.parseGPXText(text);
  }

  static async parseGPXFromUrl(url: string): Promise<GPXStats> {
    const response = await fetch(url);
    const text = await response.text();
    return this.parseGPXText(text);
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

    const trackPoints = gpxDoc.querySelectorAll('trkpt');
    
    if (trackPoints.length === 0) {
      throw new Error('No track points found in GPX file');
    }

    const points: GPXPoint[] = [];
    let totalDistance = 0;
    let lastLat: number | null = null;
    let lastLon: number | null = null;

    trackPoints.forEach((point, index) => {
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
      throw new Error('No valid track points found in GPX file');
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
      // Estimate duration based on distance (assume 4 km/h average hiking speed)
      duration = Math.round((totalDistance / 4) * 60);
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

  private static calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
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
}