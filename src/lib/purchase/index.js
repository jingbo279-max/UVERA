import { isNative } from '../platform';

// P1 占位:web 与 native(内部测试)都委托现有 Stripe 流程。
// P2 将注入 RevenueCat 实现替换 native 分支 —— 调用方只认这层接口,无需再改。
// 红线:带 Stripe 购买 UI 的 native 包绝不提交 App Store/Play(P1 不提审)。
export function getPurchaseProvider() {
  // P2: if (isNative()) return revenueCatProvider;
  return webStripeProvider;
}

const webStripeProvider = {
  kind: 'stripe-web',
  // 现阶段调用方仍直接走各自的 Stripe checkout(createUcoinsCheckout 等);
  // 此对象只作 P2 替换锚点 + 平台标记,P1 不改变现有购买行为。
  isNativePlaceholder: isNative(),
};
