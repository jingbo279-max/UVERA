---
slug: ai-transparency-disclosure
lang: en
doc_no: 9
title: "Uvera AI Transparency Disclosure"
source: "09_AI_Transparency_Disclosure.docx"
---

Algorithms and Model Information

UGHF Technology Inc. | uvera.ai

360 W. 253rd St., Bronx, NY 10471

Uvera Platform is operated and owned by UGHF Technology Inc.

This statement is disclosed per the EU AI Act and the USA AI Laws.

# 1. Video Generation

Provider: Neodomain Pte. Ltd. + various models (Seedance 1.0/1.5 Pro, Kling v2.1-v2.6, Vidu Q2/Q3 Pro, Wan 2.6, Hailuo 2.3, Veo 3.1). Diffusion/transformer architectures. Human directors provide scripts/specs; AI generates; humans review/approve. Multi-stage pipeline: LLM script → TTS voice → visual generation → FFmpeg compositing. Character consistency via shared Seed/Reference. No video published without human review.

# 2. Music Generation

Mureka API / Suno. Neural networks on licensed/public domain music. Human music directors specify genre/mood/tempo; AI generates; humans curate. Post-processing: stem separation (Spleeter/Demucs), loudness normalization (-14 LUFS), format conversion.

# 3. Digital Human and MV

EMO/VASA-1 class APIs via Neodomain. GANs/diffusion with randomized features (Random Seed). LoRA customization. Audio-driven lip-sync. Dynamic AI backgrounds. All Seeds archived.

# 4. Text and Script

OpenAI GPT-4o, Anthropic Claude 3.5 Sonnet. LLMs with structured JSON output. Humans review/edit.

# 5. Recommendation Algorithm

Cold-start: recency + popularity + tags. Personalized: history + behavioral tags + collaborative filtering. Disable personalization: email support@uvera.ai.

# 6. Content Safety

- Input/output filtering. Third-party text moderation for comments/chat. Human editorial review. Quality detection (anomalous outputs flagged). Live chat: AWS Lambda real-time moderation.

# 7. Human Oversight

All published content from human-directed process. AI is a tool. No autonomous publishing.

# 8. Bias Acknowledgment and Mitigation

**AI models may exhibit biases reflecting their training data, including biases related to race, gender, age, culture, language, and other factors. UGHF acknowledges this risk and takes the following mitigation measures:**

- We select AI providers with published bias testing and mitigation practices.

- We apply content safety filters that screen for discriminatory outputs.

- We require human review of all published content.

- We maintain a feedback channel (support@uvera.ai) for users to report biased or discriminatory outputs.

- We periodically review and update our AI providers and configurations.

Despite these measures, bias cannot be fully eliminated. Users are advised to critically evaluate AI outputs. If you observe biased content, please report it so we can address it.

# 9. Content Provenance (C2PA)

The Platform records provenance metadata (Snowflake ID, SHA-256 fingerprint, generation parameters, human editorial actions) in our internal audit system. We are monitoring the development of the Coalition for Content Provenance and Authenticity (C2PA) standard and intend to align our provenance mechanisms with industry standards as they mature and become widely supported by viewing applications.

# 10. Data Use

De-identified aggregated data may improve algorithms. No personal data for AI training. Opt out: support@uvera.ai.

# 11. Third-Party Providers

Only generation requests sent. No personal data. Providers contractually barred from retaining our requests for their own training.

# 12. Compliance

EU AI Act (2024/1689), US state AI laws, ISO/IEC 42001 principles, OECD AI Principles, NIST AI Risk Management Framework. Updated annually.

# 13. User Rights

Understand AI (this disclosure). Opt out of model improvement. Report problematic content. Request human review of AI-affecting decisions via support@uvera.ai.

# 14. Contact

support@uvera.ai. privacy@uvera.ai. UGHF Technology Inc., 360 W 253RD ST. BRONX, NY, 10471, USA. Last updated: May 8, 2026.
