import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation, Trans } from 'react-i18next';

/* §2026-05-29 Leon round-104 — admin tab URL persistence (whitelist 校验,
 * 防 URL 注入无效 tab 渲染空白)。 */
const VALID_ADMIN_TABS = new Set([
  'users', 'tags', 'admins', 'orders', 'credits', 'beta', 'videos', 'reports',
  'logs', 'help', 'config', 'works', 'system',
  'drama-revenue', 'drama-series', 'drama-settlements', 'drama-ledger', 'drama-acquisition',
]);
import { SignOut, Users, GearSix, Database, CreditCard, PlayCircle, Trash, Plus, X, UploadSimple, WarningCircle, CheckCircle, Star, DotsSixVertical, ArrowsClockwise, PaintBrush, Check, XCircle, Coins, VideoCamera, ChartBar, DownloadSimple, Flag, ArrowSquareOut, MagnifyingGlass, ArrowCounterClockwise, Prohibit, Receipt, Question, PencilSimple, Eye, EyeSlash, ShieldCheck, FileText, Tag, ChatCircleDots, Robot, PaperPlaneTilt, Terminal, CircleNotch, Copy, SquaresFour, Rows } from '@phosphor-icons/react';
import ReactMarkdown from 'react-markdown';
import VideoPlayer from '../../design-system/composites/VideoPlayer';
import {
  checkAdminAuth, checkSuperAdmin, logoutAdmin,
  fetchRegisteredUsers, fetchPaymentOrders,
  fetchUserWorks, fetchRecommendedContentAdmin,
  updateRecommendedContentList, deleteRegisteredUser,
  updateRecommendedContent, deleteRecommendedContent,
  deleteUserWork,
  deletePaymentOrder, addRecommendedContent
} from '../../api/adminService';
import { togglePublishedStatus } from '../../api/worksService';
import AdminUserChip from './AdminUserChip';
import { VIDEO_TAGS as TAG_OPTIONS } from '../../data/videoTags';
// §2026-05-25 fei — Phase 1 / 2 短剧付费 admin views (separate file to keep
//   AdminDashboard.jsx from growing past 8k lines).
import { DramaRevenueView, DramaSeriesView, SettlementsView, PaymentLedgerView, AcquisitionCostsView } from './DramaAdminViews';
import { Coin as DramaCoin, FilmReel, Receipt as ReceiptIcon, Wallet as WalletIcon, Megaphone } from '@phosphor-icons/react';
// §2026-06-16 — 全局语言切换(en / zh-CN / zh-TW),写回 uvera_lang,与 Settings
//   下拉 / header 地球菜单同源,全站生效(非孤立页内开关)。
import { setUserLang, useUserLang, SUPPORTED_LANGS } from '../../utils/i18n';
// §2026-06-16 — 标签管理(三级内容标签树)后台视图 + 作品打标签弹窗 + 标签数据源
import TagManagementView from './TagManagementView';
import TagAssignModal from './TagAssignModal';
import { CONTENT_TAG_TREE, flattenAll } from '../../data/contentTags';
import { fetchTagTree, fetchWorkTags, setWorkTags as apiSetWorkTags } from '../../api/tagService';
import { apiUrl } from '../../lib/apiBase';

// Reusable components

/* §2026-06-16 — admin 顶栏语言切换器。复用全站 uvera_lang 机制(setUserLang/
 *   useUserLang),样式贴合 admin 深色顶栏(与 Refresh Data 按钮一致)。
 *   注意:admin 自身 chrome 文案多为硬编码,切换主要影响 i18n 接线的界面
 *   (主站 / 交付文档 viewer 的 zh-TW 实时繁化等)。 */
const ADMIN_LANG_LABELS = { en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文' };
const AdminLangSwitch = () => {
  const lang = useUserLang();
  return (
    <select
      value={lang}
      onChange={(e) => setUserLang(e.target.value)}
      aria-label="Language"
      className="px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg text-sm font-medium transition-colors border border-zinc-800 cursor-pointer focus:outline-none focus:border-zinc-600"
    >
      {SUPPORTED_LANGS.map((l) => (
        <option key={l} value={l} className="bg-zinc-900 text-zinc-200">{ADMIN_LANG_LABELS[l]}</option>
      ))}
    </select>
  );
};
const StatCard = ({ title, value, icon: Icon, color }) => (
  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 flex items-center justify-between">
    <div>
      <p className="text-zinc-400 text-sm mb-1">{title}</p>
      <h3 className="text-2xl font-bold text-white">{value}</h3>
    </div>
    <div className={`p-3 rounded-lg bg-${color}-500/10 text-${color}-400`}>
      <Icon size={24} />
    </div>
  </div>
);

// Tab Views

/**
 * Beta-access requests management. Lists all `beta_requests` rows with
 * approve / decline actions. RLS enforces admin-only access from
 * Supabase side, so a regular user navigating to /admin/dashboard
 * can't read this even if they bypass the UI gate.
 */
import { supabase } from '../../api/supabaseClient';

/**
 * Reusable client-side pagination footer for admin tables.
 *
 * Why client-side: most admin tables fetch all (or first 200) rows in one
 * shot and need only "the user wants to skim, not scroll forever" pagination,
 * not "we have 50k rows" pagination. Server-side pagination (Range header)
 * is reserved for the truly large lists — OrdersView already does it.
 *
 * Usage pattern in each view:
 *   const [page, setPage] = React.useState(1);
 *   const perPage = 50;
 *   React.useEffect(() => { setPage(1); }, [filterDeps...]);  // reset on filter change
 *   const pageItems = items.slice((page - 1) * perPage, page * perPage);
 *   // ...render pageItems instead of items
 *   <AdminPagination
 *     page={page} perPage={perPage} total={items.length}
 *     onChange={setPage}
 *   />
 *
 * Matches the OrdersView pagination footer styling so the whole admin
 * looks coherent.
 */
const AdminPagination = ({ page, perPage, total, onChange, label = 'items' }) => {
  const { t } = useTranslation('admin');
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  if (totalPages <= 1) {
    // Single page — still show a quiet count so admin knows total.
    return total > 0 ? (
      <div className="bg-zinc-950 border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
        {total} {label}
      </div>
    ) : null;
  }
  const from = (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  return (
    <div className="bg-zinc-950 border-t border-zinc-800 px-4 py-2 flex items-center justify-between text-[11px] text-zinc-500 gap-3 flex-wrap">
      <div>
        {t('common.pagination.showing')} <span className="text-zinc-300">{from}–{to}</span> {t('common.pagination.of')} <span className="text-zinc-300">{total}</span> {label}
        <span className="ml-3 text-zinc-600">· {t('common.pagination.page', { page, totalPages })}</span>
      </div>
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => onChange(1)}
          disabled={page === 1}
          className="px-2 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded disabled:opacity-40 disabled:cursor-not-allowed"
          title={t('common.pagination.firstPage')}
        >
          ‹‹
        </button>
        <button
          type="button"
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page === 1}
          className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded disabled:opacity-40 disabled:cursor-not-allowed"
        >
          ‹ {t('common.pagination.prev')}
        </button>
        <button
          type="button"
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          disabled={page === totalPages}
          className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {t('common.pagination.next')} ›
        </button>
        <button
          type="button"
          onClick={() => onChange(totalPages)}
          disabled={page === totalPages}
          className="px-2 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded disabled:opacity-40 disabled:cursor-not-allowed"
          title={t('common.pagination.lastPage')}
        >
          ››
        </button>
      </div>
    </div>
  );
};

/* React hook that wraps a list with client-side pagination state.
   Reset to page 1 whenever the input items array reference changes
   (which happens on filter changes since callers usually `useMemo`
   the filtered list). */
const useAdminPagination = (items, perPage = 50) => {
  const [page, setPage] = React.useState(1);
  // Auto-reset to page 1 when underlying items count drops below current page's start
  React.useEffect(() => {
    const maxPage = Math.max(1, Math.ceil((items?.length || 0) / perPage));
    if (page > maxPage) setPage(1);
  }, [items, perPage, page]);
  const pageItems = React.useMemo(() => {
    if (!Array.isArray(items)) return [];
    return items.slice((page - 1) * perPage, page * perPage);
  }, [items, page, perPage]);
  return { page, setPage, pageItems, perPage, total: items?.length || 0 };
};

/**
 * Manual credit-grant tool. Used when a Stripe payment succeeded but
 * the webhook didn't reach our worker (e.g. live-mode webhook misconfigured),
 * or for one-off promo credits. Every grant is audit-logged in
 * credit_grants — admins (and the recipient user) can see the trail.
 */
const CreditGrantsView = () => {
  const { t } = useTranslation('admin');
  const [grants, setGrants] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [message, setMessage] = React.useState(null);
  const [form, setForm] = React.useState({
    userEmail: '',
    credits: '',
    tier: '',
    reason: '',
    stripeInvoiceId: '',
  });

  // Reconciliation state — orders that don't have a matching credit_grants row.
  const [unreconciled, setUnreconciled] = React.useState([]);
  const [reconLoading, setReconLoading] = React.useState(true);
  const [fixingId, setFixingId] = React.useState(null);

  // §2026-05-15 client-side pagination (50/page, OrdersView already does server-side)
  const grantsPagination = useAdminPagination(grants, 50);
  const unreconciledPagination = useAdminPagination(unreconciled, 50);

  const loadGrants = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('credit_grants')
        .select('*')
        .order('granted_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      setGrants(data || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  // Find orders that don't have a credit_grants row keyed by stripe_invoice_id.
  // These are payments where the webhook delivered the credit successfully OR
  // failed silently — we can't tell which without checking individual events.
  // The "Auto-fix" button assumes the latter and grants the matching credits.
  const loadReconciliation = async () => {
    setReconLoading(true);
    try {
      const [ordersRes, grantsRes] = await Promise.all([
        supabase
          .from('orders')
          .select('"orderNo", "userId", amount, "createdAt", subject')
          .order('"createdAt"', { ascending: false })
          .limit(200),
        supabase
          .from('credit_grants')
          .select('stripe_invoice_id')
          .not('stripe_invoice_id', 'is', null),
      ]);
      const orders = ordersRes.data || [];
      const grantedInvoices = new Set((grantsRes.data || []).map(g => g.stripe_invoice_id));
      setUnreconciled(orders.filter(o => !grantedInvoices.has(o.orderNo)));
    } catch (e) {
      console.warn('reconciliation load failed:', e.message);
    } finally {
      setReconLoading(false);
    }
  };

  React.useEffect(() => { loadGrants(); loadReconciliation(); }, []);

  // Map order subject like "UVERA starter (monthly)" → tier + credits.
  const TIER_CREDITS = { starter: 500, creator: 1500, studio: 5000 };
  const inferTier = (subject) => {
    if (!subject) return null;
    if (/starter/i.test(subject)) return 'starter';
    if (/creator/i.test(subject)) return 'creator';
    if (/studio/i.test(subject))  return 'studio';
    return null;
  };

  const handleAutoFix = async (order) => {
    const tier = inferTier(order.subject);
    if (!tier) {
      alert(t('credits.alert.cannotResolve', { subject: order.subject }));
      return;
    }
    const credits = TIER_CREDITS[tier];
    if (!confirm(t('credits.confirm.autoFix', { credits, tier, invoice: order.orderNo }))) return;

    setFixingId(order.orderNo);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(apiUrl('/api/admin/grant-credits'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: order.userId,
          credits,
          tier,
          reason: `Reconciliation auto-fix for ${order.subject} (Stripe invoice ${order.orderNo})`,
          stripeInvoiceId: order.orderNo,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.errMessage);
      setMessage({
        type: 'success',
        text: t('credits.msg.fixed', { invoice: order.orderNo, credits, email: data.userEmail }),
      });
      loadGrants();
      loadReconciliation();
    } catch (err) {
      setMessage({ type: 'error', text: '❌ ' + err.message });
    } finally {
      setFixingId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));

      const res = await fetch(apiUrl('/api/admin/grant-credits'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userEmail: form.userEmail.trim(),
          credits: Number(form.credits),
          tier: form.tier || undefined,
          reason: form.reason.trim() || undefined,
          stripeInvoiceId: form.stripeInvoiceId.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.errMessage || t('credits.grantFailed'));

      setMessage({
        type: 'success',
        text: t('credits.msg.granted', { credits: form.credits, email: data.userEmail, balance: data.newCredits })
          + (data.newTier ? ' ' + t('credits.msg.tierSet', { tier: data.newTier }) : ''),
      });
      setForm({ userEmail: '', credits: '', tier: '', reason: '', stripeInvoiceId: '' });
      loadGrants();
      loadReconciliation();
    } catch (err) {
      setMessage({ type: 'error', text: '❌ ' + err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Form */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-zinc-800">
          <h3 className="text-lg font-medium text-white">{t('credits.form.title')}</h3>
          <p className="text-sm text-zinc-400 mt-1">
            {t('credits.form.subtitle')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">{t('credits.form.userEmail')}</label>
              <input
                type="email"
                value={form.userEmail}
                onChange={e => setForm(f => ({ ...f, userEmail: e.target.value }))}
                required
                placeholder="user@example.com"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">{t('credits.form.creditsToAdd')}</label>
              <input
                type="number"
                min="1"
                value={form.credits}
                onChange={e => setForm(f => ({ ...f, credits: e.target.value }))}
                required
                placeholder="500"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">{t('credits.form.tier')} <span className="text-zinc-600">{t('credits.form.optional')}</span></label>
              <select
                value={form.tier}
                onChange={e => setForm(f => ({ ...f, tier: e.target.value }))}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
              >
                <option value="">{t('credits.form.dontChangeTier')}</option>
                <option value="free">free</option>
                <option value="starter">starter</option>
                <option value="creator">creator</option>
                <option value="studio">studio</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">{t('credits.form.stripeInvoiceId')} <span className="text-zinc-600">{t('credits.form.optionalReconciliation')}</span></label>
              <input
                type="text"
                value={form.stripeInvoiceId}
                onChange={e => setForm(f => ({ ...f, stripeInvoiceId: e.target.value }))}
                placeholder="in_1Pxxxx..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500 font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">{t('credits.form.reason')}</label>
              <textarea
                value={form.reason}
                onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
                rows={2}
                placeholder={t('credits.form.reasonPlaceholder')}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500 resize-none"
              />
            </div>
          </div>

          {message && (
            <div className={`p-3 rounded-lg text-sm border ${
              message.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                : 'bg-red-500/10 border-red-500/20 text-red-300'
            }`}>
              {message.text}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !form.userEmail || !form.credits}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
            >
              {submitting ? t('credits.form.granting') : t('credits.form.grantBtn')}
            </button>
          </div>
        </form>
      </div>

      {/* Reconciliation — orders without matching credit_grants */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-medium text-white flex items-center gap-2">
              {t('credits.recon.title')}
              {!reconLoading && unreconciled.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-red-500/15 text-red-400 border border-red-500/30">
                  {t('credits.recon.missing', { count: unreconciled.length })}
                </span>
              )}
              {!reconLoading && unreconciled.length === 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  {t('credits.recon.allClear')}
                </span>
              )}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {t('credits.recon.subtitlePre')} <span className="text-white">{t('credits.recon.autoFix')}</span> {t('credits.recon.subtitlePost')}
            </p>
          </div>
          <button
            onClick={loadReconciliation}
            className="text-zinc-400 hover:text-white p-2 rounded-lg hover:bg-zinc-800 transition-colors"
            title={t('credits.recon.refresh')}
          >
            <ArrowsClockwise size={16} />
          </button>
        </div>

        {reconLoading && <div className="text-zinc-400 p-6 text-sm">{t('credits.recon.checking')}</div>}

        {!reconLoading && unreconciled.length === 0 && (
          <div className="text-zinc-500 p-6 text-sm text-center">
            {t('credits.recon.empty')}
          </div>
        )}

        {!reconLoading && unreconciled.length > 0 && (
          <table className="w-full text-left text-sm text-zinc-300">
            <thead className="bg-zinc-950 text-zinc-500 text-xs uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-medium">{t('credits.recon.th.invoice')}</th>
                <th className="px-4 py-3 font-medium">{t('credits.recon.th.subject')}</th>
                <th className="px-4 py-3 font-medium">{t('credits.recon.th.user')}</th>
                <th className="px-4 py-3 font-medium">{t('credits.recon.th.paid')}</th>
                <th className="px-4 py-3 font-medium">{t('credits.recon.th.when')}</th>
                <th className="px-4 py-3 font-medium text-right">{t('credits.recon.th.action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {unreconciledPagination.pageItems.map(o => {
                const tier = inferTier(o.subject);
                const credits = tier ? TIER_CREDITS[tier] : null;
                const fixing = fixingId === o.orderNo;
                return (
                  <tr key={o.orderNo} className="hover:bg-zinc-800/50">
                    <td className="px-4 py-3 font-mono text-xs text-zinc-400">{o.orderNo}</td>
                    <td className="px-4 py-3 text-xs">{o.subject || <span className="text-zinc-600">—</span>}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-500">{o.userId?.substring(0, 12)}…</td>
                    <td className="px-4 py-3 text-emerald-300">${Number(o.amount || 0).toFixed(2)}</td>
                    <td className="px-4 py-3 text-zinc-400 whitespace-nowrap text-xs">{o.createdAt ? new Date(o.createdAt).toLocaleString() : '—'}</td>
                    <td className="px-4 py-3 text-right">
                      {tier ? (
                        <button
                          onClick={() => handleAutoFix(o)}
                          disabled={fixing}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium rounded transition-colors"
                          title={t('credits.recon.autoFixTitle', { credits, tier })}
                        >
                          {fixing ? t('credits.recon.fixing') : t('credits.recon.autoFixBtn', { credits })}
                        </button>
                      ) : (
                        <span className="text-xs text-zinc-600">{t('credits.recon.manual')}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <AdminPagination
          page={unreconciledPagination.page}
          perPage={unreconciledPagination.perPage}
          total={unreconciledPagination.total}
          onChange={unreconciledPagination.setPage}
          label={t('credits.recon.paginationLabel')}
        />
      </div>

      {/* Audit log */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-medium text-white">{t('credits.audit.title')}</h3>
            <p className="text-xs text-zinc-500 mt-0.5">{t('credits.audit.subtitle', { count: grants.length })}</p>
          </div>
          <button
            onClick={loadGrants}
            className="text-zinc-400 hover:text-white p-2 rounded-lg hover:bg-zinc-800 transition-colors"
            title={t('common.refresh')}
          >
            <ArrowsClockwise size={16} />
          </button>
        </div>

        {loading && <div className="text-zinc-400 p-6 text-sm">{t('common.loading')}</div>}
        {error && <div className="text-red-400 p-6 text-sm">{t('common.failed')}: {error}</div>}
        {!loading && !error && grants.length === 0 && (
          <div className="text-zinc-500 p-6 text-sm text-center">
            {t('credits.audit.empty')}
          </div>
        )}

        {grants.length > 0 && (
          <table className="w-full text-left text-sm text-zinc-300">
            <thead className="bg-zinc-950 text-zinc-500 text-xs uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-medium">{t('credits.audit.th.when')}</th>
                <th className="px-4 py-3 font-medium">{t('credits.audit.th.user')}</th>
                <th className="px-4 py-3 font-medium text-right">{t('credits.audit.th.credits')}</th>
                <th className="px-4 py-3 font-medium">{t('credits.audit.th.tier')}</th>
                <th className="px-4 py-3 font-medium">{t('credits.audit.th.invoice')}</th>
                <th className="px-4 py-3 font-medium">{t('credits.audit.th.reason')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {grantsPagination.pageItems.map(g => (
                <tr key={g.id} className="hover:bg-zinc-800/50">
                  <td className="px-4 py-3 text-zinc-400 whitespace-nowrap text-xs">{new Date(g.granted_at).toLocaleString()}</td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-400">{g.user_id?.substring(0, 8)}…</td>
                  <td className="px-4 py-3 text-right font-medium text-emerald-300">+{g.amount}</td>
                  <td className="px-4 py-3 text-xs">{g.tier || <span className="text-zinc-600">—</span>}</td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-500">{g.stripe_invoice_id || <span className="text-zinc-600">—</span>}</td>
                  <td className="px-4 py-3 text-xs text-zinc-400 max-w-[280px] truncate" title={g.reason || ''}>{g.reason || <span className="text-zinc-600">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <AdminPagination
          page={grantsPagination.page}
          perPage={grantsPagination.perPage}
          total={grantsPagination.total}
          onChange={grantsPagination.setPage}
          label={t('credits.audit.paginationLabel')}
        />
      </div>
    </div>
  );
};

const BetaRequestsView = () => {
  const { t } = useTranslation('admin');
  const [requests, setRequests] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const pagination = useAdminPagination(requests, 50);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch requests + the requesting user's email/contact for display.
      // We can't easily join to auth.users from anon client, so the row
      // shape is just (id, user_id, feature, status, created_at, notes).
      // For now show user_id; a future migration can add a denormalized
      // user_email column or use a Supabase database view.
      const { data, error } = await supabase
        .from('beta_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setRequests(data || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); }, []);

  const updateStatus = async (id, status) => {
    try {
      const { error } = await supabase
        .from('beta_requests')
        .update({ status })
        .eq('id', id);
      if (error) throw error;
      setRequests(prev => prev.map(r => (r.id === id ? { ...r, status } : r)));
    } catch (e) {
      alert(t('beta.alert.updateFailed') + ' ' + e.message);
    }
  };

  if (loading) return <div className="text-zinc-400 p-6">{t('common.loading')}</div>;
  if (error) return <div className="text-red-400 p-6">{t('common.failed')}: {error}</div>;
  if (requests.length === 0) {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
        <PaintBrush size={32} className="mx-auto text-zinc-600 mb-3" />
        <p className="text-zinc-400 text-sm">{t('beta.empty.title')}</p>
        <p className="text-zinc-500 text-xs mt-1">{t('beta.empty.hint')}</p>
      </div>
    );
  }

  const statusColor = {
    pending:  'bg-amber-500/15 text-amber-300 border-amber-500/30',
    approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    declined: 'bg-red-500/15 text-red-300 border-red-500/30',
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <table className="w-full text-left text-sm text-zinc-300">
        <thead className="bg-zinc-950 text-zinc-500 text-xs uppercase tracking-wider">
          <tr>
            <th className="px-6 py-4 font-medium">{t('beta.th.userId')}</th>
            <th className="px-6 py-4 font-medium">{t('beta.th.feature')}</th>
            <th className="px-6 py-4 font-medium">{t('beta.th.requested')}</th>
            <th className="px-6 py-4 font-medium">{t('beta.th.status')}</th>
            <th className="px-6 py-4 font-medium text-right">{t('beta.th.actions')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {pagination.pageItems.map(r => (
            <tr key={r.id} className="hover:bg-zinc-800/50">
              <td className="px-6 py-4 font-mono text-xs text-zinc-400">{r.user_id?.substring(0, 12)}…</td>
              <td className="px-6 py-4 text-white">{r.feature}</td>
              <td className="px-6 py-4 text-zinc-400">{new Date(r.created_at).toLocaleDateString()}</td>
              <td className="px-6 py-4">
                <span className={`px-2.5 py-1 rounded-full text-xs font-medium border capitalize ${statusColor[r.status] || 'bg-zinc-700/40 text-zinc-300 border-zinc-700'}`}>
                  {r.status}
                </span>
              </td>
              <td className="px-6 py-4 text-right">
                {r.status === 'pending' && (
                  <div className="flex gap-1 justify-end">
                    <button
                      onClick={() => updateStatus(r.id, 'approved')}
                      className="px-2 py-1 text-xs bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 rounded transition-colors flex items-center gap-1"
                      title={t('beta.action.approve')}
                    >
                      <Check size={12} weight="bold" /> {t('beta.action.approve')}
                    </button>
                    <button
                      onClick={() => updateStatus(r.id, 'declined')}
                      className="px-2 py-1 text-xs bg-red-500/20 text-red-300 hover:bg-red-500/30 rounded transition-colors flex items-center gap-1"
                      title={t('beta.action.decline')}
                    >
                      <XCircle size={12} weight="bold" /> {t('beta.action.decline')}
                    </button>
                  </div>
                )}
                {r.status !== 'pending' && (
                  <button
                    onClick={() => updateStatus(r.id, 'pending')}
                    className="px-2 py-1 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
                    title={t('beta.action.resetTitle')}
                  >
                    {t('beta.action.reset')}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <AdminPagination
        page={pagination.page}
        perPage={pagination.perPage}
        total={pagination.total}
        onChange={pagination.setPage}
        label={t('beta.paginationLabel')}
      />
    </div>
  );
};

/**
 * Review queue for user-uploaded videos. Each row in user_video_uploads
 * with status='pending_review' shows up here. Admin can:
 *   - Preview the video via embedded Cloudflare Stream player
 *   - Approve  → status='approved' + insert into recommended_content
 *               (so the video is published on Discover per 2026-05-07 product call)
 *   - Reject   → status='rejected' with required reason (returned to user)
 *
 * Backend: /api/admin/user-videos/list, /api/admin/user-videos/review
 * Schema: migrations/20260507_user_video_uploads.up.sql
 */
const UserVideosReviewView = () => {
  const { t } = useTranslation('admin');
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [filter, setFilter] = React.useState('pending_review'); // pending_review | approved | rejected | all
  const [reviewingId, setReviewingId] = React.useState(null);
  const pagination = useAdminPagination(items, 50);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      const r = await fetch(apiUrl(`/api/admin/user-videos/list?status=${filter}`), {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      setItems(data.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [filter]);

  const review = async (id, action) => {
    let rejectionReason = null;
    if (action === 'reject') {
      rejectionReason = window.prompt(t('videos.prompt.rejectReason'));
      if (!rejectionReason || rejectionReason.trim().length < 5) {
        if (rejectionReason !== null) alert(t('videos.alert.reasonTooShort'));
        return;
      }
    } else if (!window.confirm(t('videos.confirm.approve'))) {
      return;
    }

    setReviewingId(id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/user-videos/review'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ recordId: id, action, rejectionReason })
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      // Optimistic local update — also reload to reflect any backend-side edits
      setItems(prev => prev.filter(i => i.id !== id));
      // small delay to let DB settle, then reload counts
      setTimeout(() => load(), 250);
    } catch (e) {
      alert(t('videos.alert.reviewFailed', { message: e.message }));
    } finally {
      setReviewingId(null);
    }
  };

  const FILTERS = [
    { id: 'pending_review', label: t('videos.filter.pending') },
    { id: 'approved',       label: t('videos.filter.approved') },
    { id: 'rejected',       label: t('videos.filter.rejected') },
    { id: 'all',            label: t('videos.filter.all') },
  ];

  return (
    <div className="space-y-4">
      {/* Filter tabs */}
      <div className="flex gap-2">
        {FILTERS.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              filter === f.id ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            {f.label}
          </button>
        ))}
        <button
          onClick={load}
          className="ml-auto px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-900 rounded-lg transition-colors"
        >
          {t('common.refresh')}
        </button>
      </div>

      {loading && <div className="text-zinc-400 p-6 text-sm">{t('common.loading')}</div>}
      {error && <div className="text-red-400 p-6 text-sm">{t('common.failed')}: {error}</div>}
      {!loading && !error && items.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
          <VideoCamera size={32} className="mx-auto text-zinc-600 mb-3" />
          <p className="text-zinc-400 text-sm">{t('videos.empty')}</p>
        </div>
      )}

      {/* Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {pagination.pageItems.map(item => {
          const sizeMB = item.file_size_bytes ? (item.file_size_bytes / 1024 / 1024).toFixed(1) : '?';
          const isPending = item.status === 'pending_review';
          const isReviewing = reviewingId === item.id;
          return (
            <div key={item.id} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              {/* Stream player */}
              {item.stream_uid ? (
                <div className="aspect-video bg-black">
                  <iframe
                    src={`https://iframe.cloudflarestream.com/${item.stream_uid}?preload=metadata`}
                    className="w-full h-full border-0"
                    allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="aspect-video bg-black flex items-center justify-center text-zinc-600 text-xs">
                  {t('videos.noStreamUid')}
                </div>
              )}

              <div className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-medium text-white text-sm leading-snug">{item.title}</h4>
                  <span className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold border shrink-0 ${
                    item.status === 'pending_review' ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' :
                    item.status === 'approved' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' :
                    item.status === 'rejected' ? 'bg-red-500/15 text-red-300 border-red-500/30' :
                    'bg-zinc-700 text-zinc-300 border-zinc-600'
                  }`}>
                    {item.status.replace('_', ' ')}
                  </span>
                </div>

                {item.description && (
                  <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">{item.description}</p>
                )}

                <div className="text-[11px] text-zinc-500 space-y-0.5 pt-2 border-t border-zinc-800">
                  <div><span className="text-zinc-600">{t('videos.meta.submitter')}</span> {item.user_email || item.user_id}</div>
                  <div><span className="text-zinc-600">{t('videos.meta.size')}</span> {sizeMB} MB · <span className="text-zinc-600">{t('videos.meta.filename')}</span> {item.original_filename || '—'}</div>
                  <div><span className="text-zinc-600">{t('videos.meta.submitted')}</span> {new Date(item.created_at).toLocaleString()}</div>
                  <div><span className="text-zinc-600">{t('videos.meta.copyrightAck')}</span> {new Date(item.copyright_acknowledged_at).toLocaleString()} <span className="text-zinc-600">({item.copyright_text_version})</span></div>
                  {item.submitter_ip && <div><span className="text-zinc-600">{t('videos.meta.ip')}</span> {item.submitter_ip}</div>}
                  {item.rejection_reason && (
                    <div className="text-red-400 mt-1"><span className="text-zinc-600">{t('videos.meta.rejection')}</span> {item.rejection_reason}</div>
                  )}
                </div>

                {isPending && (
                  <div className="flex gap-2 pt-3">
                    <button
                      onClick={() => review(item.id, 'approve')}
                      disabled={isReviewing}
                      className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1"
                    >
                      <Check size={14} weight="bold" /> {t('videos.action.approvePublish')}
                    </button>
                    <button
                      onClick={() => review(item.id, 'reject')}
                      disabled={isReviewing}
                      className="flex-1 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1"
                    >
                      <XCircle size={14} weight="bold" /> {t('videos.action.reject')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <AdminPagination
        page={pagination.page}
        perPage={pagination.perPage}
        total={pagination.total}
        onChange={pagination.setPage}
        label={t('videos.paginationLabel')}
      />
    </div>
  );
};

/**
 * Detailed generation log viewer + CSV export.
 *
 * Each row corresponds to one /api/volcengine/video/submit call. The Worker
 * inserts the row at submit time (status='started') and updates it when the
 * task transitions to terminal status (succeeded/failed). See
 * migrations/20260508_generation_logs.up.sql for the full schema.
 *
 * UI features:
 *   - Filters: status, generation_type, date range, user email substring
 *   - Summary at top: total cost USD, total credits, success rate
 *   - Sortable table (default: started_at DESC)
 *   - "Export CSV" → builds CSV client-side from the loaded rows
 *
 * Data flow: direct Supabase query (RLS limits to admin), no Worker proxy
 * needed. Default page size 200; admin can bump via "Load more" if needed.
 */
const GenerationLogsView = () => {
  const { t } = useTranslation('admin');
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [typeFilter, setTypeFilter] = React.useState('all');
  const [emailFilter, setEmailFilter] = React.useState('');
  const [daysFilter, setDaysFilter] = React.useState(30);
  const [pageSize, setPageSize] = React.useState(200);  // server fetch cap
  const [detail, setDetail] = React.useState(null);
  // §2026-05-15 client-side pagination at 50/page — server fetch can still
  // pull up to 200/500/1000 via the "Load more" dropdown; client paginates
  // whatever's loaded.
  const pagination = useAdminPagination(items, 50);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from('generation_logs')
        .select('*')
        .order('started_at', { ascending: false })
        .limit(pageSize);

      if (statusFilter !== 'all') query = query.eq('status', statusFilter);
      if (typeFilter !== 'all') query = query.eq('generation_type', typeFilter);
      if (daysFilter > 0) {
        const since = new Date(Date.now() - daysFilter * 24 * 60 * 60 * 1000).toISOString();
        query = query.gte('started_at', since);
      }
      if (emailFilter.trim()) {
        // Case-insensitive substring match on denormalized user_email column
        query = query.ilike('user_email', `%${emailFilter.trim()}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      setItems(data || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [statusFilter, typeFilter, daysFilter, pageSize]);

  // ── CSV export ──────────────────────────────────────────────────────────
  // Builds CSV from currently-loaded items. Uses RFC 4180 quoting:
  // double-quote-wrap any field containing comma/quote/newline; escape
  // internal double-quotes by doubling them. UTF-8 BOM prefix so Excel on
  // Windows opens Chinese characters correctly without manual import.
  const exportCsv = () => {
    const columns = [
      { key: 'started_at',           label: t('logs.csv.startedAt') },
      { key: 'finished_at',          label: t('logs.csv.finishedAt') },
      { key: 'duration_ms',          label: t('logs.csv.durationMs') },
      { key: 'status',               label: t('logs.csv.status') },
      { key: 'http_status',          label: t('logs.csv.httpStatus') },
      { key: 'user_email',           label: t('logs.csv.userEmail') },
      { key: 'generation_type',      label: t('logs.csv.type') },
      { key: 'endpoint',             label: t('logs.csv.endpoint') },
      { key: 'vendor',               label: t('logs.csv.vendor') },
      { key: 'model',                label: t('logs.csv.model') },
      { key: 'task_id',              label: t('logs.csv.taskId') },
      { key: 'resolution',           label: t('logs.csv.resolution') },
      { key: 'duration_seconds',     label: t('logs.csv.durationS') },
      { key: 'ratio',                label: t('logs.csv.ratio') },
      { key: 'reference_image_count',label: t('logs.csv.refImages') },
      { key: 'has_video_reference',  label: t('logs.csv.hasVideoRef') },
      { key: 'credits_charged',      label: t('logs.csv.tokensCharged') },
      // §2026-06-06 fei — 失败退款标记(退款本体在 credit_tx,这里是 generation_logs 行上的镜像)
      { key: 'refunded',             label: t('logs.csv.refunded') },
      { key: 'refunded_credits',     label: t('logs.csv.refundedCredits') },
      { key: 'cost_usd',             label: t('logs.csv.costUsd') },
      // §2026-05-31 fei — cost_basis + BytePlus actuals so CSV can
      //   distinguish estimated vs reconciled rows for invoice matching.
      { key: 'cost_basis',                     label: t('logs.csv.costBasis') },
      { key: 'actual_completion_tokens',       label: t('logs.csv.actualTokens') },
      { key: 'actual_video_duration_seconds',  label: t('logs.csv.actualDurationS') },
      // §2026-05-30 fei Bug 4 — admin can sort/filter CSV by session_id
      //   to compute total cost per render in Excel.
      { key: 'render_session_id',    label: t('logs.csv.renderSession') },
      // §2026-05-26 fei — per-call token usage (NULL for non-LLM rows)
      { key: 'input_tokens',         label: t('logs.csv.inputTokens') },
      { key: 'output_tokens',        label: t('logs.csv.outputTokens') },
      { key: 'response_size_bytes',  label: t('logs.csv.responseBytes') },
      { key: 'prompt_length',        label: t('logs.csv.promptLength') },
      { key: 'prompt',               label: t('logs.csv.prompt') },
      // request_params is JSONB — flatten to a JSON string for CSV
      { key: 'request_params',       label: t('logs.csv.requestParams'),
        format: (v) => v ? JSON.stringify(v) : '' },
      { key: 'output_url',           label: t('logs.csv.outputUrl') },
      { key: 'error_message',        label: t('logs.csv.error') },
      { key: 'client_ip',            label: t('logs.csv.ip') },
      { key: 'user_agent',           label: t('logs.csv.userAgent') },
    ];

    const escapeCell = (v) => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      if (/[",\n\r]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const lines = [
      columns.map(c => escapeCell(c.label)).join(','),
      ...items.map(row => columns.map(c => {
        const raw = row[c.key];
        const v = c.format ? c.format(raw) : raw;
        return escapeCell(v);
      }).join(','))
    ];
    const csv = '﻿' + lines.join('\r\n');  // BOM for Excel UTF-8

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ts = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    a.download = `uvera_generation_logs_${ts}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // ── Summary stats over the loaded set ───────────────────────────────────
  const stats = React.useMemo(() => {
    const succeeded = items.filter(i => i.status === 'succeeded');
    const failed = items.filter(i => i.status === 'failed');
    const totalCostUsd = items.reduce((s, i) => s + Number(i.cost_usd || 0), 0);
    const totalCredits = items.reduce((s, i) => s + Number(i.credits_charged || 0), 0);
    const totalSeconds = items.reduce((s, i) => s + Number(i.duration_seconds || 0), 0);
    const successRate = items.length > 0
      ? ((succeeded.length / items.length) * 100).toFixed(1)
      : '—';
    const avgRenderMs = succeeded.length > 0
      ? Math.round(succeeded.reduce((s, i) => s + Number(i.duration_ms || 0), 0) / succeeded.length)
      : null;
    return {
      total: items.length,
      succeededCount: succeeded.length,
      failedCount: failed.length,
      totalCostUsd,
      totalCredits,
      totalSeconds,
      successRate,
      avgRenderMs,
    };
  }, [items]);

  const STATUS_FILTERS = [
    { id: 'all',          label: t('logs.statusFilter.all') },
    { id: 'started',      label: t('logs.statusFilter.running') },
    { id: 'succeeded',    label: t('logs.statusFilter.succeeded') },
    { id: 'failed',       label: t('logs.statusFilter.failed') },
    { id: 'timeout',      label: t('logs.statusFilter.timeout') },
  ];

  // Mirrors the generation_type CHECK constraint in
  // migrations/20260509_generation_logs_extend.up.sql
  // + 20260522_generation_logs_storyboard_type.up.sql (storyboard_image).
  const TYPE_FILTERS = [
    { id: 'all',                label: t('logs.typeFilter.all') },
    { id: 'video',              label: t('logs.typeFilter.video') },
    { id: 'storyboard_image',   label: t('logs.typeFilter.storyboard') },
    { id: 'concept_image',      label: t('logs.typeFilter.conceptImage') },
    { id: 'asset_describe',     label: t('logs.typeFilter.describe') },
    { id: 'optimize_prompt',    label: t('logs.typeFilter.optimizePrompt') },
    { id: 'random_ideas',       label: t('logs.typeFilter.ideas') },
    { id: 'script',             label: t('logs.typeFilter.script') },
    { id: 'user_video_upload',  label: t('logs.typeFilter.userUpload') },
  ];

  const DAYS_FILTERS = [1, 7, 30, 90, 0];  // 0 = all-time

  return (
    <div className="space-y-4">
      {/* ─── Summary cards ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">{t('logs.summary.totalGenerations')}</div>
          <div className="text-2xl font-bold text-white mt-1">{stats.total}</div>
          <div className="text-[11px] text-zinc-500 mt-1">
            {t('logs.summary.successBreakdown', { ok: stats.succeededCount, fail: stats.failedCount, rate: stats.successRate })}
          </div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">{t('logs.summary.cost')}</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">${stats.totalCostUsd.toFixed(2)}</div>
          <div className="text-[11px] text-zinc-500 mt-1">{t('logs.summary.costNote')}</div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">{t('logs.summary.tokensCharged')}</div>
          <div className="text-2xl font-bold text-blue-400 mt-1">{stats.totalCredits.toLocaleString()}</div>
          <div className="text-[11px] text-zinc-500 mt-1">{t('logs.summary.totalRender', { seconds: stats.totalSeconds })}</div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">{t('logs.summary.avgRenderTime')}</div>
          <div className="text-2xl font-bold text-purple-400 mt-1">
            {stats.avgRenderMs != null ? `${(stats.avgRenderMs / 1000).toFixed(1)}s` : '—'}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1">{t('logs.summary.succeededOnly')}</div>
        </div>
      </div>

      {/* ─── Filters + actions ─────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2 bg-zinc-950 border border-zinc-900 rounded-xl p-3">
        <div className="flex gap-1">
          {STATUS_FILTERS.map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                statusFilter === f.id ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {/* Type filter — added v1.0.7 with extended generation_logs */}
        <div className="flex gap-1 ml-2 border-l border-zinc-800 pl-2">
          {TYPE_FILTERS.map(f => (
            <button
              key={f.id}
              onClick={() => setTypeFilter(f.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                typeFilter === f.id ? 'bg-purple-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1 ml-2 border-l border-zinc-800 pl-2">
          {DAYS_FILTERS.map(d => (
            <button
              key={d}
              onClick={() => setDaysFilter(d)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                daysFilter === d ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {d === 0 ? t('logs.daysFilter.allTime') : t('logs.daysFilter.lastDays', { days: d })}
            </button>
          ))}
        </div>
        <input
          type="text"
          placeholder={t('logs.emailFilterPlaceholder')}
          value={emailFilter}
          onChange={(e) => setEmailFilter(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') load(); }}
          onBlur={load}
          className="ml-2 px-3 py-1 text-xs bg-zinc-900 border border-zinc-800 text-white rounded-md placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 w-48"
        />
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          className="px-2 py-1 text-xs bg-zinc-900 border border-zinc-800 text-white rounded-md focus:outline-none"
        >
          <option value={100}>100</option>
          <option value={200}>200</option>
          <option value={500}>500</option>
          <option value={1000}>1000</option>
        </select>
        <button
          onClick={load}
          className="px-3 py-1 text-xs font-medium bg-zinc-900 text-zinc-300 hover:text-white rounded-md transition-colors flex items-center gap-1"
        >
          <ArrowsClockwise size={12} /> {t('common.refresh')}
        </button>
        <button
          onClick={exportCsv}
          disabled={items.length === 0}
          className="ml-auto px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-md transition-colors flex items-center gap-1"
        >
          <DownloadSimple size={14} /> {t('logs.exportCsv', { count: items.length })}
        </button>
      </div>

      {/* ─── Table ─────────────────────────────────────────────────────── */}
      {loading && <div className="text-zinc-400 p-6 text-sm">{t('common.loading')}</div>}
      {error && <div className="text-red-400 p-6 text-sm">{t('common.failed')}: {error}</div>}
      {!loading && !error && items.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
          <ChartBar size={32} className="mx-auto text-zinc-600 mb-3" />
          <p className="text-zinc-400 text-sm">{t('logs.empty.title')}</p>
          <p className="text-zinc-500 text-xs mt-1">{t('logs.empty.hint')}</p>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-zinc-950 border-b border-zinc-800">
                <tr className="text-zinc-500 uppercase tracking-wider text-[10px]">
                  <th className="px-3 py-2 text-left font-medium">{t('logs.table.started')}</th>
                  <th className="px-3 py-2 text-left font-medium">{t('logs.table.status')}</th>
                  <th className="px-3 py-2 text-left font-medium">{t('logs.table.type')}</th>
                  <th className="px-3 py-2 text-left font-medium">{t('logs.table.endpoint')}</th>
                  <th className="px-3 py-2 text-left font-medium">{t('logs.table.user')}</th>
                  <th className="px-3 py-2 text-left font-medium">{t('logs.table.model')}</th>
                  <th className="px-3 py-2 text-right font-medium">{t('logs.table.usd')}</th>
                  <th className="px-3 py-2 text-right font-medium">{t('logs.table.render')}</th>
                  <th className="px-3 py-2 text-left font-medium">{t('logs.table.promptParams')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {pagination.pageItems.map(r => {
                  const renderSec = r.duration_ms ? (r.duration_ms / 1000).toFixed(1) : '—';
                  const summary = r.prompt
                    ? r.prompt
                    : r.request_params
                      ? Object.entries(r.request_params).map(([k, v]) => `${k}=${v}`).slice(0, 3).join(' · ')
                      : '—';
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-zinc-950/50 cursor-pointer"
                      onClick={() => setDetail(r)}
                    >
                      <td className="px-3 py-2 text-zinc-300 whitespace-nowrap">
                        {new Date(r.started_at).toLocaleString(undefined, {
                          month: '2-digit', day: '2-digit',
                          hour: '2-digit', minute: '2-digit', second: '2-digit'
                        })}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          r.status === 'succeeded' ? 'bg-emerald-500/15 text-emerald-300' :
                          r.status === 'failed'    ? 'bg-red-500/15 text-red-300' :
                          r.status === 'started'   ? 'bg-amber-500/15 text-amber-300' :
                          'bg-zinc-700 text-zinc-300'
                        }`}>{r.status}</span>
                        {/* §2026-06-06 fei — 失败已退款标记,FAILED 行直接可见(退款本体在 credit_tx) */}
                        {r.refunded && (
                          <div className="text-[9px] text-blue-300/90 mt-0.5 font-semibold uppercase tracking-wider"
                               title={t('logs.row.refundedTitle', { credits: r.refunded_credits || 0 }) + (r.refunded_at ? ' @ ' + new Date(r.refunded_at).toLocaleString() : '')}>
                            {t('logs.row.refundedBadge', { credits: r.refunded_credits || 0 })}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          r.generation_type === 'video'             ? 'bg-purple-500/10 text-purple-300' :
                          r.generation_type === 'storyboard_image'  ? 'bg-fuchsia-500/10 text-fuchsia-300' :
                          r.generation_type === 'concept_image'     ? 'bg-blue-500/10 text-blue-300' :
                          r.generation_type === 'asset_describe'    ? 'bg-cyan-500/10 text-cyan-300' :
                          r.generation_type === 'optimize_prompt'   ? 'bg-amber-500/10 text-amber-300' :
                          r.generation_type === 'random_ideas'      ? 'bg-pink-500/10 text-pink-300' :
                          r.generation_type === 'script'            ? 'bg-emerald-500/10 text-emerald-300' :
                                                                      'bg-zinc-700/30 text-zinc-300'
                        }`}>{r.generation_type || '?'}</span>
                      </td>
                      <td className="px-3 py-2 text-zinc-400 font-mono text-[10px] max-w-[200px] truncate" title={r.endpoint || ''}>
                        {r.endpoint || '—'}
                      </td>
                      <td className="px-3 py-2 text-zinc-400 max-w-[160px] truncate" title={r.user_email || r.user_id}>
                        {r.user_email || (r.user_id ? r.user_id.substring(0, 8) + '…' : <span className="italic text-zinc-600">{t('logs.row.anon')}</span>)}
                      </td>
                      <td className="px-3 py-2 text-zinc-400 max-w-[140px] truncate text-[10px]" title={r.model || ''}>
                        {r.model ? (r.model.length > 24 ? r.model.substring(0, 22) + '…' : r.model) : '—'}
                      </td>
                      {/* §2026-05-26 fei — 4dp so sub-cent LLM token costs (e.g.
                          $0.0008 for a multi-segment script call) don't render
                          as $0.000. Tokens shown as superscript so power users
                          can sanity-check pricing without expanding the row.
                          §2026-05-30 fei — Bug 3 fix: "Subsidized" badge when
                          cost_usd > 0 but credits_charged is NULL (e.g. character
                          board is intentionally free). Without the badge admin
                          couldn't tell "subsidized item" from "logging bug". */}
                      <td className="px-3 py-2 text-emerald-400 text-right tabular-nums">
                        <div>${Number(r.cost_usd || 0).toFixed(4)}</div>
                        {/* §2026-05-31 fei — cost_basis badge:
                            'actual' (green) = reconciled with BytePlus usage
                            'estimate' (zinc) = pre-render rate-table estimate
                            null = older row pre-reconciliation feature */}
                        {r.cost_basis === 'actual' && (
                          <div className="text-[9px] text-emerald-500/80 mt-0.5 uppercase tracking-wider font-semibold" title={t('logs.row.actualTitle')}>
                            {t('logs.row.actual')}
                          </div>
                        )}
                        {r.cost_basis === 'estimate' && (
                          <div className="text-[9px] text-zinc-500 mt-0.5 uppercase tracking-wider" title={t('logs.row.estimateTitle')}>
                            {t('logs.row.estimate')}
                          </div>
                        )}
                        {/* §2026-05-31 fei — actual usage numbers (BytePlus) */}
                        {(r.actual_completion_tokens != null || r.actual_video_duration_seconds != null) && (
                          <div className="text-[9px] text-cyan-400/80 mt-0.5" title={t('logs.row.actualUsageTitle')}>
                            {r.actual_completion_tokens != null && (
                              <span>{Number(r.actual_completion_tokens).toLocaleString()}tk</span>
                            )}
                            {r.actual_completion_tokens != null && r.actual_video_duration_seconds != null && ' · '}
                            {r.actual_video_duration_seconds != null && (
                              <span>{Number(r.actual_video_duration_seconds).toFixed(1)}s</span>
                            )}
                          </div>
                        )}
                        {Number(r.cost_usd || 0) > 0 && (r.credits_charged == null || Number(r.credits_charged) === 0) && (
                          <div className="text-[9px] text-amber-400 mt-0.5 uppercase tracking-wider font-semibold" title={t('logs.row.subsidizedTitle')}>
                            {t('logs.row.subsidized')}
                          </div>
                        )}
                        {(r.input_tokens != null || r.output_tokens != null) && (
                          <div className="text-[9px] text-zinc-500 mt-0.5">
                            {Number(r.input_tokens || 0).toLocaleString()}↓ {Number(r.output_tokens || 0).toLocaleString()}↑
                          </div>
                        )}
                        {r.render_session_id && (
                          <div
                            className="text-[9px] text-indigo-400/80 mt-0.5 font-mono cursor-help"
                            title={t('logs.row.renderSessionTitle', { id: r.render_session_id })}
                          >
                            ↔ {r.render_session_id.substring(0, 6)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-zinc-400 text-right tabular-nums">
                        <div>{renderSec}s</div>
                        {/* §2026-06-02 甲方需求 — 本次生成扣除的用户 Tokens(credits_charged)。
                            标 "Tokens" 与上方 USD 列里的厂商算力 token(input/output "tok" /
                            BytePlus "tk")区分,避免混淆。数据列仍是 credits_charged。 */}
                        {r.credits_charged != null && Number(r.credits_charged) > 0 && (
                          <div className="text-[9px] text-blue-400 mt-0.5 font-medium" title={t('logs.row.tokensTitle')}>
                            {t('logs.row.tokensCharged', { count: Number(r.credits_charged).toLocaleString() })}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-zinc-400 max-w-[280px] truncate" title={summary}>
                        {summary}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <AdminPagination
            page={pagination.page}
            perPage={pagination.perPage}
            total={pagination.total}
            onChange={pagination.setPage}
            label={t('logs.paginationLabel')}
          />
          <div className="bg-zinc-950 border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
            {t('logs.footerNote', { count: items.length, cap: pageSize })}
          </div>
        </div>
      )}

      {/* ─── Detail drawer ─────────────────────────────────────────────── */}
      {detail && (
        <div
          className="fixed inset-0 z-[200] flex items-end justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setDetail(null)}
        >
          <div
            className="w-full max-w-lg h-full bg-zinc-900 border-l border-zinc-800 shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 px-5 py-3 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <ChartBar size={16} className="text-zinc-500" />
                <h3 className="text-sm font-medium text-white">{t('logs.detail.title')}</h3>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="p-1.5 text-zinc-500 hover:text-white rounded transition-colors"
              >
                <X size={14} weight="bold" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-zinc-300">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold ${
                    detail.status === 'succeeded' ? 'bg-emerald-500/15 text-emerald-300' :
                    detail.status === 'failed'    ? 'bg-red-500/15 text-red-300' :
                    detail.status === 'started'   ? 'bg-amber-500/15 text-amber-300' :
                                                    'bg-zinc-700 text-zinc-300'
                  }`}>{detail.status}</span>
                  <span className="text-zinc-600 text-[10px]">·</span>
                  <span className="text-zinc-400 text-[11px]">{detail.generation_type}</span>
                  {detail.http_status && (
                    <>
                      <span className="text-zinc-600 text-[10px]">·</span>
                      <span className="text-zinc-400 text-[11px]">HTTP {detail.http_status}</span>
                    </>
                  )}
                </div>
                <div className="font-mono text-[11px] text-blue-300 break-all">{detail.endpoint || '—'}</div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-zinc-950 border border-zinc-800 rounded p-2">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('logs.detail.started')}</div>
                  <div className="text-zinc-300 mt-1">{new Date(detail.started_at).toLocaleString()}</div>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 rounded p-2">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('logs.detail.finished')}</div>
                  <div className="text-zinc-300 mt-1">{detail.finished_at ? new Date(detail.finished_at).toLocaleString() : <span className="italic text-zinc-600">—</span>}</div>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 rounded p-2">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('logs.detail.duration')}</div>
                  <div className="text-zinc-300 mt-1 tabular-nums">
                    {detail.duration_ms != null ? `${detail.duration_ms} ms (${(detail.duration_ms / 1000).toFixed(2)}s)` : '—'}
                  </div>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 rounded p-2">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('logs.detail.costTokens')}</div>
                  <div className="text-zinc-300 mt-1 tabular-nums">
                    <span className="text-emerald-400">${Number(detail.cost_usd || 0).toFixed(6)}</span>
                    {detail.credits_charged != null && <span className="text-blue-400 ml-2" title={t('logs.detail.creditsChargedTitle')}>{t('logs.row.tokensCharged', { count: Number(detail.credits_charged).toLocaleString() })}</span>}
                    {/* §2026-05-31 fei — cost_basis badge */}
                    {detail.cost_basis === 'actual' && <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] uppercase tracking-wider font-semibold" title={t('logs.detail.actualBadgeTitle')}>{t('logs.detail.actualBadge')}</span>}
                    {detail.cost_basis === 'estimate' && <span className="ml-2 px-1.5 py-0.5 rounded bg-zinc-500/15 text-zinc-400 text-[9px] uppercase tracking-wider" title={t('logs.detail.estimateBadgeTitle')}>{t('logs.detail.estimateBadge')}</span>}
                  </div>
                  {/* §2026-05-26 fei — explicit token breakdown for LLM rows */}
                  {(detail.input_tokens != null || detail.output_tokens != null) && (
                    <div className="text-[10px] text-zinc-500 mt-1 tabular-nums">
                      {t('logs.detail.inOut', { in: Number(detail.input_tokens || 0).toLocaleString(), out: Number(detail.output_tokens || 0).toLocaleString() })}
                    </div>
                  )}
                  {/* §2026-05-31 fei — BytePlus actual usage for video rows */}
                  {(detail.actual_completion_tokens != null || detail.actual_video_duration_seconds != null) && (
                    <div className="text-[10px] text-cyan-400/90 mt-1 tabular-nums">
                      {detail.actual_completion_tokens != null && (
                        <span title={t('logs.detail.bytePlusTokensTitle')}>{t('logs.detail.bytePlusTokens', { count: Number(detail.actual_completion_tokens).toLocaleString() })}</span>
                      )}
                      {detail.actual_completion_tokens != null && detail.actual_video_duration_seconds != null && ' · '}
                      {detail.actual_video_duration_seconds != null && (
                        <span title={t('logs.detail.bytePlusDurationTitle')}>{t('logs.detail.bytePlusDuration', { seconds: Number(detail.actual_video_duration_seconds).toFixed(2) })}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* §2026-05-31 fei — raw BytePlus response for video debugging.
                  Helpful when cost reconciliation looks off — gives admin the
                  authoritative BytePlus side of the equation. */}
              {detail.byteplus_response && (
                <details className="bg-zinc-950 border border-zinc-800 rounded p-2">
                  <summary className="cursor-pointer text-[10px] uppercase tracking-wider text-zinc-500">{t('logs.detail.bytePlusRaw')}</summary>
                  <pre className="mt-2 text-zinc-300 text-[10px] font-mono overflow-x-auto whitespace-pre-wrap break-all">
                    {JSON.stringify(detail.byteplus_response, null, 2)}
                  </pre>
                </details>
              )}

              <div className="space-y-1.5 text-[11px]">
                <div><span className="text-zinc-600">{t('logs.detail.caller')}</span> {detail.user_email || (detail.user_id ? <code className="font-mono">{detail.user_id}</code> : <span className="italic text-zinc-600">{t('logs.detail.anonymous')}</span>)}</div>
                {detail.client_ip && <div><span className="text-zinc-600">{t('logs.detail.ip')}</span> {detail.client_ip}</div>}
                <div><span className="text-zinc-600">{t('logs.detail.vendor')}</span> {detail.vendor || '—'} · <span className="text-zinc-600">{t('logs.detail.model')}</span> <span className="font-mono text-[10px]">{detail.model || '—'}</span></div>
                {detail.task_id && <div><span className="text-zinc-600">{t('logs.detail.taskId')}</span> <code className="font-mono text-[10px]">{detail.task_id}</code></div>}
                {detail.response_size_bytes != null && <div><span className="text-zinc-600">{t('logs.detail.responseSize')}</span> {t('logs.detail.bytes', { count: detail.response_size_bytes.toLocaleString() })}</div>}
              </div>

              {detail.prompt && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">{t('logs.detail.promptHeader', { count: detail.prompt_length || detail.prompt.length })}</div>
                  <div className="bg-zinc-950 border border-zinc-800 rounded p-2 text-zinc-300 leading-relaxed whitespace-pre-wrap break-words max-h-48 overflow-y-auto text-[11px]">
                    {detail.prompt}
                  </div>
                </div>
              )}

              {detail.request_params && Object.keys(detail.request_params).length > 0 && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">{t('logs.detail.requestParams')}</div>
                  <pre className="bg-zinc-950 border border-zinc-800 rounded p-2 text-zinc-300 text-[10px] font-mono overflow-x-auto">{JSON.stringify(detail.request_params, null, 2)}</pre>
                </div>
              )}

              {detail.output_url && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">{t('logs.detail.output')}</div>
                  <a href={detail.output_url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:opacity-80 break-all text-[11px]">
                    {detail.output_url}
                  </a>
                </div>
              )}

              {detail.error_message && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-red-500 mb-1">{t('logs.detail.error')}</div>
                  <div className="bg-red-500/10 border border-red-500/30 rounded p-2 text-red-300 text-[11px] whitespace-pre-wrap break-words">
                    {detail.error_message}
                  </div>
                </div>
              )}

              <div className="text-[10px] text-zinc-600 pt-2 border-t border-zinc-800">
                {t('logs.detail.logId')} <code className="font-mono">{detail.id}</code>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Content Reports triage view. Each row in public.content_reports
 * with status='open' shows up here for admin action.
 *
 * Workflow:
 *   - Filter by status (open / investigating / resolved / dismissed / all)
 *   - For each report: see reporter (or 'anonymous'), reason category,
 *     detail text, IP, plus a quick link to the reported content
 *   - Admin actions:
 *     - Investigate: status='investigating' (no resolution yet)
 *     - Resolve:    status='resolved'   (action taken)
 *     - Dismiss:    status='dismissed'  (no violation)
 *
 * Backend: /api/admin/content-reports/resolve
 * Schema: migrations/20260508_content_reports.up.sql
 */
const ContentReportsView = () => {
  const { t } = useTranslation('admin');
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [statusFilter, setStatusFilter] = React.useState('open');
  const [resolvingId, setResolvingId] = React.useState(null);
  const pagination = useAdminPagination(items, 50);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from('content_reports')
        .select('*')
        .order('created_at', { ascending: false });
      if (statusFilter !== 'all') query = query.eq('status', statusFilter);
      const { data, error } = await query.limit(200);
      if (error) throw error;
      setItems(data || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [statusFilter]);

  const resolve = async (id, status) => {
    let resolutionNote = null;
    let actionTaken = null;
    if (status === 'resolved') {
      actionTaken = window.prompt(t('reports.prompt.actionTaken')) || 'no_action';
      resolutionNote = window.prompt(t('reports.prompt.resolutionNote')) || null;
    } else if (status === 'dismissed') {
      resolutionNote = window.prompt(t('reports.prompt.dismissReason')) || null;
    }

    setResolvingId(id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/content-reports/resolve'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reportId: id, status, resolutionNote, actionTaken })
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      setItems(prev => prev.filter(i => i.id !== id));
      setTimeout(() => load(), 250);
    } catch (e) {
      alert(t('reports.alert.actionFailed', { message: e.message }));
    } finally {
      setResolvingId(null);
    }
  };

  const FILTERS = [
    { id: 'open',          label: t('reports.filter.open') },
    { id: 'investigating', label: t('reports.filter.investigating') },
    { id: 'resolved',      label: t('reports.filter.resolved') },
    { id: 'dismissed',     label: t('reports.filter.dismissed') },
    { id: 'all',           label: t('reports.filter.all') },
  ];

  const REASON_LABEL = {
    copyright:     t('reports.reason.copyright'),
    inappropriate: t('reports.reason.inappropriate'),
    impersonation: t('reports.reason.impersonation'),
    spam:          t('reports.reason.spam'),
    dangerous:     t('reports.reason.dangerous'),
    other:         t('reports.reason.other'),
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {FILTERS.map(f => (
          <button
            key={f.id}
            onClick={() => setStatusFilter(f.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              statusFilter === f.id ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
            }`}
          >
            {f.label}
          </button>
        ))}
        <button
          onClick={load}
          className="ml-auto px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-900 rounded-lg transition-colors flex items-center gap-1"
        >
          <ArrowsClockwise size={12} /> {t('common.refresh')}
        </button>
      </div>

      {loading && <div className="text-zinc-400 p-6 text-sm">{t('common.loading')}</div>}
      {error && <div className="text-red-400 p-6 text-sm">{t('common.failed')}: {error}</div>}
      {!loading && !error && items.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
          <Flag size={32} className="mx-auto text-zinc-600 mb-3" />
          <p className="text-zinc-400 text-sm">{t('reports.empty')}</p>
        </div>
      )}

      <div className="space-y-3">
        {pagination.pageItems.map(r => {
          const isResolving = resolvingId === r.id;
          const isOpen = r.status === 'open' || r.status === 'investigating';
          // Best-effort link to the reported content
          const targetLink = r.content_type === 'series'
            ? `/series/${r.reported_content_id}`
            : null;
          return (
            <div key={r.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold border ${
                      r.reason === 'copyright'     ? 'bg-orange-500/15 text-orange-300 border-orange-500/30' :
                      r.reason === 'inappropriate' ? 'bg-red-500/15 text-red-300 border-red-500/30' :
                      r.reason === 'impersonation' ? 'bg-purple-500/15 text-purple-300 border-purple-500/30' :
                      r.reason === 'dangerous'     ? 'bg-red-700/30 text-red-300 border-red-700/50' :
                      r.reason === 'spam'          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' :
                                                     'bg-zinc-700/30 text-zinc-300 border-zinc-700/50'
                    }`}>
                      {REASON_LABEL[r.reason] || r.reason}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold border ${
                      r.status === 'open'          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' :
                      r.status === 'investigating' ? 'bg-blue-500/15 text-blue-300 border-blue-500/30' :
                      r.status === 'resolved'      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' :
                                                     'bg-zinc-700/30 text-zinc-300 border-zinc-700/50'
                    }`}>
                      {r.status}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {new Date(r.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-white mb-0.5">
                    {r.reported_title || `${r.content_type} ${r.reported_content_id?.substring(0, 8)}…`}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {r.content_type} · id <code className="font-mono">{r.reported_content_id?.substring(0, 12)}…</code>
                    {targetLink && (
                      <> · <a href={targetLink} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">{t('reports.viewContent')} ↗</a></>
                    )}
                  </div>
                </div>
              </div>

              {r.detail && (
                <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 text-xs text-zinc-300 mb-3 leading-relaxed whitespace-pre-wrap">
                  {r.detail}
                </div>
              )}

              <div className="text-[11px] text-zinc-500 space-y-0.5 mb-3 pt-2 border-t border-zinc-800">
                <div>
                  <span className="text-zinc-600">{t('reports.meta.reporter')}</span>{' '}
                  {r.reporter_email || (r.reporter_user_id ? r.reporter_user_id.substring(0, 8) + '…' : <span className="italic">{t('reports.meta.anonymous')}</span>)}
                </div>
                {r.reporter_ip && <div><span className="text-zinc-600">{t('reports.meta.ip')}</span> {r.reporter_ip}</div>}
                {r.reported_url && (
                  <div className="truncate"><span className="text-zinc-600">{t('reports.meta.from')}</span> <span title={r.reported_url}>{r.reported_url}</span></div>
                )}
                {r.resolution_note && (
                  <div className="text-zinc-400 mt-1"><span className="text-zinc-600">{t('reports.meta.resolution')}</span> {r.resolution_note}</div>
                )}
                {r.action_taken && (
                  <div className="text-zinc-400"><span className="text-zinc-600">{t('reports.meta.action')}</span> <code className="font-mono">{r.action_taken}</code></div>
                )}
              </div>

              {isOpen && (
                <div className="flex gap-2">
                  {r.status === 'open' && (
                    <button
                      onClick={() => resolve(r.id, 'investigating')}
                      disabled={isResolving}
                      className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
                    >
                      {t('reports.action.investigating')}
                    </button>
                  )}
                  <button
                    onClick={() => resolve(r.id, 'resolved')}
                    disabled={isResolving}
                    className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1"
                  >
                    <Check size={12} weight="bold" /> {t('reports.action.resolve')}
                  </button>
                  <button
                    onClick={() => resolve(r.id, 'dismissed')}
                    disabled={isResolving}
                    className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-300 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1"
                  >
                    <XCircle size={12} weight="bold" /> {t('reports.action.dismiss')}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <AdminPagination
        page={pagination.page}
        perPage={pagination.perPage}
        total={pagination.total}
        onChange={pagination.setPage}
        label={t('reports.paginationLabel')}
      />
    </div>
  );
};

/**
 * One-click token adjust modal. Opens from any user row's "+ Tokens"
 * button — preset buttons cover the three monthly tiers ($25/$69/$189
 * in USD = +500/+1500/+5000 tokens), plus a free-form custom amount
 * field for promo / partial compensation. Optional tier change and
 * Stripe invoice ID (for reconciliation against a failed webhook).
 *
 * Calls POST /api/admin/grant-credits which:
 *   - Verifies caller is admin (JWT)
 *   - Adds credits to user_metadata (additive — does NOT overwrite)
 *   - Logs to credit_grants table (audit trail w/ granted_by)
 *
 * `onDone(updatedSnapshot)` is called with { credits, tier } so the
 * caller can patch its row state in-place without a full refetch.
 */
const TokenAdjustModal = ({ user, onClose, onDone }) => {
  const { t } = useTranslation('admin');
  const [amount, setAmount] = React.useState('');
  const [tier, setTier] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [stripeInvoiceId, setStripeInvoiceId] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState(null);

  if (!user) return null;

  const PRESETS = [
    { amount: 500,  tier: 'starter', label: '+500',  sub: t('users.tokenModal.presetStarter') },
    { amount: 1500, tier: 'creator', label: '+1500', sub: t('users.tokenModal.presetCreator') },
    { amount: 5000, tier: 'studio',  label: '+5000', sub: t('users.tokenModal.presetStudio') },
    { amount: 100,  tier: '',        label: '+100',  sub: t('users.tokenModal.presetPromo') },
    { amount: 50,   tier: '',        label: '+50',   sub: t('users.tokenModal.presetGoodwill') },
  ];

  const applyPreset = (p) => {
    setAmount(String(p.amount));
    if (p.tier) setTier(p.tier);
  };

  const submit = async () => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) {
      setError(t('users.tokenModal.errorPositive'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      const r = await fetch(apiUrl('/api/admin/grant-credits'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.id,
          credits: n,
          tier: tier || undefined,
          reason: reason.trim() || undefined,
          stripeInvoiceId: stripeInvoiceId.trim() || undefined,
        })
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      onDone({ credits: data.newCredits, tier: data.newTier || user.tier });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const projectedNew = Number(amount) > 0 ? (user.credits || 0) + Number(amount) : null;

  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-white flex items-center gap-2">
              <Coins size={16} weight="fill" className="text-amber-400" /> {t('users.tokenModal.title')}
            </h3>
            <p className="text-[11px] text-zinc-500 mt-0.5 truncate max-w-[400px]">{user.email || user.id}</p>
          </div>
          <button onClick={() => !submitting && onClose()} className="p-1.5 text-zinc-500 hover:text-white rounded transition-colors" disabled={submitting}>
            <X size={14} weight="bold" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Current state */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 flex items-center justify-between text-xs">
            <div className="text-zinc-400">{t('users.tokenModal.current')}</div>
            <div className="flex items-center gap-3">
              <span className="text-zinc-300">{t('users.tokenModal.tier')} <span className="text-white font-medium">{user.tier || 'free'}</span></span>
              <span className="text-zinc-300">{t('users.tokenModal.tokens')} <span className="text-blue-400 font-medium tabular-nums">{user.credits ?? 0}</span></span>
            </div>
          </div>

          {/* Presets */}
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 mb-2">{t('users.tokenModal.quickPresets')}</div>
            <div className="grid grid-cols-3 gap-1.5">
              {PRESETS.map(p => (
                <button
                  key={p.label + p.sub}
                  type="button"
                  onClick={() => applyPreset(p)}
                  disabled={submitting}
                  className="bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-left px-2.5 py-2 rounded transition-colors disabled:opacity-50"
                >
                  <div className="text-white text-sm font-medium tabular-nums">{p.label}</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">{p.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Custom amount */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('users.tokenModal.amountLabel')}</label>
            <input
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t('users.tokenModal.amountPlaceholder')}
              disabled={submitting}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50 tabular-nums"
            />
            {projectedNew !== null && (
              <div className="text-[11px] text-zinc-500 mt-1.5">
                {t('users.tokenModal.afterGrantPre')} <span className="text-blue-400 tabular-nums font-medium">{projectedNew}</span> {t('users.tokenModal.afterGrantPost')}
              </div>
            )}
          </div>

          {/* Tier override */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('users.tokenModal.setTierLabel')}</label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              disabled={submitting}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm focus:outline-none focus:border-blue-600 disabled:opacity-50"
            >
              <option value="">{t('users.tokenModal.dontChangeTier', { tier: user.tier || 'free' })}</option>
              <option value="free">free</option>
              <option value="starter">starter</option>
              <option value="creator">creator</option>
              <option value="studio">studio</option>
            </select>
          </div>

          {/* Reason */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('users.tokenModal.reasonLabel')}</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('users.tokenModal.reasonPlaceholder')}
              disabled={submitting}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50"
            />
          </div>

          {/* Stripe invoice ID — for reconciliation */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('users.tokenModal.invoiceLabel')}</label>
            <input
              type="text"
              value={stripeInvoiceId}
              onChange={(e) => setStripeInvoiceId(e.target.value)}
              placeholder={t('users.tokenModal.invoicePlaceholder')}
              disabled={submitting}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50 font-mono text-xs"
            />
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-md px-3 py-2 flex items-start gap-2">
              <WarningCircle size={14} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-zinc-800 flex items-center justify-end gap-2">
          <button
            onClick={() => !submitting && onClose()}
            disabled={submitting}
            className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-950 border border-zinc-800 rounded-md transition-colors disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={submit}
            disabled={submitting || !amount || Number(amount) <= 0}
            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {submitting ? <><ArrowsClockwise size={12} className="animate-spin" /> {t('users.tokenModal.granting')}</> : <><Check size={12} weight="bold" /> {t('users.tokenModal.grantBtn')}</>}
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Users management — backed by auth.users (Supabase Auth) via Worker
 * /api/admin/users/list. Replaces the legacy table that pulled from
 * the stale public.users mirror (which had wrong contact / type /
 * status columns and no token / role / login info).
 *
 * Capabilities:
 *   - Search by email / name / id
 *   - Filter by status (all / paid / admin / banned)
 *   - Per-row info: avatar, name, email, registered, last login,
 *     tier, tokens, role badge, banned state, content/order counts
 *   - Click row → drawer with all metadata + recent activity
 *   - Actions menu: Set role (super admin / admin / regular user),
 *     Ban / Unban (with reason), + Tokens (one-click grant via
 *     /api/admin/grant-credits), Delete (legacy public.users row only)
 *
 * Role-change actions require the caller to be super admin (Worker
 * enforces); Ban requires regular admin. UI hides actions the caller
 * isn't allowed to perform.
 */
const UsersView = ({ users: legacyUsers, setUsers: setLegacyUsers, mode = 'users' }) => {
  const { t } = useTranslation('admin');
  /* 2026-05-12 mode prop:
   *   mode='users' (default) — 完整 user list,filter pills 含 All/Paid/Admins/Banned
   *   mode='admins'           — 只显示 admin/super_admin,filter pills 简化为
   *                             All admins / Super / Admin。导航分立 Admin tab。 */
  const isAdminsMode = mode === 'admins';
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [callerIsSuperAdmin, setCallerIsSuperAdmin] = React.useState(false);
  const [callerId, setCallerId] = React.useState(null);
  const [acting, setActing] = React.useState(null);  // { id, action } while a per-row mutation is in flight
  const [detailUser, setDetailUser] = React.useState(null);
  const [tokenUser, setTokenUser] = React.useState(null);  // user passed to TokenAdjustModal
  const [flashId, setFlashId] = React.useState(null);  // briefly highlight a row after a successful grant

  // Patch a row in-place after a successful token grant + flash for visual confirm.
  const onTokensGranted = (userId, { credits, tier }) => {
    setItems(prev => prev.map(u => u.id === userId ? { ...u, credits, tier: tier || u.tier } : u));
    if (detailUser?.id === userId) {
      setDetailUser(prev => prev ? { ...prev, credits, tier: tier || prev.tier } : prev);
    }
    setFlashId(userId);
    setTimeout(() => setFlashId(prev => prev === userId ? null : prev), 1800);
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session, user } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      setCallerIsSuperAdmin(user?.user_metadata?.is_super_admin === true);
      setCallerId(user?.id || null);

      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      params.set('perPage', '200');

      const r = await fetch(apiUrl(`/api/admin/users/list?${params.toString()}`), {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      /* 2026-05-12 防御: r.json() 在 r.body 为空 (401/204/CF cold-start) 时
         会抛 "Unexpected end of JSON input"。先 text() + 显式 parse,把错误
         消息合并成可读的 HTTP code + body。 */
      const rawText = await r.text();
      let data = {};
      if (rawText) {
        try { data = JSON.parse(rawText); }
        catch { data = { errMessage: `Non-JSON body: ${rawText.slice(0, 80)}` }; }
      }
      if (!r.ok) {
        if (r.status === 401) {
          throw new Error(t('users.error.sessionExpired'));
        }
        throw new Error(data.errMessage || `HTTP ${r.status}${rawText ? '' : ' (empty body)'}`);
      }
      if (!data.success) throw new Error(data.errMessage || t('users.error.nonSuccess'));
      setItems(data.users || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // §2026-05-15: client-side pagination (50/page) on the filtered users list.
  // pagination is computed AFTER filter so changing the filter pill auto-resets
  // to page 1 (hook detects items reference change).
  const filtered = React.useMemo(() => {
    if (isAdminsMode) {
      /* Admins mode: base 集 = is_admin || is_super_admin。pills 是 super/admin 切分。 */
      const adminItems = items.filter(u => u.is_admin || u.is_super_admin);
      if (statusFilter === 'super') return adminItems.filter(u => u.is_super_admin);
      if (statusFilter === 'regular-admin') return adminItems.filter(u => u.is_admin && !u.is_super_admin);
      return adminItems;
    }
    if (statusFilter === 'all') return items;
    if (statusFilter === 'paid') return items.filter(u => u.tier && u.tier !== 'free');
    if (statusFilter === 'admin') return items.filter(u => u.is_admin);
    if (statusFilter === 'banned') return items.filter(u => u.banned);
    return items;
  }, [items, statusFilter, isAdminsMode]);
  const pagination = useAdminPagination(filtered, 50);

  const counts = isAdminsMode ? (() => {
    const adminItems = items.filter(u => u.is_admin || u.is_super_admin);
    return {
      all:             adminItems.length,
      super:           adminItems.filter(u => u.is_super_admin).length,
      'regular-admin': adminItems.filter(u => u.is_admin && !u.is_super_admin).length,
    };
  })() : {
    all:    items.length,
    paid:   items.filter(u => u.tier && u.tier !== 'free').length,
    admin:  items.filter(u => u.is_admin).length,
    banned: items.filter(u => u.banned).length,
  };

  const setRole = async (userId, role) => {
    const labels = {
      super_admin: t('users.role.superAdmin'),
      admin: t('users.role.admin'),
      user: t('users.role.regularUser'),
    };
    if (!window.confirm(t('users.confirm.setRole', { role: labels[role] }))) return;
    setActing({ id: userId, action: 'role' });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/users/update-role'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId, role })
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      setItems(prev => prev.map(u => u.id === userId ? {
        ...u,
        is_admin: role !== 'user',
        is_super_admin: role === 'super_admin',
      } : u));
    } catch (e) {
      alert(t('users.alert.roleChangeFailed', { message: e.message }));
    } finally {
      setActing(null);
    }
  };

  const setBan = async (userId, banned) => {
    let reason = null;
    let durationHours = null;
    if (banned) {
      reason = window.prompt(t('users.prompt.banReason'));
      if (reason === null) return; // user cancelled
      const dur = window.prompt(t('users.prompt.banDuration'), '');
      if (dur && dur.trim()) {
        const n = parseInt(dur, 10);
        if (Number.isFinite(n) && n > 0) durationHours = n;
      }
      const finalConfirm = window.confirm(
        (durationHours
          ? t('users.confirm.banTemporary', { hours: durationHours })
          : t('users.confirm.banPermanent'))
        + t('users.confirm.banSuffix')
      );
      if (!finalConfirm) return;
    } else {
      if (!window.confirm(t('users.confirm.unban'))) return;
    }
    setActing({ id: userId, action: 'ban' });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/users/ban'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId, banned, reason, durationHours })
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      setItems(prev => prev.map(u => u.id === userId ? { ...u, banned, ban_reason: banned ? reason : null } : u));
    } catch (e) {
      alert(t('users.alert.banFailed', { action: banned ? t('users.action.ban') : t('users.action.unban'), message: e.message }));
    } finally {
      setActing(null);
    }
  };

  const formatTimeAgo = (iso) => {
    if (!iso) return '—';
    const ms = Date.now() - new Date(iso).getTime();
    if (ms < 0) return new Date(iso).toLocaleDateString();
    const min = Math.floor(ms / 60000);
    if (min < 60) return t('users.timeAgo.minutes', { count: min });
    const h = Math.floor(min / 60);
    if (h < 48) return t('users.timeAgo.hours', { count: h });
    const d = Math.floor(h / 24);
    if (d < 30) return t('users.timeAgo.days', { count: d });
    return new Date(iso).toLocaleDateString();
  };

  const FILTERS = isAdminsMode
    ? [
        { id: 'all',            label: t('users.filter.allAdmins') },
        { id: 'super',          label: t('users.filter.super') },
        { id: 'regular-admin',  label: t('users.filter.admin') },
      ]
    : [
        { id: 'all',    label: t('users.filter.all') },
        { id: 'paid',   label: t('users.filter.paid') },
        { id: 'admin',  label: t('users.filter.admins') },
        { id: 'banned', label: t('users.filter.banned') },
      ];

  return (
    <div className="space-y-4">
      {/* ─── Search + filter bar ───────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2 bg-zinc-950 border border-zinc-900 rounded-xl p-3">
        <input
          type="text"
          placeholder={t('users.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') load(); }}
          onBlur={load}
          className="px-3 py-1.5 text-xs bg-zinc-900 border border-zinc-800 text-white rounded-md placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 w-64"
        />
        <div className="flex gap-1">
          {FILTERS.map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1 ${
                statusFilter === f.id ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {f.label} <span className="text-[10px] opacity-70">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <button
          onClick={load}
          className="ml-auto px-3 py-1 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-900 rounded-md transition-colors flex items-center gap-1"
        >
          <ArrowsClockwise size={12} /> {t('common.refresh')}
        </button>
      </div>

      {loading && <div className="text-zinc-400 p-6 text-sm">{t('users.loading')}</div>}
      {error && <div className="text-red-400 p-6 text-sm">{t('common.failed')}: {error}</div>}
      {!loading && !error && filtered.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
          <Users size={32} className="mx-auto text-zinc-600 mb-3" />
          <p className="text-zinc-400 text-sm">{t('users.empty')}</p>
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-3 py-2 font-medium">{t('users.th.user')}</th>
                  <th className="px-3 py-2 font-medium">{t('users.th.tier')}</th>
                  <th className="px-3 py-2 font-medium text-right">{t('users.th.tokens')}</th>
                  <th className="px-3 py-2 font-medium">{t('users.th.registered')}</th>
                  <th className="px-3 py-2 font-medium">{t('users.th.lastLogin')}</th>
                  <th className="px-3 py-2 font-medium text-right">{t('users.th.videos')}</th>
                  <th className="px-3 py-2 font-medium text-right">{t('users.th.orders')}</th>
                  <th className="px-3 py-2 font-medium">{t('users.th.roleStatus')}</th>
                  <th className="px-3 py-2 font-medium text-right">{t('users.th.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {pagination.pageItems.map(u => {
                  const isActing = acting?.id === u.id;
                  const role = u.is_super_admin ? 'super_admin' : u.is_admin ? 'admin' : 'user';
                  return (
                    <tr key={u.id} className={`hover:bg-zinc-800/30 transition-colors ${u.banned ? 'opacity-60' : ''} ${flashId === u.id ? 'bg-amber-500/10 ring-1 ring-amber-500/40' : ''}`}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setDetailUser(u)}
                            className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity min-w-0"
                          >
                            {u.avatar_url ? (
                              <img src={u.avatar_url} alt="" className="w-8 h-8 rounded-full bg-zinc-800 flex-shrink-0" />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-500 flex-shrink-0">
                                <Users size={14} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-white font-medium truncate max-w-[180px]" title={u.name || u.email}>
                                {u.name || u.email?.split('@')[0] || u.id.substring(0, 8)}
                              </div>
                              <div className="text-zinc-500 truncate max-w-[180px]" title={u.email}>
                                {u.email || u.id.substring(0, 12) + '…'}
                              </div>
                            </div>
                          </button>
                          {/* §2026-06-10 — copy 完整 user id + 新标签打开用户主页 */}
                          <AdminUserChip variant="actions" userId={u.id} />
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold ${
                          u.tier === 'studio'  ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30' :
                          u.tier === 'creator' ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30' :
                          u.tier === 'starter' ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' :
                                                  'bg-zinc-700/30 text-zinc-400 border border-zinc-700'
                        }`}>{u.tier || 'free'}</span>
                      </td>
                      <td className="px-3 py-2 text-blue-400 text-right tabular-nums">{u.credits ?? '—'}</td>
                      <td className="px-3 py-2 text-zinc-400" title={u.created_at}>{formatTimeAgo(u.created_at)}</td>
                      <td className="px-3 py-2 text-zinc-400" title={u.last_sign_in_at}>{formatTimeAgo(u.last_sign_in_at)}</td>
                      <td className="px-3 py-2 text-zinc-400 text-right tabular-nums">{u.video_count}</td>
                      <td className="px-3 py-2 text-zinc-400 text-right tabular-nums">{u.order_count}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col gap-1">
                          {u.is_super_admin && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 inline-block w-fit">
                              ⚡ {t('users.badge.super')}
                            </span>
                          )}
                          {u.is_admin && !u.is_super_admin && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 inline-block w-fit">
                              {t('users.badge.admin')}
                            </span>
                          )}
                          {u.banned && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold bg-red-500/15 text-red-300 border border-red-500/30 inline-block w-fit" title={u.ban_reason || ''}>
                              {t('users.badge.banned')}
                            </span>
                          )}
                          {!u.is_admin && !u.banned && (
                            <span className="text-[10px] text-zinc-600">{t('users.badge.active')}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex justify-end gap-1">
                          {/* Role change — super admin only */}
                          {callerIsSuperAdmin && (
                            <select
                              value={role}
                              onChange={(e) => setRole(u.id, e.target.value)}
                              disabled={isActing}
                              className="px-2 py-1 bg-zinc-950 border border-zinc-800 text-zinc-300 rounded text-[10px] disabled:opacity-50 focus:outline-none focus:border-blue-600"
                              title={t('users.action.changeRole')}
                            >
                              <option value="user">{t('users.roleOption.user')}</option>
                              <option value="admin">{t('users.roleOption.admin')}</option>
                              <option value="super_admin">{t('users.roleOption.superAdmin')}</option>
                            </select>
                          )}
                          <button
                            onClick={() => setTokenUser(u)}
                            disabled={isActing}
                            className="px-2 py-1 rounded text-[10px] font-medium bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                            title={t('users.action.adjustTokensTitle')}
                          >
                            <Coins size={10} weight="fill" /> {t('users.action.tokens')}
                          </button>
                          <button
                            onClick={() => setBan(u.id, !u.banned)}
                            disabled={isActing || u.id === callerId}
                            className={`px-2 py-1 rounded text-[10px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                              u.banned
                                ? 'bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-600/40'
                                : 'bg-red-600/20 hover:bg-red-600/40 text-red-300 border border-red-600/40'
                            }`}
                            title={u.id === callerId ? t('users.action.refuseSelfBan') : (u.banned ? t('users.action.unbanTitle') : t('users.action.banTitle'))}
                          >
                            {u.banned ? t('users.action.unban') : t('users.action.ban')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <AdminPagination
            page={pagination.page}
            perPage={pagination.perPage}
            total={pagination.total}
            onChange={pagination.setPage}
            label={t('users.paginationLabel')}
          />
          {items.length === 200 && (
            <div className="bg-zinc-950 border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
              {t('users.fetchCapNote')}
            </div>
          )}
        </div>
      )}

      {/* ─── Detail drawer ───────────────────────────────────────────── */}
      {detailUser && (
        <div
          className="fixed inset-0 z-[200] flex items-end justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setDetailUser(null)}
        >
          <div
            className="w-full max-w-md h-full bg-zinc-900 border-l border-zinc-800 shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 px-5 py-3 flex items-center justify-between z-10">
              <h3 className="text-sm font-medium text-white">{t('users.detail.title')}</h3>
              <button
                onClick={() => setDetailUser(null)}
                className="p-1.5 text-zinc-500 hover:text-white rounded transition-colors"
              >
                <X size={14} weight="bold" />
              </button>
            </div>
            <div className="p-5 space-y-5">
              <div className="flex items-center gap-3">
                {detailUser.avatar_url ? (
                  <img src={detailUser.avatar_url} alt="" className="w-14 h-14 rounded-full bg-zinc-800" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-500">
                    <Users size={24} />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-base font-medium text-white truncate">{detailUser.name || detailUser.email?.split('@')[0]}</div>
                  <div className="text-xs text-zinc-400 truncate">{detailUser.email}</div>
                  {detailUser.phone && <div className="text-xs text-zinc-400 truncate">{detailUser.phone}</div>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-zinc-950 border border-zinc-800 rounded p-2">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('users.detail.tier')}</div>
                  <div className="text-white font-medium mt-1">{detailUser.tier || 'free'}</div>
                </div>
                <button
                  onClick={() => setTokenUser(detailUser)}
                  className="bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 hover:bg-amber-500/5 rounded p-2 text-left transition-colors group"
                  title={t('users.detail.adjustTokensTitle')}
                >
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center justify-between">
                    {t('users.detail.tokens')}
                    <Coins size={10} weight="fill" className="text-zinc-600 group-hover:text-amber-400 transition-colors" />
                  </div>
                  <div className="text-blue-400 font-medium mt-1 tabular-nums">{detailUser.credits ?? '—'}</div>
                </button>
                <div className="bg-zinc-950 border border-zinc-800 rounded p-2">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('users.detail.videos')}</div>
                  <div className="text-white font-medium mt-1 tabular-nums">{detailUser.video_count}</div>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 rounded p-2">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('users.detail.orders')}</div>
                  <div className="text-white font-medium mt-1 tabular-nums">{detailUser.order_count}</div>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px] text-zinc-400">
                <div><span className="text-zinc-600">{t('users.detail.userId')}</span> <code className="font-mono text-zinc-300">{detailUser.id}</code></div>
                <div><span className="text-zinc-600">{t('users.detail.provider')}</span> {detailUser.provider || '—'}</div>
                <div><span className="text-zinc-600">{t('users.detail.emailConfirmed')}</span> {detailUser.email_confirmed_at ? new Date(detailUser.email_confirmed_at).toLocaleString() : t('users.detail.never')}</div>
                <div><span className="text-zinc-600">{t('users.detail.registered')}</span> {detailUser.created_at ? new Date(detailUser.created_at).toLocaleString() : '—'}</div>
                <div><span className="text-zinc-600">{t('users.detail.lastLogin')}</span> {detailUser.last_sign_in_at ? new Date(detailUser.last_sign_in_at).toLocaleString() : t('users.detail.never')}</div>
                <div><span className="text-zinc-600">{t('users.detail.lastGeneration')}</span> {detailUser.last_generation_at ? new Date(detailUser.last_generation_at).toLocaleString() : '—'}</div>
                {detailUser.banned && (
                  <>
                    <div className="text-red-400 mt-2"><span className="text-zinc-600">{t('users.detail.bannedUntil')}</span> {detailUser.banned_until ? new Date(detailUser.banned_until).toLocaleString() : '—'}</div>
                    {detailUser.ban_reason && <div className="text-red-400"><span className="text-zinc-600">{t('users.detail.reason')}</span> {detailUser.ban_reason}</div>}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Token adjust modal ──────────────────────────────────────── */}
      {tokenUser && (
        <TokenAdjustModal
          user={tokenUser}
          onClose={() => setTokenUser(null)}
          onDone={(snapshot) => onTokensGranted(tokenUser.id, snapshot)}
        />
      )}
    </div>
  );
};

/**
 * Refund modal — issues a Stripe refund (full or partial) on a paid order
 * via /api/admin/orders/refund. Optionally deducts tokens from the user's
 * balance (default: prorated to the refund amount, clamped to >= 0).
 *
 * Refund flow:
 *   1. Worker calls Stripe POST /v1/refunds with the resolved payment_intent
 *   2. On Stripe success, writes audit columns to orders
 *   3. Optionally deducts credits from user_metadata
 *
 * Manual orders (orderNo not matching in_xxx or cs_xxx) cannot be
 * refunded — the modal refuses with a hint to use Void instead.
 */
const RefundModal = ({ order, onClose, onDone }) => {
  const { t } = useTranslation('admin');
  const [amount, setAmount] = React.useState('');         // empty = full refund
  const [reason, setReason] = React.useState('');
  const [stripeReason, setStripeReason] = React.useState('requested_by_customer');
  const [deductCredits, setDeductCredits] = React.useState(true);
  // Best guess at how many tokens were granted, derived from order.subject pattern
  // "UVERA <tier> ..." — matches our webhook's insert format.
  const tierFromSubject = React.useMemo(() => {
    if (!order?.subject) return null;
    const m = order.subject.match(/UVERA\s+(\w+)/i);
    return m ? m[1].toLowerCase() : null;
  }, [order]);
  const tokenGrantByTier = { lite: 100, starter: 500, creator: 1500, studio: 5000 };
  const grantedTokens = tokenGrantByTier[tierFromSubject] || 0;
  const [tokensToDeduct, setTokensToDeduct] = React.useState(String(grantedTokens));

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [context, setContext] = React.useState(null);
  const [contextLoading, setContextLoading] = React.useState(true);

  React.useEffect(() => {
    setTokensToDeduct(String(grantedTokens));
  }, [grantedTokens]);

  // Fetch abuse-detection context: how much of the granted tokens has the
  // user already consumed? Are they a serial refunder? Worker queries
  // generation_logs.credits_charged + counts prior refunded orders.
  React.useEffect(() => {
    if (!order?.orderNo) return;
    let cancelled = false;
    (async () => {
      setContextLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error(t('common.notSignedIn'));
        const r = await fetch(apiUrl(`/api/admin/orders/refund-context?orderNo=${encodeURIComponent(order.orderNo)}`), {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        });
        const data = await r.json();
        if (!cancelled && r.ok && data.success) {
          setContext(data.context);
          // Pre-fill amount with the suggested pro-rated value if usage is non-trivial
          if (data.context.usagePct >= 0.30 && data.context.suggestedRefundUsd > 0) {
            setAmount(String(data.context.suggestedRefundUsd));
          }
        }
      } catch (e) {
        // Non-fatal — modal still works without context, just no risk hint
        console.warn('refund-context fetch failed:', e.message);
      } finally {
        if (!cancelled) setContextLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.orderNo]);

  if (!order) return null;

  const isStripeOrder = order.source === 'stripe';
  const fullAmount = Number(order.amount) || 0;
  const refundAmt = amount.trim() === '' ? fullAmount : Number(amount);
  const isPartial = refundAmt > 0 && refundAmt < fullAmount;

  // Auto-prorate the suggested deduction when admin types a partial amount.
  React.useEffect(() => {
    if (amount.trim() === '') {
      setTokensToDeduct(String(grantedTokens));
    } else {
      const n = Number(amount);
      if (Number.isFinite(n) && n > 0 && fullAmount > 0) {
        setTokensToDeduct(String(Math.ceil((n / fullAmount) * grantedTokens)));
      }
    }
  }, [amount, fullAmount, grantedTokens]);

  const submit = async () => {
    if (!isStripeOrder) {
      setError(t('orders.refund.errorManual'));
      return;
    }
    if (!reason.trim()) {
      setError(t('orders.refund.errorReasonRequired'));
      return;
    }
    if (amount.trim() !== '') {
      const n = Number(amount);
      if (!Number.isFinite(n) || n <= 0) {
        setError(t('orders.refund.errorPositive'));
        return;
      }
      if (n > fullAmount) {
        setError(t('orders.refund.errorExceeds', { total: fullAmount.toFixed(2) }));
        return;
      }
    }
    setSubmitting(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      const r = await fetch(apiUrl('/api/admin/orders/refund'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          orderNo: order.orderNo,
          amount: amount.trim() === '' ? undefined : Number(amount),
          reason: reason.trim(),
          stripeReason,
          deductCredits: deductCredits ? Number(tokensToDeduct) || 0 : 0,
        })
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      onDone(data);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-white flex items-center gap-2">
              <Receipt size={16} weight="fill" className="text-red-400" /> {t('orders.refund.title')}
            </h3>
            <p className="text-[11px] text-zinc-500 mt-0.5 truncate max-w-[400px] font-mono">{order.orderNo}</p>
          </div>
          <button onClick={() => !submitting && onClose()} className="p-1.5 text-zinc-500 hover:text-white rounded transition-colors" disabled={submitting}>
            <X size={14} weight="bold" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!isStripeOrder && (
            <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs rounded-md px-3 py-2 flex items-start gap-2">
              <WarningCircle size={14} className="flex-shrink-0 mt-0.5" />
              <span><Trans i18nKey="orders.refund.manualWarning" t={t} components={{ strong: <strong /> }} /></span>
            </div>
          )}

          {/* Abuse-detection context — fetched from /api/admin/orders/refund-context.
              Shows token consumption since this purchase + prior refund history,
              with a color-coded risk level so admin can spot users who already used
              most of what they're trying to refund. */}
          {contextLoading && isStripeOrder && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-500 flex items-center gap-2">
              <ArrowsClockwise size={12} className="animate-spin" />
              {t('orders.refund.loadingSignals')}
            </div>
          )}

          {context && isStripeOrder && (
            <div className={`border rounded-lg px-3 py-2.5 text-xs space-y-1.5 ${
              context.riskLevel === 'high'   ? 'bg-red-500/10 border-red-500/40' :
              context.riskLevel === 'medium' ? 'bg-amber-500/10 border-amber-500/30' :
                                                'bg-emerald-500/5 border-emerald-500/20'
            }`}>
              <div className={`flex items-center justify-between font-semibold ${
                context.riskLevel === 'high'   ? 'text-red-300' :
                context.riskLevel === 'medium' ? 'text-amber-300' :
                                                  'text-emerald-300'
              }`}>
                <span className="flex items-center gap-1.5">
                  {context.riskLevel === 'high'
                    ? <><WarningCircle size={12} weight="fill" /> {t('orders.refund.riskHigh')}</>
                    : context.riskLevel === 'medium'
                      ? <><WarningCircle size={12} /> {t('orders.refund.riskMedium')}</>
                      : <><CheckCircle size={12} /> {t('orders.refund.riskLow')}</>
                  }
                </span>
                {context.usagePct > 0 && (
                  <span className="font-mono tabular-nums">{t('orders.refund.usedPct', { pct: Math.round(context.usagePct * 100) })}</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                <div className="text-zinc-400">{t('orders.refund.grantedByOrder')}</div>
                <div className="text-white text-right tabular-nums">{t('orders.refund.tokensWithTier', { count: context.grantedTokens.toLocaleString(), tier: context.tier || '—' })}</div>

                <div className="text-zinc-400">{t('orders.refund.usedSincePurchase')}</div>
                <div className={`text-right tabular-nums ${
                  context.usagePct >= 0.7 ? 'text-red-300' :
                  context.usagePct >= 0.3 ? 'text-amber-300' :
                                            'text-zinc-200'
                }`}>
                  {t('orders.refund.usageBreakdown', { tokens: context.usageTokens.toLocaleString(), gens: context.generationCount })}
                </div>

                <div className="text-zinc-400">{t('orders.refund.currentBalance')}</div>
                <div className="text-white text-right tabular-nums">{t('orders.refund.tokensCount', { count: context.currentBalance.toLocaleString() })}</div>

                {context.priorRefunds > 0 && (
                  <>
                    <div className="text-zinc-400">{t('orders.refund.priorRefunds')}</div>
                    <div className={`text-right tabular-nums font-medium ${context.priorRefunds >= 2 ? 'text-red-300' : 'text-amber-300'}`}>
                      {context.priorRefunds} ⚠
                    </div>
                  </>
                )}
              </div>

              {context.riskReasons.length > 0 && (
                <div className="pt-1.5 mt-1.5 border-t border-current/10 text-[11px] text-zinc-300 leading-relaxed">
                  {context.riskReasons.map((r, i) => <div key={i}>· {r}</div>)}
                </div>
              )}

              {context.suggestedRefundUsd < context.orderAmount && (
                <div className="pt-1.5 mt-1.5 border-t border-current/10">
                  <button
                    type="button"
                    onClick={() => setAmount(String(context.suggestedRefundUsd))}
                    className="text-[11px] font-medium text-blue-400 hover:text-blue-300 underline cursor-pointer"
                  >
                    {t('orders.refund.useSuggested', { amount: context.suggestedRefundUsd.toFixed(2) })}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Order summary */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs">
            <div className="flex items-center justify-between mb-1">
              <span className="text-zinc-400">{t('orders.refund.customer')}</span>
              <span className="text-white truncate max-w-[280px]">{order.userEmail || order.userId || '—'}</span>
            </div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-zinc-400">{t('orders.refund.subject')}</span>
              <span className="text-white truncate max-w-[280px]">{order.subject}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">{t('orders.refund.totalPaid')}</span>
              <span className="text-emerald-400 font-medium tabular-nums">${fullAmount.toFixed(2)}</span>
            </div>
          </div>

          {/* Refund amount */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">
              {t('orders.refund.amountLabel')}
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={fullAmount}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t('orders.refund.amountPlaceholder', { amount: fullAmount.toFixed(2) })}
              disabled={submitting || !isStripeOrder}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-red-600 disabled:opacity-50 tabular-nums"
            />
            <div className="text-[11px] text-zinc-500 mt-1.5">
              {amount.trim() === ''
                ? <>{t('orders.refund.fullRefund')} <span className="text-red-400 tabular-nums font-medium">${fullAmount.toFixed(2)}</span></>
                : isPartial
                  ? <>{t('orders.refund.partialRefund')} <span className="text-red-400 tabular-nums font-medium">${refundAmt.toFixed(2)}</span> {t('orders.refund.ofTotal', { total: fullAmount.toFixed(2), pct: Math.round((refundAmt / fullAmount) * 100) })}</>
                  : <>{t('orders.refund.fullRefund')} <span className="text-red-400 tabular-nums font-medium">${refundAmt.toFixed(2)}</span></>
              }
            </div>
          </div>

          {/* Stripe reason */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('orders.refund.stripeReasonLabel')}</label>
            <select
              value={stripeReason}
              onChange={(e) => setStripeReason(e.target.value)}
              disabled={submitting || !isStripeOrder}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm focus:outline-none focus:border-red-600 disabled:opacity-50"
            >
              <option value="requested_by_customer">{t('orders.refund.stripeReason.requested')}</option>
              <option value="duplicate">{t('orders.refund.stripeReason.duplicate')}</option>
              <option value="fraudulent">{t('orders.refund.stripeReason.fraudulent')}</option>
            </select>
          </div>

          {/* Internal reason */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('orders.refund.internalReasonLabel')}</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('orders.refund.internalReasonPlaceholder')}
              disabled={submitting || !isStripeOrder}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-red-600 disabled:opacity-50"
            />
          </div>

          {/* Token deduction */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={deductCredits}
                onChange={(e) => setDeductCredits(e.target.checked)}
                disabled={submitting || !isStripeOrder}
                className="accent-red-600"
              />
              <span className="text-xs text-white">{t('orders.refund.alsoDeduct')}</span>
            </label>
            {deductCredits && (
              <div className="pl-6">
                <input
                  type="number"
                  min="0"
                  value={tokensToDeduct}
                  onChange={(e) => setTokensToDeduct(e.target.value)}
                  disabled={submitting || !isStripeOrder}
                  className="w-32 px-3 py-1.5 bg-zinc-900 border border-zinc-800 text-white rounded-md text-xs focus:outline-none focus:border-red-600 disabled:opacity-50 tabular-nums"
                />
                <span className="text-[11px] text-zinc-500 ml-2">
                  {grantedTokens > 0
                    ? t('orders.refund.suggestedDeduct', { amount: amount.trim() === '' ? grantedTokens : Math.ceil((Number(amount) / fullAmount) * grantedTokens), tier: tierFromSubject || '', pct: amount.trim() !== '' ? `× ${Math.round((Number(amount) / fullAmount) * 100)}%` : '' })
                    : t('orders.refund.cantDetectTier')
                  }
                </span>
                <div className="text-[11px] text-zinc-500 mt-1">
                  {t('orders.refund.clampedNote')}
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-md px-3 py-2 flex items-start gap-2">
              <WarningCircle size={14} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-zinc-800 flex items-center justify-end gap-2">
          <button
            onClick={() => !submitting && onClose()}
            disabled={submitting}
            className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-950 border border-zinc-800 rounded-md transition-colors disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={submit}
            disabled={submitting || !isStripeOrder || !reason.trim()}
            className="px-4 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {submitting
              ? <><ArrowsClockwise size={12} className="animate-spin" /> {t('orders.refund.refunding')}</>
              : <><Receipt size={12} weight="bold" /> {t('orders.refund.refundBtn', { amount: (amount.trim() === '' ? fullAmount : refundAmt).toFixed(2) })}</>
            }
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * OrderDetailDrawer — read-only deep-dive for a single order.
 *
 * Opens when admin clicks the order row (or the "Details" button).
 * Fetches /api/admin/orders/details which joins our DB row with live
 * Stripe data (invoice, payment_intent, charge, payment_method, customer,
 * refunds). Shows everything in a right-side scrollable drawer.
 *
 * Sections:
 *   - Header: orderNo + source badge + status
 *   - Customer summary
 *   - Payment status (Stripe payment_intent / charge.status)
 *   - Payment method (card brand + last4 if available)
 *   - Money summary (paid / refunded / net)
 *   - Refund history (one row per Stripe refund)
 *   - Receipt link (Stripe-hosted)
 *   - Raw JSON expandable for power users
 */
const OrderDetailDrawer = ({ orderNo, onClose, onRefund, onVoid, onRestore }) => {
  const { t } = useTranslation('admin');
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [showRaw, setShowRaw] = React.useState(false);

  React.useEffect(() => {
    if (!orderNo) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error(t('common.notSignedIn'));
        const r = await fetch(apiUrl(`/api/admin/orders/details?orderNo=${encodeURIComponent(orderNo)}`), {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        });
        const d = await r.json();
        if (!cancelled) {
          if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
          setData(d);
        }
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [orderNo]);

  if (!orderNo) return null;

  const order = data?.order;
  const user = data?.user;
  const stripe = data?.stripe;
  const pm = stripe?.payment_method;
  const isStripe = typeof orderNo === 'string' && (orderNo.startsWith('in_') || orderNo.startsWith('cs_'));

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-end bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full bg-zinc-900 border-l border-zinc-800 shadow-2xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 px-5 py-3 flex items-center justify-between z-10">
          <div className="min-w-0">
            <h3 className="text-sm font-medium text-white">{t('orders.detail.title')}</h3>
            <p className="text-[11px] text-zinc-500 font-mono truncate max-w-[400px]">{orderNo}</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-zinc-500 hover:text-white rounded transition-colors">
            <X size={14} weight="bold" />
          </button>
        </div>

        {loading && (
          <div className="px-5 py-12 text-center text-sm text-zinc-400 flex items-center justify-center gap-2">
            <ArrowsClockwise size={14} className="animate-spin" /> {t('common.loading')}
          </div>
        )}

        {error && !loading && (
          <div className="px-5 py-8 text-center">
            <XCircle size={28} className="text-red-400 mx-auto mb-2" />
            <p className="text-sm text-red-300 mb-1">{t('orders.detail.loadFailed')}</p>
            <p className="text-xs text-zinc-500">{error}</p>
          </div>
        )}

        {data && !loading && (
          <div className="p-5 space-y-5">
            {/* Source + status summary */}
            <div className="flex items-center gap-2 flex-wrap text-[11px]">
              <span className={`px-1.5 py-0.5 rounded uppercase tracking-wider font-semibold border ${
                isStripe
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  : 'bg-zinc-700/30 text-zinc-400 border-zinc-700'
              }`}>{isStripe ? 'Stripe' : t('orders.detail.manual')}</span>
              {order?.refunded_at ? (
                <span className="px-1.5 py-0.5 rounded uppercase tracking-wider font-semibold border bg-red-500/10 text-red-300 border-red-500/30">
                  {Number(order.refunded_amount) < Number(order.amount) ? t('orders.detail.refundedPartial') : t('orders.detail.refunded')}
                </span>
              ) : order?.voided_at ? (
                <span className="px-1.5 py-0.5 rounded uppercase tracking-wider font-semibold border bg-zinc-800/50 text-zinc-500 border-zinc-700">
                  {t('orders.detail.voided')}
                </span>
              ) : Number(order?.status) === 1 ? (
                <span className="px-1.5 py-0.5 rounded uppercase tracking-wider font-semibold border bg-emerald-400/10 text-emerald-400 border-emerald-500/20">{t('orders.detail.paid')}</span>
              ) : (
                <span className="px-1.5 py-0.5 rounded uppercase tracking-wider font-semibold border bg-amber-400/10 text-amber-400 border-amber-500/20">{t('orders.detail.pending')}</span>
              )}
              {stripe?.payment_intent?.status && (
                <span className="px-1.5 py-0.5 rounded uppercase tracking-wider font-semibold border bg-zinc-800 text-zinc-400 border-zinc-700 font-mono">
                  {t('orders.detail.piStatus')} {stripe.payment_intent.status}
                </span>
              )}
            </div>

            {/* Customer */}
            <Section title={t('orders.detail.customer')}>
              {user ? (
                <Row label={t('orders.detail.name')}>{user.name || '—'}</Row>
              ) : null}
              {user ? <Row label={t('orders.detail.email')}>{user.email || '—'}</Row> : null}
              {user ? <Row label={t('orders.detail.uveraTier')}>{user.tier}</Row> : null}
              {user ? <Row label={t('orders.detail.tokensBalance')}>{user.credits?.toLocaleString() || 0}</Row> : null}
              {user ? <Row label={t('orders.detail.userId')}><code className="font-mono text-[10px] text-zinc-400">{user.id}</code></Row> : null}
              {stripe?.customer?.id && stripe.customer.id !== user?.id && (
                <Row label={t('orders.detail.stripeCustomer')}>
                  <code className="font-mono text-[10px] text-zinc-400">{stripe.customer.id}</code>
                </Row>
              )}
              {stripe?.customer?.email && stripe.customer.email !== user?.email && (
                <Row label={t('orders.detail.stripeEmail')}>{stripe.customer.email}</Row>
              )}
            </Section>

            {/* Money */}
            <Section title={t('orders.detail.money')}>
              <Row label={t('orders.detail.subject')}>{order?.subject}</Row>
              <Row label={t('orders.detail.amountPaid')}>
                <span className="text-emerald-400 tabular-nums">${Number(order?.amount || 0).toFixed(2)}</span>
              </Row>
              {order?.refunded_amount > 0 && (
                <Row label={t('orders.detail.refundedLabel')}>
                  <span className="text-red-300 tabular-nums">−${Number(order.refunded_amount).toFixed(2)}</span>
                </Row>
              )}
              {order?.refunded_amount > 0 && (
                <Row label={t('orders.detail.net')}>
                  <span className="text-white tabular-nums font-medium">
                    ${(Number(order.amount) - Number(order.refunded_amount)).toFixed(2)}
                  </span>
                </Row>
              )}
              {order?.credits_deducted > 0 && (
                <Row label={t('orders.detail.creditsDeducted')}>
                  <span className="text-amber-300 tabular-nums">−{order.credits_deducted.toLocaleString()} {t('orders.detail.tokensUnit')}</span>
                </Row>
              )}
              <Row label={t('orders.detail.created')}>{order?.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</Row>
            </Section>

            {/* Payment method (Stripe only) */}
            {pm && (
              <Section title={t('orders.detail.paymentMethod')}>
                <Row label={t('orders.detail.type')}>{pm.type || '—'}</Row>
                {pm.brand && (
                  <Row label={t('orders.detail.card')}>
                    <span className="uppercase">{pm.brand}</span>
                    {pm.last4 && <span className="ml-1.5 text-zinc-400">· · · · {pm.last4}</span>}
                  </Row>
                )}
                {pm.exp_month && pm.exp_year && (
                  <Row label={t('orders.detail.expires')}>{String(pm.exp_month).padStart(2, '0')} / {pm.exp_year}</Row>
                )}
                {pm.country && <Row label={t('orders.detail.country')}>{pm.country}</Row>}
                {pm.funding && <Row label={t('orders.detail.funding')}>{pm.funding}</Row>}
                {stripe?.receipt_url && (
                  <Row label={t('orders.detail.receipt')}>
                    <a href={stripe.receipt_url} target="_blank" rel="noopener noreferrer"
                       className="text-blue-400 hover:underline inline-flex items-center gap-1">
                      {t('orders.detail.viewReceipt')} <ArrowSquareOut size={10} />
                    </a>
                  </Row>
                )}
              </Section>
            )}

            {/* Refund history (Stripe only) */}
            {stripe?.refunds?.length > 0 && (
              <Section title={t('orders.detail.stripeRefunds', { count: stripe.refunds.length })}>
                <div className="space-y-2">
                  {stripe.refunds.map(rf => (
                    <div key={rf.id} className="bg-zinc-950 border border-zinc-800 rounded-md p-2.5 text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-red-300 tabular-nums font-medium">
                          −${(rf.amount / 100).toFixed(2)}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          {rf.created ? new Date(rf.created * 1000).toLocaleString() : '—'}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {t('orders.detail.statusLabel')} <span className="text-zinc-200">{rf.status}</span>
                      </div>
                      {rf.reason && (
                        <div className="text-[11px] text-zinc-400">
                          {t('orders.detail.reasonLabel')} <span className="text-zinc-200">{rf.reason}</span>
                        </div>
                      )}
                      {rf.metadata?.uvera_reason && (
                        <div className="text-[11px] text-zinc-400">
                          {t('orders.detail.uveraReasonLabel')} <span className="text-zinc-200">{rf.metadata.uvera_reason}</span>
                        </div>
                      )}
                      <code className="block mt-1 text-[10px] text-zinc-500 font-mono">{rf.id}</code>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Admin actions audit */}
            {(order?.voided_at || order?.refunded_at) && (
              <Section title={t('orders.detail.adminActions')}>
                {order?.voided_at && (
                  <>
                    <Row label={t('orders.detail.voidedAt')}>{new Date(order.voided_at).toLocaleString()}</Row>
                    {data?.voidedBy?.email && <Row label={t('orders.detail.voidedBy')}>{data.voidedBy.email}</Row>}
                    {order.voided_reason && <Row label={t('orders.detail.reasonRow')}>{order.voided_reason}</Row>}
                  </>
                )}
                {order?.refunded_at && (
                  <>
                    <Row label={t('orders.detail.refundedAt')}>{new Date(order.refunded_at).toLocaleString()}</Row>
                    {data?.refundedBy?.email && <Row label={t('orders.detail.refundedBy')}>{data.refundedBy.email}</Row>}
                    {order.refunded_reason && <Row label={t('orders.detail.reasonRow')}>{order.refunded_reason}</Row>}
                    {order.stripe_refund_id && (
                      <Row label={t('orders.detail.refundId')}>
                        <code className="font-mono text-[10px] text-zinc-400">{order.stripe_refund_id}</code>
                      </Row>
                    )}
                  </>
                )}
              </Section>
            )}

            {/* Inline actions — refund / void / restore.
                Lets admin act on the order without closing the drawer.
                Same gating as the row-level buttons:
                  - Refund: only stripe + paid + not-already-refunded + not-voided
                  - Void: not-already-refunded
                  - Restore: only when currently voided                            */}
            <div className="grid grid-cols-2 gap-2">
              {isStripe && order && Number(order.status) === 1 && !order.refunded_at && !order.voided_at && onRefund && (
                <button
                  onClick={() => { onRefund(order); onClose(); }}
                  className="px-3 py-2 text-xs font-medium bg-red-500/15 hover:bg-red-500/30 text-red-300 border border-red-500/30 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                >
                  <Receipt size={12} weight="bold" /> {t('orders.detail.refundPaymentBtn')}
                </button>
              )}
              {!order?.refunded_at && !order?.voided_at && onVoid && (
                <button
                  onClick={() => { onVoid(order); onClose(); }}
                  className="px-3 py-2 text-xs font-medium bg-zinc-600/20 hover:bg-zinc-600/40 text-zinc-200 border border-zinc-600/40 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                >
                  <Prohibit size={12} weight="bold" /> {t('orders.detail.voidOrderBtn')}
                </button>
              )}
              {order?.voided_at && onRestore && (
                <button
                  onClick={() => { onRestore(order); onClose(); }}
                  className="px-3 py-2 text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-600/40 rounded-lg transition-colors flex items-center justify-center gap-1.5 col-span-2"
                >
                  <ArrowCounterClockwise size={12} weight="bold" /> {t('orders.detail.restoreOrderBtn')}
                </button>
              )}
            </div>

            {/* Stripe Dashboard link.
                URL strategy: in_xxx invoices have a working /invoices/ deep
                link; cs_xxx Checkout Sessions DO NOT — /payments/ expects a
                pi_xxx PaymentIntent ID, not a session ID. We use Stripe's
                universal /search which redirects cs_ → the correct PI page.
                (Permanent fix is storing payment_intent_id alongside session.id
                in the orders row — pending stripe_payment_intent_id column.) */}
            {isStripe && (
              <a
                href={
                  orderNo.startsWith('in_')
                    ? `https://dashboard.stripe.com/invoices/${orderNo}`
                    : `https://dashboard.stripe.com/search?query=${encodeURIComponent(orderNo)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="block text-center px-4 py-2.5 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 rounded-lg text-sm font-medium transition-colors"
              >
                {t('orders.detail.openInStripe')} →
              </a>
            )}

            {/* Raw JSON */}
            <div>
              <button
                onClick={() => setShowRaw(!showRaw)}
                className="text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                {showRaw ? '▼' : '▶'} {t('orders.detail.rawStripeData')}
              </button>
              {showRaw && (
                <pre className="mt-2 p-3 bg-zinc-950 border border-zinc-800 rounded-md text-[10px] text-zinc-400 overflow-auto max-h-[400px] font-mono">
                  {JSON.stringify(stripe, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* Tiny helper components for OrderDetailDrawer's repetitive sections */
const Section = ({ title, children }) => (
  <div>
    <h4 className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500 mb-2">{title}</h4>
    <div className="space-y-1.5 text-xs">{children}</div>
  </div>
);
const Row = ({ label, children }) => (
  <div className="flex items-start justify-between gap-3">
    <span className="text-zinc-500 flex-shrink-0">{label}</span>
    <span className="text-zinc-200 text-right min-w-0 break-words">{children}</span>
  </div>
);

/**
 * Stripe reconciliation modal — cross-references Stripe (last N days) with
 * the orders table and surfaces paid charges that never made it into our DB.
 * One-click "Import" per row calls /api/admin/stripe/reconcile/import which
 * INSERTs the orders row + grants credits + emails a receipt, idempotent.
 *
 * Why it exists: Stripe webhook delivery isn't 100% reliable — signing
 * secret rotation, CF Worker cold-start 503s, FK violations, missing event
 * subscriptions can all swallow a real payment. This is the safety net.
 */
const ReconcileModal = ({ open, onClose, onImported }) => {
  const { t } = useTranslation('admin');
  const [days, setDays] = React.useState(30);
  const [loading, setLoading] = React.useState(false);
  const [data, setData] = React.useState(null);   // { missingOneTime, missingInvoices, summary }
  const [error, setError] = React.useState(null);
  const [importingId, setImportingId] = React.useState(null);
  const [importResults, setImportResults] = React.useState({});  // { [id]: { success, message } }

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      const r = await fetch(apiUrl(`/api/admin/stripe/reconcile?days=${days}`), {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setData(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  React.useEffect(() => {
    if (open) {
      setImportResults({});
      load();
    }
  }, [open, load]);

  const handleImport = async (id) => {
    setImportingId(id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/stripe/reconcile/import'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id }),
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setImportResults(prev => ({
        ...prev,
        [id]: {
          success: true,
          message: d.alreadyExisted
            ? t('orders.reconcile.alreadyInDb')
            : t('orders.reconcile.importedResult', { credits: d.creditsGranted, balance: d.newBalance.toLocaleString() }),
        },
      }));
      if (onImported) onImported();
    } catch (e) {
      setImportResults(prev => ({ ...prev, [id]: { success: false, message: e.message } }));
    } finally {
      setImportingId(null);
    }
  };

  const handleImportAll = async () => {
    if (!data) return;
    const all = [...(data.missingOneTime || []), ...(data.missingInvoices || [])];
    const remaining = all.filter(item => !importResults[item.id]?.success);
    if (remaining.length === 0) return;
    if (!window.confirm(t('orders.reconcile.confirmImportAll', { count: remaining.length }))) return;
    for (const item of remaining) {
      // Sequential to keep Stripe API rate limits + audit logs ordered
      // eslint-disable-next-line no-await-in-loop
      await handleImport(item.id);
    }
  };

  if (!open) return null;

  const all = data ? [...(data.missingOneTime || []), ...(data.missingInvoices || [])] : [];
  const importedCount = Object.values(importResults).filter(r => r.success).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 pt-8">
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl w-full max-w-5xl shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ArrowsClockwise size={16} weight="bold" className="text-indigo-400" />
              {t('orders.reconcile.title')}
            </h2>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {t('orders.reconcile.subtitle')}
            </p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors">
            <X size={18} weight="bold" />
          </button>
        </div>

        {/* Controls */}
        <div className="px-5 py-3 border-b border-zinc-900 flex items-center gap-3 flex-wrap">
          <label className="text-[11px] text-zinc-500">{t('orders.reconcile.lookBack')}</label>
          <select
            value={days}
            onChange={(e) => setDays(parseInt(e.target.value, 10))}
            disabled={loading}
            className="px-2.5 py-1 text-xs bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-md disabled:opacity-50"
          >
            <option value="7">{t('orders.reconcile.days7')}</option>
            <option value="30">{t('orders.reconcile.days30')}</option>
            <option value="90">{t('orders.reconcile.days90')}</option>
            <option value="180">{t('orders.reconcile.days180')}</option>
          </select>
          <button
            onClick={load}
            disabled={loading}
            className="px-2.5 py-1 text-xs bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-md disabled:opacity-50 flex items-center gap-1"
          >
            <ArrowsClockwise size={11} /> {t('orders.reconcile.reload')}
          </button>
          {data && all.length > 0 && (
            <button
              onClick={handleImportAll}
              disabled={loading || importingId !== null}
              className="ml-auto px-3 py-1 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md disabled:opacity-50 flex items-center gap-1"
            >
              <DownloadSimple size={11} weight="bold" />
              {importedCount > 0 ? t('orders.reconcile.importAllLeft', { count: all.length - importedCount }) : t('orders.reconcile.importAll', { count: all.length })}
            </button>
          )}
        </div>

        {/* Summary */}
        {data && (
          <div className="px-5 py-3 border-b border-zinc-900 grid grid-cols-4 gap-3 text-center">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('orders.reconcile.summaryOneTime')}</div>
              <div className="text-lg font-semibold text-white">{data.summary.stripeOneTime}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('orders.reconcile.summaryInvoices')}</div>
              <div className="text-lg font-semibold text-white">{data.summary.stripeInvoices}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('orders.reconcile.summaryMatched')}</div>
              <div className="text-lg font-semibold text-emerald-400">{data.summary.dbMatched}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">{t('orders.reconcile.summaryMissing')}</div>
              <div className={`text-lg font-semibold ${data.summary.missingTotal > 0 ? 'text-amber-400' : 'text-zinc-500'}`}>
                {data.summary.missingTotal}
              </div>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="px-5 py-4 max-h-[60vh] overflow-y-auto">
          {loading && (
            <div className="text-zinc-400 text-sm py-8 text-center">{t('orders.reconcile.scanning', { days })}</div>
          )}
          {error && (
            <div className="bg-red-950/40 border border-red-900 rounded-md p-3 text-xs text-red-300">
              {t('common.failed')}: {error}
            </div>
          )}
          {!loading && !error && data && all.length === 0 && (
            <div className="text-center py-8">
              <CheckCircle size={32} className="mx-auto text-emerald-500 mb-3" />
              <p className="text-sm text-zinc-300">{t('orders.reconcile.allCaughtUp')}</p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {t('orders.reconcile.allCaughtUpHint', { days })}
              </p>
            </div>
          )}
          {!loading && !error && data && all.length > 0 && (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-zinc-900">
                  <th className="text-left px-2 py-2">{t('orders.reconcile.th.date')}</th>
                  <th className="text-left px-2 py-2">{t('orders.reconcile.th.type')}</th>
                  <th className="text-left px-2 py-2">{t('orders.reconcile.th.id')}</th>
                  <th className="text-right px-2 py-2">{t('orders.reconcile.th.amount')}</th>
                  <th className="text-left px-2 py-2">{t('orders.reconcile.th.customer')}</th>
                  <th className="text-right px-2 py-2">{t('orders.reconcile.th.action')}</th>
                </tr>
              </thead>
              <tbody>
                {all.map(item => {
                  const result = importResults[item.id];
                  const isImporting = importingId === item.id;
                  const isImported = result?.success;
                  return (
                    <tr
                      key={item.id}
                      className={`border-b border-zinc-900 ${isImported ? 'opacity-50' : ''}`}
                    >
                      <td className="px-2 py-2 text-zinc-400 whitespace-nowrap">
                        {new Date(item.created * 1000).toLocaleDateString()}
                      </td>
                      <td className="px-2 py-2">
                        {item.type === 'checkout_session' ? (
                          <span className="text-[10px] px-1.5 py-0.5 bg-blue-500/15 text-blue-300 rounded uppercase">{t('orders.reconcile.badgeOneTime')}</span>
                        ) : (
                          <span className="text-[10px] px-1.5 py-0.5 bg-violet-500/15 text-violet-300 rounded uppercase">{t('orders.reconcile.badgeSub')}</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-zinc-500 font-mono text-[10px]" title={item.id}>
                        {item.id.slice(0, 24)}…
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-emerald-400">
                        ${item.amount.toFixed(2)}
                      </td>
                      <td className="px-2 py-2 text-zinc-300">
                        {item.customerName || item.customerEmail || (
                          <span className="text-zinc-600 italic">{t('orders.reconcile.unknownCustomer')}</span>
                        )}
                        {item.customerEmail && item.customerName && (
                          <div className="text-[10px] text-zinc-500">{item.customerEmail}</div>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right">
                        {isImported ? (
                          <span className="text-emerald-400 text-[10px] flex items-center justify-end gap-1">
                            <CheckCircle size={11} weight="bold" /> {result.message}
                          </span>
                        ) : result && !result.success ? (
                          <button
                            onClick={() => handleImport(item.id)}
                            disabled={isImporting || importingId !== null}
                            className="px-2 py-1 text-[10px] font-medium bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 rounded transition-colors"
                            title={result.message}
                          >
                            {t('orders.reconcile.retry')}
                          </button>
                        ) : (
                          <button
                            onClick={() => handleImport(item.id)}
                            disabled={isImporting || importingId !== null}
                            className="px-2 py-1 text-[10px] font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded disabled:opacity-50"
                          >
                            {isImporting ? t('orders.reconcile.importing') : t('orders.reconcile.import')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {/* Per-row error details (shown below each table when retrying) */}
          {!loading && !error && data && all.some(i => importResults[i.id] && !importResults[i.id].success) && (
            <div className="mt-3 space-y-1">
              {all.filter(i => importResults[i.id] && !importResults[i.id].success).map(i => (
                <div key={`err-${i.id}`} className="text-[10px] text-red-400 font-mono">
                  <span className="text-zinc-500">{i.id.slice(0, 16)}…</span> — {importResults[i.id].message}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-800 flex justify-between items-center">
          <p className="text-[10px] text-zinc-500">
            {t('orders.reconcile.footerNote')}
          </p>
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Payments & Orders — backed by /api/admin/orders/list, which enriches
 * each row with the payer's email/name so admins don't have to translate
 * UUIDs by hand. Stripe-sourced orders (orderNo starts with `in_`) get
 * a one-click "Open in Stripe Dashboard" button for cross-system audit.
 *
 * Filters (all server-side):
 *   - Search: orderNo, subject, or payer email (substring, case-insensitive)
 *   - Status: paid / pending / all
 *   - Date range: 7d / 30d / 90d / all
 *   - Voided: hidden by default; toggle to show them
 *
 * Soft-delete: replaces the legacy hard-delete (which destroyed audit
 * trail). Voided rows persist with `voided_at`/`voided_by`/`voided_reason`
 * — restorable, and excluded from KPIs.
 */
const OrdersView = ({ onTotalsChange, onDataChanged }) => {
  const { t } = useTranslation('admin');
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');   // 指定起始日期 yyyy-mm-dd
  const [dateTo, setDateTo] = React.useState('');       // 指定结束日期 yyyy-mm-dd
  const [showVoided, setShowVoided] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [perPage] = React.useState(50);
  const [total, setTotal] = React.useState(0);
  const [acting, setActing] = React.useState(null);
  const [refundOrder, setRefundOrder] = React.useState(null);
  const [detailOrderNo, setDetailOrderNo] = React.useState(null);
  const [showReconcile, setShowReconcile] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  // §2026-06-02 甲方需求 — 改成指定日期范围(本地时区:起 00:00:00 / 止 23:59:59.999,含两端)。
  const dateRange = () => ({
    from: dateFrom ? new Date(dateFrom + 'T00:00:00').toISOString() : null,
    to:   dateTo   ? new Date(dateTo   + 'T23:59:59.999').toISOString() : null,
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));

      const { from, to } = dateRange();
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (showVoided) params.set('voided', 'include');
      params.set('page', String(page));
      params.set('perPage', String(perPage));

      const r = await fetch(apiUrl(`/api/admin/orders/list?${params.toString()}`), {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      setItems(data.orders || []);
      setTotal(data.total || 0);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  // §2026-06-02 甲方需求 — 导出 Excel(CSV + UTF-8 BOM,Excel 双击直开)。
  //   按"当前筛选条件"(search / status / date / showVoided)循环翻页拉全部
  //   匹配订单,而不只是当前页 50 条。纯调已有只读接口,不动后端。
  const exportOrders = async () => {
    setExporting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      const { from, to } = dateRange();
      const EXPORT_PER_PAGE = 200;
      let pageN = 1, all = [], grandTotal = Infinity;
      while (all.length < grandTotal) {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (from) params.set('from', from);
        if (to) params.set('to', to);
        if (showVoided) params.set('voided', 'include');
        params.set('page', String(pageN));
        params.set('perPage', String(EXPORT_PER_PAGE));
        const r = await fetch(apiUrl(`/api/admin/orders/list?${params.toString()}`), {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        });
        const data = await r.json();
        if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
        const batch = data.orders || [];
        all.push(...batch);
        grandTotal = data.total || all.length;
        if (batch.length === 0 || pageN > 500) break;   // 安全阀:无更多 / 硬上限
        pageN++;
      }

      const statusLabel = (o) =>
        o.voided_at ? t('orders.detail.voided')
        : (o.refunded_at || o.refunded_amount) ? (Number(o.refunded_amount) < Number(o.amount) ? t('orders.detail.refundedPartial') : t('orders.detail.refunded'))
        : Number(o.status) === 1 ? t('orders.detail.paid')
        : t('orders.detail.pending');
      const fmtDate = (v) => v ? new Date(v).toLocaleString() : '';
      const columns = [
        { key: 'orderNo',          label: t('orders.csv.orderNo') },
        { key: 'createdAt',        label: t('orders.csv.date'),           format: fmtDate },
        { key: 'userName',         label: t('orders.csv.payerName') },
        { key: 'userEmail',        label: t('orders.csv.payerEmail') },
        { key: 'userId',           label: t('orders.csv.userId') },
        { key: 'subject',          label: t('orders.csv.subjectPlan') },
        { key: 'amount',           label: t('orders.csv.amountUsd'),    format: (v) => Number(v || 0).toFixed(2) },
        { key: '_status',          label: t('orders.csv.status'),          format: (_, o) => statusLabel(o) },
        { key: 'source',           label: t('orders.csv.source') },
        { key: 'refunded_amount',  label: t('orders.csv.refundedUsd'),  format: (v) => (v != null && v !== '') ? Number(v).toFixed(2) : '' },
        { key: 'refunded_at',      label: t('orders.csv.refundedAt'),     format: fmtDate },
        { key: 'refunded_reason',  label: t('orders.csv.refundReason') },
        { key: 'refundedByEmail',  label: t('orders.csv.refundedBy') },
        { key: 'voided_at',        label: t('orders.csv.voidedAt'),       format: fmtDate },
        { key: 'voided_reason',    label: t('orders.csv.voidReason') },
        { key: 'voidedByEmail',    label: t('orders.csv.voidedBy') },
        { key: 'credits_deducted', label: t('orders.csv.tokensDeducted') },
      ];
      const escapeCell = (v) => {
        if (v === null || v === undefined) return '';
        const s = String(v);
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [
        columns.map(c => escapeCell(c.label)).join(','),
        ...all.map(row => columns.map(c => escapeCell(c.format ? c.format(row[c.key], row) : row[c.key])).join(',')),
      ];
      const csv = '﻿' + lines.join('\r\n');  // BOM → Excel UTF-8 正确识别中文
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const ts = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
      a.download = `uvera_orders_${ts}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(t('orders.exportFailed') + ' ' + e.message);
    } finally {
      setExporting(false);
    }
  };

  // Reload when filters change (debounce search)
  React.useEffect(() => {
    const timer = setTimeout(load, search ? 350 : 0);
    return () => clearTimeout(timer);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [search, statusFilter, dateFrom, dateTo, showVoided, page]);

  // Reset to page 1 when filters change (but not when page itself changes)
  React.useEffect(() => { setPage(1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [search, statusFilter, dateFrom, dateTo, showVoided]);

  // Visible (non-voided) totals — computed from the current page's data
  const totals = React.useMemo(() => {
    const active = items.filter(o => !o.voided_at);
    const paid = active.filter(o => Number(o.status) === 1);
    return {
      visibleCount: items.length,
      activeCount: active.length,
      voidedCount: items.length - active.length,
      paidSum: paid.reduce((s, o) => s + Number(o.amount || 0), 0),
    };
  }, [items]);

  React.useEffect(() => {
    if (onTotalsChange) onTotalsChange(totals);
  }, [totals, onTotalsChange]);

  const handleVoid = async (order) => {
    if (order.voided_at) {
      // Unvoid path — just confirm
      if (!window.confirm(t('orders.confirm.restore', { orderNo: order.orderNo }))) return;
      setActing(order.orderNo);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const r = await fetch(apiUrl('/api/admin/orders/void'), {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderNo: order.orderNo, void: false })
        });
        const data = await r.json();
        if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
        load();
      } catch (e) {
        alert(t('orders.alert.restoreFailed', { message: e.message }));
      } finally {
        setActing(null);
      }
      return;
    }
    // Void path — require reason
    const reason = window.prompt(
      t('orders.prompt.void', { orderNo: order.orderNo })
    );
    if (reason === null) return;
    if (!reason.trim()) { alert(t('orders.alert.reasonRequired')); return; }
    setActing(order.orderNo);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/orders/void'), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNo: order.orderNo, void: true, reason: reason.trim() })
      });
      const data = await r.json();
      if (!r.ok || !data.success) throw new Error(data.errMessage || `HTTP ${r.status}`);
      load();
    } catch (e) {
      alert(t('orders.alert.voidFailed', { message: e.message }));
    } finally {
      setActing(null);
    }
  };

  const STATUS_FILTERS = [
    { id: 'all',      label: t('orders.filter.all') },
    { id: 'paid',     label: t('orders.filter.paid') },
    { id: 'pending',  label: t('orders.filter.pending') },
    { id: 'refunded', label: t('orders.filter.refunded') },
  ];

  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 bg-zinc-950 border border-zinc-900 rounded-xl p-3">
        <div className="relative">
          <MagnifyingGlass size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            placeholder={t('orders.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-7 pr-3 py-1.5 text-xs bg-zinc-900 border border-zinc-800 text-white rounded-md placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 w-72"
          />
        </div>
        <div className="flex gap-1">
          {STATUS_FILTERS.map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                statusFilter === f.id ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {/* 指定日期范围:yyyy-mm-dd 至 yyyy-mm-dd(按 createdAt,含两端)*/}
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-2 py-1 text-xs bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-md focus:outline-none focus:border-blue-600 [color-scheme:dark] cursor-pointer"
            title={t('orders.dateFromTitle')}
          />
          <span className="text-zinc-500 text-xs">{t('orders.dateRangeTo')}</span>
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-2 py-1 text-xs bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-md focus:outline-none focus:border-blue-600 [color-scheme:dark] cursor-pointer"
            title={t('orders.dateToTitle')}
          />
          {(dateFrom || dateTo) && (
            <button
              onClick={() => { setDateFrom(''); setDateTo(''); }}
              className="text-zinc-500 hover:text-white cursor-pointer p-0.5"
              title={t('orders.clearDate')}
              aria-label={t('orders.clearDate')}
            >
              <X size={12} />
            </button>
          )}
        </div>
        <label className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-zinc-400 cursor-pointer">
          <input
            type="checkbox"
            checked={showVoided}
            onChange={(e) => setShowVoided(e.target.checked)}
            className="accent-blue-600"
          />
          {t('orders.showVoided')}
        </label>
        <button
          onClick={() => setShowReconcile(true)}
          className="ml-auto px-3 py-1 text-xs font-medium bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-600/40 rounded-md transition-colors flex items-center gap-1"
          title={t('orders.reconcileBtnTitle')}
        >
          <ArrowsClockwise size={12} /> {t('orders.reconcileBtn')}
        </button>
        <button
          onClick={exportOrders}
          disabled={exporting}
          className="px-3 py-1 text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-600/40 rounded-md transition-colors flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          title={t('orders.exportBtnTitle')}
        >
          {exporting
            ? <><CircleNotch size={12} className="animate-spin" /> {t('orders.exporting')}</>
            : <><DownloadSimple size={12} /> {t('orders.exportBtn')}</>}
        </button>
        <button
          onClick={load}
          className="px-3 py-1 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-900 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
        >
          <ArrowsClockwise size={12} /> {t('common.refresh')}
        </button>
      </div>

      {loading && <div className="text-zinc-400 p-6 text-sm">{t('orders.loading')}</div>}
      {error && <div className="text-red-400 p-6 text-sm">{t('common.failed')}: {error}</div>}
      {!loading && !error && items.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
          <CreditCard size={32} className="mx-auto text-zinc-600 mb-3" />
          <p className="text-zinc-400 text-sm">{t('orders.empty')}</p>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-3 py-2 font-medium">{t('orders.th.order')}</th>
                  <th className="px-3 py-2 font-medium">{t('orders.th.payer')}</th>
                  <th className="px-3 py-2 font-medium">{t('orders.th.subject')}</th>
                  <th className="px-3 py-2 font-medium text-right">{t('orders.th.amount')}</th>
                  <th className="px-3 py-2 font-medium">{t('orders.th.status')}</th>
                  <th className="px-3 py-2 font-medium">{t('orders.th.date')}</th>
                  <th className="px-3 py-2 font-medium text-right">{t('orders.th.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {items.map(o => {
                  const isVoided   = !!o.voided_at;
                  const isRefunded = !!o.refunded_at;
                  const isActing   = acting === o.orderNo;
                  return (
                    <tr key={o.orderNo} className={`hover:bg-zinc-800/30 transition-colors ${(isVoided || isRefunded) ? 'opacity-60' : ''}`}>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setDetailOrderNo(o.orderNo)}
                          className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity cursor-pointer"
                          title={t('orders.openDetailTitle')}
                        >
                          <span className={`px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider font-semibold ${
                            o.source === 'stripe'
                              ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                              : 'bg-zinc-700/30 text-zinc-400 border border-zinc-700'
                          }`}>
                            {o.source === 'stripe' ? 'Stripe' : t('orders.detail.manual')}
                          </span>
                          <span className="font-mono text-zinc-300 hover:text-white text-[11px] truncate max-w-[180px] underline-offset-2 hover:underline" title={o.orderNo}>
                            {o.orderNo}
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        {o.userEmail ? (
                          <div className="flex items-center gap-2">
                            {o.userAvatar ? (
                              <img src={o.userAvatar} alt="" className="w-6 h-6 rounded-full bg-zinc-800 flex-shrink-0" />
                            ) : (
                              <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-500 flex-shrink-0">
                                <Users size={10} />
                              </div>
                            )}
                            <div className="min-w-0">
                              {o.userName && <div className="text-white truncate max-w-[160px]" title={o.userName}>{o.userName}</div>}
                              <div className="text-zinc-500 truncate max-w-[160px]" title={o.userEmail}>{o.userEmail}</div>
                            </div>
                          </div>
                        ) : (
                          <span className="font-mono text-zinc-600 text-[11px] truncate" title={o.userId}>
                            {o.userId ? o.userId.substring(0, 8) + '…' : '—'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-white truncate max-w-[200px]" title={o.subject}>{o.subject}</td>
                      <td className="px-3 py-2 text-emerald-400 text-right tabular-nums font-medium">${Number(o.amount || 0).toFixed(2)}</td>
                      <td className="px-3 py-2">
                        {isVoided ? (
                          <span className="text-zinc-500 text-[10px] px-1.5 py-0.5 bg-zinc-800/50 rounded uppercase tracking-wider font-semibold border border-zinc-700" title={t('orders.voidedTitle', { when: new Date(o.voided_at).toLocaleString() }) + (o.voidedByEmail ? ' ' + t('orders.byUser', { user: o.voidedByEmail }) : '') + (o.voided_reason ? ': ' + o.voided_reason : '')}>
                            {t('orders.detail.voided')}
                          </span>
                        ) : isRefunded ? (
                          <span
                            className="text-red-300 text-[10px] px-1.5 py-0.5 bg-red-500/10 rounded uppercase tracking-wider font-semibold border border-red-500/30"
                            title={t('orders.refundedTitle', { amount: Number(o.refunded_amount || 0).toFixed(2), when: new Date(o.refunded_at).toLocaleString() }) + (o.refundedByEmail ? ' ' + t('orders.byUser', { user: o.refundedByEmail }) : '') + (o.refunded_reason ? ': ' + o.refunded_reason : '') + (o.credits_deducted ? ' · ' + t('orders.tokensDeductedSuffix', { count: o.credits_deducted }) : '')}
                          >
                            {Number(o.refunded_amount) < Number(o.amount) ? t('orders.detail.refundedPartial') : t('orders.detail.refunded')}
                          </span>
                        ) : Number(o.status) === 1 ? (
                          <span className="text-emerald-400 text-[10px] px-1.5 py-0.5 bg-emerald-400/10 rounded uppercase tracking-wider font-semibold border border-emerald-500/20">{t('orders.detail.paid')}</span>
                        ) : (
                          <span className="text-amber-400 text-[10px] px-1.5 py-0.5 bg-amber-400/10 rounded uppercase tracking-wider font-semibold border border-amber-500/20">{t('orders.detail.pending')}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-zinc-400" title={o.createdAt}>{o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '—'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex justify-end gap-1">
                          {o.source === 'stripe' && (
                            <a
                              // Same logic as OrderDetailDrawer: cs_xxx sessions
                              // route via /search (resolves to underlying PI);
                              // in_xxx invoices have a working direct /invoices/ link.
                              href={
                                typeof o.orderNo === 'string' && o.orderNo.startsWith('in_')
                                  ? `https://dashboard.stripe.com/invoices/${o.orderNo}`
                                  : `https://dashboard.stripe.com/search?query=${encodeURIComponent(o.orderNo || '')}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 rounded text-[10px] font-medium bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 transition-colors flex items-center gap-1"
                              title={t('orders.openInStripeTitle')}
                            >
                              <ArrowSquareOut size={10} weight="bold" /> Stripe
                            </a>
                          )}
                          {/* Refund: only for stripe-sourced, paid, not-already-refunded, not-voided rows */}
                          {o.source === 'stripe' && Number(o.status) === 1 && !isRefunded && !isVoided && (
                            <button
                              onClick={() => setRefundOrder(o)}
                              disabled={isActing}
                              className="px-2 py-1 rounded text-[10px] font-medium bg-red-500/15 hover:bg-red-500/30 text-red-300 border border-red-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                              title={t('orders.refundBtnTitle')}
                            >
                              <Receipt size={10} weight="bold" /> {t('orders.refundAction')}
                            </button>
                          )}
                          <button
                            onClick={() => handleVoid(o)}
                            disabled={isActing || isRefunded}
                            className={`px-2 py-1 rounded text-[10px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 ${
                              isVoided
                                ? 'bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-600/40'
                                : 'bg-red-600/20 hover:bg-red-600/40 text-red-300 border border-red-600/40'
                            }`}
                            title={
                              isRefunded ? t('orders.voidTitleRefunded') :
                              isVoided ? t('orders.restoreTitle') :
                              t('orders.voidTitle')
                            }
                          >
                            {isVoided ? <><ArrowCounterClockwise size={10} weight="bold" /> {t('orders.restoreAction')}</> : <><Prohibit size={10} weight="bold" /> {t('orders.voidAction')}</>}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-zinc-950 border-t border-zinc-800">
                <tr>
                  <td colSpan="3" className="px-3 py-2 text-[11px] text-zinc-500">
                    {t('orders.footerSummary', { count: items.length, total, active: totals.activeCount, voided: totals.voidedCount })}
                  </td>
                  <td className="px-3 py-2 text-emerald-400 text-right tabular-nums font-medium text-xs">${totals.paidSum.toFixed(2)}</td>
                  <td colSpan="3" className="px-3 py-2 text-[11px] text-zinc-500">
                    {t('orders.paidThisPage')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="bg-zinc-950 border-t border-zinc-800 px-4 py-2 flex items-center justify-between text-[11px] text-zinc-500">
              <div>{t('common.pagination.page', { page, totalPages })}</div>
              <div className="flex gap-1">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1 || loading}
                  className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  ‹ {t('common.pagination.prev')}
                </button>
                <button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages || loading}
                  className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {t('common.pagination.next')} ›
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── Refund modal ──────────────────────────────────────────────── */}
      {refundOrder && (
        <RefundModal
          order={refundOrder}
          onClose={() => setRefundOrder(null)}
          onDone={() => load()}
        />
      )}

      {/* ─── Order detail drawer ─────────────────────────────────────────
          Opens when admin clicks the order's first column (source badge +
          orderNo). Fetches deep Stripe data via /api/admin/orders/details
          so we can show payment method, refund history, receipt URL, full
          status, and raw JSON for debugging — all without leaving admin.
          Inline action buttons (Refund / Void / Restore) trigger the same
          handlers used by the row-level buttons so the flow is unified. */}
      {detailOrderNo && (
        <OrderDetailDrawer
          orderNo={detailOrderNo}
          onClose={() => setDetailOrderNo(null)}
          onRefund={(order) => setRefundOrder(order)}
          onVoid={(order) => handleVoid(order)}
          onRestore={(order) => handleVoid(order)}
        />
      )}

      {/* ─── Stripe reconcile modal ──────────────────────────────────────
          Cross-references Stripe with this list to find paid charges that
          our webhook missed. One-click import per row + bulk import all.
          On close: reloads OrdersView table AND notifies parent so the
          top KPI cards (Total Revenue / MRR / Active Subscribers) update. */}
      <ReconcileModal
        open={showReconcile}
        onClose={() => {
          setShowReconcile(false);
          load();
          if (onDataChanged) onDataChanged();
        }}
        onImported={() => { /* batched refresh on modal close */ }}
      />
    </div>
  );
};

const CloudflareStreamUploader = () => {
  const { t } = useTranslation('admin');
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadResult, setUploadResult] = useState(null);
  const [error, setError] = useState(null);

  const startUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setProgress(10); // Requesting ticket
    setError(null);
    setUploadResult(null);

    try {
      // Step 1: Request Direct Creator Upload URL from our secure worker proxy
      const workerDomain = '/api';
      const ticketRes = await fetch(`${workerDomain}/stream/direct_upload`, {
        method: 'POST',
      });
      
      const ticketData = await ticketRes.json();
      if (!ticketData.success || !ticketData.result || !ticketData.result.uploadURL) {
        throw new Error(t('works.uploader.errorTicket'));
      }

      const { uploadURL, uid } = ticketData.result;
      setProgress(30);

      // Step 2: Push the raw file to Cloudflare directly via XMLHttpRequest for progress events
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percentComplete = 30 + Math.round((event.loaded / event.total) * 60);
            setProgress(percentComplete);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            setProgress(100);
            setUploadResult(uid);
            resolve();
          } else {
            reject(new Error(t('works.uploader.errorStatus', { status: xhr.status })));
          }
        };

        xhr.onerror = () => reject(new Error(t('works.uploader.errorNetwork')));

        xhr.open('POST', uploadURL, true);
        const formData = new FormData();
        formData.append('file', file);
        xhr.send(formData);
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setIsUploading(false);
      setFile(null); // reset file input visually
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 mb-8 text-white relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-1 bg-zinc-800">
        <div className="h-full bg-blue-500 transition-all duration-300" style={{ width: `${progress}%` }}></div>
      </div>
      
      <div className="flex items-center gap-4 mb-4">
        <div className="p-3 bg-blue-500/10 text-blue-400 rounded-lg">
          <UploadSimple size={24} weight="bold" />
        </div>
        <div>
          <h3 className="text-lg font-semibold">{t('works.uploader.title')}</h3>
          <p className="text-sm text-zinc-400">{t('works.uploader.subtitle')}</p>
        </div>
      </div>

      <div className="flex items-end gap-4 mt-6">
        <div className="flex-1">
          <label className="block text-xs font-medium text-zinc-400 mb-2">{t('works.uploader.selectVideo')}</label>
          <input
            type="file"
            accept="video/*"
            onChange={e => setFile(e.target.files[0])}
            disabled={isUploading}
            className="block w-full text-sm text-zinc-400
              file:mr-4 file:py-2.5 file:px-4
              file:rounded-lg file:border-0
              file:text-sm file:font-semibold
              file:bg-zinc-800 file:text-white
              hover:file:bg-zinc-700
              focus:outline-none cursor-pointer"
          />
        </div>
        <button
          onClick={startUpload}
          disabled={!file || isUploading}
          className="px-6 py-2.5 h-[42px] bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center min-w-[120px] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isUploading ? t('works.uploader.uploading') : t('works.uploader.startUpload')}
        </button>
      </div>

      {error && (
        <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg flex items-center gap-2">
          <WarningCircle size={16} />
          {error}
        </div>
      )}
      
      {uploadResult && (
        <div className="mt-6 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-emerald-400 font-semibold text-sm flex items-center gap-2">
              <CheckCircle size={16} weight="fill" /> {t('works.uploader.success')}
            </span>
          </div>
          <div className="flex flex-col gap-2 font-mono text-xs">
            <div className="flex justify-between items-center bg-black/30 p-2 rounded">
              <span className="text-zinc-500">{t('works.uploader.streamUid')}</span>
              <span className="text-white select-all">{uploadResult}</span>
            </div>
            <div className="flex justify-between items-center bg-black/30 p-2 rounded">
              <span className="text-zinc-500">{t('works.uploader.iframeUrl')}</span>
              <span className="text-white select-all text-right max-w-full overflow-hidden text-ellipsis truncate ml-4">
                https://iframe.videodelivery.net/{uploadResult}
              </span>
            </div>
          </div>
          <div className="mt-4 rounded-xl overflow-hidden aspect-video bg-black max-w-lg mx-auto border border-zinc-800">
            {/* §2026-05-29 Leon round-102 — 迁移到 VideoPlayer composite。
             * kind="admin-preview" 自带 customControls + loadingOverlay +
             * showQualitySelector + autoPlay + allowDownload + showAutoplay=false
             * (loop 按钮隐藏,upload preview 单视频不需 loop)。 */}
            <VideoPlayer
              kind="admin-preview"
              src={`https://videodelivery.net/${uploadResult}/manifest/video.m3u8`}
              className="w-full h-full"
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* §2026-06-16 — 作品上已打标签的 chips。超过 3 个只显示前 3 个 + 「…+N」
 *   (hover title 列出其余),避免卡片/表格被标签撑爆。各 chip 带 L1/L2/L3 角标。 */
const WorkTagChips = ({ tagIds, nodeById, onRemove, t, size = 'md' }) => {
  const ids = tagIds || [];
  const sm = size === 'sm';
  if (ids.length === 0) return <span className={`${sm ? 'text-[10px]' : 'text-[11px]'} text-zinc-600 italic`}>{t('tags.untagged')}</span>;
  const MAX = 3;
  const shown = ids.slice(0, MAX);
  const rest = ids.slice(MAX);
  const chipCls = `inline-flex items-center gap-1 rounded-full bg-blue-600/15 text-blue-300 border border-blue-500/20 ${sm ? 'text-[10px] px-1.5 py-0.5' : 'text-[11px] px-2 py-0.5'}`;
  return (
    <>
      {shown.map((id) => (
        <span key={id} className={chipCls}>
          <span className="text-blue-300/50 text-[8px]">L{nodeById[id]?.level || '?'}</span>
          {nodeById[id]?.name || id}
          <button onClick={(e) => { e.stopPropagation(); onRemove(id); }} className="text-blue-300/60 hover:text-red-300"><X size={sm ? 9 : 10} weight="bold" /></button>
        </span>
      ))}
      {rest.length > 0 && (
        <span
          className={`inline-flex items-center rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700 ${sm ? 'text-[10px] px-1.5 py-0.5' : 'text-[11px] px-2 py-0.5'}`}
          title={rest.map((id) => nodeById[id]?.name || id).join('、')}
        >…+{rest.length}</span>
      )}
    </>
  );
};

const WorksView = ({ works, onDelete, onTogglePublish, tagTree = CONTENT_TAG_TREE }) => {
  const { t } = useTranslation('admin');
  const [filter, setFilter] = useState('All');                 // All | Image | Video
  const [statusFilter, setStatusFilter] = useState('all');     // all | published | draft
  const [search, setSearch] = useState('');                    // 模糊搜索:标题 / 用户 / ID
  const [dateFrom, setDateFrom] = useState('');                // 创建时间范围起 yyyy-mm-dd
  const [dateTo, setDateTo] = useState('');                    // 创建时间范围止 yyyy-mm-dd
  const [viewMode, setViewMode] = useState('grid');            // grid 缩略图模式 | list 文件列表模式
  const [playingVideo, setPlayingVideo] = useState(null);

  // §2026-06-16 — 给视频打三级标签 + 按一/二/三级**各自独立**搜索。
  //   前端预览:tagF* 是三个独立(非级联)筛选;workTags 是本地 workId→[l3 id]
  //   映射(尚未持久化)。接后端时 workTags 改为读/写作品记录的 tag_ids。
  const [tagF1, setTagF1] = useState('');
  const [tagF2, setTagF2] = useState('');
  const [tagF3, setTagF3] = useState('');
  const [workTags, setWorkTags] = useState({});
  const [assignFor, setAssignFor] = useState(null);
  // 所有层级节点(L1/L2/L3),视频可打**任意级别**标签 → 名称查找 + 祖先筛选都用它
  const allNodes = React.useMemo(() => flattenAll(tagTree), [tagTree]);
  const nodeById = React.useMemo(() => Object.fromEntries(allNodes.map((x) => [x.id, x])), [allNodes]);
  const tagOf = (id) => workTags[id] || [];
  // 三个下拉各列出该层级**全部**标签(独立,不级联)
  const l1Opts = tagTree.map((n) => ({ id: n.id, name: n.name }));
  const l2Opts = tagTree.flatMap((l1) => (l1.children || []).map((l2) => ({ id: l2.id, name: l2.name, path: l1.name })));
  const l3Opts = allNodes.filter((x) => x.level === 3).map((x) => ({ id: x.id, name: x.name, path: `${x.l1Name} · ${x.l2Name}` }));
  // 计算「点了某标签后」该视频的新标签集合(纯前端 UX 规则;后端 work_set_tags 会再兜底校验)
  const computeNextTags = (cur, tagId) => {
    if (cur.includes(tagId)) {
      // 取消某标签 → 连同其**下级**一并取消(取消二级,其三级也取消;取消一级清整支)。
      const inSubtree = (x) => x === tagId || nodeById[x]?.l1Id === tagId || nodeById[x]?.l2Id === tagId;
      return cur.filter((x) => !inSubtree(x));
    }
    const node = nodeById[tagId];
    // 一个视频只归属**一个一级分支**:换分支清掉旧分支;并自动带上**上级**(所属一/二级)。
    const base = cur.filter((x) => nodeById[x]?.l1Id === node?.l1Id);
    const ancestors = [node?.l1Id, node?.l2Id].filter((a) => a && a !== tagId);
    return [...new Set([...base, ...ancestors, tagId])];
  };
  // §2026-06-16 — 乐观更新本地 + 持久化(PUT work_set_tags),用后端校验后的最终集合回填;
  //   失败保留乐观值(本地 dev 无 Worker 时正常)。
  const toggleWorkTag = (workId, tagId) => {
    const next = computeNextTags(workTags[workId] || [], tagId);
    setWorkTags((m) => ({ ...m, [workId]: next }));
    apiSetWorkTags(workId, next)
      .then((finalIds) => setWorkTags((m) => ({ ...m, [workId]: finalIds })))
      .catch((e) => console.warn('[tags] 保存视频标签失败(本地 dev 无 Worker 时正常,部署后生效):', e?.message));
  };

  // §2026-06-02 甲方需求 — 媒体列表模糊搜索 + 过滤(类型 / 状态 / 创建时间范围)。
  const q = search.trim().toLowerCase();
  // 本地时区边界:起 = 当天 00:00:00,止 = 当天 23:59:59.999(含两端)。
  const fromTs = dateFrom ? new Date(dateFrom + 'T00:00:00').getTime() : null;
  const toTs   = dateTo   ? new Date(dateTo   + 'T23:59:59.999').getTime() : null;
  const filteredWorks = works.filter(item => {
    if (filter !== 'All' && item.category !== filter) return false;
    if (statusFilter !== 'all') {
      const isPub = item.status === 'published';
      if (statusFilter === 'published' && !isPub) return false;
      if (statusFilter === 'draft' && isPub) return false;
    }
    if (q) {
      const hay = `${item.title || ''} ${item.artist || ''} ${item.displayName || ''} ${item.userId || ''} ${item.id || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (fromTs != null || toTs != null) {
      const ts = item.createdAt ? new Date(item.createdAt).getTime() : NaN;
      if (Number.isNaN(ts)) return false;          // 无创建时间的,时间过滤生效时排除
      if (fromTs != null && ts < fromTs) return false;
      if (toTs != null && ts > toTs) return false;
    }
    // 标签筛选 — 三级各自独立:设了哪级就按那级 AND 过滤。
    if (tagF1 || tagF2 || tagF3) {
      const ids = workTags[item.id] || [];
      // 任意级别标签:按节点祖先匹配。L1 filter 命中「该一级本身 或 其下二/三级」;
      //   L2 filter 命中「该二级本身 或 其下三级」;L3 filter 命中该三级本身。
      if (tagF3 && !ids.includes(tagF3)) return false;
      if (tagF2 && !ids.some((id) => nodeById[id]?.l2Id === tagF2)) return false;
      if (tagF1 && !ids.some((id) => nodeById[id]?.l1Id === tagF1)) return false;
    }
    return true;
  });
  const pagination = useAdminPagination(filteredWorks, 50);
  // §2026-06-16 — 批量拉取当前页作品已打的标签(失败保留已有;本地 dev 无 Worker 时为空)。
  const pageWorkIdsKey = pagination.pageItems.map((x) => x.id).join(',');
  React.useEffect(() => {
    const ids = pagination.pageItems.map((x) => x.id).filter(Boolean);
    if (!ids.length) return undefined;
    let alive = true;
    fetchWorkTags(ids)
      .then((map) => { if (alive && map) setWorkTags((prev) => ({ ...prev, ...map })); })
      .catch((e) => console.warn('[tags] 拉取作品标签失败(本地 dev 无 Worker 时正常):', e?.message));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageWorkIdsKey]);
  // 搜索/过滤变更回第 1 页(分页 hook 只在越界时回,这里显式回更直觉)。
  React.useEffect(() => { pagination.setPage(1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [search, filter, statusFilter, dateFrom, dateTo, tagF1, tagF2, tagF3]);

  return (
    <div>
      <CloudflareStreamUploader />
      
      <div className="flex items-center gap-1.5 mb-6 mt-4">
        {/* 类型过滤 */}
        <div className="flex shrink-0 bg-zinc-900 border border-zinc-800 rounded-lg p-1">
          {['All', 'Image', 'Video'].map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${filter === f ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'}`}
            >
              {f === 'All' ? t('works.typeFilter.all') : f === 'Image' ? t('works.typeFilter.images') : t('works.typeFilter.videos')}
            </button>
          ))}
        </div>
        {/* 状态过滤 */}
        <div className="flex shrink-0 bg-zinc-900 border border-zinc-800 rounded-lg p-1">
          {[{ id: 'all', label: t('works.statusFilter.all') }, { id: 'published', label: t('works.statusFilter.published') }, { id: 'draft', label: t('works.statusFilter.draft') }].map(s => (
            <button
              key={s.id}
              onClick={() => setStatusFilter(s.id)}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${statusFilter === s.id ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        {/* 模糊搜索:标题 / 用户 / ID */}
        <div className="relative flex-1 min-w-[80px]">
          <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('works.searchPlaceholder')}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-9 pr-8 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
              aria-label={t('works.clearSearch')}
            >
              <X size={14} />
            </button>
          )}
        </div>
        {/* 创建时间范围过滤:yyyy-mm-dd 至 yyyy-mm-dd(按 createdAt,含两端)*/}
        <div className="flex shrink-0 items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={e => setDateFrom(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 [color-scheme:dark] cursor-pointer"
            title={t('works.createdFromTitle')}
          />
          <span className="text-zinc-500 text-sm">{t('works.dateRangeTo')}</span>
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={e => setDateTo(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 [color-scheme:dark] cursor-pointer"
            title={t('works.createdToTitle')}
          />
          {(dateFrom || dateTo) && (
            <button
              onClick={() => { setDateFrom(''); setDateTo(''); }}
              className="text-zinc-500 hover:text-white cursor-pointer p-1"
              aria-label={t('works.clearDateRange')}
              title={t('works.clearDateRange')}
            >
              <X size={14} />
            </button>
          )}
        </div>
        {/* 视图模式切换:缩略图 / 文件列表 */}
        <div className="flex shrink-0 bg-zinc-900 border border-zinc-800 rounded-lg p-1">
          {[{ id: 'grid', label: t('works.viewMode.grid'), Icon: SquaresFour }, { id: 'list', label: t('works.viewMode.list'), Icon: Rows }].map(v => (
            <button
              key={v.id}
              onClick={() => setViewMode(v.id)}
              className={`flex items-center justify-center px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${viewMode === v.id ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'}`}
              title={t('works.viewMode.suffix', { mode: v.label })}
              aria-label={t('works.viewMode.suffix', { mode: v.label })}
            >
              <v.Icon size={18} weight={viewMode === v.id ? 'fill' : 'regular'} />
            </button>
          ))}
        </div>
        {/* 结果计数 */}
        <span className="shrink-0 text-xs text-zinc-500 whitespace-nowrap tabular-nums">{filteredWorks.length} / {works.length}</span>
      </div>

      {/* §2026-06-16 — 标签筛选:一/二/三级**各自独立**(不级联),任意组合 AND 过滤 */}
      <div className="flex flex-wrap items-center gap-2 mb-6 -mt-2">
        <span className="text-xs text-zinc-500 flex items-center gap-1 shrink-0"><Tag size={13} /> {t('tags.filterLabel')}</span>
        <select value={tagF1} onChange={(e) => setTagF1(e.target.value)} aria-label={t('tags.level1')}
          className="text-sm px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 focus:outline-none focus:border-zinc-600 cursor-pointer">
          <option value="">{`${t('tags.level1')} · ${t('tags.filterAll')}`}</option>
          {l1Opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <select value={tagF2} onChange={(e) => setTagF2(e.target.value)} aria-label={t('tags.level2')}
          className="text-sm px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 focus:outline-none focus:border-zinc-600 cursor-pointer">
          <option value="">{`${t('tags.level2')} · ${t('tags.filterAll')}`}</option>
          {l2Opts.map((o) => <option key={o.id} value={o.id}>{o.path ? `${o.path} · ${o.name}` : o.name}</option>)}
        </select>
        <select value={tagF3} onChange={(e) => setTagF3(e.target.value)} aria-label={t('tags.level3')}
          className="text-sm px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 focus:outline-none focus:border-zinc-600 cursor-pointer">
          <option value="">{`${t('tags.level3')} · ${t('tags.filterAll')}`}</option>
          {l3Opts.map((o) => <option key={o.id} value={o.id}>{o.path ? `${o.path} · ${o.name}` : o.name}</option>)}
        </select>
        {(tagF1 || tagF2 || tagF3) && (
          <button onClick={() => { setTagF1(''); setTagF2(''); setTagF3(''); }}
            className="text-xs px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-colors">{t('tags.clearFilters')}</button>
        )}
        <span className="text-[11px] text-amber-300/70 ml-auto">{t('tags.worksPreviewNote')}</span>
      </div>

      {filteredWorks.length === 0 ? (
        <div className="py-12 text-center text-zinc-500">
          {t('works.empty')}
        </div>
      ) : viewMode === 'grid' ? (
      /* ─── 缩略图模式 ─── */
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {pagination.pageItems.map((item, idx) => (
        <div key={item.id || idx} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group">
          <div 
            className={`aspect-video bg-zinc-800 relative ${item.category === 'Video' ? 'cursor-pointer' : ''}`}
            onClick={() => {
              if (item.category === 'Video' && item.videoUrl) {
                setPlayingVideo(item.videoUrl);
              }
            }}
          >
            <img src={item.cover} alt={item.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
            <div className="absolute top-2 right-2 flex gap-2">
              <span className="px-2 py-1 bg-black/50 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">{item.category || item.type}</span>
            </div>
            {item.category === 'Video' && (
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
                <div className="w-12 h-12 bg-blue-600/90 rounded-full flex items-center justify-center backdrop-blur-sm text-white shadow-lg">
                  <PlayCircle size={28} weight="fill" />
                </div>
              </div>
            )}
          </div>
          <div className="p-4 flex flex-col justify-between">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0 flex-1">
                <h4 className="text-white font-medium truncate mb-1">{item.title || t('works.untitled')}</h4>
                <p className="text-zinc-400 text-sm truncate">{item.artist || t('works.unknownUser')}</p>
                <div className="flex mt-2 justify-between items-center text-xs">
                  <span className={`px-2 py-0.5 rounded ${item.status === 'published' ? 'bg-blue-500/10 text-blue-400' : 'bg-zinc-500/10 text-zinc-400'}`}>
                    {item.status === 'published' ? t('works.statusFilter.published') : t('works.statusFilter.draft')}
                  </span>
                  <span className="text-zinc-600">{new Date(item.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
              {onDelete && (
                <button 
                  onClick={(e) => { e.stopPropagation(); onDelete(item); }}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors flex-shrink-0 mt-1"
                  title={t('works.deleteTitle', { type: item.category || t('works.workFallback') })}
                >
                  <Trash size={16} />
                </button>
              )}
            </div>
            {/* §2026-06-16 — 三级标签 chips + 打标签 */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <WorkTagChips tagIds={tagOf(item.id)} nodeById={nodeById} onRemove={(id) => toggleWorkTag(item.id, id)} t={t} />
              <button onClick={(e) => { e.stopPropagation(); setAssignFor(item.id); }}
                className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition-colors">
                <Plus size={10} weight="bold" /> {t('tags.addTag')}
              </button>
            </div>
          </div>
        </div>
      ))}
      </div>
      ) : (
      /* ─── 文件列表模式 = 完整表格(§2026-06-10 甲方需求)─── */
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-zinc-500 text-xs border-b border-zinc-800">
            <tr className="text-left">
              <th className="px-3 py-2.5 font-medium w-20">{t('works.th.cover')}</th>
              <th className="px-3 py-2.5 font-medium">{t('works.th.id')}</th>
              <th className="px-3 py-2.5 font-medium">{t('works.th.name')}</th>
              <th className="px-3 py-2.5 font-medium">{t('works.th.creator')}</th>
              <th className="px-3 py-2.5 font-medium">{t('works.th.type')}</th>
              <th className="px-3 py-2.5 font-medium">{t('works.th.status')}</th>
              <th className="px-3 py-2.5 font-medium">{t('works.th.createdAt')}</th>
              <th className="px-3 py-2.5 font-medium">{t('tags.column')}</th>
              <th className="px-3 py-2.5 font-medium text-right">{t('works.th.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {pagination.pageItems.map((item, idx) => {
              const isVideo = item.category === 'Video';
              const canPlay = isVideo && item.videoUrl;
              const isPub = item.status === 'published';
              return (
                <tr key={item.id || idx} className="hover:bg-zinc-950/50">
                  {/* 封面(视频可点播放)*/}
                  <td className="px-3 py-2">
                    <div
                      className={`w-16 h-10 rounded-md bg-zinc-800 overflow-hidden relative group ${canPlay ? 'cursor-pointer' : ''}`}
                      onClick={() => { if (canPlay) setPlayingVideo(item.videoUrl); }}
                    >
                      {item.cover && <img src={item.cover} alt={item.title} className="w-full h-full object-cover" />}
                      {isVideo && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity text-white">
                          <PlayCircle size={18} weight="fill" />
                        </div>
                      )}
                    </div>
                  </td>
                  {/* 作品ID */}
                  <td className="px-3 py-2">
                    <code className="font-mono text-[11px] text-zinc-500" title={item.id}>
                      {item.id ? String(item.id).slice(0, 8) + '…' : '—'}
                    </code>
                  </td>
                  {/* 名称 */}
                  <td className="px-3 py-2 max-w-[200px]">
                    <div className="text-white truncate" title={item.title}>{item.title || t('works.untitled')}</div>
                  </td>
                  {/* 创建者 — Display Name + copy id + 跳主页 */}
                  <td className="px-3 py-2">
                    <AdminUserChip
                      userId={item.userId}
                      displayName={item.displayName}
                      avatarUrl={item.creatorAvatarUrl}
                    />
                  </td>
                  {/* 类型 */}
                  <td className="px-3 py-2">
                    <span className="text-[11px] text-zinc-400 uppercase tracking-wider">{item.category || item.type || '—'}</span>
                  </td>
                  {/* 状态 */}
                  <td className="px-3 py-2">
                    {isVideo ? (
                      <span className={`text-[11px] px-2 py-0.5 rounded ${isPub ? 'bg-blue-500/10 text-blue-400' : 'bg-zinc-500/10 text-zinc-400'}`}>
                        {isPub ? t('works.statusFilter.published') : t('works.statusFilter.draft')}
                      </span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-500/10 text-zinc-400 capitalize">{item.status || '—'}</span>
                    )}
                  </td>
                  {/* 创建时间 */}
                  <td className="px-3 py-2 text-xs text-zinc-500 tabular-nums whitespace-nowrap" title={item.createdAt}>
                    {item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}
                  </td>
                  {/* 标签:任意级别 chips + 打标签 */}
                  <td className="px-3 py-2 max-w-[240px]">
                    <div className="flex flex-wrap items-center gap-1">
                      <WorkTagChips tagIds={tagOf(item.id)} nodeById={nodeById} onRemove={(id) => toggleWorkTag(item.id, id)} t={t} size="sm" />
                      <button onClick={(e) => { e.stopPropagation(); setAssignFor(item.id); }}
                        className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition-colors">
                        <Plus size={9} weight="bold" /> {t('tags.addTag')}
                      </button>
                    </div>
                  </td>
                  {/* 操作:播放 / 上架·下架(仅 Video)/ 删除 */}
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      {canPlay && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setPlayingVideo(item.videoUrl); }}
                          className="px-2 py-1 rounded text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors cursor-pointer flex items-center gap-1"
                          title={t('works.play')}
                        >
                          <PlayCircle size={13} weight="fill" /> {t('works.play')}
                        </button>
                      )}
                      {isVideo && onTogglePublish && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onTogglePublish(item); }}
                          className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                            isPub
                              ? 'bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30'
                              : 'bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 border border-blue-600/40'
                          }`}
                          title={isPub ? t('works.unpublishTitle') : t('works.publishTitle')}
                        >
                          {isPub ? t('works.unpublish') : t('works.publish')}
                        </button>
                      )}
                      {onDelete && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onDelete(item); }}
                          className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors cursor-pointer"
                          title={t('works.deleteTitleZh', { type: item.category || t('works.workFallback') })}
                        >
                          <Trash size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

      {filteredWorks.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden mt-4">
          <AdminPagination
            page={pagination.page}
            perPage={pagination.perPage}
            total={pagination.total}
            onChange={pagination.setPage}
            label={t('works.paginationLabel')}
          />
        </div>
      )}

      {playingVideo && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-5xl aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl">
            {/* §2026-05-29 Leon round-102 — close button 走 VideoPlayer 的
             * closeButton slot,内部定位 top-3 right-3 + z-10。caller 只给样式 +
             * onClick,不需要自管 absolute 位置。 */}
            <VideoPlayer
              kind="admin-preview"
              src={playingVideo}
              /* §2026-05-29 Leon round-102 — works 列表点开是用户主动点 play,
               * autoPlay=true 保留旧 callsite (round-101 之前) 行为。upload preview
               * callsite (3962) 不传 autoPlay → 用 admin-preview default false。 */
              autoPlay
              className="w-full h-full object-contain"
              closeButton={
                <button
                  className="p-2 bg-black/60 hover:bg-black/80 backdrop-blur-md text-white rounded-full transition-colors cursor-pointer"
                  onClick={() => setPlayingVideo(null)}
                  aria-label={t('works.closeVideo')}
                >
                  <X size={20} weight="bold" />
                </button>
              }
            />
          </div>
        </div>
      )}

      {/* §2026-06-16 — 给视频打三级标签弹窗(多选,按一级·二级分组) */}
      {assignFor && (
        <TagAssignModal
          tree={tagTree}
          title={works.find((w) => w.id === assignFor)?.title || t('works.untitled')}
          selectedIds={workTags[assignFor] || []}
          onToggle={(tagId) => toggleWorkTag(assignFor, tagId)}
          onClose={() => setAssignFor(null)}
        />
      )}
    </div>
  );
};

/* ─── v2 (2026-04-20) 常量 ───────────────────────────────────────────────────
 * 2026-04-22 TAG_OPTIONS 上提到 src/data/videoTags.js（与 Explore chip 同源），
 * 任一端改动自动同步，避免双份硬编码走偏。当前 4 个：Trailer/Vlog/MV/Short Drama。
 *
 * 目前清单不按 media_kind 分组 — Image / Live 的 tag 清单待费后续提供再拆成
 * TAG_OPTIONS_BY_KIND。当前 admin 不论选哪个 media_kind 都显示这 4 个 Video 向 tag。
 * ────────────────────────────────────────────────────────────────────────── */

/* ─── Media AR probe (2026-04-22) ──────────────────────────────────────────
 * "Default (Match source)" 语义：上传视频/封面时本地读出实际尺寸，
 * round 到最接近的标准 AR 填进 formData.aspect_ratio。
 *
 * 只在用户 Display AR 为 Default（即 prev.aspect_ratio === ''）时覆盖；
 * 用户显式选过 16/9 / 9/16 / ... 任一值都不覆盖。
 *
 * probe 失败（读不到 dimensions、File 解码异常）→ 返回空串，维持 Default 语义
 * 走后端 TYPE_MAP fallback，不报错不阻断上传。
 * ──────────────────────────────────────────────────────────────────────── */
const STANDARD_ARS = [
  { ratio: '16/9', value: 16 / 9 },  // 1.778
  { ratio: '4/3',  value: 4 / 3  },  // 1.333
  { ratio: '1/1',  value: 1      },  // 1.000
  { ratio: '3/4',  value: 3 / 4  },  // 0.750
  { ratio: '9/16', value: 9 / 16 },  // 0.5625
];

function roundToStandardAR(w, h) {
  if (!w || !h) return '';
  const r = w / h;
  let best = STANDARD_ARS[0];
  let minDiff = Infinity;
  for (const s of STANDARD_ARS) {
    const d = Math.abs(s.value - r);
    if (d < minDiff) { minDiff = d; best = s; }
  }
  return best.ratio;
}

/** 读本地 File 的 video dimensions, round 到标准 AR; 失败返回空串 */
function probeVideoAR(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    const cleanup = () => { URL.revokeObjectURL(url); };
    v.onloadedmetadata = () => {
      const ar = roundToStandardAR(v.videoWidth, v.videoHeight);
      cleanup();
      resolve(ar);
    };
    v.onerror = () => { cleanup(); resolve(''); };
    // 保险：8s 超时兜底（大多数 browser 读 metadata 在 1s 内完成）
    setTimeout(() => { cleanup(); resolve(''); }, 8000);
    v.src = url;
  });
}

/** 读本地 File 的 image dimensions, round 到标准 AR; 失败返回空串 */
function probeImageAR(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const cleanup = () => { URL.revokeObjectURL(url); };
    img.onload = () => {
      const ar = roundToStandardAR(img.naturalWidth, img.naturalHeight);
      cleanup();
      resolve(ar);
    };
    img.onerror = () => { cleanup(); resolve(''); };
    setTimeout(() => { cleanup(); resolve(''); }, 8000);
    img.src = url;
  });
}

/* formData 初值 — v2 字段为主，legacy 兼容保留
 * 2026-04-23：前端已停止消费 legacy `type` 列；canonical 分类 = media_kind + tags。
 * DB NOT NULL 占位由 adminService.typeColumnPlaceholder 自动写入，Step 2 由后端 DROP COLUMN。 */
const EMPTY_FORM = {
  // legacy
  title: '', artist: '', cover: '', video: '', aspect_ratio: '',
  // v2: classification (权威分类 — type 由此派生)
  media_kind: 'Video',
  tags: [],
  // v2: CTA
  cta_label: '',
  cta_url: '',
  cta_target: '_self',
  // v2: pinned
  pinned: false,
  pin_order: '',
  // v2: publish
  published: false,
  published_at: null,
};

/**
 * HelpArticlesView — admin CRUD for the Help Center knowledge base.
 *
 * Lists all help_articles (published + unpublished) grouped by category,
 * sorted by sort_order. Click an article to expand inline editor. New
 * article via "Add article" button. Markdown supported in `body` — the
 * user-facing renderer is the same one used by release-notes (basic).
 *
 * Backend: /api/admin/help/articles (GET/POST/PATCH/DELETE).
 * RLS: only service-role can write (which the worker uses); reads are
 * gated by the public help_articles_read_published policy for the
 * user-facing endpoint, and admin uses service-role for unpublished too.
 */
const HelpArticlesView = () => {
  const { t } = useTranslation('admin');
  const [articles, setArticles] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [editing, setEditing] = React.useState(null);  // article object or 'new'
  const [submitting, setSubmitting] = React.useState(false);
  const pagination = useAdminPagination(articles, 50);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/help/articles'), {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setArticles(d.articles || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); }, []);

  const handleSave = async (form) => {
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const isCreate = !form.id;
      const url = isCreate
        ? '/api/admin/help/articles'
        : `/api/admin/help/articles/${form.id}`;
      const method = isCreate ? 'POST' : 'PATCH';
      const r = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          category: form.category,
          title: form.title,
          body: form.body,
          sort_order: Number(form.sort_order) || 0,
          published: form.published !== false,
        })
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setEditing(null);
      await load();
    } catch (e) {
      alert(t('help.alert.saveFailed', { message: e.message }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(t('help.confirm.delete', { title }))) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl(`/api/admin/help/articles/${id}`), {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      await load();
    } catch (e) {
      alert(t('help.alert.deleteFailed', { message: e.message }));
    }
  };

  // Group by category, preserve sort_order within each
  // §2026-05-15 page over the FLAT list, re-group within the page slice.
  // Means category headers may show fewer items than the total per category —
  // pagination footer states the absolute count for clarity.
  const grouped = React.useMemo(() => {
    const out = {};
    for (const a of pagination.pageItems) {
      if (!out[a.category]) out[a.category] = [];
      out[a.category].push(a);
    }
    return out;
  }, [pagination.pageItems]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-medium text-white mb-1">{t('help.title')}</h3>
          <p className="text-xs text-zinc-500">{t('help.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-900 border border-zinc-800 rounded-md transition-colors flex items-center gap-1.5"
          >
            <ArrowsClockwise size={12} className={loading ? 'animate-spin' : ''} /> {t('common.refresh')}
          </button>
          <button
            onClick={() => setEditing({ category: '', title: '', body: '', sort_order: 0, published: true })}
            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors flex items-center gap-1.5"
          >
            <Plus size={12} weight="bold" /> {t('help.addArticle')}
          </button>
        </div>
      </div>

      {loading && <div className="text-zinc-400 p-6 text-sm">{t('help.loading')}</div>}
      {error && <div className="text-red-400 p-6 text-sm">{t('common.failed')}: {error}</div>}

      {!loading && !error && articles.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
          <Question size={32} className="mx-auto text-zinc-600 mb-3" />
          <p className="text-zinc-400 text-sm">{t('help.empty.title')}</p>
          <p className="text-zinc-600 text-xs mt-1">{t('help.empty.hint')}</p>
        </div>
      )}

      {!loading && !error && Object.keys(grouped).sort().map(category => (
        <div key={category} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="bg-zinc-950 px-4 py-2 border-b border-zinc-800">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">
              {category} <span className="text-zinc-600">({grouped[category].length})</span>
            </span>
          </div>
          <div className="divide-y divide-zinc-800">
            {grouped[category].map(article => (
              <div key={article.id} className="px-4 py-3 hover:bg-zinc-800/30 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-medium text-white truncate">{article.title}</span>
                    {!article.published && (
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-zinc-500 bg-zinc-800 border border-zinc-700 px-1.5 py-0.5 rounded">
                        {t('help.hidden')}
                      </span>
                    )}
                    <span className="text-[10px] text-zinc-600 tabular-nums">#{article.sort_order}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 line-clamp-2 leading-relaxed">{article.body}</p>
                  <p className="text-[10px] text-zinc-600 mt-1">
                    {t('help.updated', { when: article.updated_at ? new Date(article.updated_at).toLocaleString() : '—' })}
                  </p>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => setEditing(article)}
                    className="px-2 py-1 text-[10px] font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded transition-colors flex items-center gap-1"
                    title={t('common.edit')}
                  >
                    <PencilSimple size={10} /> {t('common.edit')}
                  </button>
                  <button
                    onClick={() => handleDelete(article.id, article.title)}
                    className="px-2 py-1 text-[10px] font-medium text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded transition-colors flex items-center gap-1"
                    title={t('help.deleteHardTitle')}
                  >
                    <Trash size={10} /> {t('common.delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {articles.length > 50 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <AdminPagination
            page={pagination.page}
            perPage={pagination.perPage}
            total={pagination.total}
            onChange={pagination.setPage}
            label={t('help.paginationLabel')}
          />
        </div>
      )}

      {/* Edit / Create modal */}
      {editing && (
        <HelpArticleEditor
          initial={editing}
          submitting={submitting}
          onCancel={() => setEditing(null)}
          onSave={handleSave}
        />
      )}
    </div>
  );
};

/* HelpArticleEditor — modal form. */
const HelpArticleEditor = ({ initial, submitting, onCancel, onSave }) => {
  const { t } = useTranslation('admin');
  const [form, setForm] = React.useState({
    id: initial.id,
    category: initial.category || '',
    title: initial.title || '',
    body: initial.body || '',
    sort_order: initial.sort_order ?? 0,
    published: initial.published !== false,
  });

  const update = (patch) => setForm(prev => ({ ...prev, ...patch }));

  const submit = (e) => {
    e.preventDefault();
    if (!form.category.trim() || !form.title.trim() || !form.body.trim()) {
      alert(t('help.editor.requiredAlert'));
      return;
    }
    onSave(form);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={() => !submitting && onCancel()}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden flex flex-col mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between flex-shrink-0">
          <h3 className="text-sm font-medium text-white">
            {form.id ? t('help.editor.editTitle') : t('help.editor.newTitle')}
          </h3>
          <button onClick={onCancel} className="p-1.5 text-zinc-500 hover:text-white rounded">
            <X size={14} weight="bold" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4 flex-1 overflow-y-auto">
          {/* Category + Sort order side by side */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('help.editor.category')}</label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => update({ category: e.target.value })}
                placeholder={t('help.editor.categoryPlaceholder')}
                disabled={submitting}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50"
              />
              <p className="text-[10px] text-zinc-600 mt-1">{t('help.editor.categoryHint')}</p>
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('help.editor.sortOrder')}</label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) => update({ sort_order: e.target.value })}
                disabled={submitting}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm focus:outline-none focus:border-blue-600 tabular-nums"
              />
              <p className="text-[10px] text-zinc-600 mt-1">{t('help.editor.sortOrderHint')}</p>
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('help.editor.titleLabel')}</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder={t('help.editor.titlePlaceholder')}
              disabled={submitting}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50"
            />
          </div>

          {/* Body */}
          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">
              {t('help.editor.body')} <span className="text-zinc-600">{t('help.editor.bodyHint')}</span>
            </label>
            <textarea
              value={form.body}
              onChange={(e) => update({ body: e.target.value })}
              placeholder={t('help.editor.bodyPlaceholder')}
              disabled={submitting}
              rows={14}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50 font-mono leading-relaxed"
            />
          </div>

          {/* Published toggle */}
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(e) => update({ published: e.target.checked })}
                disabled={submitting}
                className="accent-blue-600"
              />
              <span className="text-sm text-white flex items-center gap-1.5">
                {form.published
                  ? <><Eye size={14} className="text-emerald-400" /> {t('help.editor.publishedLabel')}</>
                  : <><EyeSlash size={14} className="text-zinc-500" /> {t('help.editor.hiddenLabel')}</>
                }
              </span>
            </label>
          </div>
        </form>

        <div className="px-5 py-3 border-t border-zinc-800 flex items-center justify-end gap-2 flex-shrink-0">
          <button
            onClick={onCancel}
            disabled={submitting}
            className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-950 border border-zinc-800 rounded-md disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={submit}
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md disabled:opacity-50 flex items-center gap-1.5"
          >
            {submitting
              ? <><ArrowsClockwise size={12} className="animate-spin" /> {t('help.editor.saving')}</>
              : <><Check size={12} weight="bold" /> {form.id ? t('help.editor.update') : t('help.editor.create')}</>
            }
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * LegalDocsView — Terms & Legal document library CRUD (legal_docs table).
 * The lawyer-provided doc set (21 docs × en/zh) shown to users in
 * Settings → Support → Terms & Legal, /legal/:slug and <LegalDocModal>.
 * Rendered in ?tab=help below HelpArticlesView. en/zh variants of a
 * document share a slug — frontend pairs them by it, so keep slugs in
 * sync when editing. Initial content seeded by scripts/seed-legal-docs.mjs
 * (⚠️ re-running the seed overwrites admin edits for seeded slugs).
 */
const LegalDocsView = () => {
  const { t } = useTranslation('admin');
  const [docs, setDocs] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [editing, setEditing] = React.useState(null);  // doc object or 'new'
  const [submitting, setSubmitting] = React.useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/legal/docs'), {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setDocs(d.docs || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); }, []);

  const handleSave = async (form) => {
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const isCreate = !form.id;
      const url = isCreate ? '/api/admin/legal/docs' : `/api/admin/legal/docs/${form.id}`;
      const r = await fetch(url, {
        method: isCreate ? 'POST' : 'PATCH',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          slug: form.slug,
          lang: form.lang,
          doc_no: Number(form.doc_no) || 0,
          title: form.title,
          body: form.body,
          published: form.published !== false,
        })
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setEditing(null);
      await load();
    } catch (e) {
      alert(t('legal.alert.saveFailed', { message: e.message }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(t('legal.confirm.delete', { title }))) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl(`/api/admin/legal/docs/${id}`), {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      await load();
    } catch (e) {
      alert(t('legal.alert.deleteFailed', { message: e.message }));
    }
  };

  // Group en+zh rows of the same slug, ordered by doc_no.
  const groups = React.useMemo(() => {
    const bySlug = new Map();
    for (const d of docs) {
      if (!bySlug.has(d.slug)) bySlug.set(d.slug, { slug: d.slug, doc_no: d.doc_no, rows: [] });
      bySlug.get(d.slug).rows.push(d);
    }
    for (const g of bySlug.values()) g.rows.sort((a, b) => a.lang.localeCompare(b.lang)); // en before zh
    return [...bySlug.values()].sort((a, b) => a.doc_no - b.doc_no || a.slug.localeCompare(b.slug));
  }, [docs]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-medium text-white mb-1">{t('legal.title')}</h3>
          <p className="text-xs text-zinc-500">
            {t('legal.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-900 border border-zinc-800 rounded-md transition-colors flex items-center gap-1.5"
          >
            <ArrowsClockwise size={12} className={loading ? 'animate-spin' : ''} /> {t('common.refresh')}
          </button>
          <button
            onClick={() => setEditing({ slug: '', lang: 'en', doc_no: 0, title: '', body: '', published: true })}
            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors flex items-center gap-1.5"
          >
            <Plus size={12} weight="bold" /> {t('legal.addDocument')}
          </button>
        </div>
      </div>

      {loading && <div className="text-zinc-400 p-6 text-sm">{t('legal.loading')}</div>}
      {error && <div className="text-red-400 p-6 text-sm">{t('common.failed')}: {error}</div>}

      {!loading && !error && docs.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
          <FileText size={32} className="mx-auto text-zinc-600 mb-3" />
          <p className="text-zinc-400 text-sm">{t('legal.empty.title')}</p>
          <p className="text-zinc-600 text-xs mt-1">{t('legal.empty.hint')}</p>
        </div>
      )}

      {!loading && !error && groups.map(group => (
        <div key={group.slug} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="bg-zinc-950 px-4 py-2 border-b border-zinc-800 flex items-center gap-2">
            <span className="text-[10px] text-zinc-600 tabular-nums font-mono">{String(group.doc_no).padStart(2, '0')}</span>
            <span className="text-[11px] tracking-wider font-semibold text-zinc-400">{group.slug}</span>
            <a
              href={`/legal/${group.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              title={t('legal.viewAsUser')}
              className="text-zinc-600 hover:text-zinc-300 transition-colors"
            >
              <ArrowSquareOut size={11} />
            </a>
          </div>
          <div className="divide-y divide-zinc-800">
            {group.rows.map(doc => (
              <div key={doc.id} className="px-4 py-3 hover:bg-zinc-800/30 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={`text-[9px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded border ${
                      doc.lang === 'en'
                        ? 'text-sky-400 bg-sky-500/10 border-sky-500/20'
                        : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                    }`}>
                      {doc.lang}
                    </span>
                    <span className="text-sm font-medium text-white truncate">{doc.title}</span>
                    {!doc.published && (
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-zinc-500 bg-zinc-800 border border-zinc-700 px-1.5 py-0.5 rounded">
                        {t('legal.hidden')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 line-clamp-1 leading-relaxed">{doc.body}</p>
                  <p className="text-[10px] text-zinc-600 mt-1">
                    {t('legal.charsUpdated', { chars: (doc.body || '').length.toLocaleString(), when: doc.updated_at ? new Date(doc.updated_at).toLocaleString() : '—' })}
                  </p>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => setEditing(doc)}
                    className="px-2 py-1 text-[10px] font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded transition-colors flex items-center gap-1"
                    title={t('common.edit')}
                  >
                    <PencilSimple size={10} /> {t('common.edit')}
                  </button>
                  <button
                    onClick={() => handleDelete(doc.id, doc.title)}
                    className="px-2 py-1 text-[10px] font-medium text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded transition-colors flex items-center gap-1"
                    title={t('legal.deleteHardTitle')}
                  >
                    <Trash size={10} /> {t('common.delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {editing && (
        <LegalDocEditor
          initial={editing}
          submitting={submitting}
          onCancel={() => setEditing(null)}
          onSave={handleSave}
        />
      )}
    </div>
  );
};

/* LegalDocEditor — modal form for one legal_docs row. */
const LegalDocEditor = ({ initial, submitting, onCancel, onSave }) => {
  const { t } = useTranslation('admin');
  const [form, setForm] = React.useState({
    id: initial.id,
    slug: initial.slug || '',
    lang: initial.lang || 'en',
    doc_no: initial.doc_no ?? 0,
    title: initial.title || '',
    body: initial.body || '',
    published: initial.published !== false,
  });

  const update = (patch) => setForm(prev => ({ ...prev, ...patch }));

  const submit = (e) => {
    e.preventDefault();
    if (!/^[a-z0-9-]+$/.test(form.slug.trim())) {
      alert(t('legal.editor.slugAlert'));
      return;
    }
    if (!form.title.trim() || !form.body.trim()) {
      alert(t('legal.editor.titleBodyAlert'));
      return;
    }
    onSave(form);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={() => !submitting && onCancel()}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden flex flex-col mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between flex-shrink-0">
          <h3 className="text-sm font-medium text-white">
            {form.id ? t('legal.editor.editTitle') : t('legal.editor.newTitle')}
          </h3>
          <button onClick={onCancel} className="p-1.5 text-zinc-500 hover:text-white rounded">
            <X size={14} weight="bold" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4 flex-1 overflow-y-auto">
          <div className="grid grid-cols-4 gap-3">
            <div className="col-span-2">
              <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('legal.editor.slug')}</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => update({ slug: e.target.value })}
                placeholder={t('legal.editor.slugPlaceholder')}
                disabled={submitting}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50 font-mono"
              />
              <p className="text-[10px] text-zinc-600 mt-1">{t('legal.editor.slugHint')}</p>
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('legal.editor.language')}</label>
              <select
                value={form.lang}
                onChange={(e) => update({ lang: e.target.value })}
                disabled={submitting}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm focus:outline-none focus:border-blue-600 disabled:opacity-50"
              >
                <option value="en">English</option>
                <option value="zh">中文</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('legal.editor.docNo')}</label>
              <input
                type="number"
                value={form.doc_no}
                onChange={(e) => update({ doc_no: e.target.value })}
                disabled={submitting}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm focus:outline-none focus:border-blue-600 tabular-nums"
              />
              <p className="text-[10px] text-zinc-600 mt-1">{t('legal.editor.docNoHint')}</p>
            </div>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">{t('legal.editor.titleLabel')}</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder={t('legal.editor.titlePlaceholder')}
              disabled={submitting}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50"
            />
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">
              {t('legal.editor.body')} <span className="text-zinc-600">{t('legal.editor.bodyHint')}</span>
            </label>
            <textarea
              value={form.body}
              onChange={(e) => update({ body: e.target.value })}
              disabled={submitting}
              rows={18}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50 font-mono leading-relaxed"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(e) => update({ published: e.target.checked })}
                disabled={submitting}
                className="accent-blue-600"
              />
              <span className="text-sm text-white flex items-center gap-1.5">
                {form.published
                  ? <><Eye size={14} className="text-emerald-400" /> {t('legal.editor.publishedLabel')}</>
                  : <><EyeSlash size={14} className="text-zinc-500" /> {t('legal.editor.hiddenLabel')}</>
                }
              </span>
            </label>
          </div>
        </form>

        <div className="px-5 py-3 border-t border-zinc-800 flex items-center justify-end gap-2 flex-shrink-0">
          <button
            onClick={onCancel}
            disabled={submitting}
            className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-950 border border-zinc-800 rounded-md disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={submit}
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md disabled:opacity-50 flex items-center gap-1.5"
          >
            {submitting
              ? <><ArrowsClockwise size={12} className="animate-spin" /> {t('legal.editor.saving')}</>
              : <><Check size={12} weight="bold" /> {form.id ? t('legal.editor.update') : t('legal.editor.create')}</>
            }
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * DevLogView — daily team activity log. Project policy says every
 * non-trivial day gets an entry. See docs/governance/DEV-LOG-POLICY.md.
 *
 * Cross-author visible — gives Leon (and any future contractors) a
 * single place to see what changed without git log + grep through
 * commits.
 *
 * Backend: /api/admin/dev-log (admin-only, service-role bypasses RLS).
 */
const DEV_LOG_TAG_STYLES = {
  release:       'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  feature:       'bg-blue-500/15 text-blue-300 border-blue-500/30',
  fix:           'bg-amber-500/15 text-amber-300 border-amber-500/30',
  refactor:      'bg-violet-500/15 text-violet-300 border-violet-500/30',
  devops:        'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  ops:           'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  ux:            'bg-pink-500/15 text-pink-300 border-pink-500/30',
  pricing:       'bg-orange-500/15 text-orange-300 border-orange-500/30',
  compliance:    'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  investigation: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
};
const tagStyle = (t) => DEV_LOG_TAG_STYLES[t] || 'bg-zinc-700/30 text-zinc-300 border-zinc-700';

/* Reuse the same markdown component map as user-facing Help Center but
 * darker theme since admin runs on dark zinc. Kept inline because it's
 * tiny and only used here. */
const DEV_LOG_MD_COMPONENTS = {
  p:      (p) => <p className="text-sm text-zinc-300 leading-relaxed mb-2" {...p} />,
  ul:     (p) => <ul className="list-disc pl-5 text-sm text-zinc-300 leading-relaxed mb-2 space-y-0.5" {...p} />,
  ol:     (p) => <ol className="list-decimal pl-5 text-sm text-zinc-300 leading-relaxed mb-2 space-y-0.5" {...p} />,
  li:     (p) => <li className="leading-relaxed" {...p} />,
  strong: (p) => <strong className="font-semibold text-white" {...p} />,
  em:     (p) => <em className="italic" {...p} />,
  h1:     (p) => <h3 className="text-base font-semibold text-white mt-3 mb-2" {...p} />,
  h2:     (p) => <h4 className="text-sm font-semibold text-white mt-3 mb-1.5" {...p} />,
  h3:     (p) => <h5 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider mt-3 mb-1" {...p} />,
  a:      (p) => <a className="text-blue-400 hover:underline" target="_blank" rel="noopener noreferrer" {...p} />,
  code:   ({ inline, ...p }) => inline
            ? <code className="px-1 py-0.5 rounded bg-zinc-800 text-zinc-200 font-mono text-[11px]" {...p} />
            : <code className="block p-3 rounded bg-zinc-950 text-zinc-200 font-mono text-[11px] overflow-x-auto" {...p} />,
  blockquote: (p) => <blockquote className="border-l-2 border-zinc-700 pl-3 text-sm text-zinc-400 italic mb-2" {...p} />,
};

const DevLogView = () => {
  const [entries, setEntries] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [editing, setEditing] = React.useState(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [tagFilter, setTagFilter] = React.useState('all');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/dev-log'), {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setEntries(d.entries || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); }, []);

  const handleSave = async (form) => {
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const isCreate = !form.id;
      const url = isCreate ? '/api/admin/dev-log' : `/api/admin/dev-log/${form.id}`;
      const method = isCreate ? 'POST' : 'PATCH';
      const r = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entry_date: form.entry_date,
          title: form.title,
          body: form.body,
          authors: form.authors.split(',').map(s => s.trim()).filter(Boolean),
          tags:    form.tags.split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
        })
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setEditing(null);
      await load();
    } catch (e) {
      alert(`Save failed: ${e.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (entry) => {
    if (!window.confirm(`Delete dev log entry "${entry.title}" (${entry.entry_date})?\n\nThis is a hard delete — no undo.`)) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl(`/api/admin/dev-log/${entry.id}`), {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      await load();
    } catch (e) {
      alert(`Delete failed: ${e.message}`);
    }
  };

  const allTags = React.useMemo(() => {
    const s = new Set();
    entries.forEach(e => (e.tags || []).forEach(t => s.add(t)));
    return ['all', ...Array.from(s).sort()];
  }, [entries]);

  const filteredEntries = React.useMemo(() => {
    if (tagFilter === 'all') return entries;
    return entries.filter(e => (e.tags || []).includes(tagFilter));
  }, [entries, tagFilter]);
  const pagination = useAdminPagination(filteredEntries, 50);

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h3 className="text-lg font-medium text-white mb-1">Dev log</h3>
          <p className="text-xs text-zinc-500 leading-relaxed max-w-xl">
            Daily team activity log. Project policy: an entry on every non-trivial day —
            see <code className="font-mono px-1 py-0.5 bg-zinc-800 rounded text-zinc-300">docs/governance/DEV-LOG-POLICY.md</code>.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={load}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-900 border border-zinc-800 rounded-md transition-colors flex items-center gap-1.5"
          >
            <ArrowsClockwise size={12} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            onClick={() => setEditing({
              entry_date: todayIso,
              title: '',
              body: '',
              authors: 'fei',  // sensible default
              tags: '',
            })}
            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors flex items-center gap-1.5"
          >
            <Plus size={12} weight="bold" /> New entry
          </button>
        </div>
      </div>

      {/* Tag filter */}
      {allTags.length > 1 && (
        <div className="flex items-center gap-1 flex-wrap bg-zinc-950 border border-zinc-900 rounded-xl p-2">
          <Tag size={11} className="text-zinc-500 ml-1" />
          {allTags.map(t => (
            <button
              key={t}
              onClick={() => setTagFilter(t)}
              className={`px-2 py-0.5 text-[10px] uppercase tracking-wider font-semibold rounded transition-colors ${
                tagFilter === t
                  ? 'bg-blue-600 text-white'
                  : `border ${t === 'all' ? 'border-zinc-700 text-zinc-400 hover:text-white' : tagStyle(t)} hover:opacity-80`
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {loading && <div className="text-zinc-400 p-6 text-sm">Loading entries…</div>}
      {error && <div className="text-red-400 p-6 text-sm">Failed: {error}</div>}

      {!loading && !error && filteredEntries.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
          <FileText size={32} className="mx-auto text-zinc-600 mb-3" />
          <p className="text-zinc-400 text-sm">
            {entries.length === 0 ? 'No entries yet.' : 'No entries match this tag.'}
          </p>
        </div>
      )}

      {!loading && !error && pagination.pageItems.map(entry => (
        <article
          key={entry.id}
          className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden"
        >
          {/* Per-entry header */}
          <header className="px-5 py-3 border-b border-zinc-800 bg-zinc-950/50 flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-baseline gap-3 mb-1">
                <time className="text-xs font-mono text-zinc-500 tracking-wider tabular-nums">
                  {entry.entry_date}
                </time>
                {entry.authors?.length > 0 && (
                  <span className="text-[10px] text-zinc-600">
                    by {entry.authors.join(' · ')}
                  </span>
                )}
              </div>
              <h4 className="text-sm font-semibold text-white">{entry.title}</h4>
              {entry.tags?.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {entry.tags.map(t => (
                    <span
                      key={t}
                      className={`px-1.5 py-0.5 text-[9px] uppercase tracking-wider font-semibold border rounded ${tagStyle(t)}`}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex gap-1 flex-shrink-0">
              <button
                onClick={() => setEditing({
                  id: entry.id,
                  entry_date: entry.entry_date,
                  title: entry.title,
                  body: entry.body,
                  authors: (entry.authors || []).join(', '),
                  tags:    (entry.tags || []).join(', '),
                })}
                className="px-2 py-1 text-[10px] font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded transition-colors flex items-center gap-1"
                title="Edit"
              >
                <PencilSimple size={10} /> Edit
              </button>
              <button
                onClick={() => handleDelete(entry)}
                className="px-2 py-1 text-[10px] font-medium text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded transition-colors flex items-center gap-1"
                title="Delete"
              >
                <Trash size={10} /> Delete
              </button>
            </div>
          </header>

          {/* Body — markdown */}
          <div className="px-5 py-4">
            <ReactMarkdown components={DEV_LOG_MD_COMPONENTS}>
              {entry.body}
            </ReactMarkdown>
          </div>
        </article>
      ))}

      {filteredEntries.length > 50 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <AdminPagination
            page={pagination.page}
            perPage={pagination.perPage}
            total={pagination.total}
            onChange={pagination.setPage}
            label="dev log entries"
          />
        </div>
      )}

      {/* Editor modal */}
      {editing && (
        <DevLogEditor
          initial={editing}
          submitting={submitting}
          onCancel={() => setEditing(null)}
          onSave={handleSave}
        />
      )}
    </div>
  );
};

/* DevLogEditor — modal form for create/edit. */
const DevLogEditor = ({ initial, submitting, onCancel, onSave }) => {
  const [form, setForm] = React.useState(initial);
  const update = (patch) => setForm(prev => ({ ...prev, ...patch }));

  const submit = (e) => {
    e.preventDefault();
    if (!form.entry_date || !form.title.trim() || !form.body.trim()) {
      alert('Date, title and body are all required.');
      return;
    }
    onSave(form);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={() => !submitting && onCancel()}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden flex flex-col mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between flex-shrink-0">
          <h3 className="text-sm font-medium text-white">
            {form.id ? 'Edit dev log entry' : 'New dev log entry'}
          </h3>
          <button onClick={onCancel} className="p-1.5 text-zinc-500 hover:text-white rounded">
            <X size={14} weight="bold" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4 flex-1 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">Date</label>
              <input
                type="date"
                value={form.entry_date}
                onChange={(e) => update({ entry_date: e.target.value })}
                disabled={submitting}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm focus:outline-none focus:border-blue-600 disabled:opacity-50"
              />
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">Authors</label>
              <input
                type="text"
                value={form.authors}
                onChange={(e) => update({ authors: e.target.value })}
                placeholder="fei, Leon, Claude"
                disabled={submitting}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600"
              />
              <p className="text-[10px] text-zinc-600 mt-1">Comma-separated handles.</p>
            </div>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder="e.g. 'v1.1.2 released + upload triage'"
              disabled={submitting}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">
              Body <span className="text-zinc-600">(markdown — supports headings, lists, code, links)</span>
            </label>
            <textarea
              value={form.body}
              onChange={(e) => update({ body: e.target.value })}
              placeholder={`### Released v1.1.x\n\n- Item 1\n- Item 2\n\n### Bug fixes\n\n- ...\n\nCommits: abc1234 def5678`}
              disabled={submitting}
              rows={16}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 font-mono leading-relaxed"
            />
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1 block">Tags</label>
            <input
              type="text"
              value={form.tags}
              onChange={(e) => update({ tags: e.target.value })}
              placeholder="release, feature, fix, devops, ops, ux, pricing, compliance, investigation"
              disabled={submitting}
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 font-mono text-xs"
            />
            <p className="text-[10px] text-zinc-600 mt-1">
              Comma-separated. Conventional tags: release · feature · fix · refactor · devops · ops · ux · pricing · compliance · investigation
            </p>
          </div>
        </form>

        <div className="px-5 py-3 border-t border-zinc-800 flex items-center justify-end gap-2 flex-shrink-0">
          <button onClick={onCancel} disabled={submitting}
            className="px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-950 border border-zinc-800 rounded-md disabled:opacity-50">
            Cancel
          </button>
          <button onClick={submit} disabled={submitting}
            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md disabled:opacity-50 flex items-center gap-1.5">
            {submitting
              ? <><ArrowsClockwise size={12} className="animate-spin" /> Saving…</>
              : <><Check size={12} weight="bold" /> {form.id ? 'Update' : 'Create'}</>
            }
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * TeamChatView — admin team chat with Claude as a participant.
 *
 * Polls /api/admin/team-chat/messages every 5s for new entries; humans
 * type into the input and posts go through /api/admin/team-chat/send,
 * which synchronously invokes Anthropic if @claude is mentioned (or no
 * one is mentioned, defaulting to a Claude response).
 *
 * Cost cap: 100 Claude invocations/user/day, enforced server-side.
 *
 * See docs/governance/DECISION-OWNERSHIP.md for what Claude can decide vs escalate.
 */
const TeamChatView = () => {
  const [messages, setMessages] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [input, setInput] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [meId, setMeId] = React.useState(null);
  const [statusFilter, setStatusFilter] = React.useState('all');  // all | open | in_progress | done | wont_do
  const [hideRead, setHideRead] = React.useState(false);
  const scrollEndRef = React.useRef(null);
  const lastFetchAtRef = React.useRef(null);
  const markReadInFlightRef = React.useRef(new Set()); // dedupe in-flight POSTs

  // Initial load + me id
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('Not signed in');
        if (!cancelled) setMeId(session.user.id);
        const r = await fetch(apiUrl('/api/admin/team-chat/messages?limit=200'), {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        });
        const d = await r.json();
        if (!cancelled) {
          if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
          setMessages(d.messages || []);
          lastFetchAtRef.current = new Date().toISOString();
        }
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Poll every 5s for new messages
  React.useEffect(() => {
    const id = setInterval(async () => {
      if (sending) return;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const since = lastFetchAtRef.current;
        const url = since
          ? `/api/admin/team-chat/messages?since=${encodeURIComponent(since)}`
          : '/api/admin/team-chat/messages?limit=200';
        const r = await fetch(url, {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        });
        const d = await r.json();
        if (r.ok && d.success && Array.isArray(d.messages) && d.messages.length > 0) {
          setMessages(prev => {
            // De-dup by id
            const seen = new Set(prev.map(m => m.id));
            const fresh = d.messages.filter(m => !seen.has(m.id));
            return fresh.length > 0 ? [...prev, ...fresh] : prev;
          });
          lastFetchAtRef.current = new Date().toISOString();
        }
      } catch (e) { /* silent poll error */ }
    }, 5000);
    return () => clearInterval(id);
  }, [sending]);

  // Auto-scroll to bottom when new messages arrive
  React.useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/team-chat/send'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ body: text }),
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setMessages(prev => {
        const seen = new Set(prev.map(m => m.id));
        const fresh = (d.messages || []).filter(m => !seen.has(m.id));
        return fresh.length > 0 ? [...prev, ...fresh] : prev;
      });
      lastFetchAtRef.current = new Date().toISOString();
      setInput('');
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    // Enter to send, Shift+Enter for newline
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  // ─── Status & read management ─────────────────────────────────────
  // Set status of one message (optimistic + server confirm). On error
  // we revert by reloading the row from the server response.
  const handleSetStatus = React.useCallback(async (messageId, status) => {
    // Optimistic update
    setMessages(prev => prev.map(m =>
      m.id === messageId
        ? { ...m, status, status_updated_at: new Date().toISOString(), status_updated_by: meId }
        : m
    ));
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/team-chat/set-status'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message_id: messageId, status }),
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      // Patch with authoritative server values
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, ...d.message } : m));
    } catch (e) {
      alert('Status update failed: ' + e.message);
      // Pessimistic reload to undo the optimistic update
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const rr = await fetch(apiUrl('/api/admin/team-chat/messages?limit=200'), {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        });
        const dd = await rr.json();
        if (rr.ok && dd.success) setMessages(dd.messages || []);
      } catch { /* swallow */ }
    }
  }, [meId]);

  // Auto-mark messages as read when they're visible (i.e. mounted in the
  // list). Batched: collect unread ids and POST once after render. Tracked
  // via a ref so re-renders don't fire duplicate requests for the same ids.
  React.useEffect(() => {
    if (!meId || messages.length === 0) return;
    const unreadIds = messages
      .filter(m => m.author_id !== meId)                  // own messages don't need "read" marker
      .filter(m => m.author_kind !== 'system')            // system notices don't track read
      .filter(m => !(m.read_by || {})[meId])
      .filter(m => !markReadInFlightRef.current.has(m.id))
      .map(m => m.id);
    if (unreadIds.length === 0) return;

    unreadIds.forEach(id => markReadInFlightRef.current.add(id));

    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const r = await fetch(apiUrl('/api/admin/team-chat/mark-read'), {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ message_ids: unreadIds }),
        });
        if (r.ok) {
          // Optimistically stamp read_by locally (server side already did)
          const now = new Date().toISOString();
          setMessages(prev => prev.map(m =>
            unreadIds.includes(m.id)
              ? { ...m, read_by: { ...(m.read_by || {}), [meId]: now } }
              : m
          ));
        }
      } catch (e) {
        // Silent: read tracking isn't critical, and we'll retry on next
        // poll cycle when the dedupe ref clears
        unreadIds.forEach(id => markReadInFlightRef.current.delete(id));
      }
    })();
  }, [messages, meId]);

  // Manual "Mark all read" — clears every unread for current user
  const handleMarkAllRead = async () => {
    const unread = messages
      .filter(m => m.author_id !== meId)
      .filter(m => m.author_kind !== 'system')
      .filter(m => !(m.read_by || {})[meId])
      .map(m => m.id);
    if (unread.length === 0) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/team-chat/mark-read'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message_ids: unread }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const now = new Date().toISOString();
      setMessages(prev => prev.map(m =>
        unread.includes(m.id) ? { ...m, read_by: { ...(m.read_by || {}), [meId]: now } } : m
      ));
    } catch (e) {
      alert('Mark-all-read failed: ' + e.message);
    }
  };

  // Apply filters for display
  const visibleMessages = React.useMemo(() => {
    return messages.filter(m => {
      if (statusFilter !== 'all' && m.author_kind !== 'system' && (m.status || 'open') !== statusFilter) return false;
      if (hideRead && m.author_id !== meId && m.author_kind !== 'system' && (m.read_by || {})[meId]) return false;
      return true;
    });
  }, [messages, statusFilter, hideRead, meId]);

  const unreadCount = React.useMemo(() => {
    return messages.filter(m =>
      m.author_id !== meId &&
      m.author_kind !== 'system' &&
      !(m.read_by || {})[meId]
    ).length;
  }, [messages, meId]);

  const openCount = React.useMemo(() => {
    return messages.filter(m =>
      m.author_kind !== 'system' && (m.status || 'open') === 'open'
    ).length;
  }, [messages]);

  return (
    <div className="flex flex-col" style={{ height: 'calc(100vh - 220px)' }}>
      {/* Header */}
      <div className="flex items-start justify-between mb-3 flex-shrink-0 gap-3 flex-wrap">
        <div>
          <h3 className="text-lg font-medium text-white mb-1 flex items-center gap-2">
            <ChatCircleDots size={20} weight="fill" className="text-blue-400" />
            Team Chat
            {unreadCount > 0 && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/40">
                📥 {unreadCount} new
              </span>
            )}
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
              🟢 {openCount} open
            </span>
          </h3>
          <p className="text-xs text-zinc-500 leading-relaxed">
            实时聊天频道，<code className="font-mono px-1 py-0.5 bg-zinc-800 rounded text-zinc-300">@claude</code> 触发 AI 回复。
            点 status 胶囊切换状态 (open / WIP / done / won't)。
          </p>
        </div>

        {/* Filter + bulk-action toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'all',         label: 'All' },
            { id: 'open',        label: '🟢 Open' },
            { id: 'in_progress', label: '🟡 WIP' },
            { id: 'done',        label: '✅ Done' },
            { id: 'wont_do',     label: "⚪ Won't" },
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-2 py-1 text-[10px] font-medium rounded transition-colors ${
                statusFilter === f.id ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
          <label className="text-[10px] text-zinc-400 flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={hideRead} onChange={(e) => setHideRead(e.target.checked)} className="accent-blue-600" />
            Hide read
          </label>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="px-2 py-1 text-[10px] font-medium bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-600/40 rounded"
            >
              Mark all read
            </button>
          )}
        </div>
      </div>

      {/* Messages scroll area */}
      <div className="flex-1 overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
        {loading && (
          <div className="text-zinc-500 text-sm text-center py-8 flex items-center justify-center gap-2">
            <ArrowsClockwise size={14} className="animate-spin" /> Loading…
          </div>
        )}
        {error && (
          <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/30 rounded p-3">
            {error}
          </div>
        )}
        {!loading && messages.length === 0 && !error && (
          <div className="text-zinc-500 text-sm text-center py-8">No messages yet — start the conversation 👇</div>
        )}
        {!loading && messages.length > 0 && visibleMessages.length === 0 && (
          <div className="text-zinc-500 text-sm text-center py-8">
            No messages match the current filter.
            {statusFilter !== 'all' && <> Try <button className="text-blue-400 hover:underline" onClick={() => setStatusFilter('all')}>show all</button>.</>}
          </div>
        )}
        {visibleMessages.map(m => (
          <ChatMessageRow
            key={m.id}
            message={m}
            isMe={m.author_id === meId}
            meId={meId}
            onSetStatus={handleSetStatus}
          />
        ))}
        <div ref={scrollEndRef} />
      </div>

      {/* Input */}
      <div className="flex-shrink-0 mt-3 bg-zinc-900 border border-zinc-800 rounded-xl p-3">
        <div className="flex gap-2 items-end">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message… (@claude to ping AI, Shift+Enter for newline)"
            disabled={sending}
            rows={2}
            className="flex-1 px-3 py-2 bg-zinc-950 border border-zinc-800 text-white rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 disabled:opacity-50 resize-none"
          />
          <button
            onClick={send}
            disabled={sending || !input.trim()}
            className="flex-shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {sending
              ? <><ArrowsClockwise size={14} className="animate-spin" /> Sending…</>
              : <><PaperPlaneTilt size={14} weight="fill" /> Send</>
            }
          </button>
        </div>
        <p className="text-[10px] text-zinc-600 mt-1.5">
          Tip: 不带 @mention 默认 Claude 回复。带 @fei / @leon 而不带 @claude 则只存消息不触发 AI。
        </p>
      </div>
    </div>
  );
};

/* Single chat message row. */
/**
 * Status pill for a team_messages row. Four states cycle on click:
 *   open → in_progress → done → wont_do → open
 * (Hold Shift while clicking to cycle backwards.)
 *
 * Optimistic: we call onSetStatus immediately; parent reverts on error.
 */
const STATUS_CONFIG = {
  open:        { label: 'Open',  glyph: '🟢', cls: 'bg-zinc-700/60 text-zinc-300 border-zinc-600' },
  in_progress: { label: 'WIP',   glyph: '🟡', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  done:        { label: 'Done',  glyph: '✅', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  wont_do:     { label: "Won't", glyph: '⚪', cls: 'bg-zinc-800/60 text-zinc-500 border-zinc-700 line-through' },
};
const STATUS_ORDER = ['open', 'in_progress', 'done', 'wont_do'];

const StatusPill = ({ status, disabled, onChange }) => {
  const cfg = STATUS_CONFIG[status || 'open'];
  const handleClick = (e) => {
    if (disabled || !onChange) return;
    const cur = status || 'open';
    const idx = STATUS_ORDER.indexOf(cur);
    const next = e.shiftKey
      ? STATUS_ORDER[(idx - 1 + STATUS_ORDER.length) % STATUS_ORDER.length]
      : STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
    onChange(next);
  };
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      title={`Click to cycle status (Shift+click to reverse). Current: ${cfg.label}.`}
      className={`text-[10px] font-medium px-1.5 py-0.5 rounded border transition-colors ${cfg.cls} ${disabled ? 'opacity-50' : 'hover:brightness-110 cursor-pointer'}`}
    >
      <span className="mr-1">{cfg.glyph}</span>{cfg.label}
    </button>
  );
};

const ChatMessageRow = ({ message, isMe, meId, onSetStatus }) => {
  const isClaude = message.author_kind === 'claude';
  const isSystem = message.author_kind === 'system';
  const time = new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Status / read indicators (skip for system messages — those are
  // ephemeral notifications, not actionable items).
  const status = message.status || 'open';
  const readBy = message.read_by || {};
  const isUnreadByMe = meId && !readBy[meId];
  const readByOthers = Object.keys(readBy).filter(uid => uid !== meId).length;
  const readByNames = Object.keys(readBy).length;
  const [statusBusy, setStatusBusy] = React.useState(false);

  // §2026-05-31 fei — copy-to-clipboard for each message.
  //   Copies the BODY (markdown source as authored) — not the rendered
  //   HTML — so what you paste into Claude / docs preserves formatting.
  //   Brief "Copied!" flash uses local state with a 1.5s timeout.
  const [copyFlash, setCopyFlash] = React.useState(false);
  const handleCopy = async () => {
    const text = message.body || '';
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback: hidden textarea + execCommand for older / non-HTTPS contexts
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopyFlash(true);
      setTimeout(() => setCopyFlash(false), 1500);
    } catch (e) {
      console.error('[ChatMessageRow] copy failed', e);
      alert('复制失败:' + (e?.message || e));
    }
  };

  const handleStatusChange = async (next) => {
    if (!onSetStatus || statusBusy) return;
    setStatusBusy(true);
    try {
      await onSetStatus(message.id, next);
    } finally {
      setStatusBusy(false);
    }
  };

  if (isSystem) {
    return (
      <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-3 my-3">
        <div className="text-[10px] uppercase tracking-wider text-amber-400 mb-1 flex items-center gap-1">
          <Terminal size={10} /> System · {time}
        </div>
        <div className="text-xs text-zinc-300">
          <ReactMarkdown components={DEV_LOG_MD_COMPONENTS}>{message.body}</ReactMarkdown>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex gap-2.5 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
        isClaude ? 'bg-blue-500/20 text-blue-300' : isMe ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-700 text-zinc-300'
      }`}>
        {isClaude ? <Robot size={16} weight="fill" /> : <Users size={14} />}
      </div>

      {/* Bubble */}
      <div className={`min-w-0 max-w-[80%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
        <div className={`text-[10px] mb-1 ${isMe ? 'text-right justify-end' : 'text-left'} text-zinc-500 flex items-center gap-1.5 ${isMe ? 'flex-row-reverse' : ''}`}>
          <span className={isClaude ? 'text-blue-400 font-medium' : 'text-zinc-300 font-medium'}>
            {message.author_display_name || (isClaude ? 'Claude' : 'unknown')}
          </span>
          <span className="text-zinc-600">· {time}</span>
          {/* Status pill — click to cycle. Skip for own messages? No,
              you might want to mark your own message done after action. */}
          <StatusPill status={status} disabled={statusBusy} onChange={handleStatusChange} />
          {/* §2026-05-31 fei — copy-to-clipboard button. Brief flash
              ("Copied!") confirms success. Copies the markdown source so
              pasting into Claude / Notion / docs preserves formatting. */}
          <button
            type="button"
            onClick={handleCopy}
            title={copyFlash ? '已复制!' : '复制消息内容到剪贴板'}
            className={`text-[10px] font-medium px-1.5 py-0.5 rounded border transition-colors flex items-center gap-1 cursor-pointer ${
              copyFlash
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-zinc-800/60 text-zinc-400 border-zinc-700 hover:text-white hover:border-zinc-600'
            }`}
          >
            {copyFlash ? <Check size={10} weight="bold" /> : <Copy size={10} />}
            {copyFlash ? '已复制' : '复制'}
          </button>
          {/* Unread marker (only for OTHER people's messages — you've
              clearly seen your own). */}
          {!isMe && isUnreadByMe && (
            <span className="text-blue-400 text-[9px]" title="Unread (will auto-mark on view)">📥</span>
          )}
          {/* Read-by indicator: number of distinct readers minus me */}
          {readByNames > 0 && (
            <span
              className="text-zinc-600"
              title={`Read by: ${Object.entries(readBy).map(([uid, t]) => `${uid.slice(0,8)} @ ${new Date(t).toLocaleString()}`).join(', ')}`}
            >
              👁️ {readByNames}
            </span>
          )}
        </div>
        <div className={`px-3.5 py-2.5 rounded-2xl text-sm ${
          isClaude
            ? 'bg-zinc-900 border border-blue-500/20 text-zinc-200 rounded-tl-sm'
            : isMe
              ? 'bg-emerald-600/20 border border-emerald-500/30 text-zinc-100 rounded-tr-sm'
              : 'bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-tl-sm'
        } ${status === 'done' ? 'opacity-60' : ''} ${status === 'wont_do' ? 'opacity-40' : ''}`}>
          <div className="prose prose-sm prose-invert max-w-none">
            <ReactMarkdown components={DEV_LOG_MD_COMPONENTS}>{message.body}</ReactMarkdown>
          </div>
          {/* Tool call audit chip */}
          {message.tool_calls && Array.isArray(message.tool_calls) && message.tool_calls.length > 0 && (
            <div className="mt-2 pt-2 border-t border-zinc-700/50 text-[10px] text-zinc-500 space-y-0.5">
              {message.tool_calls.map((tc, i) => (
                <div key={i} className="flex items-center gap-1.5 font-mono">
                  <Terminal size={9} />
                  <span className="text-zinc-400">{tc.name}</span>
                  {tc.success === false && <span className="text-red-400">(failed)</span>}
                  {tc.row_count != null && <span className="text-zinc-500">→ {tc.row_count} rows</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ConfigView = ({ items, setItems }) => {
  const { t } = useTranslation('admin');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pagination = useAdminPagination(items, 50);

  // Media upload states
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [coverProgress, setCoverProgress] = useState(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);

  const resetForm = () => {
    setEditingId(null);
    setFormData(EMPTY_FORM);
    setShowModal(false);
  };

  const handleAddNew = () => {
    setEditingId(null);
    setFormData(EMPTY_FORM);
    setShowModal(true);
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setFormData({
      // legacy (type 字段不再由 UI 编辑 —— 见 EMPTY_FORM 注释)
      title:  item.title  || '',
      artist: item.artist || '',
      cover:  item.cover  || '',
      video:  item.video  || '',
      aspect_ratio: item.aspect_ratio || '',
      // v2 — pull directly from the DB row (snake_case) with safe defaults
      media_kind:   item.media_kind   || 'Video',
      tags:         Array.isArray(item.tags) ? item.tags : [],
      cta_label:    item.cta_label    || '',
      cta_url:      item.cta_url      || '',
      cta_target:   item.cta_target   || '_self',
      pinned:       item.pinned === true,
      pin_order:    item.pin_order ?? '',
      published:    item.published === true,
      published_at: item.published_at || null,
    });
    setShowModal(true);
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm(t('config.confirm.delete'))) return;
    try {
      const next = await deleteRecommendedContent(id);
      setItems(next);
    } catch(err) {
      alert(t('config.alert.deleteFailed') + ' ' + err.message);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();

    /* ── v2 app-layer validation ──────────────────────────────────────────
     * CTA 两个字段必须同时有或同时无（避免只配了 label 没 URL 的半残状态）。
     * ────────────────────────────────────────────────────────────────── */
    const ctaLabel = (formData.cta_label || '').trim();
    const ctaUrl   = (formData.cta_url   || '').trim();
    if (ctaLabel && !ctaUrl) {
      alert(t('config.alert.ctaLabelNoUrl'));
      return;
    }
    if (!ctaLabel && ctaUrl) {
      alert(t('config.alert.ctaUrlNoLabel'));
      return;
    }

    setIsSubmitting(true);
    try {
      /* ── Normalize payload for DB ───────────────────────────────────────
       * - pin_order: empty string → null; otherwise cast to int
       * - published_at: auto-stamp on the first publish=true transition
       * - tags: ensure array shape (never string)
       * - CTA: only persisted for Video/Image media_kind; zeroed for Live
       *   to prevent stale CTA data leaking when admin changes media_kind
       *   after filling the CTA fieldset.
       * ──────────────────────────────────────────────────────────────── */
      const isCtaAllowed = formData.media_kind === 'Video' || formData.media_kind === 'Image';
      const payload = {
        ...formData,
        cta_label:  isCtaAllowed ? (ctaLabel || null) : null,
        cta_url:    isCtaAllowed ? (ctaUrl   || null) : null,
        cta_target: isCtaAllowed && ctaLabel ? (formData.cta_target || '_self') : null,
        pin_order:  formData.pin_order === '' || formData.pin_order == null
                      ? null
                      : Number(formData.pin_order),
        tags: Array.isArray(formData.tags) ? formData.tags : [],
        published_at: formData.published && !formData.published_at
                       ? new Date().toISOString()
                       : formData.published_at,
        // Hero-slot (pinned && pin_order===1) 强制 AR=16/9 — 与前端 HeroCard 的
        // aspect-video 渲染保持一致，运营误填也会被 normalize 掉。
        aspect_ratio: (formData.pinned && Number(formData.pin_order) === 1)
                        ? '16/9'
                        : (formData.aspect_ratio || null),
      };

      if (editingId) {
        const nextList = await updateRecommendedContent(editingId, payload);
        setItems(nextList);
      } else {
        const nextList = await addRecommendedContent(payload);
        setItems(nextList);
      }
      resetForm();
    } catch (err) {
      alert(t('config.alert.saveFailed') + ' ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsUploadingCover(true);
    setCoverProgress(10);

    /* probe 本地 File 的实际 AR（round 到最近标准值）；仅在 Display AR = Default
     * (aspect_ratio === '') 时填入 formData，不覆盖用户显式选过的值。
     * 与上传并行：probe 走 createObjectURL 不消耗网络。 */
    const probedAR = await probeImageAR(file);

    try {
      const workerDomain = '/api';
      const objectKey = 'cover_' + Date.now().toString(36) + '_' + file.name.replace(/[^a-zA-Z0-9.\-_]/g, '');
      const xhr = new XMLHttpRequest();
      
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) setCoverProgress(10 + Math.round((ev.loaded / ev.total) * 90));
      };

      const publicUrl = await new Promise((resolve, reject) => {
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const res = JSON.parse(xhr.responseText);
            resolve(res.url);
          } else {
            reject(new Error(t('config.upload.uploadFailed')));
          }
        };
        xhr.onerror = () => reject(new Error(t('config.upload.networkError')));
        xhr.open('PUT', `${workerDomain}/upload/${objectKey}`, true);
        xhr.setRequestHeader('Content-Type', file.type || 'image/jpeg');
        xhr.send(file);
      });

      setFormData(prev => ({
        ...prev,
        cover: publicUrl,
        aspect_ratio: prev.aspect_ratio || probedAR,  // 仅 Default 时填实测值
      }));
    } catch(err) {
      alert(t('config.alert.coverUploadFailed') + ' ' + err.message);
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleVideoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsUploadingVideo(true);
    setVideoProgress(10);

    /* 同 handleImageUpload：probe 视频 AR，Default 时填入 aspect_ratio */
    const probedAR = await probeVideoAR(file);

    try {
      /* 2026-04-23 改回 /api/stream/direct_upload（费 634f8365 当初为绕 CF Access
       * Zero Trust 改名到 /upload/stream_ticket，但 _worker.js 没同步加该路由 ——
       * POST 被 R2 catch-all 吞成 0-byte 文件，ticketData.success 永远 undefined，
       * 上传静默失败。现 Zero Trust 已不拦 /api/stream/direct_upload，切回即可。 */
      const workerDomain = '/api';
      const ticketRes = await fetch(`${workerDomain}/stream/direct_upload`, { method: 'POST' });
      const ticketData = await ticketRes.json();
      if (!ticketData.success) throw new Error(t('config.upload.noTicket'));

      const { uploadURL, uid } = ticketData.result;
      setVideoProgress(30);

      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) setVideoProgress(30 + Math.round((ev.loaded / ev.total) * 70));
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
             resolve();
          } else {
             reject(new Error(t('config.upload.uploadFailed')));
          }
        };
        xhr.onerror = () => reject(new Error(t('config.upload.networkError')));
        xhr.open('POST', uploadURL, true);
        const fd = new FormData();
        fd.append('file', file);
        xhr.send(fd);
      });
      
      const hlsUrl = `https://iframe.videodelivery.net/${uid}`;
      setFormData(prev => {
        const newCover = prev.cover ? prev.cover : `https://videodelivery.net/${uid}/thumbnails/thumbnail.jpg?time=0s`;
        return {
          ...prev,
          video: hlsUrl,
          cover: newCover,
          aspect_ratio: prev.aspect_ratio || probedAR,  // 仅 Default 时填实测值
        };
      });
    } catch (err) {
      alert(t('config.alert.videoUploadFailed') + ' ' + err.message);
    } finally {
      setIsUploadingVideo(false);
    }
  };

  return (
    <div className="space-y-4 relative">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-white">{t('config.heading', { count: items.length })}</h3>
        <button
          onClick={handleAddNew}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer z-10 relative"
          style={{pointerEvents: 'auto'}}
        >
          <Plus size={16} />
          {t('config.addNew')}
        </button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {pagination.pageItems.map(item => (
          <div 
            key={item.id} 
            onClick={() => handleEdit(item)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group hover:border-blue-500/50 hover:shadow-lg hover:shadow-blue-500/10 transition-all cursor-pointer"
          >
            <div className="aspect-video bg-zinc-800 relative">
              <img src={item.cover} alt={item.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
              {/* Top-right 双层徽章（admin 独有，homepage 只有单层 tag badge）
               * 顶 = tags[0]（WYSIWYG 与首页一致；为空时渲染 dashed 占位，提醒运营忘打 tag）
               * 下 = media_kind（常驻，backfill 后永远有值，'Video' 是兜底防御）
               * 2026-04-23 — 清除 legacy type 依赖，media_kind 为单一数据源 */}
              <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
                {item.tags?.[0] ? (
                  <span className="px-2 py-1 bg-black/50 backdrop-blur-md rounded text-[10px] font-bold text-white tracking-wider">
                    {item.tags[0]}
                  </span>
                ) : (
                  <span
                    className="px-2 py-1 bg-black/20 backdrop-blur-md rounded text-[10px] font-medium text-amber-300/70 border border-dashed border-amber-300/40 tracking-wide"
                    title={t('config.card.noTagTitle')}
                  >
                    {t('config.card.noTag')}
                  </span>
                )}
                <span className="px-2 py-0.5 bg-black/30 backdrop-blur-md rounded text-[10px] font-medium text-zinc-300 tracking-wide">
                  {item.media_kind || 'Video'}
                </span>
              </div>
            </div>
            <div className="p-4">
              <h4 className="text-white font-medium truncate mb-1">{item.title || t('config.card.untitled')}</h4>
              <p className="text-zinc-400 text-sm truncate">{item.artist || t('config.card.unknownUser')}</p>

              <div className="flex mt-4 pt-4 border-t border-zinc-800 justify-between items-center">
                <span className="text-xs text-zinc-500 truncate w-32">{t('config.card.idLabel')} {item.id}</span>
                <button 
                  onClick={(e) => handleDelete(item.id, e)}
                  className="text-zinc-500 hover:text-red-400 p-1 rounded-md hover:bg-red-500/10 transition-colors"
                >
                  <Trash size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {items.length > 50 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden mt-4">
          <AdminPagination
            page={pagination.page}
            perPage={pagination.perPage}
            total={pagination.total}
            onChange={pagination.setPage}
            label={t('config.paginationLabel')}
          />
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-[448px] overflow-hidden my-auto max-h-[90vh] flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-6 border-b border-zinc-800 shrink-0">
              <h3 className="text-lg font-medium text-white">{editingId ? t('config.modal.editTitle') : t('config.modal.newTitle')}</h3>
              <button 
                onClick={() => setShowModal(false)}
                className="text-zinc-400 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleFormSubmit} className="p-6 space-y-4 overflow-y-auto min-h-0 flex-1">
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">{t('config.field.title')}</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={e => setFormData(p => ({ ...p, title: e.target.value }))}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                  placeholder={t('config.field.titlePlaceholder')}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">{t('config.field.artist')}</label>
                <input
                  type="text"
                  required
                  value={formData.artist}
                  onChange={e => setFormData(p => ({ ...p, artist: e.target.value }))}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                  placeholder={t('config.field.artistPlaceholder')}
                />
              </div>

              {/* Cover Image Uploader */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur">
                <label className="block text-sm font-medium text-white mb-2 flex justify-between items-center">
                  <span>{t('config.field.coverImage')}</span>
                  {isUploadingCover && <span className="text-xs text-blue-400">{coverProgress}%</span>}
                </label>
                {formData.cover && (
                  <div className="mb-3 relative group w-full aspect-video rounded-lg overflow-hidden border border-zinc-800">
                    <img src={formData.cover} alt="Cover Preview" className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    disabled={isUploadingCover}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  />
                  <div className={`w-full py-2.5 px-4 text-sm text-center rounded-full border border-dashed transition-colors ${isUploadingCover ? 'bg-zinc-800 border-zinc-700 text-zinc-500' : 'bg-blue-500/10 border-blue-500/30 text-blue-400 hover:bg-blue-500/20'}`}>
                    {isUploadingCover ? t('config.field.uploadingCover') : formData.cover ? t('config.field.changeCover') : t('config.field.selectCover')}
                  </div>
                </div>
                {/* Fallback manual URL input */}
                <input
                  type="url"
                  value={formData.cover}
                  onChange={e => setFormData(p => ({ ...p, cover: e.target.value }))}
                  className="w-full mt-2 bg-black border border-zinc-800 rounded px-3 py-2 text-zinc-400 focus:outline-none focus:border-blue-500 text-xs"
                  placeholder={t('config.field.coverUrlPlaceholder')}
                />
                
                {/* Cloudflare Stream Video Frame Extractor Helper */}
                {formData.cover && formData.cover.includes('videodelivery.net') && (
                  <div className="flex items-center gap-2 mt-3 p-2 bg-black/30 rounded-lg border border-zinc-800/80">
                     <span className="text-xs text-zinc-400 whitespace-nowrap">{t('config.field.extractFrame')}</span>
                     <input 
                       type="number"
                       min="0"
                       step="0.1"
                       value={formData.cover.match(/time=([0-9.]+)s/)?.[1] || "0"}
                       onChange={(e) => {
                         const tv = e.target.value;
                         if (tv || tv === '0') {
                           setFormData(p => ({
                             ...p,
                             cover: p.cover.includes('time=')
                               ? p.cover.replace(/time=[0-9.]+s/, `time=${tv}s`)
                               : `${p.cover}${p.cover.includes('?') ? '&' : '?'}time=${tv}s`
                           }));
                         }
                       }}
                       className="bg-transparent border-b border-zinc-700 text-white text-xs w-16 text-center focus:outline-none focus:border-blue-500"
                     />
                     <span className="text-xs text-zinc-500">{t('config.field.seconds')}</span>
                  </div>
                )}
              </div>

              {/* Video Media Uploader */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur">
                <label className="block text-sm font-medium text-white mb-2 flex justify-between items-center">
                  <span>{t('config.field.sourceVideo')}</span>
                  {isUploadingVideo && <span className="text-xs text-blue-400">{videoProgress}%</span>}
                </label>
                {formData.video && (
                  <div className="mb-3 bg-zinc-900 border border-zinc-800 rounded px-3 py-2 font-mono text-[10px] text-emerald-400 truncate">
                    {formData.video}
                  </div>
                )}
                <div className="relative">
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleVideoUpload}
                    disabled={isUploadingVideo}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  />
                  <div className={`w-full py-2.5 px-4 text-sm text-center rounded-full border border-dashed transition-colors ${isUploadingVideo ? 'bg-zinc-800 border-zinc-700 text-zinc-500' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'}`}>
                    {isUploadingVideo ? t('config.field.streamingToCloudflare') : formData.video ? t('config.field.changeVideo') : t('config.field.uploadVideo')}
                  </div>
                </div>
                {/* Fallback manual URL input */}
                <input
                  type="url"
                  value={formData.video}
                  onChange={e => setFormData(p => ({ ...p, video: e.target.value }))}
                  className="w-full mt-2 bg-black border border-zinc-800 rounded px-3 py-2 text-zinc-400 focus:outline-none focus:border-blue-500 text-xs"
                  placeholder={t('config.field.videoUrlPlaceholder')}
                />
              </div>

              {/* Legacy Classification Type dropdown removed 2026-04-21.
                  前端已不消费 `type` 列 (2026-04-23 起)；canonical = media_kind + tags。
                  DB 列仍由 adminService.typeColumnPlaceholder 写入占位值满足 NOT NULL，
                  后续由后端 DROP COLUMN 清除。 */}

              {/* Hero-slot (pinned && pin_order===1) 锁定 AR=16/9 — 保证 HeroCard 全宽 16:9 渲染 */}
              {(() => {
                const isHeroSlot = formData.pinned && Number(formData.pin_order) === 1;
                return (
                  <div>
                    <label className="block text-sm font-medium text-zinc-400 mb-1">
                      {t('config.field.displayAr')} {isHeroSlot ? <span className="text-amber-400">{t('config.field.arLocked')}</span> : t('config.field.arOptional')}
                    </label>
                    <select
                      value={isHeroSlot ? '16/9' : formData.aspect_ratio}
                      onChange={e => { if (!isHeroSlot) setFormData(p => ({ ...p, aspect_ratio: e.target.value })); }}
                      disabled={isHeroSlot}
                      className={`w-full bg-zinc-950 border border-zinc-800 rounded-full px-4 py-3 text-white focus:outline-none focus:border-blue-500 appearance-none ${isHeroSlot ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      <option value="">{t('config.ar.default')}</option>
                      <option value="16/9">{t('config.ar.horizontal')}</option>
                      <option value="9/16">{t('config.ar.vertical')}</option>
                      <option value="1/1">{t('config.ar.square')}</option>
                      <option value="3/4">{t('config.ar.portrait')}</option>
                      <option value="4/3">{t('config.ar.desktop')}</option>
                    </select>
                    {isHeroSlot && (
                      <p className="mt-1 text-[11px] text-zinc-500 leading-snug">
                        {t('config.field.heroArHint')}
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* ═══════════════════════════════════════════════════════════════════
                   v2 (2026-04-20) — Classification / CTA / Pin / Publish
                   Additive fieldsets; leave these blank to preserve pre-v2 behavior.
                  ═══════════════════════════════════════════════════════════════════ */}

              {/* ① Classification — media_kind + tags */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur space-y-3">
                <label className="block text-sm font-medium text-white">{t('config.field.classification')}</label>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">{t('config.field.mediaKind')}</label>
                  <select
                    value={formData.media_kind}
                    onChange={e => setFormData(p => ({ ...p, media_kind: e.target.value }))}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 appearance-none"
                  >
                    <option value="Video">Video</option>
                    <option value="Image">Image</option>
                    <option value="Live">Live</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    {t('config.field.tags')} · <span className="text-zinc-500">{t('config.field.tagsHint')}</span>
                  </label>

                  {/* 已选 tags — 可拖拽重排，首个 = 卡片徽章，带 Star 角标 */}
                  {Array.isArray(formData.tags) && formData.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {formData.tags.map((tag, idx) => {
                        const isPrimary = idx === 0;
                        return (
                          <div
                            key={tag}
                            draggable
                            onDragStart={e => {
                              e.dataTransfer.setData('text/plain', String(idx));
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragOver={e => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                            }}
                            onDrop={e => {
                              e.preventDefault();
                              const from = Number(e.dataTransfer.getData('text/plain'));
                              if (Number.isNaN(from) || from === idx) return;
                              setFormData(p => {
                                const next = [...(p.tags || [])];
                                const [moved] = next.splice(from, 1);
                                next.splice(idx, 0, moved);
                                return { ...p, tags: next };
                              });
                            }}
                            title={isPrimary ? t('config.tag.primaryTitle') : t('config.tag.secondaryTitle')}
                            className={`flex items-center gap-1 px-2 py-1 rounded-full border text-xs cursor-move select-none transition-colors ${
                              isPrimary
                                ? 'bg-blue-500/30 border-blue-400 text-blue-100 ring-1 ring-blue-400/60'
                                : 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                            }`}
                          >
                            {isPrimary
                              ? <Star size={11} weight="fill" className="text-yellow-300" />
                              : <DotsSixVertical size={11} className="opacity-60" />}
                            <span>{tag}</span>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                setFormData(p => ({
                                  ...p,
                                  tags: (p.tags || []).filter(x => x !== tag)
                                }));
                              }}
                              className="ml-0.5 text-blue-200/50 hover:text-red-400 transition-colors"
                              aria-label={t('config.tag.remove', { tag })}
                            >
                              <X size={10} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mb-2 text-xs text-zinc-600 italic">{t('config.tag.empty')}</div>
                  )}

                  {/* 可添加 tags — 点击追加到末尾 */}
                  <div className="flex flex-wrap gap-1.5">
                    {TAG_OPTIONS
                      .filter(tag => !(Array.isArray(formData.tags) && formData.tags.includes(tag)))
                      .map(tag => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setFormData(p => ({
                            ...p,
                            tags: [...(Array.isArray(p.tags) ? p.tags : []), tag]
                          }))}
                          className="flex items-center gap-1 px-2 py-1 rounded-full border bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-300 text-xs transition-colors"
                        >
                          <Plus size={10} />
                          <span>{tag}</span>
                        </button>
                      ))}
                    {TAG_OPTIONS.every(tag => Array.isArray(formData.tags) && formData.tags.includes(tag)) && (
                      <span className="text-xs text-zinc-600 italic self-center">{t('config.tag.allAdded')}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* ② CTA — only shown for Video / Image media_kind this milestone */}
              {(formData.media_kind === 'Video' || formData.media_kind === 'Image') && (
                <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur space-y-3">
                  <label className="block text-sm font-medium text-white">
                    {t('config.cta.heading')} <span className="text-zinc-500 font-normal text-xs">{t('config.cta.headingNote')}</span>
                  </label>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">{t('config.cta.label')}</label>
                    <input
                      type="text"
                      maxLength={32}
                      value={formData.cta_label}
                      onChange={e => setFormData(p => ({ ...p, cta_label: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                      placeholder={t('config.cta.labelPlaceholder')}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">{t('config.cta.url')}</label>
                    <input
                      type="url"
                      value={formData.cta_url}
                      onChange={e => setFormData(p => ({ ...p, cta_url: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                      placeholder="https://..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">{t('config.cta.target')}</label>
                    <select
                      value={formData.cta_target}
                      onChange={e => setFormData(p => ({ ...p, cta_target: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 appearance-none"
                    >
                      <option value="_self">{t('config.cta.targetSelf')}</option>
                      <option value="_blank">{t('config.cta.targetBlank')}</option>
                    </select>
                  </div>
                </div>
              )}

              {/* ③ Pin — boolean + order */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur space-y-3">
                <label className="flex items-center gap-2 text-sm font-medium text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.pinned}
                    onChange={e => setFormData(p => ({ ...p, pinned: e.target.checked }))}
                    className="h-4 w-4 accent-blue-500"
                  />
                  {t('config.pin.pinToTop')}
                </label>
                {formData.pinned && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">{t('config.pin.pinOrder')} <span className="text-zinc-600">{t('config.pin.pinOrderHint')}</span></label>
                    <input
                      type="number"
                      min="0"
                      value={formData.pin_order}
                      onChange={e => setFormData(p => ({ ...p, pin_order: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                      placeholder={t('config.pin.pinOrderPlaceholder')}
                    />
                  </div>
                )}
              </div>

              {/* ④ Publish — toggle + read-only timestamp */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur space-y-3">
                <label className="flex items-center gap-2 text-sm font-medium text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.published}
                    onChange={e => setFormData(p => ({ ...p, published: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  {t('config.publish.published')} <span className="text-zinc-500 font-normal text-xs">{t('config.publish.publishedNote')}</span>
                </label>
                {formData.published_at && (
                  <div className="text-xs text-zinc-500">
                    {t('config.publish.firstPublishedAt')} <span className="font-mono">{formData.published_at}</span>
                  </div>
                )}
              </div>

              <div className="pt-4 mt-2 border-t border-zinc-800">
                <button 
                  type="submit" 
                  disabled={isSubmitting || isUploadingCover || isUploadingVideo}
                  className="w-full bg-white text-black font-semibold rounded-xl px-4 py-3 hover:bg-zinc-200 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? t('config.submit.saving') : editingId ? t('config.submit.update') : t('config.submit.add')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Runtime settings card — backed by public.system_settings (DB) via
 * /api/admin/system-settings. Lets admins tune behaviors without a
 * redeploy. Currently exposes:
 *   - lite_price_cooldown_hours — Lite price decay step (default 3)
 *
 * New settings: add to the migration's seed + to the worker's editable
 * VALIDATORS allow-list, then add a row here with a friendly label/help.
 */
const RuntimeSettingsCard = () => {
  const { t } = useTranslation('admin');
  const [settings, setSettings] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [drafts, setDrafts] = React.useState({});  // { key: editingValue }
  const [savingKey, setSavingKey] = React.useState(null);
  const [savedAt, setSavedAt] = React.useState({}); // { key: timestamp }

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      const r = await fetch(apiUrl('/api/admin/system-settings'), {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setSettings(d.settings || []);
      // Reset drafts. For NON-secret rows mirror the persisted value (so
      // admin can see + inline-edit). For SECRET rows, leave draft EMPTY —
      // admin must type the new value to save (no echo of "••••abcd" mask).
      const dr = {};
      for (const s of (d.settings || [])) {
        dr[s.key] = s.is_secret ? '' : (s.value ?? '');
      }
      setDrafts(dr);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [t]);

  React.useEffect(() => { load(); }, [load]);

  const handleSave = async (key) => {
    setSavingKey(key);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(apiUrl('/api/admin/system-settings/update'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ key, value: drafts[key] }),
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.errMessage || `HTTP ${r.status}`);
      setSavedAt(prev => ({ ...prev, [key]: Date.now() }));
      // Reload to see updated_by/updated_at refresh
      load();
    } catch (e) {
      alert(t('runtime.saveFailed', { key, message: e.message }));
    } finally {
      setSavingKey(null);
    }
  };

  // Human-friendly labels + units per known key. Falls back to raw key
  // for any setting we haven't given a custom label.
  // §2026-05-15: grouped — secrets at top with rotation-prominent UX,
  // non-secrets below as regular text inputs.
  const LABELS = {
    // ─── Lite pricing ─────────────────────────────────────────────
    lite_price_cooldown_hours: {
      title: t('runtime.settings.lite_price_cooldown_hours.title'),
      suffix: t('runtime.settings.lite_price_cooldown_hours.suffix'),
      help: t('runtime.settings.lite_price_cooldown_hours.help'),
      placeholder: '3',
      group: 'Lite pricing',
    },
    // ─── CF Stream watermark ─────────────────────────────────────
    stream_watermark_uid: {
      title: t('runtime.settings.stream_watermark_uid.title'),
      suffix: '',
      help: t('runtime.settings.stream_watermark_uid.help'),
      placeholder: t('runtime.settings.stream_watermark_uid.placeholder'),
      group: 'Video output',
    },
    // ─── BytePlus Seedance endpoints (non-secret model IDs) ──────
    seedance_fast_endpoint: {
      title: t('runtime.settings.seedance_fast_endpoint.title'),
      suffix: '',
      help: t('runtime.settings.seedance_fast_endpoint.help'),
      placeholder: 'ep-20260507183959-d7mr2',
      group: 'Video output',
    },
    seedance_standard_endpoint: {
      title: t('runtime.settings.seedance_standard_endpoint.title'),
      suffix: '',
      help: t('runtime.settings.seedance_standard_endpoint.help'),
      placeholder: 'ep-20260507184058-tpr79',
      group: 'Video output',
    },
    // ─── BytePlus secrets ────────────────────────────────────────
    byteplus_ark_api_key: {
      title: t('runtime.settings.byteplus_ark_api_key.title'),
      suffix: '',
      help: t('runtime.settings.byteplus_ark_api_key.help'),
      placeholder: t('runtime.settings.byteplus_ark_api_key.placeholder'),
      group: 'BytePlus secrets',
    },
    byteplus_ark_ak: {
      title: t('runtime.settings.byteplus_ark_ak.title'),
      suffix: '',
      help: t('runtime.settings.byteplus_ark_ak.help'),
      placeholder: t('runtime.settings.byteplus_ark_ak.placeholder'),
      group: 'BytePlus secrets',
    },
    byteplus_ark_sk: {
      title: t('runtime.settings.byteplus_ark_sk.title'),
      suffix: '',
      help: t('runtime.settings.byteplus_ark_sk.help'),
      placeholder: t('runtime.settings.byteplus_ark_sk.placeholder'),
      group: 'BytePlus secrets',
    },
    byteplus_asset_project: {
      title: t('runtime.settings.byteplus_asset_project.title'),
      suffix: '',
      help: t('runtime.settings.byteplus_asset_project.help'),
      placeholder: 'HKBAIZE-005',
      group: 'BytePlus secrets',
    },
    // ─── OpenAI GPT-image-2 storyboard pipeline (§2026-05-21) ────────
    openai_api_key: {
      title: t('runtime.settings.openai_api_key.title'),
      suffix: '',
      help: t('runtime.settings.openai_api_key.help'),
      placeholder: t('runtime.settings.openai_api_key.placeholder'),
      group: 'OpenAI storyboard',
    },
    openai_image_model: {
      title: t('runtime.settings.openai_image_model.title'),
      suffix: '',
      help: t('runtime.settings.openai_image_model.help'),
      placeholder: 'gpt-image-2',
      group: 'OpenAI storyboard',
    },
    openai_image_quality: {
      title: t('runtime.settings.openai_image_quality.title'),
      suffix: '',
      help: t('runtime.settings.openai_image_quality.help'),
      placeholder: 'high',
      group: 'OpenAI storyboard',
    },
    openai_image_size: {
      title: t('runtime.settings.openai_image_size.title'),
      suffix: t('runtime.settings.openai_image_size.suffix'),
      help: t('runtime.settings.openai_image_size.help'),
      placeholder: '1792x1024',
      group: 'OpenAI storyboard',
    },
    use_storyboard_pipeline: {
      title: t('runtime.settings.use_storyboard_pipeline.title'),
      suffix: '',
      help: t('runtime.settings.use_storyboard_pipeline.help'),
      placeholder: 'true',
      group: 'OpenAI storyboard',
    },

    // ─── §2026-05-26 fei (audit #9) — Drama paywall global config ────
    // Pre-2026-05-26 these required SQL into Supabase to change. Now editable
    // via this UI. Worker reads them via getSystemSetting at request time
    // (60s cache TTL). JSON-typed keys (ucoins_packages, drama_member_tiers,
    // llm_token_prices) are stored as JSON strings — paste/edit raw JSON
    // here; worker JSON.parse on read.
    default_revenue_share_pct: {
      title: t('runtime.settings.default_revenue_share_pct.title'),
      suffix: '%',
      help: t('runtime.settings.default_revenue_share_pct.help'),
      placeholder: '50',
      group: 'Drama paywall',
    },
    default_channel_fee_pct_web: {
      title: t('runtime.settings.default_channel_fee_pct_web.title'),
      suffix: '%',
      help: t('runtime.settings.default_channel_fee_pct_web.help'),
      placeholder: '3',
      group: 'Drama paywall',
    },
    default_platform_service_pct: {
      title: t('runtime.settings.default_platform_service_pct.title'),
      suffix: '%',
      help: t('runtime.settings.default_platform_service_pct.help'),
      placeholder: '10',
      group: 'Drama paywall',
    },
    ucoins_to_usd_cents: {
      title: t('runtime.settings.ucoins_to_usd_cents.title'),
      suffix: t('runtime.settings.ucoins_to_usd_cents.suffix'),
      help: t('runtime.settings.ucoins_to_usd_cents.help'),
      placeholder: '5',
      group: 'Drama paywall',
    },
    default_include_acquisition_cost: {
      title: t('runtime.settings.default_include_acquisition_cost.title'),
      suffix: '',
      help: t('runtime.settings.default_include_acquisition_cost.help'),
      placeholder: 'true',
      group: 'Drama paywall',
    },
    ucoins_packages: {
      title: t('runtime.settings.ucoins_packages.title'),
      suffix: '',
      help: t('runtime.settings.ucoins_packages.help'),
      placeholder: '[{"id":"pkg_199","price_cents":199,"ucoins":40,"label":"$1.99"}, ...]',
      group: 'Drama paywall',
    },
    drama_member_tiers: {
      title: t('runtime.settings.drama_member_tiers.title'),
      suffix: '',
      help: t('runtime.settings.drama_member_tiers.help'),
      placeholder: '["starter","creator","studio"]',
      group: 'Drama paywall',
    },
    llm_token_prices: {
      title: t('runtime.settings.llm_token_prices.title'),
      suffix: '',
      help: t('runtime.settings.llm_token_prices.help'),
      placeholder: '{"default":{"input_per_million_usd":0.1,"output_per_million_usd":0.4}, ...}',
      group: 'Drama paywall',
    },
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <div className="p-6 border-b border-zinc-800">
        <h3 className="text-lg font-medium text-white flex items-center gap-2">
          {t('runtime.title')}
        </h3>
        <p className="text-sm text-zinc-400 mt-1">
          <Trans i18nKey="runtime.subtitle" t={t} components={{ code: <code className="bg-zinc-950 px-1.5 py-0.5 rounded text-zinc-300" /> }} />
        </p>
      </div>

      <div className="p-6 space-y-5">
        {loading && <div className="text-zinc-400 text-sm">{t('common.loading')}</div>}
        {error && <div className="text-red-400 text-sm">{t('common.failed')}: {error}</div>}
        {!loading && !error && settings.length === 0 && (
          <div className="text-zinc-500 text-sm">
            <Trans i18nKey="runtime.empty" t={t} components={{ code: <code /> }} />
          </div>
        )}
        {!loading && !error && (() => {
          // §2026-05-15: group settings by their LABELS[].group so admin
          // sees logically clustered controls (Lite pricing / Video output /
          // BytePlus secrets) instead of one long list. Unknown keys go
          // under "Other".
          const grouped = {};
          for (const s of settings) {
            const meta = LABELS[s.key] || { group: 'Other' };
            const g = meta.group || 'Other';
            if (!grouped[g]) grouped[g] = [];
            grouped[g].push(s);
          }
          const GROUP_ORDER = ['Lite pricing', 'Video output', 'BytePlus secrets', 'OpenAI storyboard', 'Other'];
          const sortedGroups = Object.keys(grouped).sort((a, b) => {
            const ai = GROUP_ORDER.indexOf(a);
            const bi = GROUP_ORDER.indexOf(b);
            if (ai === -1 && bi === -1) return a.localeCompare(b);
            if (ai === -1) return 1;
            if (bi === -1) return -1;
            return ai - bi;
          });

          const GROUP_LABELS = {
            'Lite pricing': t('runtime.groupLabel.litePricing'),
            'Video output': t('runtime.groupLabel.videoOutput'),
            'BytePlus secrets': t('runtime.groupLabel.bytePlusSecrets'),
            'OpenAI storyboard': t('runtime.groupLabel.openaiStoryboard'),
            'Drama paywall': t('runtime.groupLabel.dramaPaywall'),
            'Other': t('runtime.groupLabel.other'),
          };
          return sortedGroups.map(group => (
            <div key={group} className="space-y-4">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500 pt-2 border-t border-zinc-800/50 first:border-t-0 first:pt-0">
                {GROUP_LABELS[group] || group}
              </div>
              {grouped[group].map(s => {
                const meta = LABELS[s.key] || { title: s.key, suffix: '', help: s.description || '', placeholder: '' };
                const isSecret = !!s.is_secret;
                const isConfigured = isSecret ? (s.configured || !!s.value) : !!s.value;
                // For secrets: dirty whenever draft is non-empty (user typed something).
                // For non-secrets: dirty when draft != saved value.
                const isDirty = isSecret
                  ? (drafts[s.key] || '').length > 0
                  : drafts[s.key] !== (s.value ?? '');
                const isSaving = savingKey === s.key;
                const justSaved = savedAt[s.key] && Date.now() - savedAt[s.key] < 2000;

                return (
                  <div key={s.key} className="space-y-2">
                    <label className="block">
                      <div className="flex items-baseline justify-between gap-3 flex-wrap">
                        <span className="text-sm font-medium text-white flex items-center gap-2">
                          {meta.title}
                          {isSecret && (
                            isConfigured ? (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">
                                {t('runtime.configured')}
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/40">
                                {t('runtime.notSet')}
                              </span>
                            )
                          )}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono">{s.key}</span>
                      </div>
                      {meta.help && (
                        <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{meta.help}</p>
                      )}
                      {isSecret && isConfigured && (
                        <p className="text-[10px] text-zinc-500 mt-1 font-mono">
                          {t('runtime.current')} <span className="text-zinc-400">{s.value}</span>
                          {s.updated_at && <span className="ml-2 text-zinc-600">{t('runtime.setOn', { date: new Date(s.updated_at).toLocaleDateString() })}</span>}
                        </p>
                      )}
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type={isSecret ? 'password' : 'text'}
                          autoComplete={isSecret ? 'new-password' : 'off'}
                          value={drafts[s.key] ?? ''}
                          onChange={(e) => setDrafts(prev => ({ ...prev, [s.key]: e.target.value }))}
                          placeholder={meta.placeholder}
                          disabled={isSaving}
                          className="flex-1 px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 text-white rounded-md focus:outline-none focus:border-blue-600 disabled:opacity-50 font-mono"
                        />
                        {meta.suffix && (
                          <span className="text-xs text-zinc-500">{meta.suffix}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSave(s.key)}
                          disabled={!isDirty || isSaving}
                          className={`px-4 py-2 text-sm font-medium rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            justSaved
                              ? 'bg-emerald-600 text-white'
                              : isDirty
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          {isSaving ? t('runtime.saving') : justSaved ? t('runtime.saved') : (isSecret && isConfigured ? t('runtime.rotate') : t('common.save'))}
                        </button>
                      </div>
                    </label>
                    <div className="text-[10px] text-zinc-600 flex items-center gap-2">
                      {s.updated_at && !isSecret && (
                        <span>{t('runtime.lastUpdated', { when: new Date(s.updated_at).toLocaleString() })}</span>
                      )}
                      {s.updated_by_user && (
                        <span>{t('runtime.byUser', { user: s.updated_by_user.email || s.updated_by_user.name })}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ));
        })()}
      </div>
    </div>
  );
};

/**
 * OpenAI GPT-image-2 connectivity test card.
 *
 * Triggers /api/admin/openai/test which calls OpenAI Images API with the
 * admin's currently-configured model + size + quality, stores result to
 * R2, and returns either:
 *   - success: image URL + revised prompt + cost + latency
 *   - failure: status + error + ACTIONABLE hint (model not found / 401 /
 *     rate limit / size unsupported)
 *
 * Designed as the "click this before flipping use_storyboard_pipeline"
 * confidence check. Made an early surfacing of issues like:
 *   - sk-proj-... key typo (truncation during paste)
 *   - "gpt-image-2" doesn't exist → tells admin to switch to gpt-image-1
 *   - quality+size combo unsupported by model
 *
 * Cost note: each test consumes real OpenAI quota at the configured
 * size+quality (~$0.04 standard 1024px / ~$0.17 HD 1792px). Button
 * label includes a cost estimate so admin doesn't accidentally spam.
 */
const OpenAITestCard = () => {
  const { t } = useTranslation('admin');
  const [isTesting, setIsTesting] = React.useState(false);
  const [result, setResult] = React.useState(null);  // { success, message, imageUrl?, hint?, ... }
  const [customPrompt, setCustomPrompt] = React.useState('');
  const [showPromptInput, setShowPromptInput] = React.useState(false);

  const handleTest = async () => {
    setIsTesting(true);
    setResult({ status: 'pending', message: t('config.openaiTest.calling') });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      const r = await fetch(apiUrl('/api/admin/openai/test'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(customPrompt.trim() ? { prompt: customPrompt.trim() } : {}),
      });
      const d = await r.json();
      setResult(d);
    } catch (e) {
      setResult({ success: false, message: t('config.openaiTest.networkError', { message: e.message }) });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <div className="p-6 border-b border-zinc-800">
        <h3 className="text-lg font-medium text-white flex items-center gap-2">
          {t('config.openaiTest.title')}
        </h3>
        <p className="text-sm text-zinc-400 mt-1">
          <Trans i18nKey="config.openaiTest.subtitle" t={t} components={{ code: <code className="bg-zinc-950 px-1.5 py-0.5 rounded text-zinc-300" /> }} />
        </p>
      </div>

      <div className="p-6 space-y-4">
        {/* Optional custom prompt — collapsed by default to keep UI calm */}
        <div>
          <button
            type="button"
            onClick={() => setShowPromptInput(s => !s)}
            className="text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            {showPromptInput ? '▼' : '▶'} {t('config.openaiTest.customPrompt')}
          </button>
          {showPromptInput && (
            <textarea
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder={t('config.openaiTest.customPromptPlaceholder')}
              rows={3}
              className="mt-2 w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 text-white rounded-md focus:outline-none focus:border-blue-600 font-mono"
            />
          )}
        </div>

        <div className="flex gap-3 items-center flex-wrap">
          <button
            type="button"
            onClick={handleTest}
            disabled={isTesting}
            className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
          >
            {isTesting ? t('config.openaiTest.generating') : t('config.openaiTest.testBtn')}
          </button>
          <span className="text-xs text-zinc-500">
            {t('config.openaiTest.usesLive')}
          </span>
        </div>

        {/* Result panel */}
        {result?.status === 'pending' && (
          <div className="p-3 rounded-lg text-xs font-mono whitespace-pre-wrap border bg-zinc-950 border-zinc-700 text-zinc-400">
            ⏳ {result.message}
          </div>
        )}

        {result && result.status !== 'pending' && result.success && (
          <div className="p-3 rounded-lg text-xs border bg-emerald-500/10 border-emerald-500/20 text-emerald-300 space-y-2">
            <div className="font-mono">✅ {result.message}</div>
            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-emerald-200/80">
              <div>{t('config.openaiTest.model')} <span className="text-emerald-100">{result.model}</span></div>
              <div>{t('config.openaiTest.size')} <span className="text-emerald-100">{result.size}</span></div>
              <div>{t('config.openaiTest.quality')} <span className="text-emerald-100">{result.quality}</span></div>
              <div>{t('config.openaiTest.latency')} <span className="text-emerald-100">{(result.elapsedMs / 1000).toFixed(1)}s</span></div>
              <div>{t('config.openaiTest.fileSize')} <span className="text-emerald-100">{result.fileSizeKb} KB</span></div>
              <div>{t('config.openaiTest.cost')} <span className="text-emerald-100">~${result.costUsd?.toFixed(2)}</span></div>
            </div>
            {result.imageUrl && (
              <div className="mt-3">
                <div className="text-[10px] uppercase tracking-wider text-emerald-400 mb-2">{t('config.openaiTest.preview')}</div>
                <a
                  href={result.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg overflow-hidden border border-emerald-500/30 hover:border-emerald-500/60 transition-colors"
                >
                  <img
                    src={result.imageUrl}
                    alt="OpenAI test output"
                    className="w-full max-h-[400px] object-contain bg-zinc-950"
                  />
                </a>
                <div className="mt-1.5 text-[10px] text-emerald-400/60 font-mono break-all">
                  {result.imageUrl}
                </div>
              </div>
            )}
            {result.revisedPrompt && (
              <details className="mt-2">
                <summary className="text-[10px] text-emerald-400 cursor-pointer hover:text-emerald-300">{t('config.openaiTest.revisedPrompt')}</summary>
                <div className="mt-1 text-[10px] font-mono text-emerald-200/70 bg-emerald-950/30 p-2 rounded">
                  {result.revisedPrompt}
                </div>
              </details>
            )}
            <div className="mt-2 text-[10px] text-emerald-400/80">
              <Trans i18nKey="config.openaiTest.safeToFlip" t={t} components={{ code: <code className="bg-emerald-950/40 px-1 rounded" /> }} />
            </div>
          </div>
        )}

        {result && result.status !== 'pending' && !result.success && (
          <div className="p-3 rounded-lg text-xs border bg-red-500/10 border-red-500/20 text-red-300 space-y-2">
            <div className="font-mono">
              ❌ {result.message}
              {result.status > 0 && <span className="text-red-400/60"> (HTTP {result.status})</span>}
              {result.errorCode && <span className="text-red-400/60"> [{result.errorCode}]</span>}
            </div>
            {result.hint && (
              <div className="mt-2 p-2 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px]">
                💡 <strong>{t('config.openaiTest.hintLabel')}</strong> {result.hint}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-red-300/60 mt-2">
              {result.model && <div>{t('config.openaiTest.model')} <span className="text-red-200">{result.model}</span></div>}
              {result.size && <div>{t('config.openaiTest.size')} <span className="text-red-200">{result.size}</span></div>}
              {result.quality && <div>{t('config.openaiTest.quality')} <span className="text-red-200">{result.quality}</span></div>}
              {result.elapsedMs && <div>{t('config.openaiTest.latency')} <span className="text-red-200">{(result.elapsedMs / 1000).toFixed(1)}s</span></div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * BytePlus Trusted Asset Library connectivity test card.
 *
 * §2026-05-22 fei: parallels OpenAITestCard. Triggers
 * /api/admin/byteplus/test which does the full asset-library round-trip
 * (ListAssetGroups → CreateAssetGroup if needed → CreateAsset → poll
 * GetAsset until Active) with the currently-configured AK/SK + project.
 *
 * Use as the "click here when you switch BytePlus accounts" check.
 * Most common diagnosis: AK rotated but byteplus_asset_project still
 * points at the old account's project → IAM 403. Test surfaces the
 * actionable hint inline so admin can fix without digging through CF
 * Worker Logs.
 *
 * Cost: trivial. Each test uploads one tiny image to the asset library
 * + polls until Active. Asset library has plenty of headroom unless
 * you're shipping production at scale.
 */
const BytePlusTestCard = () => {
  const { t } = useTranslation('admin');
  const [isTesting, setIsTesting] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const [customImageUrl, setCustomImageUrl] = React.useState('');
  const [showImageInput, setShowImageInput] = React.useState(false);

  const handleTest = async () => {
    setIsTesting(true);
    setResult({ status: 'pending', message: t('config.byteplusTest.roundTripping') });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('common.notSignedIn'));
      const r = await fetch(apiUrl('/api/admin/byteplus/test'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(customImageUrl.trim() ? { imageUrl: customImageUrl.trim() } : {}),
      });
      const d = await r.json();
      setResult(d);
    } catch (e) {
      setResult({ success: false, message: t('config.byteplusTest.networkError', { message: e.message }) });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <div className="p-6 border-b border-zinc-800">
        <h3 className="text-lg font-medium text-white flex items-center gap-2">
          {t('config.byteplusTest.title')}
        </h3>
        <p className="text-sm text-zinc-400 mt-1">
          <Trans i18nKey="config.byteplusTest.subtitle" t={t} components={{ code: <code className="bg-zinc-950 px-1.5 py-0.5 rounded text-zinc-300" /> }} />
        </p>
      </div>

      <div className="p-6 space-y-4">
        {/* Optional custom test image URL — collapsed by default */}
        <div>
          <button
            type="button"
            onClick={() => setShowImageInput(s => !s)}
            className="text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            {showImageInput ? '▼' : '▶'} {t('config.byteplusTest.customImage')}
          </button>
          {showImageInput && (
            <input
              type="text"
              value={customImageUrl}
              onChange={(e) => setCustomImageUrl(e.target.value)}
              placeholder={t('config.byteplusTest.customImagePlaceholder')}
              className="mt-2 w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 text-white rounded-md focus:outline-none focus:border-blue-600 font-mono"
            />
          )}
        </div>

        <div className="flex gap-3 items-center flex-wrap">
          <button
            type="button"
            onClick={handleTest}
            disabled={isTesting}
            className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
          >
            {isTesting ? t('config.byteplusTest.testing') : t('config.byteplusTest.testBtn')}
          </button>
          <span className="text-xs text-zinc-500">
            {t('config.byteplusTest.usesLive')}
          </span>
        </div>

        {/* Result panel */}
        {result?.status === 'pending' && (
          <div className="p-3 rounded-lg text-xs font-mono whitespace-pre-wrap border bg-zinc-950 border-zinc-700 text-zinc-400">
            ⏳ {result.message}
          </div>
        )}

        {result && result.status !== 'pending' && result.success && (
          <div className="p-3 rounded-lg text-xs border bg-emerald-500/10 border-emerald-500/20 text-emerald-300 space-y-2">
            <div className="font-mono">✅ {result.message}</div>
            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-emerald-200/80">
              <div>{t('config.byteplusTest.project')} <span className="text-emerald-100">{result.project}</span></div>
              <div>{t('config.byteplusTest.ak')} <span className="text-emerald-100">{result.akPrefix}</span></div>
              <div>{t('config.byteplusTest.latency')} <span className="text-emerald-100">{(result.elapsedMs / 1000).toFixed(1)}s</span></div>
              <div>{t('config.byteplusTest.assetId')} <span className="text-emerald-100 break-all">{result.assetId}</span></div>
            </div>
            <details className="mt-2">
              <summary className="text-[10px] text-emerald-400 cursor-pointer hover:text-emerald-300">{t('config.byteplusTest.assetUri')}</summary>
              <div className="mt-1 text-[10px] font-mono text-emerald-200/70 bg-emerald-950/30 p-2 rounded break-all">
                {result.assetUri}
              </div>
            </details>
            <div className="mt-2 text-[10px] text-emerald-400/80">
              <Trans i18nKey="config.byteplusTest.fallbackNote" t={t} components={{ code: <code className="bg-emerald-950/40 px-1 rounded" /> }} />
            </div>
          </div>
        )}

        {result && result.status !== 'pending' && !result.success && (
          <div className="p-3 rounded-lg text-xs border bg-red-500/10 border-red-500/20 text-red-300 space-y-2">
            <div className="font-mono whitespace-pre-wrap">
              ❌ {result.message}
              {result.status > 0 && result.status !== 500 && <span className="text-red-400/60"> (HTTP {result.status})</span>}
            </div>
            {result.hint && (
              <div className="mt-2 p-2 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px]">
                💡 <strong>{t('config.byteplusTest.hintLabel')}</strong> {result.hint}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-red-300/60 mt-2">
              {result.project && <div>{t('config.byteplusTest.project')} <span className="text-red-200">{result.project}</span></div>}
              {result.akPrefix && <div>{t('config.byteplusTest.ak')} <span className="text-red-200">{result.akPrefix}</span></div>}
              {result.elapsedMs && <div>{t('config.byteplusTest.latency')} <span className="text-red-200">{(result.elapsedMs / 1000).toFixed(1)}s</span></div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * MigrateVideosCard — §2026-05-22 fei
 *
 * One-click batch migration of legacy non-Stream videos (R2 .mp4 / Volces
 * TOS) to Cloudflare Stream. Auto-grabs JWT from current admin session
 * via supabase.auth.getSession() — no manual copy/paste from devtools.
 *
 * Calls POST /api/admin/migrate-videos-to-stream in batches:
 *   1. dry-run first (preview candidates, no mutation)
 *   2. real migration in batches of 10 until no candidates left
 *   3. live progress + per-row results
 *
 * Mistakes are localized to a single row (CF Stream copy might fail for
 * expired TOS URLs); migration continues. Worker side returns per-row
 * status (migrated | failed) so we can show the user exactly what's
 * happening.
 */
const MigrateVideosCard = () => {
  const { t } = useTranslation('admin');
  const [phase, setPhase] = useState('idle');  // idle | preview | running | done
  const [preview, setPreview] = useState(null);  // dry-run result
  const [progress, setProgress] = useState({ batches: 0, migrated: 0, failed: 0, items: [] });
  const [error, setError] = useState('');
  // §2026-05-23 fei: elapsed-time ticker so user knows long batches (90s
  //   poll-until-ready × 2 rows) are actually progressing, not hung.
  //   We don't read `tick` directly — the setTick call triggers a re-render
  //   which causes `elapsed = (Date.now() - batchStartedAt) / 1000` to refresh.
  const [batchStartedAt, setBatchStartedAt] = useState(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (phase !== 'running' || !batchStartedAt) return;
    const id = setInterval(() => setTick(n => n + 1), 1000);
    return () => clearInterval(id);
  }, [phase, batchStartedAt]);

  const getJwt = async () => {
    const { data, error: sessErr } = await supabase.auth.getSession();
    if (sessErr || !data?.session?.access_token) {
      throw new Error(t('migrate.notLoggedIn'));
    }
    return data.session.access_token;
  };

  const callBatch = async (jwt, opts) => {
    const res = await fetch(apiUrl('/api/admin/migrate-videos-to-stream'), {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new Error(`HTTP ${res.status}: ${json?.errMessage || res.statusText}`);
    }
    return json;
  };

  // §2026-05-22 fei round-3: status-check for already-migrated videos.
  //   Diagnostic — answers "which of my Stream URLs are actually playable
  //   right now?" Useful for finding rows where the early migration
  //   PATCH'd DB before Stream finished transcoding (or where Stream
  //   itself errored). Calls /api/admin/check-stream-status and shows
  //   per-row state with errorReason if any.
  const [streamStatus, setStreamStatus] = useState(null);
  const runStatusCheck = async () => {
    setError('');
    setStreamStatus({ loading: true });
    try {
      const jwt = await getJwt();
      const res = await fetch(apiUrl('/api/admin/check-stream-status'), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${jwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit: 50 }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(`HTTP ${res.status}: ${json?.errMessage || res.statusText}`);
      setStreamStatus(json);
    } catch (err) {
      setError(err.message);
      setStreamStatus(null);
    }
  };

  const runPreview = async () => {
    setError('');
    setPreview(null);
    setPhase('preview');
    try {
      const jwt = await getJwt();
      const json = await callBatch(jwt, { dryRun: true, limit: 100 });
      setPreview(json);
    } catch (err) {
      setError(err.message);
    } finally {
      // §2026-05-23 fei: critical fix — runPreview previously left phase='preview'
      //   on success, so the spinner span forever and the preview panel (which
      //   only renders when phase==='idle' && preview) never appeared. Reset
      //   phase here in finally so both success + error paths return to idle.
      setPhase('idle');
    }
  };

  const runMigration = async () => {
    setError('');
    setPhase('running');
    setProgress({ batches: 0, migrated: 0, failed: 0, items: [] });
    setBatchStartedAt(Date.now());
    console.log('[MigrateVideos] starting…');
    try {
      const jwt = await getJwt();
      let batches = 0;
      let migrated = 0;
      let failed = 0;
      let allItems = [];
      // §2026-05-22 fei round-2: batch reduced 10 → 2.
      //   Worker now polls CF Stream 45s/video before PATCH (so DB never
      //   has non-playable URL). 2 videos × 45s = 90s per batch, fits
      //   inside CF Worker wall-time limits. Frontend loops batches —
      //   slower per batch but rock-solid playability after each.
      // Hard cap 250 batches × 2 rows = 500 videos max per session — defensive.
      while (batches < 250) {
        setBatchStartedAt(Date.now());  // reset timer per batch
        console.log(`[MigrateVideos] requesting batch ${batches + 1}…`);
        const json = await callBatch(jwt, { limit: 2 });
        console.log(`[MigrateVideos] batch ${batches + 1} response:`, json);
        if (!json.items || json.items.length === 0) {
          console.log('[MigrateVideos] no more candidates — done.');
          break;
        }
        batches++;
        migrated += json.migrated || 0;
        failed += json.failed || 0;
        allItems = [...allItems, ...json.items];
        setProgress({ batches, migrated, failed, items: allItems });
        if (json.migrated === 0 && json.failed === 0) {
          console.log('[MigrateVideos] batch returned items but 0 actionable — stopping.');
          break;  // nothing actionable left
        }
      }
      setPhase('done');
    } catch (err) {
      console.error('[MigrateVideos] error:', err);
      setError(err.message);
      setPhase('done');
    } finally {
      setBatchStartedAt(null);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <div className="p-6 border-b border-zinc-800">
        <h3 className="text-lg font-medium text-white flex items-center gap-2">
          {t('migrate.title')}
        </h3>
        <p className="text-sm text-zinc-400 mt-1">
          <Trans i18nKey="migrate.subtitle" t={t} components={{ code: <code className="text-amber-300 text-xs" />, codePlain: <code className="text-xs" /> }} />
        </p>
      </div>

      <div className="p-6 space-y-4">
        {/* §2026-05-23 fei: action buttons ALWAYS visible. Previously gated
            by `phase === 'idle'`, which meant after any operation finished
            the entire card could go blank if no result-panel happened to
            match the current state. Now buttons stay put, just disabled
            while busy, so the user can always tell the card is alive. */}
        <div className="flex gap-3 flex-wrap">
          <button
            onClick={runPreview}
            disabled={phase === 'preview' || phase === 'running'}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors"
          >
            {t('migrate.previewBtn')}
          </button>
          <button
            onClick={runMigration}
            disabled={phase === 'preview' || phase === 'running'}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors"
          >
            {t('migrate.startBtn')}
          </button>
          <button
            onClick={runStatusCheck}
            disabled={phase === 'preview' || phase === 'running' || streamStatus?.loading}
            className="px-4 py-2 bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors"
            title={t('migrate.diagnoseTitle')}
          >
            {t('migrate.diagnoseBtn')}
          </button>
        </div>

        {/* Stream status check results */}
        {streamStatus?.loading && (
          <div className="text-sm text-zinc-300 flex items-center gap-2">
            <CircleNotch size={16} className="animate-spin text-zinc-400" />
            {t('migrate.checkingStatus')}
          </div>
        )}
        {streamStatus && !streamStatus.loading && (
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-4">
            <div className="text-sm text-zinc-300 mb-2">
              {t('migrate.statusChecked')} <span className="text-blue-400">{streamStatus.checked}</span>
              <span className="mx-2">·</span>
              {t('migrate.statusReady')} <span className="text-green-400">{streamStatus.ready}</span>
              <span className="mx-2">·</span>
              {t('migrate.statusProcessing')} <span className="text-amber-400">{streamStatus.processing}</span>
              {streamStatus.errored > 0 && (
                <>
                  <span className="mx-2">·</span>
                  {t('migrate.statusErrored')} <span className="text-red-400">{streamStatus.errored}</span>
                </>
              )}
            </div>
            <div className="text-xs max-h-72 overflow-y-auto space-y-0.5 font-mono">
              {streamStatus.items?.map(item => {
                const color = item.state === 'ready' ? 'text-green-300'
                            : item.state === 'error' || item.state === 'not-found' || item.state?.startsWith('http-') || item.state === 'fetch-failed' ? 'text-red-300'
                            : 'text-amber-300';
                const icon = item.state === 'ready' ? '✓'
                           : item.state === 'error' || item.state === 'not-found' ? '✘'
                           : '⏳';
                return (
                  <div key={item.id} className={color}>
                    {icon} {item.id.slice(0, 8)}{' '}
                    <span className="text-zinc-400">{item.title || t('migrate.noTitle')}</span>{' '}
                    <span className="text-zinc-600">{item.uid?.slice(0, 12)}... [{item.state}]</span>
                    {item.errorReason && <span className="text-red-500"> · {item.errorReason}</span>}
                    {item.pctComplete != null && item.state !== 'ready' && (
                      <span className="text-zinc-500"> · {item.pctComplete}%</span>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => setStreamStatus(null)}
              className="mt-3 px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-white rounded text-xs font-medium transition-colors"
            >
              {t('common.close')}
            </button>
          </div>
        )}

        {phase === 'preview' && (
          <div className="text-sm text-zinc-300 flex items-center gap-2">
            <CircleNotch size={16} className="animate-spin text-blue-400" />
            {t('migrate.loadingCandidates')}
          </div>
        )}

        {phase === 'running' && (() => {
          // §2026-05-23 fei: each batch waits up to 45s × 2 rows = ~90s
          //   for CF Stream poll-until-ready, so showing a live elapsed
          //   counter is essential — otherwise users think it's hung.
          const elapsed = batchStartedAt ? Math.floor((Date.now() - batchStartedAt) / 1000) : 0;
          const tooLong = elapsed > 120;  // soft warn threshold
          return (
            <div className={`text-sm flex items-center gap-2 ${tooLong ? 'text-red-300' : 'text-zinc-300'}`}>
              <CircleNotch size={16} className={`animate-spin ${tooLong ? 'text-red-400' : 'text-amber-400'}`} />
              {t('migrate.migratingBatch', { batch: progress.batches + 1, done: progress.migrated, failed: progress.failed })}
              <span className="text-zinc-500 ml-1">{t('migrate.elapsed', { seconds: elapsed })}</span>
              {tooLong && <span className="text-red-400 ml-1">{t('migrate.tooLong')}</span>}
            </div>
          );
        })()}

        {/* Preview result — always shown when preview is set, regardless of phase. */}
        {preview && phase !== 'preview' && (
          <div className={`border rounded-lg p-4 ${preview.processed === 0 ? 'bg-emerald-950/30 border-emerald-900' : 'bg-zinc-950 border-zinc-800'}`}>
            {preview.processed === 0 ? (
              <div className="text-sm text-emerald-300">
                <Trans i18nKey="migrate.previewNone" t={t} components={{ b: <span className="font-medium" /> }} />
                {preview.skipped > 0 && <span className="text-emerald-400/70"> {t('migrate.previewSkipped', { count: preview.skipped })}</span>}
              </div>
            ) : (
              <>
                <div className="text-sm text-zinc-300 mb-2">
                  <span className="text-blue-400 font-medium">{preview.processed}</span> {t('migrate.candidatesFound')}
                  {preview.skipped > 0 && <span className="text-zinc-500"> {t('migrate.skippedOnStream', { count: preview.skipped })}</span>}
                </div>
                <div className="text-xs text-zinc-500 max-h-40 overflow-y-auto space-y-0.5">
                  {(preview.items || []).slice(0, 20).map(item => (
                    <div key={item.id} className="font-mono">
                      <span className="text-zinc-600">{item.id.slice(0, 8)}</span>{' '}
                      <span className="text-zinc-400">{item.title || t('migrate.noTitle')}</span>{' '}
                      <span className="text-zinc-600">→ {item.oldUrl.slice(0, 50)}…</span>
                    </div>
                  ))}
                  {preview.items?.length > 20 && <div className="text-zinc-600 italic">{t('migrate.moreItems', { count: preview.items.length - 20 })}</div>}
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={runMigration}
                    disabled={phase === 'running'}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    {t('migrate.migrateCount', { count: preview.processed })}
                  </button>
                  <button
                    onClick={() => setPreview(null)}
                    className="px-3 py-2 bg-zinc-700 hover:bg-zinc-600 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    {t('migrate.dismiss')}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Migration result — always shown when phase === 'done', even with 0 items. */}
        {phase === 'done' && progress.items.length === 0 && (
          <div className="bg-emerald-950/30 border border-emerald-900 rounded-lg p-4">
            <div className="text-sm text-emerald-300 mb-3">
              <Trans i18nKey="migrate.completeNone" t={t} components={{ b: <span className="font-medium" /> }} />
            </div>
            <button
              onClick={() => { setPhase('idle'); setProgress({ batches: 0, migrated: 0, failed: 0, items: [] }); setPreview(null); }}
              className="px-4 py-2 bg-zinc-700 hover:bg-zinc-600 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {t('migrate.dismiss')}
            </button>
          </div>
        )}

        {(phase === 'running' || phase === 'done') && progress.items.length > 0 && (
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-4">
            <div className="text-sm text-zinc-300 mb-2">
              {t('migrate.batchesLabel')} <span className="text-blue-400">{progress.batches}</span>
              <span className="mx-2">·</span>
              {t('migrate.migratedLabel')} <span className="text-green-400">{progress.migrated}</span>
              {progress.failed > 0 && (
                <>
                  <span className="mx-2">·</span>
                  {t('migrate.failedLabel')} <span className="text-red-400">{progress.failed}</span>
                </>
              )}
            </div>
            <div className="text-xs max-h-60 overflow-y-auto space-y-0.5 font-mono">
              {progress.items.map(item => {
                /* §2026-05-22 fei round-2: 3 row states now:
                   · 'migrated' → ✅ green, ready to play immediately
                   · 'patched-while-processing' → ⏳ amber, DB patched
                     but Stream still transcoding (~30-90s more). Video
                     will work after Stream finishes async, no action needed.
                   · 'failed' → ✘ red, DB unchanged, retry later */
                const color = item.status === 'migrated' ? 'text-green-300'
                            : item.status === 'patched-while-processing' ? 'text-amber-300'
                            : 'text-red-300';
                const icon = item.status === 'migrated' ? '✓'
                           : item.status === 'patched-while-processing' ? '⏳'
                           : '✘';
                return (
                  <div key={item.id} className={color}>
                    {icon} {item.id.slice(0, 8)}{' '}
                    <span className="text-zinc-400">{item.title || t('migrate.noTitle')}</span>{' '}
                    {item.status === 'failed'
                      ? <span className="text-red-500">{item.error?.slice(0, 80)}</span>
                      : <span className="text-zinc-600">→ {item.uid}{item.status === 'patched-while-processing' ? ' ' + t('migrate.transcoding') : ''}</span>}
                  </div>
                );
              })}
            </div>
            {phase === 'done' && (
              <button
                onClick={() => { setPhase('idle'); setProgress({ batches: 0, migrated: 0, failed: 0, items: [] }); setPreview(null); }}
                className="mt-3 px-4 py-2 bg-zinc-700 hover:bg-zinc-600 text-white rounded-lg text-sm font-medium transition-colors"
              >
                {t('migrate.doneRunAgain')}
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="bg-red-950/30 border border-red-900 rounded-lg p-3 text-sm text-red-300">
            ✘ {error}
          </div>
        )}
      </div>
    </div>
  );
};

const SystemSettingsView = () => {
  const { t } = useTranslation('admin');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState('');

  // No input / show / save UI for the ARK key — the key only lives in
  // Cloudflare Worker secrets (set via `wrangler secret put ARK_API_KEY`).
  // Storing or echoing it from the dashboard creates a leak vector for any
  // admin session that gets compromised. This view exposes only the read-
  // only "test the configured key" action, which never returns the key
  // itself, just whether the deployed Worker can reach BytePlus with it.

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(t('system.arkTest.submitting'));
    try {
      const res = await fetch(apiUrl('/api/volcengine/video/submit'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'A tranquil lake at sunset, cinematic, 4k',
          duration: 5,
          ratio: '16:9',
          resolution: '480p',
          generateAudio: false
        })
      });
      const data = await res.json();
      if (data.success && data.taskId) {
        setTestResult(t('system.arkTest.success', { taskId: data.taskId }));
      } else {
        setTestResult(t('system.arkTest.failed', { error: data.errMessage || JSON.stringify(data) }));
      }
    } catch (err) {
      setTestResult(t('system.arkTest.networkError', { message: err.message }));
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="max-w-[672px] space-y-6">
      {/* Runtime configuration — DB-backed tunable values (Lite cooldown, etc.) */}
      <RuntimeSettingsCard />

      {/* OpenAI GPT-image-2 connectivity test — confidence check before
          flipping use_storyboard_pipeline=true. Uses the admin-configured
          model + quality + size so the test reflects real-world cost +
          behavior. Stores the result image to R2 for inline preview. */}
      <OpenAITestCard />

      {/* §2026-05-22 fei: BytePlus Trusted Asset Library round-trip test.
          Run after switching BytePlus accounts to verify AK/SK + project
          name match. The asset library is the real-person-reference
          bypass path — if it fails, all real-person video gens degrade
          to text-only fallback (no character match). */}
      <BytePlusTestCard />

      {/* §2026-05-22 fei: one-click migration of legacy R2/TOS videos to
          Cloudflare Stream. Auto-pulls JWT from current admin session
          (no manual copy-paste needed). Calls /api/admin/migrate-videos-
          to-stream in batches, shows live progress. */}
      <MigrateVideosCard />

      {/* ARK API Key — no input, no display, just a connectivity test. */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-zinc-800">
          <h3 className="text-lg font-medium text-white flex items-center gap-2">
            {t('system.arkTest.title')}
          </h3>
          <p className="text-sm text-zinc-400 mt-1">
            <Trans i18nKey="system.arkTest.subtitle" t={t} components={{ code: <code className="bg-zinc-950 px-1.5 py-0.5 rounded text-zinc-300" /> }} />
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex gap-3 items-center">
            <button
              type="button"
              onClick={handleTest}
              disabled={isTesting}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              {isTesting ? t('system.arkTest.testing') : t('system.arkTest.testBtn')}
            </button>
            <span className="text-xs text-zinc-500">
              {t('system.arkTest.note')}
            </span>
          </div>

          {testResult && (
            <pre className={`p-3 rounded-lg text-xs font-mono whitespace-pre-wrap border ${testResult.startsWith('✅') ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : testResult.startsWith('⏳') ? 'bg-zinc-950 border-zinc-700 text-zinc-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
              {testResult}
            </pre>
          )}
        </div>
      </div>

      {/* Config Info Card */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-3">
        <h4 className="text-sm font-medium text-white">{t('system.configInfo.title')}</h4>
        <div className="grid grid-cols-2 gap-3 text-xs">
          {[
            ['model',         t('system.configInfo.model'),        'dreamina-seedance-2-0'],
            ['resolution',    t('system.configInfo.resolution'),   '480p'],
            ['duration',      t('system.configInfo.duration'),     '5 s'],
            ['aspectRatio',   t('system.configInfo.aspectRatio'),  '16:9'],
            ['audio',         t('system.configInfo.audio'),        'off'],
            ['imageModel',    t('system.configInfo.imageModel'),   'gemini-3.1-flash-image-preview'],
            ['imageRelay',    t('system.configInfo.imageRelay'),   'ga.neodomain.cn'],
            ['videoStorage',  t('system.configInfo.videoStorage'), 'Cloudflare R2 (asset.uvera.ai)'],
          ].map(([key, label, value]) => (
            <div key={key} className="flex justify-between py-2 border-b border-zinc-800">
              <span className="text-zinc-500">{label}</span>
              <span className="text-zinc-200 font-mono">{value}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-zinc-600 pt-1">
          <Trans i18nKey="system.configInfo.editNote" t={t} components={{ code: <code className="text-zinc-400" /> }} />
        </p>
      </div>
    </div>
  );
};


export default function AdminDashboard() {
  const navigate = useNavigate();
  const { t } = useTranslation('admin');
  // §2026-06-16 — 标签树单一数据源:标签管理(增删改 + 上架/下架)与用户作品打标签
  //   共享同一棵树,上/下架即时影响打标(下架标签在作品打标弹窗里被禁用)。
  const [tagTree, setTagTree] = useState(CONTENT_TAG_TREE);
  // §2026-06-16 — 从后端拉三级标签树覆盖种子;本地 dev 无 Worker 时拉取失败,保留种子树。
  const reloadTags = useCallback(async () => {
    try {
      const tree = await fetchTagTree();
      // 成功(即使为空)就以后端为准。若读被 RLS 拒 → 返回 [] → 显示空树,
      //   而**不是**回退到种子树(否则会拿种子假 id 去写 → uuid 报错)。
      if (Array.isArray(tree)) setTagTree(tree);
    } catch (e) {
      console.warn('[tags] 拉取标签树失败,保留本地种子:', e?.message);
    }
  }, []);
  /* §2026-05-29 Leon round-104 — activeTab 从 URL ?tab=X 同步,刷新不丢 state。
   * 'users' 是默认 tab,URL 不写参数即 'users' (干净的 /admin/dashboard URL)。
   * setActiveTab 保持原 signature ((next) => void),所有现有调用点不动。 */
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const activeTab = VALID_ADMIN_TABS.has(tabFromUrl) ? tabFromUrl : 'users';
  const setActiveTab = useCallback((next) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'users') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params);
  }, [searchParams, setSearchParams]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  // Data states
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [works, setWorks] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = async (isManualRefresh = false) => {
    const isAdmin = await checkAdminAuth();
    if (!isAdmin) {
      navigate('/admin');
      return;
    }
    // Two-tier role: super admins also see System Settings.
    // Resolved before first render so the tab list is stable.
    const superAdmin = await checkSuperAdmin();
    setIsSuperAdmin(superAdmin);
    if (isManualRefresh) {
      setLoading(true);
    }
    try {
      const [u, o, w, feed] = await Promise.all([
        fetchRegisteredUsers(),
        fetchPaymentOrders(),
        fetchUserWorks(),
        fetchRecommendedContentAdmin()
      ]);
      setUsers(u);
      setOrders(o);
      setWorks(w);
      setItems(feed);
      reloadTags(); // 拉取标签树(后台持久化;失败保留种子)
    } catch (err) {
      console.error('Failed to load admin data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [navigate]);

  // Defensive: if a non-super admin somehow lands on the System tab
  // (e.g. role downgrade in another tab), bounce them back to Users.
  useEffect(() => {
    if (!isSuperAdmin && activeTab === 'system') {
      setActiveTab('users');
    }
  }, [isSuperAdmin, activeTab]);

  const handleRefresh = () => {
    loadData(true);
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/admin');
  };

  // System Settings is super-admin-only. Regular admins (the 6 ops
  // accounts seeded in migrations/20260507_admin_roles.up.sql) get
  // every other tab. The tab is also rendered conditionally below
  // so a stale `activeTab` state can't surface SystemSettingsView.
  const allMenuItems = [
    { id: 'admins', label: t('nav.admins'), icon: ShieldCheck },
    { id: 'users', label: t('nav.users'), icon: Users },
    { id: 'tags', label: t('nav.tags'), icon: Tag },
    { id: 'orders', label: t('nav.orders'), icon: CreditCard },
    { id: 'works', label: t('nav.works'), icon: PlayCircle },
    { id: 'videos', label: t('nav.videos'), icon: VideoCamera },
    { id: 'reports', label: t('nav.reports'), icon: Flag },
    { id: 'logs', label: t('nav.logs'), icon: ChartBar },
    { id: 'config', label: t('nav.config'), icon: Database },
    // §2026-05-25 fei — Phase 1 / 2 短剧付费
    { id: 'drama-revenue',     label: t('nav.dramaRevenue'),     icon: DramaCoin },
    { id: 'drama-series',      label: t('nav.dramaSeries'),      icon: FilmReel },
    { id: 'drama-settlements', label: t('nav.dramaSettlements'), icon: ReceiptIcon },
    { id: 'drama-ledger',      label: t('nav.dramaLedger'),      icon: WalletIcon },
    { id: 'drama-acquisition', label: t('nav.dramaAcquisition'), icon: Megaphone },
    { id: 'credits', label: t('nav.credits'), icon: Coins },
    { id: 'beta', label: t('nav.beta'), icon: PaintBrush },
    { id: 'help', label: t('nav.help'), icon: Question },
    { id: 'system', label: t('nav.system'), icon: GearSix, requiresSuper: true },
  ];
  const menuItems = allMenuItems.filter(m => !m.requiresSuper || isSuperAdmin);

  if (loading) {
    return <div className="min-h-screen bg-black flex items-center justify-center text-zinc-500">{t('common.loading')}</div>;
  }

  return (
    <div className="flex h-screen bg-black text-white font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-zinc-900 bg-zinc-950 flex flex-col">
        <div className="p-6">
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">
            {t('brand')}
          </h1>
        </div>
        
        {/* 2026-05-27 round-80 (Leon):侧边栏 menu items 超过 viewport 高度时
          * 直接 clip — 费加 Help/DevLog/Chat/System 等多 tab 后 viewport <
          * sidebar 内容总高就看不到底部 item。修复:nav 加 overflow-y-auto +
          * min-h-0(flex child 缺 min-h-0 不会 shrink 出 overflow space)。
          * 滚动条用 scrollbar-thin token (深色主题适配)。 */}
        <nav className="flex-1 min-h-0 overflow-y-auto px-4 space-y-1 [scrollbar-width:thin] [scrollbar-color:rgb(63_63_70)_transparent]">
          {menuItems.map(item => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-blue-600/10 text-blue-400'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
            >
              <item.icon size={18} />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-zinc-900">
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-400 hover:bg-red-400/10 transition-colors"
          >
            <SignOut size={18} />
            {t('nav.signOut')}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        <header className="h-20 border-b border-zinc-900 bg-zinc-950/50 backdrop-blur flex items-center justify-between px-8 shrink-0">
          <h2 className="text-lg font-medium">{menuItems.find(i => i.id === activeTab)?.label}</h2>
          <div className="flex items-center gap-3">
            <AdminLangSwitch />
            <button
              onClick={handleRefresh}
              className="flex items-center gap-2 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg text-sm font-medium transition-colors border border-zinc-800"
            >
              <ArrowsClockwise size={16} />
              {t('header.refresh')}
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8 relative">
          {/* Top Stats — real metrics derived from orders + users tables.
              Stripe webhook (public/_worker.js) inserts a row into `orders`
              on every successful invoice.payment_succeeded, so all
              currency-denominated stats reflect actual paid revenue.
              */}
          {(() => {
            const now = Date.now();
            const D30 = 30 * 24 * 60 * 60 * 1000;
            const D35 = 35 * 24 * 60 * 60 * 1000;

            const successfulOrders = orders.filter(o => Number(o.status) === 1 || o.status == null);
            const totalRevenue = successfulOrders.reduce((sum, o) => sum + Number(o.amount || 0), 0);

            const recentOrders = successfulOrders.filter(o => {
              const t = o.createdAt ? new Date(o.createdAt).getTime() : 0;
              return now - t <= D30;
            });
            const mrr = recentOrders.reduce((sum, o) => sum + Number(o.amount || 0), 0);

            // Active subscribers = distinct userIds with a successful order in
            // the last ~35 days (one billing cycle + buffer for late renewals).
            const activeSubscribers = new Set(
              successfulOrders
                .filter(o => o.createdAt && now - new Date(o.createdAt).getTime() <= D35)
                .map(o => o.userId)
                .filter(Boolean)
            ).size;

            return (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
                <StatCard title={t('stats.totalUsers')}        value={users.length}                    icon={Users}      color="blue"    />
                <StatCard title={t('stats.activeSubscribers')} value={activeSubscribers}                icon={Users}      color="blue"    />
                <StatCard title={t('stats.mrr')}               value={`$${mrr.toFixed(2)}`}             icon={CreditCard} color="emerald" />
                <StatCard title={t('stats.totalRevenue')}      value={`$${totalRevenue.toFixed(2)}`}    icon={CreditCard} color="emerald" />
                <StatCard title={t('stats.totalAssets')}       value={works.length}                    icon={Database}   color="purple"  />
                <StatCard title={t('stats.feedItems')}         value={items.length}                    icon={PlayCircle} color="orange"  />
              </div>
            );
          })()}

          {/* Conditional Views */}
          {activeTab === 'admins' && <UsersView mode="admins" />}
          {activeTab === 'users' && <UsersView users={users} setUsers={setUsers} mode="users" />}
          {activeTab === 'tags' && <TagManagementView tree={tagTree} setTree={setTagTree} reload={reloadTags} />}
          {activeTab === 'orders' && (
            <OrdersView
              // Refetch parent's `orders` state after admin actions (reconcile
              // import, void, refund, etc.) so the top KPI cards (Total Revenue,
              // MRR, Active Subscribers) reflect the change immediately.
              // Without this, only OrdersView's internal table refreshes and
              // the KPIs go stale until the user clicks "Refresh Data".
              onDataChanged={async () => {
                try {
                  const o = await fetchPaymentOrders();
                  setOrders(o);
                } catch (e) {
                  console.warn('[admin] orders refetch after change failed:', e.message);
                }
              }}
            />
          )}
          {activeTab === 'credits' && <CreditGrantsView />}
          {activeTab === 'beta' && <BetaRequestsView />}
          {activeTab === 'videos' && <UserVideosReviewView />}
          {activeTab === 'reports' && <ContentReportsView />}
          {activeTab === 'logs' && <GenerationLogsView />}
          {activeTab === 'help' && (
            <div className="space-y-10">
              <HelpArticlesView />
              {/* §2026-06-11 — Terms & Legal library editor (legal_docs table) */}
              <LegalDocsView />
            </div>
          )}
          {activeTab === 'config' && <ConfigView items={items} setItems={setItems} />}
          {/* §2026-05-25 fei — Phase 1 / 2 短剧付费 admin views */}
          {activeTab === 'drama-revenue' && <DramaRevenueView />}
          {activeTab === 'drama-series' && <DramaSeriesView />}
          {activeTab === 'drama-settlements' && <SettlementsView />}
          {activeTab === 'drama-ledger' && <PaymentLedgerView />}
          {activeTab === 'drama-acquisition' && <AcquisitionCostsView />}
          {activeTab === 'works' && (
            <WorksView
              works={works}
              tagTree={tagTree}
              onDelete={async (id) => {
                if (window.confirm(t('works.confirmDelete'))) {
                  try {
                    const nextWorks = await deleteUserWork(id);
                    setWorks(nextWorks);
                  } catch(e) {
                    alert(t('works.deleteFailed') + ' ' + e.message);
                  }
                }
              }}
              /* §2026-06-10 — 上架/下架(仅 Video)。RLS recommended_content_admin_full
               * (is_admin()) 允许 admin 直接 update 任意行;乐观更新本地 state。 */
              onTogglePublish={async (item) => {
                const makePub = item.status !== 'published';
                try {
                  await togglePublishedStatus(item.id, makePub);
                  setWorks(prev => prev.map(w => w.id === item.id
                    ? { ...w, status: makePub ? 'published' : 'draft', published: makePub }
                    : w));
                } catch (e) {
                  alert(t('works.togglePublishFailed') + ' ' + e.message);
                }
              }}
            />
          )}
          {activeTab === 'system' && isSuperAdmin && <SystemSettingsView />}
        </div>
      </main>
    </div>
  );
}
