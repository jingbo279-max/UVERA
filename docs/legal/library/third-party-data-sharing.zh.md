---
slug: third-party-data-sharing
lang: zh
doc_no: 7
title: "Uvera第三方信息共享清单"
source: "07_第三方信息共享清单_中文版.docx"
---

生效日期：2026年5月8日

UGHF Technology Inc. | uvera.ai

360 W. 253rd St., Bronx, NY 10471

Uvera 平台是UGHF Technology公司所运营并拥有，我们与下列第三方平台共同提供服务。

本文件披露与平台集成的第三方服务。

# 第一条 支付处理

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **服务** | **提供商** | **涉及数据** | **用途** | **政策** |
| Stripe Payments | Stripe, Inc. | 交易金额、账单信息、邮箱（卡数据仅Stripe处理） | 支付处理 | stripe.com/privacy |
| Stripe Connect | Stripe, Inc. | 创作者身份、税表、银行信息（托管入驻；UGHF仅见验证状态） | 创作者KYC、分账 | stripe.com/privacy |
| Stripe Billing | Stripe, Inc. | 订阅数据、续费事件 | 订阅管理 | stripe.com/privacy |

# 第二条 云基础设施

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **服务** | **提供商** | **涉及数据** | **用途** | **政策** |
| Workers/KV | Cloudflare | API请求、会话（加密） | 边缘计算 | cloudflare.com/privacypolicy |
| R2存储 | Cloudflare | 媒体文件（加密） | 对象存储 | cloudflare.com/privacypolicy |
| Stream | Cloudflare | 视频文件、播放数据 | 视频托管 | cloudflare.com/privacypolicy |
| CDN/WAF | Cloudflare | IP地址、请求头 | CDN、DDoS防护 | cloudflare.com/privacypolicy |
| S3/CloudFront | AWS | 媒体文件、分发日志 | 备份、CDN | aws.amazon.com/privacy |
| IVS | AWS | 直播、聊天、观众元数据 | 直播基础设施 | aws.amazon.com/privacy |

# 第三条 AI内容生成

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **服务** | **提供商** | **传输数据** | **用途** | **备注** |
| 视频生成 | Neodomain | 提示词、参考图、参数。不含个人数据。 | 视频管线 | 企业合同 |
| 音乐生成 | Mureka / Suno | 提示词、音频参考。不含个人数据。 | 音乐创作 | API条款 |
| 图像/视频 | Seedance、Kling、Vidu、Wan、Hailuo、Veo、Midjourney | 提示词、参考图、种子值。不含个人数据。 | 媒体生成 | API条款 |
| 文本/脚本 | OpenAI、Anthropic | 文本提示词。不含个人数据。 | 脚本生成 | openai.com/privacy、anthropic.com/privacy |
| 数字人 | EMO/VASA-1类 | 参数、音频、参考图。不含个人数据。 | 数字人 | API条款 |

# 第四条 认证与安全

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **服务** | **提供商** | **数据** | **用途** | **政策** |
| Google登录 | Google LLC | 姓名、邮箱（授权） | 认证 | policies.google.com/privacy |
| Apple登录 | Apple Inc. | 姓名、邮箱（授权） | 认证 | apple.com/legal/privacy |
| 验证码 | Google LLC | 设备/浏览器信号 | 机器人检测 | policies.google.com/privacy |

# 第五条 分析与通讯

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **服务** | **提供商** | **数据** | **用途** | **政策** |
| 分析 | Google LLC | 匿名化使用数据 | 使用分析 | policies.google.com/privacy |
| 邮件 | SendGrid | 邮箱、事务性内容 | 邮件交付 | sendgrid.com/policies/privacy |
| 邮件 | AWS SES | 邮箱 | 邮件交付 | aws.amazon.com/privacy |
| 推送 | Firebase (Google) | 推送令牌 | 推送通知 | firebase.google.com/support/privacy |

# 第六条 国际数据传输

UGHF总部位于美国。欧洲经济区/英国至美国的传输依赖欧盟委员会批准的标准合同条款（SCC）。如UGHF获得美欧数据隐私框架（DPF）、英国扩展或瑞美DPF认证，我们将更新披露并在适用时采用这些机制。

# 第七条 子处理器变更

我们将对影响个人数据处理的重大子处理器变更提供提前通知。企业客户依DPA约定。

最后更新：2026年5月8日。
