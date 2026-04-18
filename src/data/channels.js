/* ─── Channel configuration ─────────────────────────────────────────────── *
 * Maps sidebar section ID → channel metadata.                               *
 * types: ordered list of media types that belong to this channel.           *
 * hero.content (optional): overrides Hero default text for this channel.    *
 *   eyebrow / title / description / cta: [{ label, href?, primary }]        *
 * ─────────────────────────────────────────────────────────────────────────── */

/* AI music creation page URL — shared by Sound Hero CTA and "Make Yours" button */
export const MUSIC_CREATE_URL = '#';

export const CHANNELS = {
  'clip-flow': {
    label: 'Spark',
    types: ['clip'],
    aspectRatio: '9/16',
    hero: {
      gradient:     'linear-gradient(135deg, #F59E0B 0%, #D97706 50%, #92400E 100%)',
      shadowColor:  'rgba(245,158,11,0.22)',
      overlayColor: 'rgba(251,191,36,0.45)',
      content: {
        eyebrow:     'Short clips · Meme culture · Powered by AI',
        title:       'Your next viral moment is one idea away',
        description: 'Drop an idea. AI turns it into a clip worth sharing.',
        cta: [
          { label: 'Create a Clip', primary: true },
        ],
      },
    },
  },
  'sound': {
    label: 'Sound',
    types: ['single', 'album', 'mv'],
    hero: {
      gradient:     'linear-gradient(135deg, #7C3AED 0%, #9333EA 50%, #4338CA 100%)',
      shadowColor:  'rgba(139,92,246,0.22)',
      overlayColor: 'rgba(167,139,250,0.45)',
      content: {
        eyebrow:     'AI-assisted music creation',
        title:       'Turn your inspiration into songs',
        description: 'Your ideas, your music — fully produced by AI.',
        cta: [
          { label: 'Create Music', primary: true },
        ],
      },
    },
  },
  'live': {
    label: 'Live',
    types: ['live'],
    hero: {
      gradient:     'linear-gradient(135deg, #EF4444 0%, #DC2626 50%, #7F1D1D 100%)',
      shadowColor:  'rgba(239,68,68,0.22)',
      overlayColor: 'rgba(252,165,165,0.4)',
      content: {
        eyebrow:     'Live performances · Digital idols · Music battles',
        title:       'The stage never goes dark',
        description: 'Real-time performances, gone when they end. Every second is worth it.',
        cta: [
          { label: 'Watch Live', primary: true },
        ],
      },
    },
  },
  'story': {
    label: 'Story',
    types: ['story'],
    hero: {
      gradient:     'linear-gradient(135deg, #64748B 0%, #475569 50%, #1E293B 100%)',
      shadowColor:  'rgba(71,85,105,0.28)',
      overlayColor: 'rgba(148,163,184,0.4)',
      content: {
        eyebrow:     'AI-powered stories · Short dramas · Comic series',
        title:       'Every child deserves a story made just for them',
        description: 'Personalized tales where every hero feels like someone they love.',
        cta: [
          { label: 'Create a Story', primary: true },
        ],
      },
    },
  },
};

/* media type key → chip display label */
export const TYPE_LABEL = {
  clip:     'Spark',
  single:   'Single',
  album:    'Album',
  mv:       'MV',
  live:     'Live',
  story:    'Story',
};

/* chip display label → media type key (reverse of TYPE_LABEL) */
export const LABEL_TYPE = Object.fromEntries(
  Object.entries(TYPE_LABEL).map(([type, label]) => [label, type])
);
