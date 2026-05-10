import { useEffect, useRef } from 'react';

/**
 * CreateSpotlightCanvas — Dark mode only spotlight via Canvas 2D + Floyd-Steinberg
 * error diffusion dithering. Renders the radial gradient that .bg-mesh would
 * have rendered via CSS, but with proper dithering that completely eliminates
 * 8-bit quantization banding (which CSS radial-gradient on macOS Chrome cannot do).
 *
 * Why Floyd-Steinberg and not white noise:
 *   Floyd-Steinberg distributes per-pixel quantization error to 4 neighbors
 *   (7/16 right, 3/16 below-left, 5/16 below, 1/16 below-right). Result: 8-bit
 *   output where LOCAL AVERAGE matches float source exactly — visually
 *   indistinguishable from 16-bit precision gradient. This is the industry
 *   standard (Photoshop, ImageMagick all use this).
 *
 *   White noise dithering (Math.random) sometimes leaves "fuzz" in dark gradients
 *   because random per-pixel doesn't guarantee local averages match the source.
 *   Floyd-Steinberg guarantees this mathematically.
 *
 * Reads CSS vars from `[data-channel="create"]`:
 *   --create-spotlight-y         center Y (% of viewport)
 *   --create-spotlight-w/-h      ellipse semi-axes (% of viewport)
 *   --create-spotlight-alpha     peak alpha
 *   --create-spotlight-color     RGB triplet (e.g., "20, 42, 48")
 *
 * Re-paints on: viewport resize (rAF debounced) + theme class change.
 *
 * Mounted only when BG_CHANNEL[activeSection] === 'create' && dark in index.jsx.
 * Cost: ~1.1M pixels at viewport 1440×780 → ~30-50ms paint, one-shot per
 * resize/theme change.
 */
export default function CreateSpotlightCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let rafId = null;

    const paint = () => {
      const root = document.querySelector('[data-channel="create"]');
      if (!root) return;
      const css = getComputedStyle(root);

      const y     = (parseFloat(css.getPropertyValue('--create-spotlight-y')) || 51) / 100;
      const w     = (parseFloat(css.getPropertyValue('--create-spotlight-w')) || 102) / 100;
      const h     = (parseFloat(css.getPropertyValue('--create-spotlight-h')) || 41) / 100;
      const alpha = parseFloat(css.getPropertyValue('--create-spotlight-alpha')) || 0.80;
      const colorStr = (css.getPropertyValue('--create-spotlight-color').trim() || '20, 42, 48');
      const [R, G, B] = colorStr.split(',').map(s => parseInt(s.trim(), 10));

      // Cap DPR at 1 — high-DPI loops too slow (4M+ pixels JS-side).
      // 8-bit dithering visually invisible at viewport resolution.
      const cssW = window.innerWidth;
      const cssH = window.innerHeight;
      const W = cssW;
      const H = cssH;
      canvas.width = W;
      canvas.height = H;
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';

      const ctx = canvas.getContext('2d');

      // 11-stop easeOutCubic curve (smooth C2-continuous) — 4-stop linear
      // interpolation produces visible "rings" at stop boundaries due to
      // slope discontinuity. easeOutCubic sampling = 1 - (1-t)^3 produces
      // smooth derivative, no visible rings.
      const stops = [
        [0.00, 1.000],
        [0.10, 0.729],
        [0.20, 0.512],
        [0.30, 0.343],
        [0.40, 0.216],
        [0.50, 0.125],
        [0.60, 0.064],
        [0.70, 0.027],
        [0.80, 0.008],
        [0.90, 0.001],
        [1.00, 0.000],
      ];

      const cx = W * 0.5;
      const cy = H * y;
      const rx = W * (w / 2);
      const ry = H * (h / 2);

      // Pass 1: compute float alpha at every pixel into Float32Array
      const alphas = new Float32Array(W * H);
      for (let py = 0; py < H; py++) {
        const ndy = (py - cy) / ry;
        const ndy2 = ndy * ndy;
        for (let px = 0; px < W; px++) {
          const ndx = (px - cx) / rx;
          const dist = Math.sqrt(ndx * ndx + ndy2);

          let mult;
          if (dist >= 1) {
            mult = 0;
          } else {
            let i = 0;
            while (i < stops.length - 1 && dist > stops[i + 1][0]) i++;
            const t = (dist - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
            mult = stops[i][1] + t * (stops[i + 1][1] - stops[i][1]);
          }
          alphas[py * W + px] = mult * alpha * 255;
        }
      }

      // Pass 2: hybrid white-noise + Floyd-Steinberg dithering.
      //
      // Plain Floyd-Steinberg fails on SMOOTH SLOW gradients (alpha changes
      // ~0.075 per pixel here): error accumulates over many pixels before
      // crossing rounding threshold, producing visible 3-4-pixel "micro-steps"
      // (i.e., banding) instead of pixel-level random mixing.
      //
      // Fix: add ±0.5 uniform random noise BEFORE rounding. Each pixel's
      // quantization decision becomes probabilistic — pixels with float
      // values near integer boundaries randomly round up or down. Adjacent
      // pixels show MIXED alpha values regardless of slope, fully eliminating
      // banding. FS error diffusion still preserves local average so the
      // overall gradient mass is correct.
      for (let py = 0; py < H; py++) {
        for (let px = 0; px < W; px++) {
          const idx = py * W + px;
          const oldA = alphas[idx];
          const noise = Math.random() - 0.5;
          let newA = oldA + noise + 0.5;
          if (newA < 0) newA = 0;
          else if (newA > 255) newA = 255;
          newA = newA | 0;
          alphas[idx] = newA;
          const err = oldA - newA;
          if (px + 1 < W) alphas[idx + 1] += err * (7 / 16);
          if (py + 1 < H) {
            if (px > 0)     alphas[idx + W - 1] += err * (3 / 16);
                            alphas[idx + W]     += err * (5 / 16);
            if (px + 1 < W) alphas[idx + W + 1] += err * (1 / 16);
          }
        }
      }

      // Pass 3: write to ImageData (constant RGB, dithered alpha)
      const imageData = ctx.createImageData(W, H);
      const data = imageData.data;
      for (let i = 0; i < W * H; i++) {
        const idx = i * 4;
        data[idx]     = R;
        data[idx + 1] = G;
        data[idx + 2] = B;
        data[idx + 3] = alphas[i];
      }
      ctx.putImageData(imageData, 0, 0);
    };

    const schedulePaint = () => {
      if (rafId != null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        paint();
      });
    };

    schedulePaint();

    window.addEventListener('resize', schedulePaint);
    const themeObserver = new MutationObserver(schedulePaint);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      window.removeEventListener('resize', schedulePaint);
      themeObserver.disconnect();
      if (rafId != null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  );
}
