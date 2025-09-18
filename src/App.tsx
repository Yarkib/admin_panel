import React from 'react';
import { AuthGuard } from './components/AuthGuard';
import { AppRouter } from './components/Router';

function App() {
  return (
    <AuthGuard>
      <AppRouter />
    </AuthGuard>
  );
}

export default App;