import { json } from './helpers.js';

const ARTIST_ID = '0368tIB0tl0hcEp1ugjBiY';

export async function onRequestGet({ request }) {
  try {
    const response = await fetch(`https://open.spotify.com/embed/artist/${ARTIST_ID}`, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'Mozilla/5.0 HasbiLH-Portfolio',
      },
    });
    if (!response.ok) throw new Error(`Spotify HTTP ${response.status}`);
    const html = await response.text();
    const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
    if (!match) throw new Error('Spotify Top Tracks data not found');

    const nextData = JSON.parse(match[1]);
    const entity = nextData?.props?.pageProps?.state?.data?.entity;
    const artistPage = await fetchSpotifyArtistPage();
    const playCounts = collectPlayCounts(artistPage?.data);
    collectRenderedPlayCounts(artistPage?.html, playCounts);
    const tracks = (Array.isArray(entity?.trackList) ? entity.trackList : [])
      .map(track => {
        const uri = String(track?.uri || '');
        const id = uri.match(/^spotify:track:([A-Za-z0-9]{22})$/)?.[1] || '';
        return {
          id,
          uri,
          name: track?.title || '',
          duration_ms: Number(track?.duration) || 0,
          streams: getPlayCount(track) || playCounts[id] || 0,
          album: { images: Array.isArray(track?.album?.images) ? track.album.images : [] },
          external_urls: { spotify: id ? `https://open.spotify.com/track/${id}` : '' },
          artists: [{ id: '', name: track?.subtitle || 'Hasbi LH', uri: '' }],
        };
      })
      .filter(track => track.id && track.name);

    if (!tracks.length) throw new Error('Spotify Top Tracks list is empty');
    const tracksWithArtwork = await Promise.all(tracks.map(async track => {
      if (track.album.images.length) return track;
      const artworkUrl = await getOembedThumbnail(`https://open.spotify.com/track/${track.id}`);
      return artworkUrl
        ? { ...track, album: { images: [{ height: 640, width: 640, url: artworkUrl }] } }
        : track;
    }));
    const artistImage = await getOembedThumbnail(`https://open.spotify.com/artist/${ARTIST_ID}`);
    return json(request, {
      artistId: ARTIST_ID,
      source: 'spotify-artist-embed',
      artist: {
        id: ARTIST_ID,
        name: entity?.name || 'Hasbi LH',
        image: artistImage,
        external_url: `https://open.spotify.com/artist/${ARTIST_ID}`,
      },
      tracks: tracksWithArtwork,
    }, 200, { 'Cache-Control': 'public, max-age=21600' });
  } catch (error) {
    return json(request, { error: error.message || 'Failed to load Top Tracks.' }, 502);
  }
}

async function getOembedThumbnail(targetUrl) {
  try {
    const response = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(targetUrl)}`);
    const body = await response.json();
    return body.thumbnail_url || '';
  } catch (_) {
    return '';
  }
}

async function fetchSpotifyArtistPage() {
  try {
    const response = await fetch(`https://open.spotify.com/artist/${ARTIST_ID}`, {
      headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 HasbiLH-Portfolio' },
    });
    if (!response.ok) return null;
    const html = await response.text();
    const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
    return {
      data: match ? JSON.parse(match[1]) : null,
      html,
    };
  } catch (_) {
    return null;
  }
}

function collectRenderedPlayCounts(html, result = {}) {
  if (typeof html !== 'string' || !html) return result;

  const rowStarts = [...html.matchAll(/<div\b(?=[^>]*data-testid=["']track-row["'])(?=[^>]*aria-labelledby=["'][^"']*spotify:track:([A-Za-z0-9]{22})[^"']*["'])[^>]*>/gi)];
  rowStarts.forEach((match, index) => {
    const id = match[1];
    const start = match.index ?? 0;
    const nextStart = rowStarts[index + 1]?.index ?? html.length;
    const rowHtml = html.slice(start, nextStart);
    const countMatch = rowHtml.match(/data-encore-id=["']text["'][^>]*>\s*([0-9][0-9,.\s]*)\s*<\/span>/i);
    const count = Number(String(countMatch?.[1] || '').replace(/[^0-9]/g, ''));
    if (count > 0) result[id] = count;
  });

  return result;
}

function getPlayCount(track) {
  const value = track?.playcount ?? track?.playCount ?? track?.streams ?? track?.totalStreams;
  const count = Number(String(value ?? '').replace(/[^0-9]/g, ''));
  return Number.isFinite(count) && count > 0 ? count : 0;
}

function collectPlayCounts(value, result = {}, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 24) return result;
  if (Array.isArray(value)) {
    value.forEach(item => collectPlayCounts(item, result, depth + 1));
    return result;
  }
  const uri = String(value.uri || '');
  const id = String(value.id || '') || uri.match(/^spotify:track:([A-Za-z0-9]{22})$/)?.[1] || '';
  const count = getPlayCount(value);
  if (/^[A-Za-z0-9]{22}$/.test(id) && count) result[id] = count;
  Object.values(value).forEach(item => collectPlayCounts(item, result, depth + 1));
  return result;
}
