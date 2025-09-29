// Utility to test the comprehensive Google Maps URL generation
import { GPXParser } from './gpxParser';

// Test data
const testPoints = [
  { lat: 37.393310, lon: -79.906210, elevation: 0, distance: 0, time: new Date() },
  { lat: 37.390940, lon: -79.899890, elevation: 0, distance: 1, time: new Date() },
  { lat: 37.357200, lon: -79.928030, elevation: 0, distance: 2, time: new Date() },
  { lat: 37.332860, lon: -79.978160, elevation: 0, distance: 3, time: new Date() },
  { lat: 37.348100, lon: -79.952430, elevation: 0, distance: 4, time: new Date() }
];

const testMajorPoints = [
  {
    id: '1',
    type: 'gas_station' as const,
    name: 'Shell Station',
    lat: 37.390940,
    lon: -79.899890,
    distanceFromStart: 1,
    baseDrivingTime: 5,
    stopDuration: 10
  },
  {
    id: '2',
    type: 'restaurant' as const,
    name: 'McDonald\'s',
    lat: 37.357200,
    lon: -79.928030,
    distanceFromStart: 2,
    baseDrivingTime: 15,
    stopDuration: 20
  },
  {
    id: '3',
    type: 'scenic_point' as const,
    name: 'Mountain View',
    lat: 37.332860,
    lon: -79.978160,
    distanceFromStart: 3,
    baseDrivingTime: 25,
    stopDuration: 30
  },
  {
    id: '4',
    type: 'rest_area' as const,
    name: 'Highway Rest Area',
    lat: 37.348100,
    lon: -79.952430,
    distanceFromStart: 4,
    baseDrivingTime: 35,
    stopDuration: 15
  }
];

// Generate and log the comprehensive URL
const url = GPXParser.generateComprehensiveGoogleMapsUrl(testPoints, testMajorPoints);
console.log('Generated URL:', url);
console.log('URL Length:', url.length);

// Count waypoints in the URL
const waypointCount = (url.match(/\//g) || []).length - 3; // Subtract 3 for origin, destination, and base URL
console.log('Waypoints in URL:', waypointCount);

// Export for potential use in other modules
export { testPoints, testMajorPoints };