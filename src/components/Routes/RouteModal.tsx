import React, { useState, useEffect, useCallback } from 'react';
import { useRoutes } from '../../hooks/useRoutes';
import { useCategories } from '../../hooks/useCategories';
import { ElevationChart } from '../ElevationChart';
import { WaypointViewer } from './WaypointViewer';
import { RouteMapPreview } from './RouteMapPreview';
import { parseGPXWithIdentifiedWaypoints, ParsedGPXData, GPXParser, NavigationWaypoint, MajorPoint, DetectedPOI, GPXWaypoint } from '../../utils/gpxParser';
import { MapboxMatrixService, MatrixCoordinate } from '../../services/mapboxMatrixService';
import { FallbackPOI } from '../../services/fallbackPOIService';
import { X, Upload, Trash2, FileText, ExternalLink, TrendingUp, Edit2, Check, X as XIcon } from 'lucide-react';

import { Database } from '../../lib/supabase';

type Route = Database['public']['Tables']['routes']['Row'];
type GPXPoint = { lat: number; lon: number; elevation: number; time?: Date; distance: number };

interface RouteModalProps {
  route?: Route;
  onClose: () => void;
}

export const RouteModal: React.FC<RouteModalProps> = ({ route, onClose }) => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    distance: '',
    duration: '',
    difficulty: 'easy' as 'easy' | 'intermediate' | 'hard',
    elevation_gain: '',
    max_elevation: '',
    start_point_name: '',
    end_point_name: '',
    category_id: '',
    tags: '',
    images: [] as string[],
    gpx_file_url: '',
    google_maps_url: '',
  });
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingGpx, setUploadingGpx] = useState(false);
  const [processingGpx, setProcessingGpx] = useState(false);
  const [elevationProfile, setElevationProfile] = useState<GPXPoint[]>([]);
  const [navigationWaypoints, setNavigationWaypoints] = useState<NavigationWaypoint[]>([]);
  const [majorPoints, setMajorPoints] = useState<MajorPoint[]>([]);
  const [detectedPOIs, setDetectedPOIs] = useState<DetectedPOI[]>([]);
  const [fallbackPOIs, setFallbackPOIs] = useState<FallbackPOI[]>([]);
  const [identifiedWaypoints, setIdentifiedWaypoints] = useState<GPXWaypoint[]>([]);
  const [showIdentifiedWaypoints, setShowIdentifiedWaypoints] = useState(false);
  const [generatingNavWaypoints, setGeneratingNavWaypoints] = useState(false);
  const [identificationProgress, setIdentificationProgress] = useState({ completed: 0, total: 0, status: '' });
  const [isIdentifying, setIsIdentifying] = useState(false);
  const [editingWaypoint, setEditingWaypoint] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ category: '', name: '' });
  const [error, setError] = useState('');
  const [selectedWaypoints, setSelectedWaypoints] = useState<Set<string>>(new Set());
  const [showWaypointSelection, setShowWaypointSelection] = useState(false);
  
  const { updateRoute, uploadRouteImage, uploadGpxFile, createRouteWithWaypoints, fetchRouteWaypoints } = useRoutes();
  const { categories } = useCategories();

  // Build a single Google Maps URL
  const buildSingleGoogleMapsUrl = useCallback((sortedWaypoints: Array<{lat: number, lon: number, distanceFromStart: number}>): string => {
    const baseUrl = 'https://www.google.com/maps/dir/';
    const origin = `${sortedWaypoints[0].lat.toFixed(6)},${sortedWaypoints[0].lon.toFixed(6)}`;
    const destination = `${sortedWaypoints[sortedWaypoints.length - 1].lat.toFixed(6)},${sortedWaypoints[sortedWaypoints.length - 1].lon.toFixed(6)}`;
    
    // Create waypoints from all points (excluding origin and destination)
    let waypoints: string[] = [];
    if (sortedWaypoints.length > 2) {
      // Only include middle waypoints, excluding first (origin) and last (destination)
      waypoints = sortedWaypoints.slice(1, -1).map(point => 
          `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`
        );
    }
    
    let url = `${baseUrl}${origin}`;
    
    if (waypoints.length > 0) {
      url += `/${waypoints.join('/')}`;
    }
    
    url += `/${destination}`;
    url += `/@${sortedWaypoints[0].lat.toFixed(6)},${sortedWaypoints[0].lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e0`;
    
    console.log(`✅ Generated single Google Maps URL with ${waypoints.length} waypoints + origin + destination = ${waypoints.length + 2} total stops`);
    
    return url;
  }, []);


  // Generate Google Maps URL based on waypoint count logic
  const generateGoogleMapsUrlFromAllWaypoints = useCallback((): string => {
    // Count total parsed waypoints (GPX + Navigation)
    const gpxWaypoints = identifiedWaypoints.filter(wp => wp.category === 'gas_station' || wp.category === 'restaurant' || wp.category === 'coffee_shop' || wp.category === 'unknown');
    const totalParsedWaypoints = gpxWaypoints.length + navigationWaypoints.length;
    
    console.log(`🗺️ Total parsed waypoints (GPX + Navigation): ${totalParsedWaypoints} (${gpxWaypoints.length} GPX + ${navigationWaypoints.length} Navigation)`);
    
    // If total parsed waypoints ≤ 10: Generate Google Maps link with all waypoints
    if (totalParsedWaypoints <= 10) {
      const allWaypoints: Array<{lat: number, lon: number, distanceFromStart: number, id: string, type: string}> = [];
      
      // Add all GPX waypoints (Major + Unknown)
      gpxWaypoints.forEach(wp => {
      allWaypoints.push({
        lat: wp.lat,
        lon: wp.lon,
          distanceFromStart: wp.distanceFromStart || 0,
          id: wp.id,
          type: 'gpx'
      });
    });
    
      // Add all navigation waypoints (since total is ≤ 10)
    navigationWaypoints.forEach(wp => {
      allWaypoints.push({
        lat: wp.lat,
        lon: wp.lon,
          distanceFromStart: wp.distanceFromStart || 0,
          id: `nav_${wp.sequenceNumber}`,
          type: 'navigation'
      });
    });
    
    if (allWaypoints.length === 0) {
      return '';
    }

    // Sort all waypoints by distance from start to ensure correct order
    const sortedWaypoints = [...allWaypoints].sort((a, b) => a.distanceFromStart - b.distanceFromStart);
    
      console.log(`✅ Generating Google Maps URL with ${sortedWaypoints.length} waypoints (≤10 total)`);
      return buildSingleGoogleMapsUrl(sortedWaypoints);
    }
    
    // If total parsed waypoints > 10: Show waypoint selection UI
    console.log(`⚠️ Route has ${totalParsedWaypoints} parsed waypoints - waypoint selection required`);
    setShowWaypointSelection(true);
    
    // Return empty string - user needs to select waypoints
    return '';
  }, [identifiedWaypoints, navigationWaypoints, buildSingleGoogleMapsUrl]);

  // Auto-open waypoint selection when total parsed waypoints > 10
  useEffect(() => {
    const gpxWaypoints = identifiedWaypoints.filter(wp => wp.category === 'gas_station' || wp.category === 'restaurant' || wp.category === 'coffee_shop' || wp.category === 'unknown');
    const totalParsedWaypoints = gpxWaypoints.length + navigationWaypoints.length;
    
    if (totalParsedWaypoints > 10 && !showWaypointSelection) {
      console.log(`🔄 Auto-opening waypoint selection: ${totalParsedWaypoints} parsed waypoints > 10`);
      setShowWaypointSelection(true);
    }
  }, [identifiedWaypoints, navigationWaypoints, showWaypointSelection]);

  // Handle waypoint selection
  const handleWaypointSelection = (waypointId: string) => {
    const newSelection = new Set(selectedWaypoints);
    if (newSelection.has(waypointId)) {
      newSelection.delete(waypointId);
    } else {
      if (newSelection.size < 10) {
        newSelection.add(waypointId);
      }
    }
    setSelectedWaypoints(newSelection);
  };


  useEffect(() => {
    if (route) {
      setFormData({
        name: route.name || '',
        description: route.description || '',
        distance: route.distance?.toString() || '',
        duration: route.duration?.toString() || '',
        difficulty: route.difficulty || 'easy',
        elevation_gain: route.elevation_gain?.toString() || '',
        max_elevation: route.max_elevation?.toString() || '',
        start_point_name: route.start_point_name || '',
        end_point_name: route.end_point_name || '',
        category_id: route.category_id || '',
        tags: route.tags?.join(', ') || '',
        images: route.images || [],
        gpx_file_url: route.gpx_file_url || '',
        google_maps_url: route.google_maps_url || '',
      });
      
      // Fetch waypoints for the route
      const loadWaypoints = async () => {
        try {
          console.log('Loading waypoints for route:', route.id);
          const { navigationWaypoints, majorPoints } = await fetchRouteWaypoints(route.id);
          console.log('Loaded waypoints:', { navigationWaypoints, majorPoints });
          
          // Convert navigation waypoints to the expected format
          const convertedNavWaypoints: NavigationWaypoint[] = navigationWaypoints.map(wp => ({
            sequenceNumber: wp.sequence_number,
            lat: wp.lat,
            lon: wp.lon,
            distanceFromStart: wp.distance_from_start,
            baseDrivingTime: wp.base_driving_time,
            googleMapsWaypointUrl: wp.google_maps_waypoint_url || ''
          }));
          
          // Convert major points to the expected format
          const convertedMajorPoints: MajorPoint[] = majorPoints.map(mp => ({
            id: mp.id,
            type: mp.point_type as 'gas_station' | 'restaurant' | 'coffee_shop' | 'scenic_point' | 'rest_area' | 'custom',
            name: mp.name,
            description: mp.description || undefined,
            lat: mp.lat,
            lon: mp.lon,
            distanceFromStart: mp.distance_from_start,
            baseDrivingTime: mp.base_driving_time,
            stopDuration: mp.stop_duration
          }));
          
          console.log('Converted waypoints:', { convertedNavWaypoints, convertedMajorPoints });
          setNavigationWaypoints(convertedNavWaypoints);
          setMajorPoints(convertedMajorPoints);
          
          
          // Show the waypoints section if we have any waypoints
          if (convertedNavWaypoints.length > 0 || convertedMajorPoints.length > 0) {
            setShowIdentifiedWaypoints(true);
          }
        } catch (error) {
          console.error('Error loading waypoints:', error);
          // Don't show an error to the user, just continue with empty waypoints
        }
      };
      
      loadWaypoints();
    }
  }, [route, fetchRouteWaypoints, generateGoogleMapsUrlFromAllWaypoints]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Ensure we have a valid base_driving_duration
    let baseDrivingDuration = parseInt(formData.duration) || 0;
    if (majorPoints.length > 0 && majorPoints.some(mp => mp.baseDrivingTime > 0)) {
      baseDrivingDuration = Math.max(...majorPoints.map(mp => mp.baseDrivingTime)) || baseDrivingDuration;
    }

    // Build route data object with proper typing
    const routeData = {
      name: formData.name,
      description: formData.description,
      distance: parseFloat(formData.distance) || 0,
      duration: parseInt(formData.duration) || 0,
      difficulty: formData.difficulty,
      elevation_gain: formData.elevation_gain ? parseInt(formData.elevation_gain) : null,
      max_elevation: formData.max_elevation ? parseInt(formData.max_elevation) : null,
      start_point_name: formData.start_point_name || null,
      end_point_name: formData.end_point_name || null,
      elevation_profile: elevationProfile.length > 0 ? elevationProfile as unknown as Record<string, unknown> : null,
      base_driving_duration: baseDrivingDuration,
      category_id: formData.category_id || null,
      tags: formData.tags ? formData.tags.split(',').map(tag => tag.trim()) : [],
      images: formData.images,
      gpx_file_url: formData.gpx_file_url || null,
      google_maps_url: formData.google_maps_url || null,
      // These will be handled separately in the updateRoute function
    };

    console.log('Submitting route data:', routeData);

    // Convert identifiedWaypoints to navigation waypoints if needed
    let finalNavigationWaypoints = navigationWaypoints;
    if ((!navigationWaypoints || navigationWaypoints.length === 0) && identifiedWaypoints.length > 0) {
      // Convert identified waypoints to navigation waypoints format
      const startPoint = identifiedWaypoints.length > 0 ? identifiedWaypoints[0] : null;
      
      finalNavigationWaypoints = identifiedWaypoints.map((waypoint, index) => {
        // Generate proper Google Maps URL if we have a start point
        let googleMapsWaypointUrl = '';
        if (startPoint) {
          const origin = `${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)}`;
          const destination = `${waypoint.lat.toFixed(6)},${waypoint.lon.toFixed(6)}`;
          googleMapsWaypointUrl = `https://www.google.com/maps/dir/${origin}/${destination}/@${startPoint.lat.toFixed(6)},${startPoint.lon.toFixed(6)},13z/data=!3m1!4b1!4m2!4m1!3e0`;
        }
        
        return {
          sequenceNumber: index + 1,
          lat: waypoint.lat,
          lon: waypoint.lon,
          distanceFromStart: waypoint.distanceFromStart || 0,
          baseDrivingTime: waypoint.baseDrivingTime || 0,
          googleMapsWaypointUrl: googleMapsWaypointUrl
        };
      });
    }

    const result = route
      ? await updateRoute(route.id, { 
          ...routeData,
          navigationWaypoints: finalNavigationWaypoints && finalNavigationWaypoints.length > 0 ? finalNavigationWaypoints : undefined,
          majorPoints: majorPoints && majorPoints.length > 0 ? majorPoints : undefined
        })
      : await createRouteWithWaypoints({ 
          ...routeData,
          navigationWaypoints: finalNavigationWaypoints && finalNavigationWaypoints.length > 0 ? finalNavigationWaypoints : undefined,
          majorPoints: majorPoints && majorPoints.length > 0 ? majorPoints : undefined
        });

    if (result.error) {
      console.error('Route submission error:', result.error);
      // Show a more user-friendly error message
      const errorMessage = result.error.includes('constraint') 
        ? 'Invalid data provided. Please check all fields are correctly filled.'
        : result.error.includes('permission') 
        ? 'Permission denied. Please check your account permissions.'
        : result.error;
      setError(errorMessage);
    } else {
      onClose();
    }
    
    setLoading(false);
  };

  const handleEditWaypoint = (waypoint: GPXWaypoint) => {
    setEditingWaypoint(waypoint.id);
    setEditForm({
      category: waypoint.category || 'unknown',
      name: waypoint.identifiedName || waypoint.name || ''
    });
  };

  const handleSaveWaypoint = async (waypointId: string) => {
    const waypoint = identifiedWaypoints.find(w => w.id === waypointId);
    if (!waypoint) return;

    // Update the waypoint in the local state
    const updatedWaypoints = identifiedWaypoints.map(w => {
      if (w.id === waypointId) {
        // Normalize category to match our expected format
        let normalizedCategory: 'gas_station' | 'restaurant' | 'coffee_shop' | 'unknown' = 'unknown';
        const categoryLower = editForm.category.toLowerCase();
        
        if (categoryLower.includes('gas') || categoryLower.includes('fuel') || categoryLower.includes('station')) {
          normalizedCategory = 'gas_station';
        } else if (categoryLower.includes('restaurant') || categoryLower.includes('dining') || categoryLower.includes('steakhouse')) {
          normalizedCategory = 'restaurant';
        } else if (categoryLower.includes('coffee') || categoryLower.includes('cafe')) {
          normalizedCategory = 'coffee_shop';
        }
        
        return {
          ...w,
          category: normalizedCategory,
          identifiedName: editForm.name,
          name: editForm.name
        };
      }
      return w;
    });

    setIdentifiedWaypoints(updatedWaypoints);

    // Manual corrections disabled - keeping solution purely API-driven

    // Recalculate travel times after editing waypoint
    console.log('🔄 Recalculating travel times after waypoint edit...');
    const waypointsWithUpdatedTimes = await calculateAccurateTravelTimes(updatedWaypoints);
    setIdentifiedWaypoints(waypointsWithUpdatedTimes);
    
    // Update major points - ONLY major waypoints (exclude unknown for UI display)
    const majorWaypoints = waypointsWithUpdatedTimes
      .filter(w => w.category !== 'unknown') // Only show major waypoints in UI
      .map(w => {
        // Normalize category for major points
        let normalizedType: 'gas_station' | 'restaurant' | 'coffee_shop' = 'gas_station';
        if (w.category === 'restaurant') {
          normalizedType = 'restaurant';
        } else if (w.category === 'coffee_shop') {
          normalizedType = 'coffee_shop';
        }
        
        return {
          id: w.id,
          type: normalizedType,
          name: w.identifiedName || w.name || `Waypoint ${w.sequenceNumber}`,
          description: w.description || null,
          lat: w.lat,
          lon: w.lon,
          distanceFromStart: w.distanceFromStart || 0,
          baseDrivingTime: w.baseDrivingTime || 0,
          stopDuration: w.category === 'gas_station' ? 10 : 
                       w.category === 'restaurant' ? 60 : 
                       w.category === 'coffee_shop' ? 15 : 5
        };
      }) as MajorPoint[];
    
    setMajorPoints(majorWaypoints);
    
    
    setEditingWaypoint(null);
  };

  const handleCancelEdit = () => {
    setEditingWaypoint(null);
    setEditForm({ category: '', name: '' });
  };

  const calculateAccurateTravelTimes = async (waypoints: GPXWaypoint[]) => {
    if (waypoints.length < 2) return waypoints;

    try {
      console.log('🚗 Calculating accurate travel times using Mapbox Matrix API...');
      
      // Convert waypoints to matrix coordinates
      const matrixCoordinates: MatrixCoordinate[] = waypoints.map(wp => ({
        lat: wp.lat,
        lon: wp.lon,
        name: wp.name || `Waypoint ${wp.sequenceNumber}`
      }));

      // Calculate travel times from start to each waypoint
      const matrixResults = await MapboxMatrixService.calculateTravelMatrix(
        matrixCoordinates,
        'driving'
      );

      // Update waypoints with accurate travel times
      const updatedWaypoints = waypoints.map((waypoint, index) => {
        if (index === 0) {
          // First waypoint is the start point
          return {
            ...waypoint,
            baseDrivingTime: 0,
            distanceFromStart: 0
          };
        }

        const matrixResult = matrixResults.find(result => result.toIndex === index);
        if (matrixResult) {
          return {
            ...waypoint,
            baseDrivingTime: matrixResult.duration,
            distanceFromStart: matrixResult.distance / 1000 // convert to km
          };
        }

        return waypoint;
      });

      console.log('✅ Travel times updated with Mapbox Matrix API results');
      return updatedWaypoints;

    } catch (error) {
      console.error('⚠️ Failed to calculate accurate travel times:', error);
      console.log('🔄 Using fallback time calculations');
      return waypoints;
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const { url, error } = await uploadRouteImage(file);
    
    if (error) {
      setError(error);
    } else if (url) {
      setFormData(prev => ({
        ...prev,
        images: [...prev.images, url]
      }));
    }
    
    setUploading(false);
  };

  const processGpxData = async (gpxUrl: string) => {
    try {
      setProcessingGpx(true);
      setIsIdentifying(true);
      
      // Get GPX content
      const response = await fetch(gpxUrl);
      const gpxText = await response.text();
      
      console.log('🚀 Starting enhanced GPX processing with waypoint identification');
      
      // Use the new enhanced parser with progress tracking
      const gpxData: ParsedGPXData = await parseGPXWithIdentifiedWaypoints(
        gpxText,
        (completed, total, status) => {
          setIdentificationProgress({ completed, total, status });
        }
      );
      
      console.log('✅ Enhanced GPX processing complete:', gpxData);
      
      // Parse GPX for elevation profile using legacy parser
      const legacyGpxStats = await GPXParser.parseGPXFromUrl(gpxUrl);
      setElevationProfile(legacyGpxStats.points);
      
      // Convert to legacy format for backward compatibility
      const legacyWaypoints: GPXWaypoint[] = gpxData.waypoints.map((wp, index) => {
        // Normalize category to match our expected format
        let normalizedCategory: 'gas_station' | 'restaurant' | 'coffee_shop' | 'unknown' = 'unknown';
        const categoryLower = wp.category.toLowerCase();
        
        if (categoryLower.includes('gas') || categoryLower.includes('fuel') || categoryLower.includes('station')) {
          normalizedCategory = 'gas_station';
        } else if (categoryLower.includes('restaurant') || categoryLower.includes('dining') || categoryLower.includes('steakhouse')) {
          normalizedCategory = 'restaurant';
        } else if (categoryLower.includes('coffee') || categoryLower.includes('cafe')) {
          normalizedCategory = 'coffee_shop';
        }
        
        return {
          id: `wpt_${index + 1}`,
          name: wp.name,
          description: wp.description,
          lat: wp.lat,
          lon: wp.lon,
          sequenceNumber: index + 1,
          distanceFromStart: (wp.drivingDistanceFromStart || 0) / 1000, // Convert meters to km
          baseDrivingTime: wp.drivingTimeFromStart || 0,
          category: normalizedCategory,
          identifiedName: wp.name,
          identifiedAddress: wp.name || `${wp.lat.toFixed(4)}, ${wp.lon.toFixed(4)}`,
          confidence: wp.confidence === 'high' ? 0.9 : wp.confidence === 'medium' ? 0.7 : wp.confidence === 'low' ? 0.5 : 0.1
        };
      });
      
      
      // Only update empty fields to avoid overwriting user input
      setFormData(prev => ({
        ...prev,
        distance: prev.distance || legacyGpxStats.totalDistance.toString(),
        duration: prev.duration || legacyGpxStats.duration.toString(),
        elevation_gain: prev.elevation_gain || legacyGpxStats.elevationGain.toString(),
        max_elevation: prev.max_elevation || legacyGpxStats.maxElevation.toString(),
        start_point_name: prev.start_point_name || legacyGpxStats.startPointName || (gpxData.waypoints[0]?.name || 'Start'),
        end_point_name: prev.end_point_name || legacyGpxStats.endPointName || (gpxData.waypoints[gpxData.waypoints.length - 1]?.name || 'End'),
        google_maps_url: prev.google_maps_url, // Keep existing URL, don't auto-generate
      }));
      
      // Calculate accurate travel times using Mapbox Matrix API
      console.log('🚗 Calculating accurate travel times for waypoints...');
      const waypointsWithAccurateTimes = await calculateAccurateTravelTimes(legacyWaypoints);
      
      // Store identified waypoints with accurate travel times
      setIdentifiedWaypoints(waypointsWithAccurateTimes);
      setShowIdentifiedWaypoints(gpxData.waypoints.length > 0);
      
      // Update major points with ONLY major waypoints (exclude unknown for UI display)
      const initialMajorPoints = waypointsWithAccurateTimes
        .filter(w => w.category !== 'unknown') // Only show major waypoints in UI
        .map(w => {
          // Normalize category for major points
          let normalizedType: 'gas_station' | 'restaurant' | 'coffee_shop' = 'gas_station';
          if (w.category === 'restaurant') {
            normalizedType = 'restaurant';
          } else if (w.category === 'coffee_shop') {
            normalizedType = 'coffee_shop';
          }
          
          return {
            id: w.id,
            type: normalizedType,
            name: w.identifiedName || w.name || `Waypoint ${w.sequenceNumber}`,
            description: w.description || null,
            lat: w.lat,
            lon: w.lon,
            distanceFromStart: w.distanceFromStart || 0,
            baseDrivingTime: w.baseDrivingTime || 0,
            stopDuration: w.category === 'gas_station' ? 10 : 
                         w.category === 'restaurant' ? 60 : 
                         w.category === 'coffee_shop' ? 15 : 5
          };
        }) as MajorPoint[];
      
      setMajorPoints(initialMajorPoints);
      
      
      // Keep existing navigation waypoints and POIs
      // setNavigationWaypoints([]); // Don't clear - keep existing navigation waypoints
      setDetectedPOIs([]);
      setFallbackPOIs([]);
      
      console.log(`🎯 Found ${gpxData.waypoints.length} waypoints in GPX file`);
      const identifiedCount = gpxData.waypoints.filter(w => w.confidence !== 'none').length;
      console.log(`✅ Successfully identified ${identifiedCount} waypoints`);
      
      // Log category breakdown
      const categories = gpxData.waypoints.reduce((acc, wp) => {
        acc[wp.category] = (acc[wp.category] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      console.log('Categories found:', categories);
      
    } catch (err) {
      console.error('💥 Error processing GPX:', err);
      setError(err instanceof Error ? err.message : 'Failed to process GPX file');
    } finally {
      setProcessingGpx(false);
      setIsIdentifying(false);
      setIdentificationProgress({ completed: 0, total: 0, status: '' });
    }
  };
  
  const generateNavigationWaypoints = async () => {
    if (!formData.gpx_file_url) return;
    
    try {
      setGeneratingNavWaypoints(true);
      
      const response = await fetch(formData.gpx_file_url);
      const gpxText = await response.text();
      
      const navWaypoints = await GPXParser.generateNavigationWaypointsFromRoute(
        gpxText,
        formData.difficulty
      );
      
      setNavigationWaypoints(navWaypoints);
      console.log(`Generated ${navWaypoints.length} navigation waypoints every 5 miles`);
      
      
    } catch (err) {
      console.error('Error generating navigation waypoints:', err);
      setError(err instanceof Error ? err.message : 'Failed to generate navigation waypoints');
    } finally {
      setGeneratingNavWaypoints(false);
    }
  };

  const reAnalyzeGpx = async () => {
    if (!formData.gpx_file_url) return;
    
    try {
      setProcessingGpx(true);
      const gpxStats = await GPXParser.parseGPXFromUrl(formData.gpx_file_url);
      
      // Force update all fields
      setFormData(prev => ({
        ...prev,
        distance: gpxStats.totalDistance.toString(),
        duration: gpxStats.duration.toString(),
        elevation_gain: gpxStats.elevationGain.toString(),
        max_elevation: gpxStats.maxElevation.toString(),
        start_point_name: gpxStats.startPointName || '',
        end_point_name: gpxStats.endPointName || '',
        google_maps_url: prev.google_maps_url, // Keep existing URL, don't auto-generate
      }));
      
      setElevationProfile(gpxStats.points);
      
    } catch (err) {
      console.error('Error re-analyzing GPX:', err);
      setError(err instanceof Error ? err.message : 'Failed to re-analyze GPX file');
    } finally {
      setProcessingGpx(false);
    }
  };

  const handleGpxUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.gpx')) {
      setError('Please select a valid GPX file');
      return;
    }

    setUploadingGpx(true);
    const { url, error } = await uploadGpxFile(file);
    
    if (error) {
      setError(error);
    } else if (url) {
      setFormData(prev => ({
        ...prev,
        gpx_file_url: url
      }));
      
      // Automatically process the GPX file
      await processGpxData(url);
    }
    
    setUploadingGpx(false);
  };

  const removeImage = (index: number) => {
    setFormData(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
          <h2 className="text-xl font-semibold text-gray-900">
            {route ? 'Edit Route' : 'Add Route'}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Basic Information */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium text-gray-900">Basic Information</h3>
              
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
                  Route Name *
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                  placeholder="Enter route name"
                />
              </div>

              <div>
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  id="description"
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                  placeholder="Enter route description"
                />
              </div>

              <div>
                <label htmlFor="category_id" className="block text-sm font-medium text-gray-700 mb-2">
                  Category
                </label>
                <select
                  id="category_id"
                  name="category_id"
                  value={formData.category_id}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                >
                  <option value="">Select a category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tags" className="block text-sm font-medium text-gray-700 mb-2">
                  Tags
                </label>
                <input
                  id="tags"
                  name="tags"
                  type="text"
                  value={formData.tags}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                  placeholder="hiking, scenic, family-friendly (comma-separated)"
                />
              </div>
            </div>

            {/* Route Details */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium text-gray-900">Route Details</h3>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="distance" className="block text-sm font-medium text-gray-700 mb-2">
                    Distance (km) *
                  </label>
                  <input
                    id="distance"
                    name="distance"
                    type="number"
                    step="0.1"
                    value={formData.distance}
                    onChange={handleChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                    placeholder="0.0"
                  />
                </div>

                <div>
                  <label htmlFor="duration" className="block text-sm font-medium text-gray-700 mb-2">
                    Duration (minutes) *
                  </label>
                  <input
                    id="duration"
                    name="duration"
                    type="number"
                    value={formData.duration}
                    onChange={handleChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                    placeholder="60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="difficulty" className="block text-sm font-medium text-gray-700 mb-2">
                    Difficulty *
                  </label>
                  <select
                    id="difficulty"
                    name="difficulty"
                    value={formData.difficulty}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="easy">Easy</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="elevation_gain" className="block text-sm font-medium text-gray-700 mb-2">
                    Elevation Gain (m)
                  </label>
                  <input
                    id="elevation_gain"
                    name="elevation_gain"
                    type="number"
                    value={formData.elevation_gain}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                    placeholder="0"
                  />
                </div>

                <div>
                  <label htmlFor="max_elevation" className="block text-sm font-medium text-gray-700 mb-2">
                    Max Elevation (m)
                  </label>
                  <input
                    id="max_elevation"
                    name="max_elevation"
                    type="number"
                    value={formData.max_elevation}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                    placeholder="0"
                  />
                </div>
              </div>

              {/* Start and End Points */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="start_point_name" className="block text-sm font-medium text-gray-700 mb-2">
                    Start Point
                  </label>
                  <input
                    id="start_point_name"
                    name="start_point_name"
                    type="text"
                    value={formData.start_point_name}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                    placeholder="Starting location"
                  />
                </div>

                <div>
                  <label htmlFor="end_point_name" className="block text-sm font-medium text-gray-700 mb-2">
                    End Point
                  </label>
                  <input
                    id="end_point_name"
                    name="end_point_name"
                    type="text"
                    value={formData.end_point_name}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                    placeholder="Ending location"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Images Section */}
          <div>
            <h3 className="text-lg font-medium text-gray-900 mb-4">Route Images</h3>
            
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center mb-4">
              <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
              <p className="text-sm text-gray-600 mb-2">Upload route images</p>
              <label className="bg-black text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors cursor-pointer inline-block">
                {uploading ? 'Uploading...' : 'Choose Image'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>

            {formData.images.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {formData.images.map((imageUrl, index) => (
                  <div key={index} className="relative">
                    <img
                      src={imageUrl}
                      alt={`Route image ${index + 1}`}
                      className="w-full h-24 object-cover rounded-lg border border-gray-200"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full hover:bg-red-600 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Identified Waypoints Section */}
            {showIdentifiedWaypoints && (
              <div className="mt-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-medium text-gray-900">Route Waypoints</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={generateNavigationWaypoints}
                      disabled={generatingNavWaypoints}
                      className="bg-blue-600 text-white px-4 py-2 text-sm rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                    >
                      {generatingNavWaypoints ? 'Generating...' : 'Generate 5-Mile Waypoints'}
                    </button>
                  </div>
                </div>
                
                {identifiedWaypoints.length > 0 ? (
                  <div className="bg-gray-50 rounded-lg p-4">
                    <div className="grid gap-2 max-h-60 overflow-y-auto">
                      {identifiedWaypoints.map((waypoint) => {
                        const categoryIcons = {
                          gas_station: '⛽',
                          restaurant: '🍽️',
                          coffee_shop: '☕',
                          unknown: '📍'
                        };
                        
                        const categoryColors = {
                          gas_station: 'text-red-600 bg-red-50',
                          restaurant: 'text-orange-600 bg-orange-50',
                          coffee_shop: 'text-yellow-600 bg-yellow-50',
                          unknown: 'text-gray-600 bg-gray-50'
                        };
                        
                        const currentCategory = waypoint.category || 'unknown';
                        const isEditing = editingWaypoint === waypoint.id;
                        
                        return (
                          <div key={waypoint.id} className="flex items-center justify-between p-3 bg-white rounded border">
                            <div className="flex items-center gap-3">
                              <span className={`px-2 py-1 rounded text-sm font-medium ${categoryColors[currentCategory as keyof typeof categoryColors]}`}>
                                {categoryIcons[currentCategory as keyof typeof categoryIcons]} {currentCategory.replace('_', ' ').toUpperCase()}
                              </span>
                              <div className="flex-1">
                                {isEditing ? (
                                  <div className="space-y-2">
                                    <select
                                      value={editForm.category}
                                      onChange={(e) => setEditForm(prev => ({ ...prev, category: e.target.value }))}
                                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-black"
                                    >
                                      <option value="gas_station">⛽ Gas Station</option>
                                      <option value="restaurant">🍽️ Restaurant</option>
                                      <option value="coffee_shop">☕ Coffee Shop</option>
                                      <option value="unknown">📍 Unknown</option>
                                    </select>
                                    <input
                                      type="text"
                                      value={editForm.name}
                                      onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-black"
                                      placeholder="Enter waypoint name"
                                    />
                                  </div>
                                ) : (
                                  <div>
                                    <div className="font-medium text-gray-900">
                                      {waypoint.identifiedName || waypoint.name || `Waypoint ${waypoint.sequenceNumber}`}
                                    </div>
                                    {waypoint.identifiedAddress && (
                                      <div className="text-sm text-gray-600">{waypoint.identifiedAddress}</div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="text-right text-sm text-gray-500">
                                <div>{waypoint.distanceFromStart.toFixed(1)} km</div>
                                <div>{Math.round(waypoint.baseDrivingTime)} min</div>
                              </div>
                              {isEditing ? (
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveWaypoint(waypoint.id)}
                                    className="p-1 text-green-600 hover:text-green-800 transition-colors"
                                    title="Save changes"
                                  >
                                    <Check className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleCancelEdit}
                                    className="p-1 text-gray-600 hover:text-gray-800 transition-colors"
                                    title="Cancel editing"
                                  >
                                    <XIcon className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleEditWaypoint(waypoint)}
                                  className="p-1 text-blue-600 hover:text-blue-800 transition-colors"
                                  title="Edit waypoint"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    
                    {/* Progress indicator during identification */}
                    {isIdentifying && (
                      <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded">
                        <div className="text-blue-800 text-sm font-medium mb-2">
                          🔍 {identificationProgress.status}
                        </div>
                        {identificationProgress.total > 0 && (
                          <div className="w-full bg-blue-200 rounded-full h-2">
                            <div 
                              className="bg-blue-600 h-2 rounded-full transition-all duration-300" 
                              style={{ width: `${(identificationProgress.completed / identificationProgress.total) * 100}%` }}
                            ></div>
                          </div>
                        )}
                        <div className="text-blue-700 text-xs mt-1">
                          {identificationProgress.completed} of {identificationProgress.total} waypoints processed
                        </div>
                      </div>
                    )}
                    
                    {navigationWaypoints.length > 0 && (
                      <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded">
                        <div className="text-blue-800 text-sm font-medium">
                          ✅ Generated {navigationWaypoints.length} navigation waypoints every 5 miles
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-amber-50 rounded-lg p-4 border border-amber-200">
                    <div className="text-amber-800 text-sm font-medium mb-2">
                      📍 No Waypoints Found in GPX File
                    </div>
                    <div className="text-amber-700 text-sm mb-3">
                      This GPX file contains only track points (route path) but no waypoints. You can:
                    </div>
                    <div className="space-y-2">
                      <div className="text-amber-700 text-sm">
                        • Generate navigation waypoints every 5 miles using the button above
                      </div>
                      <div className="text-amber-700 text-sm">
                        • Or manually add waypoints to your GPX file using GPS software
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}


            {/* Interactive Map Preview */}
            {(navigationWaypoints.length > 0 || detectedPOIs.length > 0 || fallbackPOIs.length > 0 || identifiedWaypoints.length > 0 || elevationProfile.length > 0) && (
              <div className="mt-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Route Map</h3>
                
                {/* Mapbox Token Info Banner */}
                {import.meta.env.VITE_MAPBOX_ACCESS_TOKEN === 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw' && (
                  <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="text-blue-800 text-sm font-medium mb-1">
                      🗺️ Interactive Maps Available
                    </div>
                    <div className="text-blue-700 text-sm">
                      Get a free Mapbox token at <a href="https://mapbox.com" target="_blank" rel="noopener noreferrer" className="underline">mapbox.com</a> for interactive maps with satellite imagery, zoom, and click interactions.
                    </div>
                  </div>
                )}
                
                <RouteMapPreview
                  navigationWaypoints={navigationWaypoints}
                  majorPoints={majorPoints}
                  detectedPOIs={detectedPOIs}
                  fallbackPOIs={fallbackPOIs}
                  identifiedWaypoints={identifiedWaypoints}
                  routePoints={elevationProfile.map(p => ({ lat: p.lat, lon: p.lon }))}
                  className="mb-6"
                />
              </div>
            )}

            {/* Waypoint and POI Viewer */}
            {(navigationWaypoints.length > 0 || majorPoints.length > 0 || detectedPOIs.length > 0 || fallbackPOIs.length > 0) && (
              <div className="mt-6">
                <WaypointViewer
                  navigationWaypoints={navigationWaypoints}
                  majorPoints={majorPoints}
                  gpxPoints={elevationProfile}
                />
                
                {/* Detected POIs Section */}
                {detectedPOIs.length > 0 && (
                  <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                    <h4 className="text-md font-medium text-blue-900 mb-3">
                      🤖 Auto-Detected Points of Interest ({detectedPOIs.length})
                    </h4>
                    <div className="text-sm text-blue-700 mb-2">
                      These POIs were automatically detected near your route waypoints using Mapbox.
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {detectedPOIs.slice(0, 10).map((poi) => (
                        <div key={poi.id} className="flex items-center justify-between p-2 bg-white rounded border">
                          <div>
                            <span className="font-medium">{poi.name}</span>
                            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full ml-2">
                              {poi.category.replace('_', ' ')}
                            </span>
                            <div className="text-xs text-gray-500 mt-1">
                              {poi.distanceFromWaypoint}m from waypoint {poi.nearestWaypointSequence}
                            </div>
                          </div>
                          <div className="text-right text-xs text-gray-600">
                            <div>{poi.distanceFromStart.toFixed(1)} km</div>
                            <div>{Math.round(poi.baseDrivingTime)} min</div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {detectedPOIs.length > 10 && (
                      <div className="text-xs text-blue-600 mt-2">
                        Showing first 10 of {detectedPOIs.length} detected POIs
                      </div>
                    )}
                  </div>
                )}
                
                {/* Fallback POIs Section */}
                {fallbackPOIs.length > 0 && (
                  <div className="mt-4 p-4 bg-amber-50 rounded-lg">
                    <h4 className="text-md font-medium text-amber-900 mb-3">
                      🎯 Strategic Route Points ({fallbackPOIs.length})
                    </h4>
                    <div className="text-sm text-amber-700 mb-2">
                      {detectedPOIs.length > 0 
                        ? "Additional strategic stops to ensure adequate route coverage."
                        : "Strategic stops generated when automatic detection is unavailable."
                      }
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {fallbackPOIs.slice(0, 10).map((poi) => (
                        <div key={poi.id} className="flex items-center justify-between p-2 bg-white rounded border">
                          <div>
                            <span className="font-medium">{poi.name}</span>
                            <span className="text-xs bg-amber-100 text-amber-800 px-2 py-1 rounded-full ml-2">
                              {poi.category.replace('_', ' ')}
                            </span>
                            <div className="text-xs text-gray-500 mt-1">
                              Strategic placement - {poi.source === 'strategic' ? 'Route optimization' : 'Fallback coverage'}
                            </div>
                          </div>
                          <div className="text-right text-xs text-gray-600">
                            <div>{poi.distanceFromStart.toFixed(1)} km</div>
                            <div>{Math.round(poi.baseDrivingTime)} min</div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {fallbackPOIs.length > 10 && (
                      <div className="text-xs text-amber-600 mt-2">
                        Showing first 10 of {fallbackPOIs.length} strategic POIs
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Elevation Chart */}
            {formData.gpx_file_url && (
              <div>
                <h3 className="text-lg font-medium text-gray-900 mb-4">Elevation Profile</h3>
                <ElevationChart gpxFileUrl={formData.gpx_file_url} />
              </div>
            )}

            {/* GPX File Upload */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">Route Data</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    GPX File
                  </label>
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
                    <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-600 mb-2">Upload GPX route file</p>
                    <label className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors cursor-pointer inline-block">
                      {uploadingGpx ? 'Uploading...' : processingGpx ? 'Processing...' : 'Choose GPX File'}
                      <input
                        type="file"
                        accept=".gpx"
                        onChange={handleGpxUpload}
                        className="hidden"
                        disabled={uploadingGpx || processingGpx}
                      />
                    </label>
                    {formData.gpx_file_url && (
                      <div className="mt-2 space-y-2">
                        <a
                          href={formData.gpx_file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-green-600 hover:text-green-700 text-sm flex items-center justify-center space-x-1"
                        >
                          <FileText className="w-4 h-4" />
                          <span>GPX file uploaded</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={reAnalyzeGpx}
                          disabled={processingGpx}
                          className="text-blue-600 hover:text-blue-700 text-sm flex items-center justify-center space-x-1 disabled:opacity-50"
                        >
                          <TrendingUp className="w-4 h-4" />
                          <span>{processingGpx ? 'Processing...' : 'Re-analyze GPX'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Waypoint Selection Modal for routes with >10 waypoints */}
                {showWaypointSelection && (
                  <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="text-lg font-medium text-blue-900">
                        🗺️ Select Waypoints for Google Maps Link
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowWaypointSelection(false)}
                        className="text-blue-600 hover:text-blue-800"
                        title="Close waypoint selection"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    
                    <div className="text-sm text-blue-700 mb-4">
                      Your route has more than 10 parsed waypoints (GPX + Navigation). Please select up to 10 waypoints to generate a Google Maps link.
                      Selected: {selectedWaypoints.size}/10
                    </div>

                    <div className="space-y-4 max-h-96 overflow-y-auto">
                      {/* GPX Waypoints Section */}
                      {identifiedWaypoints.length > 0 && (
                        <div>
                          <h5 className="font-medium text-blue-900 mb-2">GPX Waypoints</h5>
                          <div className="space-y-2">
                            {identifiedWaypoints.map((waypoint) => {
                              const categoryIcons = {
                                gas_station: '⛽',
                                restaurant: '🍽️',
                                coffee_shop: '☕',
                                unknown: '📍'
                              };
                              
                              const categoryColors = {
                                gas_station: 'text-red-600 bg-red-50',
                                restaurant: 'text-orange-600 bg-orange-50',
                                coffee_shop: 'text-yellow-600 bg-yellow-50',
                                unknown: 'text-gray-600 bg-gray-50'
                              };
                              
                              const currentCategory = waypoint.category || 'unknown';
                              const isSelected = selectedWaypoints.has(waypoint.id);
                              const canSelect = selectedWaypoints.size < 10 || isSelected;
                              
                              return (
                                <div 
                                  key={waypoint.id} 
                                  className={`flex items-center justify-between p-3 bg-white rounded border cursor-pointer transition-colors ${
                                    isSelected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                                  } ${!canSelect ? 'opacity-50 cursor-not-allowed' : ''}`}
                                  onClick={() => canSelect && handleWaypointSelection(waypoint.id)}
                                >
                                  <div className="flex items-center gap-3">
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => canSelect && handleWaypointSelection(waypoint.id)}
                                      disabled={!canSelect}
                                      className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                                    />
                                    <span className={`px-2 py-1 rounded text-sm font-medium ${categoryColors[currentCategory as keyof typeof categoryColors]}`}>
                                      {categoryIcons[currentCategory as keyof typeof categoryIcons]} {currentCategory.replace('_', ' ').toUpperCase()}
                                    </span>
                                    <div>
                                      <div className="font-medium text-gray-900">
                                        {waypoint.identifiedName || waypoint.name || `Waypoint ${waypoint.sequenceNumber}`}
                                      </div>
                                      {waypoint.identifiedAddress && (
                                        <div className="text-sm text-gray-600">{waypoint.identifiedAddress}</div>
                                      )}
                                    </div>
                                  </div>
                                  <div className="text-right text-sm text-gray-500">
                                    <div>{waypoint.distanceFromStart.toFixed(1)} km</div>
                                    <div>{Math.round(waypoint.baseDrivingTime)} min</div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Navigation Waypoints Section */}
                      {navigationWaypoints.length > 0 && (
                        <div>
                          <h5 className="font-medium text-blue-900 mb-2">Navigation Waypoints (5-mile intervals)</h5>
                          <div className="space-y-2">
                            {navigationWaypoints.map((waypoint) => {
                              const waypointId = `nav_${waypoint.sequenceNumber}`;
                              const isSelected = selectedWaypoints.has(waypointId);
                              const canSelect = selectedWaypoints.size < 10 || isSelected;
                              
                              return (
                                <div 
                                  key={waypointId} 
                                  className={`flex items-center justify-between p-3 bg-white rounded border cursor-pointer transition-colors ${
                                    isSelected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                                  } ${!canSelect ? 'opacity-50 cursor-not-allowed' : ''}`}
                                  onClick={() => canSelect && handleWaypointSelection(waypointId)}
                                >
                                  <div className="flex items-center gap-3">
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => canSelect && handleWaypointSelection(waypointId)}
                                      disabled={!canSelect}
                                      className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                                    />
                                    <span className="px-2 py-1 rounded text-sm font-medium text-blue-600 bg-blue-50">
                                      🧭 NAVIGATION
                                    </span>
                                    <div>
                                      <div className="font-medium text-gray-900">
                                        Navigation Point {waypoint.sequenceNumber}
                                      </div>
                                      <div className="text-sm text-gray-600">
                                        {waypoint.distanceFromStart.toFixed(1)} km from start
                                      </div>
                                    </div>
                                  </div>
                                  <div className="text-right text-sm text-gray-500">
                                    <div>{waypoint.distanceFromStart.toFixed(1)} km</div>
                                    <div>{Math.round(waypoint.baseDrivingTime)} min</div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-blue-200">
                      <button
                        type="button"
                        onClick={() => {
                          const allWaypoints: Array<{lat: number, lon: number, distanceFromStart: number}> = [];
                          
                          // Add selected GPX waypoints
                          identifiedWaypoints.forEach(wp => {
                            if (selectedWaypoints.has(wp.id)) {
                              allWaypoints.push({
                                lat: wp.lat,
                                lon: wp.lon,
                                distanceFromStart: wp.distanceFromStart || 0
                              });
                            }
                          });
                          
                          // Add selected navigation waypoints
                          navigationWaypoints.forEach(wp => {
                            if (selectedWaypoints.has(`nav_${wp.sequenceNumber}`)) {
                              allWaypoints.push({
                                lat: wp.lat,
                                lon: wp.lon,
                                distanceFromStart: wp.distanceFromStart || 0
                              });
                            }
                          });
                          
                          if (allWaypoints.length > 0) {
                            // Sort all waypoints by distance from start to ensure correct order
                            const sortedWaypoints = [...allWaypoints].sort((a, b) => a.distanceFromStart - b.distanceFromStart);
                            const url = buildSingleGoogleMapsUrl(sortedWaypoints);
                            
                            if (url) {
                              setFormData(prev => ({
                                ...prev,
                                google_maps_url: url
                              }));
                              // Keep selection open so user can modify waypoints if needed
                            }
                          }
                        }}
                        disabled={selectedWaypoints.size === 0}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Generate Google Maps Link ({selectedWaypoints.size} selected)
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="google_maps_url" className="block text-sm font-medium text-gray-700 mb-2">
                    Google Maps Link
                  </label>
                  <div className="space-y-3">
                  <div className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50">
                    {formData.google_maps_url ? (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-700 truncate mr-2">
                          {formData.google_maps_url}
                        </span>
                        <a
                          href={formData.google_maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:text-blue-800 flex items-center"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    ) : (
                      <span className="text-sm text-gray-500">
                          No Google Maps link generated yet
                      </span>
                    )}
                    </div>
                    
                    <button
                      type="button"
                      onClick={() => {
                        setShowWaypointSelection(true);
                      }}
                      className="w-full bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors"
                    >
                      Select Waypoints & Generate Google Maps Link
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Opens waypoint selection to choose up to 10 waypoints from all parsed waypoints (GPX + Navigation) for the Google Maps link.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex space-x-3 pt-6 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-100 text-gray-900 py-3 px-4 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-black text-white py-3 px-4 rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Saving...' : route ? 'Update Route' : 'Create Route'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};