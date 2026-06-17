-- §2026-06-16 视频标签系统:三级内容标签树 content_tags + 视频↔标签关联 work_tags
-- 见 plan/视频标签系统执行计划.md。
-- 业务规则:三级树;上/下架级联(下架连子孙、上架连祖先);只有上架可打标;
--           一个视频只归一个一级分支;打标自动带祖先;标签不允许删除;下架不删关联。

-- ─────────────────────────── 1. content_tags ───────────────────────────
create table if not exists public.content_tags (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  level       smallint not null check (level between 1 and 3),
  parent_id   uuid references public.content_tags(id) on delete cascade,
  published   boolean not null default true,         -- 上架=true / 下架=false
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 一级无父;二/三级必须有父
do $$ begin
  alter table public.content_tags
    add constraint chk_tag_parent
    check ((level = 1 and parent_id is null) or (level > 1 and parent_id is not null));
exception when duplicate_object then null; end $$;

create index if not exists idx_content_tags_parent  on public.content_tags(parent_id);
create index if not exists idx_content_tags_level   on public.content_tags(level);
create index if not exists idx_content_tags_pub     on public.content_tags(published);
create index if not exists idx_content_tags_sibling on public.content_tags(parent_id, sort_order);

-- 父层级 = 自身 − 1(CHECK 无法跨行查父,用触发器)
create or replace function public.content_tags_validate_parent()
returns trigger language plpgsql as $$
declare v_parent_level smallint;
begin
  if new.parent_id is not null then
    select level into v_parent_level from public.content_tags where id = new.parent_id;
    if v_parent_level is null or v_parent_level <> new.level - 1 then
      raise exception 'parent level must be (level - 1): tag level=%, parent level=%', new.level, v_parent_level;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_content_tags_validate on public.content_tags;
create trigger trg_content_tags_validate
  before insert or update on public.content_tags
  for each row execute function public.content_tags_validate_parent();

-- ─────────────────────────── 2. work_tags ───────────────────────────
-- work_id = 作品/内容主键(当前作品列表来自 recommended_content,故指向 recommended_content.id;
-- 不加硬 FK,留作品来源未来可能跨表的余地,见 plan Q1)。一条视频存整条路径(L1+L2+L3)。
create table if not exists public.work_tags (
  work_id     uuid not null,
  tag_id      uuid not null references public.content_tags(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (work_id, tag_id)
);
create index if not exists idx_work_tags_tag  on public.work_tags(tag_id);
create index if not exists idx_work_tags_work on public.work_tags(work_id);

-- ─────────────────────────── 3. RPC ───────────────────────────
-- (a) 上/下架级联。⚠️ 只改 content_tags.published,绝不触碰 work_tags(下架不删关联)。
create or replace function public.content_tag_set_published(p_id uuid, p_published boolean)
returns void language plpgsql security definer as $$
begin
  if p_published then
    -- 上架:自身 + 所有祖先
    with recursive anc as (
      select id, parent_id from public.content_tags where id = p_id
      union all
      select t.id, t.parent_id from public.content_tags t join anc on t.id = anc.parent_id
    )
    update public.content_tags set published = true, updated_at = now()
    where id in (select id from anc);
  else
    -- 下架:自身 + 所有子孙
    with recursive desc_ as (
      select id from public.content_tags where id = p_id
      union all
      select t.id from public.content_tags t join desc_ on t.parent_id = desc_.id
    )
    update public.content_tags set published = false, updated_at = now()
    where id in (select id from desc_);
  end if;
end $$;

-- (b) 设置某视频的标签:① 自动补全祖先;② 全部必须上架;③ 只能一个一级分支;④ 整体替换。
create or replace function public.work_set_tags(p_work_id uuid, p_tag_ids uuid[])
returns void language plpgsql security definer as $$
declare
  v_l1_count int;
  v_final uuid[];
begin
  if p_tag_ids is null or array_length(p_tag_ids, 1) is null then
    delete from public.work_tags where work_id = p_work_id;  -- 清空
    return;
  end if;

  -- 展开每个标签 + 其所有祖先(自动带上级),去重
  with recursive sel as (
    select id, parent_id from public.content_tags where id = any(p_tag_ids)
    union all
    select t.id, t.parent_id from public.content_tags t join sel on t.id = sel.parent_id
  )
  select array_agg(distinct id) into v_final from sel;

  -- 校验:全部上架
  if exists (select 1 from public.content_tags where id = any(v_final) and published = false) then
    raise exception 'contains unpublished (下架) tag';
  end if;

  -- 校验:只能一个一级分支
  select count(*) into v_l1_count
  from public.content_tags where id = any(v_final) and level = 1;
  if v_l1_count > 1 then
    raise exception 'tags must belong to a single level-1 branch';
  end if;

  -- 整体替换
  delete from public.work_tags where work_id = p_work_id;
  insert into public.work_tags(work_id, tag_id)
  select p_work_id, unnest(v_final);
end $$;

-- ─────────────────────────── 4. RLS ───────────────────────────
-- 启用 RLS 且不开放 anon/authenticated 策略 → 仅 service_role(Worker)可读写。
alter table public.content_tags enable row level security;
alter table public.work_tags    enable row level security;

-- ─────────────────────────── 5. Seed(幂等:空表才插)───────────────────────────
do $$
declare v_music uuid; v_style uuid;
begin
  if not exists (select 1 from public.content_tags) then
    insert into public.content_tags(name, level, sort_order) values ('纯音乐', 1, 0) returning id into v_music;
    insert into public.content_tags(name, level, sort_order) values ('MV', 1, 1);
    insert into public.content_tags(name, level, sort_order) values ('短视频', 1, 2);
    insert into public.content_tags(name, level, sort_order) values ('微电影', 1, 3);
    insert into public.content_tags(name, level, parent_id, sort_order) values ('风格', 2, v_music, 0) returning id into v_style;
    insert into public.content_tags(name, level, parent_id, sort_order) values ('流行', 3, v_style, 0);
    insert into public.content_tags(name, level, parent_id, sort_order) values ('电子', 3, v_style, 1);
    insert into public.content_tags(name, level, parent_id, sort_order) values ('嘻哈', 3, v_style, 2);
  end if;
end $$;
