import React from 'react';
import { useTranslation } from 'react-i18next';
import { X, Check } from '@phosphor-icons/react';

/* §2026-06-16 — 给一个视频打标签的弹窗。**可选任意级别**(一级 / 二级 / 三级),多选。
 *   按树层级缩进展示:一级 → 其下二级 → 二级下的三级,每个节点都是可点 chip。
 *   复用于用户作品页(WorksView,网格 + 列表两种模式)。tree 来自 data/contentTags。
 *   props:
 *     · tree         — 标签树
 *     · title        — 弹窗标题(视频标题)
 *     · selectedIds  — 当前已选标签 id(任意级别)
 *     · onToggle(id) — 切换某个标签
 *     · onClose()    — 关闭
 */
export default function TagAssignModal({ tree, title, selectedIds = [], onToggle, onClose }) {
  const { t } = useTranslation('admin');
  const sel = new Set(selectedIds);

  const Pill = ({ node, size = 'md' }) => {
    const on = sel.has(node.id);
    const off = node.published === false; // 下架:不可打标
    return (
      <button
        onClick={() => { if (!off) onToggle(node.id); }}
        disabled={off}
        title={off ? t('tags.inactiveCantTag') : undefined}
        className={`inline-flex items-center gap-1 rounded-full border transition-colors ${size === 'sm' ? 'text-xs px-2.5 py-1' : 'text-sm px-3 py-1.5'} ${
          off ? 'bg-zinc-900/50 border-zinc-800 text-zinc-600 line-through decoration-zinc-700 cursor-not-allowed'
            : on ? 'bg-blue-600/20 border-blue-500/50 text-blue-200' : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
        }`}
      >
        {on && !off && <Check size={size === 'sm' ? 11 : 13} weight="bold" />}{node.name}
        {off && <span className="ml-0.5 text-[9px] no-underline">{t('tags.inactive')}</span>}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="min-w-0">
            <div className="text-sm font-medium text-white truncate">{title}</div>
            <div className="text-xs text-zinc-500">{t('tags.assignTitle')}</div>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-500 hover:text-zinc-200"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 [scrollbar-width:thin]">
          {(tree || []).length === 0 && <div className="text-sm text-zinc-500 text-center py-8">{t('tags.noL3')}</div>}
          {(tree || []).map((l1) => (
            <div key={l1.id} className="rounded-xl border border-zinc-800/70 p-3 space-y-2">
              {/* 一级 */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-zinc-600 w-6 shrink-0">L1</span>
                <Pill node={l1} />
              </div>
              {/* 二级 + 三级 */}
              {(l1.children || []).map((l2) => (
                <div key={l2.id} className="pl-8 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wide text-zinc-600 w-6 shrink-0">L2</span>
                    <Pill node={l2} size="sm" />
                  </div>
                  {(l2.children || []).length > 0 && (
                    <div className="flex items-start gap-2 pl-0">
                      <span className="text-[10px] uppercase tracking-wide text-zinc-600 w-6 shrink-0 mt-1.5">L3</span>
                      <div className="flex flex-wrap gap-1.5">
                        {(l2.children || []).map((l3) => <Pill key={l3.id} node={l3} size="sm" />)}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-zinc-800 flex items-center justify-between">
          <span className="text-xs text-zinc-500">{t('tags.selectedCount', { count: selectedIds.length })}</span>
          <button onClick={onClose} className="text-sm px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium">{t('tags.done')}</button>
        </div>
      </div>
    </div>
  );
}
