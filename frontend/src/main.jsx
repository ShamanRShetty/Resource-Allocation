import '@fontsource-variable/dm-sans';
import '@fontsource/source-serif-4/latin-600.css';
/**
 * Main Entry Point
 * 
 * This is where React starts.
 * It mounts the App component to the DOM element with id="root"
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';

// Create React root and render app
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => console.error('Offline startup unavailable', error));
  });
}
