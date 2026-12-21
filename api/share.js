// Vercel Function: link preview (WhatsApp / Facebook / Threads / Telegram) for a shared listing.
// "/?share=<listing id>&wa=…&by=…" and short links "/s/<code>" are routed here (see vercel.json; the app page is app.html so "/" is not a static file). It returns the normal app page,
// but with the preview tags filled in from that listing: cover photo, title, price and specs.
// Only public listing columns are read (same as a visitor), so the uploader's identity is never exposed.
const fs = require('fs');
const path = require('path');

const SUPABASE_URL = 'https://vwwqcwnxqkqjdcvikyrt.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Gv1erOnUpuqVCqZdKuGJWw_T3LzNHYa';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Za-z0-9]{6,12}$/;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => 'RM ' + Number(n || 0).toLocaleString('en-MY', { maximumFractionDigits: 0 });

let shell = null;
function page() {
  if (!shell) shell = fs.readFileSync(path.join(process.cwd(), 'app.html'), 'utf8');
  return shell;
}

async function listing(id) {
  const cols = 'id,title,location,price,category,type,beds,baths,size,headline,photos,cover_index,status';
  const r = await fetch(`${SUPABASE_URL}/rest/v1/properties?id=eq.${id}&select=${cols}`, {
    headers: { apikey: SUPABASE_KEY, Accept: 'application/json' },
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

// Short link code -> listing id + the SHARING agent's name and WhatsApp (never the listing owner).
async function resolveCode(code) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/dt_resolve_share`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_code: code }),
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

function render(html, meta) {
  const tags = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Property Management · Diamond Team">`,
    `<meta property="og:title" content="${esc(meta.title)}">`,
    `<meta property="og:description" content="${esc(meta.description)}">`,
    `<meta property="og:image" content="${esc(meta.image)}">`,
    `<meta property="og:url" content="${esc(meta.url)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(meta.title)}">`,
    `<meta name="twitter:description" content="${esc(meta.description)}">`,
    `<meta name="twitter:image" content="${esc(meta.image)}">`,
    `<meta name="description" content="${esc(meta.description)}">`,
  ].join('\n  ');
  if (meta.share) html = html.replace('</head>', `<script>window.__SHARE=${JSON.stringify(meta.share).replace(/</g, '\\u003c')};</script>\n</head>`);
  return html
    .replace(/\s*<meta (property="og:[^"]+"|name="description"|name="twitter:[^"]+")[^>]*>/g, '')
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(meta.pageTitle || meta.title)}</title>\n  ${tags}`);
}

module.exports = async (req, res) => {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const base = `https://${host}`;
  const query = req.query || {};
  const code = CODE.test(String(query.code || '')) ? String(query.code) : '';
  let id = String(query.share || '');
  let fullUrl = base + '/?' + new URLSearchParams(query).toString();
  let share = null;
  let html = page();
  if (code) {
    fullUrl = base + '/s/' + code;
    try {
      const s = await resolveCode(code);
      if (s) { share = { code, listing: s.listing_id || '', name: s.agent_name || '', phone: s.agent_phone || '', agentId: s.agent_id || '' }; id = s.listing_id || ''; }
    } catch (e) { console.error('short link', e); }
  }

  let meta = {
    title: 'Property Listings · Diamond Team',
    description: 'Browse curated properties for sale and rent by Diamond Team.',
    image: base + '/assets/logo-600.jpg',
    url: fullUrl,
    share,
  };
  try {
    const p = UUID.test(id) ? await listing(id) : null;
    if (p) {
      const photos = (p.photos || []).filter(Boolean);
      const cover = photos[Math.min(Math.max(0, p.cover_index || 0), Math.max(0, photos.length - 1))];
      const rent = String(p.category || '').toLowerCase().includes('rent');
      const specs = [
        money(p.price) + (rent ? ' / month' : ''),
        p.type,
        p.beds != null ? `${p.beds} Bedrooms` : null,
        p.baths != null ? `${p.baths} Bathrooms` : null,
        p.size ? `${Number(p.size).toLocaleString('en-MY')} sqft` : null,
        p.location,
      ].filter(Boolean).join(' · ');
      meta = {
        title: `${rent ? 'FOR RENT' : 'FOR SALE'}: ${p.title}`,
        pageTitle: `${p.title} · Diamond Team`,
        description: (p.headline ? `“${p.headline}” · ` : '') + specs,
        image: cover || meta.image,
        url: fullUrl,
        share,
      };
    }
  } catch (e) {
    console.error('share preview', e);
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(render(html, meta));
};
