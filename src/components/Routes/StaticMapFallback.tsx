import React from 'react';
import { NavigationWaypoint, MajorPoint, DetectedPOI } from '../../utils/gpxParser';
import { FallbackPOI } from '../../services/fallbackPOIService';

interface StaticMapFallbackProps {
  navigationWaypoints: NavigationWaypoint[];
  majorPoints: MajorPoint[];
  detectedPOIs: DetectedPOI[];
  fallbackPOIs: FallbackPOI[];
  routePoints?: Array<{ lat: number; lon: number }>;
  className?: string;
}

export const StaticMapFallback: React.FC<StaticMapFallbackProps> = ({
  navigationWaypoints,
  majorPoints,
  detectedPOIs,
  fallbackPOIs,
  routePoints = [],
  className = ''
}) => {
  // Calculate route bounds
  const getAllPoints = () => {
    const points: Array<{ lat: number; lon: number }> = [];
    
    points.push(...navigationWaypoints);
    points.push(...majorPoints);
    points.push(...detectedPOIs);
    points.push(...fallbackPOIs);
    points.push(...routePoints);
    
    return points;
  };

  const allPoints = getAllPoints();
  
  const bounds = allPoints.reduce(
    (acc, point) => ({
      minLat: Math.min(acc.minLat, point.lat),
      maxLat: Math.max(acc.maxLat, point.lat),
      minLon: Math.min(acc.minLon, point.lon),
      maxLon: Math.max(acc.maxLon, point.lon)
    }),
    {
      minLat: allPoints[0]?.lat || 0,
      maxLat: allPoints[0]?.lat || 0,
      minLon: allPoints[0]?.lon || 0,
      maxLon: allPoints[0]?.lon || 0
    }
  );

  const centerLat = (bounds.minLat + bounds.maxLat) / 2;
  const centerLon = (bounds.minLon + bounds.maxLon) / 2;

  // Convert lat/lon to SVG coordinates
  const latLonToSVG = (lat: number, lon: number) => {
    const padding = 50;
    const width = 800 - 2 * padding;
    const height = 400 - 2 * padding;
    
    const x = padding + ((lon - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * width;
    const y = padding + ((bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat)) * height;
    
    return { x, y };
  };

  const getCategoryColor = (category: string, type: string): string => {
    if (type === 'navigation') return '#2563eb';
    if (type === 'fallback') return '#f59e0b';
    
    switch (category.toLowerCase()) {
      case 'gas_station': return '#ef4444';
      case 'restaurant': return '#10b981';
      case 'coffee_shop': return '#8b5cf6';
      case 'rest_area': 
      case 'hotel': return '#f97316';
      case 'scenic_point': return '#06b6d4';
      default: return '#6b7280';
    }
  };

  const totalPOIs = detectedPOIs.length + fallbackPOIs.length + majorPoints.length;

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-lg font-medium text-gray-900 mb-2">🗺️ Route Overview</h3>
        <div className="flex items-center space-x-4 text-sm text-gray-600 mb-2">
          <span>🧭 {navigationWaypoints.length} Navigation Points</span>
          <span>📍 {totalPOIs} POIs Found</span>
          <span>📏 Route Path</span>
        </div>
        <div className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded">
          💡 Static map view - Get a free Mapbox token at mapbox.com for interactive maps
        </div>
      </div>
      
      <div className="p-4">
        <svg width="800" height="400" viewBox="0 0 800 400" className="w-full h-auto border border-gray-200 rounded bg-gradient-to-br from-green-50 to-blue-50">
          {/* Route path */}
          {routePoints.length > 1 && (
            <path
              d={`M ${routePoints.map(point => {
                const { x, y } = latLonToSVG(point.lat, point.lon);
                return `${x},${y}`;
              }).join(' L ')}`}
              fill="none"
              stroke="#2563eb"
              strokeWidth="3"
              strokeOpacity="0.7"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          
          {/* Navigation waypoints */}
          {navigationWaypoints.map((waypoint) => {
            const { x, y } = latLonToSVG(waypoint.lat, waypoint.lon);
            return (
              <g key={`nav_${waypoint.sequenceNumber}`}>
                <circle
                  cx={x}
                  cy={y}
                  r="8"
                  fill={getCategoryColor('navigation', 'navigation')}
                  stroke="white"
                  strokeWidth="2"
                />
                <text
                  x={x}
                  y={y + 20}
                  textAnchor="middle"
                  className="text-xs fill-gray-700"
                >
                  W{waypoint.sequenceNumber}
                </text>
              </g>
            );
          })}
          
          {/* Detected POIs */}
          {detectedPOIs.map((poi) => {
            const { x, y } = latLonToSVG(poi.lat, poi.lon);
            return (
              <g key={poi.id}>
                <circle
                  cx={x}
                  cy={y}
                  r="6"
                  fill={getCategoryColor(poi.category, 'detected')}
                  stroke="white"
                  strokeWidth="2"
                />
                <text
                  x={x}
                  y={y - 12}
                  textAnchor="middle"
                  className="text-xs fill-gray-700 font-medium"
                >
                  {poi.category === 'gas_station' ? '⛽' :
                   poi.category === 'restaurant' ? '🍽️' :
                   poi.category === 'coffee_shop' ? '☕' :
                   poi.category === 'rest_area' ? '🏨' :
                   poi.category === 'scenic_point' ? '🏔️' : '📍'}
                </text>
              </g>
            );
          })}
          
          {/* Fallback POIs */}
          {fallbackPOIs.map((poi) => {
            const { x, y } = latLonToSVG(poi.lat, poi.lon);
            return (
              <g key={poi.id}>
                <circle
                  cx={x}
                  cy={y}
                  r="6"
                  fill={getCategoryColor(poi.category, 'fallback')}
                  stroke="white"
                  strokeWidth="2"
                  strokeDasharray="3,3"
                />
                <text
                  x={x}
                  y={y - 12}
                  textAnchor="middle"
                  className="text-xs fill-amber-700 font-medium"
                >
                  {poi.category === 'gas_station' ? '⛽' :
                   poi.category === 'restaurant' ? '🍽️' :
                   poi.category === 'coffee_shop' ? '☕' :
                   poi.category === 'rest_area' ? '🏨' : '📍'}
                </text>
              </g>
            );
          })}
          
          {/* Major points (user-added) */}
          {majorPoints.map((point, index) => {
            const { x, y } = latLonToSVG(point.lat, point.lon);
            return (
              <g key={point.id || `major_${index}`}>
                <rect
                  x={x - 6}
                  y={y - 6}
                  width="12"
                  height="12"
                  fill={getCategoryColor(point.type, 'major')}
                  stroke="white"
                  strokeWidth="2"
                />
                <text
                  x={x}
                  y={y - 12}
                  textAnchor="middle"
                  className="text-xs fill-gray-700 font-medium"
                >
                  {point.type === 'gas_station' ? '⛽' :
                   point.type === 'restaurant' ? '🍽️' :
                   point.type === 'coffee_shop' ? '☕' :
                   point.type === 'rest_area' ? '🏨' :
                   point.type === 'scenic_point' ? '🏔️' : '📍'}
                </text>
              </g>
            );
          })}
          
          {/* Route info */}
          <text x="20" y="30" className="text-sm fill-gray-700 font-medium">
            Route Overview - {allPoints.length} Total Points
          </text>
          <text x="20" y="50" className="text-xs fill-gray-600">
            Center: {centerLat.toFixed(4)}°, {centerLon.toFixed(4)}°
          </text>
        </svg>
      </div>

      {/* Legend */}
      <div className="p-4 border-t border-gray-200 bg-gray-50">
        <div className="text-sm font-medium text-gray-700 mb-2">Legend:</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-blue-600 rounded-full border border-white"></div>
            <span>Navigation Points</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-red-500 rounded-full border border-white"></div>
            <span>⛽ Gas Stations</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-green-500 rounded-full border border-white"></div>
            <span>🍽️ Restaurants</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-purple-500 rounded-full border border-white"></div>
            <span>☕ Coffee Shops</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-amber-500 rounded-full border border-white border-dashed"></div>
            <span>🎯 Strategic POIs</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 bg-gray-600 border border-white" style={{clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)'}}></div>
            <span>User-Added</span>
          </div>
          <div className="flex items-center space-x-1">
            <div className="w-8 h-1 bg-blue-600 opacity-70"></div>
            <span>Route Path</span>
          </div>
        </div>
      </div>
    </div>
  );
};