import { Suspense } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AppHeader, BottomNav } from './components/AppHeader';
import { DataGate } from './components/DataGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PriceAlertBanner } from './components/PriceAlert';
import { RouteSkeleton } from './components/Skeleton';
import { SourceFooter } from './components/SourceFooter';
import { UpdateNotice } from './components/UpdateNotice';
import { Watchlist } from './components/Watchlist';
import { lazyWithReload } from './data/VersionCheck';
import { OfflineBanner } from './pwa';

// Pages load on demand; a skeleton shaped like the page shows while each one loads.
const Today = lazyWithReload(() => import('./pages/Today'));
const Results = lazyWithReload(() => import('./pages/Results'));
const Auctioneers = lazyWithReload(() => import('./pages/Auctioneers'));
const History = lazyWithReload(() => import('./pages/History'));
const DataStatus = lazyWithReload(() => import('./pages/DataStatus'));
const NotFound = lazyWithReload(() => import('./pages/NotFound'));

export default function App() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen">
      <AppHeader />
      <OfflineBanner />
      <PriceAlertBanner />

      <div className="lg:grid lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Watchlist: sticky full-height column on large screens. */}
        <div className="sticky top-14 hidden h-[calc(100vh-3.5rem)] border-r border-line bg-surface lg:block">
          <Watchlist />
        </div>

        <div className="flex min-h-[calc(100vh-3.5rem)] min-w-0 flex-col pb-16 md:pb-0">
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-6">
            <DataGate>
              <ErrorBoundary resetKey={pathname}>
              <Suspense fallback={<RouteSkeleton />}>
                <Routes>
                  <Route path="/" element={<Today />} />
                  <Route path="/results" element={<Results />} />
                  <Route path="/auctioneers" element={<Auctioneers />} />
                  <Route path="/history" element={<History />} />
                  <Route path="/data" element={<DataStatus />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
              </ErrorBoundary>
            </DataGate>
          </main>
          <SourceFooter />
        </div>
      </div>

      <BottomNav />
      <UpdateNotice />
    </div>
  );
}
