// Test file to demonstrate GPX parser functionality
// This file shows how the parser now handles different types of GPX data with DRIVING TIME calculations

import { GPXParser } from './gpxParser';

// Example GPX content with waypoints (like your file)
const waypointBasedGPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Example GPX">
  <wpt lat="40.748817" lon="-73.985428">
    <name>Start Point</name>
    <ele>10</ele>
  </wpt>
  <wpt lat="40.758896" lon="-73.985130">
    <name>Waypoint 1</name>
    <ele>15</ele>
  </wpt>
  <wpt lat="40.768976" lon="-73.984832">
    <name>Waypoint 2</name>
    <ele>20</ele>
  </wpt>
  <wpt lat="40.779055" lon="-73.984534">
    <name>End Point</name>
    <ele>25</ele>
  </wpt>
</gpx>`;

// Example GPX content with track points (traditional format)
const trackBasedGPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Example GPX">
  <trk>
    <name>Sample Track</name>
    <trkseg>
      <trkpt lat="40.748817" lon="-73.985428">
        <ele>10</ele>
        <time>2023-01-01T08:00:00Z</time>
      </trkpt>
      <trkpt lat="40.758896" lon="-73.985130">
        <ele>15</ele>
        <time>2023-01-01T08:15:00Z</time>
      </trkpt>
      <trkpt lat="40.768976" lon="-73.984832">
        <ele>20</ele>
        <time>2023-01-01T08:30:00Z</time>
      </trkpt>
    </trkseg>
  </trk>
</gpx>`;

export const testGPXParser = async () => {
  console.log('Testing GPX Parser with different data types...');
  
  try {
    // Test waypoint-based GPX using the File interface
    console.log('\n1. Testing waypoint-based GPX (80 waypoints scenario):');
    const waypointFile = new File([waypointBasedGPX], 'waypoints.gpx', { type: 'application/xml' });
    const waypointStats = await GPXParser.parseGPXFile(waypointFile);
    console.log('✅ Successfully parsed waypoint-based GPX');
    console.log(`   Points found: ${waypointStats.points.length}`);
    console.log(`   Total distance: ${waypointStats.totalDistance} km`);
    console.log(`   Start: ${waypointStats.startPointName}`);
    console.log(`   End: ${waypointStats.endPointName}`);
    
    // Test with waypoint generation
    const waypointStatsWithNav = await GPXParser.parseGPXWithWaypoints(waypointBasedGPX, 'intermediate');
    console.log(`   Navigation waypoints generated: ${waypointStatsWithNav.navigationWaypoints.length}`);
    
    // Test track-based GPX (traditional format)
    console.log('\n2. Testing track-based GPX (traditional format):');
    const trackFile = new File([trackBasedGPX], 'track.gpx', { type: 'application/xml' });
    const trackStats = await GPXParser.parseGPXFile(trackFile);
    console.log('✅ Successfully parsed track-based GPX');
    console.log(`   Points found: ${trackStats.points.length}`);
    console.log(`   Total distance: ${trackStats.totalDistance} km`);
    
    return true;
  } catch (error) {
    console.error('❌ GPX Parser test failed:', error);
    return false;
  }
};

// Run the test when this file is imported
// testGPXParser();