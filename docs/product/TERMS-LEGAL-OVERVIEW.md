---
title: 法律文书体系说明
type: doc
status: active
owner: Leon
created: 2026-06-11
updated: 2026-06-11
tags: [product, legal, terms]
---

# 法律文书体系说明

> **读者**:甲方 / 运营 / 法务对接人。说明 Uvera 平台法律文书的构成、用户呈现、语言机制与日常维护方式。技术细节不在本文范围。

---

## 1. 文书构成

平台上线了**律师交付的 21 份正式法律文书,中英双语成对**(2026-06-11 全量上线)。

- **法律主体**:UGHF Technology Inc.(360 W. 253rd St., Bronx, NY 10471, USA)
- **生效日期**:2026 年 5 月 8 日
- **语言效力**:英文版具法律效力,中文版为参考译文(服务条款 §22.9)

| # | 文书 | # | 文书 |
|---|---|---|---|
| 01 | Terms of Service 用户服务协议 | 12 | Creator Revenue Sharing 创作者收益分成协议 |
| 02 | Privacy Policy 隐私政策 | 13 | Enterprise Terms 企业服务条款(B2B) |
| 03 | AI Content Policy AI内容政策 | 14 | Acceptable Use Policy 可接受使用政策 |
| 04 | Community Guidelines 社区准则 | 15 | Law Enforcement Guidelines 执法请求指南 |
| 05 | DMCA Copyright Complaint DMCA版权投诉指引 | 16 | CCPA Notice 加州隐私权利声明 |
| 06 | Account Deletion Policy 账号注销政策 | 17 | Vulnerability Disclosure 漏洞披露政策 |
| 07 | Third-Party Data Sharing 第三方信息共享清单 | 18 | Data Subject Rights 数据主体权利请求指引 |
| 08 | App Permissions 应用权限说明 | 19 | EU DSA Notice 欧盟数字服务法合规声明 |
| 09 | AI Transparency AI透明度声明 | 21 | Virtual Currency Policy 虚拟货币政策 |
| 10 | Cookie Policy Cookie政策 | 22 | Accessibility Statement 无障碍声明 |
| 11 | Refund & Cancellation 退款与取消政策 | | (20 为律师侧编号跳号,非缺失) |

---

## 2. 用户在哪里看到

| 入口 | 说明 |
|---|---|
| **Settings → Support → Terms & Legal** | 登录用户主入口,文书列表 + 弹窗阅读 |
| **uvera.ai/legal** | 公开索引页(免登录),每篇有独立网址 `uvera.ai/legal/<文书名>` 可直接分享 |
| **页脚 / 注册页等处的文书名链接** | 产品内任何需要引用文书的地方,点击弹窗阅读 |
| **旧链接兼容** | `/terms` `/privacy` `/content-license` 等历史链接自动跳转到对应新文书 |

---

## 3. 语言机制(英文 / 简体中文 / 繁体中文)

- **默认**:首次访问按用户的系统语言自动匹配;用户在 header 地球菜单或 Settings 中手动选择后,以手动选择为准。
- **繁体中文不需要单独维护**:由简体版自动转换生成(字形级转换,不替换地区用语)。简体版修订后,繁体即刻同步,不存在两版中文不一致的问题。
- **效力提示**:中文(简/繁)均为参考译文,如有歧义以英文版为准 —— 这一点已写入服务条款,机器转换的繁体不构成额外法律风险。

---

## 4. 日常维护(后台编辑)

文书内容存在数据库中,**修改即时生效,无需发版**。

1. 进入 `后台 → Help` 标签页,下半区「Terms & Legal documents」;
2. 每份文书有 EN / ZH 两行,点 **Edit** 修改标题或正文(Markdown 格式),保存即上线;
3. **Published** 取消勾选可临时下架某篇(前台不再显示);
4. **Add document** 可新增文书(新文书需配对建 EN + ZH 两行,编号决定排序)。

**注意事项**

- ⚠️ 文书的 slug(网址标识)不要修改 —— 站内引用与外部分享链接都依赖它;
- ⚠️ 涉及条款实质内容的修订(定价、退款、数据使用范围等),应先经律师确认再上线;
- 繁体版无需编辑 —— 改简体版即自动同步。

---

## 5. 对外联系矩阵(文书中公示)

| 用途 | 邮箱 |
|---|---|
| 用户支持 / 退款 | support@uvera.ai |
| 版权投诉(DMCA) | dmca@uvera.ai |
| 隐私 / 数据权利请求 | privacy@uvera.ai |
| 企业合作 | enterprise@uvera.ai |
| 创作者结算 | creators@uvera.ai |
| 法务 | legal@uvera.ai |
