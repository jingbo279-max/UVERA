import React, { useState, useEffect } from 'react';
import { supabase, getUserProfile } from '../api/supabaseClient';
import {
  Crown, RocketLaunch, Lightning, Star, Sparkle,
  Check, ArrowSquareOut, CaretRight, CaretDown, Gear, X,
  Coin, CircleNotch,
} from '@phosphor-icons/react';
import Footer from '../components/Footer.jsx';
import BackButton from '../design-system/composites/BackButton.jsx';
/* §2026-05-25 fei — Ucoin tab (drama-pay topup) lives on this page now */
import { fetchWalletBalance, createUcoinsCheckout } from '../api/dramaPayService';
import useUcoinsWallet from '../hooks/useUcoinsWallet';

/* ─── Pricing data ───
 * `price` is the per-month figure for both billings (yearly tab renders the
 * annual total = price * 12). `save` is the dollar amount saved per year on
 * yearly billing vs. paying monthly. Stripe / payment gateway price IDs are
 * the backend source of truth and must be kept in sync separately.
 */
const PRICES = {
  monthly: { starter: { price: 25, save: null }, creator: { price: 69, save: null }, studio: { price: 189, save: null } },
  yearly:  { starter: { price: 20, save: 60 },   creator: { price: 55, save: 168 },  studio: { price: 151, save: 456 } },
};

/* §2026-06-06 — tier 等级序(用于 CTA 判定 Upgrade/Downgrade)。lite 是一次性
 * top-up(非订阅档,功能等同 free),不参与升/降级文案 —— 始终「Get Lite」。 */
const TIER_ORDER = { free: 0, lite: 1, starter: 2, creator: 3, studio: 4 };

/* 2026-05-15 — features rewritten to reflect the ACTUAL tier differences
 * codified in src/data/plans.js PLAN_LIMITS. Removed bogus claims that
 * never shipped (lip sync, CapCut export, NanoBanana, voice cloning).
 * Real tier gates are: video resolution, AI model access (Seedance Fast
 * vs Pro), Actor allowance, watermark, Series/Flow editor.
 */
const PLANS = [
  {
    id: 'free',
    name: 'Free',
    icon: Star,
    color: 'text-label-secondary',
    accent: 'stone',
    isFree: true,
    credits: '6 tokens / day',
    gen: null,
    desc: 'Free access to basic features',
    features: [
      '480p video output',
      '1 Actor',
      'Seedance 2.0 Fast model',
      'Watermarked output (uvera.ai)',
      '6 daily login tokens + 20 welcome tokens',
    ],
  },
  /* 2026-05-08 Leon — Lite intro plan ($3.99 / 100 tokens).
   * 2026-05-09 费 — pivoted from "paid trial that auto-converts to Starter"
   * to a clean ONE-TIME purchase: $3.99 buys 100 tokens, no subscription,
   * no trial, no auto-conversion. Stripe mode='payment'. Webhook handles
   * checkout.session.completed → grants tokens + sets tier='lite'.
   * User can re-buy Lite or upgrade to a recurring plan whenever.
   * 2026-05-15 — copy honest about scope: Lite is purely additive tokens,
   * NOT a feature unlock. Per PLAN_LIMITS, tier='lite' falls back to
   * free limits (480p, watermark, 1 Actor). Re-buy ladder: $3.99 → $5.99 → $7.99
   * with time-decay cooldown (see lite_price_cooldown_hours in system_settings).
   */
  {
    id: 'lite',
    name: 'Lite',
    icon: Sparkle,
    color: 'text-indigo-500 dark:text-indigo-400',
    accent: 'indigo',
    isFree: false,
    isOneTime: true,
    oneTimePrice: 3.99,
    backendReady: true,
    credits: '100 tokens · one-time',
    gen: null,
    desc: 'One-time top-up · no recurring charge',
    features: [
      '100 tokens added to your balance (no expiry)',
      'Pay once — no auto-renewal',
      'Re-buy anytime: $3.99 → $5.99 → $7.99',
      'Subscription tier (Free / Starter / etc.) unchanged',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    icon: Lightning,
    color: 'text-blue-600 dark:text-blue-400',
    accent: 'blue',
    isFree: false,
    credits: '500 tokens / month',
    gen: null,
    desc: null,
    features: [
      '720p video output',
      '2 Actors',
      'Seedance 2.0 Pro model',
      'No watermark',
      '500 monthly tokens + 6 daily login tokens',
      // §2026-05-25 fei Phase 2 — drama membership benefit. Per
      //   system_settings.drama_member_tiers, starter+ counts as drama
      //   member: free access to series where member_free=true.
      '短剧会员:可免费观看标记 "会员免费" 的付费剧集',
    ],
  },
  {
    id: 'creator',
    name: 'Creator',
    icon: RocketLaunch,
    color: 'text-violet-600 dark:text-violet-400',
    accent: 'violet',
    isFree: false,
    credits: '1,500 tokens / month',
    gen: null,
    desc: null,
    popular: true,
    features: [
      '1080p video output',
      '3 Actors',
      'Seedance 2.0 Pro model',
      'No watermark',
      'Series creation enabled',
      '1,500 monthly tokens + 6 daily login tokens',
      '短剧会员:可免费观看标记 "会员免费" 的付费剧集',
    ],
  },
  {
    id: 'studio',
    name: 'Studio',
    icon: Crown,
    color: 'text-amber-600 dark:text-amber-400',
    accent: 'amber',
    isFree: false,
    credits: '5,000 tokens / month',
    gen: null,
    desc: null,
    features: [
      '1080p video output today · 4K upscale pipeline in development',
      '4 Actors',
      'Seedance 2.0 Pro model',
      'No watermark',
      'Series + Flow editor (full creative control)',
      '5,000 monthly tokens + 6 daily login tokens',
      '短剧会员:可免费观看标记 "会员免费" 的付费剧集',
    ],
  },
];

/* 2026-05-15 — desc rewritten alongside PLANS features. Headlines mention
 * concrete unlocks (resolution + model + Series/Flow) instead of bogus
 * shipped-never features. */
const CTA_COPY = {
  free:     { label: "You're on the free plan",  heading: 'Claim 6 tokens every day · upgrade for monthly bulk',  desc: 'Free includes a 20-token welcome gift plus 6 daily tokens you can claim with one tap. Output is 480p with a uvera.ai watermark. Upgrade for higher resolution (up to 1080p today, 4K upscale in development), the Seedance 2.0 Pro model, and watermark-free output.', btn: 'Explore plans →', disabled: true },
  lite:     { label: 'Buy Lite — $3.99',          heading: '100 tokens · one-time purchase',                       desc: 'A simple top-up: 100 tokens added to your balance, no recurring charge, no auto-conversion. Buy again anytime (price climbs $3.99 → $5.99 → $7.99 then resets after a 3h cooldown). Your subscription tier and feature limits stay the same — upgrade to a monthly plan if you want higher resolution or no watermark.', btn: 'Buy 100 tokens — $3.99', disabled: false },
  starter:  { label: 'Upgrade to Starter',        heading: '720p output · Seedance 2.0 Pro · $25/mo',              desc: '500 tokens each month plus 6 daily login tokens. Unlocks 720p output, the Seedance 2.0 Pro model, and watermark-free export. Higher Actor allowance (2 Actors).', btn: 'Upgrade to Starter →', disabled: false },
  creator:  { label: 'Upgrade to Creator',         heading: '1080p output · Series creation · $69/mo',            desc: '1,500 tokens each month plus 6 daily login tokens. 1080p output, Seedance 2.0 Pro model, watermark-free export, plus Series creation. Higher allowance (3 Actors).', btn: 'Upgrade to Creator →', disabled: false },
  studio:   { label: 'Upgrade to Studio',          heading: '1080p · Series + Flow · $189/mo',                   desc: '5,000 tokens each month plus 6 daily login tokens — top tier: 1080p output today (4K upscale pipeline currently in development), full Series + Flow editor, Seedance 2.0 Pro model, and the highest Actor allowance (4 Actors).', btn: 'Upgrade to Studio →', disabled: false },
};

/* ─── Component ─── */
export default function SubscriptionPage({ isSmallScreen, currentTier: initialTier = 'free', embedded = false, modal = false, onClose }) {
  const [billing, setBilling] = useState('monthly');
  const [selectedPlan, setSelectedPlan] = useState('creator');
  const [credits, setCredits] = useState(0);
  const [currentTier, setCurrentTier] = useState(initialTier);
  const [isProcessing, setIsProcessing] = useState(false);

  /* §2026-05-25 fei — Tab switcher between subscription topup and
   * Ucoin topup. Auto-select logic:
   *   1. URL ?tab=ucoins / ?tab=subscription  — explicit wins (used by
   *      the /wallet redirect + the PaywallModal's success_url)
   *   2. User tier is paid (starter/creator/studio/lite) → 'subscription'
   *      (likely came here to manage existing plan)
   *   3. Otherwise → 'subscription' (default tab for first-time visitors)
   *
   * Settled after currentTier + URL are known, so the auto-pick only
   * fires once on mount. User can still flip tabs manually after. */
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('tab');
      if (p === 'ucoins' || p === 'subscription') return p;
    }
    return 'subscription';
  });
  // Re-pick once the live tier comes in (overrides default unless URL set)
  const [tabAutoPicked, setTabAutoPicked] = useState(false);
  useEffect(() => {
    if (tabAutoPicked) return;
    if (typeof window !== 'undefined') {
      const urlTab = new URLSearchParams(window.location.search).get('tab');
      if (urlTab) { setTabAutoPicked(true); return; }
    }
    if (currentTier && currentTier !== 'free') {
      setActiveTab('subscription');
    }
    setTabAutoPicked(true);
  }, [currentTier, tabAutoPicked]);

  // §2026-05-14 Lite tiered pricing — next-purchase price depends on
  // user's history. Fetched from /api/lite/next-price on mount.
  const [liteNextPrice, setLiteNextPrice] = useState({
    tier: 1, priceUsd: 3.99, completedCount: 0,
  });

  // §2026-05-14 Checkout success banner — shows when ?checkout=success in URL.
  // null = no banner; 'pending'|'confirmed'|'timeout' = visible.
  const [checkoutSuccess, setCheckoutSuccess] = useState(null);

  useEffect(() => {
    getUserProfile().then(profile => {
      setCredits(profile.credits);
      setCurrentTier(profile.tier);
    });

    // Fetch Lite tier price (only matters if user is considering Lite).
    // Fail-safe: if endpoint errors, the existing $3.99 default stays.
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const r = await fetch('/api/lite/next-price', {
          headers: { 'Authorization': `Bearer ${session.access_token}` }
        });
        if (r.ok) {
          const data = await r.json();
          if (data.tier && data.priceUsd) {
            setLiteNextPrice({
              tier: data.tier,
              priceUsd: data.priceUsd,
              completedCount: data.completedCount || 0,
            });
          }
        }
      } catch { /* keep default $3.99 */ }
    })();

    // After Stripe Checkout, the user lands at /subscription?checkout=success.
    // Show a banner + poll user profile so user sees tokens arrive.
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkout') === 'success') {
      setCheckoutSuccess({ phase: 'pending', baselineCredits: 0 });
      // Capture baseline credits, then poll for the bump.
      getUserProfile().then(baseline => {
        const baselineCredits = baseline.credits;
        let attempts = 0;
        const maxAttempts = 10;  // 10 × 1.5s = 15s budget
        const pollId = setInterval(async () => {
          attempts += 1;
          try {
            await supabase.auth.refreshSession();  // pick up fresh JWT
          } catch {}
          const p = await getUserProfile();
          if (p.credits > baselineCredits) {
            clearInterval(pollId);
            setCredits(p.credits);
            setCurrentTier(p.tier);
            setCheckoutSuccess({
              phase: 'confirmed',
              addedTokens: p.credits - baselineCredits,
              tier: p.tier,
            });
            setTimeout(() => setCheckoutSuccess(null), 6000);
            return;
          }
          if (attempts >= maxAttempts) {
            clearInterval(pollId);
            setCheckoutSuccess({ phase: 'timeout' });
          }
        }, 1500);
      });
      // Clean up the URL query so banner doesn't re-trigger on F5.
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleCheckout = async (planOverride) => {
    // §2026-06-06 — 支持按指定 plan 直接结账(embedded Wallet 右栏每卡 CTA)。
    //   兼容旧调用 onClick={handleCheckout}(事件对象当参数 → 忽略,回退 selectedPlan)。
    const planId = (typeof planOverride === 'string' ? planOverride : null) || selectedPlan;
    if (planId === 'free') return;

    setIsProcessing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        alert('Please sign in first.');
        setIsProcessing(false);
        return;
      }
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tier: planId, billing }),
      });
      const data = await res.json();

      // §2026-05-14: user already has an active subscription — the worker
      // returns code='EXISTING_SUBSCRIPTION' with a Customer Portal URL
      // instead of a new Checkout Session. Routing through the portal so
      // Stripe handles plan switching correctly (upgrade prorates now,
      // downgrade defers to current period's end — see Customer Portal
      // Subscription settings in Stripe Dashboard).
      if (!data.success && data.code === 'EXISTING_SUBSCRIPTION' && data.portalUrl) {
        // Tell the user what's happening before redirecting so the portal
        // doesn't look like a random Stripe page they didn't ask for.
        alert(
          data.message ||
          'You already have an active subscription. Opening the Customer Portal to switch plans — downgrades take effect at the end of your current billing period.'
        );
        window.location.href = data.portalUrl;
        return;
      }

      if (!data.success) throw new Error(data.errMessage || 'Checkout failed');
      // Hand off to Stripe — Stripe handles payment, redirects back to /subscription
      window.location.href = data.url;
    } catch (e) {
      alert('Checkout failed: ' + e.message);
      setIsProcessing(false);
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
      if (!data.success) throw new Error(data.errMessage || 'Portal session failed');
      window.location.href = data.url;
    } catch (e) {
      alert('Could not open subscription management: ' + e.message);
    }
  };

  // CTA copy override for Lite — actual next-tier price varies per user.
  const cta = React.useMemo(() => {
    const base = CTA_COPY[selectedPlan];
    if (selectedPlan !== 'lite' || !base) return base;
    const usd = liteNextPrice.priceUsd.toFixed(2);
    const tierNote =
      liteNextPrice.tier === 1 ? 'first purchase' :
      liteNextPrice.tier === 2 ? '2nd purchase — price up 50%' :
                                  `${liteNextPrice.completedCount + 1}th purchase — at ceiling`;
    return {
      ...base,
      label: `Buy Lite — $${usd}`,
      heading: `100 tokens · $${usd} (${tierNote})`,
      desc: liteNextPrice.tier === 1
        ? base.desc
        : `${liteNextPrice.tier === 2 ? '2nd' : liteNextPrice.completedCount + 1 + 'th'} Lite top-up costs $${usd}. ` +
          `Consider Starter ($25/mo for 500 tokens, $0.05/token) for ongoing usage — Lite repeat purchases climb in price.`,
      btn: `Buy 100 tokens — $${usd}`,
    };
  }, [selectedPlan, liteNextPrice]);

  // Desktop: align with Discover (MasonryGrid inner section uses 92/56).
  // Mobile: matches MasonryGrid's px-4.
  // modal 模式下用常规内边距(不要整页那种 92px 左缩进);否则对齐 Discover。
  const px = modal ? 'px-5 sm:px-6' : (isSmallScreen ? 'px-4' : 'pl-[92px] pr-[56px]');

  // §2026-06-06 — embedded 变体:供 Settings → Wallet → Subscription tab 右栏复用。
  //   只渲染 billing 切换 + 垂直可展开 plan accordion;每卡右上角「Upgrade to X」直接
  //   结账(handleCheckout(plan.id))/当前套餐显示「Current plan」。不渲染独立页头/
  //   成功 banner/底部 CTA 块(外层 Wallet 提供)。复用 PLANS/PRICES/billing/checkout。
  if (embedded) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-xs font-medium text-label-secondary uppercase tracking-wider">Choose a plan</span>
          <div className="flex bg-background-secondary border border-background-tertiary rounded-full p-[3px]">
            <button onClick={() => setBilling('monthly')} className={`px-3 py-1 rounded-full text-xs transition-all cursor-pointer ${billing === 'monthly' ? 'bg-background text-label font-medium shadow-sm' : 'text-label-secondary hover:text-label'}`}>Monthly</button>
            <button onClick={() => setBilling('yearly')} className={`px-3 py-1 rounded-full text-xs transition-all cursor-pointer flex items-center gap-1.5 ${billing === 'yearly' ? 'bg-background text-label font-medium shadow-sm' : 'text-label-secondary hover:text-label'}`}>
              Yearly
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">20% OFF</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {PLANS.map((plan) => {
            const isSelected = selectedPlan === plan.id;
            const isCurrent = currentTier === plan.id;
            const priceData = !plan.isFree && !plan.isOneTime ? PRICES[billing][plan.id] : null;
            return (
              <div key={plan.id} className={`relative rounded-2xl border transition-all ${isSelected ? 'border-accent bg-accent-bg/30' : isCurrent ? 'border-label-quaternary bg-background-secondary' : 'border-background-tertiary bg-background'}`}>
                {plan.popular && (
                  <span className="absolute -top-2 right-4 px-2 py-0.5 rounded-full text-[10px] font-medium bg-accent text-white z-10">Popular</span>
                )}
                <button type="button" onClick={() => setSelectedPlan(isSelected ? '' : plan.id)} className="w-full flex items-start justify-between gap-3 p-4 text-left cursor-pointer">
                  {/* 左:套餐名(与价格同字号)+ Current plan 徽标紧跟其后 */}
                  <div className="min-w-0 flex items-center gap-2 flex-wrap">
                    <span className="text-lg font-medium text-label">{plan.name}</span>
                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 whitespace-nowrap">Current plan</span>
                    )}
                  </div>
                  {/* 右:价格 + caret;展开时 CTA 显示在价格下方 */}
                  <div className="flex flex-col items-end gap-2 flex-shrink-0">
                    <div className="flex items-center gap-2">
                      {plan.isFree ? (
                        <span className="text-lg font-medium text-label-secondary">Free</span>
                      ) : plan.isOneTime ? (
                        <span className="text-lg font-medium text-label"><span className="text-sm">$</span>{liteNextPrice.priceUsd.toFixed(2)}<span className="text-xs font-normal text-label-secondary"> one-time</span></span>
                      ) : (
                        <span className="text-lg font-medium text-label"><span className="text-sm">$</span>{priceData.price}<span className="text-xs font-normal">/mo</span></span>
                      )}
                      <CaretDown size={16} weight="bold" className={`transition-transform duration-300 ${isSelected ? 'rotate-180 text-accent' : 'text-label-tertiary'}`} />
                    </div>
                    {billing === 'yearly' && priceData?.save && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">Save ${priceData.save}/yr</span>
                    )}
                    {/* CTA:折叠不显示;展开(isSelected)且非当前/非免费时,显示在价格下方 */}
                    {isSelected && !isCurrent && !plan.isFree && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); handleCheckout(plan.id); }} disabled={isProcessing} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-accent text-white hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40 whitespace-nowrap">
                        {isProcessing
                          ? '…'
                          : plan.isOneTime
                            ? `Get ${plan.name}`
                            : `${(TIER_ORDER[plan.id] ?? 0) < (TIER_ORDER[currentTier] ?? 0) ? 'Downgrade' : 'Upgrade'} to ${plan.name}`}
                      </button>
                    )}
                  </div>
                </button>
                <div className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${isSelected ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                  <div className="overflow-hidden min-h-0">
                    <div className="px-4 pb-4 flex flex-col">
                      {plan.credits && <div className="text-[11px] font-medium text-accent mb-0.5">{plan.credits}</div>}
                      {plan.desc && <div className="text-[11px] text-label-secondary mb-2 leading-relaxed">{plan.desc}</div>}
                      <div className="h-px bg-background-tertiary my-2" />
                      <ul className="flex flex-col gap-1.5">
                        {plan.features.map((f, i) => (
                          <li key={i} className="flex items-start gap-1.5 text-[11px] text-label-secondary leading-relaxed">
                            <span className={`w-1 h-1 rounded-full mt-[5px] flex-shrink-0 ${isSelected ? 'bg-accent' : 'bg-label-quaternary'}`} />
                            {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const pageContent = (
    <div className="pb-16">

      {/* ── Checkout success banner ──
       *  Triggered by ?checkout=success in URL (Stripe success_url redirect).
       *  Three phases:
       *    pending — webhook hasn't processed yet, polling profile
       *    confirmed — tokens visible, show count + auto-dismiss 6s
       *    timeout — 15s without credits bump, prompt user to refresh manually
       *  Comment from 2026-05-08 promised this banner but only the data-refresh
       *  was wired; user complained tokens "silently appeared" with no feedback. */}
      {checkoutSuccess && (
        /* 2026-05-14 Leon — top-4 (16px) 让 banner 与 Header (80px desktop / 52px
           mobile) 重叠遮住右侧 Go Studio / Lang / Theme / Mute 按钮。改 top-20
           (80px) = 紧贴 Header 底边,desktop 无缝衔接,mobile 留 28px 透气。
           z-50 (50) < Header overlay z-40 平级但 fixed top:20 与 Header 0..80
           不重叠,Header 控件不再被盖住。 */
        <div className="fixed top-20 right-4 z-50 max-w-md animate-in fade-in slide-in-from-top-2 duration-300">
          <div className={`rounded-xl p-4 shadow-xl border ${
            checkoutSuccess.phase === 'confirmed'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-100'
              : checkoutSuccess.phase === 'timeout'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-100'
                : 'bg-blue-500/15 border-blue-500/40 text-blue-100'
          }`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                {checkoutSuccess.phase === 'pending' && (
                  <>
                    <div className="font-medium text-sm">Payment received</div>
                    <div className="text-xs mt-1 opacity-90">Adding tokens to your account…</div>
                  </>
                )}
                {checkoutSuccess.phase === 'confirmed' && (
                  <>
                    <div className="font-medium text-sm flex items-center gap-1.5">
                      <Check size={14} weight="bold" /> Payment confirmed
                    </div>
                    <div className="text-xs mt-1 opacity-90">
                      +{checkoutSuccess.addedTokens} tokens added · tier: {checkoutSuccess.tier}
                    </div>
                  </>
                )}
                {checkoutSuccess.phase === 'timeout' && (
                  <>
                    <div className="font-medium text-sm">Still processing</div>
                    <div className="text-xs mt-1 opacity-90">
                      Your tokens should appear within a few minutes. Refresh the page or check Settings → Wallet.
                    </div>
                  </>
                )}
              </div>
              <button
                onClick={() => setCheckoutSuccess(null)}
                className="opacity-60 hover:opacity-100 transition-opacity flex-shrink-0"
              >
                <X size={14} weight="bold" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Page header ── */}
      <div className={`${px} pt-6 pb-8`}>
        {!modal && <BackButton className="mb-4" />}
        <p className="text-xs font-semibold text-accent tracking-widest uppercase mb-2">Account</p>
        <h2
          className={`${isSmallScreen ? 'text-3xl' : 'text-4xl'} font-medium text-label tracking-tight`}
          style={{ fontFamily: "'Crimson Pro', 'Georgia', serif" }}
        >
          {activeTab === 'ucoins' ? 'Ucoin 钱包' : 'Subscription'}
        </h2>
        <p className="text-label-tertiary mt-2 text-sm leading-relaxed">
          {activeTab === 'ucoins'
            ? '充值 Ucoin 解锁短剧付费集'
            : 'Manage your plan and tokens'}
        </p>

        {/* §2026-05-25 fei — Tab switcher */}
        <div className="mt-5 inline-flex bg-background-secondary border border-background-tertiary rounded-full p-[3px]">
          <button
            onClick={() => setActiveTab('subscription')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'subscription'
                ? 'bg-background text-label shadow-sm'
                : 'text-label-secondary hover:text-label'
            }`}
          >
            <Crown size={12} weight={activeTab === 'subscription' ? 'fill' : 'regular'} />
            订阅会员 · Subscription
          </button>
          <button
            onClick={() => setActiveTab('ucoins')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'ucoins'
                ? 'bg-background text-label shadow-sm'
                : 'text-label-secondary hover:text-label'
            }`}
          >
            <Coin size={12} weight={activeTab === 'ucoins' ? 'fill' : 'regular'} />
            Ucoin 充值
          </button>
        </div>
      </div>

      {/* §2026-05-25 fei — Ucoin tab body */}
      {activeTab === 'ucoins' && <UcoinsTopupTab px={px} />}

      {/* ── Subscription tab body — original content (only shown when active) ── */}
      {activeTab === 'subscription' && <>

      {/* ── Tokens status ── */}
      <div className={`${px} mb-8`}>
        <div className="rounded-2xl bg-background-secondary border border-background-tertiary p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs text-label-secondary mb-1">
                Tokens remaining
                <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                  One-time gift
                </span>
              </div>
              <div className="text-2xl font-medium text-accent">
                {credits} <span className="text-sm font-normal text-label-secondary"></span>
              </div>
            </div>
            <div className="text-right">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-background-tertiary text-label-secondary">
                {currentTier === 'free' ? 'Basic' : currentTier.charAt(0).toUpperCase() + currentTier.slice(1)} plan
              </span>
              <div className="text-xs text-label-secondary mt-1.5">Free access</div>
            </div>
          </div>

          {/* Progress bar */}
          <div className="h-[5px] bg-background-tertiary rounded-full overflow-hidden">
            <div className="h-full bg-accent rounded-full" style={{ width: '100%' }} />
          </div>
          <p className="text-xs text-label-tertiary mt-2">
            Welcome gift · tokens do not reset — upgrade for daily tokens
          </p>
        </div>
      </div>

      {/* ── Billing toggle ── */}
      <div className={`${px} mb-5`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-label-secondary uppercase tracking-wider">Choose a plan</span>
          <div className="flex bg-background-secondary border border-background-tertiary rounded-full p-[3px]">
            <button
              onClick={() => setBilling('monthly')}
              className={`px-4 py-1.5 rounded-full text-xs transition-all cursor-pointer ${
                billing === 'monthly'
                  ? 'bg-background text-label font-medium shadow-sm'
                  : 'text-label-secondary hover:text-label'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBilling('yearly')}
              className={`px-4 py-1.5 rounded-full text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                billing === 'yearly'
                  ? 'bg-background text-label font-medium shadow-sm'
                  : 'text-label-secondary hover:text-label'
              }`}
            >
              Yearly
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">
                20% OFF
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Plans grid ── */}
      <div className={`${px} mb-8`}>
        <div className={isSmallScreen ? 'flex flex-col gap-2' : 'grid grid-cols-5 gap-2'}>
          {PLANS.map((plan) => {
            const isSelected = selectedPlan === plan.id;
            const isCurrent = currentTier === plan.id;
            /* Lite is a one-time plan (its own price), not in PRICES table. */
            const priceData = !plan.isFree && !plan.isOneTime ? PRICES[billing][plan.id] : null;

            return (
              <button
                key={plan.id}
                onClick={() => setSelectedPlan(plan.id)}
                className={`relative flex flex-col text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-accent bg-accent-bg/30 shadow-sm'
                    : isCurrent
                    ? 'border-label-quaternary bg-background-secondary'
                    : 'border-background-tertiary bg-background hover:border-label-quaternary'
                }`}
              >
                {/* Popular tag */}
                {plan.popular && (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-accent text-white whitespace-nowrap">
                    Popular
                  </span>
                )}

                {/* §2026-06-04 — mobile 折叠箭头(选中即展开,旋转 180°)。absolute 不扰流。 */}
                {isSmallScreen && (
                  <CaretDown
                    size={16} weight="bold"
                    className={`absolute top-4 right-4 transition-transform duration-300 ${isSelected ? 'rotate-180 text-accent' : 'text-label-tertiary'}`}
                  />
                )}

                {/* Plan name */}
                <div className="text-[11px] font-medium uppercase tracking-wider mb-2 text-label-secondary">
                  {plan.name}
                </div>

                {/* Price */}
                {plan.isFree ? (
                  <div className="text-xl font-medium text-label-secondary mb-1">Free</div>
                ) : plan.isOneTime ? (
                  <>
                    <div className="text-xl font-medium text-label mb-0.5">
                      {/* §Lite tiered pricing: show next-tier price from
                          /api/lite/next-price (defaults to plan.oneTimePrice
                          for first-time buyers / fetch failure). */}
                      <span className="text-sm">$</span>{liteNextPrice.priceUsd.toFixed(2)}
                      <span className="text-sm font-normal text-label-secondary"> one-time</span>
                    </div>
                    <div className="text-[11px] text-label-tertiary">
                      {liteNextPrice.tier === 1
                        ? 'No recurring charge'
                        : liteNextPrice.tier === 2
                          ? `Your 2nd top-up · price increases on each repeat`
                          : `Your ${liteNextPrice.completedCount + 1}th top-up · upgrade for better unit price`}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xl font-medium text-label mb-0.5">
                      <span className="text-sm">$</span>{priceData.price}<span className="text-sm font-normal">/mo</span>
                    </div>
                    <div className="text-[11px] text-label-tertiary">
                      {billing === 'yearly' ? 'Billed annually' : 'Billed monthly'}
                    </div>
                    {billing === 'yearly' && priceData.save && (
                      <span className="inline-block mt-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">
                        Save ${priceData.save}/yr
                      </span>
                    )}
                  </>
                )}

                {/* §2026-06-04 — 折叠体(tokens/desc/features):desktop 用 contents
                    透明化 → 始终显示、布局零变化;mobile grid-rows 0fr→1fr 平滑展开,
                    仅选中(=展开)态显示。 */}
                <div className={isSmallScreen
                  ? `grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${isSelected ? 'grid-rows-[1fr] mt-2' : 'grid-rows-[0fr]'}`
                  : 'contents'}>
                <div className={isSmallScreen ? 'overflow-hidden min-h-0 flex flex-col' : 'contents'}>
                {/* Tokens */}
                {plan.credits && (
                  <div className="text-[11px] font-medium text-accent mt-2 mb-0.5">{plan.credits}</div>
                )}
                {plan.gen && (
                  <div className="text-[10px] text-label-quaternary mb-2 leading-relaxed">{plan.gen}</div>
                )}
                {plan.desc && (
                  <div className="text-[11px] text-label-secondary mt-1 mb-2 leading-relaxed">{plan.desc}</div>
                )}

                {/* Divider */}
                <div className="h-px bg-background-tertiary my-2" />

                {/* Features */}
                <ul className="flex flex-col gap-1.5 mt-auto">
                  {plan.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-label-secondary leading-relaxed">
                      <span
                        className={`w-1 h-1 rounded-full mt-[5px] flex-shrink-0 ${
                          isSelected ? 'bg-accent' : 'bg-label-quaternary'
                        }`}
                      />
                      {f}
                    </li>
                  ))}
                </ul>
                </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Divider ── */}
      <div className={`${px}`}>
        <div className="h-px bg-background-tertiary my-6" />
      </div>

      {/* ── CTA Block ── */}
      <div className={`${px}`}>
        <div className="rounded-2xl border border-background-tertiary overflow-hidden">
          {/* Main CTA */}
          <div className="p-6 bg-background-secondary">
            <div className={`flex ${isSmallScreen ? 'flex-col gap-4' : 'items-start justify-between gap-6'}`}>
              <div className="min-w-0">
                <div className="text-[10px] font-medium uppercase tracking-widest text-accent mb-2">
                  {cta.label}
                </div>
                <h3 className="text-[15px] font-medium text-label mb-1.5 leading-snug">
                  {cta.heading}
                </h3>
                <p className={`text-xs text-label-secondary leading-relaxed ${isSmallScreen ? 'max-w-full' : 'max-w-[360px]'}`}>
                  {cta.desc}
                </p>
              </div>
              <div className={`flex ${isSmallScreen ? 'flex-row' : 'flex-col'} gap-2 flex-shrink-0`}>
                <button
                  onClick={handleCheckout}
                  disabled={cta.disabled || isProcessing}
                  className={`px-5 py-2.5 bg-accent text-white rounded-xl text-sm font-medium cursor-pointer hover:opacity-90 transition-opacity disabled:opacity-35 disabled:cursor-default whitespace-nowrap ${isSmallScreen ? 'min-h-[44px]' : ''}`}
                >
                  {isProcessing ? 'Redirecting…' : cta.btn}
                </button>
                {/* Manage subscription only for actual subscriptions —
                    Lite is a one-time purchase with no recurring charge,
                    so there's nothing to "manage" in the Stripe portal. */}
                {currentTier !== 'free' && currentTier !== 'lite' && (
                  <button
                    onClick={handleManageSubscription}
                    className={`px-4 py-2 border border-label-quaternary text-label-secondary rounded-xl text-xs cursor-pointer hover:border-label-tertiary hover:text-label transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 ${isSmallScreen ? 'min-h-[44px]' : ''}`}
                  >
                    <Gear size={12} />
                    Manage subscription
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Footnote */}
          <div className="px-6 py-3 border-t border-background-tertiary flex items-center gap-4 flex-wrap">
            {['Cancel anytime', 'No hidden fees', 'Monthly tokens with each billing', '+6 daily login tokens for everyone'].map((note, i) => (
              <span key={i} className="flex items-center gap-1.5 text-[11px] text-label-tertiary">
                <span className="w-1 h-1 rounded-full bg-label-quaternary" />
                {note}
              </span>
            ))}
          </div>
        </div>
      </div>

      </>}{/* end subscription tab body */}

      {/* Page-bottom footer with legal-doc links — Subscription is a logical home
          since users see legal terms before/after committing to a paid plan.
          modal 模式不显示整页 footer。 */}
      {!modal && (
        <div className="mt-12">
          <Footer />
        </div>
      )}
    </div>
  );

  // §2026-06-06 Step 5 — modal 模式:把整页内容包进浮层(遮罩 + 关闭 X + 圆角卡)。
  //   点遮罩或 X 关闭(onClose);卡内 stopPropagation 防误关。付款仍整页跳 Stripe。
  if (modal) {
    return (
      <div
        className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto overscroll-contain bg-black/60 backdrop-blur-sm p-3 sm:p-6"
        onClick={onClose}
      >
        <div
          className="relative w-full max-w-5xl my-auto bg-background rounded-2xl shadow-2xl border border-background-tertiary overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-background-secondary/90 hover:bg-background-tertiary border border-background-tertiary flex items-center justify-center cursor-pointer transition-colors"
          >
            <X size={18} weight="bold" />
          </button>
          <div className="max-h-[calc(100dvh-48px)] overflow-y-auto overscroll-contain">
            {pageContent}
          </div>
        </div>
      </div>
    );
  }

  return pageContent;
}

/* ──────────────────────────────────────────────────────────────────────
 * §2026-05-25 fei — UcoinsTopupTab
 *
 * Renders the Ucoin balance card + 6-pack topup grid + tx history.
 * Mounted as the body of SubscriptionPage's "Ucoin" tab. All packs
 * go through createUcoinsCheckout → Stripe Checkout → webhook credits
 * wallet_balance + writes wallet_tx (handled in worker).
 *
 * Detects ?checkout=success URL param (from PaywallModal's success_url)
 * and shows a "充值成功" banner + polls for balance change for ~30s.
 * ────────────────────────────────────────────────────────────────────── */
export function UcoinsTopupTab({ px }) {
  // 共享缓存 + SWR:切 tab / 重进页不再每次全屏 spinner 重拉(见 useUcoinsWallet)
  const { wallet, packages, loading, setWallet } = useUcoinsWallet();
  const [checkingOut, setCheckingOut] = React.useState(null);
  const [error, setError] = React.useState(null);
  const [postCheckoutStatus, setPostCheckoutStatus] = React.useState(null);
  // Read once on mount — avoids re-firing the poll if user flips tabs
  const checkoutResult = React.useMemo(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('checkout');
  }, []);

  // Post-checkout polling (returned from Stripe with ?checkout=success)
  React.useEffect(() => {
    if (checkoutResult === 'cancelled') {
      setPostCheckoutStatus('cancelled');
      return;
    }
    if (checkoutResult !== 'success') return;
    setPostCheckoutStatus('waiting');
    const startBal = wallet?.ucoins ?? 0;
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts += 1;
      try {
        const fresh = await fetchWalletBalance();
        if (fresh && fresh.ucoins > startBal) {
          setWallet(fresh);
          setPostCheckoutStatus('credited');
          clearInterval(interval);
        }
      } catch (_) {}
      if (attempts >= 15) clearInterval(interval);
    }, 2000);
    return () => clearInterval(interval);
  }, [checkoutResult, wallet?.ucoins]);

  const handleBuyPack = async (pkg) => {
    setCheckingOut(pkg.id);
    setError(null);
    try {
      const res = await createUcoinsCheckout({ packageId: pkg.id });
      if (res.session_url) {
        window.location.href = res.session_url;
      } else {
        throw new Error('No session URL');
      }
    } catch (e) {
      setError(e.message);
      setCheckingOut(null);
    }
  };

  if (loading) {
    return (
      <div className={`${px} mb-8`}>
        <div className="rounded-2xl bg-background-secondary border border-background-tertiary p-5 flex items-center gap-3 text-label-tertiary">
          <CircleNotch size={18} className="animate-spin" /> 加载 Ucoin 钱包…
        </div>
      </div>
    );
  }

  return (
    <div className={`${px} mb-8 space-y-5`}>
      {/* Post-checkout banner */}
      {postCheckoutStatus === 'waiting' && (
        <div className="px-4 py-3 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center gap-3">
          <CircleNotch size={18} className="animate-spin text-blue-500" />
          <p className="text-sm text-label">支付已确认,Ucoin 即将到账(≤30 秒)…</p>
        </div>
      )}
      {postCheckoutStatus === 'credited' && (
        <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3">
          <Check size={18} weight="bold" className="text-emerald-500" />
          <p className="text-sm text-label">✅ 充值成功!Ucoin 已到账。可以返回剧集页继续解锁。</p>
        </div>
      )}
      {postCheckoutStatus === 'cancelled' && (
        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-3">
          <X size={18} weight="bold" className="text-amber-500" />
          <p className="text-sm text-label">充值已取消,可重新选择档位。</p>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* §2026-06-06 — 两栏(对齐 Subscription tab):左 余额(row1)+流水(row2) /
          右 充值档位(跨两行)。grid 显式定位,DOM 不重排。移动端 grid-cols-1 单列。 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5 md:items-start">
      {/* Balance card (left, col1 row1) */}
      <div className="rounded-2xl bg-gradient-to-br from-amber-500/10 to-amber-600/5 border border-amber-500/20 p-6 md:col-start-1 md:row-start-1">
        <p className="text-xs text-label-tertiary uppercase tracking-wider mb-2">Ucoin 余额</p>
        <div className="flex items-baseline gap-2">
          <Coin size={28} weight="fill" className="text-amber-500" />
          <span className="text-4xl font-semibold text-label tabular-nums">{wallet?.ucoins ?? 0}</span>
          <span className="text-sm text-label-secondary">Ucoin</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4 text-xs text-label-tertiary">
          <div>
            <div>累计充值</div>
            <div className="text-label tabular-nums">{wallet?.lifetime_purchased ?? 0} Ucoin</div>
          </div>
          <div>
            <div>累计消费</div>
            <div className="text-label tabular-nums">{wallet?.lifetime_spent ?? 0} Ucoin</div>
          </div>
        </div>
      </div>

      {/* Top-up packages (right, col2 spans both rows) */}
      <div className="md:col-start-2 md:row-start-1 md:row-span-2 min-w-0">
        <h3 className="text-sm font-semibold text-label uppercase tracking-wider mb-3">充值档位</h3>
        <div className="grid grid-cols-2 gap-3">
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
                  <span className="text-xs text-label-tertiary">Ucoin</span>
                </div>
                {pkg.bonus > 0 && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 mb-1">含 {pkg.bonus} 赠送</p>
                )}
                <p className="text-sm font-medium text-label">${(pkg.price_cents / 100).toFixed(2)}</p>
                {isProcessing && (
                  <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-xl">
                    <CircleNotch size={20} className="animate-spin text-accent" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-label-tertiary mt-3">
          100 Ucoin ≈ $0.99。Stripe 处理支付,自动续费默认关闭,可随时退订。
        </p>
      </div>

      {/* Tx history (left, col1 row2) */}
      {wallet?.recent_tx && wallet.recent_tx.length > 0 && (
        <div className="md:col-start-1 md:row-start-2">
          <h3 className="text-sm font-semibold text-label uppercase tracking-wider mb-3">近期流水</h3>
          <div className="space-y-1">
            {wallet.recent_tx.slice(0, 8).map(tx => (
              <div
                key={tx.id || `${tx.created_at}-${tx.amount}`}
                className="flex items-center justify-between px-4 py-3 rounded-lg border border-background-tertiary bg-background-secondary"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-label truncate">{tx.description || tx.tx_type}</p>
                  <p className="text-[11px] text-label-tertiary">
                    {tx.created_at ? new Date(tx.created_at).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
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
        </div>
      )}
      </div>{/* end two-column grid */}
    </div>
  );
}
