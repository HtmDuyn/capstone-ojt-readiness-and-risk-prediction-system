import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { registerChunkRecovery } from './utils/chunkRecovery';
import './index.css';

if (import.meta.env.PROD) registerChunkRecovery(import.meta.url);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
