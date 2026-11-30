import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-malayalam';
import App from './App';
import { SplashGate } from './components/Splash';
import { DataProvider } from './data/DataProvider';
import { LiveFetchProvider } from './data/LiveFetch';
import { VersionCheckProvider } from './data/VersionCheck';
import { LanguageProvider } from './i18n';
import { registerServiceWorker } from './pwa';
import { ThemeProvider } from './theme';
import './index.css';

registerServiceWorker();

const root = document.getElementById('root');
if (!root) throw new Error('Root element missing');

createRoot(root).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <VersionCheckProvider>
        <DataProvider>
          <LiveFetchProvider>
            <ThemeProvider>
              <LanguageProvider>
                <App />
              </LanguageProvider>
            </ThemeProvider>
          </LiveFetchProvider>
          <SplashGate />
        </DataProvider>
      </VersionCheckProvider>
    </BrowserRouter>
  </StrictMode>,
);
