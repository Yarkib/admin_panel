import React, { useEffect, useRef, useState } from 'react';
import { NavigationWaypoint, MajorPoint, DetectedPOI, GPXWaypoint } from '../../utils/gpxParser';
import { FallbackPOI } from '../../services/fallbackPOIService';
import { StaticMapFallback } from './StaticMapFallback';

// Mapbox GL JS types
declare global {
  interface Window {
    mapboxgl: {
      accessToken: string;
      Map: new (options: MapboxMapOptions) => MapboxMap;
      Marker: new (element?: HTMLElement) => MapboxMarker;
      Popup: new (options?: PopupOptions) => MapboxPopup;
      LngLatBounds: new () => MapboxBounds;
    };
  }
}

interface MapboxMapOptions {
  container: HTMLElement;
  style: string;
  center: [number, number];
  zoom: number;
  scrollZoom?: boolean;
  boxZoom?: boolean;
  dragRotate?: boolean;
  dragPan?: boolean;
  keyboard?: boolean;
  doubleClickZoom?: boolean;
  touchZoomRotate?: boolean;
}

interface MapboxMap {
  on: (event: string, callback: (e?: unknown) => void) => void;
  remove: () => void;
  addSource: (id: string, source: unknown) => void;
  removeSource: (id: string) => void;
  addLayer: (layer: unknown) => void;
  removeLayer: (id: string) => void;
  getSource: (id: string) => unknown;
  fitBounds: (bounds: MapboxBounds, options?: { padding: number; maxZoom: number }) => void;
}

interface MapboxMarker {
  setLngLat: (lngLat: [number, number]) => MapboxMarker;
  setPopup: (popup: MapboxPopup) => MapboxMarker;
  addTo: (map: MapboxMap) => MapboxMarker;
}

interface PopupOptions {
  offset: number;
  closeButton: boolean;
  closeOnClick: boolean;
}

interface MapboxPopup {
  setHTML: (html: string) => MapboxPopup;
}

interface MapboxBounds {
  extend: (lngLat: [number, number]) => void;
}

interface RouteMapPreviewProps {
  navigationWaypoints: NavigationWaypoint[];
  majorPoints: MajorPoint[];
  detectedPOIs: DetectedPOI[];
  fallbackPOIs: FallbackPOI[];
  identifiedWaypoints?: GPXWaypoint[];
  routePoints?: Array<{ lat: number; lon: number }>;
  className?: string;
}

interface POIMarkerData {
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
  type: 'navigation' | 'major' | 'detected' | 'fallback' | 'unknown';
  color: string;
  icon: string;
}

export const RouteMapPreview: React.FC<RouteMapPreviewProps> = ({
  navigationWaypoints,
  majorPoints,
  detectedPOIs,
  fallbackPOIs,
  identifiedWaypoints = [],
  routePoints = [],
  className = ''
}) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<MapboxMap | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [error, setError] = useState<string>('');

  // Get category icon
  const getCategoryIcon = (category: string): string => {
    switch (category.toLowerCase()) {
      case 'gas_station': return '⛽';
      case 'restaurant': return '🍽️';
      case 'coffee_shop': return '☕';
      case 'rest_area': 
      case 'hotel': return '🏨';
      case 'scenic_point': return '🏔️';
      default: return '📍';
    }
  };

  // Get category color
  const getCategoryColor = (category: string, type: string): string => {
    // Special colors for waypoint types
    if (type === 'navigation') return '#3b82f6'; // Blue for navigation waypoints
    if (type === 'fallback') return '#f59e0b'; // Amber for fallback POIs
    if (type === 'unknown') return '#94a3b8'; // Slate for unknown waypoints
    
    // Colors for major points (stops)
    switch (category.toLowerCase()) {
      case 'gas_station': return '#ef4444'; // Red
      case 'restaurant': return '#10b981'; // Green  
      case 'coffee_shop': return '#8b5cf6'; // Purple
      case 'rest_area': 
      case 'hotel': return '#f97316'; // Orange
      case 'scenic_point': return '#06b6d4'; // Cyan
      default: return '#6b7280'; // Gray
    }
  };

  // Combine all POIs into marker data
  const getAllMarkers = (): POIMarkerData[] => {
    const markers: POIMarkerData[] = [];

    // Identified waypoints from GPX (new workflow)
    identifiedWaypoints.forEach(waypoint => {
      const waypointType = waypoint.category === 'unknown' ? 'unknown' : 'major';
      markers.push({
        id: waypoint.id,
        name: waypoint.identifiedName || waypoint.name || `Waypoint ${waypoint.sequenceNumber}`,
        category: waypoint.category || 'unknown',
        lat: waypoint.lat,
        lon: waypoint.lon,
        type: waypointType as 'navigation' | 'major' | 'detected' | 'fallback' | 'unknown',
        color: getCategoryColor(waypoint.category || 'unknown', waypointType),
        icon: getCategoryIcon(waypoint.category || 'unknown')
      });
    });

    // Navigation waypoints
    navigationWaypoints.forEach(waypoint => {
      markers.push({
        id: `nav_${waypoint.sequenceNumber}`,
        name: waypoint.name || `Navigation Waypoint ${waypoint.sequenceNumber}`,
        category: 'navigation',
        lat: waypoint.lat,
        lon: waypoint.lon,
        type: 'navigation',
        color: getCategoryColor('navigation', 'navigation'),
        icon: '🧭'
      });
    });

    // Major points (stops)
    majorPoints.forEach(point => {
      markers.push({
        id: point.id || `major_${Date.now()}_${Math.random()}`,
        name: point.name,
        category: point.type,
        lat: point.lat,
        lon: point.lon,
        type: 'major', // These are stops
        color: getCategoryColor(point.type, 'major'),
        icon: getCategoryIcon(point.type)
      });
    });

    // Detected POIs
    detectedPOIs.forEach(poi => {
      markers.push({
        id: poi.id,
        name: poi.name,
        category: poi.category,
        lat: poi.lat,
        lon: poi.lon,
        type: 'detected',
        color: getCategoryColor(poi.category, 'detected'),
        icon: getCategoryIcon(poi.category)
      });
    });

    // Fallback POIs
    fallbackPOIs.forEach(poi => {
      markers.push({
        id: poi.id,
        name: poi.name,
        category: poi.category,
        lat: poi.lat,
        lon: poi.lon,
        type: 'fallback',
        color: getCategoryColor(poi.category, 'fallback'),
        icon: getCategoryIcon(poi.category)
      });
    });

    return markers;
  };

  useEffect(() => {
    // Load Mapbox GL JS dynamically
    if (!window.mapboxgl) {
      const script = document.createElement('script');
      script.src = 'https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.js';
      script.onload = initializeMap;
      document.head.appendChild(script);

      const link = document.createElement('link');
      link.href = 'https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.css';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    } else {
      initializeMap();
    }

    return () => {
      if (map.current) {
        map.current.remove();
      }
    };
  }, []);

  useEffect(() => {
    if (mapLoaded && map.current) {
      updateMapData();
    }
  }, [navigationWaypoints, majorPoints, detectedPOIs, fallbackPOIs, routePoints, mapLoaded]);

  const initializeMap = () => {
    const mapboxToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
    
    if (!mapboxToken) {
      setError('Mapbox access token not found. Please configure VITE_MAPBOX_ACCESS_TOKEN in your environment variables.');
      return;
    }

    // Check if token is the default demo token
    if (mapboxToken === 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw') {
      setError('Please replace the demo Mapbox token with your own token from mapbox.com');
      return;
    }

    if (!mapContainer.current) return;

    try {
      window.mapboxgl.accessToken = mapboxToken;
      
      map.current = new window.mapboxgl.Map({
        container: mapContainer.current,
        style: 'mapbox://styles/mapbox/streets-v12', // Detailed street view with buildings and POIs
        center: [-98.5795, 39.8283], // Center of US as default
        zoom: 4,
        // Enable full interaction
        scrollZoom: true,
        boxZoom: true,
        dragRotate: true,
        dragPan: true,
        keyboard: true,
        doubleClickZoom: true,
        touchZoomRotate: true
      });

      map.current.on('load', () => {
        console.log('Map loaded successfully');
        setMapLoaded(true);
        updateMapData();
      });

      map.current.on('error', (e: unknown) => {
        console.error('Map error:', e);
        setError('Failed to load map. Please check your Mapbox token and internet connection.');
      });

    } catch (err) {
      console.error('Error initializing map:', err);
      setError('Failed to initialize map. Please check your Mapbox configuration.');
    }
  };

  const updateMapData = () => {
    if (!map.current || !mapLoaded) return;

    const markers = getAllMarkers();
    
    // Clear existing markers
    const existingMarkers = document.querySelectorAll('.mapbox-marker');
    existingMarkers.forEach(marker => marker.remove());

    // Add route line if we have route points
    if (routePoints.length > 1) {
      const routeCoordinates = routePoints.map(point => [point.lon, point.lat]);
      
      if (map.current.getSource('route')) {
        map.current.removeLayer('route-line');
        map.current.removeSource('route');
      }

      map.current.addSource('route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: routeCoordinates
          }
        }
      });

      map.current.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: {
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#2563eb',
          'line-width': 4,
          'line-opacity': 0.8
        }
      });
    }

    // Add markers with different styles for stops vs waypoints
    markers.forEach(markerData => {
      // Create custom marker element
      const el = document.createElement('div');
      el.className = 'mapbox-marker';
      
      // Different styling for stops vs waypoints
      if (markerData.type === 'major') {
        // Stops - square shape with border
        el.style.cssText = `
          width: 36px;
          height: 36px;
          background-color: ${markerData.color};
          border: 3px solid white;
          border-radius: 8px; /* Square with rounded corners for stops */
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(0,0,0,0.3);
          transition: transform 0.2s;
        `;
      } else {
        // Waypoints - circle shape
        el.style.cssText = `
          width: 32px;
          height: 32px;
          background-color: ${markerData.color};
          border: 2px solid white;
          border-radius: 50%; /* Circle for waypoints */
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(0,0,0,0.3);
          transition: transform 0.2s;
        `;
      }
      
      el.innerHTML = markerData.icon;
      el.title = `${markerData.name} (${markerData.category.replace('_', ' ')})`;
      
      // Hover effect
      el.addEventListener('mouseenter', () => {
        el.style.transform = 'scale(1.2)';
      });
      el.addEventListener('mouseleave', () => {
        el.style.transform = 'scale(1)';
      });

      // Create popup with type information
      const popup = new window.mapboxgl.Popup({
        offset: 25,
        closeButton: true,
        closeOnClick: false
      }).setHTML(`
        <div class="p-2">
          <div class="font-semibold text-sm">${markerData.icon} ${markerData.name}</div>
          <div class="text-xs text-gray-600 mt-1">
            ${markerData.category.replace('_', ' ')}
            ${markerData.type === 'navigation' ? '(Navigation Waypoint)' : 
              markerData.type === 'major' ? '(Stop)' : 
              markerData.type === 'unknown' ? '(Unknown Waypoint)' :
              markerData.type === 'detected' ? '(Auto-detected)' : 
              markerData.type === 'fallback' ? '(Strategic)' : '(User-added)'}
          </div>
        </div>
      `);

      // Add marker to map
      if (map.current) {
        new window.mapboxgl.Marker(el)
          .setLngLat([markerData.lon, markerData.lat])
          .setPopup(popup)
          .addTo(map.current);
      }
    });

    // Fit map to show all markers
    if (markers.length > 0) {
      const bounds = new window.mapboxgl.LngLatBounds();
      markers.forEach(marker => {
        bounds.extend([marker.lon, marker.lat]);
      });
      
      // Add route points to bounds if available
      if (routePoints.length > 0) {
        routePoints.forEach(point => {
          bounds.extend([point.lon, point.lat]);
        });
      }
      
      map.current.fitBounds(bounds, {
        padding: 80,
        maxZoom: 16 // Allow closer zoom for street-level detail
      });
    }
  };

  if (error) {
    return (
      <StaticMapFallback
        navigationWaypoints={navigationWaypoints}
        majorPoints={majorPoints}
        detectedPOIs={detectedPOIs}
        fallbackPOIs={fallbackPOIs}
        routePoints={routePoints}
        className={className}
      />
    );
  }

  const totalPOIs = detectedPOIs.length + fallbackPOIs.length + majorPoints.length;

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-lg font-medium text-gray-900 mb-2">🗺️ Route Map Preview</h3>
        <div className="flex items-center space-x-4 text-sm text-gray-600">
          <span>🧭 {navigationWaypoints.length} Navigation Points</span>
          <span>📍 {totalPOIs} POIs Found</span>
          <span>📏 Route Visualization</span>
        </div>
      </div>
      
      <div className="relative">
        <div 
          ref={mapContainer} 
          className="w-full h-[600px] bg-gray-100 rounded-lg overflow-hidden"
          style={{ minHeight: '600px' }}
        />
        
        {/* Map controls info */}
        <div className="absolute top-4 right-4 bg-white bg-opacity-90 backdrop-blur-sm rounded-lg p-3 shadow-lg text-xs text-gray-700">
          <div className="font-medium mb-1">🗺️ Interactive Map</div>
          <div>• Drag to pan</div>
          <div>• Scroll to zoom</div>
          <div>• Click markers for info</div>
          <div>• Double-click to zoom in</div>
        </div>
        
        {!mapLoaded && !error && (
          <div className="absolute inset-0 flex items-center justify-center bg-white bg-opacity-90">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
              <div className="text-sm text-gray-600">Loading interactive map...</div>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="p-4 border-t border-gray-200 bg-gray-50">
        <div className="text-sm font-medium text-gray-700 mb-2">Map Legend:</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-blue-500 rounded-full border border-white"></div>
            <span>🧭 Navigation Waypoints</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-slate-400 rounded-full border border-white"></div>
            <span>📍 Unknown Waypoints</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-red-500 rounded border border-white"></div>
            <span>⛽ Gas Stations (Stops)</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-green-500 rounded border border-white"></div>
            <span>🍽️ Restaurants (Stops)</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-purple-500 rounded border border-white"></div>
            <span>☕ Coffee Shops (Stops)</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-orange-500 rounded border border-white"></div>
            <span>🏨 Rest Areas (Stops)</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-cyan-500 rounded border border-white"></div>
            <span>🏔️ Scenic Points (Stops)</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-amber-500 rounded-full border border-white"></div>
            <span>🎯 Strategic POIs</span>
          </div>
          <div className="flex items-center space-x-1 col-span-2">
            <div className="w-6 h-1 bg-blue-600 rounded"></div>
            <span>— Route Path</span>
          </div>
        </div>
      </div>
    </div>
  );
};