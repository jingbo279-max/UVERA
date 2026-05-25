import React, { useState, useEffect } from 'react';
import {
  Wallet, GearSix, Question, FileText, CaretLeft, ArrowSquareOut,
  UserCircle, CheckCircle, WarningCircle, CaretRight, CaretDown, Sparkle as SparkleToken,
  VideoCamera, Image as ImageIcon, TextT, MagicWand, ArrowsClockwise, XCircle,
  Receipt, CreditCard, Prohibit,
  Coin, CircleNotch,
} from '@phosphor-icons/react';
import ReactMarkdown from 'react-markdown';

import { supabase, getUserProfile, claimDailyCredits } from '../api/supabaseClient';
// §2026-05-25 fei — U-Coins (drama-pay) wallet section embedded inside the
//   existing Settings → Wallet view. See <UcoinsWalletSection> below.
import { fetchWalletBalance, fetchUcoinsPackages, createUcoinsCheckout } from '../api/dramaPayService';
import { pickAndUploadProfilePicture, PROFILE_PICTURE_KEY } from './profile/uploadProfilePicture';

const TABS = [
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'settings', label: 'Account Settings', icon: GearSix },
  { id: 'help', label: 'Help Center', icon: Question },
  // 'legal' tab removed (2026-05-12): merged into Help Center as link list at bottom.
];

export default function SettingsPage({
  isSmallScreen,
  activeTab = 'wallet',
  onTabChange,
  onBack,
  darkMode,
  setDarkMode,
  isMuted,
  setIsMuted
}) {
  // Mobile layout uses full screens and back buttons, desktop uses sidebar navigation.
  const px = isSmallScreen ? 'px-4' : 'px-8';
  
  // Handlers for dynamic user data
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [credits, setCredits] = useState(0);
  const [tier, setTier] = useState('free');

  useEffect(() => {
    let cancelled = false;
    const fetchAll = () => {
      supabase.auth.getUser().then(({ data }) => {
        if (cancelled) return;
        const u = data?.user;
        if (u) {
          setUsername(u.user_metadata?.username || u.email?.split('@')[0] || '');
          setEmail(u.email || '');
        }
      });
      /* 2026-05-14 Leon — 静态 import getUserProfile,避免动态 import 的
         chunk-load 延迟造成 Wallet 显示 0 (Header 用静态 import 已经 fetch
         完 5M,Wallet 还卡在 useState(0) 默认值,甲方截图就抓到这个 transient
         state 报「Header/Wallet 不符」)。 */
      getUserProfile().then(profile => {
        if (cancelled) return;
        setCredits(profile.credits);
        setTier(profile.tier);
      });
    };
    fetchAll();

    /* 2026-05-13 Leon — Window focus refresh 已提到 supabaseClient.js 模块级
       singleton。此处只 listen TOKEN_REFRESHED 事件 + 首次 mount fetchAll。
       不再自己 call refreshSession 避免与全局 singleton 并发触发
       navigator.locks AbortError。 */
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      if (cancelled || !session?.user) return;
      fetchAll();
    });

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, []);

  const renderTabContent = () => {
    switch (activeTab) {
      case 'wallet': return <WalletView isSmallScreen={isSmallScreen} credits={credits} tier={tier} />;
      case 'preferences': // backward-compat: 旧 'preferences' activeSection redirect 到合并后的 Account Settings
      case 'settings':
        return <AccountSettingsView
          username={username} setUsername={setUsername}
          email={email} setEmail={setEmail}
          darkMode={darkMode} setDarkMode={setDarkMode}
          isMuted={isMuted} setIsMuted={setIsMuted}
        />;
      case 'legal':  // 2026-05-12: 旧 'legal' tab 已合并入 Help Center,fallthrough
      case 'help': return <HelpView />;
      default: return null;
    }
  };

  return (
    <div className={`flex flex-col md:flex-row h-full w-full max-w-6xl mx-auto pb-16`}>
      {/* ── Mobile Page Header (Only visible on small screens to go back to explore) ── */}
      {isSmallScreen && (
        <div className={`pt-6 pb-2 ${px}`}>
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 text-sm text-label-secondary hover:text-label transition-colors mb-4 cursor-pointer"
            >
              <CaretLeft size={18} weight="bold" />
              <span>Back</span>
            </button>
          )}
          <h2 className="text-3xl font-medium text-label tracking-tight" style={{ fontFamily: "'Crimson Pro', 'Georgia', serif" }}>
            Settings
          </h2>
        </div>
      )}

      {/* ── Settings Sidebar ── */}
      <div className={`w-full md:w-[240px] flex-shrink-0 ${isSmallScreen ? 'mb-6 ' + px : 'border-r border-background-tertiary pr-6 py-8'}`}>
        {/* Desktop Header */}
        {!isSmallScreen && (
          <div className="mb-8">
            <h2 className="text-2xl font-medium text-label tracking-tight" style={{ fontFamily: "'Crimson Pro', 'Georgia', serif" }}>
              Settings
            </h2>
            <p className="text-sm text-label-secondary mt-1">Manage your account</p>
          </div>
        )}
        <nav className={`flex ${isSmallScreen ? 'overflow-x-auto gap-2 no-scrollbar pb-2' : 'flex-col gap-1'}`}>
          {TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-accent/10 text-accent dark:bg-accent/20'
                    : 'text-label-secondary hover:bg-background-secondary hover:text-label'
                }`}
              >
                <Icon size={18} weight={isActive ? 'fill' : 'regular'} />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ── Settings Content ── */}
      <div className={`flex-1 min-w-0 ${isSmallScreen ? px : 'px-8 py-5'}`}>
        {renderTabContent()}
      </div>
    </div>
  );
}

/* ── Tab Views ── */

/* ─────────────────────────────────────────────────────────────────
 * Token activity row — one entry of the consumption history list.
 *
 * Sources data from public.generation_logs (one row per AI call). The
 * RLS policy generation_logs_self_read (migration 20260511) lets the
 * row owner read their own activity directly via supabase client.
 * ─────────────────────────────────────────────────────────────────── */
const GENERATION_TYPE_META = {
  video:           { icon: VideoCamera, label: 'Video' },
  concept_image:   { icon: ImageIcon,   label: 'Image' },
  script:          { icon: TextT,       label: 'Script' },
  asset_describe:  { icon: TextT,       label: 'Asset description' },
  optimize_prompt: { icon: MagicWand,   label: 'Prompt optimize' },
  random_ideas:    { icon: MagicWand,   label: 'Idea suggestions' },
};

const formatTimeAgo = (iso) => {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return new Date(iso).toLocaleDateString();
  const min = Math.floor(ms / 60000);
  if (min < 1)  return 'just now';
  if (min < 60) return `${min}m ago`;
  const h = Math.floor(min / 60);
  if (h < 24)   return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30)   return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
};

/**
 * One row in the user-facing Purchase history list.
 *
 * Renders inflow from the `orders` table — i.e. payments the user has
 * MADE (Lite top-ups + subscription invoices). Distinct from
 * `TokenActivityRow` which renders OUTFLOW (token consumption).
 *
 * Status semantics (in this priority order):
 *   - voided_at   → row was voided by admin (test charge / duplicate / etc.)
 *                   → gray, line-through, "Voided"
 *   - refunded_at → Stripe refund processed → amber, partial badge if
 *                   refunded_amount < amount
 *   - status === 1 → "Paid" → emerald
 *   - else        → "Pending" (rare — webhook race window)
 */
function PurchaseHistoryRow({ entry }) {
  const isVoided = !!entry.voided_at;
  const isRefunded = !!entry.refunded_at;
  const refundedAmt = Number(entry.refunded_amount) || 0;
  const total = Number(entry.amount) || 0;
  const isFullyRefunded = isRefunded && refundedAmt >= total - 0.01;
  const isPaid = !isVoided && !isRefunded && Number(entry.status) === 1;
  const isPending = !isVoided && !isRefunded && !isPaid;

  // Try to derive a friendlier title from the worker-stored subject.
  // Subjects look like "UVERA lite × 1 (one-time)" or "UVERA starter (one-time)"
  // or "UVERA Creator monthly". We just lowercase + drop the "UVERA " prefix
  // for display; admins/CS can still cross-reference via the orderNo.
  const subject = entry.subject || 'Purchase';
  const titleClean = subject.replace(/^UVERA\s+/i, '').trim() || subject;
  // Capitalize the first letter
  const title = titleClean.charAt(0).toUpperCase() + titleClean.slice(1);

  // Format date like "2026-05-14 22:32"
  const when = entry.createdAt
    ? new Date(entry.createdAt).toLocaleString(undefined, {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit',
      })
    : '—';

  // Icon + accent color per status
  const Icon = isVoided ? Prohibit : isRefunded ? ArrowsClockwise : isPaid ? CheckCircle : CreditCard;
  const iconCls = isVoided
    ? 'bg-zinc-500/10 text-zinc-500'
    : isRefunded
      ? 'bg-amber-500/10 text-amber-500'
      : isPaid
        ? 'bg-emerald-500/10 text-emerald-500'
        : 'bg-amber-500/10 text-amber-500';

  return (
    <div className="flex items-center gap-3 py-3 px-4 hover:bg-background-secondary/50 transition-colors">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${iconCls}`}>
        <Icon size={18} weight="fill" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm font-medium text-label truncate">
          <span className={isVoided ? 'line-through text-label-tertiary' : ''}>{title}</span>
          {isVoided && (
            <span className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500 bg-zinc-500/10 px-1.5 py-0.5 rounded">Voided</span>
          )}
          {isRefunded && (
            <span className="text-[10px] uppercase tracking-wider font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">
              {isFullyRefunded ? 'Refunded' : `Refunded $${refundedAmt.toFixed(2)}`}
            </span>
          )}
          {isPending && (
            <span className="text-[10px] uppercase tracking-wider font-semibold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded">Pending</span>
          )}
        </div>
        <div className="text-[11px] text-label-tertiary mt-0.5 truncate">
          {when}
          {entry.orderNo && (
            <span className="ml-1.5 font-mono text-label-quaternary">
              · {String(entry.orderNo).slice(0, 14)}…
            </span>
          )}
        </div>
      </div>
      <div className={`text-sm font-medium tabular-nums flex-shrink-0 ${
        isVoided ? 'text-label-tertiary line-through' :
        isPaid   ? 'text-emerald-600 dark:text-emerald-400' :
                   'text-label'
      }`}>
        ${total.toFixed(2)}
      </div>
    </div>
  );
}

function TokenActivityRow({ entry }) {
  const meta = GENERATION_TYPE_META[entry.generation_type] || { icon: SparkleToken, label: entry.generation_type };
  const Icon = meta.icon;
  const isFailed = entry.status === 'failed';
  const isPending = entry.status === 'started' || entry.status === 'pending';
  const credits = Number(entry.credits_charged) || 0;

  return (
    <div className="flex items-center gap-3 py-3 px-4 hover:bg-background-secondary/50 transition-colors">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
        isFailed ? 'bg-zinc-500/10 text-zinc-500' :
        isPending ? 'bg-amber-500/10 text-amber-500' :
                    'bg-indigo-500/10 text-indigo-500'
      }`}>
        <Icon size={18} weight={isFailed ? 'regular' : 'fill'} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm font-medium text-label truncate">
          {meta.label}
          {isFailed && (
            <span className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500 bg-zinc-500/10 px-1.5 py-0.5 rounded">Failed</span>
          )}
          {isPending && (
            <span className="text-[10px] uppercase tracking-wider font-semibold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded">Pending</span>
          )}
        </div>
        <div className="text-[11px] text-label-tertiary mt-0.5">
          {formatTimeAgo(entry.started_at)}
          {entry.resolution && ` · ${entry.resolution}`}
          {entry.duration_seconds && ` · ${entry.duration_seconds}s`}
        </div>
      </div>
      <div className={`text-sm font-medium tabular-nums flex-shrink-0 ${
        isFailed ? 'text-zinc-500 line-through' : 'text-label'
      }`}>
        {credits > 0 ? `−${credits.toLocaleString()}` : '0'}
      </div>
    </div>
  );
}

function WalletView({ isSmallScreen, credits = 0, tier = 'free' }) {
  const [localCredits, setLocalCredits] = useState(credits);
  const [claiming, setClaiming] = useState(false);
  const [claimableToday, setClaimableToday] = useState(false);
  const [claimMessage, setClaimMessage] = useState(null);
  const isPaid = tier && tier !== 'free';

  // Purchase history (incoming) — orders rows for this user.
  // RLS policy `orders_select_own_or_admin` (migration 20260505_strict_rls_policies)
  // allows authenticated users to SELECT rows where userId = auth.uid(),
  // so we can query directly from the client with their JWT.
  // 2026-05-14: surfaced after 甲方 reported "支付成功后用户端看不到记录" —
  // previously only Token activity (outflows from generation_logs) was shown.
  const PURCHASES_PAGE_SIZE = 10;
  const [purchases, setPurchases] = useState([]);
  const [purchasesLoading, setPurchasesLoading] = useState(true);
  const [purchasesError, setPurchasesError] = useState(null);
  const [purchasesPage, setPurchasesPage] = useState(0);
  const [purchasesHasMore, setPurchasesHasMore] = useState(true);
  const [purchasesTotal, setPurchasesTotal] = useState(null);

  const loadPurchases = async (page = 0, append = false) => {
    setPurchasesLoading(true);
    setPurchasesError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setPurchasesError('Sign in to view your purchases.');
        return;
      }
      const from = page * PURCHASES_PAGE_SIZE;
      const to   = from + PURCHASES_PAGE_SIZE - 1;
      // SELECT only the columns we actually render. status=1 means paid;
      // we still show pending/voided/refunded rows so the user has a full
      // record (with status badge) — important for trust if they ever
      // need to dispute a charge.
      const { data, error, count } = await supabase
        .from('orders')
        .select(
          'orderNo, subject, amount, status, "createdAt", voided_at, refunded_at, refunded_amount',
          { count: 'exact' }
        )
        .eq('userId', session.user.id)
        .order('createdAt', { ascending: false })
        .range(from, to);
      if (error) throw error;
      const rows = data || [];
      setPurchases(prev => append ? [...prev, ...rows] : rows);
      setPurchasesHasMore(rows.length >= PURCHASES_PAGE_SIZE);
      setPurchasesPage(page);
      if (count !== null && count !== undefined) setPurchasesTotal(count);
    } catch (e) {
      console.warn('Purchase history fetch failed:', e);
      setPurchasesError(e.message || 'Failed to load purchases');
    } finally {
      setPurchasesLoading(false);
    }
  };

  useEffect(() => { loadPurchases(0); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Token activity history — pulled from generation_logs via RLS-gated
  // self-read policy. Paginated with "Load more" — 20 rows at a time.
  const HISTORY_PAGE_SIZE = 20;
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(null);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyHasMore, setHistoryHasMore] = useState(true);
  const [historyTotal, setHistoryTotal] = useState(null);

  const loadHistory = async (page = 0, append = false) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setHistoryError('Sign in to view your activity.');
        return;
      }
      const from = page * HISTORY_PAGE_SIZE;
      const to   = from + HISTORY_PAGE_SIZE - 1;
      const { data, error, count } = await supabase
        .from('generation_logs')
        .select('id, generation_type, credits_charged, started_at, status, resolution, duration_seconds', { count: 'exact' })
        .eq('user_id', session.user.id)
        .order('started_at', { ascending: false })
        .range(from, to);
      if (error) throw error;
      const rows = data || [];
      setHistory(prev => append ? [...prev, ...rows] : rows);
      setHistoryHasMore(rows.length >= HISTORY_PAGE_SIZE);
      setHistoryPage(page);
      if (count !== null && count !== undefined) setHistoryTotal(count);
    } catch (e) {
      console.warn('Token activity history fetch failed:', e);
      setHistoryError(e.message || 'Failed to load history');
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => { loadHistory(0); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Total credits consumed shown in history (cap = visible rows since
  // we don't fetch all). Just a quick stat for the user's reference.
  const visibleConsumed = history
    .filter(h => h.status !== 'failed')
    .reduce((sum, h) => sum + (Number(h.credits_charged) || 0), 0);

  // Universal daily login bonus — every user (free + paid) can claim 6 credits/day.
  // Detect whether today's claim is still available.
  useEffect(() => {
    setLocalCredits(credits);
    supabase.auth.getUser().then(({ data }) => {
      const meta = data?.user?.user_metadata || {};
      const today = new Date().toISOString().slice(0, 10);
      setClaimableToday(meta.last_claim_date !== today);
    });
  }, [credits, tier]);

  const handleClaim = async () => {
    if (claiming) return;
    setClaiming(true);
    setClaimMessage(null);
    try {
      const r = await claimDailyCredits();
      if (r.success && r.claimed) {
        setLocalCredits(r.credits);
        setClaimableToday(false);
        setClaimMessage(`+${r.added} tokens claimed for today.`);
      } else if (r.success && !r.claimed) {
        setClaimableToday(false);
        setClaimMessage(r.message || 'Already claimed today.');
      } else {
        setClaimMessage(r.errMessage || 'Failed to claim');
      }
    } catch (e) {
      setClaimMessage(e.message);
    } finally {
      setClaiming(false);
    }
  };

  const handleManageSubscription = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { alert('Please sign in first.'); return; }
      const res = await fetch('/api/stripe/customer-portal', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}` },
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.errMessage || 'Portal failed');
      window.location.href = data.url;
    } catch (e) {
      alert('Could not open subscription management: ' + e.message);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h3 className="text-lg font-medium text-label mb-1">Wallet</h3>
        <p className="text-sm text-label-secondary">Manage your token balance and subscription plan.</p>
      </div>

      <div className="rounded-2xl border border-background-tertiary p-6 bg-background-secondary flex flex-col md:flex-row items-center gap-6 justify-between">
        <div className="flex items-center gap-5 w-full md:w-auto">
          <div className="w-14 h-14 rounded-full bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20">
            <SparkleToken size={28} weight="fill" className="text-indigo-500" />
          </div>
          <div>
            <div className="text-sm text-label-secondary font-medium mb-1">Current Balance</div>
            <div className="text-3xl font-semibold text-label">
              {localCredits.toLocaleString()} <span className="text-base text-label-tertiary font-normal">Tokens</span>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2 w-full md:w-auto">
          {claimableToday && (
            <button
              onClick={handleClaim}
              disabled={claiming}
              className="w-full md:w-auto px-5 py-2.5 bg-emerald-500 text-white rounded-xl text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {claiming ? 'Claiming…' : 'Claim today’s tokens (+6)'}
            </button>
          )}
          <a
            href="/subscription"
            className="w-full md:w-auto px-5 py-2.5 bg-accent text-white rounded-xl text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap text-center"
          >
            {isPaid ? 'Change plan' : 'Top up tokens'}
          </a>
        </div>
      </div>
      {claimMessage && (
        <p className="text-xs text-label-secondary -mt-4">{claimMessage}</p>
      )}

      {/* §2026-05-25 fei — short-link to U-Coins topup. The actual top-up
          UI now lives on SubscriptionPage's U-Coins tab (per fei's call:
          keep ALL payment surfaces in one place — /subscription).
          Just a thin CTA here so users discover it from the wallet view. */}
      <UcoinsBriefCard />

      <div className="space-y-4">
        <h4 className="text-sm font-semibold text-label uppercase tracking-wider">Current Plan</h4>
        <div className="rounded-2xl border border-accent bg-accent/5 p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 bg-accent text-white text-[10px] uppercase font-bold tracking-wider px-3 py-1 rounded-bl-xl">
            Active
          </div>
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xl font-medium text-label capitalize">{tier} Plan</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  {tier === 'free' ? 'Lifetime' : 'Monthly'}
                </span>
              </div>
              <p className="text-sm text-label-secondary mb-4 mt-2 max-w-sm">
                You are currently on the {tier} plan.
              </p>
            </div>
            <div className="text-right hidden sm:block">
              <div className="text-[11px] text-label-tertiary">Active Subscription</div>
            </div>
          </div>
          <div className="flex gap-3">
            {/* 2026-05-13 甲方反馈: free 用户隐藏付费管理按钮 (无 Stripe customer
                 record,点击 API 会失败)。改为 Upgrade plan CTA 引导。
                 付费用户保留 Manage Subscription + View Invoices,都跳 Stripe
                 Customer Portal (费选择 Stripe-hosted 不自建)。 */}
            {isPaid ? (
              <>
                <button
                  onClick={handleManageSubscription}
                  className="px-4 py-2 bg-background border border-background-tertiary text-label rounded-xl text-sm font-medium hover:border-label-quaternary transition-colors cursor-pointer"
                >
                  Manage Subscription
                </button>
                <button
                  onClick={handleManageSubscription}
                  className="px-4 py-2 border border-transparent text-label-secondary rounded-xl text-sm font-medium hover:bg-background-tertiary transition-colors cursor-pointer"
                >
                  View Invoices
                </button>
              </>
            ) : (
              <a
                href="/subscription"
                className="px-4 py-2 bg-accent text-white rounded-xl text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer no-underline"
              >
                Upgrade plan
              </a>
            )}
          </div>
        </div>
      </div>

      {/* ── Purchase history — incoming payments from `orders` ────────
           Lite top-ups + subscription invoices. Added 2026-05-14 after
           甲方 reported "支付成功后用户端看不到记录". RLS lets us hit
           PostgREST directly with the user's JWT (orders_select_own_or_admin
           in migration 20260505_strict_rls_policies). Voided + refunded
           rows are shown with status badges so the user has a complete
           paper trail for any dispute. */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-label uppercase tracking-wider">Purchase history</h4>
          <button
            onClick={() => loadPurchases(0, false)}
            disabled={purchasesLoading}
            className="px-2.5 py-1 text-xs font-medium text-label-tertiary hover:text-label bg-background-secondary border border-background-tertiary rounded-md transition-colors flex items-center gap-1.5 disabled:opacity-50"
            title="Refresh purchase history"
          >
            <ArrowsClockwise size={12} className={purchasesLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        <div className="rounded-2xl border border-background-tertiary bg-background-secondary overflow-hidden">
          {purchasesLoading && purchases.length === 0 && (
            <div className="py-8 px-6 text-center text-sm text-label-tertiary flex items-center justify-center gap-2">
              <ArrowsClockwise size={14} className="animate-spin" />
              Loading your purchases…
            </div>
          )}

          {purchasesError && purchases.length === 0 && (
            <div className="py-8 px-6 text-center">
              <XCircle size={24} className="text-red-400 mx-auto mb-2" />
              <p className="text-sm text-label-secondary">{purchasesError}</p>
              <button
                onClick={() => loadPurchases(0, false)}
                className="mt-3 px-3 py-1.5 text-xs font-medium text-label bg-background border border-background-tertiary rounded-md hover:border-label-quaternary transition-colors"
              >
                Try again
              </button>
            </div>
          )}

          {!purchasesLoading && !purchasesError && purchases.length === 0 && (
            <div className="py-10 px-6 text-center">
              <Receipt size={24} className="text-label-quaternary mx-auto mb-2" />
              <p className="text-sm font-medium text-label mb-1">No purchases yet</p>
              <p className="text-xs text-label-tertiary max-w-xs mx-auto">
                Your Lite top-ups and subscription payments will appear here. <a href="/subscription" className="text-accent hover:underline">Browse plans →</a>
              </p>
            </div>
          )}

          {purchases.length > 0 && (
            <>
              <div className="divide-y divide-background-tertiary">
                {purchases.map(entry => (
                  <PurchaseHistoryRow key={entry.orderNo || entry.createdAt} entry={entry} />
                ))}
              </div>
              <div className="border-t border-background-tertiary px-4 py-3 flex items-center justify-between bg-background/50 gap-3 flex-wrap">
                <div className="text-[11px] text-label-tertiary">
                  {purchasesTotal != null
                    ? <>Showing {purchases.length} of {purchasesTotal} payments</>
                    : <>{purchases.length} payments shown</>
                  }
                </div>
                <div className="flex items-center gap-3">
                  {isPaid && (
                    <button
                      onClick={handleManageSubscription}
                      className="text-[11px] font-medium text-label-secondary hover:text-label transition-colors flex items-center gap-1"
                      title="Stripe-hosted page with downloadable invoices + receipts"
                    >
                      <ArrowSquareOut size={11} /> Receipts / invoices
                    </button>
                  )}
                  {purchasesHasMore && (
                    <button
                      onClick={() => loadPurchases(purchasesPage + 1, true)}
                      disabled={purchasesLoading}
                      className="px-3 py-1 text-xs font-medium text-accent hover:opacity-80 transition-opacity disabled:opacity-50 cursor-pointer"
                    >
                      {purchasesLoading ? 'Loading…' : 'Load more →'}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Token Activity — consumption history from generation_logs ─
          Lists each AI call (video / image / script / etc.) the user has
          made, with the credits spent. Failed calls (`status='failed'`)
          are dimmed because the system refunds those credits at the
          /api/volcengine/video/status failure branch. Daily claims +
          subscription grants + admin grants are NOT in this list (those
          are inflows; this view is purely consumption-side, matching
          Leon's "消耗明细查询" ask).                                       */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-label uppercase tracking-wider">Token activity</h4>
          <button
            onClick={() => loadHistory(0, false)}
            disabled={historyLoading}
            className="px-2.5 py-1 text-xs font-medium text-label-tertiary hover:text-label bg-background-secondary border border-background-tertiary rounded-md transition-colors flex items-center gap-1.5 disabled:opacity-50"
            title="Refresh history"
          >
            <ArrowsClockwise size={12} className={historyLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        <div className="rounded-2xl border border-background-tertiary bg-background-secondary overflow-hidden">
          {historyLoading && history.length === 0 && (
            <div className="py-10 px-6 text-center text-sm text-label-tertiary flex items-center justify-center gap-2">
              <ArrowsClockwise size={14} className="animate-spin" />
              Loading your activity…
            </div>
          )}

          {historyError && history.length === 0 && (
            <div className="py-8 px-6 text-center">
              <XCircle size={24} className="text-red-400 mx-auto mb-2" />
              <p className="text-sm text-label-secondary">{historyError}</p>
              <button
                onClick={() => loadHistory(0, false)}
                className="mt-3 px-3 py-1.5 text-xs font-medium text-label bg-background border border-background-tertiary rounded-md hover:border-label-quaternary transition-colors"
              >
                Try again
              </button>
            </div>
          )}

          {!historyLoading && !historyError && history.length === 0 && (
            <div className="py-12 px-6 text-center">
              <SparkleToken size={28} className="text-label-quaternary mx-auto mb-2" />
              <p className="text-sm font-medium text-label mb-1">No activity yet</p>
              <p className="text-xs text-label-tertiary max-w-xs mx-auto">
                Generate your first video or image from the Create page and it'll show up here.
              </p>
            </div>
          )}

          {history.length > 0 && (
            <>
              <div className="divide-y divide-background-tertiary">
                {history.map(entry => (
                  <TokenActivityRow key={entry.id} entry={entry} />
                ))}
              </div>
              <div className="border-t border-background-tertiary px-4 py-3 flex items-center justify-between bg-background/50">
                <div className="text-[11px] text-label-tertiary">
                  {historyTotal != null
                    ? <>Showing {history.length} of {historyTotal} entries · <span className="text-label-secondary">{visibleConsumed.toLocaleString()} tokens shown</span></>
                    : <>{history.length} entries shown</>
                  }
                </div>
                {historyHasMore && (
                  <button
                    onClick={() => loadHistory(historyPage + 1, true)}
                    disabled={historyLoading}
                    className="px-3 py-1 text-xs font-medium text-accent hover:opacity-80 transition-opacity disabled:opacity-50 cursor-pointer"
                  >
                    {historyLoading ? 'Loading…' : 'Load more →'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Account Settings — 2-col layout（2026-05-07 Leon 决策）：
 *   Desktop: 左 account info / 右 Preferences（合并自原 Preferences tab，
 *            Profile pill 已移除独立菜单，统一入口在此）
 *   Mobile:  单列堆叠，Account 在上 / Preferences 在下
 *
 * 旧 'preferences' activeSection 仍 route 到 SettingsPage，由 renderTabContent
 * fallthrough 到本视图 — 保持外部 link backward-compat。
 */
function AccountSettingsView({
  username, setUsername,
  email, setEmail,
  darkMode, setDarkMode,
  isMuted, setIsMuted,
}) {
  const [profilePictureUrl, setProfilePictureUrl] = useState('');
  const [uploadingPicture, setUploadingPicture] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      // Supabase-side property is `avatar_url` (OAuth providers auto-fill it);
      // product-side calls it "profile picture". Prefer our own key, fall back
      // to the Supabase default so OAuth users see their existing picture.
      const meta = data?.user?.user_metadata;
      setProfilePictureUrl(meta?.[PROFILE_PICTURE_KEY] || meta?.avatar_url || '');
    });
  }, []);

  const handleChangeProfilePicture = async () => {
    if (uploadingPicture) return;
    setUploadingPicture(true);
    try {
      const url = await pickAndUploadProfilePicture();
      if (url) setProfilePictureUrl(url);
    } catch (err) {
      console.error('Failed to update profile picture:', err);
      alert(err?.message || 'Failed to update profile picture');
    } finally {
      setUploadingPicture(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-6xl">
      <div>
        <h3 className="text-lg font-medium text-label mb-1">Account Settings</h3>
        <p className="text-sm text-label-secondary">Update your profile details, private information, and preferences.</p>
      </div>

      {/* 2-col layout (md+): Account left / Preferences right
       *   Mobile (single col): Account stacks above Preferences. */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

        {/* ── Left: Account info ────────────────────────────── */}
        <section className="space-y-6">
          <div className="flex items-center gap-6 pb-6 border-b border-background-tertiary">
            <button
              type="button"
              onClick={handleChangeProfilePicture}
              disabled={uploadingPicture}
              aria-label="Change profile picture"
              className="relative w-20 h-20 rounded-full overflow-hidden flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity disabled:opacity-60"
            >
              {profilePictureUrl ? (
                <img src={profilePictureUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center">
                  <UserCircle size={44} weight="fill" className="text-white" />
                </div>
              )}
              {uploadingPicture && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                </div>
              )}
            </button>
            <div>
              <button
                onClick={handleChangeProfilePicture}
                disabled={uploadingPicture}
                className="px-4 py-2 bg-background-secondary border border-background-tertiary text-label rounded-xl text-sm font-medium hover:border-label-quaternary transition-colors cursor-pointer mb-2 disabled:opacity-60"
              >
                {uploadingPicture ? 'Uploading…' : 'Change profile picture'}
              </button>
              <p className="text-xs text-label-secondary">JPG, PNG or WebP. Auto-cropped to a square.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-label">Display Name</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2.5 bg-background-secondary border border-background-tertiary rounded-xl text-label focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-label">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 bg-background-secondary border border-background-tertiary rounded-xl text-label focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button className="px-5 py-2.5 bg-accent text-white rounded-xl text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer">
              Save Changes
            </button>
            <button className="px-5 py-2.5 border border-transparent text-label-secondary hover:bg-background-secondary rounded-xl text-sm font-medium transition-colors cursor-pointer">
              Cancel
            </button>
          </div>
        </section>

        {/* ── Right: Preferences (inlined from former PreferencesView) ── */}
        <section className="space-y-6">
          <div>
            <h4 className="text-sm font-semibold text-label uppercase tracking-wider mb-1">Preferences</h4>
            <p className="text-xs text-label-secondary">Customize your Uvera experience.</p>
          </div>

          {/* Theme Settings */}
          <div className="bg-background-secondary border border-background-tertiary rounded-2xl p-5">
            <h5 className="text-sm font-medium text-label mb-3">Appearance</h5>
            <div className="flex gap-3 relative">
              {['system', false, true].map(mode => {
                const isActive = darkMode === mode;
                const label = mode === 'system' ? 'System' : mode ? 'Dark' : 'Light';
                return (
                  <button
                    key={String(mode)}
                    onClick={() => setDarkMode && setDarkMode(mode)}
                    className={`flex-1 py-3 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                      isActive
                        ? 'bg-background border-accent text-accent shadow-sm'
                        : 'bg-background hover:bg-background-tertiary border-background-tertiary text-label-secondary'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Playback Settings */}
          <div className="bg-background-secondary border border-background-tertiary rounded-2xl p-5">
            <h5 className="text-sm font-medium text-label mb-4">Playback & Audio</h5>
            <label className="flex items-center justify-between cursor-pointer group gap-4">
              <div className="min-w-0">
                <div className="text-sm font-medium text-label group-hover:text-accent transition-colors">Start videos muted</div>
                <div className="text-xs text-label-secondary mt-0.5">Videos will not auto-play audio until clicked.</div>
              </div>
              <div className={`relative w-11 h-6 flex-shrink-0 rounded-full transition-colors duration-300 ${isMuted ? 'bg-accent' : 'bg-background-tertiary'}`}>
                <div className={`absolute top-1 bottom-1 w-4 bg-white rounded-full transition-transform duration-300 ${isMuted ? 'translate-x-6' : 'translate-x-1'}`} />
              </div>
              <input
                type="checkbox"
                className="hidden"
                checked={isMuted || false}
                onChange={(e) => setIsMuted && setIsMuted(e.target.checked)}
              />
            </label>
          </div>

          {/* Localization Settings */}
          <div className="bg-background-secondary border border-background-tertiary rounded-2xl p-5">
            <h5 className="text-sm font-medium text-label mb-4">Language & Region</h5>
            <div className="space-y-1.5 w-full">
              <select className="w-full px-4 py-2.5 bg-background border border-background-tertiary rounded-xl text-label focus:outline-none focus:border-accent transition-all cursor-pointer appearance-none">
                <option value="en">English (US)</option>
                <option value="zh">中文 (Simplified)</option>
                <option value="ja">日本語 (Japanese)</option>
              </select>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}

/**
 * Help Center — master-detail（2026-05-07 方案）：
 * 左 1/3：5 个分类 cards（What's New 在最上，默认选中）
 * 右 2/3：根据选中项渲染对应内容
 * Release notes 来源 public/release-notes.json（编辑后 `npm run build` 会
 * 把最新条目镜像到 version.json 供 in-app update prompt 使用）。
 */
/* Humanize a category slug for the left-nav display.
 * 'getting-started' → 'Getting Started'   'billing' → 'Billing' */
const titleizeCategory = (slug) => {
  if (!slug) return '';
  return slug.split(/[-_]/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
};

/* Help article body renderer — uses react-markdown so we get full
 * CommonMark coverage (headings, blockquotes, code blocks, tables,
 * inline code, etc.) for free instead of the brittle handwritten
 * parser we had pre-2026-05-12. Tailwind classes via the `components`
 * map keep visual style consistent with the rest of Help Center.
 *
 * Security: react-markdown disables raw HTML by default, so admin-
 * authored content can't inject <script> via the body field.
 * Links open in a new tab + rel="noopener" to protect window.opener. */
const HELP_MARKDOWN_COMPONENTS = {
  p:      ({ node, ...props }) => <p className="text-sm text-label-secondary leading-relaxed" {...props} />,
  ul:     ({ node, ...props }) => <ul className="space-y-1 list-disc pl-5 text-sm text-label-secondary leading-relaxed" {...props} />,
  ol:     ({ node, ...props }) => <ol className="space-y-1 list-decimal pl-5 text-sm text-label-secondary leading-relaxed" {...props} />,
  li:     ({ node, ...props }) => <li className="leading-relaxed" {...props} />,
  strong: ({ node, ...props }) => <strong className="font-semibold text-label" {...props} />,
  em:     ({ node, ...props }) => <em className="italic" {...props} />,
  h1:     ({ node, ...props }) => <h2 className="text-base font-semibold text-label mt-3" {...props} />,
  h2:     ({ node, ...props }) => <h3 className="text-sm font-semibold text-label mt-3" {...props} />,
  h3:     ({ node, ...props }) => <h4 className="text-sm font-semibold text-label-secondary mt-3" {...props} />,
  a:      ({ node, ...props }) => <a className="text-indigo-600 dark:text-indigo-400 hover:underline" target="_blank" rel="noopener noreferrer" {...props} />,
  code:   ({ node, inline, ...props }) =>
            inline
              ? <code className="px-1 py-0.5 rounded bg-background-tertiary text-label font-mono text-[12px]" {...props} />
              : <code className="block p-3 rounded-lg bg-background-tertiary text-label font-mono text-[12px] overflow-x-auto" {...props} />,
  blockquote: ({ node, ...props }) => <blockquote className="border-l-2 border-label-quaternary pl-3 text-sm text-label-tertiary italic" {...props} />,
};

function renderArticleBody(text) {
  if (!text) return null;
  return (
    <ReactMarkdown components={HELP_MARKDOWN_COMPONENTS}>
      {String(text)}
    </ReactMarkdown>
  );
}

function HelpView() {
  const [releases, setReleases] = useState(null);
  const [releasesError, setReleasesError] = useState(null);
  const [articles, setArticles] = useState([]);
  const [articlesError, setArticlesError] = useState(null);
  const [activeItem, setActiveItem] = useState('whats-new'); // default selection
  /* What's New: 最近 5 条；single-select accordion — 同时只能 1 条展开，
   *  默认最新一条展开。点击其他条 → 当前条自动折叠。 */
  const [expandedVersion, setExpandedVersion] = useState(null);

  // Once releases load, expand the latest version by default.
  useEffect(() => {
    if (releases && releases.length > 0) {
      setExpandedVersion(releases[0].version);
    }
  }, [releases]);

  const toggleVersion = (version) => {
    setExpandedVersion(prev => prev === version ? null : version);
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`/release-notes.json?t=${Date.now()}`)
      .then((r) => r.ok ? r.json() : Promise.reject(`HTTP ${r.status}`))
      .then((data) => { if (!cancelled) setReleases(data.releases || []); })
      .catch((e) => { if (!cancelled) setReleasesError(String(e)); });

    // Fetch admin-managed help articles. The Worker endpoint is public
    // (only published rows) — no auth header needed.
    fetch('/api/help/articles')
      .then((r) => r.ok ? r.json() : Promise.reject(`HTTP ${r.status}`))
      .then((data) => { if (!cancelled && data.success) setArticles(data.articles || []); })
      .catch((e) => { if (!cancelled) setArticlesError(String(e)); });

    return () => { cancelled = true; };
  }, []);

  // Build the left-nav items: pin "What's New" at top, then categories
  // from DB articles grouped+counted.
  const helpItems = React.useMemo(() => {
    /* Order:
     *   1. What's New (pinned top, static — release-notes.json)
     *   2. Dynamic categories sorted alpha,但 'about-us' 强制 pinned 在末尾
     *   3. (About Us) pinned bottom if 'about-us' category 存在
     * 这样最终 layout 与 Leon 2026-05-07 原意一致 (about-us 第 5 位),不被
     * 后续 DB-backed 重构打乱。 */
    const items = [
      { id: 'whats-new', title: "What's New", desc: 'Latest updates' },
    ];
    const byCategory = {};
    for (const a of articles) {
      if (!byCategory[a.category]) byCategory[a.category] = [];
      byCategory[a.category].push(a);
    }
    const PINNED_LAST = new Set(['about-us']);
    const otherCats   = Object.keys(byCategory).filter(c => !PINNED_LAST.has(c)).sort();
    const lastCats    = Object.keys(byCategory).filter(c =>  PINNED_LAST.has(c));
    [...otherCats, ...lastCats].forEach(cat => {
      items.push({
        id: cat,
        title: titleizeCategory(cat),
        desc: `${byCategory[cat].length} article${byCategory[cat].length === 1 ? '' : 's'}`,
        articles: byCategory[cat],
      });
    });
    return items;
  }, [articles]);

  const activeCategoryItem = helpItems.find(i => i.id === activeItem && i.id !== 'whats-new');

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-6xl">
      {/* Page header — title 左 · Contact Support CTA 右 */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-medium text-label leading-tight">Help Center</h3>
          <p className="text-xs text-label-secondary mt-0.5">Find answers and get support from our team.</p>
        </div>
        <button className="flex-shrink-0 whitespace-nowrap px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium transition-colors cursor-pointer">
          Contact Support
        </button>
      </div>

      {/* ── master-detail layout (md+): nav 1/3 left · content 2/3 right
       *    Mobile (single col): nav stacks above content. */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

        {/* ── Left nav: What's New (pinned) + categories from DB ── */}
        <aside className="space-y-2">
          {helpItems.map(item => {
            const isActive = activeItem === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveItem(item.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl border transition-colors cursor-pointer ${
                  isActive
                    ? 'border-accent bg-accent/5'
                    : 'border-background-tertiary bg-background-secondary hover:border-label-quaternary'
                }`}
              >
                <h4 className={`text-sm font-medium transition-colors ${isActive ? 'text-accent' : 'text-label'}`}>
                  {item.title}
                </h4>
                <p className="text-xs text-label-secondary leading-relaxed truncate mt-0.5">{item.desc}</p>
              </button>
            );
          })}
          {articlesError && (
            <div className="px-4 py-3 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              Couldn't load articles: {articlesError}
            </div>
          )}

          {/* ── Terms & Legal — placed under help nav items (2026-05-12)
                Dedicated routes /terms /privacy /content-license remain SoT
                (LegalPage 渲染 public/legal/*.md). 这里只是 link 入口。 */}
          <div className="pt-4 mt-2 border-t border-background-tertiary space-y-0.5">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-label-tertiary mb-2 px-3 pt-2">
              Terms & Legal
            </p>
            {[
              { label: 'Terms of Service',  path: '/terms'           },
              { label: 'Privacy Policy',    path: '/privacy'         },
              { label: 'Content License',   path: '/content-license' },
            ].map(l => (
              <a
                key={l.path}
                href={l.path}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3 py-2 text-sm text-label-secondary hover:text-label hover:bg-background-secondary rounded-lg transition-colors cursor-pointer"
              >
                <span>{l.label}</span>
                <ArrowSquareOut size={12} className="text-label-tertiary" />
              </a>
            ))}
          </div>
        </aside>

        {/* ── Right detail: content for the selected item.
         *    Desktop: 独立 max-h scroll,bottom 与左 Settings sidebar border-r
         *    底部对齐 (= viewport - 80 NavBar - 64 SettingsPage pb-16 - section top
         *    offset ≈ 240)。Mobile: 跟随页面整体滚动。
         *    2026-05-12 v2: rounded-b-2xl + 微 bg-secondary/30 给独立容器视觉
         *    边界,scroll 时底部圆角可见。 */}
        <section className="md:col-span-2 space-y-4 md:max-h-[calc(100vh-240px)] md:overflow-y-auto md:rounded-b-2xl md:bg-background-secondary/30 md:p-3 md:pb-6 md:pr-2">
          {/* What's New: render release notes */}
          {activeItem === 'whats-new' && (
            <>
              {releasesError && (
                <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
                  Couldn't load release notes: {releasesError}
                </div>
              )}

              {!releases && !releasesError && (
                <div className="text-sm text-label-tertiary">Loading…</div>
              )}

              {releases && releases.length === 0 && (
                <div className="text-sm text-label-tertiary">No release notes yet.</div>
              )}

              {/* Show only the most recent 5 releases. Latest expanded by default
               *  (effect on releases load); others collapse — click header to toggle. */}
              {releases && releases.slice(0, 5).map((rel, idx) => {
                const isExpanded = expandedVersion === rel.version;
                const hasHighlights = rel.highlights && rel.highlights.length > 0;
                return (
                  <article
                    key={rel.version}
                    className="rounded-2xl border border-background-tertiary bg-background-secondary overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleVersion(rel.version)}
                      aria-expanded={isExpanded}
                      className="w-full text-left p-3.5 flex items-start gap-3 hover:bg-background-tertiary/40 transition-colors cursor-pointer"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-3 mb-1 flex-wrap">
                          <span className="text-xs font-mono text-label-tertiary tracking-wider">v{rel.version}</span>
                          <span className="text-[11px] text-label-quaternary">{rel.date}</span>
                          {idx === 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                              Latest
                            </span>
                          )}
                        </div>
                        <h5 className="text-sm font-medium text-label leading-tight">{rel.title}</h5>
                      </div>
                      {hasHighlights && (
                        <CaretDown
                          size={16}
                          className={`flex-shrink-0 mt-1 text-label-tertiary transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                        />
                      )}
                    </button>
                    {isExpanded && hasHighlights && (
                      <ul className="space-y-1.5 px-3.5 pb-3.5">
                        {rel.highlights.map((h, i) => (
                          <li key={i} className="flex gap-2 text-sm text-label-secondary leading-relaxed">
                            <span className="text-accent flex-shrink-0">·</span>
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
            </>
          )}

          {/* Category articles — list of Q&A entries.
              Admin-managed via /api/admin/help/articles. */}
          {activeItem !== 'whats-new' && activeCategoryItem && activeCategoryItem.articles.length > 0 && (
            <>
              {activeCategoryItem.articles.map(article => (
                <article
                  key={article.id}
                  className="rounded-2xl border border-background-tertiary bg-background-secondary p-5 space-y-3"
                >
                  <h5 className="text-base font-medium text-label">{article.title}</h5>
                  <div className="space-y-3">
                    {renderArticleBody(article.body)}
                  </div>
                </article>
              ))}
            </>
          )}

          {/* Fallback: category exists in nav but somehow no articles
              (race condition between nav build and re-render). */}
          {activeItem !== 'whats-new' && (!activeCategoryItem || activeCategoryItem.articles.length === 0) && (
            <div className="rounded-2xl border border-dashed border-background-tertiary bg-background-secondary/50 p-8 text-center">
              <p className="text-sm text-label-secondary mb-1">No articles in this category yet.</p>
              <p className="text-xs text-label-tertiary">
                If you need help right now, click <span className="font-medium text-indigo-600 dark:text-indigo-400">Contact Support</span> above.
              </p>
            </div>
          )}
        </section>

      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────
 * §2026-05-25 fei v2 — UcoinsBriefCard (drama-pay)
 *
 * Shows current U-Coins balance + "去充值" link to /subscription?tab=ucoins.
 * The actual top-up UI lives on SubscriptionPage's U-Coins tab now
 * (单一支付入口 per fei's call).
 *
 * Kept the bigger UcoinsWalletSection below for legacy reference but
 * unused — can delete in cleanup commit.
 * ────────────────────────────────────────────────────────────────────── */
function UcoinsBriefCard() {
  const [balance, setBalance] = useState(null);
  useEffect(() => {
    let cancelled = false;
    fetchWalletBalance()
      .then(w => { if (!cancelled) setBalance(w?.ucoins ?? 0); })
      .catch(() => { if (!cancelled) setBalance(0); });
    return () => { cancelled = true; };
  }, []);
  return (
    <div className="rounded-2xl border border-background-tertiary p-6 bg-background-secondary flex flex-col md:flex-row items-center gap-6 justify-between">
      <div className="flex items-center gap-5 w-full md:w-auto">
        <div className="w-14 h-14 rounded-full bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
          <Coin size={28} weight="fill" className="text-amber-500" />
        </div>
        <div>
          <div className="text-sm text-label-secondary font-medium mb-1">U-Coins (短剧解锁)</div>
          <div className="text-3xl font-semibold text-label">
            {balance === null ? '—' : balance.toLocaleString()} <span className="text-base text-label-tertiary font-normal">U-Coins</span>
          </div>
        </div>
      </div>
      <a
        href="/subscription?tab=ucoins"
        className="w-full md:w-auto px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-white rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap text-center"
      >
        充值 U-Coins
      </a>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────
 * §2026-05-25 fei (deprecated) — UcoinsWalletSection
 *
 * Embedded inside WalletView. Now superseded by UcoinsBriefCard above
 * + the U-Coins tab on SubscriptionPage. Kept here as dead code in case
 * we need the inline pack grid back. Safe to delete in cleanup.
 * ────────────────────────────────────────────────────────────────────── */
// eslint-disable-next-line no-unused-vars
function UcoinsWalletSection() {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState(null);
  const [packages, setPackages] = useState([]);
  const [checkingOut, setCheckingOut] = useState(null);
  const [error, setError] = useState(null);
  const [showAllTx, setShowAllTx] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [w, p] = await Promise.all([
          fetchWalletBalance().catch(() => ({ ucoins: 0, lifetime_purchased: 0, lifetime_spent: 0, recent_tx: [] })),
          fetchUcoinsPackages(),
        ]);
        if (cancelled) return;
        setWallet(w);
        setPackages(p);
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleBuyPack = async (pkg) => {
    setCheckingOut(pkg.id);
    setError(null);
    try {
      const res = await createUcoinsCheckout({ packageId: pkg.id });
      if (res.session_url) {
        window.location.href = res.session_url;
      } else {
        throw new Error('No session URL returned');
      }
    } catch (e) {
      setError(e.message);
      setCheckingOut(null);
    }
  };

  const recentTx = wallet?.recent_tx || [];
  const visibleTx = showAllTx ? recentTx : recentTx.slice(0, 5);

  if (loading) {
    return (
      <div className="rounded-2xl border border-background-tertiary p-6 bg-background-secondary flex items-center justify-center gap-3 text-label-tertiary">
        <CircleNotch size={18} className="animate-spin" /> 加载 U-Coins 钱包…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Balance card — same shape as the Token Balance card above */}
      <div className="rounded-2xl border border-background-tertiary p-6 bg-background-secondary flex flex-col md:flex-row items-center gap-6 justify-between">
        <div className="flex items-center gap-5 w-full md:w-auto">
          <div className="w-14 h-14 rounded-full bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
            <Coin size={28} weight="fill" className="text-amber-500" />
          </div>
          <div>
            <div className="text-sm text-label-secondary font-medium mb-1">U-Coins (短剧解锁)</div>
            <div className="text-3xl font-semibold text-label">
              {(wallet?.ucoins || 0).toLocaleString()} <span className="text-base text-label-tertiary font-normal">U-Coins</span>
            </div>
            <div className="text-[11px] text-label-tertiary mt-1 tabular-nums">
              累计充值 {wallet?.lifetime_purchased || 0} · 累计消费 {wallet?.lifetime_spent || 0}
            </div>
          </div>
        </div>
      </div>

      {/* Top-up packages */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-label uppercase tracking-wider">充值档位</h4>
        {error && (
          <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {packages.map(pkg => {
            const isFirstChargeOnly = pkg.first_charge;
            const isProcessing = checkingOut === pkg.id;
            return (
              <button
                key={pkg.id}
                onClick={() => handleBuyPack(pkg)}
                disabled={isProcessing || !!checkingOut}
                className={`relative px-4 py-4 rounded-xl border transition-all text-left ${
                  isFirstChargeOnly
                    ? 'border-accent bg-accent/5 hover:bg-accent/10'
                    : 'border-background-tertiary bg-background-secondary hover:border-accent hover:bg-accent/5'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isFirstChargeOnly && (
                  <span className="absolute -top-2 left-3 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-accent text-white rounded">
                    首充翻倍
                  </span>
                )}
                <div className="flex items-center gap-1.5 mb-2">
                  <Coin size={16} weight="fill" className="text-amber-500" />
                  <span className="text-lg font-semibold text-label tabular-nums">{pkg.ucoins}</span>
                  <span className="text-xs text-label-tertiary">U-Coins</span>
                </div>
                {pkg.bonus > 0 && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 mb-1">
                    含 {pkg.bonus} 赠送
                  </p>
                )}
                <p className="text-sm font-medium text-label">
                  ${(pkg.price_cents / 100).toFixed(2)}
                </p>
                {isProcessing && (
                  <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-xl">
                    <CircleNotch size={20} className="animate-spin text-accent" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-label-tertiary">
          100 U-Coins ≈ $0.99。所有支付通过 Stripe 处理。自动续费默认关闭。
        </p>
      </div>

      {/* Transaction list */}
      {recentTx.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-label uppercase tracking-wider">U-Coins 流水</h4>
          <div className="space-y-1">
            {visibleTx.map(tx => (
              <div
                key={tx.id || `${tx.created_at}-${tx.amount}`}
                className="flex items-center justify-between px-4 py-3 rounded-lg border border-background-tertiary bg-background-secondary"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-label truncate">{tx.description || tx.tx_type}</p>
                  <p className="text-[11px] text-label-tertiary">
                    {tx.created_at ? new Date(tx.created_at).toLocaleString('zh-CN', {
                      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                    }) : ''}
                  </p>
                </div>
                <div className={`font-semibold tabular-nums ml-3 ${
                  tx.amount > 0 ? 'text-emerald-600 dark:text-emerald-400'
                  : tx.amount < 0 ? 'text-label'
                  : 'text-label-tertiary'
                }`}>
                  {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                  {tx.amount === 0 && '·'}
                </div>
              </div>
            ))}
          </div>
          {recentTx.length > 5 && (
            <button
              onClick={() => setShowAllTx(s => !s)}
              className="text-xs text-label-secondary hover:text-label flex items-center gap-1"
            >
              {showAllTx ? <>收起 <CaretDown size={12} className="rotate-180" /></> : <>展开全部 ({recentTx.length}) <CaretDown size={12} /></>}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
