import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/supabase';

type Route = Database['public']['Tables']['routes']['Row'];
type RouteInsert = Database['public']['Tables']['routes']['Insert'];
type RouteUpdate = Database['public']['Tables']['routes']['Update'];

export const useRoutes = () => {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRoutes = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('routes')
        .select(`
          *,
          categories (
            id,
            name
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRoutes(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const createRoute = async (route: RouteInsert) => {
    try {
      const { data, error } = await supabase
        .from('routes')
        .insert([{ ...route, updated_at: new Date().toISOString() }])
        .select(`
          *,
          categories (
            id,
            name
          )
        `)
        .single();

      if (error) throw error;
      setRoutes(prev => [data, ...prev]);
      return { data, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { data: null, error };
    }
  };

  const updateRoute = async (id: string, updates: RouteUpdate) => {
    try {
      const { data, error } = await supabase
        .from('routes')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select(`
          *,
          categories (
            id,
            name
          )
        `)
        .single();

      if (error) throw error;
      setRoutes(prev =>
        prev.map(route => route.id === id ? data : route)
      );
      return { data, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { data: null, error };
    }
  };

  const deleteRoute = async (id: string) => {
    try {
      const { error } = await supabase
        .from('routes')
        .delete()
        .eq('id', id);

      if (error) throw error;
      setRoutes(prev => prev.filter(route => route.id !== id));
      return { error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { error };
    }
  };

  const uploadRouteImage = async (file: File): Promise<{ url: string | null; error: string | null }> => {
    try {
      const fileName = `${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('route-images')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('route-images')
        .getPublicUrl(fileName);

      return { url: data.publicUrl, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { url: null, error };
    }
  };

  const uploadGpxFile = async (file: File): Promise<{ url: string | null; error: string | null }> => {
    try {
      const fileName = `${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('gpx-files')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('gpx-files')
        .getPublicUrl(fileName);

      return { url: data.publicUrl, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'An error occurred';
      return { url: null, error };
    }
  };

  useEffect(() => {
    fetchRoutes();
  }, []);

  return {
    routes,
    loading,
    error,
    fetchRoutes,
    createRoute,
    updateRoute,
    deleteRoute,
    uploadRouteImage,
    uploadGpxFile,
  };
};