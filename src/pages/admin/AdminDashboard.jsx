import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { SignOut, Users, GearSix, Database, CreditCard, PlayCircle, Trash, Plus, X, UploadSimple, WarningCircle, CheckCircle, Star, DotsSixVertical } from '@phosphor-icons/react';
import { Stream } from '@cloudflare/stream-react';
import {
  checkAdminAuth, logoutAdmin,
  fetchRegisteredUsers, fetchPaymentOrders,
  fetchUserWorks, fetchRecommendedContentAdmin,
  updateRecommendedContentList, deleteRegisteredUser,
  updateRecommendedContent, deleteRecommendedContent,
  getSystemConfig, setSystemConfig, deleteUserWork,
  deletePaymentOrder, addRecommendedContent
} from '../../api/adminService';
import { mapLegacyType } from '../../utils/normalizeRecommended';
import { VIDEO_TAGS as TAG_OPTIONS } from '../../data/videoTags';

// Reusable components
const StatCard = ({ title, value, icon: Icon, color }) => (
  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 flex items-center justify-between">
    <div>
      <p className="text-zinc-400 text-sm mb-1">{title}</p>
      <h3 className="text-2xl font-bold text-white">{value}</h3>
    </div>
    <div className={`p-3 rounded-lg bg-${color}-500/10 text-${color}-400`}>
      <Icon size={24} />
    </div>
  </div>
);

// Tab Views
const UsersView = ({ users, setUsers }) => {
  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this user?')) {
      const next = await deleteRegisteredUser(id);
      setUsers(next);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <table className="w-full text-left text-sm text-zinc-300">
        <thead className="bg-zinc-950 text-zinc-500">
          <tr>
            <th className="px-6 py-4 font-medium">User ID</th>
            <th className="px-6 py-4 font-medium">Contact</th>
            <th className="px-6 py-4 font-medium">Type</th>
            <th className="px-6 py-4 font-medium">Registered Date</th>
            <th className="px-6 py-4 font-medium">Status</th>
            <th className="px-6 py-4 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {users.map(user => (
            <tr key={user.id} className="hover:bg-zinc-800/50">
              <td className="px-6 py-4">{user.id}</td>
              <td className="px-6 py-4 text-white">{user.contact}</td>
              <td className="px-6 py-4">
                <span className="px-2.5 py-1 bg-blue-500/10 text-blue-400 rounded-full text-xs font-medium">
                  {user.type}
                </span>
              </td>
              <td className="px-6 py-4">{new Date(user.createdAt).toLocaleDateString()}</td>
              <td className="px-6 py-4 text-green-400">{user.status}</td>
              <td className="px-6 py-4 text-right">
                <button 
                  onClick={() => handleDelete(user.id)}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors"
                  title="Delete user"
                >
                  <Trash size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const OrdersView = ({ orders, setOrders }) => {
  const handleDelete = async (orderNo) => {
    if (window.confirm('Are you sure you want to delete this order?')) {
      const next = await deletePaymentOrder(orderNo);
      setOrders(next);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <table className="w-full text-left text-sm text-zinc-300">
        <thead className="bg-zinc-950 text-zinc-500">
          <tr>
            <th className="px-6 py-4 font-medium">Order No</th>
            <th className="px-6 py-4 font-medium">User ID</th>
            <th className="px-6 py-4 font-medium">Subject</th>
            <th className="px-6 py-4 font-medium">Amount</th>
            <th className="px-6 py-4 font-medium">Status</th>
            <th className="px-6 py-4 font-medium">Date</th>
            <th className="px-6 py-4 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {orders.map(order => (
            <tr key={order.orderNo} className="hover:bg-zinc-800/50">
              <td className="px-6 py-4 font-mono text-zinc-400">{order.orderNo}</td>
              <td className="px-6 py-4">{order.userId}</td>
              <td className="px-6 py-4 text-white">{order.subject}</td>
              <td className="px-6 py-4 text-emerald-400">¥{order.amount.toFixed(2)}</td>
              <td className="px-6 py-4">
                {order.status === 1 
                  ? <span className="text-emerald-400 text-xs px-2 py-1 bg-emerald-400/10 rounded">Paid</span>
                  : <span className="text-amber-400 text-xs px-2 py-1 bg-amber-400/10 rounded">Pending</span>
                }
              </td>
              <td className="px-6 py-4">{new Date(order.createdAt).toLocaleDateString()}</td>
              <td className="px-6 py-4 text-right">
                <button 
                  onClick={() => handleDelete(order.orderNo)}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors"
                  title="Delete order"
                >
                  <Trash size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const CloudflareStreamUploader = () => {
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadResult, setUploadResult] = useState(null);
  const [error, setError] = useState(null);

  const startUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setProgress(10); // Requesting ticket
    setError(null);
    setUploadResult(null);

    try {
      // Step 1: Request Direct Creator Upload URL from our secure worker proxy
      const workerDomain = '/api';
      const ticketRes = await fetch(`${workerDomain}/stream/direct_upload`, {
        method: 'POST',
      });
      
      const ticketData = await ticketRes.json();
      if (!ticketData.success || !ticketData.result || !ticketData.result.uploadURL) {
        throw new Error('Failed to obtain secure Stream upload ticket');
      }

      const { uploadURL, uid } = ticketData.result;
      setProgress(30);

      // Step 2: Push the raw file to Cloudflare directly via XMLHttpRequest for progress events
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percentComplete = 30 + Math.round((event.loaded / event.total) * 60);
            setProgress(percentComplete);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            setProgress(100);
            setUploadResult(uid);
            resolve();
          } else {
            reject(new Error(`Upload failed with status: ${xhr.status}`));
          }
        };

        xhr.onerror = () => reject(new Error('Network error during upload'));

        xhr.open('POST', uploadURL, true);
        const formData = new FormData();
        formData.append('file', file);
        xhr.send(formData);
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setIsUploading(false);
      setFile(null); // reset file input visually
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 mb-8 text-white relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-1 bg-zinc-800">
        <div className="h-full bg-blue-500 transition-all duration-300" style={{ width: `${progress}%` }}></div>
      </div>
      
      <div className="flex items-center gap-4 mb-4">
        <div className="p-3 bg-blue-500/10 text-blue-400 rounded-lg">
          <UploadSimple size={24} weight="bold" />
        </div>
        <div>
          <h3 className="text-lg font-semibold">Upload to Cloudflare Stream</h3>
          <p className="text-sm text-zinc-400">Directly bypass server limits for large video files</p>
        </div>
      </div>

      <div className="flex items-end gap-4 mt-6">
        <div className="flex-1">
          <label className="block text-xs font-medium text-zinc-400 mb-2">Select Video (.mp4, .mov)</label>
          <input
            type="file"
            accept="video/*"
            onChange={e => setFile(e.target.files[0])}
            disabled={isUploading}
            className="block w-full text-sm text-zinc-400
              file:mr-4 file:py-2.5 file:px-4
              file:rounded-lg file:border-0
              file:text-sm file:font-semibold
              file:bg-zinc-800 file:text-white
              hover:file:bg-zinc-700
              focus:outline-none cursor-pointer"
          />
        </div>
        <button
          onClick={startUpload}
          disabled={!file || isUploading}
          className="px-6 py-2.5 h-[42px] bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center min-w-[120px] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isUploading ? 'Uploading...' : 'Start Upload'}
        </button>
      </div>

      {error && (
        <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg flex items-center gap-2">
          <WarningCircle size={16} />
          {error}
        </div>
      )}
      
      {uploadResult && (
        <div className="mt-6 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-emerald-400 font-semibold text-sm flex items-center gap-2">
              <CheckCircle size={16} weight="fill" /> Upload Successful
            </span>
          </div>
          <div className="flex flex-col gap-2 font-mono text-xs">
            <div className="flex justify-between items-center bg-black/30 p-2 rounded">
              <span className="text-zinc-500">Stream UID</span>
              <span className="text-white select-all">{uploadResult}</span>
            </div>
            <div className="flex justify-between items-center bg-black/30 p-2 rounded">
              <span className="text-zinc-500">Iframe HLS URL</span>
              <span className="text-white select-all text-right max-w-full overflow-hidden text-ellipsis truncate ml-4">
                https://iframe.videodelivery.net/{uploadResult}
              </span>
            </div>
          </div>
          <div className="mt-4 rounded-xl overflow-hidden aspect-video bg-black max-w-lg mx-auto border border-zinc-800">
            <Stream controls src={uploadResult} />
          </div>
        </div>
      )}
    </div>
  );
};

const WorksView = ({ works, onDelete }) => {
  const [filter, setFilter] = useState('All');
  
  const filteredWorks = works.filter(item => {
    if (filter === 'All') return true;
    return item.category === filter;
  });

  return (
    <div>
      <CloudflareStreamUploader />
      
      <div className="flex items-center gap-4 mb-6 mt-4">
        <div className="flex bg-zinc-900 border border-zinc-800 rounded-lg p-1">
          {['All', 'Image', 'Video'].map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${filter === f ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'}`}
            >
              {f === 'All' ? 'All Works' : f + 's'}
            </button>
          ))}
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {filteredWorks.map((item, idx) => (
        <div key={item.id || idx} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group">
          <div className="aspect-video bg-zinc-800 relative">
            <img src={item.cover} alt={item.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
            <div className="absolute top-2 right-2 flex gap-2">
              <span className="px-2 py-1 bg-black/50 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">{item.category || item.type}</span>
            </div>
          </div>
          <div className="p-4 flex flex-col justify-between">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0 flex-1">
                <h4 className="text-white font-medium truncate mb-1">{item.title || 'Untitled Work'}</h4>
                <p className="text-zinc-400 text-sm truncate">{item.artist || 'Unknown User'}</p>
                <div className="flex mt-2 justify-between items-center text-xs">
                  <span className={`px-2 py-0.5 rounded ${item.status === 'published' ? 'bg-blue-500/10 text-blue-400' : 'bg-zinc-500/10 text-zinc-400'}`}>
                    {item.status === 'published' ? 'Published' : 'Draft'}
                  </span>
                  <span className="text-zinc-600">{new Date(item.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
              {onDelete && (
                <button 
                  onClick={(e) => { e.stopPropagation(); onDelete(item); }}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors flex-shrink-0 mt-1"
                  title={`Delete ${item.category || 'Work'}`}
                >
                  <Trash size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
      {filteredWorks.length === 0 && (
        <div className="col-span-full py-12 text-center text-zinc-500">
          No works found for this filter.
        </div>
      )}
    </div>
    </div>
  );
};

/* ─── v2 (2026-04-20) 常量 ───────────────────────────────────────────────────
 * 2026-04-22 TAG_OPTIONS 上提到 src/data/videoTags.js（与 Explore chip 同源），
 * 任一端改动自动同步，避免双份硬编码走偏。当前 4 个：Trailer/Vlog/MV/Short Drama。
 *
 * 目前清单不按 media_kind 分组 — Image / Live 的 tag 清单待费后续提供再拆成
 * TAG_OPTIONS_BY_KIND。当前 admin 不论选哪个 media_kind 都显示这 4 个 Video 向 tag。
 * ────────────────────────────────────────────────────────────────────────── */

/* ─── Media AR probe (2026-04-22) ──────────────────────────────────────────
 * "Default (Match source)" 语义：上传视频/封面时本地读出实际尺寸，
 * round 到最接近的标准 AR 填进 formData.aspect_ratio。
 *
 * 只在用户 Display AR 为 Default（即 prev.aspect_ratio === ''）时覆盖；
 * 用户显式选过 16/9 / 9/16 / ... 任一值都不覆盖。
 *
 * probe 失败（读不到 dimensions、File 解码异常）→ 返回空串，维持 Default 语义
 * 走后端 TYPE_MAP fallback，不报错不阻断上传。
 * ──────────────────────────────────────────────────────────────────────── */
const STANDARD_ARS = [
  { ratio: '16/9', value: 16 / 9 },  // 1.778
  { ratio: '4/3',  value: 4 / 3  },  // 1.333
  { ratio: '1/1',  value: 1      },  // 1.000
  { ratio: '3/4',  value: 3 / 4  },  // 0.750
  { ratio: '9/16', value: 9 / 16 },  // 0.5625
];

function roundToStandardAR(w, h) {
  if (!w || !h) return '';
  const r = w / h;
  let best = STANDARD_ARS[0];
  let minDiff = Infinity;
  for (const s of STANDARD_ARS) {
    const d = Math.abs(s.value - r);
    if (d < minDiff) { minDiff = d; best = s; }
  }
  return best.ratio;
}

/** 读本地 File 的 video dimensions, round 到标准 AR; 失败返回空串 */
function probeVideoAR(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    const cleanup = () => { URL.revokeObjectURL(url); };
    v.onloadedmetadata = () => {
      const ar = roundToStandardAR(v.videoWidth, v.videoHeight);
      cleanup();
      resolve(ar);
    };
    v.onerror = () => { cleanup(); resolve(''); };
    // 保险：8s 超时兜底（大多数 browser 读 metadata 在 1s 内完成）
    setTimeout(() => { cleanup(); resolve(''); }, 8000);
    v.src = url;
  });
}

/** 读本地 File 的 image dimensions, round 到标准 AR; 失败返回空串 */
function probeImageAR(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const cleanup = () => { URL.revokeObjectURL(url); };
    img.onload = () => {
      const ar = roundToStandardAR(img.naturalWidth, img.naturalHeight);
      cleanup();
      resolve(ar);
    };
    img.onerror = () => { cleanup(); resolve(''); };
    setTimeout(() => { cleanup(); resolve(''); }, 8000);
    img.src = url;
  });
}

/* formData 初值 — legacy + v2 字段合并，全部在同一个 useState 里
 * 2026-04-21 (C' 变体)：移除 `type` 字段，INSERT/UPDATE 时由 adminService 按
 * media_kind + tags[0] 自动派生 (见 utils/normalizeRecommended.js#deriveLegacyType) */
const EMPTY_FORM = {
  // legacy
  title: '', artist: '', cover: '', video: '', aspect_ratio: '',
  // v2: classification (权威分类 — type 由此派生)
  media_kind: 'Video',
  tags: [],
  // v2: CTA
  cta_label: '',
  cta_url: '',
  cta_target: '_self',
  // v2: pinned
  pinned: false,
  pin_order: '',
  // v2: publish
  published: false,
  published_at: null,
};

const ConfigView = ({ items, setItems }) => {
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Media upload states
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [coverProgress, setCoverProgress] = useState(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);

  const resetForm = () => {
    setEditingId(null);
    setFormData(EMPTY_FORM);
    setShowModal(false);
  };

  const handleAddNew = () => {
    setEditingId(null);
    setFormData(EMPTY_FORM);
    setShowModal(true);
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setFormData({
      // legacy (type 字段不再由 UI 编辑 —— 见 EMPTY_FORM 注释)
      title:  item.title  || '',
      artist: item.artist || '',
      cover:  item.cover  || '',
      video:  item.video  || '',
      aspect_ratio: item.aspect_ratio || '',
      // v2 — pull directly from the DB row (snake_case) with safe defaults
      media_kind:   item.media_kind   || 'Video',
      tags:         Array.isArray(item.tags) ? item.tags : [],
      cta_label:    item.cta_label    || '',
      cta_url:      item.cta_url      || '',
      cta_target:   item.cta_target   || '_self',
      pinned:       item.pinned === true,
      pin_order:    item.pin_order ?? '',
      published:    item.published === true,
      published_at: item.published_at || null,
    });
    setShowModal(true);
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('Delete this item completely from the database?')) return;
    try {
      const next = await deleteRecommendedContent(id);
      setItems(next);
    } catch(err) {
      alert("Failed to delete: " + err.message);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();

    /* ── v2 app-layer validation ──────────────────────────────────────────
     * CTA 两个字段必须同时有或同时无（避免只配了 label 没 URL 的半残状态）。
     * ────────────────────────────────────────────────────────────────── */
    const ctaLabel = (formData.cta_label || '').trim();
    const ctaUrl   = (formData.cta_url   || '').trim();
    if (ctaLabel && !ctaUrl) {
      alert('CTA Label is set but CTA URL is empty. Please fill both or clear both.');
      return;
    }
    if (!ctaLabel && ctaUrl) {
      alert('CTA URL is set but CTA Label is empty. Please fill both or clear both.');
      return;
    }

    setIsSubmitting(true);
    try {
      /* ── Normalize payload for DB ───────────────────────────────────────
       * - pin_order: empty string → null; otherwise cast to int
       * - published_at: auto-stamp on the first publish=true transition
       * - tags: ensure array shape (never string)
       * - CTA: only persisted for Video/Image media_kind; zeroed for Live
       *   to prevent stale CTA data leaking when admin changes media_kind
       *   after filling the CTA fieldset.
       * ──────────────────────────────────────────────────────────────── */
      const isCtaAllowed = formData.media_kind === 'Video' || formData.media_kind === 'Image';
      const payload = {
        ...formData,
        cta_label:  isCtaAllowed ? (ctaLabel || null) : null,
        cta_url:    isCtaAllowed ? (ctaUrl   || null) : null,
        cta_target: isCtaAllowed && ctaLabel ? (formData.cta_target || '_self') : null,
        pin_order:  formData.pin_order === '' || formData.pin_order == null
                      ? null
                      : Number(formData.pin_order),
        tags: Array.isArray(formData.tags) ? formData.tags : [],
        published_at: formData.published && !formData.published_at
                       ? new Date().toISOString()
                       : formData.published_at,
        // Hero-slot (pinned && pin_order===1) 强制 AR=16/9 — 与前端 HeroCard 的
        // aspect-video 渲染保持一致，运营误填也会被 normalize 掉。
        aspect_ratio: (formData.pinned && Number(formData.pin_order) === 1)
                        ? '16/9'
                        : (formData.aspect_ratio || null),
      };

      if (editingId) {
        const nextList = await updateRecommendedContent(editingId, payload);
        setItems(nextList);
      } else {
        const nextList = await addRecommendedContent(payload);
        setItems(nextList);
      }
      resetForm();
    } catch (err) {
      alert("Failed to save: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsUploadingCover(true);
    setCoverProgress(10);

    /* probe 本地 File 的实际 AR（round 到最近标准值）；仅在 Display AR = Default
     * (aspect_ratio === '') 时填入 formData，不覆盖用户显式选过的值。
     * 与上传并行：probe 走 createObjectURL 不消耗网络。 */
    const probedAR = await probeImageAR(file);

    try {
      const workerDomain = '/api';
      const objectKey = 'cover_' + Date.now().toString(36) + '_' + file.name.replace(/[^a-zA-Z0-9.\-_]/g, '');
      const xhr = new XMLHttpRequest();
      
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) setCoverProgress(10 + Math.round((ev.loaded / ev.total) * 90));
      };

      const publicUrl = await new Promise((resolve, reject) => {
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const res = JSON.parse(xhr.responseText);
            resolve(res.url);
          } else {
            reject(new Error('Upload failed'));
          }
        };
        xhr.onerror = () => reject(new Error('Network error'));
        xhr.open('PUT', `${workerDomain}/upload/${objectKey}`, true);
        xhr.setRequestHeader('Content-Type', file.type || 'image/jpeg');
        xhr.send(file);
      });
      
      setFormData(prev => ({
        ...prev,
        cover: publicUrl,
        aspect_ratio: prev.aspect_ratio || probedAR,  // 仅 Default 时填实测值
      }));
    } catch(err) {
      alert("Cover upload failed: " + err.message);
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleVideoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsUploadingVideo(true);
    setVideoProgress(10);

    /* 同 handleImageUpload：probe 视频 AR，Default 时填入 aspect_ratio */
    const probedAR = await probeVideoAR(file);

    try {
      /* 2026-04-23 改回 /api/stream/direct_upload（费 634f8365 当初为绕 CF Access
       * Zero Trust 改名到 /upload/stream_ticket，但 _worker.js 没同步加该路由 ——
       * POST 被 R2 catch-all 吞成 0-byte 文件，ticketData.success 永远 undefined，
       * 上传静默失败。现 Zero Trust 已不拦 /api/stream/direct_upload，切回即可。 */
      const workerDomain = '/api';
      const ticketRes = await fetch(`${workerDomain}/stream/direct_upload`, { method: 'POST' });
      const ticketData = await ticketRes.json();
      if (!ticketData.success) throw new Error('Could not get upload ticket');
      
      const { uploadURL, uid } = ticketData.result;
      setVideoProgress(30);

      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) setVideoProgress(30 + Math.round((ev.loaded / ev.total) * 70));
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
             resolve();
          } else {
             reject(new Error('Upload failed'));
          }
        };
        xhr.onerror = () => reject(new Error('Network error'));
        xhr.open('POST', uploadURL, true);
        const fd = new FormData();
        fd.append('file', file);
        xhr.send(fd);
      });
      
      const hlsUrl = `https://iframe.videodelivery.net/${uid}`;
      setFormData(prev => {
        const newCover = prev.cover ? prev.cover : `https://videodelivery.net/${uid}/thumbnails/thumbnail.jpg?time=0s`;
        return {
          ...prev,
          video: hlsUrl,
          cover: newCover,
          aspect_ratio: prev.aspect_ratio || probedAR,  // 仅 Default 时填实测值
        };
      });
    } catch (err) {
      alert("Video upload failed: " + err.message);
    } finally {
      setIsUploadingVideo(false);
    }
  };

  return (
    <div className="space-y-4 relative">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-white">Frontend Feed Content ({items.length})</h3>
        <button 
          onClick={handleAddNew}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer z-10 relative"
          style={{pointerEvents: 'auto'}}
        >
          <Plus size={16} />
          Add New Content
        </button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {items.map(item => (
          <div 
            key={item.id} 
            onClick={() => handleEdit(item)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group hover:border-blue-500/50 hover:shadow-lg hover:shadow-blue-500/10 transition-all cursor-pointer"
          >
            <div className="aspect-video bg-zinc-800 relative">
              <img src={item.cover} alt={item.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
              {/* Top-right 双层徽章（admin 独有，homepage 只有单层 tag badge）
               * 顶 = tags[0]（WYSIWYG 与首页一致；为空时渲染 dashed 占位，提醒运营忘打 tag）
               * 下 = media_kind（常驻）；若 DB media_kind 为空，用 mapLegacyType(type) 兜底
               *      — 结果严格落在 Video/Image/Live，永远不会泄露 raw DB enum（如 AUDIO）
               * 2026-04-21 — 空 tag 占位提醒 + media_kind 常驻 + legacy 兜底 */}
              <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
                {item.tags?.[0] ? (
                  <span className="px-2 py-1 bg-black/50 backdrop-blur-md rounded text-[10px] font-bold text-white tracking-wider">
                    {item.tags[0]}
                  </span>
                ) : (
                  <span
                    className="px-2 py-1 bg-black/20 backdrop-blur-md rounded text-[10px] font-medium text-amber-300/70 border border-dashed border-amber-300/40 tracking-wide"
                    title="此卡片未设置 #tag — 点击进入编辑器添加"
                  >
                    no tag
                  </span>
                )}
                <span className="px-2 py-0.5 bg-black/30 backdrop-blur-md rounded text-[10px] font-medium text-zinc-300 tracking-wide">
                  {item.media_kind || mapLegacyType(item.type)}
                </span>
              </div>
            </div>
            <div className="p-4">
              <h4 className="text-white font-medium truncate mb-1">{item.title || 'Untitled'}</h4>
              <p className="text-zinc-400 text-sm truncate">{item.artist || 'Unknown User'}</p>
              
              <div className="flex mt-4 pt-4 border-t border-zinc-800 justify-between items-center">
                <span className="text-xs text-zinc-500 truncate w-32">ID: {item.id}</span>
                <button 
                  onClick={(e) => handleDelete(item.id, e)}
                  className="text-zinc-500 hover:text-red-400 p-1 rounded-md hover:bg-red-500/10 transition-colors"
                >
                  <Trash size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-[448px] overflow-hidden my-auto max-h-[90vh] flex flex-col shadow-2xl">
            <div className="flex justify-between items-center p-6 border-b border-zinc-800 shrink-0">
              <h3 className="text-lg font-medium text-white">{editingId ? 'Edit Content' : 'Add New Content'}</h3>
              <button 
                onClick={() => setShowModal(false)}
                className="text-zinc-400 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleFormSubmit} className="p-6 space-y-4 overflow-y-auto min-h-0 flex-1">
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Title</label>
                <input 
                  type="text" 
                  required
                  value={formData.title}
                  onChange={e => setFormData(p => ({ ...p, title: e.target.value }))}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                  placeholder="e.g. Cyberpunk City Walk"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Artist / User Name</label>
                <input 
                  type="text" 
                  required
                  value={formData.artist}
                  onChange={e => setFormData(p => ({ ...p, artist: e.target.value }))}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                  placeholder="e.g. Studio_K"
                />
              </div>

              {/* Cover Image Uploader */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur">
                <label className="block text-sm font-medium text-white mb-2 flex justify-between items-center">
                  <span>Cover Image</span>
                  {isUploadingCover && <span className="text-xs text-blue-400">{coverProgress}%</span>}
                </label>
                {formData.cover && (
                  <div className="mb-3 relative group w-full aspect-video rounded-lg overflow-hidden border border-zinc-800">
                    <img src={formData.cover} alt="Cover Preview" className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    disabled={isUploadingCover}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  />
                  <div className={`w-full py-2.5 px-4 text-sm text-center rounded-full border border-dashed transition-colors ${isUploadingCover ? 'bg-zinc-800 border-zinc-700 text-zinc-500' : 'bg-blue-500/10 border-blue-500/30 text-blue-400 hover:bg-blue-500/20'}`}>
                    {isUploadingCover ? 'Uploading Cover...' : formData.cover ? 'Change Cover Image' : 'Select Cover Image'}
                  </div>
                </div>
                {/* Fallback manual URL input */}
                <input 
                  type="url" 
                  value={formData.cover}
                  onChange={e => setFormData(p => ({ ...p, cover: e.target.value }))}
                  className="w-full mt-2 bg-black border border-zinc-800 rounded px-3 py-2 text-zinc-400 focus:outline-none focus:border-blue-500 text-xs"
                  placeholder="Or paste Direct Image URL..."
                />
                
                {/* Cloudflare Stream Video Frame Extractor Helper */}
                {formData.cover && formData.cover.includes('videodelivery.net') && (
                  <div className="flex items-center gap-2 mt-3 p-2 bg-black/30 rounded-lg border border-zinc-800/80">
                     <span className="text-xs text-zinc-400 whitespace-nowrap">Extract Frame at:</span>
                     <input 
                       type="number"
                       min="0"
                       step="0.1"
                       value={formData.cover.match(/time=([0-9.]+)s/)?.[1] || "0"}
                       onChange={(e) => {
                         const t = e.target.value;
                         if (t || t === '0') {
                           setFormData(p => ({ 
                             ...p, 
                             cover: p.cover.includes('time=') 
                               ? p.cover.replace(/time=[0-9.]+s/, `time=${t}s`)
                               : `${p.cover}${p.cover.includes('?') ? '&' : '?'}time=${t}s` 
                           }));
                         }
                       }}
                       className="bg-transparent border-b border-zinc-700 text-white text-xs w-16 text-center focus:outline-none focus:border-blue-500"
                     />
                     <span className="text-xs text-zinc-500">seconds</span>
                  </div>
                )}
              </div>

              {/* Video Media Uploader */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur">
                <label className="block text-sm font-medium text-white mb-2 flex justify-between items-center">
                  <span>Source Video (Optional)</span>
                  {isUploadingVideo && <span className="text-xs text-blue-400">{videoProgress}%</span>}
                </label>
                {formData.video && (
                  <div className="mb-3 bg-zinc-900 border border-zinc-800 rounded px-3 py-2 font-mono text-[10px] text-emerald-400 truncate">
                    {formData.video}
                  </div>
                )}
                <div className="relative">
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleVideoUpload}
                    disabled={isUploadingVideo}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  />
                  <div className={`w-full py-2.5 px-4 text-sm text-center rounded-full border border-dashed transition-colors ${isUploadingVideo ? 'bg-zinc-800 border-zinc-700 text-zinc-500' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'}`}>
                    {isUploadingVideo ? 'Streaming to Cloudflare...' : formData.video ? 'Change Source Video' : 'Upload Video to Stream'}
                  </div>
                </div>
                {/* Fallback manual URL input */}
                <input 
                  type="url" 
                  value={formData.video}
                  onChange={e => setFormData(p => ({ ...p, video: e.target.value }))}
                  className="w-full mt-2 bg-black border border-zinc-800 rounded px-3 py-2 text-zinc-400 focus:outline-none focus:border-blue-500 text-xs"
                  placeholder="Or paste M3U8 / MP4 URL..."
                />
              </div>

              {/* Legacy Classification Type dropdown removed 2026-04-21 (C' variant).
                  Derived at write-time from media_kind + tags[0] via
                  adminService.js -> deriveLegacyType(). See
                  docs/asks/2026-04-21-legacy-type-column.md for rationale. */}

              {/* Hero-slot (pinned && pin_order===1) 锁定 AR=16/9 — 保证 HeroCard 全宽 16:9 渲染 */}
              {(() => {
                const isHeroSlot = formData.pinned && Number(formData.pin_order) === 1;
                return (
                  <div>
                    <label className="block text-sm font-medium text-zinc-400 mb-1">
                      Display AR {isHeroSlot ? <span className="text-amber-400">· locked to 16:9 (hero slot)</span> : '(Optional override)'}
                    </label>
                    <select
                      value={isHeroSlot ? '16/9' : formData.aspect_ratio}
                      onChange={e => { if (!isHeroSlot) setFormData(p => ({ ...p, aspect_ratio: e.target.value })); }}
                      disabled={isHeroSlot}
                      className={`w-full bg-zinc-950 border border-zinc-800 rounded-full px-4 py-3 text-white focus:outline-none focus:border-blue-500 appearance-none ${isHeroSlot ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      <option value="">Default — Match source</option>
                      <option value="16/9">16:9 Horizontal (PC/TV)</option>
                      <option value="9/16">9:16 Vertical (Mobile)</option>
                      <option value="1/1">1:1 Square (Posts)</option>
                      <option value="3/4">3:4 Portrait</option>
                      <option value="4/3">4:3 Desktop</option>
                    </select>
                    {isHeroSlot && (
                      <p className="mt-1 text-[11px] text-zinc-500 leading-snug">
                        Hero 卡（pin_order=1）统一 16:9，与瀑布流顶部 banner 几何一致。需其他比例请先取消 pin 或改 pin_order。
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* ═══════════════════════════════════════════════════════════════════
                   v2 (2026-04-20) — Classification / CTA / Pin / Publish
                   Additive fieldsets; leave these blank to preserve pre-v2 behavior.
                  ═══════════════════════════════════════════════════════════════════ */}

              {/* ① Classification — media_kind + tags */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur space-y-3">
                <label className="block text-sm font-medium text-white">Classification (v2)</label>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Media Kind</label>
                  <select
                    value={formData.media_kind}
                    onChange={e => setFormData(p => ({ ...p, media_kind: e.target.value }))}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 appearance-none"
                  >
                    <option value="Video">Video</option>
                    <option value="Image">Image</option>
                    <option value="Live">Live</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Tags (optional) · <span className="text-zinc-500">首个为卡片徽章（可拖拽重排）</span>
                  </label>

                  {/* 已选 tags — 可拖拽重排，首个 = 卡片徽章，带 Star 角标 */}
                  {Array.isArray(formData.tags) && formData.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {formData.tags.map((tag, idx) => {
                        const isPrimary = idx === 0;
                        return (
                          <div
                            key={tag}
                            draggable
                            onDragStart={e => {
                              e.dataTransfer.setData('text/plain', String(idx));
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragOver={e => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                            }}
                            onDrop={e => {
                              e.preventDefault();
                              const from = Number(e.dataTransfer.getData('text/plain'));
                              if (Number.isNaN(from) || from === idx) return;
                              setFormData(p => {
                                const next = [...(p.tags || [])];
                                const [moved] = next.splice(from, 1);
                                next.splice(idx, 0, moved);
                                return { ...p, tags: next };
                              });
                            }}
                            title={isPrimary ? '主标签（显示在卡片徽章上）— 拖拽可重排' : '拖到最前可设为主标签'}
                            className={`flex items-center gap-1 px-2 py-1 rounded-full border text-xs cursor-move select-none transition-colors ${
                              isPrimary
                                ? 'bg-blue-500/30 border-blue-400 text-blue-100 ring-1 ring-blue-400/60'
                                : 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                            }`}
                          >
                            {isPrimary
                              ? <Star size={11} weight="fill" className="text-yellow-300" />
                              : <DotsSixVertical size={11} className="opacity-60" />}
                            <span>{tag}</span>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                setFormData(p => ({
                                  ...p,
                                  tags: (p.tags || []).filter(t => t !== tag)
                                }));
                              }}
                              className="ml-0.5 text-blue-200/50 hover:text-red-400 transition-colors"
                              aria-label={`Remove ${tag}`}
                            >
                              <X size={10} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mb-2 text-xs text-zinc-600 italic">暂无标签 — 从下方点击添加</div>
                  )}

                  {/* 可添加 tags — 点击追加到末尾 */}
                  <div className="flex flex-wrap gap-1.5">
                    {TAG_OPTIONS
                      .filter(tag => !(Array.isArray(formData.tags) && formData.tags.includes(tag)))
                      .map(tag => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setFormData(p => ({
                            ...p,
                            tags: [...(Array.isArray(p.tags) ? p.tags : []), tag]
                          }))}
                          className="flex items-center gap-1 px-2 py-1 rounded-full border bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-300 text-xs transition-colors"
                        >
                          <Plus size={10} />
                          <span>{tag}</span>
                        </button>
                      ))}
                    {TAG_OPTIONS.every(tag => Array.isArray(formData.tags) && formData.tags.includes(tag)) && (
                      <span className="text-xs text-zinc-600 italic self-center">全部标签已添加</span>
                    )}
                  </div>
                </div>
              </div>

              {/* ② CTA — only shown for Video / Image media_kind this milestone */}
              {(formData.media_kind === 'Video' || formData.media_kind === 'Image') && (
                <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur space-y-3">
                  <label className="block text-sm font-medium text-white">
                    CTA (v2) <span className="text-zinc-500 font-normal text-xs">— optional, Video/Image only</span>
                  </label>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">CTA Label</label>
                    <input
                      type="text"
                      maxLength={32}
                      value={formData.cta_label}
                      onChange={e => setFormData(p => ({ ...p, cta_label: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                      placeholder="e.g. Watch Now"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">CTA URL</label>
                    <input
                      type="url"
                      value={formData.cta_url}
                      onChange={e => setFormData(p => ({ ...p, cta_url: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                      placeholder="https://..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">CTA Target</label>
                    <select
                      value={formData.cta_target}
                      onChange={e => setFormData(p => ({ ...p, cta_target: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 appearance-none"
                    >
                      <option value="_self">Current tab (_self)</option>
                      <option value="_blank">New tab (_blank)</option>
                    </select>
                  </div>
                </div>
              )}

              {/* ③ Pin — boolean + order */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur space-y-3">
                <label className="flex items-center gap-2 text-sm font-medium text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.pinned}
                    onChange={e => setFormData(p => ({ ...p, pinned: e.target.checked }))}
                    className="h-4 w-4 accent-blue-500"
                  />
                  Pin to top (v2)
                </label>
                {formData.pinned && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">Pin Order <span className="text-zinc-600">(lower = earlier)</span></label>
                    <input
                      type="number"
                      min="0"
                      value={formData.pin_order}
                      onChange={e => setFormData(p => ({ ...p, pin_order: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500"
                      placeholder="e.g. 1"
                    />
                  </div>
                )}
              </div>

              {/* ④ Publish — toggle + read-only timestamp */}
              <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800 backdrop-blur space-y-3">
                <label className="flex items-center gap-2 text-sm font-medium text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.published}
                    onChange={e => setFormData(p => ({ ...p, published: e.target.checked }))}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  Published (v2) <span className="text-zinc-500 font-normal text-xs">— unchecked rows only visible to admin</span>
                </label>
                {formData.published_at && (
                  <div className="text-xs text-zinc-500">
                    First published at: <span className="font-mono">{formData.published_at}</span>
                  </div>
                )}
              </div>

              <div className="pt-4 mt-2 border-t border-zinc-800">
                <button 
                  type="submit" 
                  disabled={isSubmitting || isUploadingCover || isUploadingVideo}
                  className="w-full bg-white text-black font-semibold rounded-xl px-4 py-3 hover:bg-zinc-200 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving to Database...' : editingId ? 'Update Feed Item' : 'Add to Feed Engine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const SystemSettingsView = () => {
  const [formData, setFormData] = useState({ accessToken: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  
  // Login flow states
  const [showLogin, setShowLogin] = useState(false);
  const [loginPhone, setLoginPhone] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginMessage, setLoginMessage] = useState('');
  const [identities, setIdentities] = useState([]);
  // Verification states
  const [testMode, setTestMode] = useState('image'); // 'image' or 'video'
  const [testModels, setTestModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState('');
  
  // Basic JWT Decoder to show currently active user info
  const activeTokenInfo = React.useMemo(() => {
    if (!formData.accessToken) return null;
    try {
      const parts = formData.accessToken.split('.');
      if (parts.length !== 3) return null;
      const payload = JSON.parse(atob(parts[1]));
      return {
        contact: payload.email || 'Unknown',
        type: payload.userType || 'UNKNOWN',
        expiresAt: payload.exp ? new Date(payload.exp * 1000).toLocaleString() : 'Unknown'
      };
    } catch {
      return null;
    }
  }, [formData.accessToken]);

  const [testPrompt, setTestPrompt] = useState('A futuristic city in the clouds, cyberpunk style');
  
  // Advanced Parameters
  const [aspectRatio, setAspectRatio] = useState('16:9');
  // Image specific
  const [imageSize, setImageSize] = useState('2K');
  const [numImages, setNumImages] = useState('1');
  // Video specific
  const [generationType, setGenerationType] = useState('T2V');
  const [firstFrameUrl, setFirstFrameUrl] = useState('');
  const [videoDuration, setVideoDuration] = useState('5s');

  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState('');
  const [verifyMediaUrls, setVerifyMediaUrls] = useState([]);
  const [isFetchingModels, setIsFetchingModels] = useState(false);

  // Load models dynamically when token or testMode changes
  useEffect(() => {
    if (!formData.accessToken) return;
    
    const fetchModels = async () => {
      setIsFetchingModels(true);
      try {
        let endpoint = '';
        if (testMode === 'image') {
          endpoint = '/neodomain-api/agent/ai-image-generation/models/by-scenario?scenarioType=4';
        } else {
          endpoint = '/neodomain-api/agent/user/video/models/cascading/v2/byLogin?requestType=2';
        }

        const res = await fetch(endpoint, {
          method: 'GET',
          headers: {
            'accesstoken': formData.accessToken,
            'Authorization': formData.accessToken
          }
        });
        const data = await res.json();
        if (data.success && data.data) {
          const mappedModels = data.data.map(m => ({
            id: m.model_name || m.value || m.modelCode || m,
            name: m.model_display_name || m.name || m.model_name || m.value || m
          }));
          setTestModels(mappedModels);
          if (mappedModels.length > 0) setSelectedModel(mappedModels[0].id);
        } else {
          setTestModels([]);
        }
      } catch (err) {
        console.error('Failed to fetch test models:', err);
        setTestModels([]);
      } finally {
        setIsFetchingModels(false);
      }
    };

    fetchModels();
  }, [formData.accessToken, testMode]);

  useEffect(() => {
    const loadConfig = async () => {
      const account = await getSystemConfig('neodomain_account');
      if (account && account.accessToken) {
        setFormData({ accessToken: account.accessToken });
      } else if (account && account.email) {
        setFormData({ accessToken: '' });
      }
    };
    loadConfig();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setMessage('');
    try {
      await setSystemConfig('neodomain_account', formData);
      setMessage('Settings saved successfully!');
    } catch (err) {
      setMessage('Failed to save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendCode = async () => {
    if (!loginPhone) return;
    setIsSendingCode(true);
    setLoginMessage('');
    try {
      const res = await fetch('/neodomain-api/user/login/send-unified-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: loginPhone, userSource: "SELF" })
      });
      const data = await res.json();
      if (data.success) {
        setLoginMessage('Verification code sent successfully.');
      } else {
        setLoginMessage(data.errMessage || 'Failed to send code.');
      }
    } catch (e) {
      setLoginMessage('Network error.');
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleLogin = async () => {
    if (!loginPhone || !loginCode) return;
    setIsLoggingIn(true);
    setLoginMessage('');
    try {
      // Step 1: Verify Code & Get Identities
      const idRes = await fetch('/neodomain-api/user/login/unified-login/identity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: loginPhone, code: loginCode, userSource: "SELF" })
      });
      const idData = await idRes.json();
      if (!idData.success) throw new Error(idData.errMessage || 'Authentication failed. Incorrect code?');
      
      const availableIdentities = idData.data?.identities;
      if (!availableIdentities || availableIdentities.length === 0) {
          if (idData.data?.authorization) {
              // The backend bypassed identity selection and directly authenticated the user
              const newToken = idData.data.authorization;
              setFormData(prev => ({ ...prev, accessToken: newToken }));
              setLoginMessage('Login successful! New token populated.');
              setTimeout(() => setShowLogin(false), 2000);
              await setSystemConfig('neodomain_account', { accessToken: newToken });
              return;
          }
          throw new Error('No identities found for this account.');
      }
      
      if (availableIdentities.length === 1) {
          // Auto select if there is only one
          await proceedWithIdentity(availableIdentities[0].userId);
      } else {
          // Show selection UI
          setIdentities(availableIdentities);
          setLoginMessage('Please select an identity to continue.');
      }
    } catch (err) {
      setLoginMessage(err.message || 'Login process failed.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const proceedWithIdentity = async (selectedId) => {
      setIsLoggingIn(true);
      setLoginMessage('Fetching token...');
      try {
        // Step 2: Select Identity & Get Token
        const tokenRes = await fetch('/neodomain-api/user/login/select-identity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: selectedId, contact: loginPhone })
        });
        const tokenData = await tokenRes.json();
        if (!tokenData.success) throw new Error(tokenData.errMessage || 'Identity selection failed');
        
        const newToken = tokenData.data?.authorization;
        if (!newToken) throw new Error('Authorization token missing in response');

        setFormData(prev => ({ ...prev, accessToken: newToken }));
        setLoginMessage('Login successful! New token populated.');
        setTimeout(() => setShowLogin(false), 2000);
        
        // Auto save
        await setSystemConfig('neodomain_account', { accessToken: newToken });
        setMessage('Settings automatically saved with new token!');
      } catch (err) {
        setLoginMessage(err.message || 'Failed to select identity.');
      } finally {
        setIsLoggingIn(false);
      }
  };

  const handleVerifyToken = async () => {
    if (!formData.accessToken || !selectedModel) {
      setVerifyResult('Please fill token and ensure a model is selected.');
      return;
    }
    
    setIsVerifying(true);
    setVerifyResult(`Requesting ${testMode} generation task...`);
    
    try {
      const endpoint = testMode === 'image' 
        ? '/neodomain-api/agent/ai-image-generation/generate' 
        : '/neodomain-api/agent/user/video/generate';
        
      const payload = testMode === 'image' ? {
        prompt: testPrompt,
        modelName: selectedModel,
        aspectRatio: aspectRatio,
        size: imageSize,
        numImages: numImages
      } : {
        prompt: testPrompt,
        modelName: selectedModel,
        generationType: generationType,
        aspectRatio: aspectRatio,
        duration: videoDuration,
        ...(generationType !== 'T2V' && firstFrameUrl ? { firstFrameImageUrl: firstFrameUrl } : {})
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'accesstoken': formData.accessToken,
          'Authorization': formData.accessToken
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      
      if (!data.success) {
         throw new Error(data.errMessage || JSON.stringify(data));
      }
      
      const taskCode = data.data?.task_code || data.data?.generationRecordId || data.data?.taskCode || JSON.stringify(data.data);
      
      // Auto-poll the results!
      pollTaskResult(taskCode, testMode);

    } catch (err) {
      setVerifyResult('❌ Verification failed: ' + err.message);
      setIsVerifying(false);
    }
  };

  const pollTaskResult = async (code, type) => {
    setVerifyResult(`Task [${code}] submitted!\n⏳ Polling for generation results...`);
    
    let attempts = 0;
    const maxAttempts = 60; // 3 minutes total
    
    const interval = setInterval(async () => {
      attempts++;
      const endpoint = type === 'image' 
         ? `/neodomain-api/agent/ai-image-generation/result/${code}`
         : `/neodomain-api/agent/user/video/status/${code}`;

      try {
        const res = await fetch(endpoint, {
          headers: {
            'accesstoken': formData.accessToken,
            'Authorization': formData.accessToken
          }
        });
        const data = await res.json();
        
        if (!data.success) {
          clearInterval(interval);
          setVerifyResult(`❌ Polling API Error: ${data.errMessage}`);
          setIsVerifying(false);
          return;
        }

        const status = data.data?.status;

        if (status === 'SUCCESS') {
          clearInterval(interval);
          const urls = type === 'image' ? data.data?.image_urls : [data.data?.ossVideoUrl];
          setVerifyResult('');
          setVerifyMediaUrls(urls.filter(Boolean));
          setIsVerifying(false);
        } else if (status === 'FAILED') {
          clearInterval(interval);
          const failReason = type === 'image' ? data.data?.failure_reason : data.data?.errorMessage;
          setVerifyResult(`❌ Generation Failed: ${failReason}`);
          setIsVerifying(false);
        } else {
          setVerifyResult(`Task [${code}] is ${status || 'PROCESSING'}... (Attempt ${attempts}/${maxAttempts})`);
          if (attempts >= maxAttempts) {
             clearInterval(interval);
             setVerifyResult(`❌ Polling timed out. Task [${code}] still ${status}.`);
             setIsVerifying(false);
          }
        }
      } catch (err) {
         console.warn("Polling error:", err);
      }
    }, 3000);
  };

  return (
    <div className="max-w-[672px]">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-zinc-800 flex justify-between items-start">
          <div>
            <h3 className="text-lg font-medium text-white">Neodomain Global Access Token</h3>
            <p className="text-sm text-zinc-400 mt-1 max-w-[400px]">
              Configure the master accessToken. All user creations will proxy through this token instantly, bypassing the need for end-users to login to Neodomain.
            </p>
          </div>
          <button
            onClick={() => setShowLogin(!showLogin)}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-medium rounded-lg transition-colors border border-zinc-700"
          >
            {showLogin ? 'Cancel Login' : 'Relogin & Fetch Token'}
          </button>
        </div>

        {/* Inline Login Form */}
        {showLogin && (
          <div className="bg-zinc-950 p-6 border-b border-zinc-800">
            <h4 className="text-sm font-medium text-white mb-4">Relogin through Neodomain</h4>
            <div className="flex flex-col gap-4 max-w-[400px]">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Phone / Email</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={loginPhone}
                    onChange={e => setLoginPhone(e.target.value)}
                    placeholder="Enter phone or email"
                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleSendCode}
                    disabled={isSendingCode || !loginPhone}
                    className="px-4 py-2 bg-zinc-800 text-white rounded-lg text-sm hover:bg-zinc-700 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {isSendingCode ? 'Sending...' : 'Send Code'}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Verification Code</label>
                <input
                  type="text"
                  value={loginCode}
                  onChange={e => setLoginCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500 text-sm tracking-widest"
                />
              </div>
              <button
                type="button"
                onClick={handleLogin}
                disabled={isLoggingIn || !loginCode || !loginPhone}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg transition-colors mt-2 disabled:opacity-50"
              >
                {isLoggingIn ? 'Verifying...' : 'Login & Apply Token'}
              </button>
              {identities.length > 1 && (
                <div className="mt-4 pt-4 border-t border-zinc-800">
                  <h5 className="text-sm font-medium text-zinc-300 mb-3">Select Identity</h5>
                  <div className="space-y-2">
                    {identities.map((idObj) => (
                      <button
                        key={idObj.userId}
                        type="button"
                        onClick={() => proceedWithIdentity(idObj.userId)}
                        className="w-full flex items-center justify-between p-3 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 hover:border-blue-500/50 transition-all text-left"
                      >
                        <div>
                          <p className="text-sm text-white font-medium">{idObj.nickname || 'Unnamed User'}</p>
                          <p className="text-xs text-zinc-500 mt-1">Tenant: {idObj.enterpriseName || idObj.enterpriseId || 'Personal'}</p>
                        </div>
                        <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded ${idObj.userType === 'ENTERPRISE' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                          {idObj.userType === 'ENTERPRISE' ? 'Enterprise' : 'Personal'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {loginMessage && (
                <div className={`p-3 rounded-lg text-xs border ${loginMessage.includes('successful') || loginMessage.includes('sent successfully') || loginMessage.includes('Please select') ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
                  {loginMessage}
                </div>
              )}
            </div>
          </div>
        )}

          {/* Active Token Profile Info */}
          {activeTokenInfo && !showLogin && (
            <div className="px-6 py-4 bg-zinc-950/50 border-b border-zinc-800 flex items-center gap-4">
               <div className="w-10 h-10 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center font-bold relative">
                 {activeTokenInfo.contact.slice(0, 2).toUpperCase()}
                 <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-zinc-900 rounded-full"></div>
               </div>
               <div className="flex flex-col">
                 <div className="flex items-center gap-2">
                   <h4 className="text-white font-medium text-sm">{activeTokenInfo.contact}</h4>
                   <span className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded ${
                     activeTokenInfo.type === 'ENTERPRISE' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'
                   }`}>
                     {activeTokenInfo.type === 'ENTERPRISE' ? 'Enterprise' : 'Personal'}
                   </span>
                 </div>
                 <p className="text-xs text-zinc-500 mt-0.5">Token active until {activeTokenInfo.expiresAt}</p>
               </div>
            </div>
          )}

          {/* Token Management Section */}
          <div className="p-6">
            <label className="block text-sm font-medium text-zinc-400 mb-2">Raw Access Token</label>
            <textarea 
              required
              rows={4}
              value={formData.accessToken}
              onChange={e => setFormData(p => ({ ...p, accessToken: e.target.value }))}
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-4 py-3 text-white focus:outline-none focus:border-blue-500 font-mono text-sm leading-relaxed"
              placeholder="eyJhbGciOi..."
            />
          </div>
          {message && (
            <div className={`p-3 rounded-lg text-sm ${message.includes('success') ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>
              {message}
            </div>
          )}
          <div className="pt-2 pb-6 border-b border-zinc-800">
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || showLogin}
              className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-500 transition-colors disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>

          {/* API Verification Playground */}
          {formData.accessToken && (
            <div className="pt-4 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-medium text-white">API Test Playground</h4>
                <div className="flex bg-zinc-950 border border-zinc-800 rounded-lg p-1">
                  <button
                    type="button"
                    onClick={() => setTestMode('image')}
                    className={`px-3 py-1 text-xs font-medium rounded ${testMode === 'image' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
                  >
                    Image Gen
                  </button>
                  <button
                    type="button"
                    onClick={() => setTestMode('video')}
                    className={`px-3 py-1 text-xs font-medium rounded ${testMode === 'video' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
                  >
                    Video Gen
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 md:col-span-1">
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Target Model</label>
                  <select 
                    value={selectedModel}
                    onChange={e => setSelectedModel(e.target.value)}
                    disabled={isFetchingModels || testModels.length === 0}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-blue-500 text-sm"
                  >
                    {isFetchingModels ? (
                      <option value="">Fetching...</option>
                    ) : testModels.length === 0 ? (
                      <option value="">No models available</option>
                    ) : (
                      testModels.map(m => <option key={m.id} value={m.id}>{m.name}</option>)
                    )}
                  </select>
                </div>
                
                <div className="col-span-2 md:col-span-1">
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Aspect Ratio</label>
                  <select 
                    value={aspectRatio}
                    onChange={e => setAspectRatio(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-blue-500 text-sm"
                  >
                    <option value="16:9">16:9 (Landscape)</option>
                    <option value="9:16">9:16 (Portrait)</option>
                    <option value="1:1">1:1 (Square)</option>
                    {testMode === 'image' && <option value="4:3">4:3</option>}
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Generate Prompt</label>
                  <input
                    type="text"
                    value={testPrompt}
                    onChange={e => setTestPrompt(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-white text-sm outline-none focus:border-blue-500"
                  />
                </div>

                {/* Conditional Image Parameters */}
                {testMode === 'image' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1">Resolution Size</label>
                      <select 
                        value={imageSize}
                        onChange={e => setImageSize(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-blue-500 text-sm"
                      >
                        <option value="1K">1K</option>
                        <option value="2K">2K</option>
                        <option value="4K">4K</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1">Number of Images</label>
                      <select 
                        value={numImages}
                        onChange={e => setNumImages(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-blue-500 text-sm"
                      >
                        <option value="1">1 Image</option>
                        <option value="4">4 Images</option>
                      </select>
                    </div>
                  </>
                )}

                {/* Conditional Video Parameters */}
                {testMode === 'video' && (
                  <>
                    <div className="col-span-2 md:col-span-1">
                      <label className="block text-xs font-medium text-zinc-400 mb-1">Generation Type</label>
                      <select 
                        value={generationType}
                        onChange={e => setGenerationType(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-blue-500 text-sm"
                      >
                        <option value="T2V">Text to Video (T2V)</option>
                        <option value="I2V">Image to Video (I2V)</option>
                        <option value="U2V">Universal (U2V)</option>
                      </select>
                    </div>
                    <div className="col-span-2 md:col-span-1">
                      <label className="block text-xs font-medium text-zinc-400 mb-1">Video Duration</label>
                      <select 
                        value={videoDuration}
                        onChange={e => setVideoDuration(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-blue-500 text-sm"
                      >
                        <option value="5s">5s</option>
                        <option value="10s">10s</option>
                      </select>
                    </div>
                    {generationType !== 'T2V' && (
                      <div className="col-span-2">
                        <label className="block text-xs font-medium text-zinc-400 mb-1">First Frame Image URL (Required for I2V)</label>
                        <input
                          type="url"
                          placeholder="https://..."
                          value={firstFrameUrl}
                          onChange={e => setFirstFrameUrl(e.target.value)}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-white text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleVerifyToken}
                disabled={isVerifying || !selectedModel}
                className="w-full flex justify-center py-2.5 bg-zinc-800 text-white text-sm font-medium rounded-lg hover:bg-zinc-700 transition-colors disabled:opacity-50"
              >
                {isVerifying ? 'Generating & Polling...' : `Test ${testMode === 'image' ? 'Image' : 'Video'} API Endpoint`}
              </button>
              
              {verifyResult && (
                <div className={`p-4 rounded-lg text-xs border font-mono whitespace-pre-wrap ${verifyResult.includes('❌') ? 'bg-red-500/10 border-red-500/20 text-red-500' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'}`}>
                  {verifyResult}
                </div>
              )}

              {verifyMediaUrls.length > 0 && (
                <div className="grid grid-cols-2 gap-4 mt-4">
                  {verifyMediaUrls.map((rawUrl, i) => {
                    const safeUrl = (rawUrl || '').replace('http://', 'https://');
                    return (
                    <div key={i} className="rounded-xl overflow-hidden bg-black aspect-square md:aspect-video flex items-center justify-center border border-zinc-800">
                       {testMode === 'video' ? (
                          <video src={safeUrl} controls crossOrigin="anonymous" className="w-full h-full object-cover" />
                       ) : (
                          <img src={safeUrl} alt={`Generated visual ${i}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                       )}
                    </div>
                  )})}
                </div>
              )}
            </div>
          )}
        </div>
    </div>
  );
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('users');
  
  // Data states
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [works, setWorks] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!checkAdminAuth()) {
      navigate('/admin');
      return;
    }
    
    // Load dashboard data
    const loadData = async () => {
      try {
        const [u, o, w, feed] = await Promise.all([
          fetchRegisteredUsers(),
          fetchPaymentOrders(),
          fetchUserWorks(),
          fetchRecommendedContentAdmin()
        ]);
        setUsers(u);
        setOrders(o);
        setWorks(w);
        setItems(feed);
      } catch (err) {
        console.error('Failed to load admin data', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [navigate]);

  const handleLogout = () => {
    logoutAdmin();
    navigate('/admin');
  };

  const menuItems = [
    { id: 'users', label: 'Users', icon: Users },
    { id: 'orders', label: 'Payments & Orders', icon: CreditCard },
    { id: 'works', label: 'User Works', icon: PlayCircle },
    { id: 'config', label: 'Homepage Feed', icon: Database },
    { id: 'system', label: 'System Settings', icon: GearSix },
  ];

  if (loading) {
    return <div className="min-h-screen bg-black flex items-center justify-center text-zinc-500">Loading dashboard...</div>;
  }

  return (
    <div className="flex h-screen bg-black text-white font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-zinc-900 bg-zinc-950 flex flex-col">
        <div className="p-6">
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">
            Uvera Admin
          </h1>
        </div>
        
        <nav className="flex-1 px-4 space-y-1">
          {menuItems.map(item => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                activeTab === item.id 
                  ? 'bg-blue-600/10 text-blue-400' 
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
            >
              <item.icon size={18} />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-zinc-900">
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-400 hover:bg-red-400/10 transition-colors"
          >
            <SignOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        <header className="h-20 border-b border-zinc-900 bg-zinc-950/50 backdrop-blur flex items-center px-8 shrink-0">
          <h2 className="text-lg font-medium">{menuItems.find(i => i.id === activeTab)?.label}</h2>
        </header>

        <div className="flex-1 overflow-y-auto p-8 relative">
          {/* Top Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <StatCard title="Total Users" value={users.length} icon={Users} color="blue" />
            <StatCard title="Total Revenue" value={`¥${orders.reduce((acc, curr) => acc + curr.amount, 0).toFixed(2)}`} icon={CreditCard} color="emerald" />
            <StatCard title="Total Assets" value={works.length} icon={Database} color="purple" />
            <StatCard title="Feed Items" value={items.length} icon={PlayCircle} color="orange" />
          </div>

          {/* Conditional Views */}
          {activeTab === 'users' && <UsersView users={users} setUsers={setUsers} />}
          {activeTab === 'orders' && <OrdersView orders={orders} setOrders={setOrders} />}
          {activeTab === 'config' && <ConfigView items={items} setItems={setItems} />}
          {activeTab === 'works' && (
            <WorksView 
              works={works} 
              onDelete={async (id) => {
                if (window.confirm("Are you sure you want to completely delete this character/work? This cannot be undone.")) {
                  try {
                    const nextWorks = await deleteUserWork(id);
                    setWorks(nextWorks);
                  } catch(e) {
                    alert('Failed to delete character: ' + e.message);
                  }
                }
              }}
            />
          )}
          {activeTab === 'system' && <SystemSettingsView />}
        </div>
      </main>
    </div>
  );
}
