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
    const tracks = (Array.isArray(entity?.trackList) ? entity.trackList : [])
      .map(track => {
        const uri = String(track?.uri || '');
        const id = uri.match(/^spotify:track:([A-Za-z0-9]{22})$/)?.[1] || '';
        return {
          id,
          uri,
          name: track?.title || '',
          duration_ms: Number(track?.duration) || 0,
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

