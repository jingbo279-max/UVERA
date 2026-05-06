import { supabase } from './supabaseClient';

/* Migration: 20260506_follows_table */

const requireAuth = async () => {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) throw new Error('Requires authentication');
  return session.user.id;
};

/**
 * Fetch the set of user IDs the current user is following.
 * Returns Set<string> (UUIDs); empty set if not logged in or on error.
 */
export const fetchUserFollowing = async () => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return new Set();
    const { data, error } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', session.user.id);
    if (error) throw error;
    return new Set((data || []).map(r => r.following_id));
  } catch (err) {
    console.error('Failed to fetch user following:', err);
    return new Set();
  }
};

/**
 * Toggle follow status. Returns the new following state (true = now
 * following, false = now unfollowed).
 *
 * Self-follow is silently no-op'd because the DB CHECK constraint would
 * reject it; we early-return to avoid a confusing 23514 error in the UI.
 */
export const toggleFollowStatus = async (targetUserId, isCurrentlyFollowing) => {
  try {
    const userId = await requireAuth();
    if (userId === targetUserId) return isCurrentlyFollowing;
    if (isCurrentlyFollowing) {
      const { error } = await supabase
        .from('follows')
        .delete()
        .match({ follower_id: userId, following_id: targetUserId });
      if (error) throw error;
      return false;
    } else {
      const { error } = await supabase
        .from('follows')
        .insert({ follower_id: userId, following_id: targetUserId });
      if (error) throw error;
      return true;
    }
  } catch (err) {
    console.error('Failed to toggle follow:', err);
    throw err;
  }
};
