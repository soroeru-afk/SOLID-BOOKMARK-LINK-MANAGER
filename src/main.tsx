import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initPwaInitialWindowSize } from './pwaWindowResize';

initPwaInitialWindowSize('solid-bookmark-link-manager:pwa-initial-sized-v1');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
