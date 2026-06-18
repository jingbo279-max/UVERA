import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CaretRight } from '@phosphor-icons/react';
import Footer from '../components/Footer.jsx';
import GlobalLangSwitch from '../components/GlobalLangSwitch.jsx';
import { useLegalLang } from '../components/LegalDocModal.jsx';
import { ZhText } from '../utils/zhConvert';
import { apiUrl } from '../lib/apiBase';

/**
 * Public index of the Terms & Legal library — routed at bare /legal.
 * Lists all published legal_docs (lawyer doc set, admin-edited at
 * /admin/dashboard?tab=help); each row links to /legal/:slug.
 *
 * §2026-06-11 — created when /content-license (legacy DRAFT) was retired
 * so the Footer "Legal" link has a public, login-free destination.
 */
export default function LegalIndexPage() {
  const { t } = useTranslation('system');
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState(null);
  // §2026-06-11 — 语言跟全局,列表单语标题(zh-TW 实时繁化)
  const lang = useLegalLang();

  useEffect(() => {
    let cancelled = false;
    fetch(apiUrl('/api/legal/docs'))
      .then((r) => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then((d) => {
        if (cancelled) return;
        if (!d.success) throw new Error(d.errMessage || t('legal.loadFailed'));
        // Group en/zh rows by slug, keep doc_no order from the API.
        const map = new Map();
        for (const doc of d.docs || []) {
          if (!map.has(doc.slug)) map.set(doc.slug, { slug: doc.slug });
          map.get(doc.slug)[doc.lang] = doc;
        }
        setGroups([...map.values()]);
      })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    document.title = t('legal.indexDocTitle');
    return () => { document.title = 'UVERA'; };
  }, [t]);

  return (
    <div className="min-h-dvh flex flex-col bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200">
      <header className="border-b border-zinc-200 dark:border-zinc-800 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
          <Link to="/" className="text-lg font-semibold tracking-wide">UVERA</Link>
          <div className="flex items-center gap-3">
            <span className="text-sm text-zinc-500">{t('legal.indexTitle')}</span>
            <GlobalLangSwitch className="flex-shrink-0" />
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="max-w-3xl mx-auto px-6 py-8">
          <h1 className="text-2xl font-semibold mb-2 text-zinc-900 dark:text-zinc-100">{t('legal.indexTitle')}</h1>
          <p className="text-sm text-zinc-500 mb-6">
            {t('legal.indexSubtitle')}
          </p>

          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-red-700 dark:text-red-300">
              {t('legal.loadListFailed', { error })}
            </div>
          )}
          {!error && !groups && <div className="text-zinc-500">{t('legal.loading')}</div>}

          {groups && (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              {groups.map((g) => (
                <Link
                  key={g.slug}
                  to={`/legal/${g.slug}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors cursor-pointer"
                >
                  {/* 单语标题(跟全局语言);zh-TW 实时繁化 */}
                  <span className="min-w-0 block text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    <ZhText>{(g[lang] || g.en || g.zh)?.title}</ZhText>
                  </span>
                  <CaretRight size={14} className="flex-shrink-0 text-zinc-400" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
