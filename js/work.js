/* =========================================================
   MARKETING TRACKER · REMINDER · TEAM DIARY · MY NOTEPAD · SUBSALE REPORT · MY CLIENT
   ========================================================= */
const PLATFORMS = { facebook: { label: 'Facebook', color: '#1877F2' }, tiktok: { label: 'TikTok', color: '#111' }, threads: { label: 'Threads', color: '#6B7280' } };
const loadingBox = (t = 'Loading…') => `<div class="empty">${icon('refresh')}<h3>${t}</h3></div>`;
const errorBox = (e, hint = '') => `<div class="info-banner">${icon('alert')}<div><b>Could not load data.</b><br>${esc(e?.message || e)}${hint ? '<br>' + hint : ''}</div></div>`;

/* ======================= MARKETING TRACKER ======================= */
const Marketing = {
  rows: [], events: [], f: { agent: '', platform: '', from: '', to: '', q: '' },
  async record(p, platform) {
    if (!Auth.user) return;
    const { error } = await SB.from('marketing_tracker_activities').insert({
      user_id: Auth.user.id, agent: Auth.profile.full_name || 'Diamond Team Agent', platform,
      property_id: String(p.id || ''), property_title: p.title || 'Untitled Listing', location: p.location || '', shared_at: new Date().toISOString(),
    });
    if (error) console.error('Marketing activity could not be saved:', error.message); else { Bus.emit('marketing'); }
  },
  async load() {
    let q = SB.from('marketing_tracker_activities').select('id,user_id,agent,platform,property_id,property_title,location,shared_at').order('shared_at', { ascending: false }).limit(5000);
    if (!Auth.isAdmin) q = q.eq('user_id', Auth.user.id);
    const { data, error } = await q; if (error) throw error;
    this.rows = (data || []).filter(r => Auth.isAdmin || r.user_id === Auth.user.id);
    if (Auth.isAdmin) { const ev = await SB.from('listing_visitor_events').select('visitor_id,property_id,property,location,event_type,created_at').order('created_at', { ascending: false }).limit(5000); this.events = ev.data || []; }
    return this.rows;
  },
  filtered() {
    const f = this.f, q = f.q.toLowerCase();
    return this.rows.filter(r => (!f.agent || r.agent === f.agent) && (!f.platform || r.platform === f.platform)
      && (!f.from || r.shared_at.slice(0, 10) >= f.from) && (!f.to || r.shared_at.slice(0, 10) <= f.to)
      && (!q || [r.property_title, r.location, r.agent].join(' ').toLowerCase().includes(q)));
  },
  set(k, v) { this.f[k] = v; this.renderData(); },
  async render(el) {
    el.innerHTML = `<div class="page-actions"><div class="small muted" style="flex:1;min-width:240px">Automatically records every listing share through the Facebook, TikTok and Threads buttons. ${Auth.isAdmin ? 'You are viewing <b>all agents</b>.' : 'You are viewing <b>your own</b> activity.'}</div>
      <button class="btn" onclick="Marketing.excel()">${icon('sheet')} Excel</button><button class="btn primary" onclick="Marketing.pdf()">${icon('download')} ${Auth.isAdmin ? 'Team' : 'My'} PDF Report</button></div>
      <div id="mkBody">${loadingBox('Loading Marketing Tracker…')}</div>`;
    try { await this.load(); this.renderData(true); } catch (e) { $('#mkBody').innerHTML = errorBox(e); }
  },
  renderData(full) {
    const host = $('#mkBody'); if (!host) return; const rows = this.filtered(); const c = k => rows.filter(r => r.platform === k).length;
    const agents = [...new Set(this.rows.map(r => r.agent))].sort();
    const byAgent = agents.map(a => { const rs = rows.filter(r => r.agent === a); return { a, fb: rs.filter(r => r.platform === 'facebook').length, tt: rs.filter(r => r.platform === 'tiktok').length, th: rs.filter(r => r.platform === 'threads').length, t: rs.length }; }).filter(x => x.t).sort((x, y) => y.t - x.t);
    const maxT = Math.max(1, ...byAgent.map(x => x.t));
    if (full || !$('#mkFilters')) host.innerHTML = `
      <div class="card" style="padding:14px;margin-bottom:16px" id="mkFilters"><div class="row wrap">
        ${Auth.isAdmin ? `<select class="select" style="width:auto" onchange="Marketing.set('agent',this.value)"><option value="">All agents</option>${agents.map(a => `<option ${this.f.agent === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}
        <select class="select" style="width:auto" onchange="Marketing.set('platform',this.value)"><option value="">All platforms</option>${Object.entries(PLATFORMS).map(([k, v]) => `<option value="${k}" ${this.f.platform === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
        <div class="row" style="gap:6px"><span class="small muted">From</span><input class="input" style="width:auto" type="date" value="${this.f.from}" onchange="Marketing.set('from',this.value)"><span class="small muted">to</span><input class="input" style="width:auto" type="date" value="${this.f.to}" onchange="Marketing.set('to',this.value)"></div>
        <div class="search"><span>${icon('search')}</span><input class="input" placeholder="Search listing / location" value="${esc(this.f.q)}" oninput="Marketing.set('q',this.value)"></div>
      </div></div><div id="mkData"></div>`;
    $('#mkData').innerHTML = `
      <div class="grid g4" style="margin-bottom:16px">
        ${[['Total Shares', rows.length, 'megaphone', 'navy'], ['Facebook', c('facebook'), null, 'blue', BRAND_ICONS.facebook], ['TikTok', c('tiktok'), null, 'navy', BRAND_ICONS.tiktok], ['Threads', c('threads'), null, 'gold', BRAND_ICONS.threads]]
        .map(([l, v, ic, col, svg]) => `<div class="card stat"><div class="s-top"><span class="s-lbl">${l}</span><span class="s-ic ${col}">${svg ? `<span style="width:20px;height:20px;display:block">${svg}</span>` : icon(ic)}</span></div><div class="s-val">${v}</div></div>`).join('')}
      </div>
      ${Auth.isAdmin ? `<div class="card" style="margin-bottom:16px"><div class="card-h"><h3>Report by Agent</h3><span class="small muted">${byAgent.length} active agent(s)</span></div>
        ${byAgent.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Agent</th><th style="width:40%">Activity</th><th class="num">Facebook</th><th class="num">TikTok</th><th class="num">Threads</th><th class="num">Total</th></tr></thead><tbody>
        ${byAgent.map(x => `<tr><td><div class="row"><span class="avatar sm navy">${esc(initials(x.a))}</span><b>${esc(x.a)}</b></div></td><td><div class="bar"><i style="width:${x.t / maxT * 100}%;background:linear-gradient(90deg,var(--navy),var(--gold))"></i></div></td><td class="num">${x.fb}</td><td class="num">${x.tt}</td><td class="num">${x.th}</td><td class="num"><b>${x.t}</b></td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">No activity for the selected filters.</div>'}</div>` : ''}
      <div class="card"><div class="card-h"><h3>Activity Records</h3><span class="small muted">A record is created when a share button is clicked (not a confirmation the post was published).</span></div>
        ${rows.length ? `<div class="table-wrap" style="max-height:520px"><table class="tbl"><thead><tr>${Auth.isAdmin ? '<th>Agent</th>' : ''}<th>Platform</th><th>Property Listing</th><th>Date & Time</th></tr></thead><tbody>
        ${rows.slice(0, 500).map(r => `<tr>${Auth.isAdmin ? `<td>${esc(r.agent)}</td>` : ''}<td><span class="badge" style="background:${PLATFORMS[r.platform]?.color || '#999'};color:#fff">${esc((PLATFORMS[r.platform]?.label || r.platform).toUpperCase())}</span></td><td><b>${esc(r.property_title)}</b><div class="xs muted">${esc(r.location || '')}</div></td><td class="nowrap">${fmtDDMMYYTime(r.shared_at)}</td></tr>`).join('')}
        </tbody></table></div>` : `<div class="empty">${icon('megaphone')}<h3>No sharing activity yet</h3><p>Share a listing from Property Inventory to start tracking.</p></div>`}</div>
      ${Auth.isAdmin ? this.analyticsHTML() : ''}`;
  },
  analyticsHTML() {
    const ev = this.events, views = ev.filter(e => e.event_type === 'listing_view'), wa = ev.filter(e => e.event_type === 'whatsapp_click');
    const top = Object.values(ev.reduce((m, e) => { const k = e.property_id; m[k] = m[k] || { t: e.property, l: e.location, v: 0, w: 0 }; e.event_type === 'listing_view' ? m[k].v++ : m[k].w++; return m; }, {})).sort((a, b) => b.v + b.w - a.v - a.w).slice(0, 10);
    return `<div class="card mt-3"><div class="card-h"><h3>Website Visitor & Listing Analytics</h3><span class="badge gold">ADMIN ONLY</span></div><div class="card-b">
      <div class="grid g3">${[['Listing Views', views.length], ['WhatsApp Clicks', wa.length], ['Est. Unique Visitors', new Set(ev.map(e => e.visitor_id).filter(Boolean)).size]].map(([l, v]) => `<div class="card stat" style="box-shadow:none"><span class="s-lbl">${l}</span><div class="s-val">${v}</div></div>`).join('')}</div>
      ${top.length ? `<div class="table-wrap mt-3"><table class="tbl"><thead><tr><th>Top Listings</th><th class="num">Views</th><th class="num">WhatsApp</th></tr></thead><tbody>${top.map(x => `<tr><td><b>${esc(x.t)}</b><div class="xs muted">${esc(x.l)}</div></td><td class="num">${x.v}</td><td class="num">${x.w}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small muted">No visitor activity recorded yet.</p>'}
    </div></div>`;
  },
  exportData() { return this.filtered().map(r => [r.agent, (PLATFORMS[r.platform]?.label || r.platform).toUpperCase(), r.property_title, r.location || '', fmtDDMMYYTime(r.shared_at)]); },
  pdf() {
    const d = this.exportData(); const sum = Object.keys(PLATFORMS).map(k => `${PLATFORMS[k].label}: <b>${this.filtered().filter(r => r.platform === k).length}</b>`).join(' · ');
    PDF.make(PDF.sheet({ title: 'Marketing Tracker Report', subtitle: `Scope: ${Auth.isAdmin ? 'Overall team' : 'My activity (' + esc(Auth.name) + ')'} · ${d.length} record(s) · ${sum}`, body: PDF.grid(['Agent', 'Platform', 'Listing', 'Location', 'Date / Time'], d), minH: false }), `Marketing-Report-${todayISO()}`, { mode: 'pages' });
  },
  excel() { downloadXLS(`Marketing-Report-${todayISO()}`, 'MARKETING TRACKER REPORT', ['Agent', 'Platform', 'Listing', 'Location', 'Date / Time'], this.exportData()); },
};

/* ======================= REMINDER ======================= */
const REM_TYPES = {
  'Appointment Viewing': { icon: 'home', color: 'blue' }, 'Monthly Rental Payment': { icon: 'wallet', color: 'gold' },
  'Tenancy Agreement Renewal': { icon: 'sheet', color: 'green' }, 'Team Meeting': { icon: 'users', color: 'navy' },
};
const Reminders = {
  items: [], loaded: false, tab: 'Appointment Viewing', timer: null, snooze: {},
  async load() {
    const { data, error } = await SB.from('team_reminders').select('id,user_id,reminder_type,payload,created_at').eq('user_id', Auth.user.id).order('created_at', { ascending: false });
    if (error) throw error;
    this.items = (data || []).map(r => ({ ...r.payload, id: r.id, createdAt: r.created_at, type: r.reminder_type, _payload: r.payload })); this.loaded = true;
    Bus.emit('reminders'); return this.items;
  },
  /* ---- schedule (same timings as original) ---- */
  triggers(it) {
    const at = (d, t = '09:00') => new Date(`${d}T${(t || '09:00').slice(0, 5)}:00`); const out = [];
    if ((it.type === 'Appointment Viewing' || it.type === 'Team Meeting') && it.date) {
      const t = at(it.date, it.time); out.push({ key: 'd1', at: new Date(t - 864e5), label: '1 day before' }, { key: 'h3', at: new Date(t - 3 * 36e5), label: '3 hours before' });
    } else if (it.type === 'Monthly Rental Payment' && it.dueDay) {
      const now = new Date();
      for (let off = -1; off <= 1; off++) {
        const y = now.getFullYear(), m = now.getMonth() + off; const dim = new Date(y, m + 1, 0).getDate();
        const due = new Date(y, m, Math.min(Number(it.dueDay), dim), 9, 0); const t = new Date(due - (Number(it.leadDays) || 0) * 864e5);
        out.push({ key: `m-${due.getFullYear()}-${pad2(due.getMonth() + 1)}`, at: t, label: `Rent due ${fmtDate(due)}` });
      }
    } else if (it.type === 'Tenancy Agreement Renewal' && it.endDate) {
      const e = at(it.endDate); const m2 = new Date(e); m2.setMonth(m2.getMonth() - 2); const m1 = new Date(e); m1.setMonth(m1.getMonth() - 1);
      out.push({ key: 'r2m', at: m2, label: '2 months before' }, { key: 'r1m', at: m1, label: '1 month before' }, { key: 'r1w', at: new Date(e - 7 * 864e5), label: '1 week before' });
    }
    return out;
  },
  acked(it, key) { return (it.acked || []).includes(key) || this.localAck().includes(it.id + ':' + key); },
  localAck() { try { return JSON.parse(localStorage.getItem('dt_rem_ack') || '[]'); } catch (e) { return []; } },
  due() {
    const now = Date.now(), out = [];
    for (const it of this.items) for (const t of this.triggers(it)) {
      if (t.at.getTime() <= now && t.at.getTime() > now - 7 * 864e5 && !this.acked(it, t.key) && !(this.snooze[it.id + ':' + t.key] > now)) out.push({ it, t });
    }
    return out;
  },
  next(it) { const now = Date.now(); return this.triggers(it).filter(t => t.at.getTime() > now).sort((a, b) => a.at - b.at)[0]; },
  message(item) {
    if (item.type === 'Team Meeting') return 'Assalamualaikum team Diamond!\n\nFriendly reminder untuk meeting kita:\n\nMeeting: ' + item.title + '\nTarikh: ' + fmtDDMMYY(item.date) + '\nMasa: ' + item.time + (item.venue ? '\nTempat / Link: ' + item.venue : '') + (item.agenda ? '\nAgenda: ' + item.agenda : '') + '\n\nMohon semua team member mengambil maklum dan hadir tepat pada waktunya. Jika tidak dapat hadir, sila maklumkan kepada leader lebih awal.\n\nTerima kasih atas kerjasama semua.\nDiamond Team';
    if (item.type === 'Appointment Viewing') return 'Assalamualaikum / Hi ' + (item.names?.[1] || 'Tuan/Puan') + ',\n\nIni adalah peringatan untuk appointment viewing hartanah seperti berikut:\n\nProperty: ' + item.title + '\nTarikh: ' + fmtDDMMYY(item.date) + '\nMasa: ' + item.time + (item.notes ? '\nCatatan: ' + item.notes : '') + '\n\nMohon sahkan kehadiran dan maklumkan kepada kami sekiranya perlu membuat perubahan.\n\nTerima kasih.\n' + (item.names?.[0] || Auth.name || 'Property Agent');
    if (item.type === 'Monthly Rental Payment') return 'Assalamualaikum / Hi ' + (item.tenant || 'Tuan/Puan') + ',\n\nIni adalah peringatan mesra berkenaan bayaran sewa bulanan untuk hartanah berikut:\n\nProperty: ' + item.title + '\nJumlah sewa: RM ' + Number(item.amount || 0).toFixed(2) + '\nTarikh akhir bayaran: ' + item.dueDay + ' haribulan setiap bulan\n\nMohon jelaskan bayaran pada atau sebelum tarikh yang ditetapkan. Setelah bayaran dibuat, sila kongsikan bukti pembayaran untuk rekod.\n\nTerima kasih atas kerjasama anda.';
    return 'Assalamualaikum / Hi ' + (item.tenant || 'Tuan/Puan') + ',\n\nKami ingin mengingatkan bahawa tempoh Tenancy Agreement bagi hartanah berikut akan tamat pada ' + fmtDDMMYY(item.endDate) + '.\n\nProperty: ' + item.title + '\nTarikh tamat tenancy: ' + fmtDDMMYY(item.endDate) + '\n\nMohon maklumkan sama ada anda berminat untuk memperbaharui perjanjian sewaan. Kita boleh berbincang lebih awal berkenaan tempoh dan terma pembaharuan.\n\nTerima kasih.';
  },
  recipients(item) {
    const list = item.type === 'Appointment Viewing' || item.type === 'Team Meeting' ? (item.recipients || []) : [item.phone, item.agentPhone];
    const names = item.type === 'Appointment Viewing' ? ['Agent COA', 'Client', 'Extra'] : item.type === 'Team Meeting' ? [] : ['Tenant', 'Agent'];
    return list.map((p, i) => ({ phone: waNum(p), name: names[i] || `Recipient ${i + 1}` })).filter(r => r.phone);
  },
  waButtons(item) {
    const msg = encodeURIComponent(this.message(item));
    return this.recipients(item).map(r => `<a class="btn wa xs" target="_blank" rel="noopener" href="https://wa.me/${r.phone}?text=${msg}">${BRAND_ICONS.whatsapp} ${esc(r.name)}</a>`).join('')
      + (item.type === 'Team Meeting' && item.groupLink ? `<a class="btn xs" target="_blank" rel="noopener" href="${esc(item.groupLink)}">Open Team Group</a>` : '')
      + (item.type === 'Team Meeting' ? `<button class="btn xs" onclick="copyText(Reminders.message(Reminders.items.find(x=>x.id==='${item.id}'))).then(()=>toast('Message copied'))">${icon('copy', 'sm')} Copy message</button>` : '');
  },

  /* ---- page ---- */
  async render(el) {
    el.innerHTML = `<div class="info-banner">${icon('bell')}<div><b>How reminders reach you:</b> when a reminder is due it <b>pops up on your Dashboard</b> (and as a phone notification if allowed) with one-tap WhatsApp buttons carrying the prepared message.
      Fully automatic sending — with the app closed — runs from the Supabase <span class="kbd">send-due-reminders</span> function once your WhatsApp Business API is connected (see README).
      <div class="mt-1"><button class="btn xs" onclick="Reminders.askNotify()">${icon('smartphone', 'sm')} Enable phone notifications</button></div></div></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start" id="remGrid">
        <div class="card"><div class="card-h" style="flex-wrap:wrap"><h3>New Reminder</h3></div>
          <div style="padding:12px 18px 0"><div class="seg" style="flex-wrap:wrap">${Object.keys(REM_TYPES).map(t => `<button class="${this.tab === t ? 'on' : ''}" onclick="Reminders.tab='${t}';APP.rerender()">${t.replace('Tenancy Agreement ', 'Tenancy ').replace('Monthly Rental Payment', 'Monthly Rental').replace('Appointment ', '')}</button>`).join('')}</div></div>
          <div class="card-b">${this.formHTML()}</div></div>
        <div class="card"><div class="card-h"><h3>My Reminder Schedule</h3><button class="btn sm ghost" onclick="Reminders.refresh()">${icon('refresh', 'sm')}</button></div><div id="remList">${loadingBox()}</div></div>
      </div>`;
    if (innerWidth < 1100) $('#remGrid').style.gridTemplateColumns = '1fr';
    try { await this.load(); this.renderList(); } catch (e) { $('#remList').innerHTML = errorBox(e, 'Check that the team_reminders table exists.'); }
  },
  async refresh() { await this.load(); this.renderList(); },
  formHTML() {
    const f = (id, label, type = 'text', ph = '', full = false, extra = '') => `<div class="field ${full ? 'full' : ''}"><label>${label}</label>${type === 'textarea' ? `<textarea class="textarea" id="${id}" rows="2" placeholder="${ph}"></textarea>` : `<input class="input" id="${id}" type="${type}" placeholder="${ph}" ${extra}>`}</div>`;
    const me = esc(Auth.profile?.phone || '');
    const t = this.tab; let html = '', hint = '';
    if (t === 'Appointment Viewing') {
      html = f('rViewProperty', 'Property / Viewing Location', 'text', 'Property name or full address', true) + f('rViewDate', 'Appointment Date', 'date') + f('rViewTime', 'Appointment Time', 'time')
        + f('rCoaName', 'Agent COA Name', 'text', 'Agent COA name') + f('rCoaPhone', 'Agent COA WhatsApp', 'tel', '601XXXXXXXX') + f('rClientName', 'Client Name', 'text', 'Client name') + f('rClientPhone', 'Client WhatsApp', 'tel', '601XXXXXXXX')
        + f('rExtraPhone', 'Additional Recipient (optional)', 'tel', '601XXXXXXXX', true) + f('rViewNotes', 'Notes (optional)', 'textarea', 'Viewing details / meeting point', true);
      hint = 'Reminders: 1 day before and 3 hours before. Recipients: Agent COA + Client + optional third recipient.';
    } else if (t === 'Monthly Rental Payment') {
      html = f('rRentProperty', 'Property Address', 'text', 'Rental property address', true) + f('rTenantName', 'Tenant Name') + f('rTenantPhone', 'Tenant WhatsApp', 'tel', '601XXXXXXXX')
        + f('rRentAmount', 'Monthly Rent (RM)', 'number', 'e.g. 1200', false, 'min="0"') + f('rRentDay', 'Payment Due Day (1–31)', 'number', '', false, 'min="1" max="31" value="1"')
        + `<div class="field"><label>Agent WhatsApp</label><input class="input" id="rRentAgentPhone" type="tel" value="${me}"></div>`
        + `<div class="field"><label>Reminder Lead Time</label><select class="select" id="rRentLead"><option value="3">3 days before due date</option><option value="1">1 day before due date</option><option value="0">On due date</option></select></div>`;
      hint = 'Creates a monthly recurring reminder with tenant name, property, rent amount and due day.';
    } else if (t === 'Tenancy Agreement Renewal') {
      html = f('rRenewProperty', 'Property Address', 'text', 'Rental property address', true) + f('rRenewName', 'Tenant / Landlord Name') + f('rRenewPhone', 'WhatsApp Number', 'tel', '601XXXXXXXX')
        + f('rRenewDate', 'Tenancy End Date', 'date') + `<div class="field"><label>Agent WhatsApp</label><input class="input" id="rRenewAgentPhone" type="tel" value="${me}"></div>`;
      hint = 'Reminders 2 months, 1 month and 1 week before the tenancy end date.';
    } else {
      html = f('rMeetTitle', 'Meeting Title', 'text', 'e.g. Diamond Team Monthly Meeting', true) + f('rMeetDate', 'Meeting Date', 'date') + f('rMeetTime', 'Meeting Time', 'time')
        + f('rMeetVenue', 'Venue / Meeting Link', 'text', 'Office address or Google Meet link', true) + f('rMeetGroup', 'Team WhatsApp Group Link (optional)', 'text', 'https://chat.whatsapp.com/…', true)
        + f('rMeetPhones', 'Agent WhatsApp Numbers (comma-separated)', 'text', '601XXXXXXXX, 601XXXXXXXX', true) + f('rMeetAgenda', 'Agenda / Notes', 'textarea', 'Meeting agenda, preparation or items to bring', true);
      hint = 'Reminders 1 day before and 3 hours before. Message is prepared for the team group / each number.';
    }
    return `<div class="form-grid">${html}</div><p class="xs muted mt-2">${hint}</p><button class="btn primary mt-1" onclick="Reminders.save()">${icon('bell')} Save Reminder</button>`;
  },
  async save() {
    const v = id => ($('#' + id)?.value || '').trim(); const t = this.tab; let item;
    if (t === 'Appointment Viewing') {
      const phones = [v('rCoaPhone'), v('rClientPhone'), v('rExtraPhone')].filter(Boolean);
      if (!v('rViewDate') || !v('rViewTime') || !v('rViewProperty') || phones.length < 2) return toast('Enter property, date/time and at least two WhatsApp numbers (Agent COA and Client).', 'err');
      item = { type: t, title: v('rViewProperty'), date: v('rViewDate'), time: v('rViewTime'), recipients: phones, names: [v('rCoaName'), v('rClientName')], notes: v('rViewNotes'), schedule: ['1 day before', '3 hours before'] };
    } else if (t === 'Monthly Rental Payment') {
      const day = Number(v('rRentDay')); if (!v('rRentProperty') || !v('rTenantPhone') || !day || day < 1 || day > 31) return toast('Enter property, tenant WhatsApp and a valid payment due day.', 'err');
      item = { type: t, title: v('rRentProperty'), tenant: v('rTenantName'), phone: v('rTenantPhone'), agentPhone: v('rRentAgentPhone'), amount: Number(v('rRentAmount') || 0), dueDay: day, leadDays: Number(v('rRentLead')), schedule: ['Monthly recurring'] };
    } else if (t === 'Tenancy Agreement Renewal') {
      if (!v('rRenewDate') || !v('rRenewPhone') || !v('rRenewProperty')) return toast('Enter property, tenancy end date and WhatsApp number.', 'err');
      item = { type: t, title: v('rRenewProperty'), tenant: v('rRenewName'), endDate: v('rRenewDate'), phone: v('rRenewPhone'), agentPhone: v('rRenewAgentPhone'), schedule: ['2 months before', '1 month before', '1 week before'] };
    } else {
      const phones = v('rMeetPhones').split(',').map(x => x.trim()).filter(Boolean);
      if (!v('rMeetTitle') || !v('rMeetDate') || !v('rMeetTime')) return toast('Enter meeting title, date and time.', 'err');
      if (!v('rMeetGroup') && !phones.length) return toast('Enter a WhatsApp group link or at least one WhatsApp number.', 'err');
      item = { type: t, title: v('rMeetTitle'), date: v('rMeetDate'), time: v('rMeetTime'), venue: v('rMeetVenue'), agenda: v('rMeetAgenda'), groupLink: v('rMeetGroup'), recipients: phones, schedule: ['1 day before', '3 hours before'] };
    }
    const { error } = await SB.from('team_reminders').insert({ user_id: Auth.user.id, reminder_type: item.type, payload: { ...item, teamId: 'diamond' } });
    if (error) return sbError(error, 'Could not save reminder');
    toast('Reminder saved'); APP.rerender();
  },
  renderList() {
    const host = $('#remList'); if (!host) return;
    if (!this.items.length) { host.innerHTML = `<div class="empty">${icon('bell')}<h3>No reminders yet</h3><p>Create one using the form.</p></div>`; return; }
    host.innerHTML = this.items.map(it => {
      const meta = REM_TYPES[it.type] || REM_TYPES['Team Meeting']; const nx = this.next(it);
      const when = it.type === 'Monthly Rental Payment' ? 'Every month · due day ' + it.dueDay : it.type === 'Tenancy Agreement Renewal' ? 'Tenancy ends ' + fmtDate(it.endDate) : fmtDate(it.date) + ' · ' + fmtTime(it.time);
      return `<div class="list-item" style="align-items:flex-start"><span class="stat"><span class="s-ic ${meta.color}" style="width:38px;height:38px">${icon(meta.icon)}</span></span>
        <div class="li-main"><div class="row" style="gap:6px"><span class="badge ${meta.color}">${esc(it.type)}</span></div>
          <div class="li-t mt-1" style="white-space:normal">${esc(it.title)}</div><div class="li-s">${esc(when)} · ${esc((it.schedule || []).join(' · '))}</div>
          <div class="xs mt-1" style="color:var(--navy)">${nx ? `${icon('clock', 'sm')} Next alert: ${fmtDateTime(nx.at)} (${esc(nx.label)})` : '<span class="muted">No upcoming alerts</span>'}</div>
          <div class="row wrap mt-2" style="gap:6px">${this.waButtons(it)}</div></div>
        <button class="icon-btn sm del" title="Delete" onclick="Reminders.remove('${it.id}')">${icon('trash', 'sm')}</button></div>`;
    }).join('');
  },
  async remove(id) {
    if (!await confirmBox('Delete this reminder?')) return;
    const { error } = await SB.from('team_reminders').delete().eq('id', id).eq('user_id', Auth.user.id);
    if (error) return sbError(error, 'Delete failed');
    this.items = this.items.filter(x => x.id !== id); this.renderList(); Bus.emit('reminders'); toast('Reminder deleted');
  },

  /* ---- due pop-up ---- */
  start() {
    clearInterval(this.timer);
    const tick = async () => { try { await this.load(); } catch (e) { return; } const due = this.due(); APP.setBell(due.length); if (due.length) this.popup(due); };
    tick(); this.timer = setInterval(tick, 60 * 1000);
  },
  shown: new Set(),
  popup(due, force = false) {
    const fresh = due.filter(d => !this.shown.has(d.it.id + ':' + d.t.key));
    if (!force && (!fresh.length || $('#modal'))) return;
    due.forEach(d => this.shown.add(d.it.id + ':' + d.t.key));
    if (document.hidden) this.notify(due[0]);
    openModal({
      cls: 'reminder-pop',
      body: `<div class="center"><div class="rp-ic">${icon('bell', 'lg')}</div><h2>Reminder${due.length > 1 ? 's' : ''} due (${due.length})</h2><p class="muted" style="margin:4px 0 16px">Tap a WhatsApp button to send the prepared message.</p></div>
        <div class="rp-list">${due.map(({ it, t }) => `<div class="rp-item"><div class="row"><span class="badge ${REM_TYPES[it.type]?.color || ''}">${esc(it.type)}</span><span class="xs muted">${esc(t.label)}</span></div>
          <div style="font-weight:600;margin:6px 0 2px">${esc(it.title)}</div>
          <div class="xs muted">${it.date ? fmtDate(it.date) + ' · ' + fmtTime(it.time) : it.endDate ? 'Tenancy ends ' + fmtDate(it.endDate) : 'Rent RM ' + fmt(it.amount)}</div>
          <div class="row wrap mt-2" style="gap:6px">${this.waButtons(it)}</div>
          <div class="row mt-2" style="gap:6px"><button class="btn xs primary" onclick="Reminders.ack('${it.id}','${t.key}',this)">${icon('check', 'sm')} Done</button><button class="btn xs" onclick="Reminders.later('${it.id}','${t.key}',this)">${icon('snooze', 'sm')} Remind in 1 hour</button></div></div>`).join('')}</div>`,
      foot: `<button class="btn" data-act="closeModal">Close</button>`,
    });
  },
  async ack(id, key, btn) {
    const it = this.items.find(x => x.id === id); if (!it) return;
    const local = this.localAck(); local.push(id + ':' + key); try { localStorage.setItem('dt_rem_ack', JSON.stringify(local.slice(-500))); } catch (e) { }
    const payload = { ...(it._payload || {}), acked: [...new Set([...(it.acked || []), key])] }; it.acked = payload.acked;
    SB.from('team_reminders').update({ payload }).eq('id', id).then(({ error }) => error && console.warn('ack', error.message));
    btn.closest('.rp-item').remove(); APP.setBell(this.due().length); if (!$('.rp-item')) closeModal();
  },
  later(id, key, btn) { this.snooze[id + ':' + key] = Date.now() + 36e5; this.shown.delete(id + ':' + key); btn.closest('.rp-item').remove(); APP.setBell(this.due().length); if (!$('.rp-item')) closeModal(); },
  async askNotify() {
    if (!('Notification' in window)) return toast('Notifications are not supported on this browser.', 'err');
    const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Notifications enabled' : 'Notifications blocked', r === 'granted' ? 'ok' : 'err');
  },
  async notify({ it, t }) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body: `${it.title} · ${t.label}`, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: it.id + t.key };
    try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) reg.showNotification('Reminder: ' + it.type, opts); else new Notification('Reminder: ' + it.type, opts); } catch (e) { }
  },
};

/* ======================= TEAM DIARY ======================= */
const DIARY_TYPES = ['Daily Note', 'Appointment', 'Viewing', 'Team Meeting', 'Follow-up', 'Personal Task'];
const DIARY_COLOR = { 'Daily Note': 'Other', Appointment: 'Meeting', Viewing: 'Viewing', 'Team Meeting': 'Event', 'Follow-up': 'Booking', 'Personal Task': 'Signing' };
const Diary = {
  entries: [], view: innerWidth < 700 ? 'day' : 'month', date: todayISO(),
  async load() {
    const { data, error } = await SB.from('team_diary').select('*').eq('user_id', Auth.user.id).order('entry_date').order('entry_time');
    if (error) throw error; this.entries = data || []; return this.entries;
  },
  all() {
    const own = this.entries.map(e => ({ id: e.id, type: e.entry_type, date: e.entry_date, time: String(e.entry_time || '').slice(0, 5), title: e.title, location: e.location, person: e.person, notes: e.notes }));
    const rem = (Reminders.items || []).filter(r => (r.type === 'Appointment Viewing' || r.type === 'Team Meeting') && r.date && r.time)
      .map(r => ({ id: 'rem-' + r.id, isReminder: true, type: r.type === 'Team Meeting' ? 'Team Meeting' : 'Viewing', date: r.date, time: r.time, title: r.title, location: r.venue || '', notes: r.notes || r.agenda || '' }));
    return own.concat(rem);
  },
  async render(el) {
    el.innerHTML = `<div class="card" style="margin-bottom:16px"><div class="card-b row wrap">
        <div class="seg">${[['day', 'Day – Hourly'], ['month', 'Month']].map(([v, l]) => `<button class="${this.view === v ? 'on' : ''}" onclick="Diary.view='${v}';Diary.draw()">${l}</button>`).join('')}</div>
        <button class="icon-btn" onclick="Diary.move(-1)">${icon('chevL')}</button><button class="btn sm" onclick="Diary.date=todayISO();Diary.draw()">Today</button><button class="icon-btn" onclick="Diary.move(1)">${icon('chevR')}</button>
        <input class="input" type="date" style="width:auto" id="diaryDate" value="${this.date}" onchange="Diary.date=this.value;Diary.draw()">
        <h2 id="diaryTitle" style="flex:1;min-width:200px"></h2>
        <button class="btn gold" onclick="Diary.open()">${icon('plus')} New Note / Appointment</button>
      </div><div class="xs muted" style="padding:0 18px 12px">${icon('shield', 'sm')} Private diary · only your own entries are shown. Viewing & meeting reminders appear automatically.</div></div>
      <div class="card" id="diaryBody">${loadingBox()}</div>`;
    try { await Promise.all([this.load(), Reminders.loaded ? 0 : Reminders.load()]); this.draw(); } catch (e) { $('#diaryBody').innerHTML = errorBox(e, 'Run the Supabase migration to create the team_diary table.'); }
  },
  move(step) { const d = new Date(this.date + 'T12:00:00'); if (this.view === 'month') d.setMonth(d.getMonth() + step); else d.setDate(d.getDate() + step); this.date = toISODate(d); this.draw(); },
  draw() {
    const host = $('#diaryBody'); if (!host) return; $('#diaryDate') && ($('#diaryDate').value = this.date);
    $$('.seg button', host.parentElement).forEach(b => b.classList.toggle('on', b.textContent.toLowerCase().startsWith(this.view)));
    const sel = new Date(this.date + 'T12:00:00'); const all = this.all();
    if (this.view === 'month') {
      $('#diaryTitle').textContent = sel.toLocaleDateString('en-MY', { month: 'long', year: 'numeric' });
      const y = sel.getFullYear(), m = sel.getMonth(); const start = new Date(y, m, 1 - new Date(y, m, 1).getDay()); const today = todayISO();
      let html = '<div class="cal">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="dow">${d}</div>`).join('');
      for (let i = 0; i < 42; i++) {
        const d = new Date(start); d.setDate(start.getDate() + i); const key = toISODate(d); const es = all.filter(e => e.date === key).sort((a, b) => a.time.localeCompare(b.time));
        html += `<div class="day ${d.getMonth() !== m ? 'out' : ''} ${key === today ? 'today' : ''} ${key === this.date ? 'sel' : ''}" onclick="Diary.date='${key}';Diary.view='day';Diary.draw()">
          <div class="dn">${d.getDate()}</div>${es.slice(0, 3).map(e => `<div class="ev t-${DIARY_COLOR[e.type] || 'Other'}">${esc(e.time)} ${esc(e.title)}</div>`).join('')}${es.length > 3 ? `<div class="xs muted">+${es.length - 3} more</div>` : ''}
          <div class="dots">${es.slice(0, 4).map(e => `<i class="bg-${DIARY_COLOR[e.type] || 'Other'}"></i>`).join('')}</div></div>`;
      }
      host.innerHTML = html + '</div>';
    } else {
      $('#diaryTitle').textContent = sel.toLocaleDateString('en-MY', { weekday: 'long' }) + ', ' + fmtDate(sel);
      const es = all.filter(e => e.date === this.date); let html = '';
      for (let h = 7; h <= 22; h++) {
        const t = pad2(h) + ':00'; const items = es.filter(e => Number(e.time.split(':')[0]) === h).sort((a, b) => a.time.localeCompare(b.time));
        html += `<div class="list-item" style="align-items:flex-start;padding:10px 18px"><div style="width:62px;flex:none;font-weight:700;font-family:var(--font-head);color:var(--muted);font-size:13px;padding-top:4px">${fmtTime(t)}</div><div class="li-main">
          ${items.length ? items.map(e => `<div class="row" style="padding:9px 12px;border-radius:10px;margin-bottom:6px;align-items:flex-start" class="t-${DIARY_COLOR[e.type]}">
            <div class="li-main"><div class="row" style="gap:6px"><span class="badge t-${DIARY_COLOR[e.type] || 'Other'}">${esc(e.type)}</span><b style="font-size:13.5px">${esc(e.title)}</b></div>
            <div class="xs muted mt-1">${esc(fmtTime(e.time))}${e.location ? ' · ' + icon('pin', 'sm') + ' ' + esc(e.location) : ''}${e.person ? ' · ' + esc(e.person) : ''}</div>${e.notes ? `<div class="small mt-1" style="white-space:pre-wrap">${esc(e.notes)}</div>` : ''}</div>
            ${e.isReminder ? '<span class="xs muted">Saved reminder</span>' : `<button class="icon-btn sm" onclick="Diary.open('${e.id}')">${icon('edit', 'sm')}</button><button class="icon-btn sm del" onclick="Diary.remove('${e.id}')">${icon('trash', 'sm')}</button>`}</div>`).join('')
          : `<button class="btn ghost xs muted" onclick="Diary.open(null,'${this.date}','${t}')">${icon('plus', 'sm')} Add note</button>`}</div></div>`;
      }
      host.innerHTML = html;
    }
  },
  open(id, date, time) {
    const e = id ? this.entries.find(x => x.id === id) : null;
    openModal({
      title: e ? 'Edit Diary Entry' : 'New Diary Entry',
      body: `<form id="diaryForm" class="form-grid" onsubmit="event.preventDefault();Diary.save('${e?.id || ''}')">
        <div class="field"><label>Entry Type</label><select class="select" name="entry_type">${DIARY_TYPES.map(t => `<option ${e?.entry_type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Date *</label><input class="input" type="date" name="entry_date" required value="${esc(e?.entry_date || date || this.date)}"></div>
        <div class="field"><label>Time *</label><input class="input" type="time" name="entry_time" required value="${esc(String(e?.entry_time || time || '09:00').slice(0, 5))}"></div>
        <div class="field"><label>Person / Client</label><input class="input" name="person" value="${esc(e?.person || '')}" placeholder="Client or team member"></div>
        <div class="field full"><label>Title / Activity *</label><input class="input" name="title" required value="${esc(e?.title || '')}" placeholder="e.g. Viewing appointment – Seri Alam"></div>
        <div class="field full"><label>Location</label><input class="input" name="location" value="${esc(e?.location || '')}" placeholder="Address / meeting place"></div>
        <div class="field full"><label>Notes</label><textarea class="textarea" name="notes" rows="3" placeholder="Details, reminders or preparation notes">${esc(e?.notes || '')}</textarea></div>
      </form>`,
      foot: `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" onclick="$('#diaryForm').requestSubmit()">Save to Diary</button>`,
    });
  },
  async save(id) {
    const f = Object.fromEntries(new FormData($('#diaryForm')).entries()); ['title', 'location', 'person', 'notes'].forEach(k => f[k] = f[k].trim());
    const res = id ? await SB.from('team_diary').update(f).eq('id', id) : await SB.from('team_diary').insert({ ...f, user_id: Auth.user.id });
    if (res.error) return sbError(res.error, 'Could not save');
    closeModal(); this.date = f.entry_date; this.view = 'day'; await this.load(); this.draw(); toast('Diary saved');
  },
  async remove(id) {
    if (!await confirmBox('Delete this diary entry?')) return;
    const { error } = await SB.from('team_diary').delete().eq('id', id); if (error) return sbError(error);
    this.entries = this.entries.filter(e => e.id !== id); this.draw();
  },
};

/* ======================= MY NOTEPAD ======================= */
const Notes = {
  list: [], cur: null, q: '', filter: '',
  async load() {
    const { data, error } = await SB.from('team_notepad').select('id,user_id,title,content,note_date,note_type,checklist,created_at,updated_at').eq('user_id', Auth.user.id).order('updated_at', { ascending: false });
    if (error) throw error; this.list = data || []; return this.list;
  },
  async render(el) {
    el.innerHTML = `<div class="notes-layout">
      <div class="card"><div class="card-h"><h3>My Notes</h3><button class="btn sm gold" onclick="Notes.new()">${icon('plus', 'sm')} New</button></div>
        <div style="padding:10px 12px;border-bottom:1px solid var(--line-2)"><div class="search" style="min-width:0"><span>${icon('search')}</span><input class="input" style="height:36px" placeholder="Search notes" value="${esc(this.q)}" oninput="Notes.q=this.value;Notes.drawList()"></div>
        <div class="seg mt-2" style="width:100%">${[['', 'All'], ['note', 'Notes'], ['todo', 'To-Do']].map(([v, l]) => `<button style="flex:1" class="${this.filter === v ? 'on' : ''}" onclick="Notes.filter='${v}';Notes.render($('#page'))">${l}</button>`).join('')}</div></div>
        <div id="noteList">${loadingBox()}</div></div>
      <div id="noteEditor"></div></div>`;
    try { await this.load(); this.drawList(); if (this.cur && !this.cur._new) this.cur = this.list.find(n => n.id === this.cur.id) || null; if (!this.cur && this.list[0] && innerWidth > 900) this.cur = { ...this.list[0] }; this.drawEditor(); }
    catch (e) { $('#noteList').innerHTML = errorBox(e); }
  },
  progress(n) { const t = (n.checklist || []).length, d = (n.checklist || []).filter(x => x.done).length; return { t, d, pct: t ? Math.round(d / t * 100) : 0 }; },
  drawList() {
    const host = $('#noteList'); if (!host) return; const q = this.q.toLowerCase();
    const rows = this.list.filter(n => (!this.filter || n.note_type === this.filter) && (!q || (n.title + ' ' + n.content + ' ' + (n.checklist || []).map(t => t.text).join(' ')).toLowerCase().includes(q)));
    host.innerHTML = rows.length ? rows.map(n => {
      const p = this.progress(n);
      return `<div class="note-item ${this.cur?.id === n.id ? 'on' : ''}" onclick="Notes.select('${n.id}')"><div class="row" style="gap:6px"><span class="badge ${n.note_type === 'todo' ? 'green' : 'navy'}" style="height:19px;font-size:10px">${n.note_type === 'todo' ? 'TO-DO' : 'NOTE'}</span><span class="nt" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n.title)}</span></div>
        <div class="ns mt-1">${n.note_type === 'todo' ? `${p.d}/${p.t} done` : esc((n.content || '').slice(0, 80))}</div>
        ${n.note_type === 'todo' ? `<div class="progress mt-1"><i style="width:${p.pct}%"></i></div>` : ''}<div class="xs muted mt-1">${fmtDDMMYY(n.note_date)}</div></div>`;
    }).join('') : `<div class="empty small">No notes yet.</div>`;
  },
  select(id) { const n = this.list.find(x => x.id === id); if (!n) return; this.cur = JSON.parse(JSON.stringify(n)); this.drawList(); this.drawEditor(); if (innerWidth <= 900) $('#noteEditor').scrollIntoView({ behavior: 'smooth' }); },
  new(type = 'note') { this.cur = { _new: true, title: '', content: '', note_date: todayISO(), note_type: type, checklist: [] }; this.drawList(); this.drawEditor(); setTimeout(() => $('#noteTitle')?.focus(), 50); },
  drawEditor() {
    const host = $('#noteEditor'); if (!host) return; const n = this.cur;
    if (!n) { host.innerHTML = `<div class="card empty">${icon('note')}<h3>Select a note or create a new one</h3><div class="row mt-2" style="justify-content:center"><button class="btn" onclick="Notes.new('note')">${icon('note')} New Note</button><button class="btn primary" onclick="Notes.new('todo')">${icon('checkCircle')} New To-Do List</button></div></div>`; return; }
    const p = this.progress(n);
    host.innerHTML = `<div class="card"><div class="card-h" style="flex-wrap:wrap;gap:8px">
        <div class="seg">${[['note', 'Regular Notepad'], ['todo', 'Work To-Do List']].map(([v, l]) => `<button class="${n.note_type === v ? 'on' : ''}" onclick="Notes.cur.note_type='${v}';Notes.drawEditor()">${l}</button>`).join('')}</div>
        <input class="input" type="date" style="width:auto;height:36px" value="${esc(n.note_date)}" onchange="Notes.cur.note_date=this.value">
        <div class="spacer"></div>
        ${n._new ? '' : `<button class="btn sm" onclick="Notes.pdf()">${icon('download', 'sm')} PDF</button><button class="icon-btn sm del" title="Delete" onclick="Notes.remove()">${icon('trash', 'sm')}</button>`}
        <button class="btn sm primary" onclick="Notes.save()">${icon('check', 'sm')} Save</button></div>
      <div class="card-b"><input id="noteTitle" class="note-title" maxlength="160" placeholder="Note title" value="${esc(n.title)}" oninput="Notes.cur.title=this.value">
        <div class="xs muted mt-1" style="margin-bottom:14px">${n._new ? 'New note — not saved yet' : 'Last updated ' + fmtDDMMYYTime(n.updated_at)}</div>
        ${n.note_type === 'note' ? `<textarea class="note-body" placeholder="Write your note here…" oninput="Notes.cur.content=this.value">${esc(n.content || '')}</textarea>` : `
        <div class="row" style="margin-bottom:10px"><div class="progress" style="flex:1"><i style="width:${p.pct}%"></i></div><b class="small">${p.d}/${p.t} done</b></div>
        <div class="todo-add" style="margin-bottom:12px"><input class="input" id="todoText" placeholder="Add a task and press Enter…" onkeydown="if(event.key==='Enter'){event.preventDefault();Notes.addTask()}">
          <input class="input" id="todoDue" type="date" title="Due date (optional)"><select class="select" id="todoPri"><option>Medium</option><option>High</option><option>Low</option></select>
          <button class="btn primary" onclick="Notes.addTask()">${icon('plus')} Add</button></div>
        <div>${n.checklist.map((t, i) => ({ t, i })).sort((a, b) => (a.t.done - b.t.done) || ({ High: 0, Medium: 1, Low: 2 }[a.t.priority || 'Medium'] - { High: 0, Medium: 1, Low: 2 }[b.t.priority || 'Medium'])).map(({ t, i }) => {
          const overdue = !t.done && t.due && t.due < todayISO();
          return `<div class="todo ${t.done ? 'done' : ''} ${overdue ? 'overdue' : ''}"><input type="checkbox" ${t.done ? 'checked' : ''} onchange="Notes.toggle(${i},this.checked)">
            <i class="pri pri-${t.priority || 'Medium'}" title="${t.priority || 'Medium'} priority"></i>
            <input class="tt" style="border:0;outline:0;background:transparent;font:inherit" value="${esc(t.text)}" onchange="Notes.cur.checklist[${i}].text=this.value">
            ${t.due ? `<span class="xs due nowrap">${overdue ? 'Overdue · ' : ''}${fmtDDMMYY(t.due)}</span>` : ''}
            <button class="icon-btn sm" title="Remove" onclick="Notes.cur.checklist.splice(${i},1);Notes.drawEditor()">${icon('x', 'sm')}</button></div>`;
        }).join('') || '<div class="empty small">No tasks yet — add your first task above.</div>'}</div>
        ${p.d ? `<button class="btn xs ghost mt-2" onclick="Notes.cur.checklist=Notes.cur.checklist.filter(t=>!t.done);Notes.drawEditor()">Clear completed</button>` : ''}`}
      </div></div>`;
  },
  addTask() {
    const t = $('#todoText').value.trim(); if (!t) return;
    this.cur.checklist.push({ text: t, done: false, due: $('#todoDue').value || null, priority: $('#todoPri').value });
    this.drawEditor(); $('#todoText')?.focus(); if (!this.cur._new) this.save(true);
  },
  toggle(i, v) { this.cur.checklist[i].done = v; this.drawEditor(); if (!this.cur._new) this.save(true); },
  async save(silent) {
    const n = this.cur; if (!n.title.trim()) { $('#noteTitle')?.focus(); return toast('Please enter a note title.', 'err'); }
    if (n.note_type === 'todo' && !n.checklist.length) return toast('Please add at least one task before saving.', 'err');
    if (n.note_type === 'note' && !String(n.content || '').trim()) return toast('Please write your note before saving.', 'err');
    const row = { title: n.title.trim(), note_date: n.note_date, note_type: n.note_type, content: n.note_type === 'note' ? n.content.trim() : '', checklist: n.note_type === 'todo' ? n.checklist : [], updated_at: new Date().toISOString() };
    const res = n._new ? await SB.from('team_notepad').insert({ ...row, user_id: Auth.user.id }).select().single() : await SB.from('team_notepad').update(row).eq('id', n.id).select().single();
    if (res.error) return sbError(res.error, 'Could not save note');
    this.cur = JSON.parse(JSON.stringify(res.data)); const i = this.list.findIndex(x => x.id === res.data.id);
    if (i >= 0) this.list[i] = res.data; else this.list.unshift(res.data);
    this.drawList(); this.drawEditor(); if (!silent) toast('Note saved');
  },
  async remove() {
    if (!await confirmBox('Delete this note?')) return;
    const { error } = await SB.from('team_notepad').delete().eq('id', this.cur.id); if (error) return sbError(error);
    this.list = this.list.filter(x => x.id !== this.cur.id); this.cur = null; this.drawList(); this.drawEditor();
  },
  pdf(id) {
    const n = id ? this.list.find(x => x.id === id) : this.cur; if (!n) return;
    const body = n.note_type === 'todo'
      ? `<div style="margin-bottom:8px;color:#6E7387">${this.progress(n).d} of ${this.progress(n).t} tasks completed</div>` + (n.checklist || []).map(t => `<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid #EFECE6;font-size:12.5px">
          <span style="width:16px;height:16px;border:2px solid ${t.done ? '#16A34A' : '#9aa0b0'};background:${t.done ? '#16A34A' : '#fff'};color:#fff;border-radius:4px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;flex:none">${t.done ? '✓' : ''}</span>
          <span style="flex:1;${t.done ? 'text-decoration:line-through;color:#8a8f9f' : ''}">${esc(t.text)}</span><span style="font-size:11px;color:#6E7387">${t.priority || ''}${t.due ? ' · Due ' + fmtDDMMYY(t.due) : ''}</span></div>`).join('')
      : `<div style="white-space:pre-wrap;font-size:12.5px;line-height:1.7">${esc(n.content || '')}</div>`;
    PDF.make(PDF.sheet({ title: n.title, subtitle: `${n.note_type === 'todo' ? 'WORK TO-DO LIST' : 'REGULAR NOTEPAD'} · DATE: ${fmtDDMMYY(n.note_date)} · ${esc(Auth.name)}`, body, minH: false }),
      `Note_${n.note_date}_${n.title}`.slice(0, 80), { mode: 'pages' });
  },
};

/* ======================= SUBSALE REPORT ======================= */
const Subsale = {
  rows: [], agent: '', year: String(new Date().getFullYear()),
  async load() {
    let q = SB.from('subsale_reports').select('*').order('date_sold', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
    if (!Auth.isAdmin) q = q.eq('user_id', Auth.user.id);
    const { data, error } = await q; if (error) throw error; this.rows = data || []; return this.rows;
  },
  mine(r) { return r.user_id === Auth.user.id; },
  shown() { return this.rows.filter(r => !this.agent || r.agent_name === this.agent); },
  async render(el) {
    el.innerHTML = `<div class="page-actions"><div class="small muted" style="flex:1;min-width:240px">${Auth.isAdmin ? 'Admin view: all agents\' reports. You can delete any report and export the list.' : 'Your own subsale reports. Admin can view all agents\' reports.'}</div>
      ${Auth.isAdmin ? `<button class="btn" onclick="Subsale.excel()">${icon('sheet')} Download Excel</button><button class="btn" onclick="Subsale.pdf()">${icon('download')} Download PDF</button>` : ''}
      <button class="btn gold" onclick="Subsale.open()">${icon('plus')} Add Subsale Report</button></div><div id="ssBody">${loadingBox()}</div>`;
    try { await this.load(); this.draw(); } catch (e) { $('#ssBody').innerHTML = errorBox(e, 'Run the Supabase migration to create the subsale_reports table.'); }
  },
  draw() {
    const host = $('#ssBody'); if (!host) return; const rows = this.shown(); const now = new Date();
    const ym = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`, y = String(now.getFullYear());
    const mRows = rows.filter(r => (r.date_sold || '').startsWith(ym)), yRows = rows.filter(r => (r.date_sold || '').startsWith(y));
    const maRows = rows.filter(r => (r.date_approved || '').startsWith(ym)), yaRows = rows.filter(r => (r.date_approved || '').startsWith(y));
    const sum = a => a.reduce((s, r) => s + num(r.commission), 0);
    const agents = [...new Set(this.rows.map(r => r.agent_name).filter(Boolean))].sort();
    const stage = r => r.date_disbursed ? ['Disbursed', 'green'] : r.date_approved ? ['Loan Approved', 'blue'] : r.date_sold ? ['Sold', 'gold'] : ['Pending', ''];
    host.innerHTML = `<div class="grid g3" style="margin-bottom:16px">
        <div class="card stat"><div class="s-top"><span class="s-lbl">Total Commission This Month</span><span class="s-ic green">${icon('coins')}</span></div><div class="s-val">${money(sum(mRows))}</div><div class="s-sub">${now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} · <b>${mRows.length}</b> unit(s)</div></div>
        <div class="card stat"><div class="s-top"><span class="s-lbl">Total Approval This Month</span><span class="s-ic blue">${icon('check')}</span></div><div class="s-val">${money(sum(maRows))}</div><div class="s-sub">${now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} · <b>${maRows.length}</b> unit(s)</div></div>
        <div class="card stat"><div class="s-top"><span class="s-lbl">Total Commission This Year</span><span class="s-ic gold">${icon('trend')}</span></div><div class="s-val">${money(sum(yRows))}</div><div class="s-sub">${y} · <b>${yRows.length}</b> unit(s)</div></div>
        <div class="card stat"><div class="s-top"><span class="s-lbl">Total Approval This Year</span><span class="s-ic blue">${icon('check')}</span></div><div class="s-val">${money(sum(yaRows))}</div><div class="s-sub">${y} · <b>${yaRows.length}</b> unit(s)</div></div>
        <div class="card stat"><div class="s-top"><span class="s-lbl">Pipeline</span><span class="s-ic navy">${icon('report')}</span></div><div class="s-val">${rows.filter(r => !r.date_disbursed).length}</div><div class="s-sub">awaiting disbursement · <b>${rows.length}</b> total</div></div></div>
      <div class="card"><div class="card-h"><h3>Reports</h3>${Auth.isAdmin ? `<select class="select" style="width:auto;height:34px" onchange="Subsale.agent=this.value;Subsale.draw()"><option value="">All agents</option>${agents.map(a => `<option ${this.agent === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}</div>
      ${rows.length ? `<div class="table-wrap"><table class="tbl"><thead><tr>${Auth.isAdmin ? '<th>Agent</th>' : ''}<th>Full Address</th><th class="num">Total Comm.</th><th>Date Sold</th><th>Loan Approved</th><th>Disbursed</th><th>Stage</th><th>Note</th><th></th></tr></thead><tbody>
      ${rows.map(r => { const [s, c] = stage(r); return `<tr>${Auth.isAdmin ? `<td>${esc(r.agent_name || '—')}</td>` : ''}<td><b>${esc(r.address)}</b></td><td class="num"><b>${money(r.commission)}</b></td><td>${fmtDDMMYY(r.date_sold)}</td><td>${fmtDDMMYY(r.date_approved)}</td><td>${fmtDDMMYY(r.date_disbursed)}</td>
        <td><span class="badge ${c}">${s}</span></td><td class="small" style="max-width:220px">${esc(r.note || '—')}</td>
        <td class="nowrap">${this.mine(r) ? `<button class="icon-btn sm" onclick="Subsale.open('${r.id}')">${icon('edit', 'sm')}</button>` : ''}${this.mine(r) || Auth.isAdmin ? `<button class="icon-btn sm del" onclick="Subsale.remove('${r.id}')">${icon('trash', 'sm')}</button>` : ''}</td></tr>`; }).join('')}
      </tbody><tfoot><tr>${Auth.isAdmin ? '<td></td>' : ''}<td>Total</td><td class="num">${money(sum(rows))}</td><td colspan="6"></td></tr></tfoot></table></div>` : `<div class="empty">${icon('report')}<h3>No subsale reports yet</h3></div>`}</div>`;
  },
  open(id) {
    const r = id ? this.rows.find(x => x.id === id) : null; if (r && !this.mine(r)) return;
    openModal({
      title: r ? 'Edit Subsale Report' : 'New Subsale Report',
      body: `<form id="ssForm" class="form-grid" onsubmit="event.preventDefault();Subsale.save('${r?.id || ''}')">
        <div class="field full"><label>Full Address *</label><input class="input" name="address" required value="${esc(r?.address || '')}" placeholder="Full property address / unit"></div>
        <div class="field"><label>Total Commission (RM) *</label><input class="input" name="commission" type="number" min="0" step="0.01" required value="${esc(r?.commission ?? '')}"></div>
        <div class="field"><label>Date Sold</label><input class="input" name="date_sold" type="date" value="${esc(r?.date_sold || '')}"></div>
        <div class="field"><label>Date Loan Approved</label><input class="input" name="date_approved" type="date" value="${esc(r?.date_approved || '')}"></div>
        <div class="field"><label>Date Disbursed</label><input class="input" name="date_disbursed" type="date" value="${esc(r?.date_disbursed || '')}"></div>
        <div class="field full"><label>Note</label><textarea class="textarea" name="note" rows="3" placeholder="Additional notes">${esc(r?.note || '')}</textarea></div></form>`,
      foot: `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" onclick="$('#ssForm').requestSubmit()">Save Report</button>`,
    });
  },
  async save(id) {
    const f = Object.fromEntries(new FormData($('#ssForm')).entries());
    const row = { address: f.address.trim(), commission: num(f.commission), date_sold: f.date_sold || null, date_approved: f.date_approved || null, date_disbursed: f.date_disbursed || null, note: f.note.trim() || null };
    const res = id ? await SB.from('subsale_reports').update(row).eq('id', id) : await SB.from('subsale_reports').insert({ ...row, user_id: Auth.user.id, agent_name: Auth.name });
    if (res.error) return sbError(res.error, 'Could not save report');
    closeModal(); await this.load(); this.draw(); toast('Report saved');
  },
  async remove(id) {
    const r = this.rows.find(x => x.id === id); if (!r || !(this.mine(r) || Auth.isAdmin)) return;
    if (!await confirmBox(`Delete subsale report for <b>${esc(r.address)}</b>${this.mine(r) ? '' : ` by ${esc(r.agent_name)}`}?`)) return;
    const { error } = await SB.from('subsale_reports').delete().eq('id', id); if (error) return sbError(error);
    this.rows = this.rows.filter(x => x.id !== id); this.draw(); toast('Report deleted');
  },
  headers: ['Agent', 'Full Address', 'Total Commission (RM)', 'Date Sold', 'Date Loan Approved', 'Date Disbursed', 'Note'],
  data() { return this.shown().map(r => [r.agent_name, r.address, fmt(r.commission), fmtDDMMYY(r.date_sold), fmtDDMMYY(r.date_approved), fmtDDMMYY(r.date_disbursed), r.note || '']); },
  excel() { if (!Auth.isAdmin) return; downloadXLS('Subsale-Report-' + todayISO(), 'DIAMOND TEAM – SUBSALE REPORT', this.headers, this.data()); },
  pdf() {
    if (!Auth.isAdmin) return; const total = this.shown().reduce((s, r) => s + num(r.commission), 0);
    PDF.make(PDF.sheet({ title: 'Subsale Report', subtitle: `${this.agent ? esc(this.agent) : 'All agents'} · ${this.shown().length} report(s) · Total commission ${money(total)}`, body: PDF.grid(this.headers, this.data()), minH: false }), 'Subsale-Report-' + todayISO(), { mode: 'pages' });
  },
};

/* ======================= MY CLIENT ======================= */
const CLIENT_CATS = ['Tenant', 'Owner Rental', 'Buyer', 'Owner Subsale', 'Potential Client'];
const CAT_COLOR = { Tenant: 'blue', 'Owner Rental': 'gold', Buyer: 'green', 'Owner Subsale': 'navy', 'Potential Client': '' };
const Clients = {
  rows: [], cat: '', q: '',
  async load() {
    const { data, error } = await SB.from('team_clients').select('id,user_id,client_name,category,phone,full_address,notes,document_name,document_path,created_at,updated_at').eq('user_id', Auth.user.id).order('updated_at', { ascending: false });
    if (error) throw error; this.rows = data || [];
  },
  async render(el) {
    el.innerHTML = `<div class="page-actions"><div class="search"><span>${icon('search')}</span><input class="input" placeholder="Search name / phone / address" value="${esc(this.q)}" oninput="Clients.q=this.value;Clients.draw()"></div>
      <button class="btn" onclick="Clients.excel()">${icon('sheet')} Client List (Excel)</button><button class="btn gold" onclick="Clients.open()">${icon('plus')} Add Client</button></div>
      <div class="row wrap" style="margin-bottom:14px;gap:6px">${['', ...CLIENT_CATS].map(c => `<button class="btn sm ${this.cat === c ? 'primary' : ''}" onclick="Clients.cat='${c}';Clients.render($('#page'))">${c || 'All'} <span class="badge" style="height:18px;margin-left:2px">${c ? this.rows.filter(r => r.category === c).length : this.rows.length}</span></button>`).join('')}</div>
      <div class="xs muted" style="margin-bottom:10px">${icon('shield', 'sm')} Private CRM · only your account can see these records.</div><div id="clBody">${loadingBox()}</div>`;
    try { await this.load(); el.querySelectorAll('.row.wrap .badge').forEach((b, i) => b.textContent = i ? this.rows.filter(r => r.category === CLIENT_CATS[i - 1]).length : this.rows.length); this.draw(); }
    catch (e) { $('#clBody').innerHTML = errorBox(e); }
  },
  draw() {
    const host = $('#clBody'); if (!host) return; const q = this.q.toLowerCase();
    const rows = this.rows.filter(r => (!this.cat || r.category === this.cat) && (!q || (r.client_name + ' ' + (r.phone || '') + ' ' + (r.full_address || '')).toLowerCase().includes(q)));
    host.innerHTML = rows.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(290px,1fr))">${rows.map(r => `<div class="card" style="padding:16px;display:flex;flex-direction:column;gap:8px">
        <div class="row"><span class="avatar">${esc(initials(r.client_name))}</span><div class="li-main" style="min-width:0"><b>${esc(r.client_name)}</b><div><span class="badge ${CAT_COLOR[r.category] || ''}">${esc(r.category)}</span></div></div></div>
        ${r.phone ? `<div class="small">${icon('phone', 'sm')} ${esc(r.phone)}</div>` : ''}${r.full_address ? `<div class="small muted">${icon('pin', 'sm')} ${esc(r.full_address)}</div>` : ''}
        ${r.notes ? `<div class="small" style="white-space:pre-wrap;background:var(--cream);padding:8px 10px;border-radius:8px">${esc(r.notes)}</div>` : ''}
        ${r.document_name ? `<button class="btn xs" style="align-self:flex-start" onclick="Clients.doc('${r.id}')">${icon('sheet', 'sm')} ${esc(r.document_name)}</button>` : ''}
        <div class="row mt-1" style="gap:6px;margin-top:auto">${r.phone ? `<a class="btn wa xs" target="_blank" rel="noopener" href="https://wa.me/${waNum(r.phone)}">${BRAND_ICONS.whatsapp} WhatsApp</a><a class="btn xs" href="tel:${esc(r.phone)}">${icon('phone', 'sm')} Call</a>` : ''}
          <div class="spacer"></div><button class="icon-btn sm" onclick="Clients.open('${r.id}')">${icon('edit', 'sm')}</button><button class="icon-btn sm del" onclick="Clients.remove('${r.id}')">${icon('trash', 'sm')}</button></div></div>`).join('')}</div>`
      : `<div class="card empty">${icon('users')}<h3>No client records${this.cat ? ' in ' + esc(this.cat) : ''}</h3></div>`;
  },
  open(id) {
    const r = id ? this.rows.find(x => x.id === id) : null;
    openModal({
      title: r ? 'Edit Client' : 'Add Client',
      body: `<form id="clForm" class="form-grid" onsubmit="event.preventDefault();Clients.save('${r?.id || ''}')">
        <div class="field"><label>Client Name *</label><input class="input" name="client_name" required value="${esc(r?.client_name || '')}"></div>
        <div class="field"><label>Category *</label><select class="select" name="category">${CLIENT_CATS.map(c => `<option ${(r?.category || this.cat || 'Buyer') === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Contact Number</label><input class="input" name="phone" type="tel" value="${esc(r?.phone || '')}"></div>
        <div class="field"><label>Full Address</label><input class="input" name="full_address" value="${esc(r?.full_address || '')}"></div>
        <div class="field full"><label>Notes / Remarks</label><textarea class="textarea" name="notes" rows="3">${esc(r?.notes || '')}</textarea></div>
        <div class="field full"><label>Upload File / Document (optional)</label><input class="input" style="padding-top:8px" type="file" id="clDoc">${r?.document_name ? `<span class="hint">Current: ${esc(r.document_name)} — choose a new file to replace.</span>` : ''}</div></form>`,
      foot: `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" id="clSave" onclick="$('#clForm').requestSubmit()">Save Client</button>`,
    });
  },
  async save(id) {
    const f = Object.fromEntries(new FormData($('#clForm')).entries()); const file = $('#clDoc').files[0]; $('#clSave').disabled = true;
    const row = { client_name: f.client_name.trim(), category: f.category, phone: f.phone.trim(), full_address: f.full_address.trim(), notes: f.notes.trim() };
    if (file) {
      const path = `${Auth.user.id}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error } = await SB.storage.from(DT_CONFIG.CLIENT_DOC_BUCKET).upload(path, file, { upsert: false });
      if (error) { $('#clSave').disabled = false; return sbError(error, 'Document upload failed'); }
      row.document_path = path; row.document_name = file.name;
    }
    const res = id ? await SB.from('team_clients').update(row).eq('id', id) : await SB.from('team_clients').insert({ ...row, user_id: Auth.user.id });
    if (res.error) { $('#clSave').disabled = false; return sbError(res.error, 'Could not save client'); }
    closeModal(); this.render($('#page')); toast('Client saved');
  },
  async remove(id) {
    if (!await confirmBox('Delete this client record?')) return;
    const { error } = await SB.from('team_clients').delete().eq('id', id); if (error) return sbError(error);
    this.rows = this.rows.filter(r => r.id !== id); this.draw();
  },
  async doc(id) {
    const r = this.rows.find(x => x.id === id); if (!r?.document_path) return;
    const { data, error } = await SB.storage.from(DT_CONFIG.CLIENT_DOC_BUCKET).createSignedUrl(r.document_path, 300);
    if (error) return sbError(error, 'Could not open document'); window.open(data.signedUrl, '_blank');
  },
  excel() {
    if (!this.rows.length) return toast('No client records to export yet.', 'err');
    const byName = (a, b) => a.client_name.localeCompare(b.client_name);
    downloadXLS('My-Client-List', 'MY CLIENT LIST', ['Name', 'Contact', 'Full Address', 'Notes / Remarks'], null,
      CLIENT_CATS.map(c => ({ title: c, rows: this.rows.filter(r => r.category === c).sort(byName).map(r => [r.client_name, r.phone, r.full_address, r.notes]) })));
  },
};
