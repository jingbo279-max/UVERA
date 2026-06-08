---
title: Tokens 与 Ucoin 合并为单一货币(需求变更)
type: decision
status: active
owner: Leon
created: 2026-06-06
updated: 2026-06-09
tags: [currency, tokens, ucoin, wallet, drama-pay, billing, migration, backend]
---

# Tokens × Ucoin 合并为单一「Tokens」(2026-06-06 甲方需求变更)

甲方提出**重大需求变更**:取消双货币,**仅保留 Tokens 一种**。Ucoin(短剧付费点数)
并入 Tokens。

## 当前双货币现状(合并前)

| | Tokens(生成点数) | Ucoin(短剧点数) |
|---|---|---|
| 用途 | AI 生成(视频/图/脚本)扣费 | 解锁短剧付费集 |
| 余额表 | user_metadata / credits(随订阅 + 每日领取 + Lite) | `wallet_balance.ucoins` |
| 充值 | 不单独售卖(订阅/每日/Lite 获得) | Ucoin packs(200/520/1100/2300/6000…),`ucoins_orders` |
| 汇率 | 订阅档位隐含(如 Creator 1500 tokens / $69·mo) | 100 Ucoin ≈ $0.99(`system_settings.ucoins_to_usd_cents`) |
| 消费 RPC | 生成计费(`creditSpend` / `computeVideoCost`) | `wallet_unlock_episode` 等(SECURITY DEFINER) |
| 结算 | — | 月度结算按 Ucoin 收入分成(`settlements`) |

⚠️ **两者单价不同(约数倍差)** —— 合并必须先定**统一汇率**,否则换算存量余额会让
用户资产凭空缩水/膨胀。这是**总开关**,没定其他都不能动。

## 前端已落地(壳,纯导航/布局,已上线,**不碰货币本身**)

为不阻塞、又能呈现最终形态,前端先做了**安全的壳**(commit `983fefe` 一带):
- Wallet 砍掉 `Subscription / Ucoin` 子 tab → 单视图。
- Current Balance(Tokens)卡旁加主 CTA **「Top up」** → 右栏显示充值(`rightPane='topup'`)。
- 每日领取改为余额卡下方**全宽条**(mobile 触控友好)。
- 右栏四态:plans / topup / activity / purchases。
- **Ucoin 名字 + 独立余额暂保留**(过渡态:Top up 面板仍显示「Ucoin 余额」+ Ucoin packs)
  —— 故意不改名,避免后端未合并时线上出现"两个 Tokens"。

## 需费(后端)决定 / 执行 —— 合并真正落地的部分

1. **【总开关】统一汇率**:1 Token = ? USD。决定:
   - 存量 `wallet_balance.ucoins` 怎么折成 Tokens(比例 + 是否补偿)。
   - 订阅档位的 tokens/mo 是否随之调整。
2. **余额合并**:`wallet_balance.ucoins` 与 Tokens/credits 并成**一个池**。定哪张表为
   canonical + 迁移脚本(一次性把所有用户 Ucoin 按汇率加进 Tokens,清零/归档 ucoins)。
3. **统一扣费**:生成计费 + 短剧解锁(`wallet_unlock_episode` / `wallet_credit_purchase` /
   `wallet_refund_purchase`)都改成扣 **Tokens** 单一池。RPC 改写 + FOR UPDATE 锁不变。
4. **短剧定价重算**:`episodes` / `series` 的 Ucoin 价 → 按汇率换成 Tokens 价。
5. **充值 packs 重算**:Ucoin packs → Tokens packs(数量 + $ 价按汇率)。
6. **结算口径**:`settlements` 创作者分成从 Ucoin 收入 → Tokens 收入(汇率换算,历史结算是否回溯)。
7. **历史数据**:`ucoins_orders` / `wallet_tx` / series 价格快照等迁移或加换算视图。

## 待费给出 1(汇率)后,前端收尾(我做)

- Ucoin → **Tokens** 全站改名(余额、packs、流水、Top up 面板)。
- 去掉独立 Ucoin 余额展示(合并后 Current Balance 即唯一余额)。
- packs/短剧价改读后端 Tokens 价(已是后端驱动,换算在后端)。

## 🔒 锁定口径(2026-06-09,Leon 拍板)

- **汇率**:**4 Ucoin = 1 Token**(Token = 4¢ ≈ Lite 3.99¢,取整无小数)。
- **存量**:全是内测数据,**不补偿**,按 ÷4 折算 + 一条迁移说明。
- **档位**:**方案 B(保价格、÷4 减数量)**。
- **分工**:Claude 做 **前端 + 后端(worker)+ 数据库迁移**;**费做 Stripe**(按下表建 products/prices)。

### 迁移数字(基于现有真实数据)

| 项 | 现值(Ucoin) | → Token(÷4) |
|---|---|---|
| `wallet_balance.ucoins_balance` | 80(购 200 / 花 120) | **20**(购 50 / 花 30) |
| `series.ucoins_per_episode`(2 部剧) | 40 / 集 | **10 / 集** |
| `episodes.ucoins_price_override` | 全 null(继承 series) | 不变(null) |

### 充值档位 → Token 档(方案 B,价格不变、token = ucoins÷4)— **费 Stripe 照此**

| package_id | 原 Ucoin(+bonus) | $ | → Token(base+bonus) |
|---|---|---|---|
| pkg_099_first(首充翻倍) | 100+100 | $0.99 | **25 + 25 = 50** |
| pkg_199 | 200+0 | $1.99 | **50** |
| pkg_499 | 500+20 | $4.99 | **125 + 5 = 130** |
| pkg_999 | 1000+100 | $9.99 | **250 + 25 = 275** |
| pkg_1999 | 2000+300 | $19.99 | **500 + 75 = 575** |
| pkg_4999 | 5000+1000 | $49.99 | **1250 + 250 = 1500** |

> 价格($/cents)全不变 → 费的 Stripe products/prices **金额不用改**,只改"买到多少 Token"的展示/到账数量(后端到账逻辑由 Claude 改)。

### 执行顺序(Claude P1-P3,与费 Stripe 协调 cutover)

- **P1 DB**:`wallet_balance ÷4 → user_credits`;`series.ucoins_per_episode ÷4`;`ucoins_packages` 改 Token 到账数(apply_migration)。
- **P2 Worker**:短剧解锁 RPC 从扣 `wallet_balance` → 扣 `user_credits`(Token);Ucoin order 到账改记 Token;结算口径转 Token。
- **P3 前端**:Ucoin→Tokens 改名、去独立 Ucoin 余额(Current Balance 即唯一)、packs 显示 Token。
- **cutover**:内测数据可短暂 broken window;与费确认 Stripe 就绪后一次切。
