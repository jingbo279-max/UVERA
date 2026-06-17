/* §2026-06-16 — 内容标签三级树:单一数据源。
 *
 *   · 标签管理页(标签树)维护它(增删改 + **上架/下架**)
 *   · 用户作品页用它给视频打**任意级别**标签 + 按一/二/三级**各自独立**搜索
 *
 *   一级:纯音乐 / MV / 短视频 / 微电影    二级:风格 …    三级:流行 / 电子 / 嘻哈 …
 *
 *   `published`(上架)= 该标签是否可用于「打标」。只有上架标签能新打到视频上;
 *   下架标签在打标弹窗里禁用(已打的历史标签仍显示、可移除,但不能新打)。
 *
 *   ⚠️ 当前为前端种子数据(预览)。接后端后改由 /api/admin/tags 提供同样结构
 *   (含 published),作品的 tag_ids 存到作品记录上。
 */
export const CONTENT_TAG_TREE = [
  {
    id: 'l1_music', name: '纯音乐', published: true, children: [
      {
        id: 'l2_style', name: '风格', published: true, children: [
          { id: 'l3_pop', name: '流行', published: true },
          { id: 'l3_edm', name: '电子', published: true },
          { id: 'l3_hiphop', name: '嘻哈', published: true },
        ],
      },
    ],
  },
  { id: 'l1_mv', name: 'MV', published: true, children: [] },
  { id: 'l1_short', name: '短视频', published: true, children: [] },
  { id: 'l1_film', name: '微电影', published: true, children: [] },
];

/** 扁平化所有三级标签,带 L1/L2 路径 + published。 */
export function flattenL3(tree) {
  const out = [];
  (tree || []).forEach((l1) => (l1.children || []).forEach((l2) => (l2.children || []).forEach((l3) =>
    out.push({ id: l3.id, name: l3.name, published: l3.published !== false, l1Id: l1.id, l1Name: l1.name, l2Id: l2.id, l2Name: l2.name }))));
  return out;
}

/** 扁平化**所有层级**的节点(L1/L2/L3),带 level + 祖先 id/名 + path + published。
 *  视频可打**任意级别**的标签,所以打标签 / chips 名称查找 / 按级别筛选都用它。
 *  - L1 节点:level=1,l1Id=自身,l2Id=null
 *  - L2 节点:level=2,l1Id=父,l2Id=自身
 *  - L3 节点:level=3,l1Id/l2Id=祖先,id=自身 */
export function flattenAll(tree) {
  const out = [];
  (tree || []).forEach((l1) => {
    out.push({ id: l1.id, name: l1.name, level: 1, published: l1.published !== false, l1Id: l1.id, l1Name: l1.name, l2Id: null, l2Name: null, path: '' });
    (l1.children || []).forEach((l2) => {
      out.push({ id: l2.id, name: l2.name, level: 2, published: l2.published !== false, l1Id: l1.id, l1Name: l1.name, l2Id: l2.id, l2Name: l2.name, path: l1.name });
      (l2.children || []).forEach((l3) => {
        out.push({ id: l3.id, name: l3.name, level: 3, published: l3.published !== false, l1Id: l1.id, l1Name: l1.name, l2Id: l2.id, l2Name: l2.name, path: `${l1.name} · ${l2.name}` });
      });
    });
  });
  return out;
}

/** 某一层级的全部标签(level=1/2/3),用于「各级别独立搜索」的三个下拉。
 *  level≥2 带 `path`(上级路径)以便重名时区分。 */
export function tagsAtLevel(tree, level) {
  if (level === 1) return (tree || []).map((n) => ({ id: n.id, name: n.name, published: n.published !== false }));
  if (level === 2) return (tree || []).flatMap((l1) => (l1.children || []).map((l2) => ({ id: l2.id, name: l2.name, published: l2.published !== false, path: l1.name })));
  return flattenL3(tree).map((x) => ({ id: x.id, name: x.name, published: x.published, path: `${x.l1Name} · ${x.l2Name}` }));
}
