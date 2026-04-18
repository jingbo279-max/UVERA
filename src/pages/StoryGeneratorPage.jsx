import { useState, useEffect } from 'react';
import { supabase } from '../api/supabaseClient';
import { MusicNotes, Sparkle, MagnifyingGlass, ArrowCounterClockwise, Plus, CircleNotch, ArrowLeft, ArrowElbowRight, X, FloppyDisk, Check } from '@phosphor-icons/react';

const DRAFTS_KEY = 'uvera_create_drafts';

/* ── Static data ──────────────────────────────────────────────────────────── */
const INSPIRATION_TAGS = ['Cyberpunk', 'Sci-Fi', 'Romance', 'Thriller', 'Fantasy', 'Action', 'Mystery', 'Horror', 'Drama', 'Comedy'];
const STYLE_TAGS       = ['Cinematic', 'Anime', 'Photorealistic', '3D Render', 'Comic Book', 'Watercolor', 'Pixel Art', 'Vintage', 'Neon', 'Abstract'];

/* ── Shared mini-components ───────────────────────────────────────────────── */
function Toggle({ on, onToggle }) {
  return (
    <button
      onClick={onToggle}
      className={`relative w-9 h-5 rounded-full transition-colors ${on ? 'bg-accent' : 'bg-background-tertiary'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${on ? 'translate-x-4' : ''}`}
      />
    </button>
  );
}

function TagButton({ tag, selected, onToggle }) {
  return (
    <button
      onClick={onToggle}
      className={selected ? 'btn-tag-active' : 'btn-tag'}
    >
      {selected ? tag : `+ ${tag}`}
    </button>
  );
}

function PillButton({ children, onClick }) {
  return (
    <button onClick={onClick} className="btn-pill">
      {children}
    </button>
  );
}

/* ── Main component ───────────────────────────────────────────────────────── */
export default function StoryGeneratorPage({ isSmallScreen, onBack, chainSource = null, clearChain }) {
  const [mode,          setMode]          = useState('Basic');
  const [prompt,        setPrompt]        = useState('');
  const [lyrics,        setLyrics]        = useState('');
  const [style,         setStyle]         = useState('');
  const [songTitle,     setSongTitle]     = useState('');
  const [instrumental,  setInstrumental]  = useState(false);
  const [vocal,         setVocal]         = useState('standard');
  const [selectedTags,  setSelectedTags]  = useState(new Set());
  const [isCreating,    setIsCreating]    = useState(false);
  const [history,       setHistory]       = useState([]);
  const [historySearch, setHistorySearch] = useState('');
  const [drafts,        setDrafts]        = useState(() => {
    try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '[]'); } catch { return []; }
  });
  const [draftSaved,    setDraftSaved]    = useState(false); // brief ✓ feedback

  const toggleTag = (tag) =>
    setSelectedTags(prev => {
      const next = new Set(prev);
      next.has(tag) ? next.delete(tag) : next.add(tag);
      return next;
    });

  const canCreate = mode === 'Basic' ? prompt.trim().length > 0 : true;

  const saveDraft = () => {
    const draft = {
      id: `draft_${Date.now()}`,
      savedAt: new Date().toISOString(),
      isDraft: true,
      mode,
      prompt,
      lyrics,
      style,
      songTitle: songTitle || (prompt.trim().slice(0, 40) || 'Untitled Draft'),
      instrumental,
      vocal,
      selectedTags: [...selectedTags],
      chainSourceTitle: chainSource?.title || null,
    };
    const next = [draft, ...drafts].slice(0, 20); // keep latest 20
    setDrafts(next);
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    setDraftSaved(true);
    setTimeout(() => setDraftSaved(false), 2000);
  };

  const loadDraft = (draft) => {
    setMode(draft.mode);
    setPrompt(draft.prompt || '');
    setLyrics(draft.lyrics || '');
    setStyle(draft.style || '');
    setSongTitle(draft.songTitle || '');
    setInstrumental(draft.instrumental || false);
    setVocal(draft.vocal || 'standard');
    setSelectedTags(new Set(draft.selectedTags || []));
  };

  const deleteDraft = (id) => {
    const next = drafts.filter(d => d.id !== id);
    setDrafts(next);
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  };

  const handleCreate = async () => {
    if (!canCreate || isCreating) return;
    setIsCreating(true);

    try {
      // 1. Fetch Global Neodomain Credentials from Supabase configurations
      const { data: configData, error } = await supabase
        .from('system_configs')
        .select('value')
        .eq('key', 'neodomain_account')
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching global Neodomain config:', error);
      }

      const proxyAccount = configData?.value;
      if (!proxyAccount || !proxyAccount.email) {
        console.warn('No Global Neodomain Account configured! Please configure it in Admin Dashboard.');
        alert('Missing Neodomain Global Account. Please contact Admin.');
        setIsCreating(false);
        return;
      }

      // 2. [TODO] Call Neodomain Auth endpoint using proxyAccount.email & proxyAccount.password to get Token
      console.log(`[Proxy] Authenticating with Neodomain as ${proxyAccount.email}...`);

      // 3. [TODO] Call Neodomain Generation API with the token and user's prompt string
      console.log(`[Proxy] Calling Generation API with prompt: "${prompt}"`);

      // Mock completion
      setTimeout(() => setIsCreating(false), 2000);
      
    } catch (err) {
      console.error(err);
      setIsCreating(false);
    }
  };

  const filteredHistory = history.filter(s =>
    !historySearch || s.title.toLowerCase().includes(historySearch.toLowerCase())
  );
  const filteredDrafts = drafts.filter(d =>
    !historySearch || (d.songTitle || '').toLowerCase().includes(historySearch.toLowerCase())
  );

  return (
    <div className={`flex min-h-full p-6 ${isSmallScreen ? 'flex-col gap-6' : 'gap-6'}`}>

      {/* ── Left: Creation Form ──────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col gap-4 min-w-0 max-w-[512px]">

        {/* Mode toggle row — back button + Basic/Custom segmented control */}
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            title="Back to Sound"
            className="btn-icon-ghost"
          >
            <ArrowLeft size={20} className="text-label-secondary" />
          </button>

          <div className="flex items-center gap-1 p-1 bg-background-secondary rounded-xl">
            {['Basic', 'Custom'].map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={mode === m ? 'btn-segment-active' : 'btn-segment'}
            >
              {m}
            </button>
          ))}
          </div>
        </div>

        {/* ── 接龙 banner — shown when arriving via "然后呢？" ── */}
        {chainSource && (
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-2xl border border-accent/20 bg-accent/5">
            {/* Source cover */}
            {chainSource.cover && (
              <img
                src={chainSource.cover}
                alt={chainSource.title}
                className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
              />
            )}
            {/* Label + source info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <ArrowElbowRight size={12} weight="bold" className="text-accent flex-shrink-0" />
                <span className="text-[11px] font-semibold text-accent uppercase tracking-wider">Chaining from</span>
              </div>
              <p className="text-[13px] font-medium text-label truncate">{chainSource.title}</p>
              {chainSource.artist && (
                <p className="text-[11px] text-label-secondary truncate">{chainSource.artist}</p>
              )}
            </div>
            {/* Dismiss */}
            <button
              onClick={clearChain}
              className="flex-shrink-0 p-1.5 rounded-full hover:bg-background-secondary transition-colors cursor-pointer"
              title="Clear chain source"
            >
              <X size={14} className="text-label-secondary" />
            </button>
          </div>
        )}

        {/* Form card */}
        <div className="bg-white rounded-2xl border border-background-tertiary shadow-sm p-5 flex flex-col gap-4">

          {/* Attachment row */}
          <div className="flex gap-2 flex-wrap">
            <PillButton><Plus size={12} />Source Character</PillButton>
            <PillButton><Plus size={12} />Reference Image</PillButton>
            {mode === 'Custom' && (
              <PillButton><Plus size={12} />Reference Video</PillButton>
            )}
          </div>

          {/* ── Basic mode ── */}
          {mode === 'Basic' ? (
            <>
              {/* Describe */}
              <div>
                <label className="block text-xs font-medium text-label-tertiary mb-1.5">
                  Describe your story or script
                </label>
                <textarea
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  placeholder="e.g. A neon-drenched cyberpunk city where the protagonist discovers a hidden conspiracy..."
                  rows={4}
                  className="w-full resize-none rounded-xl border border-background-tertiary bg-background px-4 py-3 text-sm text-label placeholder-label-quaternary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all"
                />
              </div>

              {/* Instrumental */}
              <div className="flex items-center justify-between">
                <span className="text-sm text-label-secondary">Mute Audio / Visuals Only</span>
                <Toggle on={instrumental} onToggle={() => setInstrumental(v => !v)} />
              </div>

              {/* Inspiration tags */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-medium text-label-tertiary">Inspiration</span>
                  <button
                    onClick={() => setSelectedTags(new Set())}
                    className="text-label-quaternary hover:text-label-secondary transition"
                    title="Clear tags"
                  >
                    <ArrowCounterClockwise size={12} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {INSPIRATION_TAGS.map(tag => (
                    <TagButton
                      key={tag}
                      tag={tag}
                      selected={selectedTags.has(tag)}
                      onToggle={() => toggleTag(tag)}
                    />
                  ))}
                </div>
              </div>
            </>

          /* ── Custom mode ── */
          ) : (
            <>
              {/* Script */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-label-tertiary">Dialogue / Detailed Script</label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-label-tertiary">Mute Audio</span>
                    <Toggle on={instrumental} onToggle={() => setInstrumental(v => !v)} />
                  </div>
                </div>
                <textarea
                  value={lyrics}
                  onChange={e => setLyrics(e.target.value)}
                  placeholder="Enter specific dialogue or actions..."
                  rows={5}
                  className="w-full resize-none rounded-xl border border-background-tertiary bg-background px-4 py-3 text-sm text-label placeholder-label-quaternary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all"
                />
                <div className="flex gap-1 mt-1.5">
                  <button className="btn-ai">
                    <Sparkle size={12} /> Optimize Script
                  </button>
                  <button className="btn-ai">
                    <Sparkle size={12} /> Generate Script
                  </button>
                </div>
              </div>

              {/* Style */}
              <div>
                <label className="block text-xs font-medium text-label-tertiary mb-1.5">Style</label>
                <textarea
                  value={style}
                  onChange={e => setStyle(e.target.value)}
                  placeholder="Describe the genre, camera angles, color palette..."
                  rows={2}
                  className="w-full resize-none rounded-xl border border-background-tertiary bg-background px-4 py-3 text-sm text-label placeholder-label-quaternary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all"
                />
                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                  <button
                    onClick={() => setSelectedTags(new Set())}
                    className="text-label-quaternary hover:text-label-secondary transition"
                    title="Clear tags"
                  >
                    <ArrowCounterClockwise size={12} />
                  </button>
                  {STYLE_TAGS.map(tag => (
                    <TagButton
                      key={tag}
                      tag={tag}
                      selected={selectedTags.has(tag)}
                      onToggle={() => toggleTag(tag)}
                    />
                  ))}
                </div>
              </div>

              {/* Visual aspect */}
              <div>
                <label className="block text-xs font-medium text-label-tertiary mb-1.5">Aspect Ratio</label>
                <div className="flex gap-2">
                  {['Standard', 'Cinematic', 'Vertical'].map(v => (
                    <button
                      key={v}
                      onClick={() => setVocal(v.toLowerCase())}
                      className={vocal === v.toLowerCase() ? 'btn-choice-active' : 'btn-choice'}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              {/* Story title */}
              <div>
                <label className="block text-xs font-medium text-label-tertiary mb-1.5">Story Title</label>
                <div className="relative">
                  <input
                    value={songTitle}
                    onChange={e => setSongTitle(e.target.value.slice(0, 50))}
                    placeholder="Project Name"
                    className="w-full rounded-xl border border-background-tertiary bg-background px-4 py-2.5 text-sm text-label placeholder-label-quaternary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all pr-14"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-label-quaternary">
                    {songTitle.length}/50
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Action buttons row */}
        <div className="flex gap-2">
          {/* Save Draft */}
          <button
            onClick={saveDraft}
            className="btn-secondary flex items-center gap-1.5 flex-shrink-0"
            title="Save current form as draft"
          >
            {draftSaved
              ? <><Check size={15} className="text-green-500" /> Saved</>
              : <><FloppyDisk size={15} /> Save Draft</>
            }
          </button>
          {/* Create */}
          <button
            onClick={handleCreate}
            disabled={isCreating || !canCreate}
            className="btn-primary flex-1"
          >
            {isCreating
              ? <><CircleNotch size={16} className="animate-spin" /> Generating…</>
              : <><Sparkle size={16} /> Generate Story</>
            }
          </button>
        </div>
        <p className="text-center text-xs text-label-quaternary">✦ AI-generated content</p>
      </div>

      {/* ── Right: History Panel ─────────────────────────────────────────── */}
      <div className={`flex flex-col gap-3 flex-shrink-0 ${isSmallScreen ? 'w-full' : 'w-72'}`}>

        {/* Search */}
        <div className="relative">
          <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-label-quaternary" />
          <input
            value={historySearch}
            onChange={e => setHistorySearch(e.target.value)}
            placeholder="Search stories…"
            className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-background-tertiary bg-white text-sm text-label placeholder-label-quaternary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all"
          />
        </div>

        {/* Empty state — shown only when no history AND no drafts */}
        {filteredHistory.length === 0 && filteredDrafts.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-label-quaternary">
            <div className="w-14 h-14 rounded-full bg-background-secondary flex items-center justify-center">
              <Sparkle size={24} />
            </div>
            <p className="text-sm">No stories yet</p>
            <p className="text-xs text-center leading-relaxed">
              Your generated stories<br />and drafts will appear here
            </p>
          </div>
        )}

        {/* Drafts section */}
        {filteredDrafts.length > 0 && (
          <>
            <p className="text-[11px] font-semibold text-label-tertiary uppercase tracking-wider px-1">
              Drafts · {filteredDrafts.length}
            </p>
            {filteredDrafts.map(draft => (
              <div
                key={draft.id}
                className="group/draft flex gap-3 p-3 rounded-xl bg-background-secondary border border-background-tertiary hover:border-accent/30 transition-all cursor-pointer"
                onClick={() => loadDraft(draft)}
                title="Click to load this draft"
              >
                <div className="w-10 h-10 rounded-lg bg-background-tertiary flex items-center justify-center flex-shrink-0">
                  <FloppyDisk size={18} className="text-label-tertiary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-label truncate">{draft.songTitle || 'Untitled Draft'}</p>
                  <p className="text-xs text-label-tertiary truncate">
                    {new Date(draft.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    {draft.chainSourceTitle && ` · ↱ ${draft.chainSourceTitle}`}
                  </p>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteDraft(draft.id); }}
                  className="opacity-0 group-hover/draft:opacity-100 p-1 rounded-full hover:bg-background-tertiary transition-all cursor-pointer flex-shrink-0 self-center"
                  title="Delete draft"
                >
                  <X size={13} className="text-label-quaternary" />
                </button>
              </div>
            ))}
          </>
        )}

        {/* Generated history section */}
        {filteredHistory.length > 0 && (
          <>
            <p className="text-[11px] font-semibold text-label-tertiary uppercase tracking-wider px-1 mt-1">
              Generated
            </p>
            {filteredHistory.map(song => (
              <div
                key={song.id}
                className="flex gap-3 p-3 rounded-xl bg-white border border-background-secondary hover:border-background-tertiary transition-all cursor-pointer"
              >
                <img src={song.cover} alt={song.title} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-label truncate">{song.title}</p>
                  <p className="text-xs text-label-tertiary truncate">{song.style || 'Generated'}</p>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

    </div>
  );
}
