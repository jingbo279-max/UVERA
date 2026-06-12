import React, { useState, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MagnifyingGlass, FileText, BookOpen, Wrench, Package } from '@phosphor-icons/react';

/*
 * §2026-06-11 — 甲方交付文档内置查看器（DeliveryDocsView）。
 *
 * 单一来源：直接 `?raw` 引入 repo 里的 markdown（构建即最新，零同步脚本）。
 * docs md 改 → 下次部署本 viewer 自动最新。维护纪律见 CLAUDE.md「交付文档维护」。
 *
 * 暴露范围：onboarding 全量 + product 全量 +
 * engineering 概览（TECH-STACK / DEPLOY-POLICY / BACKEND-STYLE-GUIDE）
 *   + 技术参考（api-and-integrations / seedance / credit-enforcement-design，
 *     §2026-06-12 fei 加入，已 secret 扫描确认无凭据真值）。
 * engineering 内部工作文档（credit-enforcement-plan 实施计划 / known-issues bug 表）仍不进 viewer。
 * legal（合规）2026-06-11 Leon 决定移出 viewer（仍在 docs/legal/，App /terms 等页照常）。
 *
 * 新增一篇文档 = 这里加一行 `?raw` import + 塞进对应分组。
 */

// — Onboarding（接管引导）—
import obReadme   from '../../../docs/onboarding/README.md?raw';
import obSetup    from '../../../docs/onboarding/01-local-setup.md?raw';
import obServices from '../../../docs/onboarding/02-services-access.md?raw';
import obMap      from '../../../docs/onboarding/03-project-map.md?raw';
import obDeploy   from '../../../docs/onboarding/04-deploy.md?raw';
import obOps      from '../../../docs/onboarding/05-operations.md?raw';
// — Product（产品）—
import pGA        from '../../../docs/product/GA-DELIVERABLES.md?raw';
import pPlans     from '../../../docs/product/PLANS.md?raw';
import pDesign    from '../../../docs/product/PRODUCT-DESIGN.md?raw';
import pNarrative from '../../../docs/product/PRODUCT-NARRATIVE.md?raw';
import pLegal     from '../../../docs/product/TERMS-LEGAL-OVERVIEW.md?raw';
// — Engineering（技术概览）—
import eTech      from '../../../docs/engineering/TECH-STACK.md?raw';
import eDeploy    from '../../../docs/engineering/DEPLOY-POLICY.md?raw';
import eStyle     from '../../../docs/engineering/BACKEND-STYLE-GUIDE.md?raw';
// — Engineering（技术参考，§2026-06-12 fei 加入）—
import eApi       from '../../../docs/engineering/api-and-integrations.md?raw';
import eSeedance  from '../../../docs/engineering/seedance-private-asset-library.md?raw';
import eCredit    from '../../../docs/engineering/credit-enforcement-design.md?raw';

/** 剥掉 YAML frontmatter，返回 { title, body }。title 取 frontmatter 的 title:，
 *  缺失时回退到首个 # 标题，再缺失用传入的 fallback。 */
function parseDoc(raw, fallbackTitle) {
  let title = fallbackTitle;
  let body = raw || '';
  const fm = body.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    const titleLine = fm[1].split('\n').find((l) => l.trim().startsWith('title:'));
    if (titleLine) {
      title = titleLine.slice(titleLine.indexOf(':') + 1).trim().replace(/^["']|["']$/g, '');
    }
    body = body.slice(fm[0].length);
  }
  if (title === fallbackTitle) {
    const h1 = body.match(/^#\s+(.+)$/m);
    if (h1) title = h1[1].trim();
  }
  return { title, body };
}

const GROUPS = [
  {
    key: 'onboarding', label: '接管引导', icon: Package,
    docs: [
      ['ob-readme', obReadme, '接管引导总览'],
      ['ob-setup', obSetup, '本地环境搭建'],
      ['ob-services', obServices, '环境变量与服务凭据'],
      ['ob-map', obMap, '项目导览'],
      ['ob-deploy', obDeploy, '部署流程'],
      ['ob-ops', obOps, '日常运维'],
    ],
  },
  {
    key: 'product', label: '产品', icon: BookOpen,
    docs: [
      ['p-narrative', pNarrative, '产品详细描述'],
      ['p-design', pDesign, '产品设计文档'],
      ['p-ga', pGA, 'GA 交付清单'],
      ['p-plans', pPlans, '订阅方案'],
      ['p-legal', pLegal, '法律文书体系说明'],
    ],
  },
  {
    key: 'engineering', label: '技术', icon: Wrench,
    docs: [
      ['e-tech', eTech, '技术栈'],
      ['e-deploy', eDeploy, '部署策略'],
      ['e-style', eStyle, '后端契约风格'],
      ['e-api', eApi, '前后端 API 与第三方接口'],
      ['e-seedance', eSeedance, 'Seedance 私有资产库'],
      ['e-credit', eCredit, '生成积分服务端化设计'],
    ],
  },
];

// 扁平化所有文档（解析 frontmatter）
const ALL_DOCS = GROUPS.flatMap((g) =>
  g.docs.map(([id, raw, fallback]) => {
    const { title, body } = parseDoc(raw, fallback);
    return { id, groupKey: g.key, groupLabel: g.label, title, body };
  })
);

// 深色 admin 主题下的 markdown 样式映射（含 gfm 表格）
const MD_COMPONENTS = {
  h1: ({ node, ...p }) => <h1 className="text-xl font-bold text-white mt-6 mb-3 first:mt-0" {...p} />,
  h2: ({ node, ...p }) => <h2 className="text-lg font-semibold text-white mt-6 mb-2 pb-1 border-b border-zinc-800" {...p} />,
  h3: ({ node, ...p }) => <h3 className="text-base font-semibold text-zinc-100 mt-4 mb-2" {...p} />,
  h4: ({ node, ...p }) => <h4 className="text-sm font-semibold text-zinc-200 mt-3 mb-1" {...p} />,
  p:  ({ node, ...p }) => <p className="text-sm text-zinc-300 leading-relaxed my-2" {...p} />,
  ul: ({ node, ...p }) => <ul className="list-disc pl-5 my-2 space-y-1 text-sm text-zinc-300" {...p} />,
  ol: ({ node, ...p }) => <ol className="list-decimal pl-5 my-2 space-y-1 text-sm text-zinc-300" {...p} />,
  li: ({ node, ...p }) => <li className="leading-relaxed" {...p} />,
  strong: ({ node, ...p }) => <strong className="font-semibold text-white" {...p} />,
  em: ({ node, ...p }) => <em className="italic" {...p} />,
  a:  ({ node, ...p }) => <a className="text-blue-400 hover:underline" target="_blank" rel="noopener noreferrer" {...p} />,
  hr: ({ node, ...p }) => <hr className="my-5 border-zinc-800" {...p} />,
  blockquote: ({ node, ...p }) => <blockquote className="border-l-2 border-blue-500/40 bg-zinc-900/40 pl-3 py-1 my-3 text-sm text-zinc-400" {...p} />,
  code: ({ node, inline, ...p }) =>
    inline
      ? <code className="px-1 py-0.5 rounded bg-zinc-800 text-zinc-200 font-mono text-[12px]" {...p} />
      : <code className="font-mono text-[12px] text-zinc-200" {...p} />,
  pre: ({ node, ...p }) => <pre className="block p-3 my-3 rounded-lg bg-zinc-900 border border-zinc-800 overflow-x-auto" {...p} />,
  table: ({ node, ...p }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full text-sm border-collapse" {...p} />
    </div>
  ),
  thead: ({ node, ...p }) => <thead className="bg-zinc-900" {...p} />,
  th: ({ node, ...p }) => <th className="border border-zinc-800 px-3 py-2 text-left font-semibold text-zinc-200" {...p} />,
  td: ({ node, ...p }) => <td className="border border-zinc-800 px-3 py-2 text-zinc-300 align-top" {...p} />,
};

/** 取某分组第一篇文档的 id（切换大类时定位到它）。 */
const firstDocIdOf = (key) => ALL_DOCS.find((d) => d.groupKey === key)?.id;

export default function DeliveryDocsView() {
  // 两级导航：顶部大类卡片（接管引导/产品/技术/合规）→ 左栏该大类下文档 → 右正文。
  const [activeGroupKey, setActiveGroupKey] = useState(GROUPS[0].key);
  const [activeId, setActiveId] = useState(ALL_DOCS[0]?.id);
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  // 切换大类：高亮卡片 + 左栏切到该大类 + 正文跳到该大类首篇 + 清搜索。
  const selectGroup = (key) => {
    if (key === activeGroupKey) return;
    setActiveGroupKey(key);
    setQuery('');
    setActiveId(firstDocIdOf(key));
  };

  // 左栏：仅当前大类的文档，按搜索词过滤（标题或正文命中）。
  const sidebarDocs = useMemo(() => {
    const inGroup = ALL_DOCS.filter((d) => d.groupKey === activeGroupKey);
    if (!q) return inGroup;
    return inGroup.filter(
      (d) => d.title.toLowerCase().includes(q) || d.body.toLowerCase().includes(q)
    );
  }, [q, activeGroupKey]);

  const activeDoc = ALL_DOCS.find((d) => d.id === activeId) || ALL_DOCS[0];

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      {/* 顶部：大类卡片（最高一级，套 stat card 样式）*/}
      <div className="grid grid-cols-3 gap-3 shrink-0">
        {GROUPS.map((g) => {
          const count = ALL_DOCS.filter((d) => d.groupKey === g.key).length;
          const active = g.key === activeGroupKey;
          return (
            <button
              key={g.key}
              onClick={() => selectGroup(g.key)}
              className={`text-left rounded-xl p-5 border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                active
                  ? 'bg-blue-600/10 border-blue-500/50'
                  : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              <div className="min-w-0">
                <p className={`text-sm mb-1 truncate ${active ? 'text-blue-300' : 'text-zinc-400'}`}>{g.label}</p>
                <h3 className="text-2xl font-bold text-white leading-none">
                  {count}<span className="text-sm font-normal text-zinc-500 ml-1">篇</span>
                </h3>
              </div>
              <div className={`p-3 rounded-lg shrink-0 ${active ? 'bg-blue-500/15 text-blue-400' : 'bg-zinc-800 text-zinc-400'}`}>
                <g.icon size={22} />
              </div>
            </button>
          );
        })}
      </div>

      {/* 下方：左栏（当前大类文档）+ 右正文 */}
      <div className="flex gap-4 flex-1 min-h-0">
        <aside className="w-64 shrink-0 flex flex-col min-h-0 bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="p-3 border-b border-zinc-800">
            <div className="relative">
              <MagnifyingGlass size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`在「${GROUPS.find((g) => g.key === activeGroupKey)?.label}」中搜索…`}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-8 pr-2 py-1.5 text-sm text-zinc-200 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
          </div>
          <nav className="flex-1 min-h-0 overflow-y-auto p-2 [scrollbar-width:thin] [scrollbar-color:rgb(63_63_70)_transparent]">
            {sidebarDocs.length === 0 && (
              <p className="text-xs text-zinc-500 px-2 py-3">无匹配文档</p>
            )}
            {sidebarDocs.map((d) => (
              <button
                key={d.id}
                onClick={() => setActiveId(d.id)}
                className={`w-full text-left flex items-start gap-2 px-2 py-1.5 rounded-lg text-sm cursor-pointer transition-colors ${
                  activeDoc?.id === d.id
                    ? 'bg-blue-600/15 text-blue-300'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <FileText size={14} className="mt-0.5 shrink-0 opacity-70" />
                <span className="leading-snug">{d.title}</span>
              </button>
            ))}
          </nav>
        </aside>

        <section className="flex-1 min-h-0 overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-xl [scrollbar-width:thin] [scrollbar-color:rgb(63_63_70)_transparent]">
          {activeDoc ? (
            <article className="max-w-3xl mx-auto px-8 py-6">
              <div className="mb-4 text-[11px] uppercase tracking-wide text-zinc-500">{activeDoc.groupLabel}</div>
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD_COMPONENTS}>
                {activeDoc.body}
              </ReactMarkdown>
            </article>
          ) : (
            <div className="h-full flex items-center justify-center text-zinc-500 text-sm">选择左侧文档查看</div>
          )}
        </section>
      </div>
    </div>
  );
}
