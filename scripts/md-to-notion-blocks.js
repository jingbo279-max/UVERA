/**
 * md-to-notion-blocks.js
 * Converts Markdown text to Notion API block format (ESM)
 *
 * Supported syntax:
 *  - Headings: # H1, ## H2, ### H3
 *  - Bullet list: - item or * item
 *  - Numbered list: 1. item
 *  - Code block: ```lang ... ```
 *  - Inline code: `code`
 *  - Bold: **text** or __text__
 *  - Italic: *text* or _text_
 *  - Links: [text](url)
 *  - Horizontal rule: ---
 *  - Blockquote: > text
 *  - Tables: rendered as paragraph rows
 *  - Paragraph: plain text
 */

const MAX_RICH_TEXT_LENGTH = 2000;

// Notion's supported code block languages
const NOTION_LANGUAGES = new Set([
  'abap','abc','agda','arduino','ascii art','assembly','bash','basic','bnf','c','c#','c++',
  'clojure','coffeescript','coq','css','dart','dhall','diff','docker','ebnf','elixir','elm',
  'erlang','f#','flow','fortran','gherkin','glsl','go','graphql','groovy','haskell','hcl',
  'html','idris','java','javascript','json','julia','kotlin','latex','less','lisp','livescript',
  'llvm ir','lua','makefile','markdown','markup','matlab','mathematica','mermaid','nix',
  'notion formula','objective-c','ocaml','pascal','perl','php','plain text','powershell',
  'prolog','protobuf','purescript','python','r','racket','reason','ruby','rust','sass',
  'scala','scheme','scss','shell','smalltalk','solidity','sql','swift','toml','typescript',
  'vb.net','verilog','vhdl','visual basic','webassembly','xml','yaml','java/c/c++/c#',
]);

// Map common aliases to Notion-supported names
const LANG_ALIASES = {
  'sh': 'shell', 'zsh': 'shell', 'fish': 'shell',
  'js': 'javascript', 'jsx': 'javascript', 'mjs': 'javascript',
  'ts': 'typescript', 'tsx': 'typescript',
  'py': 'python', 'python3': 'python',
  'rb': 'ruby',
  'golang': 'go',
  'nginx': 'plain text', 'apache': 'plain text', 'conf': 'plain text',
  'text': 'plain text', 'txt': 'plain text', '': 'plain text',
  'md': 'markdown', 'mdx': 'markdown',
  'dockerfile': 'docker',
  'tf': 'hcl', 'terraform': 'hcl',
  'ps1': 'powershell',
  'rs': 'rust',
  'kt': 'kotlin',
  'cs': 'c#',
  'cpp': 'c++',
  'objc': 'objective-c',
  'proto': 'protobuf',
};

function normalizeLanguage(lang) {
  const lower = (lang || '').toLowerCase().trim();
  if (NOTION_LANGUAGES.has(lower)) return lower;
  if (LANG_ALIASES[lower]) return LANG_ALIASES[lower];
  return 'plain text';
}

// Only use as Notion link if it's an absolute HTTP(S) URL
function isAbsoluteUrl(url) {
  return /^https?:\/\//i.test(url);
}

/**
 * Parse inline markdown (bold, italic, code, links) into Notion rich_text array
 */
function parseInlineMarkdown(text) {
  if (!text || text.trim() === '') return [];

  const richTexts = [];
  const pattern = /(\*\*|__)(.+?)\1|(\*|_)(.+?)\3|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|([^*_`[\]]+)/g;

  let match;
  while ((match = pattern.exec(text)) !== null) {
    if (match[1] && match[2]) {
      richTexts.push({ type: 'text', text: { content: match[2] }, annotations: { bold: true } });
    } else if (match[3] && match[4]) {
      richTexts.push({ type: 'text', text: { content: match[4] }, annotations: { italic: true } });
    } else if (match[5]) {
      richTexts.push({ type: 'text', text: { content: match[5] }, annotations: { code: true } });
    } else if (match[6] && match[7]) {
      // Only add link property for absolute HTTP(S) URLs; relative paths render as plain text
      const linkObj = isAbsoluteUrl(match[7]) ? { link: { url: match[7] } } : {};
      richTexts.push({ type: 'text', text: { content: match[6], ...linkObj } });
    } else if (match[8]) {
      richTexts.push({ type: 'text', text: { content: match[8] } });
    }
  }

  // Truncate individual rich_text items exceeding Notion's limit
  return richTexts.flatMap((rt) => {
    if (rt.text.content.length <= MAX_RICH_TEXT_LENGTH) return [rt];
    const chunks = [];
    for (let i = 0; i < rt.text.content.length; i += MAX_RICH_TEXT_LENGTH) {
      chunks.push({ ...rt, text: { ...rt.text, content: rt.text.content.slice(i, i + MAX_RICH_TEXT_LENGTH) } });
    }
    return chunks;
  });
}

function makeBlock(type, richText, extra = {}) {
  return { object: 'block', type, [type]: { rich_text: richText, ...extra } };
}

/**
 * Convert Markdown string to an array of Notion block objects
 */
export function mdToNotionBlocks(markdown) {
  if (!markdown) return [];

  const lines = markdown.split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // ── Fenced code block ────────────────────────────────────────────────────
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim() || 'plain text';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      const code = codeLines.join('\n');
      for (let c = 0; c < Math.max(1, code.length); c += MAX_RICH_TEXT_LENGTH) {
        blocks.push({
          object: 'block', type: 'code',
          code: { rich_text: [{ type: 'text', text: { content: code.slice(c, c + MAX_RICH_TEXT_LENGTH) || '' } }], language: normalizeLanguage(lang) },
        });
      }
      i++;
      continue;
    }

    // ── Horizontal rule ──────────────────────────────────────────────────────
    if (/^---+$/.test(line.trim()) || /^\*\*\*+$/.test(line.trim())) {
      blocks.push({ object: 'block', type: 'divider', divider: {} });
      i++; continue;
    }

    // ── Headings ─────────────────────────────────────────────────────────────
    const h1 = line.match(/^# (.+)/);
    if (h1) { blocks.push(makeBlock('heading_1', parseInlineMarkdown(h1[1]))); i++; continue; }
    const h2 = line.match(/^## (.+)/);
    if (h2) { blocks.push(makeBlock('heading_2', parseInlineMarkdown(h2[1]))); i++; continue; }
    const h3 = line.match(/^### (.+)/);
    if (h3) { blocks.push(makeBlock('heading_3', parseInlineMarkdown(h3[1]))); i++; continue; }
    const h4plus = line.match(/^#{4,} (.+)/);
    if (h4plus) {
      blocks.push(makeBlock('paragraph', [{ type: 'text', text: { content: h4plus[1] }, annotations: { bold: true } }]));
      i++; continue;
    }

    // ── Blockquote ───────────────────────────────────────────────────────────
    const quote = line.match(/^> (.+)/);
    if (quote) { blocks.push(makeBlock('quote', parseInlineMarkdown(quote[1]))); i++; continue; }

    // ── Bullet list ──────────────────────────────────────────────────────────
    const bullet = line.match(/^[-*+] (.+)/);
    if (bullet) { blocks.push(makeBlock('bulleted_list_item', parseInlineMarkdown(bullet[1]))); i++; continue; }

    // ── Numbered list ─────────────────────────────────────────────────────────
    const numbered = line.match(/^\d+\. (.+)/);
    if (numbered) { blocks.push(makeBlock('numbered_list_item', parseInlineMarkdown(numbered[1]))); i++; continue; }

    // ── Table ─────────────────────────────────────────────────────────────────
    if (line.startsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        if (!/^\|[-| :]+\|$/.test(lines[i].trim())) tableLines.push(lines[i]);
        i++;
      }
      tableLines.forEach((tl) => {
        const cells = tl.split('|').filter((_, idx, arr) => idx > 0 && idx < arr.length - 1).map((c) => c.trim()).join(' | ');
        if (cells.trim()) blocks.push(makeBlock('paragraph', parseInlineMarkdown(cells)));
      });
      continue;
    }

    // ── Empty line ────────────────────────────────────────────────────────────
    if (line.trim() === '') { i++; continue; }

    // ── Paragraph ─────────────────────────────────────────────────────────────
    const rt = parseInlineMarkdown(line);
    if (rt.length > 0) blocks.push(makeBlock('paragraph', rt));
    i++;
  }

  return blocks;
}
