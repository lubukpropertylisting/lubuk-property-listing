/* =========================================================
   DATA — Supabase client, session/profile, shared property cache
   ========================================================= */
const SB = window.supabase.createClient(DT_CONFIG.SUPABASE_URL, DT_CONFIG.SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
const PROFILE_COLS = 'id, full_name, phone, ren_number, role, position, is_active, must_change_password';
/* team_profiles.position is added by the v2 SQL. If it is not there yet, read the profile without it so login still works. */
async function selectProfiles(cols, build) {
  let res = await build(SB.from('team_profiles').select(cols));
  if (res.error && /position/i.test(res.error.message || '')) res = await build(SB.from('team_profiles').select(cols.replace(/,\s*position/, '')));
  return res;
}
const PROP_PUBLIC_COLS = 'id,title,location,address,price,category,type,tenure,lot,beds,baths,carparks,size,built_year,furnishing,headline,description,status,photos,cover_index,status_changed_at,created_at,updated_at';
/* Members read through the properties_app view: is_mine for own stock, owner_name/owner_phone filled for Admin only. */
const PROP_COLS = PROP_PUBLIC_COLS + ',address_key,photo_paths,photo_hashes,is_mine,owner_name,owner_phone';

const Auth = {
  user: null, profile: null,
  get isAdmin() { return this.profile?.role === 'Admin'; },
  get name() { return this.profile?.full_name || this.user?.email || 'Agent'; },
  get roleLabel() { return this.isAdmin ? 'Admin / Senior Manager' : (this.profile?.position || this.profile?.role || 'Agent'); },
};

/* Simple pub/sub so pages re-render when shared data changes */
const Bus = {
  subs: new Set(),
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  emit(topic) { this.subs.forEach(fn => { try { fn(topic); } catch (e) { console.error(e); } }); },
};

function sbError(e, prefix = '') {
  const msg = e?.message || String(e);
  console.error(prefix, e);
  toast((prefix ? prefix + ': ' : '') + msg, 'err');
}
async function fnError(error) {
  let detail = error?.message || 'Edge Function error';
  try { if (error?.context && typeof error.context.json === 'function') { const b = await error.context.json(); detail = b.error || b.message || detail; } } catch (_) { }
  return detail;
}

/* ---------- Properties: one shared cache for Inventory, Inventory Listing and Dashboard ---------- */
const Props = {
  list: [], loaded: false, channel: null, publicMode: false,
  isRental: p => String(p.category || '').toLowerCase().includes('rent'),
  /* Sold listings drop off after 6 months, Rented after 3 months (same rule as the original) */
  isExpired(p) {
    const st = String(p.status || 'Available').toLowerCase(); const start = new Date(p.status_changed_at || p.created_at);
    if (isNaN(start)) return false; const cut = new Date(start);
    if (st === 'sold') cut.setMonth(cut.getMonth() + 6); else if (st === 'rented') cut.setMonth(cut.getMonth() + 3); else return false;
    return new Date() >= cut;
  },
  visible() { return this.list.filter(p => !this.isExpired(p)); },
  get(id) { return this.list.find(p => p.id === id); },
  ordered(p) { // cover photo first
    const ph = (p.photos || []).filter(Boolean); const ci = Math.min(Math.max(0, p.cover_index || 0), Math.max(0, ph.length - 1));
    return ph.length ? [ph[ci], ...ph.filter((_, i) => i !== ci)] : [];
  },
  async load({ publicMode = false } = {}) {
    this.publicMode = publicMode;
    const { data, error } = await SB.from(publicMode ? 'properties' : 'properties_app').select(publicMode ? PROP_PUBLIC_COLS : PROP_COLS).order('created_at', { ascending: false });
    if (error) { this.loaded = true; this.error = error; Bus.emit('properties'); return; }
    this.error = null; this.list = data || []; this.loaded = true; Bus.emit('properties');
  },
  subscribe() {
    if (this.channel) return;
    // The change feed carries only the property id; the row itself is re-read with the reader's own permissions.
    this.channel = SB.channel('dt-properties').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'property_changes' }, ({ new: ch }) => {
      if (ch.op === 'DELETE') this.removeLocal(ch.property_id); else this.refresh(ch.property_id);
    }).subscribe();
  },
  async refresh(id) {
    const q = this.publicMode ? SB.from('properties').select(PROP_PUBLIC_COLS) : SB.from('properties_app').select(PROP_COLS);
    const { data, error } = await q.eq('id', id).maybeSingle();
    if (error) { console.warn('refresh', error.message); return null; }
    if (data) this.upsertLocal(data); else this.removeLocal(id);
    return data;
  },
  upsertLocal(row) { const i = this.list.findIndex(p => p.id === row.id); if (i >= 0) this.list[i] = row; else this.list.unshift(row); Bus.emit('properties'); },
  removeLocal(id) { this.list = this.list.filter(p => p.id !== id); Bus.emit('properties'); },
};

/* ---------- Image duplicate detection (dHash, same approach as original) ---------- */
async function imageDHash(source) {
  let img;
  if (source instanceof Blob) img = await createImageBitmap(source);
  else { img = new Image(); img.crossOrigin = 'anonymous'; img.src = source; await new Promise((r, j) => { img.onload = r; img.onerror = j; }); }
  const c = document.createElement('canvas'); c.width = 9; c.height = 8;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 9, 8);
  const d = x.getImageData(0, 0, 9, 8).data; let bits = '';
  for (let y = 0; y < 8; y++) for (let xx = 0; xx < 8; xx++) {
    const a = (y * 9 + xx) * 4, b = (y * 9 + xx + 1) * 4;
    bits += (0.299 * d[a] + 0.587 * d[a + 1] + 0.114 * d[a + 2]) > (0.299 * d[b] + 0.587 * d[b + 1] + 0.114 * d[b + 2]) ? '1' : '0';
  }
  if (img.close) img.close();
  return bits;
}
const hashDistance = (a, b) => { if (!a || !b || a.length !== b.length) return 999; let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
function findVisualDuplicate(hashes, exceptId) {
  for (const p of Props.list) {
    if (p.id === exceptId) continue;
    let best = 999; for (const a of hashes) for (const b of (p.photo_hashes || [])) best = Math.min(best, hashDistance(a, b));
    if (best <= 7) return p;
  }
  return null;
}

/* ---------- Visitor analytics ---------- */
function visitorId() {
  let id = null; try { id = localStorage.getItem('lp_visitor_id'); } catch (e) { }
  if (!id) { id = crypto.randomUUID ? crypto.randomUUID() : 'v-' + Date.now() + '-' + Math.random().toString(36).slice(2); try { localStorage.setItem('lp_visitor_id', id); } catch (e) { } }
  return id;
}
function recordVisitorEvent(p, eventType, sharingAgent) {
  SB.from('listing_visitor_events').insert({ visitor_id: visitorId(), property_id: p.id, property: p.title || '', location: p.location || '', event_type: eventType, sharing_agent: sharingAgent || null })
    .then(({ error }) => { if (error) console.warn('visitor event', error.message); });
}
