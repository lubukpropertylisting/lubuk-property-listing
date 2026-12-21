/* =========================================================
   PROPERTY INVENTORY · PROPERTY INVENTORY LISTING · VISITOR VIEW
   ========================================================= */
const ShareCtx = (() => {
  // Short links (/s/<code>) are resolved on the server, which puts the sharing agent's details in window.__SHARE.
  const s = window.__SHARE;
  if (s && s.code) return { phone: waNum(s.phone || ''), name: s.name || '', agentId: s.agentId || '', listing: s.listing || '', code: s.code };
  const q = new URLSearchParams(location.search);
  return { phone: waNum(q.get('wa') || ''), name: q.get('by') || '', agentId: q.get('agent_id') || '', listing: q.get('share') || '', code: '' };
})();
/* Short share links: www.lubukpropertylisting.com/s/<code>. One code per (agent, listing); null listing = whole inventory.
   Codes are made on this device and saved in the background, so sharing stays inside the tap (needed by iOS).
   If the share_links table is not available, the full-length link is used as before. */
const ShortLinks = {
  map: null,
  async load() {
    if (!Auth.user) return;
    const { data, error } = await SB.from('share_links').select('code,listing_id').eq('agent_id', Auth.user.id).order('created_at');
    if (error) { console.warn('short links', error.message); this.map = null; return; }
    const m = {}; (data || []).forEach(r => { m[r.listing_id || ''] = r.code; }); this.map = m;
  },
  newCode() {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(8));
    return Array.from(b, x => a[x % a.length]).join('');
  },
  url(listingId) {
    if (!this.map || !Auth.user) return null;
    const k = listingId || '';
    if (!this.map[k]) {
      const code = this.newCode(); this.map[k] = code;
      SB.from('share_links').insert({ code, listing_id: listingId || null }).then(({ error }) => {
        if (error) { if (this.map && this.map[k] === code) delete this.map[k]; console.warn('short link', error.message); toast('Short link could not be saved. Please share again.', 'err'); }
      });
    }
    return location.origin + '/s/' + this.map[k];
  },
};
function sharingAgent() {
  if (Auth.profile) return { name: Auth.profile.full_name || '', phone: waNum(Auth.profile.phone || ''), id: Auth.profile.id, ren: Auth.profile.ren_number || '' };
  return { name: ShareCtx.name, phone: ShareCtx.phone, id: ShareCtx.agentId, ren: '' };
}
const BASE_URL = () => location.origin + '/';
const PROPERTY_TYPES = ['Apartment', 'Condominium', 'Service Residence', 'Flat', 'Terrace House', 'Townhouse', 'Cluster House', 'Semi-D', 'Bungalow', 'Shoplot', 'Land', 'Other'];

const Inv = {
  mode: 'buy', q: '', type: '', min: '', max: '', beds: '', sort: 'newest', page: 1, pageSize: 12, mine: false,

  /* ---------------- filtering ---------------- */
  filtered() {
    const q = this.q.trim().toLowerCase(); const min = this.min === '' ? null : num(this.min), max = this.max === '' ? null : num(this.max);
    let rows = Props.visible().filter(p => (this.mode === 'rent' ? Props.isRental(p) : !Props.isRental(p)));
    if (this.mine && Auth.user) rows = rows.filter(p => p.is_mine);
    rows = rows.filter(p => (!q || [p.title, p.location, p.address, p.type, p.description, p.headline].join(' ').toLowerCase().includes(q))
      && (!this.type || p.type === this.type) && (min === null || num(p.price) >= min) && (max === null || num(p.price) <= max)
      && (!this.beds || (this.beds === '5' ? num(p.beds) >= 5 : String(p.beds) === this.beds)));
    const s = this.sort;
    rows.sort((a, b) => s === 'price-asc' ? num(a.price) - num(b.price) : s === 'price-desc' ? num(b.price) - num(a.price)
      : s === 'size-desc' ? num(b.size) - num(a.size) : new Date(b.created_at) - new Date(a.created_at));
    return rows;
  },
  set(k, v) { this[k] = v; this.page = 1; this.renderResults(); },

  /* ---------------- page ---------------- */
  render(el) {
    const visitor = APP.visitor;
    el.innerHTML = `
      ${visitor ? '' : `<div class="page-actions">
        <div class="seg" role="tablist">${['buy', 'rent'].map(m => `<button class="${this.mode === m ? 'on' : ''}" onclick="Inv.setMode('${m}')">${m.toUpperCase()}</button>`).join('')}</div>
        <div class="spacer"></div>
        <button class="btn" onclick="Inv.shareInventoryLink()">${icon('link')} Share Inventory Link</button>
        <button class="btn gold" onclick="Inv.openForm()">${icon('plus')} Add Property Stock</button>
      </div>`}
      <div class="card" style="padding:14px;margin-bottom:16px">
        <div class="row wrap">
          ${visitor ? `<div class="seg">${['buy', 'rent'].map(m => `<button class="${this.mode === m ? 'on' : ''}" onclick="Inv.setMode('${m}')">${m.toUpperCase()}</button>`).join('')}</div>` : ''}
          <div class="search"><span>${icon('search')}</span><input class="input" placeholder="Search property name or location…" value="${esc(this.q)}" oninput="Inv.set('q',this.value)"></div>
        </div>
        <div class="inv-filters mt-2" style="margin-bottom:0">
          <select class="select" onchange="Inv.set('type',this.value)"><option value="">All property types</option>${PROPERTY_TYPES.map(t => `<option ${this.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <select class="select" onchange="Inv.set('beds',this.value)"><option value="">Any bedrooms</option>${['1', '2', '3', '4', '5'].map(b => `<option value="${b}" ${this.beds === b ? 'selected' : ''}>${b}${b === '5' ? '+' : ''} bed</option>`).join('')}</select>
          <input class="input" style="width:130px;height:36px" type="number" min="0" placeholder="Min RM" value="${esc(this.min)}" oninput="Inv.set('min',this.value)">
          <input class="input" style="width:130px;height:36px" type="number" min="0" placeholder="Max RM" value="${esc(this.max)}" oninput="Inv.set('max',this.value)">
          <select class="select" onchange="Inv.set('sort',this.value)">
            ${[['newest', 'Newest first'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['size-desc', 'Largest built-up']].map(([v, l]) => `<option value="${v}" ${this.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
          ${visitor ? '' : `<label class="check" style="margin-left:4px"><input type="checkbox" ${this.mine ? 'checked' : ''} onchange="Inv.set('mine',this.checked)"> My listings only</label>`}
        </div>
      </div>
      <div id="invResults"></div>`;
    this.renderResults();
  },
  setMode(m) { this.mode = m; this.page = 1; APP.rerender(); },
  renderResults() {
    const host = $('#invResults'); if (!host) return;
    if (!Props.loaded) { host.innerHTML = `<div class="empty">${icon('refresh')}<h3>Loading property stock…</h3></div>`; return; }
    if (Props.error) { host.innerHTML = `<div class="info-banner">${icon('alert')}<div><b>Property stock could not be loaded.</b><br>${esc(Props.error.message)}<br>Make sure the Supabase migration <span class="kbd">20261219_diamond_team_v2.sql</span> has been run.</div></div>`; return; }
    this.pageSize = this.bigScreen() ? (this._fitSize || 8) : 12;
    const rows = this.filtered(); const pages = Math.max(1, Math.ceil(rows.length / this.pageSize)); this.page = Math.min(this.page, pages);
    const first = (this.page - 1) * this.pageSize; const shown = rows.slice(first, first + this.pageSize);
    host.innerHTML = `<div class="row mt-0" style="margin-bottom:12px"><b>${rows.length}</b><span class="muted">${this.mode === 'rent' ? 'properties for rent' : 'properties for sale'}</span></div>
      ${shown.length ? `<div class="prop-grid">${shown.map(p => this.card(p)).join('')}</div>` : `<div class="card empty">${icon('home')}<h3>No matching ${this.mode === 'rent' ? 'rental' : 'sale'} listings</h3><p>${APP.visitor ? 'Try a different search.' : 'Add a property or change your search.'}</p></div>`}
      ${pages > 1 ? `<div class="row mt-3" style="justify-content:center">
        <button class="btn sm" ${this.page === 1 ? 'disabled' : ''} onclick="Inv.go(-1)">${icon('chevL', 'sm')} Previous</button>
        <span class="small muted">Page ${this.page} of ${pages}</span>
        <button class="btn sm" ${this.page === pages ? 'disabled' : ''} onclick="Inv.go(1)">Next ${icon('chevR', 'sm')}</button></div>` : ''}`;
    this.fitGrid(true);
  },
  /* Laptop & tablet: every card keeps the same size; as many columns as fit across the screen, 2 rows high,
     scaled so those 2 rows fit one screen. Listings per page = columns x 2 (e.g. 12 on a laptop, 8 on a tablet).
     Phones are not affected. */
  bigScreen() { return matchMedia('(min-width:700px) and (min-height:450px)').matches; },
  fitGrid(fromRender) {
    if (!this._fitBound) { this._fitBound = true; let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => this.fitGrid(), 150); }); document.fonts?.ready.then(() => this.fitGrid()); }
    const g = $('.prop-grid'); if (!g) return;
    const big = this.bigScreen(); g.classList.toggle('fit4', big); g.style.zoom = ''; g.style.gridTemplateColumns = '';
    if (!big) { if (this._fitSize && !fromRender) { this._fitSize = 0; this.renderResults(); } return; }
    if (matchMedia('(hover:none) and (pointer:coarse)').matches) {   // tablet: 4 across (2 when held upright), scaled to fill the width, 8 per page
      const n = innerWidth > innerHeight ? 4 : 2;
      g.style.gridTemplateColumns = `repeat(${n}, 325px)`; g.style.zoom = Math.min(1.25, $('#invResults').clientWidth / (n * 325 + (n - 1) * 18));
      if (this.pageSize !== 8) { this._fitSize = 8; if (!this._refit) { this._refit = true; this.renderResults(); this._refit = false; } }
      return;
    }
    const CW = 325, GAP = 18;                                        // laptop: design size of one card
    g.style.gridTemplateColumns = `repeat(${g.children.length}, ${CW}px)`; g.style.alignItems = 'start';
    const H = Math.max(0, ...[...g.children].map(c => c.offsetHeight)); g.style.alignItems = '';
    const availW = $('#invResults').clientWidth, availH = innerHeight - ($('.topbar')?.offsetHeight || 66) - 70;   // room for the 'N properties' line
    const z = Math.min(1.15, Math.max(0.45, availH / (2 * H + GAP)));
    const cols = Math.max(2, Math.min(10, Math.floor((availW / z + GAP) / (CW + GAP))));
    g.style.gridTemplateColumns = `repeat(${cols}, ${CW}px)`; g.style.zoom = z;
    const size = cols * 2;
    if (size !== this.pageSize) { this._fitSize = size; if (!this._refit) { this._refit = true; this.renderResults(); this._refit = false; } }
  },
  go(d) { this.page += d; this.renderResults(); $('#invResults')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },

  /* ---------------- card ---------------- */
  canManage(p) { return !!Auth.user && (p.is_mine || Auth.isAdmin); },
  isOwner(p) { return !!Auth.user && !!p.is_mine; },
  priceLabel(p) { return RM0(p.price) + (Props.isRental(p) ? '<small style="font-size:12px;font-weight:600"> /mo</small>' : ''); },
  psf(p) { return num(p.size) > 0 ? `RM ${fmt(num(p.price) / num(p.size), 2)} psf` : ''; },
  carousel(p, big = false) {
    const ph = Props.ordered(p);
    const imgs = ph.length ? ph.map((u, i) => `<img src="${esc(u)}" alt="${esc(p.title)} photo ${i + 1}" loading="${i ? 'lazy' : 'eager'}" draggable="false">`).join('')
      : `<div class="noimg">${icon('image')}</div>`;
    return `<div class="carousel" onscroll="Inv.onScroll(this)">${imgs}</div>
      ${ph.length > 1 ? `<button class="pc-nav l" onclick="event.stopPropagation();Inv.slide(this,-1)" aria-label="Previous photo">${icon('chevL')}</button>
      <button class="pc-nav r" onclick="event.stopPropagation();Inv.slide(this,1)" aria-label="Next photo">${icon('chevR')}</button>
      <div class="pc-dots">${ph.slice(0, 10).map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
      ${ph.length ? `<div class="pc-count">${ph.length} ${icon('image', 'sm')}</div>` : ''}`;
  },
  onScroll(el) {
    const i = Math.round(el.scrollLeft / el.clientWidth);
    $$('.pc-dots i', el.parentElement).forEach((d, k) => d.classList.toggle('on', k === i));
  },
  slide(btn, d) { const c = btn.parentElement.querySelector('.carousel'); c.scrollBy({ left: d * c.clientWidth, behavior: 'smooth' }); },
  statusBadge(p) {
    const s = p.status || 'Available'; if (s === 'Available') return '';
    const cls = { Booked: 'amber', Sold: 'red', Rented: 'blue' }[s] || '';
    return `<span class="badge ${cls} pc-status">${esc(s.toUpperCase())}</span>`;
  },
  /* Who appears on a listing:
     visitor -> the agent who shared the link; agent -> themselves (they are the one sharing);
     Admin / Senior Manager -> the original listing owner. */
  shownAgent(p) {
    if (APP.visitor) return { name: ShareCtx.name || 'Diamond Team', verified: true };
    if (Auth.isAdmin && p.owner_name) return { name: p.owner_name, verified: true };
    return { name: sharingAgent().name || 'Diamond Team Agent', verified: true };
  },
  card(p) {
    const ag = this.shownAgent(p); const manage = this.canManage(p); const rent = Props.isRental(p);
    const specs = [
      p.beds !== null && p.beds !== undefined && p.beds !== '' ? `<span title="Bedrooms">${icon('bed', 'sm')} ${esc(p.beds)}</span>` : '',
      p.baths !== null && p.baths !== undefined && p.baths !== '' ? `<span title="Bathrooms">${icon('bath', 'sm')} ${esc(p.baths)}</span>` : '',
      p.carparks ? `<span title="Car parks">${icon('car', 'sm')} ${esc(p.carparks)}</span>` : '',
      p.size ? `<span>${fmt(p.size, 0)} sqft</span>` : '',
    ].filter(Boolean).join('');
    const tail = [p.type, p.tenure].filter(Boolean).map(esc).join('<i class="sep"></i>');
    return `<article class="pcard" data-id="${p.id}">
      <div class="pc-media">
        ${this.carousel(p)}
        <div class="pc-top"><span class="avatar sm navy">${esc(initials(ag.name))}</span><span class="an">${esc(ag.name)}${ag.verified ? icon('verified') : ''}</span>
          <span class="tag pc-tag ${rent ? 'rent' : 'sale'}">${rent ? 'For Rent' : 'For Sale'}</span></div>
        ${this.statusBadge(p)}
      </div>
      <div class="pc-body" onclick="Inv.view('${p.id}')">
        ${p.headline ? `<div class="pc-quote"><span class="q">“</span>${esc(p.headline)}<span class="q">”</span></div>` : ''}
        <div class="pc-main">
          <div style="min-width:0"><div class="pc-title">${esc(p.title)}</div><div class="pc-loc">${esc(p.location)}</div></div>
          <div class="pc-price"><b>${this.priceLabel(p)}</b><span>${this.psf(p)}</span></div>
        </div>
        ${specs ? `<div class="pc-specs">${specs}</div>` : ''}${tail ? `<div class="pc-specs pc-tail">${tail}</div>` : ''}
        <div class="pc-meta">${p.built_year ? `Built: ${esc(p.built_year)} · ` : ''}${icon('clock', 'sm')} Listed on ${fmtDate(p.created_at)} (${ago(new Date(p.created_at).getTime())})</div>
      </div>
      <div class="pc-foot">
        <button class="icon-btn sm fb" title="Share to Facebook" onclick="Inv.share('${p.id}','facebook')">${BRAND_ICONS.facebook}</button>
        <button class="icon-btn sm th" title="Share to Threads" onclick="Inv.share('${p.id}','threads')">${BRAND_ICONS.threads}</button>
        <button class="icon-btn sm tt" title="Share to TikTok" onclick="Inv.share('${p.id}','tiktok')">${BRAND_ICONS.tiktok}</button>
        <button class="icon-btn sm" title="Download brochure PDF" onclick="Inv.brochure('${p.id}')">${icon('download', 'sm')}</button>
        ${APP.visitor ? `<button class="btn wa sm" onclick="Inv.contact('${p.id}')">${BRAND_ICONS.whatsapp} WhatsApp</button>`
        : `<button class="btn wa sm" onclick="Inv.share('${p.id}','whatsapp')">${BRAND_ICONS.whatsapp} WhatsApp</button>`}
      </div>
      ${manage ? `<div class="pc-owner">
        <button class="btn xs" onclick="Inv.openForm('${p.id}')">${icon('edit', 'sm')} Edit</button>
        <button class="btn xs" onclick="Inv.pickCover('${p.id}')">${icon('star', 'sm')} Cover</button>
        <button class="btn xs danger" onclick="Inv.remove('${p.id}')">${icon('trash', 'sm')} Delete</button>
      </div>` : ''}
    </article>`;
  },

  /* ---------------- detail ---------------- */
  view(id) {
    const p = Props.get(id); if (!p) return;
    if (APP.visitor) recordVisitorEvent(p, 'listing_view', ShareCtx.name); else ShortLinks.url(p.id);   // prepare the short link before a share button is tapped
    const ph = Props.ordered(p); const manage = this.canManage(p);
    const facts = [['Category', p.category], ['Property Type', p.type], ['Tenure', p.tenure], ['Lot Type', p.lot], ['Bedrooms', p.beds], ['Bathrooms', p.baths],
    ['Car Parks', p.carparks], ['Built-up', p.size ? fmt(p.size, 0) + ' sqft' : null], ['Price psf', num(p.size) > 0 ? 'RM ' + fmt(num(p.price) / num(p.size)) : null],
    ['Built Year', p.built_year], ['Furnishing', p.furnishing], ['Status', p.status || 'Available'], ['Full Address', p.address], ['Listed', fmtDate(p.created_at)]]
      .filter(([, v]) => v !== null && v !== undefined && v !== '');
    openModal({
      title: esc(p.title), size: 'wide',
      body: `<div class="detail-media pc-media" style="aspect-ratio:16/10">${this.carousel(p, true)}</div>
        ${ph.length > 1 ? `<div class="detail-thumbs">${ph.map((u, i) => `<img src="${esc(u)}" class="${i ? '' : 'on'}" onclick="Inv.jump(${i})" alt="">`).join('')}</div>` : ''}
        <div class="row wrap mt-3" style="justify-content:space-between;align-items:flex-start">
          <div><div class="pc-loc" style="font-size:13.5px">${icon('pin', 'sm')} ${esc(p.location)}</div>
          ${p.headline ? `<div class="pc-quote mt-1" style="border:0;padding:0"><span class="q">“</span>${esc(p.headline)}<span class="q">”</span></div>` : ''}</div>
          <div class="pc-price"><b style="font-size:22px">${this.priceLabel(p)}</b><span>${this.psf(p)}</span></div>
        </div>
        <div class="facts mt-3">${facts.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
        <h3 class="mt-3" style="margin-bottom:6px">Property Description</h3>
        <p style="white-space:pre-wrap;margin:0;color:var(--ink-2)">${esc(p.description || 'No additional description provided.')}</p>
        ${Auth.isAdmin && !APP.visitor ? `<div class="info-banner mt-2" style="margin-bottom:0">${icon('shield', 'sm')}<span>Original listing owner (visible to Admin only): <b>${esc(p.owner_name || '—')}</b>${p.owner_phone ? ` · <a href="https://wa.me/${waNum(p.owner_phone)}" target="_blank" rel="noopener">${esc(p.owner_phone)}</a>` : ''}</span></div>` : p.is_mine && !APP.visitor ? `<div class="small muted mt-2"><span class="badge gold">My listing</span></div>` : ''}
        <div class="divider"></div>
        <div class="share-row">
          <button class="share-btn fb" onclick="Inv.share('${p.id}','facebook')">${BRAND_ICONS.facebook} Facebook</button>
          <button class="share-btn th" onclick="Inv.share('${p.id}','threads')">${BRAND_ICONS.threads} Threads</button>
          <button class="share-btn tt" onclick="Inv.share('${p.id}','tiktok')">${BRAND_ICONS.tiktok} TikTok</button>
          <button class="share-btn wa" onclick="Inv.share('${p.id}','whatsapp')">${BRAND_ICONS.whatsapp} WhatsApp</button>
          <button class="share-btn pdf" onclick="Inv.brochure('${p.id}')">${icon('download')} Brochure PDF</button>
        </div>`,
      foot: `${manage ? `<button class="btn danger" onclick="Inv.remove('${p.id}')">${icon('trash')} Delete</button>
        <select class="select" style="width:auto" onchange="Inv.setStatus('${p.id}',this.value)">${['Available', 'Booked', 'Sold', 'Rented'].map(s => `<option ${((p.status || 'Available') === s) ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <button class="btn" onclick="Inv.openForm('${p.id}')">${icon('edit')} Edit</button>` : ''}
        <div class="spacer"></div>
        ${APP.visitor ? `<button class="btn wa" onclick="Inv.contact('${p.id}')">${BRAND_ICONS.whatsapp} Contact Agent</button>` : `<button class="btn wa" onclick="Inv.share('${p.id}','whatsapp')">${BRAND_ICONS.whatsapp} Share via WhatsApp</button>`}`,
    });
  },
  jump(i) {
    const c = $('#modal .carousel'); if (!c) return; c.scrollTo({ left: i * c.clientWidth, behavior: 'smooth' });
    $$('#modal .detail-thumbs img').forEach((t, k) => t.classList.toggle('on', k === i));
  },

  /* ---------------- contact & share ---------------- */
  contact(id) {
    const p = Props.get(id); if (!p) return; const ag = sharingAgent();
    if (!ag.phone) { toast('Agent WhatsApp number is not available on this link.', 'err'); return; }
    if (APP.visitor) recordVisitorEvent(p, 'whatsapp_click', ag.name);
    const msg = `Hi ${ag.name || 'Agent'}, I am interested in this property: ${p.title} - ${p.location}`;
    window.open('https://wa.me/' + ag.phone + '?text=' + encodeURIComponent(msg), '_blank');
  },
  shareData(p) {
    const ag = sharingAgent(); const url = new URL(BASE_URL());
    url.searchParams.set('share', p.id); if (ag.phone) url.searchParams.set('wa', ag.phone); if (ag.name) url.searchParams.set('by', ag.name); if (ag.id) url.searchParams.set('agent_id', ag.id);
    const short = APP.visitor ? (ShareCtx.code && ShareCtx.listing === p.id ? location.origin + '/s/' + ShareCtx.code : null) : ShortLinks.url(p.id);
    const link = short || url.toString();
    const text = `${p.title}\n${p.location}\nPRICE: RM ${Number(p.price).toLocaleString('en-MY')}${Props.isRental(p) ? ' / MONTH' : ''}\n${p.category || 'Subsale'} · ${p.type || ''} · ${p.beds ?? '—'} BEDROOMS · ${p.baths ?? '—'} BATHROOMS\nCONTACT: ${ag.name || 'Diamond Team Agent'}\nWHATSAPP: ${ag.phone ? '+' + ag.phone : 'Please contact via listing link'}\n${link}`;
    return { link, text, agent: ag };
  },
  async share(id, platform) {
    const p = Props.get(id); if (!p) return; const d = this.shareData(p); const enc = encodeURIComponent(d.text);
    if (!APP.visitor && ['facebook', 'tiktok', 'threads'].includes(platform)) Marketing.record(p, platform);
    if (platform === 'facebook') this.fbShare(d.link, d.text);
    else if (platform === 'threads') window.open('https://www.threads.net/intent/post?text=' + enc, '_blank');
    else if (platform === 'whatsapp') window.open('https://wa.me/?text=' + enc, '_blank');
    else if (platform === 'tiktok') {
      await copyText(d.text); window.open('https://www.tiktok.com/upload', '_blank');
      toast('Caption & link copied. Paste it in TikTok and upload the photos/video.', 'info');
    }
  },
  /* Facebook: on phones the Facebook app drops links opened through facebook.com/sharer, so use the
     phone's own share sheet (the link and its house-photo preview are attached). Facebook does not allow
     pre-filled captions, so the caption is copied for the agent to paste. Must run inside the tap. */
  fbShare(link, text) {
    const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
    if (text) copyText(text);
    if (mobile && navigator.share) {
      navigator.share({ url: link }).then(() => { }).catch(e => { if (e && e.name !== 'AbortError') window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link), '_blank'); });
      if (text) toast('Caption copied. Choose Facebook, then long-press the text box and tap Paste.', 'info');
      return;
    }
    window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link), '_blank');
    if (text) toast('Caption copied. Paste it into your Facebook post.', 'info');
  },
  async shareInventoryLink() {
    const ag = sharingAgent(); const url = new URL(BASE_URL());
    if (ag.phone) url.searchParams.set('wa', ag.phone); else { toast('Add your WhatsApp number to your team profile first.', 'err'); return; }
    if (ag.name) url.searchParams.set('by', ag.name); if (ag.id) url.searchParams.set('agent_id', ag.id);
    const link = (APP.visitor ? null : ShortLinks.url(null)) || url.toString(); const text = `Lihat senarai hartanah terkini oleh ${ag.name || 'Diamond Team'}:\n${link}`; this._invShare = { link, text };
    openModal({
      title: 'Share Inventory Link',
      body: `<p class="muted" style="margin-top:0">Visitors who open this link can browse and search all Property Inventory listings (no login). Enquiries go to <b>your</b> WhatsApp.</p>
        <div class="input-group"><input readonly value="${esc(link)}" id="invLink"><button class="btn ghost" onclick="copyText($('#invLink').value).then(()=>toast('Link copied'))">${icon('copy')} Copy</button></div>
        <div class="share-row mt-3">
          <button class="share-btn wa" onclick="window.open('https://wa.me/?text=${encodeURIComponent(text).replace(/'/g, '%27')}','_blank')">${BRAND_ICONS.whatsapp} WhatsApp</button>
          <button class="share-btn fb" onclick="Inv.fbShare(Inv._invShare.link, Inv._invShare.text)">${BRAND_ICONS.facebook} Facebook</button>
          <button class="share-btn th" onclick="window.open('https://www.threads.net/intent/post?text=${encodeURIComponent(text).replace(/'/g, '%27')}','_blank')">${BRAND_ICONS.threads} Threads</button>
          ${navigator.share ? `<button class="share-btn pdf" onclick="navigator.share({title:'Property Listings',text:${esc(JSON.stringify(text))}}).catch(()=>{})">${icon('share')} More…</button>` : ''}
        </div>`,
    });
  },

  /* ---------------- brochure PDF (1 page A4) ---------------- */
  brochure(id) {
    const p = Props.get(id); if (!p) return; const ag = sharingAgent();
    if (!ag.phone) { toast('Your WhatsApp number is missing from your team profile.', 'err'); return; }
    const ph = Props.ordered(p); const img = (u, h) => `<div style="height:${h}px;border-radius:8px;overflow:hidden;background:#eee"><img crossorigin="anonymous" src="${esc(u)}" style="width:100%;height:100%;object-fit:cover"></div>`;
    const facts = [['Category', p.category], ['Property Type', p.type], ['Tenure', p.tenure], ['Lot Type', p.lot], ['Bedrooms', p.beds], ['Bathrooms', p.baths], ['Car Parks', p.carparks], ['Built-up', p.size ? fmt(p.size, 0) + ' sqft' : null], ['Built Year', p.built_year], ['Furnishing', p.furnishing]]
      .filter(([, v]) => v !== null && v !== undefined && v !== '').slice(0, 8);
    const desc = String(p.description || 'Contact us for more details.'); const shortDesc = desc.length > 700 ? desc.slice(0, 700) + '…' : desc;
    const html = `<div style="width:794px;height:1123px;font-family:Inter,Arial,sans-serif;color:#1B2033;background:#fff;box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column">
      <div style="background:linear-gradient(120deg,#18214F,#2C3E91);color:#fff;padding:26px 40px 22px;border-bottom:6px solid #C9A24B;display:flex;gap:20px;align-items:flex-end">
        <div style="flex:1"><div style="font-family:Montserrat,Arial;font-size:10.5px;letter-spacing:.22em;color:#E3C27A;font-weight:700">PROPERTY MANAGEMENT · BY DIAMOND TEAM</div>
          <div style="font-family:Montserrat,Arial;font-size:25px;font-weight:700;margin-top:10px;line-height:1.15">${esc(p.title)}</div>
          <div style="font-size:13px;color:#dfe4f5;margin-top:4px">${esc(p.location)}</div>
          ${p.headline ? `<div style="font-size:12.5px;color:#E3C27A;margin-top:6px;font-style:italic">“${esc(p.headline)}”</div>` : ''}</div>
        <div style="text-align:right"><div style="font-size:10px;letter-spacing:.14em;color:#dfe4f5">${Props.isRental(p) ? 'MONTHLY RENTAL' : 'ASKING PRICE'}</div>
          <div style="font-family:Montserrat,Arial;font-size:28px;font-weight:700;color:#E3C27A;white-space:nowrap">${RM0(p.price)}</div>
          ${num(p.size) > 0 ? `<div style="font-size:11px;color:#dfe4f5">RM ${fmt(num(p.price) / num(p.size))} psf</div>` : ''}</div>
      </div>
      <div style="padding:18px 40px 0;display:grid;grid-template-columns:2fr 1fr;gap:10px">
        ${ph[0] ? img(ph[0], 330) : '<div style="height:330px;background:#eee;border-radius:8px"></div>'}
        <div style="display:grid;gap:10px">${[ph[1], ph[2]].map(u => u ? img(u, 160) : '<div style="height:160px;background:#f3f1ec;border-radius:8px"></div>').join('')}</div>
      </div>
      ${ph.length > 3 ? `<div style="padding:10px 40px 0;display:grid;grid-template-columns:repeat(4,1fr);gap:10px">${ph.slice(3, 7).map(u => img(u, 92)).join('')}</div>` : ''}
      <div style="padding:16px 40px 0;display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${facts.map(([k, v]) => `<div style="background:#F5F3EE;border-radius:8px;padding:9px 11px"><div style="font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:#6E7387;font-weight:700">${esc(k)}</div><div style="font-size:13.5px;font-weight:700;color:#18214F;margin-top:2px">${esc(v)}</div></div>`).join('')}
      </div>
      <div style="padding:16px 40px 0;flex:1;overflow:hidden"><div style="font-family:Montserrat,Arial;font-weight:700;font-size:14px;color:#18214F;margin-bottom:6px">Property Details</div>
        <div style="font-size:11.5px;line-height:1.6;white-space:pre-wrap;color:#3D4459">${esc(shortDesc)}</div></div>
      <div style="margin:14px 40px 0;background:#18214F;color:#fff;border-radius:10px;padding:16px 20px;display:flex;align-items:center;gap:16px">
        <div style="width:46px;height:46px;border-radius:50%;background:#C9A24B;color:#18214F;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:16px">${esc(initials(ag.name))}</div>
        <div style="flex:1"><div style="font-size:9.5px;letter-spacing:.16em;color:#E3C27A;font-weight:700">CONTACT YOUR PROPERTY AGENT</div>
          <div style="font-size:17px;font-weight:700;margin-top:2px">${esc(ag.name || 'Diamond Team Agent')}${ag.ren ? ` <span style="font-size:11px;color:#c9cfe6;font-weight:500">· ${esc(ag.ren)}</span>` : ''}</div>
          <div style="font-size:12.5px;color:#dfe4f5">WhatsApp: +${esc(ag.phone)} · wa.me/${esc(ag.phone)}</div></div>
        <div style="background:#25D366;color:#fff;border-radius:8px;padding:9px 14px;font-weight:700;font-size:12px">WhatsApp This Agent</div>
      </div>
      <div style="padding:12px 40px 18px;font-size:9.5px;color:#8a8f9f;display:flex;justify-content:space-between"><span>Property information is provided by the listing agent and is subject to confirmation.</span><span>Generated ${fmtDDMMYY(todayISO())}</span></div>
    </div>`;
    PDF.make(html, `${p.title}-Brochure`);
  },

  /* ---------------- owner actions ---------------- */
  async setStatus(id, status) {
    const p = Props.get(id); if (!p || !this.canManage(p)) return;
    const { error } = await SB.from('properties').update({ status, status_changed_at: new Date().toISOString() }).eq('id', id);
    if (error) return sbError(error, 'Could not update status');
    await Props.refresh(id); toast('Status updated to ' + status);
  },
  async remove(id) {
    const p = Props.get(id); if (!p) return;
    if (!this.canManage(p)) { toast('Only the listing owner or Admin can delete this stock.', 'err'); return; }
    const who = this.isOwner(p) ? 'your listing' : `${p.owner_name || 'another agent'}'s listing`;
    if (!await confirmBox(`Delete ${esc(who)} <b>${esc(p.title)}</b>? Photos will be removed too. This cannot be undone.`)) return;
    const { error } = await SB.from('properties').delete().eq('id', id);
    if (error) return sbError(error, 'Delete failed');
    if (p.photo_paths?.length) SB.storage.from(DT_CONFIG.PHOTO_BUCKET).remove(p.photo_paths).then(({ error }) => error && console.warn(error));
    Props.removeLocal(id); closeModal(); toast('Listing deleted');
  },
  pickCover(id) {
    const p = Props.get(id); if (!p || !this.canManage(p)) return; const ph = p.photos || [];
    if (!ph.length) { toast('This listing has no photos yet.', 'err'); return; }
    openModal({
      title: 'Choose Cover Photo', size: 'wide',
      body: `<p class="muted" style="margin-top:0">Tap a photo to make it the cover shown first on the listing card and brochure.</p>
        <div class="photo-grid">${ph.map((u, i) => `<div class="photo-tile ${i === (p.cover_index || 0) ? 'cover' : ''}" style="cursor:pointer" onclick="Inv.setCover('${id}',${i})">
          <img src="${esc(u)}" alt="">${i === (p.cover_index || 0) ? '<span class="cv">COVER</span>' : ''}</div>`).join('')}</div>`,
    });
  },
  async setCover(id, i) {
    const { error } = await SB.from('properties').update({ cover_index: i }).eq('id', id);
    if (error) return sbError(error, 'Could not set cover');
    await Props.refresh(id); closeModal(); toast('Cover photo updated');
  },

  /* ---------------- add / edit form ---------------- */
  draft: null,
  openForm(id) {
    const p = id ? Props.get(id) : null;
    if (p && !this.canManage(p)) return;
    this.draft = {
      id: p?.id || (crypto.randomUUID ? crypto.randomUUID() : uid()), editing: !!p,
      photos: p ? (p.photos || []).map((u, i) => ({ kind: 'url', url: u, path: p.photo_paths?.[i] || null, hash: p.photo_hashes?.[i] || null })) : [],
      cover: p?.cover_index || 0, removed: [],
    };
    const v = (k, d = '') => esc(p?.[k] ?? d);
    const sel = (name, opts, cur) => `<select class="select" name="${name}">${opts.map(o => `<option ${String(cur ?? '') === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    openModal({
      title: p ? 'Edit Property Stock' : 'Add Property Stock', size: 'wide',
      body: `<form id="propForm" class="form-grid" onsubmit="event.preventDefault();Inv.save()">
        <div class="field"><label>Listing Category *</label>${sel('category', ['Subsale', 'Rental'], p?.category || (this.mode === 'rent' ? 'Rental' : 'Subsale'))}<span class="hint">Subsale = BUY tab · Rental = RENT tab</span></div>
        <div class="field"><label>Status</label>${sel('status', ['Available', 'Booked', 'Sold', 'Rented'], p?.status || 'Available')}</div>
        <div class="field full"><label>Property Title / Name *</label><input class="input" name="title" required value="${v('title')}" placeholder="e.g. Tropez Residences"></div>
        <div class="field"><label>Location / Area *</label><input class="input" name="location" required value="${v('location')}" placeholder="e.g. Danga Bay, Johor Bahru, Johor"></div>
        <div class="field"><label>Full Property Address / Unit *</label><input class="input" name="address" required value="${v('address')}" placeholder="Street, taman, block and unit"><span class="hint">Used to block duplicate listings.</span></div>
        <div class="field"><label>Price (RM) *</label><input class="input" name="price" type="number" min="1" step="1" required value="${v('price')}"><span class="hint">Selling price, or monthly rent for Rental.</span></div>
        <div class="field"><label>Built-up (sqft)</label><input class="input" name="size" type="number" min="0" value="${v('size')}"></div>
        <div class="field"><label>Property Type</label>${sel('type', PROPERTY_TYPES, p?.type || 'Condominium')}</div>
        <div class="field"><label>Tenure</label>${sel('tenure', ['Freehold', 'Leasehold'], p?.tenure)}</div>
        <div class="field"><label>Lot Type</label>${sel('lot', ['Non-Bumi Lot', 'Bumi Lot', 'International Lot', 'Not specified'], p?.lot)}</div>
        <div class="field"><label>Furnishing</label>${sel('furnishing', ['Unfurnished', 'Partially Furnished', 'Fully Furnished'], p?.furnishing)}</div>
        <div class="field"><label>Bedrooms</label><input class="input" name="beds" type="number" min="0" value="${v('beds', 3)}"></div>
        <div class="field"><label>Bathrooms</label><input class="input" name="baths" type="number" min="0" value="${v('baths', 2)}"></div>
        <div class="field"><label>Car Parks</label><input class="input" name="carparks" type="number" min="0" value="${v('carparks', 1)}"></div>
        <div class="field"><label>Built Year</label><input class="input" name="built_year" type="number" min="1900" max="2100" value="${v('built_year')}"></div>
        <div class="field full"><label>Headline (shown on card)</label><input class="input" name="headline" maxlength="90" value="${v('headline')}" placeholder="e.g. Tropez residences below bank value for sale"></div>
        <div class="field full"><label>Property Description</label><textarea class="textarea" name="description" rows="4" placeholder="Property highlights and details">${v('description')}</textarea></div>
        <div class="field full"><label>Property Photos (${DT_CONFIG.LIMITS.minPhotos}–${DT_CONFIG.LIMITS.maxPhotos} images) *</label>
          <div id="photoMgr"></div><span class="hint">Tap <b>Set cover</b> on any photo to choose the cover. Photos are compressed automatically before upload.</span></div>
        <p id="formMsg" class="full small" style="color:var(--red);margin:0"></p>
      </form>`,
      foot: `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" id="propSave" onclick="Inv.save()">${icon('check')} ${p ? 'Save Changes' : 'Save Property'}</button>`,
    });
    this.renderPhotos();
  },
  renderPhotos() {
    const d = this.draft; const host = $('#photoMgr'); if (!host) return;
    host.innerHTML = `<div class="photo-grid">${d.photos.map((ph, i) => `<div class="photo-tile ${i === d.cover ? 'cover' : ''}">
        <img src="${esc(ph.kind === 'url' ? ph.url : ph.preview)}" alt="">${i === d.cover ? '<span class="cv">COVER</span>' : ''}
        <div class="pt-act"><button type="button" class="${i === d.cover ? 'on' : ''}" onclick="Inv.draftCover(${i})">${i === d.cover ? '✓ Cover' : 'Set cover'}</button>
        <button type="button" onclick="Inv.draftRemove(${i})">✕</button></div></div>`).join('')}
      ${d.photos.length < DT_CONFIG.LIMITS.maxPhotos ? `<label class="photo-add">${icon('upload')}<span>Add photos</span><span class="xs">${d.photos.length}/${DT_CONFIG.LIMITS.maxPhotos}</span>
        <input type="file" accept="image/*" multiple hidden onchange="Inv.addFiles(this.files);this.value=''"></label>` : ''}</div>`;
  },
  async addFiles(files) {
    const d = this.draft; const room = DT_CONFIG.LIMITS.maxPhotos - d.photos.length;
    const list = [...files].slice(0, room); if (files.length > room) toast(`Only ${DT_CONFIG.LIMITS.maxPhotos} photos allowed per listing.`, 'err');
    for (const f of list) {
      try {
        const dataURL = await compressImage(f, 1600, 0.82); const blob = await (await fetch(dataURL)).blob();
        d.photos.push({ kind: 'file', blob, preview: dataURL, hash: await imageDHash(blob) });
      } catch (e) { toast('Could not read ' + f.name, 'err'); }
    }
    this.renderPhotos();
  },
  draftCover(i) { this.draft.cover = i; this.renderPhotos(); },
  draftRemove(i) {
    const d = this.draft; const [ph] = d.photos.splice(i, 1); if (ph.kind === 'url' && ph.path) d.removed.push(ph.path);
    if (d.cover === i) d.cover = 0; else if (d.cover > i) d.cover--; this.renderPhotos();
  },
  async save() {
    const form = $('#propForm'); const msg = $('#formMsg'); const btn = $('#propSave'); if (!form) return;
    if (!form.reportValidity()) return;
    const d = this.draft; const L = DT_CONFIG.LIMITS; const f = Object.fromEntries(new FormData(form).entries());
    msg.textContent = '';
    if (d.photos.length < L.minPhotos || d.photos.length > L.maxPhotos) { msg.textContent = `Please upload between ${L.minPhotos} and ${L.maxPhotos} photos.`; return; }
    ['title', 'location', 'address'].forEach(k => f[k] = String(f[k] || '').trim().toUpperCase());
    const key = f.address.toLowerCase().replace(/\s+/g, ' ');
    if (Props.list.some(p => p.address_key === key && p.id !== d.id)) { msg.textContent = 'DUPLICATE PROPERTY: THIS ADDRESS / UNIT IS ALREADY REGISTERED.'; return; }
    if (!d.editing) {
      const all = Props.list, cat = f.category; const n = all.filter(p => (p.category || 'Subsale') === cat).length;
      if (all.length >= L.total || (cat === 'Subsale' && n >= L.subsale) || (cat === 'Rental' && n >= L.rental)) { msg.textContent = `CAPACITY REACHED: ${L.total.toLocaleString()} TOTAL, ${L.subsale} SUBSALE, ${L.rental} RENTAL.`; return; }
    }
    const newHashes = d.photos.filter(x => x.kind === 'file').map(x => x.hash).filter(Boolean);
    const dup = newHashes.length ? findVisualDuplicate(newHashes, d.id) : null;
    if (dup) { msg.textContent = `POSSIBLE DUPLICATE PHOTO MATCH: ${dup.title} — ${dup.location}. PLEASE VERIFY BEFORE ADDING.`; return; }
    btn.disabled = true; btn.textContent = 'Uploading photos…';
    try {
      const urls = [], paths = [], hashes = [];
      for (let i = 0; i < d.photos.length; i++) {
        const ph = d.photos[i];
        if (ph.kind === 'url') { urls.push(ph.url); paths.push(ph.path); hashes.push(ph.hash); continue; }
        const path = `${d.id}/${Date.now()}-${i}.jpg`; // no owner id in public photo URLs
        const { error } = await SB.storage.from(DT_CONFIG.PHOTO_BUCKET).upload(path, ph.blob, { contentType: 'image/jpeg', upsert: false });
        if (error) throw new Error('Photo upload failed: ' + error.message);
        urls.push(SB.storage.from(DT_CONFIG.PHOTO_BUCKET).getPublicUrl(path).data.publicUrl); paths.push(path); hashes.push(ph.hash);
        btn.textContent = `Uploading ${i + 1}/${d.photos.length}…`;
      }
      const intOrNull = v => v === '' || v === undefined ? null : parseInt(v, 10);
      const row = {
        title: f.title, location: f.location, address: f.address, address_key: key, price: num(f.price), category: f.category,
        type: f.type, tenure: f.tenure, lot: f.lot, furnishing: f.furnishing, beds: intOrNull(f.beds), baths: intOrNull(f.baths), carparks: intOrNull(f.carparks),
        size: f.size === '' ? null : num(f.size), built_year: intOrNull(f.built_year), headline: f.headline.trim() || null, description: f.description.trim() || null,
        status: f.status, photos: urls, photo_paths: paths, photo_hashes: hashes, cover_index: Math.min(d.cover, urls.length - 1),
      };
      const old = d.editing ? Props.get(d.id) : null;
      if (old && old.status !== row.status) row.status_changed_at = new Date().toISOString();
      btn.textContent = 'Saving…';
      let res;
      // Owner (user id, name, phone) is set by the database from the signed-in account.
      if (d.editing) res = await SB.from('properties').update(row).eq('id', d.id);
      else res = await SB.from('properties').insert({ ...row, id: d.id });
      if (res.error) throw res.error;
      res.data = await Props.refresh(d.id);
      if (d.removed.length) SB.storage.from(DT_CONFIG.PHOTO_BUCKET).remove(d.removed.filter(Boolean)).then(() => { });
      closeModal(); toast(d.editing ? 'Listing updated' : 'Property saved to team inventory');
    } catch (e) {
      msg.textContent = e.message || String(e); btn.disabled = false; btn.innerHTML = icon('check') + ' Save';
    }
  },
};

/* ---------------- Property Inventory Listing (table, live-linked) ---------------- */
const PIL = {
  mode: 'buy', loc: '', type: '', min: '', max: '', sort: 'location-asc',
  rows() {
    const n = v => String(v ?? '').trim().toLowerCase(); const min = this.min === '' ? null : num(this.min), max = this.max === '' ? null : num(this.max);
    const all = Props.visible().filter(p => this.mode === 'rent' ? Props.isRental(p) : !Props.isRental(p));
    const rows = all.filter(p => (!this.loc || n([p.location, p.address].join(' ')).includes(n(this.loc))) && (!this.type || n(p.type) === n(this.type))
      && (min === null || num(p.price) >= min) && (max === null || num(p.price) <= max));
    const s = this.sort;
    rows.sort((a, b) => s === 'price-asc' ? num(a.price) - num(b.price) : s === 'price-desc' ? num(b.price) - num(a.price)
      : s === 'type-asc' ? n(a.type).localeCompare(n(b.type)) : n(a.location || a.address).localeCompare(n(b.location || b.address)));
    return { rows, types: [...new Set(all.map(p => p.type || 'Other'))].sort() };
  },
  set(k, v) { this[k] = v; this.renderTable(); },
  reset() { Object.assign(this, { loc: '', type: '', min: '', max: '', sort: 'location-asc' }); APP.rerender(); },
  render(el) {
    el.innerHTML = `<div class="info-banner">${icon('refresh')}<div>Live stock report linked to <b>Property Inventory</b>. Any listing added, edited, deleted or marked sold appears here immediately.</div></div>
      <div class="card" style="padding:16px;margin-bottom:16px">
        <div class="row wrap" style="margin-bottom:12px">
          <div class="seg">${['buy', 'rent'].map(m => `<button class="${this.mode === m ? 'on' : ''}" onclick="PIL.mode='${m}';PIL.type='';APP.rerender()">${m.toUpperCase()}</button>`).join('')}</div>
          <span class="badge gold">${this.mode === 'buy' ? 'BUY · SUBSALE / LAND' : 'RENT · RENTAL'}</span>
          <div class="spacer"></div>
          <button class="btn sm" onclick="PIL.pdf()">${icon('download', 'sm')} Download PDF</button>
          <button class="btn sm primary" onclick="PIL.excel()">${icon('sheet', 'sm')} Download Excel</button>
        </div>
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">
          <div class="field"><label>Location</label><input class="input" value="${esc(this.loc)}" placeholder="Search location" oninput="PIL.set('loc',this.value)"></div>
          <div class="field"><label>Property Type</label><select class="select" id="pilType" onchange="PIL.set('type',this.value)"></select></div>
          <div class="field"><label>Minimum Price (RM)</label><input class="input" type="number" min="0" placeholder="Any" value="${esc(this.min)}" oninput="PIL.set('min',this.value)"></div>
          <div class="field"><label>Maximum Price (RM)</label><input class="input" type="number" min="0" placeholder="Any" value="${esc(this.max)}" oninput="PIL.set('max',this.value)"></div>
          <div class="field"><label>Sort By</label><select class="select" onchange="PIL.set('sort',this.value)">${[['location-asc', 'Location: A–Z'], ['type-asc', 'Property Type: A–Z'], ['price-asc', 'Price: Low to High'], ['price-desc', 'Price: High to Low']].map(([v, l]) => `<option value="${v}" ${this.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="field"><label>&nbsp;</label><button class="btn" onclick="PIL.reset()">Reset Filters</button></div>
        </div>
      </div>
      <div class="card" id="pilTable"></div>`;
    this.renderTable();
  },
  renderTable() {
    const host = $('#pilTable'); if (!host) return; const { rows, types } = this.rows();
    const ts = $('#pilType'); if (ts) ts.innerHTML = `<option value="">All property types</option>` + types.map(t => `<option ${t === this.type ? 'selected' : ''}>${esc(t)}</option>`).join('');
    if (!Props.loaded) { host.innerHTML = '<div class="empty">Loading property stock…</div>'; return; }
    host.innerHTML = `<div class="card-h"><h3>${rows.length} ${rows.length === 1 ? 'listing' : 'listings'}</h3><span class="small muted">Updated live</span></div>
      ${rows.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th></th><th>Listing</th><th>Location</th><th>Type</th><th class="num">Size</th><th class="num">Room</th><th class="num">Bathroom</th><th class="num">Price</th><th>Status</th>${Auth.isAdmin ? '<th>Listing Owner</th>' : ''}</tr></thead><tbody>
      ${rows.map(p => `<tr style="cursor:pointer" onclick="Inv.view('${p.id}')"><td>${Props.ordered(p)[0] ? `<img class="thumb" src="${esc(Props.ordered(p)[0])}" alt="" loading="lazy">` : '<div class="thumb"></div>'}</td>
        <td><b>${esc(p.title)}</b></td><td>${esc(p.location || p.address)}</td><td>${esc(p.type || '—')}</td><td class="num">${p.size ? fmt(p.size, 0) : '—'}</td>
        <td class="num">${esc(p.beds ?? '—')}</td><td class="num">${esc(p.baths ?? '—')}</td><td class="num"><b>${RM0(p.price)}</b></td>
        <td><span class="badge ${({ Available: 'green', Booked: 'amber', Sold: 'red', Rented: 'blue' })[p.status || 'Available']}">${esc(p.status || 'Available')}</span></td>${Auth.isAdmin ? `<td class="small">${esc(p.owner_name || '—')}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">No stock matches the selected filters.</div>'}`;
  },
  exportRows() { return this.rows().rows.map(p => [p.title || 'Property Listing', p.location || p.address || '', p.type || '', p.size ?? '—', p.beds ?? '—', p.baths ?? '—', RM0(p.price)]); },
  headers: ['Listing', 'Location', 'Type', 'Size', 'Room', 'Bathroom', 'Price'],
  label() { return this.mode === 'rent' ? 'RENT · RENTAL' : 'BUY · SUBSALE / LAND'; },
  pdf() {
    const data = this.exportRows();
    PDF.make(PDF.sheet({ title: 'Property Inventory Listing', subtitle: `${this.label()} · ${data.length} listing(s)`, body: PDF.grid(this.headers, data), footnote: 'Internal team stock report.', minH: false }),
      `Property-Inventory-${this.mode.toUpperCase()}-${todayISO()}`, { mode: 'pages' });
  },
  excel() { downloadXLS(`Property-Inventory-${this.mode.toUpperCase()}-${todayISO()}`, `PROPERTY INVENTORY LISTING · ${this.label()}`, this.headers, this.exportRows()); },
};
