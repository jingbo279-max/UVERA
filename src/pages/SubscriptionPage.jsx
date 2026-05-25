import React, { useState, useEffect } from 'react';
import { supabase, getUserProfile } from '../api/supabaseClient';
import {
  CaretLeft, Crown, RocketLaunch, Lightning, Star, Sparkle,
  Check, ArrowSquareOut, CaretRight, Gear, X,
} from '@phosphor-icons/react';
import Footer from '../components/Footer.jsx';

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
export default function SubscriptionPage({ isSmallScreen, onBack, currentTier: initialTier = 'free' }) {
  const [billing, setBilling] = useState('monthly');
  const [selectedPlan, setSelectedPlan] = useState('creator');
  const [credits, setCredits] = useState(0);
  const [currentTier, setCurrentTier] = useState(initialTier);
  const [isProcessing, setIsProcessing] = useState(false);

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

  const handleCheckout = async () => {
    if (selectedPlan === 'free') return;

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
        body: JSON.stringify({ tier: selectedPlan, billing }),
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
  const px = isSmallScreen ? 'px-4' : 'pl-[92px] pr-[56px]';

  return (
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
        {onBack && (
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 text-sm text-label-secondary hover:text-label transition-colors mb-4 cursor-pointer"
          >
            <CaretLeft size={18} weight="bold" />
            <span>Back</span>
          </button>
        )}
        <p className="text-xs font-semibold text-accent tracking-widest uppercase mb-2">Account</p>
        <h2
          className={`${isSmallScreen ? 'text-3xl' : 'text-4xl'} font-medium text-label tracking-tight`}
          style={{ fontFamily: "'Crimson Pro', 'Georgia', serif" }}
        >
          Subscription
        </h2>
        <p className="text-label-tertiary mt-2 text-sm leading-relaxed">
          Manage your plan and tokens
        </p>
      </div>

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
                Save up to 20%
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Plans grid ── */}
      <div className={`${px} mb-8`}>
        <div className={`grid ${isSmallScreen ? 'grid-cols-2 gap-2' : 'grid-cols-5 gap-2'}`}>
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
                <p className="text-xs text-label-secondary leading-relaxed max-w-[360px]">
                  {cta.desc}
                </p>
              </div>
              <div className={`flex ${isSmallScreen ? 'flex-row' : 'flex-col'} gap-2 flex-shrink-0`}>
                <button
                  onClick={handleCheckout}
                  disabled={cta.disabled || isProcessing}
                  className="px-5 py-2.5 bg-accent text-white rounded-xl text-sm font-medium cursor-pointer hover:opacity-90 transition-opacity disabled:opacity-35 disabled:cursor-default whitespace-nowrap"
                >
                  {isProcessing ? 'Redirecting…' : cta.btn}
                </button>
                {/* Manage subscription only for actual subscriptions —
                    Lite is a one-time purchase with no recurring charge,
                    so there's nothing to "manage" in the Stripe portal. */}
                {currentTier !== 'free' && currentTier !== 'lite' && (
                  <button
                    onClick={handleManageSubscription}
                    className="px-4 py-2 border border-label-quaternary text-label-secondary rounded-xl text-xs cursor-pointer hover:border-label-tertiary hover:text-label transition-colors whitespace-nowrap flex items-center gap-1.5"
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

      {/* Page-bottom footer with legal-doc links — Subscription is a logical home
          since users see legal terms before/after committing to a paid plan. */}
      <div className="mt-12">
        <Footer />
      </div>
    </div>
  );
}
