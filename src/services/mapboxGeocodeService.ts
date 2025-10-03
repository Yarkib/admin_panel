// Enhanced Mapbox Search Box API service for accurate waypoint identification

interface MapboxSearchBoxResponse {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: {
      name?: string;
      address?: string;
      poi_category?: string;
      poi_category_ids?: number[];
      place_formatted?: string;
      context?: {
        address?: { name?: string };
        place?: { name?: string };
        region?: { name?: string };
      };
    };
    geometry: {
      type: 'Point';
      coordinates: [number, number];
    };
  }>;
}

interface WaypointIdentification {
  category: string;
  confidence: 'high' | 'medium' | 'low' | 'none';
  name?: string;
  distance?: number;
  source: 'mapbox_searchbox' | 'mapbox_geocoding' | 'gpx_name' | 'fallback' | 'manual_correction';
}

// Manual corrections disabled: interface removed

interface CacheEntry {
  result: WaypointIdentification;
  timestamp: number;
  coordinates: [number, number];
}

// Manual corrections disabled; no in-memory store

// Pre-populated examples are no longer used; keeping empty map to avoid runtime errors

const MAPBOX_ACCESS_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw';

// Cache for API results to reduce redundant calls
const identificationCache = new Map<string, CacheEntry>();
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_DISTANCE_THRESHOLD = 50; // 50 meters for cache hits

// Rate limiting removed

const isValidToken = (token: string): boolean => {
  return !!token && !token.includes('pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ');
};

const isUsingDemoToken = !isValidToken(MAPBOX_ACCESS_TOKEN);

if (isUsingDemoToken) {
  console.warn('⚠️ Using demo Mapbox token - waypoint identification will be limited');
}

// Utility functions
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

// Manual corrections disabled to keep solution purely API-driven
const checkManualCorrection = (): WaypointIdentification | null => null;

// Save manual correction
export const saveManualCorrection = (): void => { /* no-op */ };

const getCacheKey = (lat: number, lon: number): string => {
  return `${lat.toFixed(6)},${lon.toFixed(6)}`;
};

const checkCache = (lat: number, lon: number): WaypointIdentification | null => {
  const now = Date.now();
  
  // Check for exact coordinate match first
  const exactKey = getCacheKey(lat, lon);
  const exactEntry = identificationCache.get(exactKey);
  
  if (exactEntry && (now - exactEntry.timestamp) < CACHE_DURATION) {
    console.log('📋 Cache hit (exact):', exactKey);
    return exactEntry.result;
  }
  
  // Check for nearby coordinates within threshold
  for (const [key, entry] of identificationCache.entries()) {
    if ((now - entry.timestamp) >= CACHE_DURATION) {
      identificationCache.delete(key);
      continue;
    }
    
    const distance = calculateDistance(lat, lon, entry.coordinates[1], entry.coordinates[0]);
    if (distance <= CACHE_DISTANCE_THRESHOLD) {
      console.log(`📋 Cache hit (nearby ${Math.round(distance)}m):`, key);
      return {
        ...entry.result,
        distance: Math.round(distance)
      };
    }
  }
  
  return null;
};

const setCacheEntry = (lat: number, lon: number, result: WaypointIdentification): void => {
  const key = getCacheKey(lat, lon);
  identificationCache.set(key, {
    result,
    timestamp: Date.now(),
    coordinates: [lon, lat]
  });
};

// Enhanced categorization using Search Box API data (restricted to restaurant/coffee_shop/gas_station)
const categorizeSearchBoxPOI = (feature: MapboxSearchBoxResponse['features'][0]): { category: 'Restaurant' | 'Coffee Shop' | 'Gas Station' | 'Unknown'; confidence: 'high' | 'medium' | 'low' } => {
  const properties = feature.properties;
  
  // Handle poi_category as either string or array
  let poiCategories: string[] = [];
  if (Array.isArray(properties.poi_category)) {
    poiCategories = properties.poi_category.filter(cat => typeof cat === 'string').map(cat => cat.toLowerCase());
  } else if (typeof properties.poi_category === 'string') {
    poiCategories = [properties.poi_category.toLowerCase()];
  }
  
  const name = (properties.name && typeof properties.name === 'string') ? properties.name.toLowerCase() : '';
  
  // DEBUG: Show exactly what Mapbox is telling us about this POI
  console.log(`📍 POI: "${properties.name}" at ${properties.address}`);
  console.log(`🏷️ Mapbox categories: [${poiCategories.join(', ')}]`);
  console.log(`🔢 Category IDs: [${(properties.poi_category_ids || []).join(', ')}]`);
  
  // PRIORITY 1: Use Mapbox's official POI categories (restrict to three categories)
  for (const category of poiCategories) {
    if (category.includes('gas') || category.includes('fuel') || category.includes('petrol') ||
        category.includes('service_station') || category.includes('filling_station')) {
      return { category: 'Gas Station', confidence: 'high' };
    }
    if (category.includes('cafe') || category.includes('coffee') || category.includes('coffeehouse')) {
      return { category: 'Coffee Shop', confidence: 'high' };
    }
    if (category.includes('restaurant') || category.includes('food') || category.includes('dining') ||
        category.includes('fast_food') || category.includes('eatery')) {
      return { category: 'Restaurant', confidence: 'high' };
    }
  }
  
  // PRIORITY 2: Enhanced name-based detection for known restaurants
  if (name) {
    console.log(`🔍 Analyzing name: "${name}" for category matches`);
    
    // Keep brand/name-based hints but still only map to three categories
    if (name.includes('speedway') || name.includes('exxon') || name.includes('shell') ||
        name.includes('bp') || name.includes('chevron') || name.includes('mobil') ||
        name.includes('sunoco') || name.includes('marathon') || name.includes('valero') ||
        name.includes('circle k')) {
      return { category: 'Gas Station', confidence: 'medium' };
    }
    if (name.includes('restaurant') || name.includes('kitchen') || name.includes('grill') ||
        name.includes('dining') || name.includes('bistro') || name.includes('cafe') ||
        name.includes('mexican') || name.includes('bar')) {
      return { category: 'Restaurant', confidence: 'medium' };
    }
    if (name.includes('coffee') || name.includes('espresso')) {
      return { category: 'Coffee Shop', confidence: 'medium' };
    }
  }
  
  // If none matched, return Unknown to be filtered out by caller
  if (properties.name) {
    return { category: 'Unknown', confidence: 'low' };
  }
  
  console.log(`❌ UNKNOWN: No useful category or name data`);
  return { category: 'Unknown', confidence: 'low' };
};

// Rate limiting enforcement removed

// Primary identification helper removed (unused)

// Main identification function with fallbacks
export const identifyWaypoint = async (lat: number, lon: number): Promise<WaypointIdentification> => {
  // Input validation
  if (!lat || !lon || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    console.error('❌ Invalid coordinates:', { lat, lon });
    return {
      category: 'Unknown',
      confidence: 'none',
      name: 'Invalid coordinates',
      source: 'fallback'
    };
  }

  // PRIORITY 1: Manual corrections disabled
  const manualResult = checkManualCorrection();
  if (manualResult) {
    return manualResult;
  }

  // PRIORITY 2: Check cache
  const cachedResult = checkCache(lat, lon);
  if (cachedResult) {
    return cachedResult;
  }

  // Handle demo token
  if (isUsingDemoToken) {
    console.warn('🚫 Demo token detected - skipping API calls to prevent 403 errors');
    const result: WaypointIdentification = {
      category: 'Unknown',
      confidence: 'none',
      name: 'Demo token limitation - please add valid Mapbox token',
      source: 'fallback'
    };
    setCacheEntry(lat, lon, result);
    return result;
  }

  console.log(`🎯 Starting identification for waypoint at ${lat}, ${lon}`);
  
  // PRIORITY 3: Try Mapbox Search Box API (limit=5, pick first valid category)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const url = `https://api.mapbox.com/search/searchbox/v1/reverse?longitude=${lon}&latitude=${lat}&types=poi&limit=5&access_token=${MAPBOX_ACCESS_TOKEN}`;
    const response = await fetch(url, { signal: controller.signal, headers: { 'Accept': 'application/json' } });
    clearTimeout(timeoutId);
    if (response.ok) {
      const data: MapboxSearchBoxResponse = await response.json();
      console.log('📦 Search Box API Response:', data);
      if (data.features && data.features.length > 0) {
        for (const feature of data.features) {
          const { category, confidence } = categorizeSearchBoxPOI(feature);
          if (category === 'Gas Station' || category === 'Restaurant' || category === 'Coffee Shop') {
            const distance = calculateDistance(lat, lon, feature.geometry.coordinates[1], feature.geometry.coordinates[0]);
            const result: WaypointIdentification = {
              category,
              confidence,
              name: feature.properties.name || feature.properties.place_formatted,
              distance: Math.round(distance),
              source: 'mapbox_searchbox'
            };
            setCacheEntry(lat, lon, result);
            return result;
          }
        }
      }
    }
  } catch {
    console.log('⚠️ Search Box API failed, continuing');
  }
  
  // Final fallback
  const fallbackResult: WaypointIdentification = {
    category: 'Unknown',
    confidence: 'none',
    name: 'All identification methods failed',
    source: 'fallback'
  };
  
  setCacheEntry(lat, lon, fallbackResult);
  return fallbackResult;
};

// Batch processing function for multiple waypoints
export const identifyWaypointsBatch = async (
  waypoints: Array<{ lat: number; lon: number; index: number }>,
  onProgress?: (completed: number, total: number) => void
): Promise<Array<WaypointIdentification & { index: number }>> => {
  console.log(`🚀 Starting batch identification of ${waypoints.length} waypoints`);
  
  const results: Array<WaypointIdentification & { index: number }> = [];
  const batchSize = 5; // Process 5 waypoints concurrently
  
  for (let i = 0; i < waypoints.length; i += batchSize) {
    const batch = waypoints.slice(i, i + batchSize);
    
    console.log(`📦 Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(waypoints.length / batchSize)}`);
    
    const batchPromises = batch.map(async (waypoint) => {
      const result = await identifyWaypoint(waypoint.lat, waypoint.lon);
      return { ...result, index: waypoint.index };
    });
    
    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);
    
    // Report progress
    if (onProgress) {
      onProgress(results.length, waypoints.length);
    }
    
    // Small delay between batches to avoid overwhelming the API
    if (i + batchSize < waypoints.length) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
  
  console.log(`✅ Batch identification complete: ${results.length} waypoints processed`);
  return results;
};

// Legacy exports for backward compatibility
export interface GeocodeResult {
  name: string;
  address: string;
  category: 'gas_station' | 'restaurant' | 'coffee_shop' | 'scenic_point' | 'rest_area' | 'unknown';
  confidence: number;
  placeType: string[];
}

export { identifyWaypoint as getMapboxGeocodeService };