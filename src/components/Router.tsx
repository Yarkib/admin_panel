import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Dashboard } from './Dashboard/Dashboard';
import { RoutesList } from './Routes/RoutesList';
import { CategoriesList } from './Categories/CategoriesList';
import { AdminSignup } from './AdminSignup';

export const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/routes" element={<RoutesList />} />
        <Route path="/categories" element={<CategoriesList />} />
        <Route path="/admin-signup" element={<AdminSignup />} />
      </Routes>
    </BrowserRouter>
  );
};