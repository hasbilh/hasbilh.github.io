import { json, normalizeYouTubeId } from './helpers.js';

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const ids = (url.searchParams.get('ids') || '')
    .split(',')
    .map(normalizeYouTubeId)
    .filter(Boolean)
    .slice(0, 10);
  const tabs = await Promise.all(Object.entries({
    video: 'https://www.youtube.com/@hasbilh_/videos',
    shorts: 'https://www.youtube.com/@hasbilh_/shorts',
    live: 'https://www.youtube.com/@hasbilh_/streams',
  }).map(async ([type, tabUrl]) => {
    try {
      const response = await fetch(tabUrl, { headers: { 'User-Agent': 'Mozilla/5.0 HasbiLH-Portfolio' } });
      return [type, response.ok ? extractVideoIds(await response.text()) : new Set()];
    } catch (_) {
      return [type, new Set()];
    }
  }));
  const tabMap = Object.fromEntries(tabs);
  const types = Object.fromEntries(ids.map(id => [
    id,
    tabMap.shorts.has(id) ? 'shorts' : tabMap.live.has(id) ? 'live' : 'video',
  ]));
  return json(request, { types }, 200, { 'Cache-Control': 'public, max-age=21600' });
}

function extractVideoIds(html) {
  const ids = new Set();
  const pattern = /["']videoId["']\s*:\s*["']([A-Za-z0-9_-]{11})["']/g;
  let match;
  while ((match = pattern.exec(html)) !== null) ids.add(match[1]);
  return ids;
}
