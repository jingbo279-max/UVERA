---
slug: third-party-data-sharing
lang: en
doc_no: 7
title: "Uvera Third-Party Data Sharing Disclosure"
source: "07_Third_Party_Data_Sharing.docx"
---

Effective Date: May 8, 2026

UGHF Technology Inc. | uvera.ai

360 W. 253rd St., Bronx, NY 10471

Uvera Platform is operated and owned by UGHF Technology Inc., and we share our service with third parties.

Third-party services integrated into the Platform.

# 1. Payment Processing

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **Service** | **Provider** | **Data** | **Purpose** | **Policy** |
| Stripe Payments | Stripe, Inc. | Transaction amounts, billing info, email (card data Stripe only) | Payment processing | stripe.com/privacy |
| Stripe Connect | Stripe, Inc. | Creator identity, tax forms, bank info (Hosted Onboarding; UGHF sees verification status only) | Creator KYC, payouts | stripe.com/privacy |
| Stripe Billing | Stripe, Inc. | Subscription data, renewal events | Subscription management | stripe.com/privacy |

# 2. Cloud Infrastructure

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **Service** | **Provider** | **Data** | **Purpose** | **Policy** |
| Workers/KV | Cloudflare | API requests, sessions (encrypted) | Edge computing | cloudflare.com/privacypolicy |
| R2 Storage | Cloudflare | Media files (encrypted) | Object storage | cloudflare.com/privacypolicy |
| Stream | Cloudflare | Video files, playback data | Video hosting | cloudflare.com/privacypolicy |
| CDN/WAF | Cloudflare | IPs, request headers | CDN, DDoS protection | cloudflare.com/privacypolicy |
| S3/CloudFront | AWS | Media files, delivery logs | Backup, CDN | aws.amazon.com/privacy |
| IVS | AWS | Live stream, chat, viewer metadata | Live streaming | aws.amazon.com/privacy |

# 3. AI Content Generation

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **Service** | **Provider** | **Data Sent** | **Purpose** | **Note** |
| Video Gen | Neodomain | Prompts, refs, params. NO personal data. | Video pipeline | Enterprise contract |
| Music Gen | Mureka / Suno | Prompts, audio refs. NO personal data. | Music composition | API terms |
| Image/Video | Seedance, Kling, Vidu, Wan, Hailuo, Veo, Midjourney | Prompts, refs, Seeds. NO personal data. | Media generation | API terms |
| Text/Script | OpenAI, Anthropic | Text prompts. NO personal data. | Script generation | openai.com/privacy, anthropic.com/privacy |
| Digital Human | EMO/VASA-1 class | Specs, audio, refs. NO personal data. | Digital human | API terms |

# 4. Authentication and Security

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **Service** | **Provider** | **Data** | **Purpose** | **Policy** |
| Google Sign-In | Google LLC | Name, email (authorized) | Auth | policies.google.com/privacy |
| Apple Sign-In | Apple Inc. | Name, email (authorized) | Auth | apple.com/legal/privacy |
| Captcha | Google LLC | Device/browser signals | Bot detection | policies.google.com/privacy |

# 5. Analytics and Communications

|  |  |  |  |  |
|:--:|:--:|:--:|:--:|:--:|
| **Service** | **Provider** | **Data** | **Purpose** | **Policy** |
| Analytics | Google LLC | Anonymized usage | Usage analysis | policies.google.com/privacy |
| Email | SendGrid | Emails, transactional content | Email delivery | sendgrid.com/policies/privacy |
| Email | AWS SES | Emails | Email delivery | aws.amazon.com/privacy |
| Push | Firebase (Google) | Push tokens | Push notifications | firebase.google.com/support/privacy |

# 6. International Data Transfers

UGHF is US-based. EEA/UK to US transfers rely on Standard Contractual Clauses (SCCs) approved by the European Commission. If UGHF becomes certified under the EU-U.S. Data Privacy Framework (DPF), UK Extension, or Swiss-U.S. DPF, we will update this disclosure and leverage those mechanisms where applicable.

# 7. Sub-processor Changes

We will provide advance notice of material sub-processor changes affecting personal data processing. For enterprise customers, advance notice is provided per the DPA.

Last updated: May 8, 2026.
