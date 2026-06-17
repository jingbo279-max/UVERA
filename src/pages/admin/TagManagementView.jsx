import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Tag, Plus, PencilSimple, Check, X, CaretRight, Info } from '@phosphor-icons/react';
import { CONTENT_TAG_TREE } from '../../data/contentTags';
import { createTag, updateTag, setTagPublished } from '../../api/tagService';

/* §2026-06-16 — 标签管理(Tag Management):维护三级内容标签**分类树**。
 *
 *   一级:纯音乐 / MV / 短视频 / 微电影   二级:风格 …   三级:流行 / 电子 / 嘻哈 …
 *
 *   职责分工:本页只管「定义标签分类」;给视频**打标签 + 按级别搜索**在
 *   「用户作品」页(WorksView)做。两处共享 AdminDashboard 持有的同一棵树。
 *
 *   后端接入(plan/视频标签系统执行计划.md):
 *     · 树来自 `GET /api/admin/tags`(AdminDashboard 拉取后经 `tree` 传入)。
 *     · 增/改/上下架:**乐观更新本地(snappy + 本地 dev 无后端也能用)** + 调
 *       tagService 持久化,成功后 `reload()` 用后端真值刷新(上下架级联由 DB
 *       RPC 完成,reload 后看到级联结果)。
 *     · **标签不允许删除**(规则 7):无删除按钮、无删除接口。下线统一用「下架」。
 *   UI chrome 走 i18n('admin' ns, tags.*);标签名本身是内容数据,不做 i18n。
 */

const newId = () => 't' + Math.random().toString(36).slice(2, 9);

/* 把整棵子树设为某上/下架状态(下架级联向下用,乐观更新)。 */
function setSubtreePublished(node, val) {
  return { ...node, published: val, children: (node.children || []).map((c) => setSubtreePublished(c, val)) };
}

/* 乐观级联(与后端 content_tag_set_published 一致):下架连子孙、上架连祖先。 */
function cascadePublish(nodes, id, newPub) {
  let hitInSubtree = false;
  const walk = (list) => list.map((n) => {
    if (n.id === id) {
      hitInSubtree = true;
      return newPub === false ? setSubtreePublished(n, false) : { ...n, published: true };
    }
    if (n.children?.length) {
      const before = hitInSubtree;
      const children = walk(n.children);
      if (!before && hitInSubtree && newPub === true) return { ...n, published: true, children };
      return { ...n, children };
    }
    return n;
  });
  return walk(nodes);
}

/* 单列(一个层级)。受控:items + 选中态 + add/rename/publish 回调。无删除(规则 7)。 */
function TagColumn({ levelLabel, items, selectedId, onSelect, onAdd, onRename, onTogglePublish, isLeaf, disabled, emptyHint, t }) {
  const [adding, setAdding] = useState(false);
  const [addValue, setAddValue] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');

  const commitAdd = () => { const v = addValue.trim(); if (v) onAdd(v); setAddValue(''); setAdding(false); };
  const commitEdit = (id) => { const v = editValue.trim(); if (v) onRename(id, v); setEditingId(null); setEditValue(''); };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-zinc-200">{levelLabel}</span>
          <span className="text-xs text-zinc-500 bg-zinc-900 rounded-full px-2 py-0.5">{items.length}</span>
        </div>
        <button
          onClick={() => { if (!disabled) { setAdding(true); setEditingId(null); } }}
          disabled={disabled}
          className="flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        ><Plus size={12} weight="bold" /> {t('tags.add')}</button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1 min-h-[300px] [scrollbar-width:thin]">
        {disabled && (
          <div className="h-full flex items-center justify-center text-center text-xs text-zinc-600 px-4 py-10">{emptyHint}</div>
        )}
        {!disabled && adding && (
          <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-zinc-900 border border-blue-500/40">
            <input autoFocus value={addValue} onChange={(e) => setAddValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') commitAdd(); if (e.key === 'Escape') { setAdding(false); setAddValue(''); } }}
              placeholder={t('tags.namePlaceholder')}
              className="flex-1 min-w-0 bg-transparent text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none" />
            <button onClick={commitAdd} className="p-1 text-green-400 hover:bg-green-400/10 rounded"><Check size={14} /></button>
            <button onClick={() => { setAdding(false); setAddValue(''); }} className="p-1 text-zinc-500 hover:bg-zinc-800 rounded"><X size={14} /></button>
          </div>
        )}
        {!disabled && items.length === 0 && !adding && (
          <div className="h-full flex items-center justify-center text-center text-xs text-zinc-600 px-4 py-10">{emptyHint}</div>
        )}
        {!disabled && items.map((item) => {
          const active = item.id === selectedId;
          if (editingId === item.id) {
            return (
              <div key={item.id} className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-zinc-900 border border-blue-500/40">
                <input autoFocus value={editValue} onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(item.id); if (e.key === 'Escape') setEditingId(null); }}
                  className="flex-1 min-w-0 bg-transparent text-sm text-zinc-100 focus:outline-none" />
                <button onClick={() => commitEdit(item.id)} className="p-1 text-green-400 hover:bg-green-400/10 rounded"><Check size={14} /></button>
                <button onClick={() => setEditingId(null)} className="p-1 text-zinc-500 hover:bg-zinc-800 rounded"><X size={14} /></button>
              </div>
            );
          }
          return (
            <div key={item.id} onClick={() => onSelect?.(item.id)}
              className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors ${active ? 'bg-blue-600/15 text-blue-300' : 'text-zinc-300 hover:bg-zinc-900'}`}>
              <span className={`flex-1 min-w-0 truncate text-sm ${item.published === false ? 'text-zinc-600 line-through decoration-zinc-700' : ''}`}>{item.name}</span>
              {/* 上架/下架 切换(常显)— 只有上架标签能被打标 */}
              <button onClick={(e) => { e.stopPropagation(); onTogglePublish(item.id, item.published === false); }} title={t('tags.toggleShelf')}
                className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded-full border transition-colors ${item.published === false ? 'bg-zinc-800 border-zinc-700 text-zinc-500 hover:text-zinc-300' : 'bg-green-500/10 border-green-500/30 text-green-400 hover:bg-green-500/20'}`}>
                {item.published === false ? t('tags.inactive') : t('tags.active')}
              </button>
              {!isLeaf && <span className="text-[11px] text-zinc-500 shrink-0">{item.children?.length || 0}</span>}
              <button onClick={(e) => { e.stopPropagation(); setEditingId(item.id); setEditValue(item.name); }}
                className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-blue-300 transition-opacity" title={t('common.edit')}><PencilSimple size={13} /></button>
              {!isLeaf && <CaretRight size={13} className={`shrink-0 ${active ? 'text-blue-300' : 'text-zinc-600'}`} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function TagManagementView({ tree = CONTENT_TAG_TREE, setTree = () => {}, reload }) {
  const { t } = useTranslation('admin');
  const [sel1, setSel1] = useState(tree[0]?.id || null);
  const [sel2, setSel2] = useState(tree[0]?.children?.[0]?.id || null);

  // 树从种子切到后端真值(或 reload)后,旧选中 id 可能失效 → 重对齐到有效项,避免列空白。
  useEffect(() => {
    const n1 = tree.find((n) => n.id === sel1);
    if (!n1) {
      setSel1(tree[0]?.id || null);
      setSel2(tree[0]?.children?.[0]?.id || null);
    } else if (sel2 && !(n1.children || []).some((c) => c.id === sel2)) {
      setSel2(n1.children?.[0]?.id || null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree]);

  const node1 = tree.find((n) => n.id === sel1) || null;
  const l2Items = node1?.children || [];
  const node2 = l2Items.find((n) => n.id === sel2) || null;
  const l3Items = node2?.children || [];

  // 乐观更新本地 + 后端持久化(成功后 reload 拿真值;失败保留本地,本地 dev 无后端也能用)
  const persist = (promise) => {
    Promise.resolve(promise)
      .then(() => { if (typeof reload === 'function') reload(); })
      .catch((e) => console.warn('[tags] 保存失败(本地 dev 无 Worker 时正常,部署后生效):', e?.message));
  };

  const mutL1Children = (fn) => setTree((tr) => tr.map((n) => (n.id === sel1 ? { ...n, children: fn(n.children || []) } : n)));
  const mutL2Children = (fn) => mutL1Children((c) => c.map((n) => (n.id === sel2 ? { ...n, children: fn(n.children || []) } : n)));

  // ── L1 ──
  const addL1 = (name) => { setTree((tr) => [...tr, { id: newId(), name, published: true, children: [] }]); persist(createTag(name, 1, null)); };
  const renameL1 = (id, name) => { setTree((tr) => tr.map((n) => (n.id === id ? { ...n, name } : n))); persist(updateTag(id, { name })); };
  const selectL1 = (id) => { setSel1(id); const n = tree.find((x) => x.id === id); setSel2(n?.children?.[0]?.id || null); };
  // ── L2 ──
  const addL2 = (name) => { mutL1Children((c) => [...c, { id: newId(), name, published: true, children: [] }]); persist(createTag(name, 2, sel1)); };
  const renameL2 = (id, name) => { mutL1Children((c) => c.map((n) => (n.id === id ? { ...n, name } : n))); persist(updateTag(id, { name })); };
  // ── L3 ──
  const addL3 = (name) => { mutL2Children((c) => [...c, { id: newId(), name, published: true }]); persist(createTag(name, 3, sel2)); };
  const renameL3 = (id, name) => { mutL2Children((c) => c.map((n) => (n.id === id ? { ...n, name } : n))); persist(updateTag(id, { name })); };
  // ── 上/下架(任意层级共用;后端 RPC 级联,reload 后看到级联结果)──
  const togglePublish = (id, newPub) => { setTree((tr) => cascadePublish(tr, id, newPub)); persist(setTagPublished(id, newPub)); };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <Tag size={20} className="text-blue-400" weight="fill" />
          <h3 className="text-lg font-medium text-white">{t('tags.title')}</h3>
        </div>
        <p className="text-sm text-zinc-400 mt-1">{t('tags.subtitle')}</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-4">
        <TagColumn t={t} levelLabel={t('tags.level1')} items={tree} selectedId={sel1} onSelect={selectL1}
          onAdd={addL1} onRename={renameL1} onTogglePublish={togglePublish} emptyHint={t('tags.empty1')} />
        <TagColumn t={t} levelLabel={t('tags.level2')} items={l2Items} selectedId={sel2} onSelect={setSel2}
          onAdd={addL2} onRename={renameL2} onTogglePublish={togglePublish} disabled={!node1}
          emptyHint={node1 ? t('tags.emptyChild') : t('tags.selectParent')} />
        <TagColumn t={t} levelLabel={t('tags.level3')} items={l3Items} selectedId={null} onSelect={undefined}
          onAdd={addL3} onRename={renameL3} onTogglePublish={togglePublish} isLeaf disabled={!node2}
          emptyHint={node2 ? t('tags.emptyChild') : t('tags.selectParent')} />
      </div>

      <div className="flex items-start gap-2 text-xs text-zinc-400 bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2">
        <CaretRight size={14} className="shrink-0 mt-0.5 text-zinc-500" />
        <span>{t('tags.videoNote')}</span>
      </div>
    </div>
  );
}
