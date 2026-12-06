import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { App } from './App';
import { ErrorBoundary, signalMounted } from './boundary';

const root = document.getElementById('root');
if (!root) {
  window.__wrenBootFail?.('The page has no root element.');
} else {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
                                                                                                      
  requestAnimationFrame(signalMounted);
}
