/**
 * §2026-06-11 — 简体 → 繁体(臺灣正體)转换。
 *
 * 法律文书繁体版策略(Leon 定,方案 A):DB 只存 en + zh(简体),
 * zh-TW 由前端 OpenCC 实时转换 —— 后台零维护、简体编辑后繁体永不 drift。
 * 字形级转换('cn'→'tw',不做台湾用语替换),对法律文本零语义风险。
 *
 * opencc-js 词典 ~1MB,dynamic import 单独 chunk —— 仅 zh-TW 用户加载。
 */
import React from 'react';
import { useUserLang } from './i18n';

let converterPromise = null;

function getConverter() {
  if (!converterPromise) {
    converterPromise = import('opencc-js').then(
      (OpenCC) => OpenCC.Converter({ from: 'cn', to: 'tw' })
    );
  }
  return converterPromise;
}

const cache = new Map(); // simplified → traditional(标题等短串重复转换免重算)

/** 简→繁(异步;converter 首次加载后近同步)。 */
export async function s2t(text) {
  if (!text) return text;
  if (cache.has(text)) return cache.get(text);
  const convert = await getConverter();
  const out = convert(text);
  if (text.length <= 200) cache.set(text, out); // 只缓存短串,避免整篇文书占内存
  return out;
}

/**
 * Hook:当前语言为 zh-TW 时返回繁体,否则原样返回。
 * 词典加载期间先显示原文(首次 ~1s,之后即时),避免空白。
 */
export function useZhText(text) {
  const lang = useUserLang();
  const wantTw = lang === 'zh-TW';
  const [converted, setConverted] = React.useState(null);

  React.useEffect(() => {
    if (!wantTw || !text) { setConverted(null); return; }
    let cancelled = false;
    s2t(text).then((out) => { if (!cancelled) setConverted(out); });
    return () => { cancelled = true; };
  }, [text, wantTw]);

  return wantTw ? (converted ?? text) : text;
}

/** 行内繁化文本组件 — 列表 map 里没法用 hook 时套这个。 */
export function ZhText({ children }) {
  return useZhText(children);
}
