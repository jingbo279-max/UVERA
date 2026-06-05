import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { CaretLeft } from '@phosphor-icons/react';

/**
 * BackButton — 全站统一返回按钮。
 *
 * 视觉:CaretLeft + 文案(默认 "Back"),沿用全站 back 统一图标 CaretLeft
 * (见 NavigationBar 注释「全站 back 按钮统一 CaretLeft」)。
 *
 * 行为:默认返回浏览器历史上一页(navigate(-1))。当 location.key === 'default'
 * 时表示是直接进入(刷新/外链落地,无应用内历史),此时回退到 fallback(默认
 * /discover),避免 navigate(-1) 把用户带出 SPA。
 *
 * Props:
 *   label    — 按钮文案(默认 "Back")
 *   fallback — 无历史时的兜底路由(默认 "/discover")
 *   onClick  — 显式覆盖默认导航行为(传了就只跑它)
 *   className/style — 透传到 <button>
 */
export default function BackButton({ label = 'Back', fallback = '/discover', onClick, className = '', style }) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleClick = () => {
    if (onClick) { onClick(); return; }
    if (location.key && location.key !== 'default') navigate(-1);
    else navigate(fallback);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={label}
      className={`flex items-center gap-1.5 text-sm text-label-secondary hover:text-label transition-colors cursor-pointer ${className}`}
      style={style}
    >
      <CaretLeft size={18} weight="bold" />
      <span>{label}</span>
    </button>
  );
}
