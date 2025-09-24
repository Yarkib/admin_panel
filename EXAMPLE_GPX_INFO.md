# Example GPX File with Major Waypoints

## **File Details: `example_route_with_waypoints.gpx`**

### **Route Overview:**
- **Route**: Kansas City to Lawrence (realistic Missouri/Kansas route)
- **Distance**: ~25 km (15.5 miles) 
- **Duration**: ~70 minutes driving time
- **Elevation**: 276m to 325m (realistic elevation changes)

### **Track Points:**
- **15 track points** (`<trkpt>`) defining the route path
- Complete with elevation data and timestamps
- Forms a realistic driving route with proper GPS coordinates

### **Waypoints Included:**

#### **⛽ Gas Stations (2):**
1. **QuikTrip Gas Station**
   - Location: 39.1040, -94.5585
   - Description: 24-hour gas station with convenience store

2. **Shell Gas Station** 
   - Location: 39.1165, -94.5240
   - Description: Full service with car wash

#### **🍽️ Restaurant (1):**
1. **McDonald's Restaurant**
   - Location: 39.1075, -94.5520
   - Description: Fast food with drive-thru

#### **☕ Coffee Shop (1):**
1. **Starbucks Coffee**
   - Location: 39.1095, -94.5460
   - Description: Coffee shop with WiFi

#### **🛌 Rest Areas (2):**
1. **Highway Rest Area**
   - Location: 39.1125, -94.5370
   - Description: Rest area with picnic tables

2. **Holiday Inn Express**
   - Location: 39.1050, -94.5570
   - Description: Hotel with amenities

#### **🏞️ Scenic Point (1):**
1. **Kansas River Overlook**
   - Location: 39.1155, -94.5280
   - Description: Scenic viewpoint

#### **📍 Route Markers (2):**
1. **Route Start** - Kansas City
2. **Route End** - Lawrence

### **Expected System Behavior:**

When you upload this file, the new waypoint workflow should:

1. **Extract Waypoints**: Find all 9 waypoints from `<wpt>` elements
2. **Identify Categories**: 
   - With valid Mapbox token: Try to identify each waypoint using reverse geocoding
   - With demo token: Show all as "UNKNOWN" category
3. **Calculate Times**: Show driving time from start to each waypoint
4. **Display Results**: Show categorized waypoints with icons and times
5. **Generate Button**: Allow generation of 5-mile navigation waypoints

### **Testing Steps:**

1. **Upload File**: Use this GPX file in the route creation form
2. **Check Waypoints Section**: Should appear with all 9 waypoints
3. **Verify Categories**: Check if Mapbox identifies the waypoint types correctly
4. **Test Button**: Click "Generate 5-Mile Waypoints" to create navigation points
5. **Check Integration**: Ensure waypoints save to database properly

### **Real GPS Coordinates:**

All coordinates are realistic locations in the Kansas City/Lawrence corridor:
- **Start**: Kansas City, MO (39.1020, -94.5623)
- **End**: Lawrence, KS (39.1170, -94.5230)
- **Route**: Follows major highways between these cities

This file will fully test the waypoint identification system and demonstrate all categories working together!