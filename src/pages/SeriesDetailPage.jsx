import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { CaretLeft, PlayCircle, CircleNotch, House, FilmStrip, PencilSimple, Flag } from '@phosphor-icons/react';
import { supabase } from '../api/supabaseClient';
import ReportContentModal from '../components/ReportContentModal';
import UnifiedVideoPlayer from '../components/UnifiedVideoPlayer';

/**
 * Public-facing detail page for a Series. Reached by:
 *   - Discover card click (cta_url = /series/:id)
 *   - Direct shared link
 *   - "My Series" listing → "View" link
 *
 * Shows series header (title, description, cast avatars) + a player
 * for the currently selected episode + the full episode list. Click
 * any episode thumbnail to switch the player.
 *
 * Access control: handled by Supabase RLS via two policies:
 *   - series_public_read: anyone can SELECT status='published'
 *   - series_owner_full: owner can SELECT any status (so they can
 *     preview their own drafts/archived from this page too)
 *
 * Episode playback dual-path:
 *   - ep.streamUid set → Cloudflare Stream iframe embed (HLS adaptive)
 *   - ep.streamUid null → R2 direct .mp4 in <video> tag
 * This mirrors how StoryGeneratorPage uploaded the episode and stored
 * the URL fields. See migrations/20260508_series.up.sql for shape.
 */
export default function SeriesDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [series, setSeries] = useState(null);
  const [characters, setCharacters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeEpIdx, setActiveEpIdx] = useState(0);
  const [currentUser, setCurrentUser] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        // Identify caller (used to show edit link if owner).
        const { data: { user } } = await supabase.auth.getUser();
        if (!cancelled) setCurrentUser(user);

        // Fetch series. RLS handles access (public read for published,
        // owner read for their own drafts).
        const { data: seriesRow, error: seriesErr } = await supabase
          .from('series')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (seriesErr) throw seriesErr;
        if (!seriesRow) throw new Error('Series not found or not yet published.');
        if (cancelled) return;
        setSeries(seriesRow);

        // Fetch cast characters (best-effort — if user has deleted a
        // character, that ID just renders as a placeholder).
        if (Array.isArray(seriesRow.cast_ids) && seriesRow.cast_ids.length > 0) {
          const { data: charRows } = await supabase
            .from('characters')
            .select('id, name, photo_url, image_url')
            .in('id', seriesRow.cast_ids);
          if (!cancelled) setCharacters(charRows || []);
        }
      } catch (e) {
        if (!cancelled) setError(e.message || 'Failed to load series');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-label-secondary">
        <CircleNotch size={28} className="animate-spin mr-2" /> Loading series…
      </div>
    );
  }

  if (error || !series) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center text-label-secondary px-6 text-center">
        <FilmStrip size={48} className="mb-4 text-label-tertiary" />
        <p className="text-label mb-2">Series unavailable</p>
        <p className="text-xs mb-6">{error || 'Not found'}</p>
        <button
          onClick={() => navigate('/')}
          className="px-5 py-2.5 bg-accent text-white rounded-xl text-sm font-medium hover:bg-accent/90"
        >
          <House size={14} className="inline mr-1.5 -mt-0.5" /> Go home
        </button>
      </div>
    );
  }

  const episodes = Array.isArray(series.episodes) ? series.episodes : [];
  const playableEpisodes = episodes.filter(ep => ep && ep.status === 'ready' && ep.url);
  const isOwner = currentUser && currentUser.id === series.user_id;

  // Clamp active index in case stale state from list switch
  const activeIdx = Math.min(activeEpIdx, playableEpisodes.length - 1);
  const activeEp = playableEpisodes[activeIdx] || null;

  return (
    <div className="min-h-screen bg-background text-label">
      {/* Top nav */}
      <div className="sticky top-0 z-10 bg-background/80 backdrop-blur border-b border-background-secondary">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-label-secondary hover:text-label transition-colors text-sm"
          >
            <CaretLeft size={20} weight="bold" /> Back
          </button>
          <div className="flex items-center gap-3">
            {series.status !== 'published' && (
              <span className="text-[10px] uppercase tracking-wider px-2 py-1 rounded-full bg-amber-500/15 text-amber-600 border border-amber-500/30">
                {series.status}
              </span>
            )}
            {isOwner && (
              <Link
                to="/create"
                className="flex items-center gap-1.5 text-xs text-accent hover:opacity-80 transition-opacity"
              >
                <PencilSimple size={14} /> Edit
              </Link>
            )}
            {!isOwner && (
              <button
                onClick={() => setReportOpen(true)}
                className="flex items-center gap-1.5 text-xs text-label-tertiary hover:text-red-500 transition-colors"
                title="Report this series"
              >
                <Flag size={14} /> Report
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Report-content modal — series detail page entry point */}
      <ReportContentModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        contentType="series"
        contentId={id}
        contentTitle={series?.title}
      />

      <div className="max-w-5xl mx-auto px-4 py-6 md:py-10">
        {/* ─── Header ──────────────────────────────────────────────────── */}
        <div className="mb-8">
          <span className="text-[11px] uppercase tracking-[0.18em] text-accent font-medium">Series</span>
          <h1
            className="text-3xl md:text-4xl font-medium tracking-tight mt-2 mb-3"
            style={{ fontFamily: "'Crimson Pro', 'Georgia', serif" }}
          >
            {series.title}
          </h1>
          <p className="text-sm text-label-secondary mb-4">
            {playableEpisodes.length} episode{playableEpisodes.length === 1 ? '' : 's'}
            {series.published_at && (
              <> · Published {new Date(series.published_at).toLocaleDateString()}</>
            )}
          </p>
          {series.description && (
            <p className="text-base text-label-secondary leading-relaxed mb-6 max-w-2xl">
              {series.description}
            </p>
          )}

          {characters.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-label-tertiary uppercase tracking-wider">Cast</span>
              <div className="flex -space-x-2">
                {characters.slice(0, 6).map(char => (
                  <img
                    key={char.id}
                    src={char.photo_url || char.image_url}
                    alt={char.name || 'Cast member'}
                    title={char.name || 'Cast member'}
                    className="w-10 h-10 rounded-full border-2 border-background object-cover"
                  />
                ))}
                {characters.length > 6 && (
                  <div className="w-10 h-10 rounded-full bg-background-secondary border-2 border-background flex items-center justify-center text-xs text-label-secondary font-medium">
                    +{characters.length - 6}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ─── Player ─────────────────────────────────────────────────── */}
        {activeEp ? (
          <div className="mb-6">
            <div className="aspect-video bg-black rounded-2xl overflow-hidden shadow-lg">
              {/* §2026-05-23 fei: collapsed iframe / direct-mp4 branch into
                  UnifiedVideoPlayer. Builds the videodelivery.net HLS URL
                  from streamUid when present (which is everything now post
                  -migration), or falls back to ep.url for any legacy row
                  that still has a direct mp4 link. Either way: one native
                  <video> element, no iframe mount cost. */}
              <UnifiedVideoPlayer
                key={activeEp.streamUid || activeEp.url}
                src={activeEp.streamUid
                  ? `https://videodelivery.net/${activeEp.streamUid}/manifest/video.m3u8`
                  : activeEp.url}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs text-label-tertiary">Now playing</span>
              <span className="text-sm font-medium">{activeEp.title || `Episode ${activeIdx + 1}`}</span>
            </div>
          </div>
        ) : (
          <div className="mb-6 aspect-video bg-background-secondary rounded-2xl flex items-center justify-center text-label-tertiary text-sm">
            No episodes available yet.
          </div>
        )}

        {/* ─── Episode list ───────────────────────────────────────────── */}
        {playableEpisodes.length > 0 && (
          <div>
            <h3 className="text-base font-medium mb-3">All episodes</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {playableEpisodes.map((ep, idx) => {
                const isActive = idx === activeIdx;
                const thumbSrc = ep.thumbnailUrl || (ep.streamUid
                  ? `https://videodelivery.net/${ep.streamUid}/thumbnails/thumbnail.jpg`
                  : null);
                return (
                  <button
                    key={ep.id || idx}
                    onClick={() => {
                      setActiveEpIdx(idx);
                      // Scroll player into view on mobile so user sees the change
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`group flex items-center gap-3 p-3 rounded-xl border transition-colors text-left ${
                      isActive
                        ? 'border-accent bg-accent/5'
                        : 'border-background-tertiary bg-background-secondary hover:border-accent/40'
                    }`}
                  >
                    <div className="relative w-24 aspect-video shrink-0 rounded-lg overflow-hidden bg-black">
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={ep.title || `Episode ${idx + 1}`}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            // Stream thumbnail can 404 for ~30s post-upload
                            if (!e.target.dataset.retried) {
                              e.target.dataset.retried = '1';
                              setTimeout(() => { e.target.src = thumbSrc + '?t=' + Date.now(); }, 5000);
                            }
                          }}
                        />
                      ) : (
                        <video src={ep.url} className="w-full h-full object-cover" muted />
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                        <PlayCircle size={28} weight="fill" className="text-white" />
                      </div>
                      <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium">
                        {idx + 1}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={`text-sm font-medium truncate ${isActive ? 'text-accent' : ''}`}>
                        {ep.title || `Episode ${idx + 1}`}
                      </div>
                      {isActive && (
                        <div className="text-[10px] uppercase tracking-wider text-accent mt-0.5">
                          Now playing
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
