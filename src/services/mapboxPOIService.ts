// Mapbox Search Box API service for identifying exact POI at waypoints
export interface POIResult {
  id: string;
  name: string;
  category: 'restaurant' | 'coffee_shop' | 'gas_station'; // No 'unknown'
  lat: number;
  lon: number;
  address: string;
  distance: number; // Always 0 for exact match
  confidence: number; // Fixed at 1.0 since Search Box has no relevance score
}

export interface MapboxFeature {
  type?: 'Feature';
  properties?: {
    mapbox_id?: string;
    name?: string;
    full_address?: string;
    poi_category?: string[]; // Array of categories
    poi_category_ids?: string[]; // Canonical category IDs
  };
  geometry: {
    coordinates: [number, number];
  };
}

export interface MapboxResponse {
  type?: 'FeatureCollection';
  features?: MapboxFeature[];
  attribution?: string;
}

export interface MapboxPOIService {
  identifyPOIAtWaypoint(lat: number, lon: number): Promise<POIResult | null>;
  categorizeMapboxPOI(poiCategories: string, poiCategoryIds: string): 'restaurant' | 'coffee_shop' | 'gas_station' | null;
}

class MapboxPOIServiceImpl implements MapboxPOIService {
  private readonly accessToken: string;
  private readonly baseUrl = 'https://api.mapbox.com/search/searchbox/v1/reverse';

  constructor(accessToken: string) {
    this.accessToken = accessToken;
  }

  async identifyPOIAtWaypoint(lat: number, lon: number): Promise<POIResult | null> {
    try {
      // Quick validation to avoid unnecessary API calls
      if (!this.accessToken || this.accessToken.length < 10) {
        console.warn('Invalid Mapbox access token - skipping POI identification');
        return null;
      }

      // Check for demo token to avoid 403 errors
      if (this.accessToken === 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw') {
        console.warn('Demo Mapbox token detected - skipping API calls to avoid 403 errors');
        return null;
      }

      // Perform reverse lookup with limit=5 for multiple candidates
      const pois = await this.reverseGeocode(lat, lon);
      
      if (pois.length === 0) {
        console.log(`No POI found at exact waypoint (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
        return null;
      }

      // Pick the first POI with a valid category (not null)
      const bestPOI = pois.find(poi => poi.category !== null);

      if (!bestPOI) {
        console.log(`No valid POI (restaurant, coffee_shop, gas_station) found at waypoint (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
        return null;
      }

      console.log(`Identified POI at exact waypoint (${lat.toFixed(4)}, ${lon.toFixed(4)}): ${bestPOI.name} (${bestPOI.category})`);
      return bestPOI;

    } catch (error) {
      console.error('Error identifying POI from Mapbox:', error);
      return null;
    }
  }

  private async reverseGeocode(lat: number, lon: number): Promise<POIResult[]> {
    const url = `${this.baseUrl}?longitude=${lon}&latitude=${lat}&types=poi&limit=1&access_token=${this.accessToken}`;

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
        console.warn(`Mapbox API error for reverse geocoding:`, response.status);
        return [];
      }

      const data: MapboxResponse = await response.json();
      
      if (data.features) {
        return data.features
          .map((feature: MapboxFeature) => this.mapboxFeatureToPOI(feature))
          .filter((poi: POIResult | null) => poi !== null) as POIResult[];
      }
      
      return [];
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        console.warn('Reverse geocoding request aborted - preventing hang');
      } else {
        console.warn('Fetch error for reverse geocoding:', error);
      }
      return [];
    }
  }
  
  categorizeMapboxPOI(poiCategories: string, poiCategoryIds: string): 'restaurant' | 'coffee_shop' | 'gas_station' | null {
    const categories = poiCategories.toLowerCase() + ',' + poiCategoryIds.toLowerCase();

    // Debug logging to inspect raw categories
    console.debug(`Categorizing POI: categories=${categories}`);

    // Gas stations: Direct matches from API terms, no assumptions
    if (categories.includes('gas_station') || 
        categories.includes('fuel') || 
        categories.includes('petrol')) {
      return 'gas_station';
    }

    // Coffee shops: Direct matches from API terms
    if (categories.includes('cafe') || 
        categories.includes('coffee')) {
      return 'coffee_shop';
    }

    // Restaurants: Direct matches from API terms
    if (categories.includes('restaurant') || 
        categories.includes('food') || 
        categories.includes('fast_food') ||
        categories.includes('food_and_drink')) {
      return 'restaurant';
    }

    return null; // No 'unknown' category
  }

  private mapboxFeatureToPOI(feature: MapboxFeature): POIResult | null {
    if (!feature.properties || !feature.properties.name) {
      console.debug('Skipping feature: missing properties or name');
      return null;
    }

    const [lon, lat] = feature.geometry.coordinates;
    const poiCategories = feature.properties.poi_category?.join(',') || '';
    const poiCategoryIds = feature.properties.poi_category_ids?.join(',') || '';
    const category = this.categorizeMapboxPOI(poiCategories, poiCategoryIds);

    // Only return features with valid categories
    if (!category) {
      console.debug(`Skipping feature: no valid category for ${feature.properties.name}`);
      return null;
    }

    // Debug logging to inspect raw feature data
    console.debug('Mapbox Feature:', JSON.stringify(feature, null, 2));

    return {
      id: feature.properties.mapbox_id || `poi_${Date.now()}_${Math.random()}`,
      name: feature.properties.name || 'Unknown POI',
      category,
      lat,
      lon,
      address: feature.properties.full_address || '',
      distance: 0, // Exact match, no distance calculation needed
      confidence: 1.0 // No relevance score in Search Box; assume full confidence
    };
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