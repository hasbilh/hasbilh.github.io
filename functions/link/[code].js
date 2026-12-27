function getReleaseSlug(item) {
  return `${item?.title || ''}-${item?.artist || ''}`
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'release';
}

function getReleaseShortCode(item) {
  const input = getReleaseSlug(item);
  let hash = 5381;
  for (let i = 0; i < input.length; i++) hash = ((hash << 5) + hash) ^ input.charCodeAt(i);
  return (hash >>> 0).toString(36).padStart(6, '0').slice(0, 6);
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }[char]));
}

function getReleaseImage(release) {
  const image = String(release?.cover || '').trim();
  return /^https?:\/\//i.test(image) ? image : 'https://hasbilh.github.io/thumbnail.png';
}

export async function onRequestGet({ params, env, request, next }) {
  const code = String(params?.code || '').toLowerCase();
  let release = null;

  try {
    const result = await env.DB.prepare('SELECT payload FROM releases').all();
    release = (result.results || [])
      .map(row => JSON.parse(row.payload))
      .find(item => (item.code || getReleaseShortCode(item)).toLowerCase() === code);
  } catch (_) {
    release = null;
  }

  if (!release) {
    return new Response('Smartlink not found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=UTF-8' },
    });
  }

  const title = `${release.title || 'Release'} by ${release.artist || 'Hasbi LH'}`;
  const description = `Dengarkan ${release.title || 'rilisan ini'} di berbagai platform musik.`;
  const image = getReleaseImage(release);
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const safeImage = escapeHtml(image);

  // Keep the new /link/:code/ URL visible while rendering the existing page.
  // Fetch the static /link/ entry so the route does not recurse into
  // /link/:code. The page script resolves the code from the current path.
  const assetUrl = new URL('/link/', request.url);
  const assetRequest = new Request(assetUrl, request);
  const assetResponse = env?.ASSETS
    ? await env.ASSETS.fetch(assetRequest)
    : await next(assetRequest);
  if (assetResponse.ok) {
      let html = await assetResponse.text();
      const replaceMeta = (pattern, value) => {
        html = html.replace(pattern, `$1${value}$2`);
      };
      replaceMeta(/(<title>)[^<]*(<\/title>)/i, safeTitle);
      replaceMeta(/(<meta property="og:title" content=")[^"]*(")/i, safeTitle);
      replaceMeta(/(<meta property="og:description" content=")[^"]*(")/i, safeDescription);
      replaceMeta(/(<meta property="og:image" content=")[^"]*(")/i, safeImage);
      replaceMeta(/(<meta property="og:image:secure_url" content=")[^"]*(")/i, safeImage);
      replaceMeta(/(<meta name="twitter:title" content=")[^"]*(")/i, safeTitle);
      replaceMeta(/(<meta name="twitter:description" content=")[^"]*(")/i, safeDescription);
      replaceMeta(/(<meta name="twitter:image" content=")[^"]*(")/i, safeImage);
      return new Response(html, {
        headers: {
          'content-type': 'text/html; charset=UTF-8',
          'cache-control': 'public, max-age=300',
        },
      });
  }

  return new Response(`<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDescription}">
  <meta property="og:type" content="music.song">
  <meta property="og:site_name" content="Hasbi LH">
  <meta property="og:title" content="${safeTitle}">
  <meta property="og:description" content="${safeDescription}">
  <meta property="og:image" content="${safeImage}">
  <meta property="og:image:secure_url" content="${safeImage}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="640">
  <meta property="og:image:height" content="640">
  <meta property="og:url" content="https://hasbilh-github-io.pages.dev/link/${encodeURIComponent(code)}/">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${safeTitle}">
  <meta name="twitter:description" content="${safeDescription}">
  <meta name="twitter:image" content="${safeImage}">
</head>
<body><main><h1>${safeTitle}</h1><p>${safeDescription}</p></main></body>
</html>`, {
    headers: {
      'content-type': 'text/html; charset=UTF-8',
      'cache-control': 'public, max-age=300',
    },
  });
}
