// 纯函数:web 同源时 base 为空 → 原样返回;app 构建时 base=绝对地址 → 拼前缀。
// 无 import.meta,故可在 node 下直接测。
export function joinApiBase(base, path) {
  if (!base) return path;
  const b = String(base).replace(/\/+$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${b}${p}`;
}
