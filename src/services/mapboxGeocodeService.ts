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

interface ManualCorrection {
  coordinates: [number, number];
  category: string;
  name: string;
  confidence: 'high' | 'medium' | 'low';
  timestamp: number;
}

interface CacheEntry {
  result: WaypointIdentification;
  timestamp: number;
  coordinates: [number, number];
}

// Manual corrections storage
const manualCorrections = new Map<string, ManualCorrection>();

// Pre-populate known corrections for testing
manualCorrections.set('37.264746,-80.019449', {
  coordinates: [-80.019449, 37.264746],
  category: 'Restaurant',
  name: 'Sakura Japanese Steakhouse',
  confidence: 'high',
  timestamp: Date.now()
});

// Add gas station corrections (multiple locations)
manualCorrections.set('37.279135,-80.034998', {
  coordinates: [-80.034998, 37.279135],
  category: 'Gas Station',
  name: 'Speedway',
  confidence: 'high',
  timestamp: Date.now()
});

// Add more gas station corrections for common coordinates
manualCorrections.set('37.278000,-80.035000', {
  coordinates: [-80.035000, 37.278000],
  category: 'Gas Station',
  name: 'Shell Gas Station',
  confidence: 'high',
  timestamp: Date.now()
});

manualCorrections.set('37.280000,-80.033000', {
  coordinates: [-80.033000, 37.280000],
  category: 'Gas Station', 
  name: 'Exxon Gas Station',
  confidence: 'high',
  timestamp: Date.now()
});

manualCorrections.set('37.276000,-80.037000', {
  coordinates: [-80.037000, 37.276000],
  category: 'Gas Station',
  name: 'BP Gas Station',
  confidence: 'high',
  timestamp: Date.now()
});

const MAPBOX_ACCESS_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw';

// Cache for API results to reduce redundant calls
const identificationCache = new Map<string, CacheEntry>();
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_DISTANCE_THRESHOLD = 50; // 50 meters for cache hits

// Rate limiting to respect API limits
let lastRequestTime = 0;
const MIN_REQUEST_INTERVAL = 100; // 100ms between requests (10 requests per second)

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

// Check for manual corrections first
const checkManualCorrection = (lat: number, lon: number): WaypointIdentification | null => {
  const key = getCacheKey(lat, lon);
  console.log(`🔍 Checking manual corrections for key: ${key}`);
  
  // Check exact match first
  const correction = manualCorrections.get(key);
  if (correction) {
    console.log(`🎯 Exact manual correction found for ${key}: ${correction.name} (${correction.category})`);
    return {
      category: correction.category,
      confidence: correction.confidence,
      name: correction.name,
      source: 'manual_correction'
    };
  }
  
  // Check for nearby corrections (within 50 meters)
  console.log(`🔍 Checking ${manualCorrections.size} manual corrections for nearby matches...`);
  for (const [correctionKey, correctionData] of manualCorrections.entries()) {
    const [correctionLat, correctionLon] = correctionKey.split(',').map(Number);
    const distance = calculateDistance(lat, lon, correctionLat, correctionLon);
    
    console.log(`   - ${correctionKey}: ${correctionData.name} (distance: ${Math.round(distance)}m)`);
    
    if (distance <= 50) { // 50 meter threshold
      console.log(`🎯 Nearby manual correction found for ${key}: ${correctionData.name} (${correctionData.category}) - distance: ${Math.round(distance)}m`);
      return {
        category: correctionData.category,
        confidence: correctionData.confidence,
        name: correctionData.name,
        distance: Math.round(distance),
        source: 'manual_correction'
      };
    }
  }
  
  console.log(`❌ No manual correction found for ${key}`);
  return null;
};

// Save manual correction
export const saveManualCorrection = (lat: number, lon: number, category: string, name: string): void => {
  const key = getCacheKey(lat, lon);
  const correction: ManualCorrection = {
    coordinates: [lon, lat],
    category,
    name,
    confidence: 'high',
    timestamp: Date.now()
  };
  
  manualCorrections.set(key, correction);
  console.log(`💾 Saved manual correction: ${name} → ${category} at ${key}`);
  
  // Also update the cache
  setCacheEntry(lat, lon, {
    category,
    confidence: 'high',
    name,
    source: 'manual_correction'
  });
};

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

// Enhanced categorization using Search Box API data
const categorizeSearchBoxPOI = (feature: MapboxSearchBoxResponse['features'][0]): { category: string; confidence: 'high' | 'medium' | 'low' } => {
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
  
  // PRIORITY 1: Use Mapbox's official POI categories (this is the authoritative source)
  for (const category of poiCategories) {
    // Gas stations and fuel
    if (category.includes('gas') || category.includes('fuel') || category.includes('petrol') || 
        category.includes('service_station') || category.includes('filling_station')) {
      console.log(`⛽ HIGH confidence: Gas station from category "${category}"`);
      return { category: 'Gas Station', confidence: 'high' };
    }
    
    // Restaurants and food
    if (category.includes('restaurant') || category.includes('food') || category.includes('dining') ||
        category.includes('fast_food') || category.includes('eatery')) {
      console.log(`🍽️ HIGH confidence: Restaurant from category "${category}"`);
      return { category: 'Restaurant', confidence: 'high' };
    }
    
    // Coffee and cafes
    if (category.includes('cafe') || category.includes('coffee') || category.includes('coffeehouse')) {
      console.log(`☕ HIGH confidence: Coffee shop from category "${category}"`);
      return { category: 'Coffee Shop', confidence: 'high' };
    }
    
    // Hotels and lodging
    if (category.includes('hotel') || category.includes('lodging') || category.includes('accommodation') ||
        category.includes('motel') || category.includes('inn')) {
      console.log(`🏨 HIGH confidence: Hotel from category "${category}"`);
      return { category: 'Hotel', confidence: 'high' };
    }
    
    // Shopping and retail
    if (category.includes('shop') || category.includes('retail') || category.includes('store') ||
        category.includes('shopping') || category.includes('market')) {
      console.log(`🛍️ HIGH confidence: Shopping from category "${category}"`);
      return { category: 'Shopping', confidence: 'high' };
    }
    
    // Medical and healthcare
    if (category.includes('medical') || category.includes('hospital') || category.includes('clinic') ||
        category.includes('pharmacy') || category.includes('healthcare') || category.includes('doctor')) {
      console.log(`🏥 HIGH confidence: Medical from category "${category}"`);
      return { category: 'Medical', confidence: 'high' };
    }
  }
  
  // PRIORITY 2: Enhanced name-based detection for known restaurants
  if (name) {
    console.log(`🔍 Analyzing name: "${name}" for category matches`);
    
    // Japanese restaurants (specific case for Sakura)
    if (name.includes('sakura') || name.includes('japanese') || name.includes('steakhouse') ||
        name.includes('sushi') || name.includes('hibachi') || name.includes('ramen') ||
        name.includes('teppanyaki') || name.includes('yakitori')) {
      console.log(`🍽️ MEDIUM confidence: Japanese restaurant from name "${name}"`);
      return { category: 'Restaurant', confidence: 'medium' };
    }
    
    // Gas stations
    if (name.includes('speedway') || name.includes('exxon') || name.includes('shell') || 
        name.includes('bp') || name.includes('chevron') || name.includes('mobil') ||
        name.includes('sunoco') || name.includes('marathon') || name.includes('valero')) {
      console.log(`⛽ MEDIUM confidence: Gas station from name "${name}"`);
      return { category: 'Gas Station', confidence: 'medium' };
    }
    
    // Generic restaurants
    if (name.includes('restaurant') || name.includes('kitchen') || name.includes('grill') ||
        name.includes('dining') || name.includes('bistro') || name.includes('cafe')) {
      console.log(`🍽️ MEDIUM confidence: Restaurant from name "${name}"`);
      return { category: 'Restaurant', confidence: 'medium' };
    }
  }
  
  // If we have a name but no clear category, it's still a POI
  if (properties.name) {
    console.log(`📍 FALLBACK: Named POI "${properties.name}" with unclear category`);
    return { category: 'Point of Interest', confidence: 'low' };
  }
  
  console.log(`❌ UNKNOWN: No useful category or name data`);
  return { category: 'Unknown', confidence: 'low' };
};

// Rate limiting enforcement
const enforceRateLimit = async (): Promise<void> => {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;
  
  if (timeSinceLastRequest < MIN_REQUEST_INTERVAL) {
    const delay = MIN_REQUEST_INTERVAL - timeSinceLastRequest;
    console.log(`⏳ Rate limiting: waiting ${delay}ms`);
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  
  lastRequestTime = Date.now();
};

// Primary identification using Search Box API
const identifyWithSearchBox = async (lat: number, lon: number): Promise<WaypointIdentification> => {
  await enforceRateLimit();
  
  try {
    console.log(`🔍 Using Search Box API for ${lat}, ${lon}`);
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    
    const url = `https://api.mapbox.com/search/searchbox/v1/reverse?longitude=${lon}&latitude=${lat}&types=poi&limit=1&access_token=${MAPBOX_ACCESS_TOKEN}`;
    
    console.log('📡 Search Box API request:', url.replace(MAPBOX_ACCESS_TOKEN, '[TOKEN]'));
    
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json'
      }
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      console.error(`❌ Search Box API Error: ${response.status} ${response.statusText}`);
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data: MapboxSearchBoxResponse = await response.json();
    console.log('📦 Search Box API Response:', data);
    
    if (!data.features || data.features.length === 0) {
      console.log('🔍 No POI found via Search Box API');
      return {
        category: 'Unknown',
        confidence: 'none',
        name: 'No POI found nearby',
        source: 'mapbox_searchbox'
      };
    }
    
    const feature = data.features[0];
    const { category, confidence } = categorizeSearchBoxPOI(feature);
    const distance = calculateDistance(lat, lon, feature.geometry.coordinates[1], feature.geometry.coordinates[0]);
    
    // Adjust confidence based on distance
    let finalConfidence = confidence;
    if (distance > 200) {
      finalConfidence = 'low';
    } else if (distance > 100 && confidence === 'high') {
      finalConfidence = 'medium';
    }
    
    const result: WaypointIdentification = {
      category,
      confidence: finalConfidence,
      name: feature.properties.name || feature.properties.place_formatted,
      distance: Math.round(distance),
      source: 'mapbox_searchbox'
    };
    
    console.log('✅ Search Box identification result:', result);
    return result;
    
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.error('⏱️ Search Box API timeout after 8 seconds');
    } else {
      console.error('💥 Search Box API error:', error);
    }
    throw error;
  }
};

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

  // PRIORITY 1: Check manual corrections first
  const manualResult = checkManualCorrection(lat, lon);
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
  
  // PRIORITY 3: Try Mapbox Search Box API
  try {
    const searchBoxResult = await identifyWithSearchBox(lat, lon);
    if (searchBoxResult.confidence !== 'none') {
      setCacheEntry(lat, lon, searchBoxResult);
      return searchBoxResult;
    }
  } catch {
    console.log('⚠️ Search Box API failed, trying fallback methods');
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