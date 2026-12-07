import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import '@fontsource/baloo-chettan-2/400.css';
import '@fontsource/baloo-chettan-2/600.css';
import '@fontsource/baloo-chettan-2/700.css';
import '@fontsource/baloo-chettan-2/800.css';
import '@fontsource/kalam/700.css';
import './index.css';

// The native Android app ships its files inside the APK, so it needs no service worker.
if (!('Capacitor' in window)) registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
