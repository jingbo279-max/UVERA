-- §2026-06-16 标签系统改为「前端 supabase client + RLS + RPC」访问(与用户/订单页一致),
--   这样 `npm run dev`(无 Worker、无本地 service_role)也能直接增删改查。
--   依赖:20260616000001_content_tags.sql 已应用(两表 + 2 RPC + RLS 已开,但无策略)。
--   幂等:可重复执行。

-- ── 1. admin_full RLS:管理员(JWT user_metadata.is_admin)可读写 ──────────────
--   沿用项目既有 public.is_admin() 模式(见 drama settlements/wallet 等表)。
--   前端用 anon key + 管理员登录 JWT 调 supabase.from('content_tags')…,RLS 放行。
drop policy if exists content_tags_admin_full on public.content_tags;
create policy content_tags_admin_full on public.content_tags
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists work_tags_admin_full on public.work_tags;
create policy work_tags_admin_full on public.work_tags
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ── 2. RPC 重定义,加访问守卫 ────────────────────────────────────────────────
--   SECURITY DEFINER 函数被 PostgREST 暴露,默认任何登录用户可调 → 必须自查权限。
--   放行两类调用方:① 管理员 JWT(前端 client);② service_role(Worker 端点,JWT role=service_role)。
--   级联/校验逻辑不变(见 20260616000001)。

create or replace function public.content_tag_set_published(p_id uuid, p_published boolean)
returns void language plpgsql security definer as $$
begin
  if not public.is_admin() and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'content_tag_set_published: admin only';
  end if;
  -- ⚠️ 只更新 content_tags.published(级联),绝不触碰 work_tags(下架不删关联)。
  if p_published then
    with recursive anc as (
      select id, parent_id from public.content_tags where id = p_id
      union all
      select t.id, t.parent_id from public.content_tags t join anc on t.id = anc.parent_id
    )
    update public.content_tags set published = true, updated_at = now()
    where id in (select id from anc);
  else
    with recursive desc_ as (
      select id from public.content_tags where id = p_id
      union all
      select t.id from public.content_tags t join desc_ on t.parent_id = desc_.id
    )
    update public.content_tags set published = false, updated_at = now()
    where id in (select id from desc_);
  end if;
end $$;

create or replace function public.work_set_tags(p_work_id uuid, p_tag_ids uuid[])
returns void language plpgsql security definer as $$
declare
  v_l1_count int;
  v_final uuid[];
begin
  if not public.is_admin() and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'work_set_tags: admin only';
  end if;
  if p_tag_ids is null or array_length(p_tag_ids, 1) is null then
    delete from public.work_tags where work_id = p_work_id;
    return;
  end if;

  with recursive sel as (
    select id, parent_id from public.content_tags where id = any(p_tag_ids)
    union all
    select t.id, t.parent_id from public.content_tags t join sel on t.id = sel.parent_id
  )
  select array_agg(distinct id) into v_final from sel;

  if exists (select 1 from public.content_tags where id = any(v_final) and published = false) then
    raise exception 'contains unpublished (下架) tag';
  end if;

  select count(*) into v_l1_count
  from public.content_tags where id = any(v_final) and level = 1;
  if v_l1_count > 1 then
    raise exception 'tags must belong to a single level-1 branch';
  end if;

  delete from public.work_tags where work_id = p_work_id;
  insert into public.work_tags(work_id, tag_id)
  select p_work_id, unnest(v_final);
end $$;

grant execute on function public.content_tag_set_published(uuid, boolean) to authenticated;
grant execute on function public.work_set_tags(uuid, uuid[]) to authenticated;
