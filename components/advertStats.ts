export type AdvertStats = {views?: number; asked?: number; reviews?: number; rating?: number};

// Small numbers make a new provider look unpopular, so they are left out.
export const viewsShownFrom = 10, askedShownFrom = 3;
export function compactCount(value: number) {
  if (value >= 1_000_000) return `${(Math.floor(value / 100_000) / 10).toString().replace(/\.0$/, '')}m`;
  if (value >= 1_000) return `${(Math.floor(value / 100) / 10).toString().replace(/\.0$/, '')}k`;
  return String(Math.floor(value));
}
export function advertStatLabels(stats?: AdvertStats | null) {
  const views = Number(stats?.views) || 0, asked = Number(stats?.asked) || 0, reviews = Number(stats?.reviews) || 0, rating = Number(stats?.rating) || 0;
  return {
    views: views >= viewsShownFrom ? `${compactCount(views)} views` : '',
    asked: asked >= askedShownFrom ? `${compactCount(asked)} people asked` : '',
    rating: reviews >= 1 && rating > 0 ? `${rating.toFixed(1)} (${compactCount(reviews)})` : '',
    stars: reviews >= 1 ? rating : 0,
  };
}
// A view counts after 30% of the video or 10 seconds, whichever comes first.
export function watchedEnough(watchedMS: number, durationMS?: number) {
  const need = Math.min(10_000, durationMS && durationMS > 0 ? durationMS * 0.3 : 10_000);
  return watchedMS >= need;
}
