import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { X, ArrowSquareOut, CircleNotch } from '@phosphor-icons/react';
import { getUserLang } from '../utils/i18n';

/**
 * LegalDocModal / LegalDocLink — reusable viewers for the legal_docs
 * library (lawyer-provided Terms & Legal set, 21 docs × en/zh, stored in
 * the legal_docs table, admin-edited via /admin/dashboard?tab=help).
 *
 * Any page that needs to reference a legal document by name does either:
 *
 *   1. Inline text link that opens the modal:
 *        <LegalDocLink slug="privacy-policy" />            // title auto
 *        <LegalDocLink slug="terms-of-service">the Terms</LegalDocLink>
 *
 *   2. Controlled modal:
 *        {open && <LegalDocModal slug="refund-cancellation-policy"
 *                                onClose={() => setOpen(false)} />}
 *
 *   3. Full-page deep link (new tab / external): /legal/<slug>
 *
 * Both langs of a slug are fetched together (/api/legal/docs?slug=) and
 * toggled in the header — default follows the user's app language.
 */

/** App lang ('en' | 'zh-CN' | 'zh-TW') → legal doc lang ('en' | 'zh'). */
export function defaultLegalLang() {
  return getUserLang().startsWith('zh') ? 'zh' : 'en';
}

// Module-level cache — legal text doesn't change within a session.
const docCache = new Map(); // slug → { en?: doc, zh?: doc }

export async function fetchLegalDoc(slug) {
  if (docCache.has(slug)) return docCache.get(slug);
  const r = await fetch(`/api/legal/docs?slug=${encodeURIComponent(slug)}`);
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
  const bySlugLang = {};
  for (const doc of d.docs || []) bySlugLang[doc.lang] = doc;
  if (!bySlugLang.en && !bySlugLang.zh) throw new Error('Document not found');
  docCache.set(slug, bySlugLang);
  return bySlugLang;
}

/* Markdown renderer styles — design-token based (user-facing surfaces). */
export const LEGAL_MD_COMPONENTS = {
  h1: (props) => <h1 className="text-xl font-semibold mt-8 mb-3 text-label" {...props} />,
  h2: (props) => <h2 className="text-lg font-semibold mt-6 mb-2 text-label" {...props} />,
  h3: (props) => <h3 className="text-base font-semibold mt-5 mb-2 text-label" {...props} />,
  p: (props) => <p className="my-3 text-sm leading-relaxed text-label-secondary" {...props} />,
  ul: (props) => <ul className="list-disc pl-5 my-3 space-y-1 text-sm text-label-secondary" {...props} />,
  ol: (props) => <ol className="list-decimal pl-5 my-3 space-y-1 text-sm text-label-secondary" {...props} />,
  li: (props) => <li className="leading-relaxed" {...props} />,
  a: (props) => <a className="text-accent hover:underline" target="_blank" rel="noopener noreferrer" {...props} />,
  strong: (props) => <strong className="font-semibold text-label" {...props} />,
  code: (props) => <code className="bg-background-tertiary px-1.5 py-0.5 rounded text-xs font-mono" {...props} />,
  blockquote: (props) => (
    <blockquote className="border-l-4 border-background-tertiary pl-4 my-4 italic text-label-tertiary" {...props} />
  ),
  table: (props) => <div className="overflow-x-auto my-4"><table className="border-collapse w-full text-xs" {...props} /></div>,
  th: (props) => <th className="border border-background-tertiary px-2.5 py-1.5 bg-background-secondary font-semibold text-left text-label" {...props} />,
  td: (props) => <td className="border border-background-tertiary px-2.5 py-1.5 align-top text-label-secondary" {...props} />,
  hr: (props) => <hr className="my-6 border-background-tertiary" {...props} />,
};

const LANG_LABEL = { en: 'EN', zh: '中文' };

export function LegalDocModal({ slug, initialLang, onClose }) {
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState(null);
  const [lang, setLang] = useState(initialLang || defaultLegalLang());

  useEffect(() => {
    let cancelled = false;
    setDocs(null);
    setError(null);
    fetchLegalDoc(slug)
      .then((d) => { if (!cancelled) setDocs(d); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [slug]);

  // Requested lang missing (e.g. doc only uploaded in one lang) → fall back.
  const doc = docs ? (docs[lang] || docs[lang === 'en' ? 'zh' : 'en']) : null;
  const hasBoth = !!(docs && docs.en && docs.zh);

  // Esc closes
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={doc?.title || 'Legal document'}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-background border border-background-tertiary rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: title · lang toggle · open-in-tab · close */}
        <div className="px-5 py-3.5 border-b border-background-tertiary flex items-center gap-3 flex-shrink-0">
          <h3 className="text-sm font-medium text-label flex-1 min-w-0 truncate">
            {doc?.title || 'Legal document'}
          </h3>
          {hasBoth && (
            <div className="flex items-center rounded-lg bg-background-secondary border border-background-tertiary p-0.5">
              {['en', 'zh'].map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    lang === l ? 'bg-accent text-white' : 'text-label-secondary hover:text-label'
                  }`}
                >
                  {LANG_LABEL[l]}
                </button>
              ))}
            </div>
          )}
          <a
            href={`/legal/${slug}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in new tab"
            className="p-1.5 text-label-tertiary hover:text-label rounded-lg hover:bg-background-secondary transition-colors"
          >
            <ArrowSquareOut size={16} />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-label-tertiary hover:text-label rounded-lg hover:bg-background-secondary transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
              Failed to load document: {error}
            </div>
          )}
          {!error && !doc && (
            <div className="flex items-center gap-2 text-sm text-label-tertiary py-8 justify-center">
              <CircleNotch size={16} className="animate-spin" /> Loading…
            </div>
          )}
          {/* remark-gfm: 律师文书里的裸邮箱(support@uvera.ai)autolink 成
              mailto:,pandoc 转出的 pipe table(Cookie/权限/三方清单)正确成表。 */}
          {doc && <ReactMarkdown remarkPlugins={[remarkGfm]} components={LEGAL_MD_COMPONENTS}>{doc.body}</ReactMarkdown>}
        </div>
      </div>
    </div>
  );
}

/**
 * Inline text link that opens the doc in the modal. children optional —
 * defaults to the doc title in the user's language once loaded (shows the
 * slug-ish fallback before that only if children omitted AND not loaded).
 */
export function LegalDocLink({ slug, lang, className = '', children }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(null);

  // Only fetch the title when no children given (cheap: list endpoint is
  // cached by the browser via Cache-Control, and fetchLegalDoc memoizes).
  useEffect(() => {
    if (children) return;
    let cancelled = false;
    fetchLegalDoc(slug)
      .then((d) => {
        if (cancelled) return;
        const preferred = d[lang || defaultLegalLang()] || d.en || d.zh;
        setTitle(preferred?.title || slug);
      })
      .catch(() => { if (!cancelled) setTitle(slug); });
    return () => { cancelled = true; };
  }, [slug, lang, children]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`text-accent hover:underline cursor-pointer ${className}`}
      >
        {children || title || '…'}
      </button>
      {open && <LegalDocModal slug={slug} initialLang={lang} onClose={() => setOpen(false)} />}
    </>
  );
}

export default LegalDocModal;
