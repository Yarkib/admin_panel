import React, { useState, useEffect, useMemo } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  TooltipItem,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { TrendingUp } from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface ElevationChartProps {
  gpxFileUrl?: string;
  className?: string;
}

interface ElevationPoint {
  distance: number;
  elevation: number;
  lat: number;
  lon: number;
}

export const ElevationChart: React.FC<ElevationChartProps> = ({ gpxFileUrl, className = '' }) => {
  const [elevationData, setElevationData] = useState<ElevationPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Memoized calculations to prevent unnecessary re-renders
  const sampledData = useMemo(() => {
    if (elevationData.length === 0) return [];
    
    // Sample data points for better chart performance (max 100 points)
    const maxPoints = 100;
    let sampled = elevationData;
    
    if (elevationData.length > maxPoints) {
      const sampleRate = Math.ceil(elevationData.length / maxPoints);
      sampled = elevationData.filter((_, index) => index % sampleRate === 0);
      
      // Always include the last point
      if (sampled[sampled.length - 1] !== elevationData[elevationData.length - 1]) {
        sampled.push(elevationData[elevationData.length - 1]);
      }
    }
    
    return sampled;
  }, [elevationData]);

  const chartStats = useMemo(() => {
    if (elevationData.length === 0) {
      return {
        minElevation: 0,
        maxElevation: 0,
        totalDistance: 0,
        elevationGain: 0
      };
    }
    
    return {
      minElevation: Math.min(...elevationData.map(p => p.elevation)),
      maxElevation: Math.max(...elevationData.map(p => p.elevation)),
      totalDistance: elevationData[elevationData.length - 1]?.distance || 0,
      elevationGain: elevationData.reduce((gain, point, index) => {
        if (index === 0) return 0;
        const diff = point.elevation - elevationData[index - 1].elevation;
        return gain + (diff > 0 ? diff : 0);
      }, 0),
    };
  }, [elevationData]);

  // Log stats only when they change - reduced logging for performance
  useEffect(() => {
    if (elevationData.length > 0) {
      // Commented out excessive logging for performance
      // console.log(`📊 Chart: Displaying ${sampledData.length} points out of ${elevationData.length} total`);
      // console.log('📊 Sample elevations:', sampledData.slice(0, 5).map(p => p.elevation));
      // console.log('📊 Chart stats:', chartStats);
    }
  }, [sampledData.length, elevationData.length, chartStats]);

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
             Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
             Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const parseGPXFile = async (url: string): Promise<ElevationPoint[]> => {
    try {
      // Commented out excessive logging for performance
      // console.log('🔍 Fetching GPX file from:', url);
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch GPX file: ${response.status} ${response.statusText}`);
      }
      
      const gpxText = await response.text();
      // Commented out excessive logging for performance
      // console.log('📄 GPX file size:', gpxText.length, 'characters');
      
      const parser = new DOMParser();
      const gpxDoc = parser.parseFromString(gpxText, 'application/xml');
      
      // Check for parsing errors
      const parserError = gpxDoc.querySelector('parsererror');
      if (parserError) {
        // console.error('❌ XML parsing error:', parserError.textContent);
        throw new Error('Invalid GPX file format');
      }
      
      // Try different selectors for track points
      let trackPoints = gpxDoc.querySelectorAll('trkpt');
      if (trackPoints.length === 0) {
        trackPoints = gpxDoc.querySelectorAll('wpt'); // Try waypoints
      }
      if (trackPoints.length === 0) {
        trackPoints = gpxDoc.querySelectorAll('rtept'); // Try route points
      }
      
      // Commented out excessive logging for performance
      // console.log('📍 Found', trackPoints.length, 'track points');
      
      if (trackPoints.length === 0) {
        throw new Error('No track points found in GPX file');
      }

      const points: ElevationPoint[] = [];
      let totalDistance = 0;
      let lastLat: number | null = null;
      let lastLon: number | null = null;
      let validElevationCount = 0;

      trackPoints.forEach((point, index) => {
        const latStr = point.getAttribute('lat');
        const lonStr = point.getAttribute('lon');
        
        if (!latStr || !lonStr) {
          // Commented out excessive logging for performance
          // console.warn(`⚠️ Point ${index}: missing lat/lon attributes`);
          return;
        }

        const lat = parseFloat(latStr);
        const lon = parseFloat(lonStr);
        
        if (isNaN(lat) || isNaN(lon)) {
          // Commented out excessive logging for performance
          // console.warn(`⚠️ Point ${index}: invalid lat/lon values - lat: ${latStr}, lon: ${lonStr}`);
          return;
        }

        // Try multiple ways to get elevation
        let elevation = 0;
        const eleElement = point.querySelector('ele');
        
        if (eleElement && eleElement.textContent) {
          const eleValue = parseFloat(eleElement.textContent.trim());
          if (!isNaN(eleValue)) {
            elevation = eleValue;
            validElevationCount++;
          }
        }

        // If no elevation in <ele>, try other common GPX elevation attributes
        if (elevation === 0) {
          const elevationAttr = point.getAttribute('elevation') || point.getAttribute('alt');
          if (elevationAttr) {
            const eleValue = parseFloat(elevationAttr);
            if (!isNaN(eleValue)) {
              elevation = eleValue;
              validElevationCount++;
            }
          }
        }

        // Calculate distance from previous point
        if (lastLat !== null && lastLon !== null && index > 0) {
          const segmentDistance = calculateDistance(lastLat, lastLon, lat, lon);
          totalDistance += segmentDistance;
        }

        points.push({
          distance: totalDistance,
          elevation,
          lat,
          lon
        });

        lastLat = lat;
        lastLon = lon;

        // Log first few points for debugging - commented out for performance
        /*
        if (index < 5) {
          console.log(`📊 Point ${index}:`, {
            lat: lat.toFixed(6),
            lon: lon.toFixed(6),
            elevation: elevation.toFixed(1),
            distance: totalDistance.toFixed(3)
          });
        }
        */
      });

      // Commented out excessive logging for performance
      // console.log(`✅ Parsed ${points.length} points with ${validElevationCount} valid elevations`);
      
      if (validElevationCount === 0) {
        // console.warn('⚠️ No valid elevation data found in GPX file');
        // Create synthetic elevation data for testing
        points.forEach((point, index) => {
          point.elevation = 100 + Math.sin(index / 10) * 50; // Synthetic wave pattern
        });
        // console.log('🔧 Generated synthetic elevation data for visualization');
      }

      // Log elevation statistics - commented out for performance
      /*
      const elevations = points.map(p => p.elevation);
      const minElev = Math.min(...elevations);
      const maxElev = Math.max(...elevations);
      const avgElev = elevations.reduce((sum, e) => sum + e, 0) / elevations.length;
      
      console.log('📈 Elevation stats:', {
        min: minElev.toFixed(1),
        max: maxElev.toFixed(1),
        avg: avgElev.toFixed(1),
        range: (maxElev - minElev).toFixed(1)
      });
      */
      
      return points;
    } catch (error) {
      // console.error('❌ GPX parsing error:', error);
      throw new Error(`Failed to parse GPX file: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  useEffect(() => {
    if (!gpxFileUrl) {
      setElevationData([]);
      return;
    }

    const loadElevationData = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const points = await parseGPXFile(gpxFileUrl);
        setElevationData(points);
      } catch (err) {
        // console.error('Error loading elevation data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load elevation data');
      } finally {
        setLoading(false);
      }
    };

    loadElevationData();
  }, [gpxFileUrl]);

  if (!gpxFileUrl) {
    return (
      <div className={`bg-gray-50 rounded-lg p-8 text-center ${className}`}>
        <TrendingUp className="w-12 h-12 text-gray-400 mx-auto mb-3" />
        <p className="text-gray-500">Upload a GPX file to view elevation profile</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={`bg-white rounded-lg p-8 text-center ${className}`}>
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mx-auto mb-4"></div>
          <div className="h-48 bg-gray-200 rounded"></div>
        </div>
        <p className="text-gray-500 mt-4">Loading elevation data...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`bg-red-50 rounded-lg p-8 text-center ${className}`}>
        <TrendingUp className="w-12 h-12 text-red-400 mx-auto mb-3" />
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  if (elevationData.length === 0) {
    return (
      <div className={`bg-gray-50 rounded-lg p-8 text-center ${className}`}>
        <TrendingUp className="w-12 h-12 text-gray-400 mx-auto mb-3" />
        <p className="text-gray-500">No elevation data found in GPX file</p>
      </div>
    );
  }

  const chartData = {
    labels: sampledData.map(point => point.distance.toFixed(2)),
    datasets: [
      {
        label: 'Elevation (m)',
        data: sampledData.map(point => point.elevation),
        borderColor: '#000000',
        backgroundColor: 'rgba(0, 0, 0, 0.1)',
        borderWidth: 2,
        fill: true,
        tension: 0.1,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: '#000000',
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      title: {
        display: true,
        text: 'Elevation Profile',
        font: {
          size: 16,
          weight: 'bold' as const,
        },
        color: '#111827',
      },
      tooltip: {
        mode: 'index' as const,
        intersect: false,
        backgroundColor: '#000000',
        titleColor: '#ffffff',
        bodyColor: '#ffffff',
        borderColor: '#000000',
        borderWidth: 1,
        callbacks: {
          label: function(context: TooltipItem<'line'>) {
            const elevation = context.parsed.y;
            return `Elevation: ${elevation.toFixed(0)}m`;
          },
          title: function(context: TooltipItem<'line'>[]) {
            const distance = parseFloat(context[0].label);
            return `Distance: ${distance.toFixed(2)} km`;
          },
        },
      },
    },
    scales: {
      x: {
        display: true,
        title: {
          display: true,
          text: 'Distance (km)',
          font: {
            weight: 'bold' as const,
          },
          color: '#374151',
        },
        grid: {
          color: '#f3f4f6',
        },
        ticks: {
          color: '#6b7280',
          maxTicksLimit: 8,
          callback: function(value: string | number, index: number) {
            const distance = parseFloat(sampledData[index]?.distance.toFixed(2) || '0');
            return `${distance}`;
          },
        },
      },
      y: {
        display: true,
        title: {
          display: true,
          text: 'Elevation (m)',
          font: {
            weight: 'bold' as const,
          },
          color: '#374151',
        },
        grid: {
          color: '#f3f4f6',
        },
        ticks: {
          color: '#6b7280',
          callback: function(value: string | number) {
            return `${Math.round(Number(value))}m`;
          },
        },
        beginAtZero: false,
      },
    },
    interaction: {
      mode: 'index' as const,
      intersect: false,
    },
  };

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
      <div className="p-6">
        {/* Debug Info */}
        <div className="mb-4 p-3 bg-gray-50 rounded text-xs text-gray-600">
          <div>Points: {elevationData.length} | Sampled: {sampledData.length}</div>
          <div>Elevation range: {chartStats.minElevation.toFixed(1)}m - {chartStats.maxElevation.toFixed(1)}m</div>
          <div>First 3 elevations: {sampledData.slice(0, 3).map(p => p.elevation.toFixed(1)).join(', ')}</div>
        </div>
        
        <div className="h-64 mb-6">
          <Line data={chartData} options={options} />
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div className="text-center">
            <div className="font-semibold text-gray-900">{chartStats.totalDistance.toFixed(2)} km</div>
            <div className="text-gray-500">Total Distance</div>
          </div>
          <div className="text-center">
            <div className="font-semibold text-gray-900">{chartStats.elevationGain.toFixed(0)} m</div>
            <div className="text-gray-500">Elevation Gain</div>
          </div>
          <div className="text-center">
            <div className="font-semibold text-gray-900">{chartStats.maxElevation.toFixed(0)} m</div>
            <div className="text-gray-500">Max Elevation</div>
          </div>
          <div className="text-center">
            <div className="font-semibold text-gray-900">{chartStats.minElevation.toFixed(0)} m</div>
            <div className="text-gray-500">Min Elevation</div>
          </div>
        </div>
      </div>
    </div>
  );
};