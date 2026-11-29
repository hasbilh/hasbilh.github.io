import { json } from './helpers.js';

export async function onRequestGet({ request, env }) {
  try {
    const releasesResult = await env.DB.prepare(
      'SELECT payload FROM releases ORDER BY release_date DESC, sort_order ASC',
    ).all();
    const metadataResult = await env.DB.prepare(
      'SELECT title, payload FROM platform_metadata',
    ).all();

    const discography = (releasesResult.results || []).map(row => {
      const item = JSON.parse(row.payload);
      return item.code ? item : { ...item, code: getReleaseShortCode(item) };
    });
    const platformMetadata = {};
    for (const row of metadataResult.results || []) {
      platformMetadata[row.title] = JSON.parse(row.payload);
    }

    return json(request, { discography, platformMetadata }, 200, {
      'Cache-Control': 'public, max-age=300',
    });
  } catch (error) {
    return json(request, { error: error.message || 'Failed to load discography.' }, 500);
  }
}

function getReleaseShortCode(item) {
  const input = `${item?.title || ''}-${item?.artist || ''}`
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'release';
  let hash = 5381;
  for (let i = 0; i < input.length; i++) hash = ((hash << 5) + hash) ^ input.charCodeAt(i);
  return (hash >>> 0).toString(36).padStart(6, '0').slice(0, 6);
}
