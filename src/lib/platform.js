import { Capacitor } from '@capacitor/core';

// 平台判断:在 Capacitor 原生壳内为 native;web 部署为 'web'。
// 供全站按平台切行为(隐藏 admin、P2 IAP vs Stripe、原生相机/分享等)。
export const isNative = () => Capacitor.isNativePlatform();
export const getPlatform = () => Capacitor.getPlatform(); // 'ios' | 'android' | 'web'
export const isIOS = () => getPlatform() === 'ios';
export const isAndroid = () => getPlatform() === 'android';
