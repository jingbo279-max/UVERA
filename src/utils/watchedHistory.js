export function markAsWatched(id) {
  try {
    const stored = localStorage.getItem('uvera_watched_branches');
    let set = new Set();
    if (stored) {
      set = new Set(JSON.parse(stored));
    }
    set.add(id);
    localStorage.setItem('uvera_watched_branches', JSON.stringify([...set]));
  } catch (err) {
    console.error('Failed to mark as watched', err);
  }
}
