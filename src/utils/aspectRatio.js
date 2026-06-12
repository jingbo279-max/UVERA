const DEFAULT_AR_BY_TAG = {
  '#MV': '16/9',
  '#Trailer': '16/9',
};

const DEFAULT_AR_BY_MEDIA_KIND = {
  Video: '9/16',
  Image: '3/4',
  Live: '9/16',
};

export function defaultAspectRatioForContent(mediaKind, tags = []) {
  const firstTag = Array.isArray(tags) ? tags[0] : null;
  return DEFAULT_AR_BY_TAG[firstTag] ?? DEFAULT_AR_BY_MEDIA_KIND[mediaKind] ?? '9/16';
}

export function aspectRatioFromDimensions(width, height) {
  const w = Number(width);
  const h = Number(height);
  return w > 0 && h > 0 ? `${Math.round(w)}/${Math.round(h)}` : null;
}

export function streamThumbnailUrlFromMediaUrl(url) {
  const match = String(url || '').match(/(?:videodelivery\.net|cloudflarestream\.com)\/([a-f0-9]{32})/i);
  return match ? `https://videodelivery.net/${match[1]}/thumbnails/thumbnail.jpg` : null;
}

export function probeImageUrlAspectRatio(url, timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (!url || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    let done = false;
    const img = new Image();
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(aspectRatioFromDimensions(img.naturalWidth, img.naturalHeight));
    img.onerror = () => finish(null);
    img.src = url;
  });
}

export function probeVideoUrlAspectRatio(url, timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (!url || typeof document === 'undefined') {
      resolve(null);
      return;
    }
    let done = false;
    const video = document.createElement('video');
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      try { video.load(); } catch {}
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => finish(aspectRatioFromDimensions(video.videoWidth, video.videoHeight));
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export async function inferRecommendedContentAspectRatio(item = {}) {
  if (item.aspect_ratio) return item.aspect_ratio;

  const coverUrl = item.cover || streamThumbnailUrlFromMediaUrl(item.video);
  const coverAr = await probeImageUrlAspectRatio(coverUrl);
  if (coverAr) return coverAr;

  const videoAr = await probeVideoUrlAspectRatio(item.video);
  if (videoAr) return videoAr;

  return defaultAspectRatioForContent(item.media_kind, item.tags);
}
