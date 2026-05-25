/**
 * §2026-05-25 fei — WalletPage
 *
 * /wallet route. Shows the current user's U-Coins balance, top-up package
 * grid, and recent transaction history.
 *
 * Three states:
 *   - Loading: spinner while fetchWalletBalance() resolves
 *   - Anon (no session): prompt to sign in
 *   - Authed: balance card + 6 package SKUs + tx list
 *
 * On checkout success/cancelled, Stripe redirects back here with a
 * ?checkout=success&order=:id param. We poll fetchWalletBalance() for
 * up to 30s waiting for the webhook to credit U-Coins, then refresh
 * the UI. (Most webhooks land in <2s; polling is a UX hedge against
 * any latency.)
 */

import { useEffect, useState, useRef, useCallback } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Coin, CircleNotch, ArrowRight, CheckCircle, ArrowLeft, ClockClockwise, XCircle, CaretDown, CaretUp } from '@phosphor-icons/react';
import { fetchWalletBalance, fetchUcoinsPackages, createUcoinsCheckout } from '../api/dramaPayService';
import { supabase } from '../api/supabaseClient';

export default function WalletPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState(null);   // { ucoins, recent_tx, ... }
  const [packages, setPackages] = useState([]);
  const [error, setError] = useState(null);
  const [showAllTx, setShowAllTx] = useState(false);
  const [checkingOut, setCheckingOut] = useState(null);  // package_id during redirect
  const [postCheckoutStatus, setPostCheckoutStatus] = useState(null);  // 'waiting' | 'credited' | 'cancelled'
  const pollIntervalRef = useRef(null);

  // Auth + initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { session: s } } = await supabase.auth.getSession();
        if (cancelled) return;
        setSession(s);
        if (!s) { setLoading(false); return; }

        const [walletRes, pkgRes] = await Promise.all([
          fetchWalletBalance().catch(err => {
            console.warn('[WalletPage] balance load failed:', err);
            return { ucoins: 0, lifetime_purchased: 0, lifetime_spent: 0, recent_tx: [] };
          }),
          fetchUcoinsPackages(),
        ]);
        if (cancelled) return;
        setWallet(walletRes);
        setPackages(pkgRes);
      } catch (err) {
        console.error('[WalletPage] init failed:', err);
        setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Post-checkout return handling (from Stripe redirect)
  const orderIdFromUrl = searchParams.get('order');
  const checkoutResult = searchParams.get('checkout');

  // Poll for webhook to land credit (max 30s)
  const startWebhookPoll = useCallback(() => {
    if (pollIntervalRef.current) return;
    let attempts = 0;
    const initialBalance = wallet?.ucoins ?? 0;
    setPostCheckoutStatus('waiting');
    pollIntervalRef.current = setInterval(async () => {
      attempts += 1;
      try {
        const fresh = await fetchWalletBalance();
        setWallet(fresh);
        // Detect credit: balance went up
        if (fresh.ucoins > initialBalance) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
          setPostCheckoutStatus('credited');
          // Clean up URL params
          setSearchParams({}, { replace: true });
        }
      } catch (err) {
        console.warn('[WalletPage] poll failed:', err);
      }
      if (attempts >= 15) {  // 30s @ 2s
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
        if (postCheckoutStatus !== 'credited') {
          setPostCheckoutStatus('waiting');  // keep banner — webhook may be delayed
        }
      }
    }, 2000);
  }, [wallet?.ucoins, setSearchParams, postCheckoutStatus]);

  useEffect(() => {
    if (checkoutResult === 'success' && wallet) {
      startWebhookPoll();
    } else if (checkoutResult === 'cancelled') {
      setPostCheckoutStatus('cancelled');
    }
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
    } catch (err) {
      console.warn('[WalletPage] checkout failed:', err);
      setError(err.message);
      setCheckingOut(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <CircleNotch size={32} className="animate-spin text-accent" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <Coin size={48} className="text-amber-500 mb-4" weight="fill" />
        <h2 className="text-xl font-medium text-label mb-2">登录以查看 U-Coins 钱包</h2>
        <p className="text-sm text-label-secondary mb-6">U-Coins 用于解锁付费剧集与单集</p>
        <button
          onClick={() => navigate('/login?next=/wallet')}
          className="px-6 py-2.5 bg-accent text-white rounded-full font-medium hover:opacity-90 transition-opacity"
        >
          去登录
        </button>
      </div>
    );
  }

  const recentTx = wallet?.recent_tx || [];
  const visibleTx = showAllTx ? recentTx : recentTx.slice(0, 5);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 md:py-10">
      {/* Back link */}
      <button
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-sm text-label-secondary hover:text-label mb-4 transition-colors"
      >
        <ArrowLeft size={16} /> 返回
      </button>

      <h1 className="text-2xl md:text-3xl font-medium text-label mb-1">U-Coins 钱包</h1>
      <p className="text-sm text-label-tertiary mb-6">用于解锁付费短剧的虚拟货币。100 U-Coins ≈ $0.99</p>

      {/* Post-checkout banner */}
      {postCheckoutStatus === 'waiting' && (
        <div className="mb-6 px-4 py-3 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center gap-3">
          <CircleNotch size={18} className="animate-spin text-blue-500" />
          <p className="text-sm text-label">充值已支付,等待到账… 最多 30 秒</p>
        </div>
      )}
      {postCheckoutStatus === 'credited' && (
        <div className="mb-6 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3">
          <CheckCircle size={18} weight="fill" className="text-emerald-500" />
          <p className="text-sm text-label">✅ 充值成功!U-Coins 已到账。</p>
        </div>
      )}
      {postCheckoutStatus === 'cancelled' && (
        <div className="mb-6 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-3">
          <XCircle size={18} weight="fill" className="text-amber-500" />
          <p className="text-sm text-label">充值已取消。可随时重新选档充值。</p>
        </div>
      )}

      {/* Balance card */}
      <div className="mb-8 rounded-2xl bg-gradient-to-br from-amber-500/10 to-amber-600/5 border border-amber-500/20 p-6">
        <p className="text-xs text-label-tertiary uppercase tracking-wider mb-2">当前余额</p>
        <div className="flex items-baseline gap-2">
          <Coin size={28} weight="fill" className="text-amber-500" />
          <span className="text-4xl md:text-5xl font-semibold text-label tabular-nums">{wallet?.ucoins ?? 0}</span>
          <span className="text-base text-label-secondary">U-Coins</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4 text-xs text-label-tertiary">
          <div>
            <div>累计充值</div>
            <div className="text-label tabular-nums">{wallet?.lifetime_purchased ?? 0} U-Coins</div>
          </div>
          <div>
            <div>累计消费</div>
            <div className="text-label tabular-nums">{wallet?.lifetime_spent ?? 0} U-Coins</div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Top-up packages */}
      <h2 className="text-base font-medium text-label mb-3">充值档位</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-8">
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

      {/* Compliance reminder per PDF §2.4 红线 */}
      <p className="mb-8 text-[11px] text-label-tertiary text-center px-4">
        充值前请确认价格。所有支付通过 Stripe 处理,自动续费默认关闭。
        如需退款请联系客服;消费明细见下方流水。
      </p>

      {/* Transaction history */}
      <h2 className="text-base font-medium text-label mb-3 flex items-center gap-2">
        <ClockClockwise size={18} />
        近期流水
      </h2>
      {recentTx.length === 0 ? (
        <p className="text-sm text-label-tertiary text-center py-8 border border-dashed border-background-tertiary rounded-xl">
          暂无流水记录
        </p>
      ) : (
        <>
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
              className="mt-3 w-full text-xs text-label-secondary hover:text-label flex items-center justify-center gap-1 py-2"
            >
              {showAllTx ? <>收起 <CaretUp size={12} /></> : <>展开全部 ({recentTx.length}) <CaretDown size={12} /></>}
            </button>
          )}
        </>
      )}

      {/* Footer link to history of unlocks */}
      <div className="mt-8 text-center">
        <Link to="/library" className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
          去我的库看已解锁内容 <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
}
