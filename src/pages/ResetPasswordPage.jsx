import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LockSimple, Eye, EyeSlash } from '@phosphor-icons/react';
import { supabase } from '../api/supabaseClient';
import { AuthInput } from './AuthPage';

/* §2026-06-11 — 忘记密码回跳后半段(设置新密码)。
 *
 * 链路:AuthPage.handleForgotPassword → resetPasswordForEmail(redirectTo=origin)
 *   → 用户点邮件链接回跳 `?token_hash=...&type=recovery`
 *   → index.jsx auth bootstrap verifyOtp 完成登录并识别 recovery
 *   → 渲染本页要求设新密码(否则"重置"只是一次魔法链接登录,旧密码没改)。
 *
 * 校验规则与 AuthPage signup 对齐(≥8 位 + 两次一致);成功后
 * supabase.auth.updateUser({ password }) → onDone() 进 app。
 * 视觉对齐 AuthPage:同款 dark 渐变背景 + AuthInput 玻璃输入框 + btn-primary。 */

const BG_GRADIENT =
  'linear-gradient(135deg, #0c0c1d 0%, #1b1b3a 50%, #2d1b69 100%)';

export default function ResetPasswordPage({ onDone }) {
  const { t } = useTranslation('auth');
  const [password,        setPassword]        = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword,    setShowPassword]    = useState(false);
  const [showConfirmPw,   setShowConfirmPw]   = useState(false);
  const [authError,       setAuthError]       = useState('');
  const [loading,         setLoading]         = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (password.length < 8)          return setAuthError(t('errors.passwordTooShort'));
    if (password !== confirmPassword) return setAuthError(t('errors.passwordsMismatch'));

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      onDone?.();
    } catch (err) {
      /* err.message: Supabase 返回的英文错误透传展示,暂不翻译(同 AuthPage) */
      setAuthError(err.message ?? t('errors.generic'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="dark fixed z-[100] overflow-y-auto"
      style={{ top: 0, right: 0, bottom: 0, left: 0, background: '#0c0c1d', height: '100dvh' }}
    >
      {/* Background — AuthPage 同款渐变 + 暗化层(回跳页无需 hero 视频) */}
      <div className="absolute" style={{ top: 0, right: 0, bottom: 0, left: 0, background: BG_GRADIENT }} />
      <div className="absolute bg-black/50" style={{ top: 0, right: 0, bottom: 0, left: 0 }} />

      {/* Centered form card */}
      <div
        className="relative z-10 flex items-center justify-center px-6 pt-10 pb-16 min-h-screen"
        style={{
          minHeight: '100dvh',
          paddingTop: 'max(env(safe-area-inset-top, 40px), 40px)',
          paddingBottom: 'max(env(safe-area-inset-bottom, 64px), 64px)',
        }}
      >
        <div
          className="w-full max-w-[400px] flex flex-col gap-6"
          style={{ animation: 'authFadeIn 0.2s ease-out' }}
        >
          {/* Logo */}
          <div className="flex justify-center">
            <img
              src="/brand/uvera-logo.png"
              alt="UVERA"
              className="w-12 h-12"
              style={{ filter: 'drop-shadow(0 4px 16px rgba(99,102,241,0.4)) drop-shadow(0 1px 4px rgba(0,0,0,0.3))' }}
            />
          </div>

          {/* Title + subtitle */}
          <div className="text-center">
            <h1 className="text-2xl font-bold text-white leading-tight">
              {t('resetPassword.title')}
            </h1>
            <p className="text-sm text-white/55 mt-2">
              {t('resetPassword.subtitle')}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            {authError && (
              <div className="rounded-xl px-4 py-3 text-sm text-red-300 bg-red-500/10 border border-red-500/20">
                {authError}
              </div>
            )}

            <AuthInput
              icon={LockSimple}
              type={showPassword ? 'text' : 'password'}
              placeholder={t('resetPassword.newPasswordPlaceholder')}
              value={password}
              onChange={e => setPassword(e.target.value)}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="text-white/40 hover:text-white/70 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              }
            />

            <AuthInput
              icon={LockSimple}
              type={showConfirmPw ? 'text' : 'password'}
              placeholder={t('resetPassword.confirmPasswordPlaceholder')}
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowConfirmPw(v => !v)}
                  className="text-white/40 hover:text-white/70 transition-colors cursor-pointer"
                >
                  {showConfirmPw ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              }
            />

            <button type="submit" disabled={loading} className="btn-primary mt-1 disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? t('resetPassword.submitting') : t('resetPassword.submit')}
            </button>
          </form>
        </div>
      </div>

      <style>{`
        @keyframes authFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0);   }
        }
      `}</style>
    </div>
  );
}
