// Fallback POI service when Mapbox doesn't find enough major waypoints
export interface FallbackPOI {
  id: string;
  name: string;
  category: 'gas_station' | 'restaurant' | 'coffee_shop' | 'rest_area';
  lat: number;
  lon: number;
  distanceFromStart: number;
  baseDrivingTime: number;
  confidence: number;
  source: 'fallback' | 'strategic';
}

export interface ExistingPOI {
  category: string;
  distanceFromStart: number;
}

export class FallbackPOIService {
  
  /**
   * Creates strategic fallback POIs when automatic detection fails
   * Places essential stops at strategic intervals along the route
   */
  static generateFallbackPOIs(
    gpxPoints: { lat: number; lon: number; distance: number }[],
    routeDifficulty: string,
    existingPOIs: ExistingPOI[] = []
  ): FallbackPOI[] {
    const fallbackPOIs: FallbackPOI[] = [];
    const totalDistance = gpxPoints[gpxPoints.length - 1]?.distance || 0;
    
    if (totalDistance < 50) {
      // Short routes don't need many stops
      return fallbackPOIs;
    }
    
    console.log(`Generating fallback POIs for ${totalDistance.toFixed(1)}km route with ${existingPOIs.length} existing POIs`);
    
    // Strategic intervals for different POI types
    const intervals = {
      gas_station: 100, // Every 100km (~60 miles)
      restaurant: 150,  // Every 150km (~90 miles) 
      coffee_shop: 80,  // Every 80km (~50 miles)
      rest_area: 200    // Every 200km (~120 miles)
    };
    
    // Generate strategic POIs at intervals
    for (const [category, intervalKm] of Object.entries(intervals)) {
      for (let targetDistance = intervalKm; targetDistance < totalDistance; targetDistance += intervalKm) {
        
        // Check if we already have a POI of this type nearby (within 30km)
        const hasNearbyPOI = existingPOIs.some(poi => 
          poi.category === category && 
          Math.abs(poi.distanceFromStart - targetDistance) < 30
        );
        
        if (!hasNearbyPOI) {
          const closestPoint = this.findClosestPoint(gpxPoints, targetDistance);
          
          const fallbackPOI: FallbackPOI = {
            id: `fallback_${category}_${Math.round(targetDistance)}`,
            name: this.generateFallbackName(category, targetDistance),
            category: category as 'gas_station' | 'restaurant' | 'coffee_shop' | 'rest_area',
            lat: closestPoint.lat,
            lon: closestPoint.lon,
            distanceFromStart: targetDistance,
            baseDrivingTime: this.calculateDrivingTime(targetDistance, routeDifficulty),
            confidence: 0.3, // Lower confidence for fallback POIs
            source: 'strategic'
          };
          
          fallbackPOIs.push(fallbackPOI);
        }
      }
    }
    
    // Ensure minimum coverage for long routes
    this.ensureMinimumCoverage(fallbackPOIs, gpxPoints, routeDifficulty, existingPOIs);
    
    console.log(`Generated ${fallbackPOIs.length} strategic fallback POIs`);
    return fallbackPOIs.sort((a, b) => a.distanceFromStart - b.distanceFromStart);
  }
  
  /**
   * Ensures minimum POI coverage for essential services
   */
  private static ensureMinimumCoverage(
    fallbackPOIs: FallbackPOI[],
    gpxPoints: { lat: number; lon: number; distance: number }[],
    routeDifficulty: string,
    existingPOIs: ExistingPOI[]
  ): void {
    const totalDistance = gpxPoints[gpxPoints.length - 1]?.distance || 0;
    
    // For routes > 200km, ensure at least one gas station in first half
    if (totalDistance > 200) {
      const midPoint = totalDistance / 2;
      const hasGasInFirstHalf = [...existingPOIs, ...fallbackPOIs].some(poi => 
        poi.category === 'gas_station' && poi.distanceFromStart < midPoint
      );
      
      if (!hasGasInFirstHalf) {
        const targetDistance = midPoint * 0.7; // 35% into the route
        const closestPoint = this.findClosestPoint(gpxPoints, targetDistance);
        
        fallbackPOIs.push({
          id: `fallback_critical_gas_${Math.round(targetDistance)}`,
          name: `Gas Station (Strategic Stop)`,
          category: 'gas_station',
          lat: closestPoint.lat,
          lon: closestPoint.lon,
          distanceFromStart: targetDistance,
          baseDrivingTime: this.calculateDrivingTime(targetDistance, routeDifficulty),
          confidence: 0.4,
          source: 'strategic'
        });
      }
    }
    
    // For routes > 300km, ensure food options
    if (totalDistance > 300) {
      const hasFood = [...existingPOIs, ...fallbackPOIs].some(poi => 
        poi.category === 'restaurant' || poi.category === 'coffee_shop'
      );
      
      if (!hasFood) {
        const targetDistance = totalDistance * 0.4; // 40% into the route
        const closestPoint = this.findClosestPoint(gpxPoints, targetDistance);
        
        fallbackPOIs.push({
          id: `fallback_critical_food_${Math.round(targetDistance)}`,
          name: `Restaurant (Strategic Stop)`,
          category: 'restaurant',
          lat: closestPoint.lat,
          lon: closestPoint.lon,
          distanceFromStart: targetDistance,
          baseDrivingTime: this.calculateDrivingTime(targetDistance, routeDifficulty),
          confidence: 0.4,
          source: 'strategic'
        });
      }
    }
  }
  
  private static findClosestPoint(
    points: { lat: number; lon: number; distance: number }[],
    targetDistance: number
  ): { lat: number; lon: number; distance: number } {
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
  
  private static calculateDrivingTime(distanceKm: number, difficulty: string): number {
    const baseSpeeds = {
      easy: 60,    // km/h
      intermediate: 45,
      hard: 30
    };
    
    const speed = baseSpeeds[difficulty as keyof typeof baseSpeeds] || baseSpeeds.intermediate;
    return Math.round((distanceKm / speed) * 60); // minutes
  }
  
  private static generateFallbackName(category: string, distanceKm: number): string {
    const names = {
      gas_station: [
        'Gas Station (Strategic Stop)',
        'Fuel Stop (Recommended)',
        'Service Station (Route Point)'
      ],
      restaurant: [
        'Restaurant (Meal Break)',
        'Dining Stop (Recommended)', 
        'Food Services (Route Point)'
      ],
      coffee_shop: [
        'Coffee Shop (Rest Break)',
        'Café Stop (Recommended)',
        'Coffee Break (Route Point)'
      ],
      rest_area: [
        'Rest Area (Break Point)',
        'Service Area (Strategic Stop)',
        'Rest Stop (Recommended)'
      ]
    };
    
    const categoryNames = names[category as keyof typeof names] || ['POI (Strategic Stop)'];
    const randomName = categoryNames[Math.floor(Math.random() * categoryNames.length)];
    
    return `${randomName} - ${distanceKm.toFixed(0)}km`;
  }
}