import React from 'react';
import { Coin } from '@phosphor-icons/react';

/**
 * §2026-06-09 (Leon) — 共享 Token 余额卡。
 *
 * Wallet(SettingsPage WalletView)与订阅浮窗(SubscriptionPage)原本各画一张
 * 余额卡(Wallet「Current Balance」干净 vs 浮窗「Tokens remaining」带假进度条 +
 * 徽标动物园),重复且不一致。抽成单一组件两处复用,保证统一(Leon「不要重复
 * 造轮子」)。
 *
 * 图标统一用 accent Coin(原 Wallet 是 indigo SparkleToken,违反 accent token
 * 纪律 + 跟 Top up / Paywall 的 Coin 视觉不一致 —— 一并统一)。
 *
 * @param {number} credits   当前 Token 余额
 * @param {() => void} [onTopUp]  传则显示「Top up」按钮(Wallet→rightPane,浮窗→切 tab)
 * @param {string} [className]
 */
export default function TokenBalanceCard({ credits = 0, onTopUp, className = '' }) {
  return (
    <div className={`rounded-2xl border border-background-tertiary p-6 bg-background-secondary flex flex-col md:flex-row md:flex-wrap items-center gap-4 justify-between ${className}`}>
      <div className="flex items-center gap-5 w-full md:w-auto min-w-0">
        <div className="w-14 h-14 rounded-full bg-accent/10 flex items-center justify-center border border-accent/20 flex-shrink-0">
          <Coin size={28} weight="fill" className="text-accent" />
        </div>
        <div className="min-w-0">
          <div className="text-sm text-label-secondary font-medium mb-1 whitespace-nowrap">Current Balance</div>
          <div className="text-3xl font-semibold text-label">
            {Number(credits).toLocaleString()} <span className="text-base text-label-tertiary font-normal">Tokens</span>
          </div>
        </div>
      </div>
      {onTopUp && (
        <div className="w-full md:w-auto flex-shrink-0">
          <button
            type="button"
            onClick={onTopUp}
            className="w-full md:w-auto px-5 py-2.5 bg-accent text-white rounded-xl text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 shadow-md shadow-accent/20"
          >
            <Coin size={16} weight="fill" />
            Top up
          </button>
        </div>
      )}
    </div>
  );
}
