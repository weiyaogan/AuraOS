import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Global error handlers to catch errors that React ErrorBoundaries cannot:
// - Errors in event handlers, useEffect callbacks/cleanups, setTimeout/setInterval
// - Unhandled promise rejections
// - Errors outside React's render phase
window.addEventListener('error', (event) => {
  console.error(
    '[AuraOS] Global window error:',
    event.message,
    'at',
    event.filename,
    'line',
    event.lineno,
    'column',
    event.colno,
  );
});

window.addEventListener('unhandledrejection', (event) => {
  console.error(
    '[AuraOS] Unhandled promise rejection:',
    event.reason,
    event.reason?.stack,
  );
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)