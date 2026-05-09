import React, { useState, useEffect } from 'react';
import { supabase, getUserProfile } from '../api/supabaseClient';
import {
  ArrowLeft, Crown, RocketLaunch, Lightning, Star, Sparkle,
  Check, ArrowSquareOut, CaretRight, Gear,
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
    features: ['Basic creation features', '6 daily login tokens', '20 welcome tokens (one-time)'],
  },
  /* 2026-05-08 Leon — Lite intro plan ($3.99 / 100 tokens).
   * 2026-05-09 费 — pivoted from "paid trial that auto-converts to Starter"
   * to a clean ONE-TIME purchase: $3.99 buys 100 tokens, no subscription,
   * no trial, no auto-conversion. Stripe mode='payment'. Webhook handles
   * checkout.session.completed → grants tokens + sets tier='lite'.
   * User can re-buy Lite or upgrade to a recurring plan whenever. */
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
    desc: 'One-time purchase · no recurring charge',
    features: [
      '100 tokens (no expiry)',
      'Watermark-free export',
      'Voice cloning (Basic)',
      'No auto-renewal — you only pay once',
      'Re-buy or upgrade anytime',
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
    features: ['+ 6 daily login tokens', 'Watermark-free export', 'Voice cloning (Advanced)', 'Lip sync', 'CapCut draft export', 'NanoBanana Pro model'],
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
    features: ['+ 6 daily login tokens', 'Watermark-free export', 'Voice cloning (Advanced)', 'Lip sync', 'CapCut draft export', 'NanoBanana Pro model'],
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
    features: ['+ 6 daily login tokens', 'Watermark-free export', 'Voice cloning (Advanced)', 'Lip sync', 'CapCut draft export', 'NanoBanana Pro model'],
  },
];

const CTA_COPY = {
  free:     { label: "You're on the free plan",  heading: 'Claim 6 tokens every day · upgrade for monthly bulk',  desc: 'Free includes a 20-token welcome gift plus 6 daily tokens you can claim with one tap. Upgrade for a monthly token pool plus watermark-free export, advanced voice cloning, and lip sync.', btn: 'Explore plans →', disabled: true },
  lite:     { label: 'Buy Lite — $3.99',          heading: '100 tokens · one-time purchase',                       desc: 'A simple $3.99 top-up: 100 tokens added to your account, no recurring charge, no auto-conversion. Buy it again whenever you need more, or upgrade to a monthly plan for ongoing token allowance.', btn: 'Buy 100 tokens — $3.99', disabled: false },
  starter:  { label: 'Upgrade to Starter',        heading: '500 monthly tokens. $25/mo.',                          desc: 'Get 500 tokens each month with each billing cycle — plus the 6 daily login tokens available to all users. Includes watermark-free export, advanced voice cloning, lip sync, and CapCut draft export.', btn: 'Upgrade to Starter →', disabled: false },
  creator:  { label: 'Upgrade to Creator',         heading: '1,500 monthly tokens. No watermark. Pro models.',     desc: '1,500 tokens each month plus 6 daily login tokens. Watermark-free export, advanced voice cloning, lip sync, CapCut draft export, and NanoBanana Pro model access.', btn: 'Upgrade to Creator →', disabled: false },
  studio:   { label: 'Upgrade to Studio',          heading: '5,000 monthly tokens. Maximum output.',               desc: '5,000 tokens each month plus 6 daily login tokens — full feature access with the highest monthly allocation available at $189/mo.', btn: 'Upgrade to Studio →', disabled: false },
};

/* ─── Component ─── */
export default function SubscriptionPage({ isSmallScreen, onBack, currentTier: initialTier = 'free' }) {
  const [billing, setBilling] = useState('monthly');
  const [selectedPlan, setSelectedPlan] = useState('creator');
  const [credits, setCredits] = useState(0);
  const [currentTier, setCurrentTier] = useState(initialTier);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    getUserProfile().then(profile => {
      setCredits(profile.credits);
      setCurrentTier(profile.tier);
    });

    // After Stripe Checkout, the user lands at /subscription?checkout=success.
    // Webhook is the source of truth for the actual tier update; we just show
    // a banner so the user knows the round-trip worked.
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkout') === 'success') {
      // Allow a moment for the webhook to process, then refresh tier
      setTimeout(() => getUserProfile().then(p => {
        setCredits(p.credits);
        setCurrentTier(p.tier);
      }), 2500);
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

  const cta = CTA_COPY[selectedPlan];

  // Desktop: align with Discover (MasonryGrid inner section uses 92/56).
  // Mobile: matches MasonryGrid's px-4.
  const px = isSmallScreen ? 'px-4' : 'pl-[92px] pr-[56px]';

  return (
    <div className="pb-16">

      {/* ── Page header ── */}
      <div className={`${px} pt-6 pb-8`}>
        {onBack && (
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 text-sm text-label-secondary hover:text-label transition-colors mb-4 cursor-pointer"
          >
            <ArrowLeft size={16} />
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
                      <span className="text-sm">$</span>{plan.oneTimePrice}
                      <span className="text-sm font-normal text-label-secondary"> one-time</span>
                    </div>
                    <div className="text-[11px] text-label-tertiary">
                      No recurring charge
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
