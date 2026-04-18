/**
 * 媒体上传组件
 * 用户上传视频和封面时，自动提取封面颜色并生成媒体项
 */

import React, { useState, useCallback } from 'react';
import { UploadSimple, Image, FilmStrip, Check, X, CircleNotch } from '@phosphor-icons/react';
import { useAutoColorExtraction } from '../hooks/useAutoColorExtraction';

export function MediaUploader({ onMediaCreated }) {
  const [step, setStep] = useState(1); // 1: 上传, 2: 预览, 3: 完成
  const [mediaFile, setMediaFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [extractedColors, setExtractedColors] = useState(null);
  const [mediaInfo, setMediaInfo] = useState({
    title: '',
    artist: '',
    type: 'clip',
    category: 'Spark',
    aspectRatio: '9/16',
  });

  const { extractColorsFromFile, isProcessing, error } = useAutoColorExtraction();

  // 处理封面上传
  const handleCoverUpload = useCallback(async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setCoverFile(file);

    // 创建预览
    const reader = new FileReader();
    reader.onload = (e) => setCoverPreview(e.target.result);
    reader.readAsDataURL(file);

    // 自动提取颜色
    try {
      const colors = await extractColorsFromFile(file);
      setExtractedColors(colors);
      console.log('🎨 自动提取的颜色:', colors);
    } catch (err) {
      console.error('颜色提取失败:', err);
    }
  }, [extractColorsFromFile]);

  // 处理媒体文件上传
  const handleMediaUpload = useCallback((e) => {
    const file = e.target.files[0];
    if (!file) return;

    setMediaFile(file);

    // 根据文件类型自动设置类型和宽高比
    if (file.type.startsWith('video/')) {
      // 可以通过视频元数据获取宽高比
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        const ratio = video.videoWidth / video.videoHeight;
        if (ratio > 1.5) {
          setMediaInfo(prev => ({ ...prev, aspectRatio: '16/9' }));
        } else if (ratio < 0.8) {
          setMediaInfo(prev => ({ ...prev, aspectRatio: '9/16' }));
        } else {
          setMediaInfo(prev => ({ ...prev, aspectRatio: '1/1' }));
        }
      };
      video.src = URL.createObjectURL(file);
    }
  }, []);

  // 提交创建媒体项
  const handleSubmit = useCallback(() => {
    if (!coverFile || !mediaFile) {
      alert('请上传封面和媒体文件');
      return;
    }

    // 构建媒体项对象
    const newMediaItem = {
      id: Date.now(), // 实际应用中应该由后端生成
      type: mediaInfo.type,
      category: mediaInfo.category,
      title: mediaInfo.title || '未命名',
      artist: mediaInfo.artist || '未知艺术家',
      cover: `/assets/covers/${mediaInfo.type}/${coverFile.name}`, // 实际应由后端处理
      // 自动提取的颜色属性
      color: extractedColors?.color || 'from-gray-100 to-gray-300',
      badgeHex: extractedColors?.badgeHex || '#9CA3AF',
      bgColor: extractedColors?.bgColor || 'bg-gray-100',
      aspectRatio: mediaInfo.aspectRatio,
    };

    console.log('✅ 创建的媒体项:', newMediaItem);

    // 回调父组件
    if (onMediaCreated) {
      onMediaCreated(newMediaItem);
    }

    setStep(3);
  }, [coverFile, mediaFile, mediaInfo, extractedColors, onMediaCreated]);

  return (
    <div className="max-w-[672px] mx-auto p-6">
      <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
        {/* 进度指示器 */}
        <div className="flex items-center justify-between px-8 py-4 border-b border-gray-200">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`flex items-center gap-2 ${
                s < step ? 'text-green-600' : s === step ? 'text-accent' : 'text-label-tertiary'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  s < step
                    ? 'bg-green-100'
                    : s === step
                    ? 'bg-accent-bg'
                    : 'bg-gray-100'
                }`}
              >
                {s < step ? <Check size={20} /> : s}
              </div>
              <span className="text-sm font-medium">
                {s === 1 ? '上传' : s === 2 ? '预览' : '完成'}
              </span>
            </div>
          ))}
        </div>

        {/* Step 1: 上传文件 */}
        {step === 1 && (
          <div className="p-8 space-y-6">
            <h2 className="text-2xl font-semibold text-gray-900">上传媒体内容</h2>

            {/* 封面上传 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                封面图 <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                  id="cover-upload"
                />
                <label
                  htmlFor="cover-upload"
                  className="block border-2 border-dashed border-background-tertiary rounded-xl p-8 text-center cursor-pointer hover:border-accent/60 transition-colors"
                >
                  {coverPreview ? (
                    <div className="space-y-3">
                      <img
                        src={coverPreview}
                        alt="封面预览"
                        className="w-32 h-32 object-cover rounded-lg mx-auto"
                      />
                      {isProcessing ? (
                        <div className="flex items-center justify-center gap-2 text-accent">
                          <CircleNotch size={16} className="animate-spin" />
                          <span className="text-sm">正在提取颜色...</span>
                        </div>
                      ) : extractedColors ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-center gap-2 text-green-600">
                            <Check size={16} />
                            <span className="text-sm font-medium">颜色已提取</span>
                          </div>
                          <div
                            className="w-24 h-8 rounded-lg mx-auto"
                            style={{ backgroundColor: extractedColors.tailwindHex || '#F3F4F6' }}
                            title={extractedColors.colorName}
                          />
                          <p className="text-xs text-gray-500">{extractedColors.colorName}</p>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <>
                      <Image size={48} className="text-label-tertiary mx-auto mb-3" />
                      <p className="text-gray-600">点击上传封面图</p>
                      <p className="text-xs text-label-tertiary mt-1">支持 JPG, PNG, WebP</p>
                    </>
                  )}
                </label>
                {error && (
                  <p className="mt-2 text-sm text-destructive flex items-center gap-1">
                    <X size={16} />
                    {error}
                  </p>
                )}
              </div>
            </div>

            {/* 媒体文件上传 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                视频文件 <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleMediaUpload}
                  className="hidden"
                  id="media-upload"
                />
                <label
                  htmlFor="media-upload"
                  className="block border-2 border-dashed border-background-tertiary rounded-xl p-8 text-center cursor-pointer hover:border-accent/60 transition-colors"
                >
                  {mediaFile ? (
                    <div className="space-y-2">
                      <FilmStrip size={48} className="text-accent mx-auto" />
                      <p className="text-gray-900 font-medium">{mediaFile.name}</p>
                      <p className="text-xs text-gray-500">
                        {(mediaFile.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                  ) : (
                    <>
                      <FilmStrip size={48} className="text-label-tertiary mx-auto mb-3" />
                      <p className="text-gray-600">点击上传视频文件</p>
                      <p className="text-xs text-label-tertiary mt-1">支持 MP4, MOV, AVI</p>
                    </>
                  )}
                </label>
              </div>
            </div>

            {/* 基本信息 */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">标题</label>
                <input
                  type="text"
                  value={mediaInfo.title}
                  onChange={(e) =>
                    setMediaInfo((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full px-4 py-2 border border-background-tertiary rounded-lg focus:ring-2 focus:ring-accent focus:border-transparent"
                  placeholder="输入媒体标题"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">艺术家</label>
                <input
                  type="text"
                  value={mediaInfo.artist}
                  onChange={(e) =>
                    setMediaInfo((prev) => ({ ...prev, artist: e.target.value }))
                  }
                  className="w-full px-4 py-2 border border-background-tertiary rounded-lg focus:ring-2 focus:ring-accent focus:border-transparent"
                  placeholder="输入艺术家名称"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">类型</label>
                  <select
                    value={mediaInfo.type}
                    onChange={(e) =>
                      setMediaInfo((prev) => ({ ...prev, type: e.target.value }))
                    }
                    className="w-full px-4 py-2 border border-background-tertiary rounded-lg focus:ring-2 focus:ring-accent focus:border-transparent"
                  >
                    <option value="clip">Clip</option>
                    <option value="mv">MV</option>
                    <option value="live">Live</option>
                    <option value="story">Story</option>
                    <option value="film">Film</option>
                    <option value="parallel">Parallel World</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">宽高比</label>
                  <select
                    value={mediaInfo.aspectRatio}
                    onChange={(e) =>
                      setMediaInfo((prev) => ({ ...prev, aspectRatio: e.target.value }))
                    }
                    className="w-full px-4 py-2 border border-background-tertiary rounded-lg focus:ring-2 focus:ring-accent focus:border-transparent"
                  >
                    <option value="16/9">16:9 (横屏)</option>
                    <option value="9/16">9:16 (竖屏)</option>
                    <option value="1/1">1:1 (正方形)</option>
                    <option value="4/3">4:3</option>
                    <option value="3/4">3:4</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              onClick={() => setStep(2)}
              disabled={!coverFile || !mediaFile || isProcessing}
              className="w-full py-3 bg-accent text-white rounded-lg font-medium hover:bg-accent/80 disabled:bg-background-tertiary disabled:cursor-not-allowed transition-colors"
            >
              {isProcessing ? '处理中...' : '下一步：预览'}
            </button>
          </div>
        )}

        {/* Step 2: 预览 */}
        {step === 2 && (
          <div className="p-8 space-y-6">
            <h2 className="text-2xl font-semibold text-gray-900">预览媒体项</h2>

            {/* 预览卡片 */}
            <div
              className={`rounded-2xl ${extractedColors?.bgColor || 'bg-gray-100'} p-2`}
            >
              <div className="relative rounded-xl overflow-hidden shadow-lg">
                <div
                  className="bg-gradient-to-br flex items-center justify-center relative overflow-hidden"
                  style={{ aspectRatio: mediaInfo.aspectRatio }}
                >
                  <img
                    src={coverPreview}
                    alt={mediaInfo.title}
                    className="absolute inset-0 w-full h-full object-cover"
                  />

                  {/* 类型徽章 */}
                  <div className="absolute top-3 left-3">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shadow-lg"
                      style={{ backgroundColor: extractedColors?.badgeHex || '#9CA3AF' }}
                    >
                      <FilmStrip size={16} className="text-white" />
                    </div>
                  </div>

                  {/* 类别标签 */}
                  <div className="absolute top-3 right-3">
                    <span className="px-2.5 py-1 rounded-lg glass-chip text-xs font-medium text-white">
                      {mediaInfo.category}
                    </span>
                  </div>
                </div>

                {/* 信息 */}
                <div className="p-4 bg-gradient-to-t from-black/50 to-transparent text-white">
                  <h4 className="font-medium text-sm mb-1">{mediaInfo.title}</h4>
                  <p className="text-xs opacity-90">{mediaInfo.artist}</p>
                </div>
              </div>
            </div>

            {/* 颜色信息 */}
            {extractedColors && (
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <h3 className="text-sm font-medium text-gray-700">自动提取的颜色</h3>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <p className="text-xs text-gray-500 mb-1">背景色</p>
                    <code className="text-xs bg-white px-2 py-1 rounded">
                      {extractedColors.bgColor}
                    </code>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-1">渐变色</p>
                    <code className="text-xs bg-white px-2 py-1 rounded">
                      {extractedColors.color}
                    </code>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-1">徽章色</p>
                    <code className="text-xs bg-white px-2 py-1 rounded">
                      {extractedColors.badgeHex}
                    </code>
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => setStep(1)}
                className="flex-1 py-3 border border-background-tertiary text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors"
              >
                返回修改
              </button>
              <button
                onClick={handleSubmit}
                className="flex-1 py-3 bg-accent text-white rounded-lg font-medium hover:bg-accent/80 transition-colors"
              >
                确认发布
              </button>
            </div>
          </div>
        )}

        {/* Step 3: 完成 */}
        {step === 3 && (
          <div className="p-8 text-center space-y-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <Check size={32} className="text-green-600" />
            </div>
            <h2 className="text-2xl font-semibold text-gray-900">发布成功！</h2>
            <p className="text-gray-600">
              您的媒体内容已成功发布，颜色已自动提取并应用。
            </p>
            <button
              onClick={() => {
                setStep(1);
                setMediaFile(null);
                setCoverFile(null);
                setCoverPreview(null);
                setExtractedColors(null);
                setMediaInfo({
                  title: '',
                  artist: '',
                  type: 'clip',
                  category: 'Spark',
                  aspectRatio: '9/16',
                });
              }}
              className="px-6 py-3 bg-accent text-white rounded-lg font-medium hover:bg-accent/80 transition-colors"
            >
              继续上传
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default MediaUploader;
