/* §2026-06-16 视频标签系统 — 后台前端接入层。
 *
 *   走**前端 supabase client(anon key + 管理员登录 JWT)+ RLS + RPC**,与用户/订单页同一套,
 *   所以 `npm run dev`(无 Worker、无本地 service_role)也能直接增删改查。
 *
 *   · 读 / 增 / 改名:supabase.from('content_tags')…(RLS `content_tags_admin_full` 放行管理员)
 *   · 上下架级联:supabase.rpc('content_tag_set_published')(SECURITY DEFINER,跨行级联 + 不动 work_tags)
 *   · 视频打标:supabase.rpc('work_set_tags')(补祖先 / 仅上架 / 单一级分支 / 整体替换 校验)
 *   · 读视频标签:supabase.from('work_tags')…
 *
 *   依赖迁移:20260616000001(建表/RPC/RLS)+ 20260616000002(admin_full 策略 + RPC 守卫)。
 *   函数签名与旧版(Worker 端点)保持一致,调用方(TagManagementView / WorksView)无需改动。
 */
import { supabase } from './supabaseClient';

const TAG_COLS = 'id,name,level,parent_id,published,sort_order';
const toNode = (t) => ({ id: t.id, name: t.name, level: t.level, parentId: t.parent_id, published: t.published, sortOrder: t.sort_order });

/** 拉取三级标签树(嵌套,节点含 published / children)。 */
export async function fetchTagTree() {
  const { data, error } = await supabase
    .from('content_tags')
    .select(TAG_COLS)
    .order('level', { ascending: true })
    .order('sort_order', { ascending: true });
  if (error) throw new Error(error.message);
  const byId = {};
  (data || []).forEach((t) => { byId[t.id] = { ...toNode(t), children: [] }; });
  const tree = [];
  (data || []).forEach((t) => {
    const node = byId[t.id];
    if (t.parent_id && byId[t.parent_id]) byId[t.parent_id].children.push(node);
    else if (!t.parent_id) tree.push(node);
  });
  return tree;
}

/** 新建标签 → 返回新节点。level∈{1,2,3};level>1 必须给 parentId(父层级由 DB 触发器兜底)。 */
export async function createTag(name, level, parentId = null) {
  const { data, error } = await supabase
    .from('content_tags')
    .insert({ name, level, parent_id: parentId, published: true })
    .select(TAG_COLS)
    .single();
  if (error) throw new Error(error.message);
  return toNode(data);
}

/** 改名 / 改排序。patch = { name?, sortOrder? }。 */
export async function updateTag(id, patch = {}) {
  const upd = {};
  if (typeof patch.name === 'string' && patch.name.trim()) upd.name = patch.name.trim();
  if (Number.isFinite(patch.sortOrder)) upd.sort_order = patch.sortOrder;
  if (!Object.keys(upd).length) return;
  const { error } = await supabase.from('content_tags').update(upd).eq('id', id);
  if (error) throw new Error(error.message);
}

/** 上/下架(后端 RPC 级联:下架连子孙、上架连祖先;不动视频已打的关联)。 */
export async function setTagPublished(id, published) {
  const { error } = await supabase.rpc('content_tag_set_published', { p_id: id, p_published: published });
  if (error) throw new Error(error.message);
}

/** 批量拉取多个视频已打的标签 → { workId: [tagId, ...] }。 */
export async function fetchWorkTags(workIds) {
  const ids = (workIds || []).filter(Boolean);
  if (!ids.length) return {};
  const { data, error } = await supabase.from('work_tags').select('work_id,tag_id').in('work_id', ids);
  if (error) throw new Error(error.message);
  const map = {};
  (data || []).forEach((x) => { (map[x.work_id] = map[x.work_id] || []).push(x.tag_id); });
  return map;
}

/** 设置某视频的标签(整体替换,RPC 校验补全)→ 返回最终 tagIds。 */
export async function setWorkTags(workId, tagIds) {
  const { error } = await supabase.rpc('work_set_tags', { p_work_id: workId, p_tag_ids: tagIds || [] });
  if (error) throw new Error(error.message);
  const { data } = await supabase.from('work_tags').select('tag_id').eq('work_id', workId);
  return (data || []).map((x) => x.tag_id);
}
