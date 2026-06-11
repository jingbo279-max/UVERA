import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Footer from '../components/Footer.jsx';
import { fetchLegalDoc, defaultLegalLang, LEGAL_MD_COMPONENTS } from '../components/LegalDocModal.jsx';

/**
 * Full-page viewer for the legal_docs library — routed at /legal/:slug
 * (e.g. /legal/terms-of-service). DB-backed (admin-edited via
 * /admin/dashboard?tab=help), en/zh toggle in the header.
 *
 * /terms /privacy /content-license all redirect here (the legacy DRAFT
 * LegalPage was retired 2026-06-11); bare /legal lists the library.
 */
export default function LegalDocPage() {
  const { slug } = useParams();
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState(null);
  const [lang, setLang] = useState(defaultLegalLang());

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
  const hasBoth = !!(docs && docs.en && docs.zh);

  useEffect(() => {
    if (doc?.title) document.title = `${doc.title} · UVERA`;
    return () => { document.title = 'UVERA'; };
  }, [doc?.title]);

  return (
    <div className="min-h-dvh flex flex-col bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200">
      <header className="border-b border-zinc-200 dark:border-zinc-800 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
          <Link to="/" className="text-lg font-semibold tracking-wide">UVERA</Link>
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm text-zinc-500 truncate">{doc?.title || 'Legal'}</span>
            {hasBoth && (
              <div className="flex items-center rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 flex-shrink-0">
                {['en', 'zh'].map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLang(l)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      lang === l
                        ? 'bg-accent text-white'
                        : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    {l === 'en' ? 'EN' : '中文'}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="max-w-3xl mx-auto px-6 py-8">
          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-red-700 dark:text-red-300">
              Failed to load document: {error}
            </div>
          )}
          {!error && !doc && <div className="text-zinc-500">Loading…</div>}
          {doc && (
            <>
              <h1 className="text-2xl font-semibold mb-6 text-zinc-900 dark:text-zinc-100">{doc.title}</h1>
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={LEGAL_MD_COMPONENTS}>{doc.body}</ReactMarkdown>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
