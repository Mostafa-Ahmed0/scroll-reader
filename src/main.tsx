import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/literata';
import '@fontsource-variable/inter';
import './styles.css';
import { App } from './App';
import { initPwa } from './pwa';

// The reader restores its own position; the browser's guess would fight it.
history.scrollRestoration = 'manual';

initPwa();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
