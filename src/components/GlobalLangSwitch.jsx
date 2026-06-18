import React from 'react';
import { useTranslation } from 'react-i18next';
import { setUserLang, useUserLang, SUPPORTED_LANGS } from '../utils/i18n';

/**
 * §2026-06-11 — 公开 legal 页(/legal, /legal/:slug,无 NavigationBar)页头
 * 的全局语言选择器。写回 uvera_lang(与 header 地球菜单 / Settings 下拉同源,
 * 全站生效)—— 不是孤立的页内语言开关(Leon 规则:页面内不出现孤立语言操作)。
 * 样式跟随 legal 公开页的 zinc 配色。
 */
const LABELS = { en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文' };

export default function GlobalLangSwitch({ className = '' }) {
  const { t } = useTranslation('common');
  const lang = useUserLang();
  return (
    <select
      value={lang}
      onChange={(e) => setUserLang(e.target.value)}
      aria-label={t('nav.language')}
      className={`text-xs px-2 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 focus:outline-none focus:border-accent cursor-pointer ${className}`}
    >
      {SUPPORTED_LANGS.map((l) => (
        <option key={l} value={l}>{LABELS[l]}</option>
      ))}
    </select>
  );
}
