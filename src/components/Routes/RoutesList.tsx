import React, { useState } from 'react';
import { Layout } from '../Layout/Layout';
import { Header } from '../Layout/Header';
import { useRoutes } from '../../hooks/useRoutes';
import { RouteModal } from './RouteModal';
import { ElevationChart } from '../ElevationChart';
import { LoadingSpinner } from '../LoadingSpinner';
import { Plus, Edit, Trash2, Map, Eye, FileText, ExternalLink } from 'lucide-react';
import { TrendingUp } from 'lucide-react';

export const RoutesList: React.FC = () => {
  const { routes, loading, deleteRoute } = useRoutes();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<any>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [viewingElevation, setViewingElevation] = useState<string | null>(null);

  const handleEdit = (route: any) => {
    setEditingRoute(route);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    const { error } = await deleteRoute(id);
    if (!error) {
      setDeleteConfirmId(null);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingRoute(null);
  };

  return (
    <Layout>
      <Header 
        title="Routes" 
        subtitle="Manage your route library"
      >
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-black text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors flex items-center space-x-2"
        >
          <Plus className="w-4 h-4" />
          <span>Add Route</span>
        </button>
      </Header>

      <div className="p-6">
        {loading ? (
          <div className="flex justify-center py-12">
            <LoadingSpinner size="large" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {routes.map((route) => (
              <div key={route.id} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                {/* Route Image */}
                <div className="h-48 bg-gray-100 relative">
                  {route.images && route.images.length > 0 ? (
                    <img
                      src={route.images[0]}
                      alt={route.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Map className="w-16 h-16 text-gray-400" />
                    </div>
                  )}
                  <div className="absolute top-4 right-4">
                    <span className={`px-2 py-1 text-xs font-semibold rounded-full ${
                      route.difficulty === 'easy' ? 'bg-green-100 text-green-800' :
                      route.difficulty === 'intermediate' ? 'bg-yellow-100 text-yellow-800' :
                      'bg-red-100 text-red-800'
                    }`}>
                      {route.difficulty}
                    </span>
                  </div>
                </div>

                {/* Route Info */}
                <div className="p-6">
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">{route.name}</h3>
                  <p className="text-gray-600 text-sm mb-4 line-clamp-2">{route.description}</p>
                  
                  <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
                    <div>
                      <span className="text-gray-500">Distance:</span>
                      <div className="font-medium">{route.distance} km</div>
                    </div>
                    <div>
                      <span className="text-gray-500">Duration:</span>
                      <div className="font-medium">{Math.floor(route.duration / 60)}h {route.duration % 60}m</div>
                    </div>
                    {route.elevation_gain && (
                      <div>
                        <span className="text-gray-500">Elevation:</span>
                        <div className="font-medium">+{route.elevation_gain}m</div>
                      </div>
                    )}
                    {route.max_elevation && (
                      <div>
                        <span className="text-gray-500">Max Elev:</span>
                        <div className="font-medium">{route.max_elevation}m</div>
                      </div>
                    )}
                    <div>
                      <span className="text-gray-500">Rating:</span>
                      <div className="font-medium">{route.rating}/5.0 ({route.review_count})</div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                    <div className="text-xs text-gray-500">
                      {new Date(route.created_at).toLocaleDateString()}
                    </div>
                    <div className="flex items-center space-x-2">
                      {route.gpx_file_url && (
                        <a
                          href={route.gpx_file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                          title="Download GPX file"
                        >
                          <FileText className="w-4 h-4" />
                        </a>
                      )}
                      {route.gpx_file_url && (
                        <button
                          onClick={() => setViewingElevation(viewingElevation === route.id ? null : route.id)}
                          className="p-2 text-gray-600 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="View elevation profile"
                        >
                          <TrendingUp className="w-4 h-4" />
                        </button>
                      )}
                      {route.google_maps_url && (
                        <a
                          href={route.google_maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="View on Google Maps"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        onClick={() => handleEdit(route)}
                        className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Edit route"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteConfirmId(route.id)}
                        className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete route"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Elevation Chart */}
                {viewingElevation === route.id && route.gpx_file_url && (
                  <div className="border-t border-gray-100 p-6">
                    <ElevationChart gpxFileUrl={route.gpx_file_url} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {!loading && routes.length === 0 && (
          <div className="text-center py-12">
            <Map className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No routes found</h3>
            <p className="text-gray-500 mb-6">Get started by creating your first route.</p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-800 transition-colors inline-flex items-center space-x-2"
            >
              <Plus className="w-5 h-5" />
              <span>Create Route</span>
            </button>
          </div>
        )}
      </div>

      {/* Route Modal */}
      {isModalOpen && (
        <RouteModal
          route={editingRoute}
          onClose={closeModal}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Delete Route</h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this route? This action cannot be undone.
            </p>
            <div className="flex space-x-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 bg-gray-100 text-gray-900 py-2 px-4 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}
                className="flex-1 bg-red-600 text-white py-2 px-4 rounded-lg hover:bg-red-700 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};