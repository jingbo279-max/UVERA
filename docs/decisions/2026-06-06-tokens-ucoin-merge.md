---
title: Tokens 与 Ucoin 合并为单一货币(需求变更)
type: decision
status: proposed
owner: Leon
created: 2026-06-06
updated: 2026-06-06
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

## 待 Leon 拍板

- 与甲方敲定**汇率口径**(费需要这个才能排后端)。
- 是否补偿存量 Ucoin 用户(换算取整/促销补差)。
