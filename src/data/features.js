/**
 * Feature flags — source of truth for product feature visibility.
 *
 * Use these in JSX as `{FEATURE_NAME && <ComponentX />}` or in early
 * returns to hide entire flows. Backend stays intact; the flags only
 * gate UI surfaces so we can re-enable instantly without DB migrations
 * or backend code changes.
 *
 * §2026-05-22 fei: RECAST disabled product-wide.
 *   Recast = the feature where other users could replace characters in
 *   your published video with their own Avatar. Decision: disable the
 *   entire flow (publish-time opt-in checkbox, recast button on every
 *   video player surface, /library Recasts tab, /profile Recasts tab,
 *   #Recast tag picker, etc) without removing the underlying schema
 *   (recommended_content.allow_recast column, recast_of_id, recast_count
 *   stay in DB) so we can re-enable without a migration if product
 *   direction changes.
 *
 *   Net effect: zero new recasts can be created from any UI surface;
 *   existing #Recast-tagged works in DB are filtered out of feeds via
 *   the LibraryPage / UserProfilePage filtering (or remain hidden along
 *   the disabled Recasts tab — TBD per-surface).
 */
export const RECAST_ENABLED = false;
