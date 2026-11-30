import { Link } from 'react-router-dom';
import { t } from '../i18n';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <svg viewBox="0 0 120 90" className="mx-auto h-24 w-32" aria-hidden>
        <path d="M60 10 C76 20 78 62 60 80 C42 62 44 20 60 10 Z" fill="var(--color-leaf-soft)" stroke="var(--color-leaf)" strokeWidth="2" />
        <path d="M60 14 C66 30 66 62 60 76 M60 14 C54 30 54 62 60 76" fill="none" stroke="var(--color-leaf)" strokeWidth="1.2" opacity="0.6" />
        <path d="M60 10 L60 3" stroke="var(--color-leaf)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div className="mt-4 text-5xl font-light tracking-tight text-faint tabular-nums">404</div>
      <h1 className="mt-2 text-lg text-ink">{t('notFound.title')}</h1>
      <p className="mt-1 text-[13px] text-muted">{t('notFound.body')}</p>
      <Link to="/" className="btn btn-primary mt-5">
        {t('notFound.back')}
      </Link>
    </div>
  );
}
