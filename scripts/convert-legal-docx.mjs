#!/usr/bin/env node
/**
 * convert-legal-docx.mjs — one-shot converter for the lawyer-provided
 * Terms & Legal docx set (21 docs × en/zh) into markdown sources at
 * docs/legal/library/<slug>.<lang>.md (with YAML frontmatter).
 *
 * Usage:
 *   node scripts/convert-legal-docx.mjs "/path/to/Terms-Legal"
 *
 * Requires pandoc on PATH. The generated md files are the archival
 * source committed to git; production content lives in the legal_docs
 * table (seeded via scripts/seed-legal-docs.mjs). Re-run + re-seed if
 * the lawyer ships updated docx versions.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'docs', 'legal', 'library');

const SRC_DIR = process.argv[2];
if (!SRC_DIR || !existsSync(SRC_DIR)) {
  console.error('Usage: node scripts/convert-legal-docx.mjs <Terms-Legal dir>');
  process.exit(1);
}

// docx basename (without .docx) → { slug, doc_no, lang }
// en title falls back to the doc's first heading; zh likewise.
const DOCS = [
  ['01_Terms_of_Service',              '01_用户服务协议_中文版',         'terms-of-service',                1],
  ['02_Privacy_Policy',                '02_隐私政策_中文版',             'privacy-policy',                  2],
  ['03_AI_Content_Policy',             '03_AI内容政策_中文版',           'ai-content-policy',               3],
  ['04_Community_Guidelines',          '04_社区准则_中文版',             'community-guidelines',            4],
  ['05_DMCA_Copyright_Complaint',      '05_DMCA版权投诉指引_中文版',     'dmca-copyright-complaint',        5],
  ['06_Account_Deletion_Policy',       '06_账号注销政策_中文版',         'account-deletion-policy',         6],
  ['07_Third_Party_Data_Sharing',      '07_第三方信息共享清单_中文版',   'third-party-data-sharing',        7],
  ['08_App_Permissions_Disclosure',    '08_应用权限说明_中文版',         'app-permissions-disclosure',      8],
  ['09_AI_Transparency_Disclosure',    '09_AI透明度声明_中文版',         'ai-transparency-disclosure',      9],
  ['10_Cookie_Policy',                 '10_Cookie政策_中文版',           'cookie-policy',                  10],
  ['11_Refund_Cancellation_Policy',    '11_退款与取消政策_中文版',       'refund-cancellation-policy',     11],
  ['12_Creator_Revenue_Sharing',       '12_创作者收益分成协议_中文版',   'creator-revenue-sharing',        12],
  ['13_Enterprise_Terms_B2B',          '13_企业服务条款_中文版',         'enterprise-terms',               13],
  ['14_Acceptable_Use_Policy',         '14_可接受使用政策_中文版',       'acceptable-use-policy',          14],
  ['15_Law_Enforcement_Guidelines',    '15_执法请求指南_中文版',         'law-enforcement-guidelines',     15],
  ['16_CCPA_Privacy_Notice',           '16_加州隐私权利声明_中文版',     'ccpa-privacy-notice',            16],
  ['17_Vulnerability_Disclosure_Policy','17_漏洞披露政策_中文版',        'vulnerability-disclosure-policy',17],
  ['18_Data_Subject_Rights_Guide',     '18_数据主体权利请求指引_中文版', 'data-subject-rights-guide',      18],
  ['19_EU_DSA_Compliance_Notice',      '19_欧盟数字服务法合规声明_中文版','eu-dsa-compliance-notice',      19],
  // doc 20 was never assigned by the lawyer — numbering jumps to 21.
  ['21_Virtual_Currency_Policy',       '21_虚拟货币政策_中文版',         'virtual-currency-policy',        21],
  ['22_Accessibility_Statement',       '22_无障碍声明_中文版',           'accessibility-statement',        22],
];

mkdirSync(OUT_DIR, { recursive: true });

function pandoc(docxPath) {
  return execFileSync('pandoc', ['-f', 'docx', '-t', 'gfm', '--wrap=none', docxPath], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

function clean(md) {
  return md
    // Word highlight marks come through as <span class="mark">…</span> —
    // drop the wrapper, keep the text
    .replace(/<\/?span[^>]*>/g, '')
    // pandoc escapes some punctuation aggressively; unescape common ones
    .replace(/\\([[\]()'"~^_*#&<>$|])/g, '$1')
    // literal <id> (cookie-name placeholder in the Cookie Policy tables)
    // reads as an HTML tag and gets dropped by react-markdown — escape it
    .replace(/<(id)>/gi, '\\<$1\\>')
    // collapse 3+ blank lines
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The lawyer docs carry their title as a leading fully-bold paragraph
 *  (e.g. **Uvera Terms of Service**), not a heading style. Use it as the
 *  title and strip it from the body (the viewer renders its own title
 *  header). Section headings (## 1. …) stay in the body untouched. */
function extractTitle(md, fallback) {
  const m = md.match(/^\*\*(.+?)\*\*\s*$/m);
  if (!m || md.indexOf(m[0]) > 200) return { title: fallback, body: md };
  const title = m[1].trim();
  const body = md.replace(m[0], '').trim();
  return { title, body };
}

let converted = 0;
const failures = [];
for (const [enBase, zhBase, slug, docNo] of DOCS) {
  for (const [base, lang] of [[enBase, 'en'], [zhBase, 'zh']]) {
    const src = join(SRC_DIR, `${base}.docx`);
    if (!existsSync(src)) { failures.push(`MISSING ${base}.docx`); continue; }
    try {
      const raw = clean(pandoc(src));
      const fallbackTitle = lang === 'en'
        ? enBase.replace(/^\d+_/, '').replace(/_/g, ' ')
        : zhBase.replace(/^\d+_/, '').replace(/_中文版$/, '');
      const { title, body } = extractTitle(raw, fallbackTitle);
      const out = [
        '---',
        `slug: ${slug}`,
        `lang: ${lang}`,
        `doc_no: ${docNo}`,
        `title: "${title.replace(/"/g, '\\"')}"`,
        `source: "${base}.docx"`,
        '---',
        '',
        body,
        '',
      ].join('\n');
      writeFileSync(join(OUT_DIR, `${slug}.${lang}.md`), out);
      converted++;
      console.log(`✓ ${slug}.${lang}.md  (${title})`);
    } catch (e) {
      failures.push(`FAIL ${base}.docx — ${e.message}`);
    }
  }
}

console.log(`\n${converted} files converted → ${OUT_DIR}`);
if (failures.length) {
  console.error('Problems:\n  ' + failures.join('\n  '));
  process.exit(1);
}
