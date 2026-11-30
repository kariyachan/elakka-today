import type { CSSProperties, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { t } from '../i18n';

// Skeleton placeholders shaped like the real content, shown while a page, chart or
// list is loading. They shimmer (unless the viewer prefers reduced motion).

export function Bone({ className = '', style }: Readonly<{ className?: string; style?: CSSProperties }>) {
  return <div className={`skeleton ${className}`} style={style} aria-hidden />;
}

function PanelSkeleton({ children, titleWidth = 'w-40' }: Readonly<{ children: ReactNode; titleWidth?: string }>) {
  return (
    <div className="card overflow-hidden">
      <div className="border-b border-line px-4 py-3">
        <Bone className={`h-3.5 ${titleWidth}`} />
      </div>
      {children}
    </div>
  );
}

export function ChartSkeleton({ height = 300, className = '' }: Readonly<{ height?: number; className?: string }>) {
  // A row of bars of varying height reads as "a chart is coming".
  const bars = [38, 52, 45, 63, 58, 72, 66, 80, 74, 61, 69, 84, 77, 70];
  return (
    <div className={`flex items-end gap-1.5 px-2 pt-6 pb-2 ${className}`} style={{ height }} aria-hidden>
      {bars.map((h, i) => (
        <Bone key={i} className="flex-1" style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

function TableSkeleton({ rows = 8, cols = 5 }: Readonly<{ rows?: number; cols?: number }>) {
  return (
    <div className="divide-y divide-line">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 px-4 py-3">
          {Array.from({ length: cols }, (_, c) => (
            <Bone key={c} className={`h-3 ${c === 1 ? 'flex-[2]' : 'flex-1'}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

function HeaderSkeleton({ actions = true }: Readonly<{ actions?: boolean }>) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div className="space-y-2">
        <Bone className="h-6 w-48" />
        <Bone className="h-3 w-64" />
      </div>
      {actions && <Bone className="hidden h-8 w-36 sm:block" />}
    </div>
  );
}

/** Large highlighted card with a column of tiles beside it. */
function HeroRowSkeleton() {
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <div className="card lg:col-span-2">
        <div className="grid gap-5 p-5 sm:grid-cols-2 sm:items-end">
          <div className="space-y-3">
            <Bone className="h-3 w-24" />
            <Bone className="h-9 w-52" />
            <Bone className="h-4 w-40" />
          </div>
          <Bone className="h-16 w-full" />
        </div>
        <div className="space-y-2 border-t border-line px-5 py-4">
          <Bone className="h-3 w-24" />
          <Bone className="h-1.5 w-full" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`card space-y-2 p-4 ${i === 2 ? 'col-span-2 lg:col-span-1' : ''}`}>
            <div className="flex items-center gap-2.5">
              <Bone className="h-8 w-8 rounded-full" />
              <Bone className="h-3 w-20" />
            </div>
            <Bone className="h-5 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ToolbarSkeleton() {
  return (
    <div className="card mb-4 flex flex-wrap items-end gap-3 p-3">
      <Bone className="h-8 w-56" />
      <Bone className="h-8 w-32" />
      <Bone className="h-8 w-40" />
    </div>
  );
}

export type SkeletonVariant = 'dashboard' | 'table' | 'chart' | 'sources';

/** Which page skeleton fits a route. */
export function skeletonVariantFor(pathname: string): SkeletonVariant {
  if (pathname.startsWith('/results')) return 'table';
  if (pathname.startsWith('/auctioneers') || pathname.startsWith('/history')) return 'chart';
  if (pathname.startsWith('/data')) return 'sources';
  return 'dashboard';
}

export function PageSkeleton({ variant }: Readonly<{ variant: SkeletonVariant }>) {
  return (
    <div role="status" aria-label={t('common.loading')} aria-busy="true">
      {variant === 'dashboard' && (
        <>
          <HeaderSkeleton />
          <div className="grid gap-3 lg:grid-cols-3">
            <div className="card lg:col-span-2">
              <div className="grid gap-5 p-5 sm:grid-cols-2 sm:items-end">
                <div className="space-y-3">
                  <Bone className="h-3 w-24" />
                  <Bone className="h-10 w-56" />
                  <Bone className="h-4 w-64" />
                </div>
                <Bone className="h-16 w-full" />
              </div>
              <div className="space-y-2 border-t border-line px-5 py-4">
                <Bone className="h-3 w-20" />
                <Bone className="h-1.5 w-full" />
                <Bone className="h-3 w-full" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className={`card space-y-2 p-4 ${i === 2 ? 'col-span-2 lg:col-span-1' : ''}`}>
                  <div className="flex items-center gap-2.5">
                    <Bone className="h-8 w-8 rounded-full" />
                    <Bone className="h-3 w-20" />
                  </div>
                  <Bone className="h-5 w-28" />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bone className="h-8 w-8 rounded-full" />
                <Bone className="h-4 w-44" />
              </div>
              <Bone className="hidden h-6 w-56 rounded-full sm:block" />
            </div>
            <div className="grid gap-3 lg:grid-cols-5">
              <div className="card grid gap-5 p-5 sm:grid-cols-2 sm:items-end lg:col-span-3">
                <div className="space-y-3">
                  <Bone className="h-3 w-24" />
                  <Bone className="h-8 w-44" />
                  <Bone className="h-4 w-36" />
                </div>
                <div className="flex h-24 items-end gap-1.5">
                  {[45, 70, 55, 85, 60, 95].map((h, i) => (
                    <Bone key={i} className="flex-1" style={{ height: `${h}%` }} />
                  ))}
                </div>
              </div>
              <div className="card space-y-4 p-4 lg:col-span-2">
                <Bone className="h-8 w-40" />
                <Bone className="h-1.5 w-full" />
                <Bone className="h-1.5 w-full" />
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="card space-y-3 p-4">
                  <div className="flex items-center gap-2.5">
                    <Bone className="h-8 w-8 rounded-full" />
                    <Bone className="h-3 w-20" />
                  </div>
                  <Bone className="h-5 w-28" />
                  <Bone className="h-1 w-full" />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <PanelSkeleton>
                <ChartSkeleton height={280} />
              </PanelSkeleton>
            </div>
            <div className="xl:col-span-2">
              <PanelSkeleton>
                <TableSkeleton rows={4} cols={4} />
              </PanelSkeleton>
            </div>
          </div>
        </>
      )}

      {variant === 'table' && (
        <>
          <HeaderSkeleton />
          <div className="card mb-4 space-y-3 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Bone className="h-3 w-20" />
              <Bone className="h-8 w-72 max-w-full" />
            </div>
            <div className="flex flex-wrap gap-3 border-t border-line pt-3">
              {[28, 28, 56].map((w, i) => (
                <div key={i} className="space-y-1.5">
                  <Bone className="h-2.5 w-12" />
                  <Bone className="h-8" style={{ width: w * 4 }} />
                </div>
              ))}
            </div>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="card space-y-3 p-4">
                <div className="flex items-center gap-2.5">
                  <Bone className="h-8 w-8 rounded-full" />
                  <Bone className="h-3 w-20" />
                </div>
                <Bone className="h-5 w-24" />
              </div>
            ))}
          </div>
          <PanelSkeleton>
            <div className="divide-y divide-line">
              {Array.from({ length: 8 }, (_, r) => (
                <div key={r} className="flex items-center gap-3 px-4 py-3">
                  <Bone className="h-8 w-8 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Bone className="h-3 w-3/5" />
                    <Bone className="h-2.5 w-16" />
                  </div>
                  <Bone className="hidden h-1.5 w-28 md:block" />
                  <div className="space-y-1.5">
                    <Bone className="ml-auto h-3.5 w-20" />
                    <Bone className="ml-auto h-2.5 w-12" />
                  </div>
                </div>
              ))}
            </div>
          </PanelSkeleton>
        </>
      )}

      {variant === 'chart' && (
        <>
          <HeaderSkeleton actions={false} />
          <ToolbarSkeleton />
          <HeroRowSkeleton />
          <div className="mt-6">
            <PanelSkeleton>
              <ChartSkeleton height={320} />
            </PanelSkeleton>
          </div>
          <div className="mt-6">
            <PanelSkeleton>
              <TableSkeleton rows={6} cols={6} />
            </PanelSkeleton>
          </div>
        </>
      )}

      {variant === 'sources' && (
        <>
          <HeaderSkeleton actions={false} />
          <HeroRowSkeleton />
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {[0, 1].map((i) => (
              <PanelSkeleton key={i}>
                <div className="space-y-3 p-4">
                  {Array.from({ length: 6 }, (_, r) => (
                    <Bone key={r} className="h-3" />
                  ))}
                </div>
              </PanelSkeleton>
            ))}
          </div>
          <div className="mt-6">
            <PanelSkeleton>
              <TableSkeleton rows={4} cols={6} />
            </PanelSkeleton>
          </div>
        </>
      )}
    </div>
  );
}

/** Page skeleton matching the current route. */
export function RouteSkeleton() {
  const { pathname } = useLocation();
  return <PageSkeleton variant={skeletonVariantFor(pathname)} />;
}

export function WatchlistSkeleton() {
  return (
    <div role="status" aria-label={t('common.loading')} aria-busy="true">
      <div className="border-b border-line p-3">
        <Bone className="h-8 w-full" />
        <Bone className="mt-2 h-2.5 w-3/4" />
      </div>
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-line px-4 py-3">
          <div className="flex-1 space-y-1.5">
            <Bone className="h-3 w-4/5" />
            <Bone className="h-2.5 w-16" />
          </div>
          <div className="space-y-1.5">
            <Bone className="ml-auto h-3 w-16" />
            <Bone className="ml-auto h-2.5 w-10" />
          </div>
        </div>
      ))}
    </div>
  );
}
