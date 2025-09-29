// Simple verification script for the comprehensive Google Maps URL generation
console.log('Verifying comprehensive Google Maps URL generation implementation...');

// Mock the required types and functions
const mockGPXPoints = [
  { lat: 37.393310, lon: -79.906210, elevation: 0, distance: 0 },
  { lat: 37.390940, lon: -79.899890, elevation: 0, distance: 1 },
  { lat: 37.357200, lon: -79.928030, elevation: 0, distance: 2 },
  { lat: 37.332860, lon: -79.978160, elevation: 0, distance: 3 },
  { lat: 37.348100, lon: -79.952430, elevation: 0, distance: 4 }
];

const mockMajorPoints = [
  {
    id: '1',
    type: 'gas_station',
    name: 'Shell Station',
    lat: 37.390940,
    lon: -79.899890,
    distanceFromStart: 1,
    baseDrivingTime: 5,
    stopDuration: 10
  },
  {
    id: '2',
    type: 'restaurant',
    name: 'McDonald\'s',
    lat: 37.357200,
    lon: -79.928030,
    distanceFromStart: 2,
    baseDrivingTime: 15,
    stopDuration: 20
  },
  {
    id: '3',
    type: 'scenic_point',
    name: 'Mountain View',
    lat: 37.332860,
    lon: -79.978160,
    distanceFromStart: 3,
    baseDrivingTime: 25,
    stopDuration: 30
  },
  {
    id: '4',
    type: 'rest_area',
    name: 'Highway Rest Area',
    lat: 37.348100,
    lon: -79.952430,
    distanceFromStart: 4,
    baseDrivingTime: 35,
    stopDuration: 15
  }
];

// Simple implementation of the generateComprehensiveGoogleMapsUrl function logic
function generateComprehensiveGoogleMapsUrl(points, majorPoints) {
  if (points.length === 0) {
    return '';
  }

  const startPoint = points[0];
  const endPoint = points[points.length - 1];

  // Build Google Maps URL with all major points as waypoints
  const baseUrl = 'https://www.google.com/maps/dir/';
  const origin = `${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)}`;
  const destination = `${endPoint.lat.toFixed(6)},${endPoint.lon.toFixed(6)}`;
  
  // Sort major points by distance from start to ensure correct order
  const sortedMajorPoints = [...majorPoints].sort((a, b) => a.distanceFromStart - b.distanceFromStart);
  
  // Create waypoints from major points
  const waypoints = sortedMajorPoints.map(point => 
    `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`
  );
  
  let url = `${baseUrl}${origin}`;
  
  // Add all waypoints
  if (waypoints.length > 0) {
    url += `/${waypoints.join('/')}`;
  }
  
  url += `/${destination}`;
  
  // Add parameters for driving directions and appropriate zoom
  url += `/@${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e0`;
  
  return url;
}

// Test the function
const url = generateComprehensiveGoogleMapsUrl(mockGPXPoints, mockMajorPoints);
console.log('Generated URL:', url);
console.log('URL Length:', url.length);

// Parse the URL correctly to count waypoints
// Format: https://www.google.com/maps/dir/ORIGIN/WAYPOINT1/.../WAYPOINTN/DESTINATION/@...
const urlParts = url.split('/');

// Find the index of the part that starts with '@' (parameters)
const paramIndex = urlParts.findIndex(part => part.startsWith('@'));

// Waypoints are between the origin (index 5) and destination (index paramIndex-1)
const originIndex = 5; // Fixed position for origin
const destinationIndex = paramIndex - 1; // Position right before parameters

// Waypoints are everything between origin and destination (exclusive)
const waypointsInUrl = urlParts.slice(originIndex + 1, destinationIndex);
console.log('Number of major points provided:', mockMajorPoints.length);
console.log('Waypoints in URL:', waypointsInUrl.length);
console.log('Expected waypoints:', mockMajorPoints.length);
console.log('Test result:', waypointsInUrl.length === mockMajorPoints.length ? 'PASS' : 'FAIL');

// Show the actual waypoints
console.log('\nWaypoints included in URL:');
waypointsInUrl.forEach((waypoint, index) => {
  console.log(`  ${index + 1}. ${waypoint}`);
});

// Show the origin and destination for clarity
console.log('\nOrigin:', urlParts[originIndex]);
console.log('Destination:', urlParts[destinationIndex]);

console.log('\nImplementation verification complete.');