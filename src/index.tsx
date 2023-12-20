import React from 'react';
import ReactDOM from 'react-dom/client';
import Root from './routes';
import './index.css';
import { DataProvider, AuthProvider } from './context';

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement,
);
root.render(
  <React.StrictMode>
    <AuthProvider>
      <DataProvider>
        <Root />
      </DataProvider>
    </AuthProvider>
  </React.StrictMode>,
);
