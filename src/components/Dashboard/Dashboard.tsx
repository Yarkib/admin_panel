import React from 'react';
import { Layout } from '../Layout/Layout';
import { Header } from '../Layout/Header';
import { useRoutes } from '../../hooks/useRoutes';
import { useCategories } from '../../hooks/useCategories';
import { Map, FolderOpen, TrendingUp, Users } from 'lucide-react';

export const Dashboard: React.FC = () => {
  const { routes, loading: routesLoading } = useRoutes();
  const { categories, loading: categoriesLoading } = useCategories();

  const stats = [
    {
      title: 'Total Routes',
      value: routesLoading ? '...' : routes.length,
      icon: Map,
      color: 'bg-black',
    },
    {
      title: 'Categories',
      value: categoriesLoading ? '...' : categories.length,
      icon: FolderOpen,
      color: 'bg-gray-700',
    },
    {
      title: 'Avg Rating',
      value: routesLoading ? '...' : routes.length > 0 ? (routes.reduce((sum, route) => sum + route.rating, 0) / routes.length).toFixed(1) : '0.0',
      icon: TrendingUp,
      color: 'bg-gray-600',
    },
    {
      title: 'Total Reviews',
      value: routesLoading ? '...' : routes.reduce((sum, route) => sum + route.review_count, 0),
      icon: Users,
      color: 'bg-gray-500',
    },
  ];

  const recentRoutes = routes.slice(0, 5);

  return (
    <Layout>
      <Header 
        title="Dashboard" 
        subtitle="Overview of your routes and categories"
      />
      
      <div className="p-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {stats.map((stat) => (
            <div key={stat.title} className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
              <div className="flex items-center">
                <div className={`${stat.color} p-3 rounded-lg`}>
                  <stat.icon className="w-6 h-6 text-white" />
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">{stat.title}</p>
                  <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Recent Routes */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Recent Routes</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Distance
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Difficulty
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Rating
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Files
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Created
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {recentRoutes.map((route) => (
                  <tr key={route.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{route.name}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{route.distance} km</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        route.difficulty === 'easy' ? 'bg-green-100 text-green-800' :
                        route.difficulty === 'intermediate' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-red-100 text-red-800'
                      }`}>
                        {route.difficulty}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{route.rating}/5.0</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex space-x-2">
                        {route.gpx_file_url && (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            GPX
                          </span>
                        )}
                        {route.google_maps_url && (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            Maps
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(route.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {recentRoutes.length === 0 && !routesLoading && (
              <div className="text-center py-8">
                <Map className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500">No routes found. Create your first route!</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};