# Lite Plan — 后端协作清单（费）

> **Status**: ✅ **SHIPPED 2026-05-09** — pivoted from "paid trial that
> auto-converts to Starter" → **simple one-time $3.99 purchase** (no
> trial, no auto-conversion). Stripe `mode='payment'`, webhook handles
> `checkout.session.completed`. See "Implementation 2026-05-09 (pivot)"
> section at bottom.
> **Decision date**: 2026-05-08 (frontend stub) / 2026-05-09 (pivot to
> one-time purchase per Leon: 自动跳转高级会员 unreasonable)
> **Stakeholders**: Leon (frontend / design), 费 (backend / Stripe / DB)

## 概览

新增 **Lite trial plan**，在 `Free` 与 `Starter` 之间作为 paid entry：

- **价格**：$3.99（一次性 trial 费）
- **Trial 期**：7 天
- **Token 额度**：**100 tokens / 7 天**（占位数值，待甲方/费给最终值）
- **到期行为**：**自动转 Starter $25/月**（不退订则正常计费）
- **取消**：trial 7 天内取消 → 不收费 + 不进入 Starter；trial 后取消走标准 Starter 取消流程

## Frontend 已落地（Leon）

`src/pages/SubscriptionPage.jsx`：

1. `PLANS` 数组 free 与 starter 之间插入 lite plan 卡片：
   ```js
   {
     id: 'lite',
     name: 'Lite',
     icon: Sparkle,
     color: 'text-indigo-500 dark:text-indigo-400',
     accent: 'indigo',
     isFree: false,
     isTrial: true,
     trialPrice: 3.99,
     trialDays: 7,
     backendReady: false,
     credits: '100 tokens / 7-day trial',
     desc: '7-day taste · auto-converts to Starter ($25/mo)',
     features: [
       '100 trial tokens',
       'Watermark-free export',
       'Voice cloning (Basic)',
       'Auto-converts to Starter $25/mo after 7 days',
       'Cancel anytime in 7 days to avoid the charge',
     ],
   }
   ```

2. `CTA_COPY.lite`：
   ```js
   lite: {
     label: 'Try Lite — $3.99',
     heading: '100 tokens · 7-day trial then $25/mo Starter',
     desc: 'Quick taste of paid features for $3.99. After 7 days, auto-converts to Starter at $25/mo. Cancel anytime in the 7-day window to avoid the charge.',
     btn: 'Coming soon',
     disabled: true,  // ← backend 就绪后改 false
   }
   ```

Checkout 按钮当前 `disabled: true`，标 "Coming soon"。点击无操作。

## 后端 TODO（费）

### 1. Stripe Product / Price 创建

- 新建 Product `Uvera Lite Trial` (或类似命名)
- Price 设计：选其一
  - **方案 A**: Stripe `setup_intent` + `subscription` with `trial_period_days: 7`，trial 结束自动 charge Starter recurring price ($25/mo)，trial 期收 $3.99 setup fee
  - **方案 B**: 一次性 $3.99 charge + 用 webhook 在 7 天后创建 Starter subscription（更复杂）

> **建议方案 A**（Stripe-native trial 流程更稳）

需要新建：
- `STRIPE_PRICE_LITE_TRIAL_FEE`：$3.99 one-time / setup fee
- 复用现有 `STRIPE_PRICE_STARTER_MONTHLY` 作为 trial 后 recurring price

### 2. `/api/stripe/checkout` endpoint 扩展

目前 frontend 调用：
```js
POST /api/stripe/checkout
Body: { tier: 'starter' | 'creator' | 'studio', billing: 'monthly' | 'yearly' }
```

需扩展：
```js
Body: { tier: 'lite' | 'starter' | 'creator' | 'studio', billing: 'monthly' | 'yearly' }
```

`tier === 'lite'` 时：
- 创建 Stripe Checkout Session with `mode: 'subscription'`
- 设置 `subscription_data.trial_period_days: 7`
- 添加 line item: Lite trial fee $3.99 (one-time) + Starter monthly subscription
- success_url / cancel_url 与现有一致（落 `/subscription?checkout=success`）

### 3. Webhook trial conversion 处理

`POST /api/stripe/webhook` 监听以下事件：

| Event | 行为 |
|---|---|
| `customer.subscription.trial_will_end` | 提前 3 天发邮件提示 user trial 将到期（可选）|
| `customer.subscription.updated` (status 从 `trialing` → `active`) | trial 结束转 Starter，更新 `user_metadata.tier = 'starter'` |
| `customer.subscription.deleted` (trial 期内) | 用户 7 天内取消，更新 `user_metadata.tier = 'free'` |
| `invoice.payment_failed` | trial 后第一笔 Starter charge 失败 → 降级 free |

### 4. DB schema 变更

`user.user_metadata.tier` enum **加 `'lite'` 值**（trial 期内 user.tier = 'lite'）：

```sql
-- supabase auth schema 不直接管 enum，但应用层校验需更新
-- src/api/supabaseClient.js 里 getUserProfile / updateTierAndCredits 等需支持 'lite'
```

App 层 enum 检查点（费需更新）：
- `getUserProfile()` default value list
- `updateTierAndCredits()` accept 'lite'
- 任何 tier-gated feature check（mutate access / advanced features）需决定 lite 与 starter 等同还是 lite-restricted

> **token 配额发放**：trial 期内 `credits = 100`（一次性 grant，不重置）。
> 到期转 starter 后 standard 月度 500 token grant 启动。

### 5. Frontend 一并需调整（费完成后告知 Leon）

- `PLANS[lite].backendReady = true`
- `CTA_COPY.lite.btn = 'Start Lite trial — $3.99 →'`
- `CTA_COPY.lite.disabled = false`
- handleCheckout 自动覆盖 lite tier (走 `/api/stripe/checkout` body tier='lite')

## 数值待确认（甲方 / 费）

| 项 | 占位值 | 待定 |
|---|---|---|
| Trial 价格 | $3.99 | 是否调整 |
| Trial 天数 | 7 | 是否调整 |
| Trial token 额度 | 100 | **甲方/费定** |
| Auto-convert 目标 plan | Starter $25/mo | 是否需要选 plan? |
| 用户能否多次 trial | 限制（一个邮箱一次）| 默认 yes，DB 加 `has_used_lite_trial: true` 标记 |

## 关联

- `src/pages/SubscriptionPage.jsx` — frontend 落地位置
- `src/api/supabaseClient.js` — backend metadata 读写
- `wrangler.jsonc` — Cloudflare Workers env vars (Stripe price IDs)
- `docs/decisions/2026-04-29-subscription-into-session-3.md` — Subscription scope 上下文

---

## Implementation 2026-05-09 (pivot to one-time purchase)

### Why we pivoted

Initially shipped the canonical Stripe paid-trial pattern (subscription
mode + `trial_period_days=7` + `add_invoice_items[$3.99]`). Leon flagged
that the auto-conversion to $25/mo Starter "对用户不合理" — users buying
a $3.99 product don't expect to be auto-enrolled in a $25 recurring
charge, even with a 7-day cancellation window. High refund / dispute
risk, also bad ToS optics.

Pivoted same-day to a **clean one-time purchase**: $3.99 buys 100 tokens,
sets tier='lite', no subscription is ever created. User can re-purchase
or upgrade to Starter/Creator/Studio (which DO become subscriptions) at
their own initiative.

### Implementation

```js
// public/_worker.js — /api/stripe/checkout when tier === 'lite'
const sessionParams = {
  mode: 'payment',  // ← key change: not 'subscription'
  customer: stripeCustomerId,
  'line_items[0][price]': env.STRIPE_PRICE_LITE_TRIAL,  // $3.99 one-time price
  'line_items[0][quantity]': '1',
  'metadata[uvera_plan]': 'lite',
  // ...success_url / cancel_url
};
// (No subscription_data, no trial_period_days, no add_invoice_items)
```

```js
// public/_worker.js — webhook
else if (event.type === 'checkout.session.completed') {
  const session = event.data.object;
  if (session.mode !== 'payment') return ok;  // subs go through invoice.payment_succeeded
  if (session.payment_status !== 'paid') return ok;
  // Resolve plan: metadata.uvera_plan='lite' → +100 tokens, tier='lite'
  // Idempotency: dedup on session.id (no invoice exists for one-time)
  // Same orders-table insert (orderNo = session.id)
}
```

Subscription tiers (Starter/Creator/Studio) still flow through
`invoice.payment_succeeded` exactly as before — that path is unchanged.

### Webhook line-scanning fix (defensive, kept from earlier work)

Subscription invoices may have multiple lines (plan changes, prorations).
Switched from `invoice.lines.data[0]` to scanning for the line whose
amount matches `invoice.amount_paid`:

```js
const matchingLine =
  lines.find(l => l.amount === amountPaidCents) ||
  lines.find(l => l.amount > 0) ||
  lines[0];
```

Less critical now that Lite is one-time (one-time invoices have a single
line), but a good general-purpose defensive fix kept in.

### ⚙️ Required Stripe Dashboard setup

Before this can be used in production:

1. **Stripe Dashboard → Products** → create a product "UVERA Lite" (or
   add a price to an existing product).
2. **Add a price**:
   - Pricing model: **One-time** (NOT recurring)
   - Price: USD **$3.99**
   - Description: "100 tokens — one-time top-up"
3. **Copy the price ID** (starts with `price_…`)
4. **Cloudflare Dashboard → Workers → uvera-pages → Settings → Variables**:
   - Add encrypted env var `STRIPE_PRICE_LITE_TRIAL` = the price ID
   - (Env var name kept for backward compat with the trial-pattern
     attempt; semantically it's now "Lite one-time price".)
5. **Stripe Dashboard → Webhooks**: ensure the webhook endpoint listens
   for `checkout.session.completed` in addition to `invoice.payment_succeeded`
   and `customer.subscription.deleted`.

If env var is missing, checkout returns:
> "STRIPE_PRICE_LITE_TRIAL not configured — create a $3.99 one-time
> price in Stripe Dashboard and set the env var"

so you'll know immediately on the first attempted Lite checkout.

### What's NOT done (deferred to later)

- **Re-buy throttling**. User can buy Lite as many times as they want,
  no rate limit. If we see abuse (someone buying 50x to spam tokens at
  cost-effective price), add a per-user-per-day cap.
- **Lite-restricted features**. Currently Lite users get the same
  feature access as paid tiers (no `tier === 'free'` gate anywhere
  blocks them). Acceptable — they paid $3.99 for tokens, not for a
  feature subset.

### Reconciliation for failed webhook

If for any reason the webhook misses a Lite payment, the
amount-fallback in priceMap recognizes 399 cents → lite/100 tokens. Plus
the admin can use the new "+ Tokens" button in Users tab to manually
grant 100 + set tier='lite' with the Stripe invoice ID for audit.
