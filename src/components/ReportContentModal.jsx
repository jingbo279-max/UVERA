import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Warning, Check, CircleNotch } from '@phosphor-icons/react';
import { supabase } from '../api/supabaseClient';
import { apiUrl } from '../lib/apiBase';

/**
 * Generic report-content modal — used on Discover cards, series detail
 * pages, and anywhere else a user might want to flag inappropriate or
 * infringing content.
 *
 * Props:
 *   open: boolean
 *   onClose: () => void
 *   contentType: 'recommended_content' | 'series' | 'user_video_upload'
 *   contentId: uuid string
 *   contentTitle?: string  (for snapshot + display)
 *
 * Backend: POST /api/content-reports/submit
 *   - Anonymous reports allowed (DMCA from non-users)
 *   - Authenticated reports get reporter_user_id attribution
 *   - All reports capture IP + UA at the Worker
 *
 * The form is intentionally minimal:
 *   - Reason category (radio, fixed enum)
 *   - Optional detail textarea (≤ 4000 chars)
 *   - Submit
 *
 * Three states: editing → submitting → submitted.
 */

/* id = API enum value (do not translate); labelKey/blurbKey resolve in the
 * `modals` namespace at render time. */
const REASONS = [
  { id: 'copyright', labelKey: 'report.reasons.copyright.label', blurbKey: 'report.reasons.copyright.blurb' },
  { id: 'inappropriate', labelKey: 'report.reasons.inappropriate.label', blurbKey: 'report.reasons.inappropriate.blurb' },
  { id: 'impersonation', labelKey: 'report.reasons.impersonation.label', blurbKey: 'report.reasons.impersonation.blurb' },
  { id: 'spam', labelKey: 'report.reasons.spam.label', blurbKey: 'report.reasons.spam.blurb' },
  { id: 'dangerous', labelKey: 'report.reasons.dangerous.label', blurbKey: 'report.reasons.dangerous.blurb' },
  { id: 'other', labelKey: 'report.reasons.other.label', blurbKey: 'report.reasons.other.blurb' },
];

export default function ReportContentModal({ open, onClose, contentType, contentId, contentTitle }) {
  const { t } = useTranslation('modals');
  const [reason, setReason] = useState('');
  const [detail, setDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  if (!open) return null;

  const reset = () => {
    setReason('');
    setDetail('');
    setError(null);
    setDone(false);
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!reason) {
      setError(t('report.errPickReason'));
      return;
    }
    if (reason === 'other' && (!detail || detail.trim().length < 10)) {
      setError(t('report.errOtherDetail'));
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      // Best-effort attach JWT — if user is logged in we want attribution;
      // if not, the report still goes through anonymously (DMCA flow).
      const headers = { 'Content-Type': 'application/json' };
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      } catch { /* anonymous OK */ }

      const res = await fetch(apiUrl('/api/content-reports/submit'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contentType,
          contentId,
          reason,
          detail: detail.trim() || null,
          reportedTitle: contentTitle || null,
          reportedUrl: typeof window !== 'undefined' ? window.location.href : null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.errMessage || t('report.errSubmitHttp', { status: res.status }));
      }
      setDone(true);
    } catch (err) {
      setError(err.message || t('report.errSubmit'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('report.title')}
    >
      <div
        className="relative bg-background-secondary border border-background-tertiary rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-background-secondary border-b border-background-tertiary px-5 py-3 flex items-center justify-between rounded-t-2xl">
          <div className="flex items-center gap-2">
            <Warning size={18} weight="fill" className="text-amber-500" />
            <h3 className="text-sm font-medium text-label">{t('report.title')}</h3>
          </div>
          <button
            onClick={handleClose}
            disabled={submitting}
            className="p-1.5 text-label-tertiary hover:text-label hover:bg-background-tertiary rounded-full transition-colors disabled:opacity-50"
            aria-label={t('report.close')}
          >
            <X size={14} weight="bold" />
          </button>
        </div>

        {done ? (
          /* ─── Success state ───────────────────────────────────────────── */
          <div className="p-6 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 mx-auto flex items-center justify-center text-emerald-500 mb-4">
              <Check size={28} weight="bold" />
            </div>
            <h4 className="text-base font-medium text-label mb-2">{t('report.successTitle')}</h4>
            <p className="text-sm text-label-secondary mb-5 leading-relaxed">
              {t('report.successBody')}
            </p>
            <button
              onClick={handleClose}
              className="px-5 py-2 bg-accent hover:opacity-90 text-white rounded-xl text-sm font-medium transition-opacity"
            >
              {t('report.close')}
            </button>
          </div>
        ) : (
          /* ─── Editing state ──────────────────────────────────────────── */
          <div className="p-5 space-y-4">
            {contentTitle && (
              <div className="text-xs text-label-tertiary">
                {t('report.reportingPrefix')} <span className="text-label-secondary">{contentTitle}</span>
              </div>
            )}

            <div>
              <p className="text-sm text-label mb-3">{t('report.whyTitle')}</p>
              <div className="space-y-2">
                {REASONS.map((r) => (
                  <label
                    key={r.id}
                    className={`flex gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      reason === r.id
                        ? 'border-accent bg-accent/5'
                        : 'border-background-tertiary hover:border-background-tertiary hover:bg-background'
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={r.id}
                      checked={reason === r.id}
                      onChange={(e) => setReason(e.target.value)}
                      className="mt-1 accent-accent"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-label">{t(r.labelKey)}</div>
                      <div className="text-xs text-label-secondary mt-0.5 leading-relaxed">{t(r.blurbKey)}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-label-secondary mb-1.5">
                {t('report.detailsLabel')} {reason === 'other' && <span className="text-red-500">*</span>}
                <span className="text-label-tertiary">{t('report.detailsOptional')}</span>
              </label>
              <textarea
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                rows={3}
                maxLength={4000}
                placeholder={
                  reason === 'copyright'
                    ? t('report.phCopyright')
                    : reason === 'other'
                    ? t('report.phOther')
                    : t('report.phDefault')
                }
                disabled={submitting}
                className="w-full px-3 py-2 bg-background border border-background-tertiary rounded-xl text-sm text-label placeholder:text-label-tertiary focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50 resize-none"
              />
              <div className="text-[10px] text-label-tertiary mt-1">{detail.length} / 4000</div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500">
                {error}
              </div>
            )}

            <p className="text-[11px] text-label-tertiary leading-relaxed">
              {t('report.disclosure')}
            </p>

            <div className="flex gap-2 justify-end pt-2 border-t border-background-tertiary">
              <button
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2 text-label-secondary hover:text-label hover:bg-background-tertiary rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
              >
                {t('report.cancel')}
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting || !reason}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:bg-background-tertiary disabled:text-label-tertiary disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 min-w-[110px] justify-center"
              >
                {submitting ? (
                  <><CircleNotch size={14} className="animate-spin" /> {t('report.sending')}</>
                ) : (
                  <>{t('report.submit')}</>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
