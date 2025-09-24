// Mapbox Places API service for identifying POIs near waypoints
export interface POIResult {
  id: string;
  name: string;
  category: 'gas_station' | 'restaurant' | 'coffee_shop' | 'rest_area' | 'scenic_point';
  lat: number;
  lon: number;
  address: string;
  distance: number; // meters from waypoint
  confidence: number; // 0-1 relevance score
}

export interface MapboxFeature {
  id?: string;
  text?: string;
  place_name?: string;
  geometry: {
    coordinates: [number, number];
  };
  properties?: {
    category?: string;
    maki?: string;
  };
  place_type?: string[];
  relevance?: number;
}

export interface MapboxResponse {
  features?: MapboxFeature[];
}

export interface MapboxPOIService {
  findPOIsNearWaypoint(lat: number, lon: number, radius?: number): Promise<POIResult[]>;
  categorizeMapboxPOI(mapboxCategory: string, mapboxSubcategory?: string): 'gas_station' | 'restaurant' | 'coffee_shop' | 'rest_area' | 'scenic_point' | null;
}

class MapboxPOIServiceImpl implements MapboxPOIService {
  private readonly accessToken: string;
  private readonly baseUrl = 'https://api.mapbox.com/geocoding/v5/mapbox.places';

  constructor(accessToken: string) {
    this.accessToken = accessToken;
  }

  async findPOIsNearWaypoint(lat: number, lon: number, radius: number = 10000): Promise<POIResult[]> {
    try {
      // Quick validation to avoid unnecessary API calls
      if (!this.accessToken || this.accessToken.length < 10) {
        console.warn('Invalid Mapbox access token - skipping POI detection');
        return [];
      }

      // Check for demo token to avoid 403 errors
      if (this.accessToken === 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw') {
        console.warn('Demo Mapbox token detected - skipping API calls to avoid 403 errors');
        return [];
      }

      // Enhanced search with multiple strategies for better coverage
      const searchStrategies = [
        // Strategy 1: Specific POI types (reduced for faster response)
        {
          types: ['poi.fuel', 'poi.restaurant', 'poi.cafe'],
          limit: 15
        },
        // Strategy 2: Broader place categories 
        {
          types: ['poi'],
          limit: 25,
          categories: 'gas_station,restaurant,cafe'
        }
      ];

      const allPOIs: POIResult[] = [];
      const timeout = 5000; // Reduced to 5 second timeout to prevent hanging

      // Execute search strategies with aggressive timeout
      for (const strategy of searchStrategies) {
        if (strategy.types) {
          // Type-based search with timeout
          for (const type of strategy.types) {
            try {
              const pois = await Promise.race([
                this.searchByType(lat, lon, radius, type, strategy.limit || 10, strategy.categories),
                new Promise<POIResult[]>((_, reject) => 
                  setTimeout(() => reject(new Error('Request timeout - preventing hang')), timeout)
                )
              ]);
              allPOIs.push(...pois);
            } catch (error) {
              console.warn(`POI search failed for ${type}:`, error);
              // Continue with other searches even if one fails
              break; // Break out of inner loop to move to next strategy faster
            }
          }
        }
      }

      // Remove duplicates and sort by distance
      const uniquePOIs = this.removeDuplicates(allPOIs);
      const sortedPOIs = uniquePOIs.sort((a, b) => a.distance - b.distance);
      
      console.log(`Found ${sortedPOIs.length} unique POIs near waypoint (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
      return sortedPOIs.slice(0, 20); // Limit to top 20 POIs for performance

    } catch (error) {
      console.error('Error fetching POIs from Mapbox:', error);
      return [];
    }
  }

  private async searchByType(
    lat: number, 
    lon: number, 
    radius: number, 
    type: string, 
    limit: number = 10,
    categories?: string
  ): Promise<POIResult[]> {
    let url = `${this.baseUrl}/${lon},${lat}.json?` +
      `access_token=${this.accessToken}&` +
      `types=${type}&` +
      `proximity=${lon},${lat}&` +
      `bbox=${this.getBoundingBox(lat, lon, radius)}&` +
      `limit=${limit}`;
    
    if (categories) {
      url += `&category=${categories}`;
    }

    // Add AbortController for request timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json'
        }
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        console.warn(`Mapbox API error for ${type}:`, response.status);
        return [];
      }

      const data: MapboxResponse = await response.json();
      
      if (data.features) {
        return data.features
          .map((feature: MapboxFeature) => this.mapboxFeatureToPOI(feature, lat, lon))
          .filter((poi: POIResult | null) => poi !== null) as POIResult[];
      }
      
      return [];
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        console.warn(`Request aborted for ${type} - preventing hang`);
      } else {
        console.warn(`Fetch error for ${type}:`, error);
      }
      return [];
    }
  }
  
  private async searchByText(
    lat: number, 
    lon: number, 
    radius: number, 
    searchTerm: string, 
    limit: number = 10
  ): Promise<POIResult[]> {
    const encodedTerm = encodeURIComponent(searchTerm);
    const url = `${this.baseUrl}/${encodedTerm}.json?` +
      `access_token=${this.accessToken}&` +
      `proximity=${lon},${lat}&` +
      `bbox=${this.getBoundingBox(lat, lon, radius)}&` +
      `limit=${limit}&` +
      `types=poi`;

    // Add AbortController for request timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json'
        }
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        console.warn(`Mapbox API error for search term '${searchTerm}':`, response.status);
        return [];
      }

      const data: MapboxResponse = await response.json();
      
      if (data.features) {
        return data.features
          .map((feature: MapboxFeature) => this.mapboxFeatureToPOI(feature, lat, lon))
          .filter((poi: POIResult | null) => poi !== null) as POIResult[];
      }
      
      return [];
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        console.warn(`Request aborted for search term '${searchTerm}' - preventing hang`);
      } else {
        console.warn(`Fetch error for search term '${searchTerm}':`, error);
      }
      return [];
    }
  }
  
  categorizeMapboxPOI(mapboxCategory: string, mapboxSubcategory?: string): 'gas_station' | 'restaurant' | 'coffee_shop' | 'rest_area' | 'scenic_point' | null {
    const category = mapboxCategory.toLowerCase();
    const subcategory = mapboxSubcategory?.toLowerCase() || '';

    // Enhanced categorization with more terms and brand names
    // Gas stations
    if (category.includes('fuel') || 
        category.includes('gas') || 
        category.includes('petrol') ||
        category.includes('shell') ||
        category.includes('exxon') ||
        category.includes('bp') ||
        category.includes('chevron') ||
        category.includes('mobil') ||
        subcategory.includes('gas_station') ||
        subcategory.includes('petrol') ||
        subcategory.includes('fuel')) {
      return 'gas_station';
    }

    // Coffee shops
    if (category.includes('cafe') || 
        category.includes('coffee') ||
        category.includes('starbucks') ||
        category.includes('dunkin') ||
        category.includes('tim hortons') ||
        subcategory.includes('coffee') ||
        subcategory.includes('cafe')) {
      return 'coffee_shop';
    }

    // Restaurants (including fast food)
    if (category.includes('restaurant') || 
        category.includes('food') ||
        category.includes('fast_food') ||
        category.includes('mcdonald') ||
        category.includes('burger') ||
        category.includes('pizza') ||
        category.includes('subway') ||
        category.includes('kfc') ||
        category.includes('taco bell') ||
        subcategory.includes('restaurant') ||
        subcategory.includes('fast_food') ||
        subcategory.includes('food')) {
      return 'restaurant';
    }

    // Rest areas and lodging
    if (category.includes('rest') || 
        category.includes('hotel') ||
        category.includes('motel') ||
        category.includes('lodging') ||
        category.includes('inn') ||
        subcategory.includes('rest_area') ||
        subcategory.includes('service_area') ||
        subcategory.includes('hotel') ||
        subcategory.includes('lodging')) {
      return 'rest_area';
    }

    // Scenic points
    if (category.includes('landmark') || 
        category.includes('attraction') ||
        category.includes('viewpoint') ||
        category.includes('park') ||
        category.includes('museum') ||
        category.includes('monument') ||
        subcategory.includes('tourist_attraction') ||
        subcategory.includes('viewpoint') ||
        subcategory.includes('landmark')) {
      return 'scenic_point';
    }

    return null;
  }

  private mapboxFeatureToPOI(feature: MapboxFeature, waypointLat: number, waypointLon: number): POIResult | null {
    const [lon, lat] = feature.geometry.coordinates;
    const category = this.categorizeMapboxPOI(
      feature.properties?.category || '',
      feature.properties?.maki || feature.place_type?.[0] || ''
    );

    if (!category) return null;

    const distance = this.calculateDistance(waypointLat, waypointLon, lat, lon);
    
    return {
      id: feature.id || `poi_${Date.now()}_${Math.random()}`,
      name: feature.text || feature.place_name || 'Unknown POI',
      category,
      lat,
      lon,
      address: feature.place_name || '',
      distance: Math.round(distance),
      confidence: feature.relevance || 0.5
    };
  }

  private getBoundingBox(lat: number, lon: number, radiusMeters: number): string {
    // Convert radius to degrees (approximate)
    const radiusDegrees = radiusMeters / 111320; // meters per degree at equator
    
    const minLon = lon - radiusDegrees;
    const minLat = lat - radiusDegrees;
    const maxLon = lon + radiusDegrees;
    const maxLat = lat + radiusDegrees;
    
    return `${minLon},${minLat},${maxLon},${maxLat}`;
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  private removeDuplicates(pois: POIResult[]): POIResult[] {
    const seen = new Set<string>();
    return pois.filter(poi => {
      const key = `${poi.name}_${Math.round(poi.lat * 1000)}_${Math.round(poi.lon * 1000)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}

// Export singleton instance
let mapboxService: MapboxPOIService | null = null;

export const getMapboxPOIService = (accessToken?: string): MapboxPOIService => {
  if (!mapboxService) {
    const token = accessToken || import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
    if (!token) {
      throw new Error('Mapbox access token is required. Set VITE_MAPBOX_ACCESS_TOKEN in your environment variables.');
    }
    mapboxService = new MapboxPOIServiceImpl(token);
  }
  return mapboxService;
};