import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { App } from './App';
import { tasks } from '@shared/brain';

                                                                                         
                                                                                            
                                                                                              
                                                                                             
                                                                                            
                     
document.documentElement.dataset.host = '__TAURI_INTERNALS__' in window ? 'tauri' : 'web';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

                                          
window.addEventListener('beforeunload', () => tasks.stopAll());
