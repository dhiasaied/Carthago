import React from 'react';
import ReactDOM from 'react-dom/client';
import { installDataI18n } from './i18n/data.js';
import App from './App.jsx';

installDataI18n();
import './styles/global.css';

ReactDOM.createRoot(document.getElementById('root')).render(<App />);

if (import.meta.env.DEV) {
  Promise.all([import('./game/vehicleState.js'), import('./store/useGame.js')]).then(([v, g]) => {
    window.__carthago = { vehicle: v.vehicle, input: v.input, store: g.useGame };
  });
  import('./devtools.js');
}
