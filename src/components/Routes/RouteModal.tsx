import React, { useState, useEffect } from 'react';
import { useRoutes } from '../../hooks/useRoutes';
import { useCategories } from '../../hooks/useCategories';
import { ElevationChart } from '../ElevationChart';
import { GPXParser } from '../../utils/gpxParser';
import { X, Upload, Trash2, FileText, ExternalLink, TrendingUp } from 'lucide-react';

interface RouteModalProps {
  route?: any;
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
  const [elevationProfile, setElevationProfile] = useState<any[]>([]);
  const [error, setError] = useState('');
  
  const { createRoute, updateRoute, uploadRouteImage, uploadGpxFile } = useRoutes();
  const { categories } = useCategories();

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
    }
  }, [route]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const routeData = {
      name: formData.name,
      description: formData.description,
      distance: parseFloat(formData.distance),
      duration: parseInt(formData.duration),
      difficulty: formData.difficulty,
      elevation_gain: formData.elevation_gain ? parseInt(formData.elevation_gain) : null,
      max_elevation: formData.max_elevation ? parseInt(formData.max_elevation) : null,
      start_point_name: formData.start_point_name || null,
      end_point_name: formData.end_point_name || null,
      elevation_profile: elevationProfile.length > 0 ? elevationProfile : null,
      category_id: formData.category_id || null,
      tags: formData.tags ? formData.tags.split(',').map(tag => tag.trim()) : [],
      images: formData.images,
      gpx_file_url: formData.gpx_file_url || null,
      google_maps_url: formData.google_maps_url || null,
    };

    const result = route
      ? await updateRoute(route.id, routeData)
      : await createRoute(routeData);

    if (result.error) {
      setError(result.error);
    } else {
      onClose();
    }
    
    setLoading(false);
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
      const gpxStats = await GPXParser.parseGPXFromUrl(gpxUrl);
      
      // Only update empty fields to avoid overwriting user input
      setFormData(prev => ({
        ...prev,
        distance: prev.distance || gpxStats.totalDistance.toString(),
        duration: prev.duration || gpxStats.duration.toString(),
        elevation_gain: prev.elevation_gain || gpxStats.elevationGain.toString(),
        max_elevation: prev.max_elevation || gpxStats.maxElevation.toString(),
        start_point_name: prev.start_point_name || gpxStats.startPointName || '',
        end_point_name: prev.end_point_name || gpxStats.endPointName || '',
        google_maps_url: prev.google_maps_url || gpxStats.googleMapsUrl,
      }));
      
      // Store elevation profile for database
      setElevationProfile(gpxStats.points);
      
    } catch (err) {
      console.error('Error processing GPX:', err);
      setError(err instanceof Error ? err.message : 'Failed to process GPX file');
    } finally {
      setProcessingGpx(false);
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
        google_maps_url: gpxStats.googleMapsUrl,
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

                <div>
                  <label htmlFor="google_maps_url" className="block text-sm font-medium text-gray-700 mb-2">
                    Google Maps Link
                  </label>
                  <input
                    id="google_maps_url"
                    name="google_maps_url"
                    type="url"
                    value={formData.google_maps_url}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                    placeholder="https://maps.google.com/..."
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Paste a Google Maps link for this route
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