import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Footer from '../components/Footer.jsx';
import { fetchLegalDoc, useLegalLang, LEGAL_MD_COMPONENTS } from '../components/LegalDocModal.jsx';
import GlobalLangSwitch from '../components/GlobalLangSwitch.jsx';
import { useZhText } from '../utils/zhConvert';

/**
 * Full-page viewer for the legal_docs library — routed at /legal/:slug
 * (e.g. /legal/terms-of-service). DB-backed (admin-edited via
 * /admin/dashboard?tab=help).
 *
 * §2026-06-11 — 语言跟全局(页头 GlobalLangSwitch 写 uvera_lang,无孤立
 * 切换);zh-TW 由 OpenCC 实时繁化。/terms /privacy /content-license all
 * redirect here; bare /legal lists the library.
 */
export default function LegalDocPage() {
  const { t } = useTranslation('system');
  const { slug } = useParams();
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState(null);
  const lang = useLegalLang();

  useEffect(() => {
    let cancelled = false;
    setDocs(null);
    setError(null);
    fetchLegalDoc(slug)
      .then((d) => { if (!cancelled) setDocs(d); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [slug]);

  const doc = docs ? (docs[lang] || docs[lang === 'en' ? 'zh' : 'en']) : null;
  // zh-TW 实时繁化(en / zh-CN 原样透传)
  const title = useZhText(doc?.title);
  const body = useZhText(doc?.body);

  useEffect(() => {
    if (title) document.title = `${title} · UVERA`;
    return () => { document.title = 'UVERA'; };
  }, [title]);

  return (
    <div className="min-h-dvh flex flex-col bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200">
      <header className="border-b border-zinc-200 dark:border-zinc-800 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
          <Link to="/" className="text-lg font-semibold tracking-wide">UVERA</Link>
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm text-zinc-500 truncate">{title || t('legal.fallbackTitle')}</span>
            <GlobalLangSwitch className="flex-shrink-0" />
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="max-w-3xl mx-auto px-6 py-8">
          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-red-700 dark:text-red-300">
              {t('legal.loadDocFailed', { error })}
            </div>
          )}
          {!error && !doc && <div className="text-zinc-500">{t('legal.loading')}</div>}
          {doc && (
            <>
              <h1 className="text-2xl font-semibold mb-6 text-zinc-900 dark:text-zinc-100">{title}</h1>
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={LEGAL_MD_COMPONENTS}>{body}</ReactMarkdown>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
