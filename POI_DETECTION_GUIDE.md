# 🗺️ Automatic POI Detection with Mapbox

Your waypoint system now includes **intelligent POI (Point of Interest) detection** using Mapbox's Places API. The system automatically identifies restaurants, gas stations, coffee shops, and other useful stops near your route waypoints.

## 🚀 **How It Works**

1. **Route Processing**: When you upload a GPX file, the system generates navigation waypoints every 5 miles
2. **POI Search**: For each waypoint, it searches a 2km radius for relevant points of interest
3. **Categorization**: Automatically categorizes POIs into:
   - 🏪 **Gas Stations** (`gas_station`)
   - 🍽️ **Restaurants** (`restaurant`) 
   - ☕ **Coffee Shops** (`coffee_shop`)
   - 🛌 **Rest Areas** (`rest_area`)
   - 🏔️ **Scenic Points** (`scenic_point`)

4. **Smart Mapping**: Calculates driving time and distance from route start to each POI

## ⚙️ **Setup Requirements**

### 1. Get Mapbox Access Token
1. Go to [mapbox.com](https://www.mapbox.com)
2. Create a free account (100,000 requests/month free tier)
3. Generate an access token with these scopes:
   - `styles:read`
   - `fonts:read` 
   - `datasets:read`

### 2. Configure Environment Variable
Add your token to `.env` file:
```bash
VITE_MAPBOX_ACCESS_TOKEN=pk.eyJ1IjoieW91ci11c2VybmFtZSIsImEiOiJjbGV...
```

### 3. Enable POI Detection
The system will automatically detect POIs when:
- ✅ Mapbox token is configured
- ✅ GPX file contains valid waypoints
- ✅ Internet connection is available

## 🎯 **Features**

### **Automatic Detection**
- Searches 2km radius around each navigation waypoint
- Removes duplicates automatically
- Sorts POIs by distance from route start
- Calculates accurate driving times

### **Smart Categorization**
The system intelligently categorizes Mapbox POIs:

```typescript
// Gas Stations
"fuel", "gas", "petrol" → gas_station

// Coffee Shops  
"cafe", "coffee" → coffee_shop

// Restaurants
"restaurant", "food", "fast_food" → restaurant

// Rest Areas
"rest", "service_area" → rest_area

// Scenic Points
"landmark", "attraction", "viewpoint" → scenic_point
```

### **Visual Display**
- 🤖 **Auto-detected POI section** in the admin panel
- **Category badges** for easy identification
- **Distance indicators** from nearest waypoint
- **Driving time calculations** from route start

## 📊 **API Integration**

### Enhanced GPX Parser
```typescript
// With POI detection (requires Mapbox token)
const gpxStats = await GPXParser.parseGPXWithWaypoints(
  gpxText, 
  'intermediate',
  mapboxToken  // Optional - enables POI detection
);

// Access detected POIs
console.log(`Found ${gpxStats.detectedPOIs?.length || 0} POIs`);
```

### POI Data Structure
```typescript
interface DetectedPOI {
  id: string;
  name: string;                    // "Shell Gas Station"
  category: 'gas_station' | ...;   // Categorized type
  lat: number;                     // GPS coordinates
  lon: number;
  address: string;                 // Full address
  distanceFromStart: number;       // km from route start
  baseDrivingTime: number;         // minutes to reach from start
  nearestWaypointSequence: number; // which waypoint it's near
  distanceFromWaypoint: number;    // meters from waypoint
  confidence: number;              // 0-1 relevance score
}
```

## 🔧 **Technical Details**

### **API Endpoints Used**
- **Mapbox Places API**: `https://api.mapbox.com/geocoding/v5/mapbox.places`
- **Search Types**: `poi.fuel`, `poi.restaurant`, `poi.cafe`, `poi.rest_area`, `poi.landmark`
- **Rate Limits**: 100,000 requests/month (free tier)

### **Performance Optimizations**
- ⚡ **Parallel requests** for different POI types
- 🎯 **Bounding box filtering** to limit search area
- 🔄 **Duplicate removal** algorithm
- 📊 **Distance-based sorting**

### **Error Handling**
- Graceful fallback when Mapbox token is missing
- Console warnings for API errors
- Continues route processing even if POI detection fails

## 💡 **Usage Tips**

1. **Free Tier Optimization**: With ~10 waypoints per route and 5 POI types, each route uses ~50 API calls
2. **Token Security**: Store token in environment variables, never commit to code
3. **Offline Fallback**: System works without POI detection if token is unavailable
4. **Manual Override**: Users can still add custom major points regardless of auto-detection

## 🎉 **Benefits**

- ✅ **Zero Manual Work**: Automatically discovers useful stops
- ✅ **Real-World Data**: Uses current, accurate Mapbox business listings  
- ✅ **Smart Filtering**: Only shows relevant POIs near the actual route
- ✅ **Time Accuracy**: Calculates precise driving times to each POI
- ✅ **User Choice**: Auto-detected POIs don't replace manual selection

Your system now provides **intelligent route planning** with automatic discovery of essential stops along any driving route! 🚗✨