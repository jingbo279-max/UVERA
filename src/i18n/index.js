/**
 * §2026-06-11 — 全站 i18n(react-i18next)。Leon 决策:
 *   · 三语 en / zh-CN / zh-TW;文案表只维护 en + zh-CN 两列
 *   · zh-TW 由 scripts/gen-zhtw-locales.mjs **构建时**从 zh-CN OpenCC 预生成
 *     (运行时零词典开销;个别词条可在 zh-TW-overrides/ 显式覆盖)
 *   · admin 后台不纳入(内部工具)
 *   · 语言状态与 utils/i18n.js 的 uvera_lang 同源:header 地球菜单 /
 *     Settings 下拉切换 → setUserLang 广播 → 这里 changeLanguage
 *
 * 用法:组件里 `const { t } = useTranslation('settings')` → t('account.title')。
 * 新增 namespace 只需在 locales/en/ 与 locales/zh-CN/ 各放一个 <ns>.json,
 * 此处 import.meta.glob 自动装载,无需登记。
 *
 * 注:utils/i18n.js 的轻量 t()(生成失败/退款提示 6 条)暂保留独立,
 * P3 长尾阶段并入此体系。
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getUserLang, subscribeUserLang } from '../utils/i18n';

// 自动装载 locales/<lng>/<ns>.json(eager:文案随主包,P0 量级可接受;
// 若未来包体敏感可换 lazy backend)
const modules = import.meta.glob('./locales/*/*.json', { eager: true });
const resources = {};
for (const path in modules) {
  const m = path.match(/\.\/locales\/([^/]+)\/([^/]+)\.json$/);
  if (!m) continue;
  const [, lng, ns] = m;
  (resources[lng] ||= {})[ns] = modules[path].default;
}

i18n.use(initReactI18next).init({
  resources,
  lng: getUserLang(),
  fallbackLng: { 'zh-TW': ['zh-CN', 'en'], default: ['en'] },
  defaultNS: 'common',
  interpolation: { escapeValue: false }, // React 自带转义
  returnEmptyString: false,
});

// uvera_lang 切换(任意入口)→ i18next 跟随,所有 useTranslation 组件重渲
subscribeUserLang(() => { i18n.changeLanguage(getUserLang()); });

export default i18n;
