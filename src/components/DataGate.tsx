import type { ReactNode } from 'react';
import { useDataState } from '../data/DataProvider';
import { RouteSkeleton } from './Skeleton';
import { t } from '../i18n';

export function DataGate({ children }: Readonly<{ children: ReactNode }>) {
  const state = useDataState();

  if (state.kind === 'loading') return <RouteSkeleton />;

  if (state.kind === 'error') {
    return (
      <div className="card mx-auto mt-12 max-w-xl p-6" role="alert">
        <h1 className="text-base font-medium text-ink">{t('gate.errorTitle')}</h1>
        <p className="mt-2 text-[13px] text-body">
          {t('gate.errorBody')} <code className="rounded bg-hover px-1">npm run fetch:prices</code> {t('gate.errorBodyEnd')}
        </p>
        <p className="mt-3 text-xs text-muted">{t('gate.details', { message: state.message })}</p>
      </div>
    );
  }

  return <>{children}</>;
}
