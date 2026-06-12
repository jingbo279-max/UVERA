/**
 * §2026-06-06 fei — 语言状态工具(语言来源的单一真理)。
 *
 * 职责:getUserLang / setUserLang / useUserLang —— localStorage('uvera_lang')
 * 优先,回退 navigator.language,归一到 en / zh-CN / zh-TW;setUserLang
 * 广播事件驱动全站响应式切换(src/i18n/index.js 订阅后驱动 i18next)。
 *
 * §2026-06-12 P3 — 原内置的轻量 t()/MESSAGES(生成失败/积分返还 6 条)
 * 已退役:key 原样并入 src/i18n/locales/<lng>/create.json 顶层,由
 * react-i18next 渲染。本文件不再承载文案。
 */

import React from 'react';

export const SUPPORTED_LANGS = ['en', 'zh-CN', 'zh-TW'];
export const LANG_STORAGE_KEY = 'uvera_lang';
/* §2026-06-11 — 语言选择全局响应式:setUserLang 广播事件,useUserLang
 * hook 订阅,header 地球菜单 / Settings 下拉 / 法律文书 viewer 同步生效。 */
const LANG_EVENT = 'uvera:lang-change';

/** 归一任意 BCP-47 语言串到我们支持的三档 */
export function normalizeLang(raw) {
  const s = String(raw || '').trim();
  if (SUPPORTED_LANGS.includes(s)) return s;
  if (/^zh[-_]?(tw|hk|hant|mo)/i.test(s)) return 'zh-TW';
  if (/^zh/i.test(s)) return 'zh-CN';
  if (/^en/i.test(s)) return 'en';
  return null;
}

/** 用户当前语言:站内选择(localStorage)优先 → 浏览器语言回退 → en */
export function getUserLang() {
  try {
    const stored = normalizeLang(localStorage.getItem(LANG_STORAGE_KEY));
    if (stored) return stored;
  } catch { /* SSR / 隐私模式无 localStorage */ }
  try {
    const nav = normalizeLang(navigator.language || (navigator.languages && navigator.languages[0]));
    if (nav) return nav;
  } catch { /* no navigator */ }
  return 'en';
}

/** 持久化用户语言选择(header 地球菜单 / Settings 下拉调用)并全局广播 */
export function setUserLang(lang) {
  const norm = normalizeLang(lang) || 'en';
  try { localStorage.setItem(LANG_STORAGE_KEY, norm); } catch { /* ignore */ }
  try { window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: norm })); } catch { /* SSR */ }
  return norm;
}

export function subscribeUserLang(cb) {
  window.addEventListener(LANG_EVENT, cb);
  return () => window.removeEventListener(LANG_EVENT, cb);
}

/** 响应式读当前语言 — setUserLang 在任意处调用,所有订阅组件即时重渲。 */
export function useUserLang() {
  return React.useSyncExternalStore(subscribeUserLang, getUserLang, () => 'en');
}

