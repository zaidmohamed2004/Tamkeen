import { useEffect, useRef } from 'react';
import { useApp } from '../context.js';

export default function ErrorSummary({ errors = [] }) {
  const { t } = useApp();
  const ref = useRef(null);

  useEffect(() => {
    if (errors.length > 0) ref.current?.focus();
  }, [errors]);

  if (!errors.length) return null;

  function focusField(e, id) {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.focus();
      el.scrollIntoView?.({ block: 'nearest' });
    }
  }

  return (
    <div ref={ref} tabIndex={-1} className="alert bad" role="alert" aria-labelledby="err-sum-title">
      <strong id="err-sum-title">{t('common.errorSummaryTitle')}</strong>
      <ul>
        {errors.map((err, i) => (
          <li key={`${err.id || 'form'}-${i}`}>
            {err.id ? (
              <a href={`#${err.id}`} onClick={(e) => focusField(e, err.id)}>{err.message}</a>
            ) : (
              err.message
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
