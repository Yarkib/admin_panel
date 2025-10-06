import React, { useState } from 'react';
import { NavigationWaypoint, MajorPoint, GPXParser, GPXPoint } from '../../utils/gpxParser';
import { Clock, Navigation, ExternalLink, Circle, Square } from 'lucide-react';

interface WaypointViewerProps {
  navigationWaypoints: NavigationWaypoint[];
  majorPoints: MajorPoint[];
  gpxPoints?: GPXPoint[]; // Optional - kept for backward compatibility but not used for link generation
}

export const WaypointViewer: React.FC<WaypointViewerProps> = ({
  navigationWaypoints,
  majorPoints,
  gpxPoints = []
}) => {

  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };



  if (navigationWaypoints.length === 0 && majorPoints.length === 0) {
    return null;
  }

  return (
    <div className="mt-6 border-t border-gray-200 pt-6">
      <h4 className="text-lg font-medium text-gray-900 mb-4">Route Waypoints</h4>
      
      {/* Navigation Waypoints */}
      {navigationWaypoints.length > 0 && (
        <div className="mb-6">
          <h5 className="text-sm font-medium text-gray-700 mb-3 flex items-center">
            <Navigation className="w-4 h-4 mr-2 text-blue-600" />
            Navigation Waypoints (Every 5 miles)
          </h5>
          <div className="space-y-2">
            {navigationWaypoints.map((waypoint) => (
              <div key={waypoint.sequenceNumber} className="flex items-center justify-between p-3 bg-blue-50 rounded-lg border border-blue-200">
                <div className="flex items-center">
                  <Circle className="w-4 h-4 text-blue-600 mr-2" />
                  <span className="text-sm font-medium">Waypoint {waypoint.sequenceNumber}</span>
                  <span className="text-xs text-gray-500 ml-2">
                    ({waypoint.lat.toFixed(4)}, {waypoint.lon.toFixed(4)})
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-sm text-gray-900">
                    {waypoint.distanceFromStart.toFixed(1)} km
                  </div>
                  <div className="text-xs text-gray-500 flex items-center">
                    <Clock className="w-3 h-3 mr-1" />
                    {formatTime(waypoint.baseDrivingTime)}
                  </div>
                  {waypoint.googleMapsWaypointUrl && (
                    <a 
                      href={waypoint.googleMapsWaypointUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 hover:text-blue-800 flex items-center mt-1"
                    >
                      <ExternalLink className="w-3 h-3 mr-1" />
                      Google Maps
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Major Points (Stops) */}
      {majorPoints.length > 0 && (
        <div className="mb-6">
          <h5 className="text-sm font-medium text-gray-700 mb-3 flex items-center">
            <Square className="w-4 h-4 mr-2 text-green-600" />
            Major Points (Stops with Services)
          </h5>
          <div className="space-y-2">
            {majorPoints.map((point) => (
              <div key={point.id} className="flex items-center justify-between p-3 bg-green-50 rounded-lg border border-green-200">
                <div>
                  <div className="flex items-center">
                    <span className="text-sm font-medium">{point.name}</span>
                    <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full ml-2">
                      {point.type.replace('_', ' ')}
                    </span>
                  </div>
                  {point.description && (
                    <div className="text-xs text-gray-600 mt-1">{point.description}</div>
                  )}
                  <div className="text-xs text-gray-500 mt-1">
                    ({point.lat.toFixed(4)}, {point.lon.toFixed(4)})
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-gray-900">
                    {point.distanceFromStart.toFixed(1)} km
                  </div>
                  <div className="text-xs text-gray-500 flex items-center justify-end">
                    <Clock className="w-3 h-3 mr-1" />
                    {formatTime(point.baseDrivingTime)}
                  </div>
                  {point.stopDuration > 0 && (
                    <div className="text-xs text-green-600 font-medium">
                      Stop: {point.stopDuration} min
                    </div>
                  )}
                  {point.type !== 'custom' && (
                    <a 
                      href={`https://www.google.com/maps/search/${point.type.replace('_', '+')}+near+${point.lat},${point.lon}`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 hover:text-blue-800 flex items-center mt-1"
                    >
                      <ExternalLink className="w-3 h-3 mr-1" />
                      Google Maps
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}


      {/* Summary */}
      <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
        <div className="text-sm text-gray-700">
          <strong>Summary:</strong> {navigationWaypoints.length} navigation waypoints, {majorPoints.length} major points (stops)
          {navigationWaypoints.length > 0 && (
            <span className="ml-2">
              (Total driving time: {formatTime(navigationWaypoints[navigationWaypoints.length - 1]?.baseDrivingTime || 0)})
            </span>
          )}
        </div>
      </div>
    </div>
  );
};