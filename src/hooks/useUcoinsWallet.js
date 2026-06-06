import React from 'react';
import { fetchWalletBalance, fetchUcoinsPackages } from '../api/dramaPayService';

/**
 * useUcoinsWallet — 共享的 U-Coins 钱包数据 hook(模块级缓存 + stale-while-revalidate)。
 *
 * 解决的问题(2026-06-06 甲方反馈):订阅页 U-Coins tab / 设置页余额卡每次
 * mount(切 tab、重进页)都从零串行拉 wallet + packages,且全屏 spinner 阻塞
 * → "切换很慢、每次都见 loading"。
 *
 * 策略:
 *  - wallet / packages 缓存到**模块作用域**,跨组件 mount/unmount 与 tab 切换
 *    存活(只有整页刷新才重置)。
 *  - 有缓存时立即返回缓存(loading=false),后台静默 revalidate(SWR);仅在
 *    完全无缓存时 loading=true 阻塞首拉。
 *  - wallet 加 TTL,短时间内反复切 tab 不重复打网络。
 *  - packages 是全站静态价目表,一旦取到长期缓存,且可用 withPackages:false
 *    跳过(余额卡只要 balance,不需要价目表)。
 *
 * 返回 { wallet, packages, loading, error, refreshWallet, setWallet }
 */

const ZERO_WALLET = { ucoins: 0, lifetime_purchased: 0, lifetime_spent: 0, recent_tx: [] };
const WALLET_TTL = 15000; // 15s 内的缓存视为新鲜,不后台 revalidate

// ── 模块级缓存(跨组件存活)──
let walletCache = null;
let walletCacheAt = 0;
let walletInflight = null;
let packagesCache = null;
let packagesInflight = null;

function loadWallet() {
  if (!walletInflight) {
    walletInflight = fetchWalletBalance()
      .then((w) => { walletCache = w; walletCacheAt = Date.now(); return w; })
      .finally(() => { walletInflight = null; });
  }
  return walletInflight;
}

function loadPackages() {
  if (packagesCache) return Promise.resolve(packagesCache);
  if (!packagesInflight) {
    packagesInflight = fetchUcoinsPackages()
      .then((p) => { packagesCache = p; return p; })
      .finally(() => { packagesInflight = null; });
  }
  return packagesInflight;
}

export default function useUcoinsWallet({ withPackages = true } = {}) {
  const [wallet, setWalletState] = React.useState(walletCache);
  const [packages, setPackagesState] = React.useState(packagesCache || []);
  // 完全无缓存时才阻塞;有缓存立即渲染
  const [loading, setLoading] = React.useState(!walletCache);
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    let cancelled = false;

    if (withPackages && !packagesCache) {
      loadPackages()
        .then((p) => { if (!cancelled) setPackagesState(p); })
        .catch(() => {});
    }

    const fresh = walletCache && (Date.now() - walletCacheAt < WALLET_TTL);
    if (fresh) {
      // 缓存新鲜,直接用,不打网络
      setLoading(false);
    } else {
      loadWallet()
        .then((w) => { if (!cancelled) setWalletState(w); })
        .catch((e) => {
          if (!cancelled) { setError(e); setWalletState((prev) => prev ?? ZERO_WALLET); }
        })
        .finally(() => { if (!cancelled) setLoading(false); });
    }

    return () => { cancelled = true; };
  }, [withPackages]);

  // 乐观/手动写余额(充值轮询拿到新值时用),同步回写模块缓存
  const setWallet = React.useCallback((next) => {
    walletCache = typeof next === 'function' ? next(walletCache) : next;
    walletCacheAt = Date.now();
    setWalletState(walletCache);
  }, []);

  // 强制刷新(绕过 TTL,确保最新)
  const refreshWallet = React.useCallback(async () => {
    const w = await fetchWalletBalance();
    walletCache = w;
    walletCacheAt = Date.now();
    setWalletState(w);
    return w;
  }, []);

  return { wallet, packages, loading, error, refreshWallet, setWallet };
}
