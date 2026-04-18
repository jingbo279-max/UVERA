import React from 'react';
import {
  Heart, Play, Pause, Music, Video, Loader, Star,
  Volume2, Bell, Search, Settings, ChevronRight,
  TrendingUp, Zap, Sun, Moon, Radio, Download
} from 'lucide-react';

export default function IconAnimationsDemo() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-stone-100 p-8">
      <style>{`
        /* 旋转动画 */
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        .animate-spin-slow {
          animation: spin 3s linear infinite;
        }

        /* 心跳动画 */
        @keyframes heartbeat {
          0%, 100% { transform: scale(1); }
          25% { transform: scale(1.3); }
          50% { transform: scale(1.1); }
          75% { transform: scale(1.25); }
        }
        .animate-heartbeat {
          animation: heartbeat 1s ease-in-out infinite;
        }

        /* 脉冲动画 */
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        .animate-pulse {
          animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }

        /* 弹跳动画 */
        @keyframes bounce {
          0%, 100% {
            transform: translateY(0);
            animation-timing-function: cubic-bezier(0.8, 0, 1, 1);
          }
          50% {
            transform: translateY(-25%);
            animation-timing-function: cubic-bezier(0, 0, 0.2, 1);
          }
        }
        .animate-bounce {
          animation: bounce 1s infinite;
        }

        /* 摇摆动画 */
        @keyframes wiggle {
          0%, 100% { transform: rotate(-3deg); }
          50% { transform: rotate(3deg); }
        }
        .animate-wiggle {
          animation: wiggle 0.5s ease-in-out infinite;
        }

        /* 音波动画 */
        @keyframes wave {
          0%, 100% { transform: scaleY(1); }
          50% { transform: scaleY(1.5); }
        }
        .animate-wave {
          animation: wave 1s ease-in-out infinite;
        }

        /* 闪烁动画 */
        @keyframes ping {
          75%, 100% {
            transform: scale(2);
            opacity: 0;
          }
        }
        .animate-ping {
          animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
        }

        /* 渐变缩放 */
        @keyframes scale-pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.2); }
        }
        .animate-scale-pulse {
          animation: scale-pulse 2s ease-in-out infinite;
        }

        /* 左右摆动 */
        @keyframes swing {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-10px); }
          75% { transform: translateX(10px); }
        }
        .animate-swing {
          animation: swing 2s ease-in-out infinite;
        }

        /* 翻转动画 */
        @keyframes flip {
          0% { transform: rotateY(0); }
          100% { transform: rotateY(360deg); }
        }
        .animate-flip {
          animation: flip 2s ease-in-out infinite;
        }

        /* 呼吸灯 */
        @keyframes breathe {
          0%, 100% { opacity: 0.3; transform: scale(0.95); }
          50% { opacity: 1; transform: scale(1.05); }
        }
        .animate-breathe {
          animation: breathe 3s ease-in-out infinite;
        }

        /* Hover 效果 */
        .hover-grow:hover {
          transform: scale(1.2);
        }
        .hover-rotate:hover {
          transform: rotate(180deg);
        }
        .hover-shake:hover {
          animation: shake 0.5s;
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
      `}</style>

      <div className="max-w-7xl mx-auto">
        <h1 className="text-4xl font-bold text-gray-900 mb-2">Lucide React 图标动画效果演示</h1>
        <p className="text-gray-600 mb-8">探索各种图标动画效果，找到最适合你项目的动画</p>

        {/* 旋转动画 */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-800 mb-4">🔄 旋转动画 (Spin)</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <AnimationCard
              title="快速旋转"
              description="适合加载状态"
              icon={<Loader className="w-12 h-12 text-blue-500 animate-spin" />}
              code="animate-spin"
            />
            <AnimationCard
              title="慢速旋转"
              description="适合背景装饰"
              icon={<Settings className="w-12 h-12 text-purple-500 animate-spin-slow" />}
              code="animate-spin-slow"
            />
            <AnimationCard
              title="Hover 旋转"
              description="悬停时180°旋转"
              icon={<Settings className="w-12 h-12 text-green-500 transition-transform duration-500 hover-rotate" />}
              code="hover-rotate"
            />
            <AnimationCard
              title="翻转动画"
              description="Y轴翻转"
              icon={<Star className="w-12 h-12 text-yellow-500 animate-flip" />}
              code="animate-flip"
            />
          </div>
        </section>

        {/* 心跳 & 脉冲动画 */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-800 mb-4">💓 心跳 & 脉冲动画</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <AnimationCard
              title="心跳动画"
              description="适合点赞、收藏"
              icon={<Heart className="w-12 h-12 text-red-500 fill-red-500 animate-heartbeat" />}
              code="animate-heartbeat"
            />
            <AnimationCard
              title="脉冲淡入淡出"
              description="适合通知提示"
              icon={<Bell className="w-12 h-12 text-orange-500 animate-pulse" />}
              code="animate-pulse"
            />
            <AnimationCard
              title="缩放脉冲"
              description="适合强调元素"
              icon={<Star className="w-12 h-12 text-yellow-500 animate-scale-pulse" />}
              code="animate-scale-pulse"
            />
            <AnimationCard
              title="呼吸灯"
              description="柔和的呼吸效果"
              icon={<Moon className="w-12 h-12 text-indigo-500 animate-breathe" />}
              code="animate-breathe"
            />
          </div>
        </section>

        {/* 弹跳 & 摆动动画 */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-800 mb-4">⬆️ 弹跳 & 摆动动画</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <AnimationCard
              title="上下弹跳"
              description="适合提示箭头"
              icon={<ChevronRight className="w-12 h-12 text-blue-500 animate-bounce" />}
              code="animate-bounce"
            />
            <AnimationCard
              title="摇摆动画"
              description="适合提醒铃铛"
              icon={<Bell className="w-12 h-12 text-red-500 animate-wiggle" />}
              code="animate-wiggle"
            />
            <AnimationCard
              title="左右摆动"
              description="适合趋势指示"
              icon={<TrendingUp className="w-12 h-12 text-green-500 animate-swing" />}
              code="animate-swing"
            />
            <AnimationCard
              title="音波跳动"
              description="适合音乐播放"
              icon={<Music className="w-12 h-12 text-purple-500 animate-wave" />}
              code="animate-wave"
            />
          </div>
        </section>

        {/* Ping & 扩散动画 */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-800 mb-4">📡 Ping & 扩散动画</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <AnimationCard
              title="Ping 扩散"
              description="适合实时通知"
              icon={
                <div className="relative">
                  <span className="absolute inline-flex h-12 w-12 rounded-full bg-pink-400 opacity-75 animate-ping"></span>
                  <Bell className="relative w-12 h-12 text-pink-500" />
                </div>
              }
              code="animate-ping"
            />
            <AnimationCard
              title="闪电效果"
              description="适合快速操作提示"
              icon={<Zap className="w-12 h-12 text-yellow-500 animate-pulse" />}
              code="animate-pulse"
            />
            <AnimationCard
              title="电台信号"
              description="适合直播状态"
              icon={
                <div className="relative">
                  <span className="absolute inline-flex h-12 w-12 rounded-full bg-red-400 opacity-75 animate-ping"></span>
                  <Radio className="relative w-12 h-12 text-red-500" />
                </div>
              }
              code="ping + icon"
            />
            <AnimationCard
              title="下载进度"
              description="适合下载提示"
              icon={<Download className="w-12 h-12 text-blue-500 animate-bounce" />}
              code="animate-bounce"
            />
          </div>
        </section>

        {/* Hover 交互动画 */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-800 mb-4">🎯 Hover 交互动画</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <AnimationCard
              title="放大效果"
              description="悬停时放大"
              icon={<Search className="w-12 h-12 text-gray-700 transition-transform duration-300 hover-grow" />}
              code="hover:scale-110"
            />
            <AnimationCard
              title="震动提示"
              description="悬停时震动"
              icon={<Bell className="w-12 h-12 text-orange-500 transition-all duration-300 hover-shake" />}
              code="hover-shake"
            />
            <AnimationCard
              title="颜色渐变"
              description="悬停时变色"
              icon={<Heart className="w-12 h-12 text-gray-400 transition-colors duration-300 hover:text-red-500 hover:fill-red-500" />}
              code="hover:color"
            />
            <AnimationCard
              title="组合效果"
              description="放大+旋转"
              icon={<Star className="w-12 h-12 text-yellow-500 transition-all duration-500 hover:scale-125 hover:rotate-180" />}
              code="scale+rotate"
            />
          </div>
        </section>

        {/* 媒体播放相关 */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-800 mb-4">▶️ 媒体播放动画</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <AnimationCard
              title="播放按钮"
              description="悬停放大"
              icon={<Play className="w-12 h-12 text-green-500 fill-green-500 transition-transform duration-300 hover:scale-125" />}
              code="hover:scale"
            />
            <AnimationCard
              title="暂停按钮"
              description="脉冲效果"
              icon={<Pause className="w-12 h-12 text-blue-500 fill-blue-500 animate-pulse" />}
              code="animate-pulse"
            />
            <AnimationCard
              title="音量图标"
              description="音波动画"
              icon={<Volume2 className="w-12 h-12 text-purple-500 animate-wave" />}
              code="animate-wave"
            />
            <AnimationCard
              title="视频图标"
              description="呼吸效果"
              icon={<Video className="w-12 h-12 text-red-500 animate-breathe" />}
              code="animate-breathe"
            />
          </div>
        </section>

        {/* 日夜主题切换 */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-800 mb-4">🌓 主题切换动画</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
            <AnimationCard
              title="太阳旋转"
              description="白天主题"
              icon={<Sun className="w-12 h-12 text-yellow-500 animate-spin-slow" />}
              code="animate-spin-slow"
            />
            <AnimationCard
              title="月亮呼吸"
              description="夜间主题"
              icon={<Moon className="w-12 h-12 text-indigo-400 animate-breathe" />}
              code="animate-breathe"
            />
            <AnimationCard
              title="切换过渡"
              description="翻转效果"
              icon={<Sun className="w-12 h-12 text-orange-500 animate-flip" />}
              code="animate-flip"
            />
          </div>
        </section>

        {/* 代码说明 */}
        <section className="bg-white rounded-lg p-6 shadow-lg">
          <h2 className="text-2xl font-semibold text-gray-800 mb-4">📝 使用方法</h2>
          <div className="space-y-4 text-gray-700">
            <div>
              <h3 className="font-semibold mb-2">1. 在 JSX 中使用：</h3>
              <pre className="bg-gray-100 p-4 rounded-lg overflow-x-auto">
{`import { Heart } from 'lucide-react';

<Heart className="w-6 h-6 text-red-500 animate-heartbeat" />`}
              </pre>
            </div>

            <div>
              <h3 className="font-semibold mb-2">2. 添加自定义动画：</h3>
              <pre className="bg-gray-100 p-4 rounded-lg overflow-x-auto">
{`@keyframes custom-animation {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.2); }
}
.my-animation {
  animation: custom-animation 1s ease-in-out infinite;
}`}
              </pre>
            </div>

            <div>
              <h3 className="font-semibold mb-2">3. Tailwind CSS 动画类：</h3>
              <ul className="list-disc list-inside space-y-1 ml-4">
                <li><code className="bg-gray-100 px-2 py-1 rounded">animate-spin</code> - 持续旋转</li>
                <li><code className="bg-gray-100 px-2 py-1 rounded">animate-pulse</code> - 淡入淡出</li>
                <li><code className="bg-gray-100 px-2 py-1 rounded">animate-bounce</code> - 弹跳效果</li>
                <li><code className="bg-gray-100 px-2 py-1 rounded">animate-ping</code> - 扩散效果</li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

// 动画卡片组件
function AnimationCard({ title, description, icon, code }) {
  return (
    <div className="bg-white rounded-lg p-6 shadow-md hover:shadow-xl transition-shadow duration-300">
      <div className="flex items-center justify-center mb-4 h-24">
        {icon}
      </div>
      <h3 className="font-semibold text-gray-900 text-center mb-1">{title}</h3>
      <p className="text-sm text-gray-600 text-center mb-3">{description}</p>
      <code className="text-xs bg-gray-100 px-2 py-1 rounded block text-center text-gray-700">
        {code}
      </code>
    </div>
  );
}
