/* =========================================================
   APP SHELL — auth, routing, dashboard, team & access, visitor mode
   ========================================================= */
const ROUTES = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid', group: 'Overview', sub: 'Your property hub at a glance', render: el => Dash.render(el) },
  { id: 'inventory', label: 'Property Inventory', icon: 'home', group: 'Property', sub: 'Browse, share and manage team stock', render: el => Inv.render(el) },
  { id: 'listing', label: 'Property Inventory Listing', icon: 'list', group: 'Property', sub: 'Live stock report linked to Property Inventory', render: el => PIL.render(el) },
  { id: 'eligibility', label: 'Buyer Eligibility', icon: 'checkCircle', group: 'Calculators', sub: 'Indicative loan affordability — not a bank approval', render: el => Elig.render(el) },
  { id: 'estimator', label: 'Buyer Cost Estimator', icon: 'calc', group: 'Calculators', sub: 'Itemised buyer cost & cashback statement', render: el => Est.render(el) },
  { id: 'owner', label: 'Owner Cost Calculator', icon: 'wallet', group: 'Calculators', sub: "Owner's balance after settlement costs & bills", render: el => Owner.render(el) },
  { id: 'marketing', label: 'Marketing Tracker', icon: 'megaphone', group: 'Sales & Marketing', sub: 'Automatic listing share activity', render: el => Marketing.render(el) },
  { id: 'subsale', label: 'Subsale Report', icon: 'report', group: 'Sales & Marketing', sub: 'Sold units & commission progress', render: el => Subsale.render(el) },
  { id: 'clients', label: 'My Client', icon: 'users', group: 'Sales & Marketing', sub: 'Your private client records', render: el => Clients.render(el) },
  { id: 'reminders', label: 'Reminder', icon: 'bell', group: 'Productivity', sub: 'Viewings, rental payments, renewals & meetings', render: el => Reminders.render(el) },
  { id: 'diary', label: 'Team Diary', icon: 'calendar', group: 'Productivity', sub: 'Hourly planner & monthly calendar', render: el => Diary.render(el) },
  { id: 'notepad', label: 'My Notepad', icon: 'note', group: 'Productivity', sub: 'Private notes & work to-do lists', render: el => Notes.render(el) },
  { id: 'team', label: 'Team & Access', icon: 'shield', group: 'Administration', admin: true, sub: 'Register and manage team accounts', render: el => Team.render(el) },
];

const APP = {
  route: 'dashboard', visitor: false, installEvt: null,
  routes() { return ROUTES.filter(r => !r.admin || Auth.isAdmin); },
  current() { return this.routes().find(r => r.id === this.route) || ROUTES[0]; },

  /* ---------- boot ---------- */
  async boot() {
    document.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (a && a.dataset.act === 'closeModal') closeModal(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.installEvt = e; $$('.install-btn').forEach(b => b.classList.remove('hidden')); });
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/service-worker.js').catch(err => console.warn('SW', err));

    if (ShareCtx.phone || ShareCtx.listing) return this.startVisitor();

    const { data: { session } } = await SB.auth.getSession();
    if (session?.user) await this.loadProfile(session.user); else this.showLogin();
    SB.auth.onAuthStateChange(async (event, s) => {
      if (event === 'SIGNED_OUT') { Auth.user = Auth.profile = null; this.showLogin(); }
      else if (event === 'PASSWORD_RECOVERY' && s?.user) { Auth.user = s.user; this.showLogin('change', 'Set a new password for your account.'); }
    });
  },
  async loadProfile(user) {
    Auth.user = user;
    const { data: profile, error } = await selectProfiles(PROFILE_COLS, q => q.eq('id', user.id).maybeSingle());
    if (error || !profile) { await SB.auth.signOut(); return this.showLogin('login', error ? 'Profile lookup failed: ' + error.message : 'This account has no team profile. Please contact the Admin.'); }
    if (!profile.is_active) { await SB.auth.signOut(); return this.showLogin('login', 'This account is inactive. Please contact the Admin.'); }
    Auth.profile = profile;
    if (profile.must_change_password) return this.showLogin('change', 'Your account requires a new password before you can continue.');
    this.startApp();
  },

  /* ---------- login ---------- */
  showLogin(panel = 'login', msg = '') {
    document.body.className = ''; closeModal();
    const feat = [['home', 'Shared team property inventory'], ['calc', 'Buyer & owner cost calculators'], ['megaphone', 'Marketing tracker & share links'], ['bell', 'Reminders with WhatsApp messages']];
    $('#app').innerHTML = `<div class="login">
      <div class="login-brand">
        <div class="lb-top brand">${logoMark({ tree: '#fff', branch: '#2C3E91', ground: '#C9A24B' })}<div class="bt"><b style="color:#fff">PROPERTY MANAGEMENT</b><span style="color:var(--gold)">DIAMOND TEAM</span></div></div>
        <div class="lb-mid"><h2>Every listing, client and deal — <em>in one place.</em></h2>
          <p>The private workspace for Diamond Team agents. Manage stock, prepare buyer & owner estimates, track marketing and never miss an appointment.</p>
          <div class="lb-feat">${feat.map(([i, t]) => `<div>${icon(i)}${t}</div>`).join('')}</div></div>
        <div class="lb-foot">© ${new Date().getFullYear()} Diamond Team · Property Management</div>
      </div>
      <div class="login-form"><div class="login-box">
        <div class="login-logo">${lockup()}</div>
        ${panel === 'login' ? `
        <h1>Team Sign In</h1><p class="sub">Sign in using your registered Diamond Team account.</p>
        <form id="loginForm" onsubmit="event.preventDefault();APP.signIn()">
          <div class="field"><label>Email address</label><input class="input" id="lgEmail" type="email" autocomplete="username" required placeholder="name@email.com"></div>
          <div class="field"><label>Password</label><div class="pw-wrap"><input class="input" id="lgPass" type="password" autocomplete="current-password" required placeholder="Enter password">
            <button type="button" onclick="const i=$('#lgPass');i.type=i.type==='password'?'text':'password'" aria-label="Show password">${icon('eye')}</button></div></div>
          <button class="btn primary block" style="height:46px;margin-top:6px" id="lgBtn">Sign In</button>
        </form>
        <div class="row mt-2" style="justify-content:center"><button class="btn ghost sm" onclick="APP.forgot()">Forgot password?</button></div>`
        : `<h1>Change Your Password</h1><p class="sub">${esc(msg || 'Choose a new password.')}</p>
        <form id="cpForm" onsubmit="event.preventDefault();APP.firstPassword()">
          <div class="field"><label>New password</label><input class="input" id="cpNew" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></div>
          <div class="field"><label>Confirm new password</label><input class="input" id="cpConfirm" type="password" minlength="8" autocomplete="new-password" required placeholder="Re-enter new password"></div>
          <button class="btn primary block" style="height:46px">Update Password</button></form>
        <div class="row mt-2" style="justify-content:center"><button class="btn ghost sm" onclick="SB.auth.signOut()">Cancel & sign out</button></div>`}
        <p id="lgMsg" class="small center" style="color:var(--red);min-height:20px">${panel === 'login' ? esc(msg) : ''}</p>
        <div class="login-note">${icon('info')}<span>Visitors don't need an account — ask your agent for a shared listing link.</span></div>
        <button class="btn ghost sm block mt-2 install-btn ${this.installEvt ? '' : 'hidden'}" onclick="APP.install()">${icon('smartphone')} Install app on this device</button>
      </div></div></div>`;
  },
  async signIn() {
    const btn = $('#lgBtn'); btn.disabled = true; btn.textContent = 'Signing in…'; $('#lgMsg').textContent = '';
    const { data, error } = await SB.auth.signInWithPassword({ email: $('#lgEmail').value.trim(), password: $('#lgPass').value });
    btn.disabled = false; btn.textContent = 'Sign In';
    if (error) { $('#lgMsg').textContent = error.message || 'Unable to sign in.'; return; }
    await this.loadProfile(data.user);
  },
  async forgot() {
    const email = $('#lgEmail').value.trim(); if (!email) { $('#lgMsg').textContent = 'Enter your email address first.'; $('#lgEmail').focus(); return; }
    const { error } = await SB.auth.resetPasswordForEmail(email, { redirectTo: BASE_URL() });
    $('#lgMsg').style.color = error ? 'var(--red)' : 'var(--green)';
    $('#lgMsg').textContent = error ? error.message : 'If this email belongs to an account, a password reset email has been sent.';
  },
  async firstPassword() {
    const p = $('#cpNew').value, c = $('#cpConfirm').value, m = $('#lgMsg');
    if (p.length < 8) return m.textContent = 'Use at least 8 characters.';
    if (p !== c) return m.textContent = 'The passwords do not match.';
    const { error } = await SB.auth.updateUser({ password: p }); if (error) return m.textContent = error.message;
    const { error: e2 } = await SB.rpc('lubuk_complete_password_change');
    if (e2) return m.textContent = 'Password changed, but the profile update failed. Please contact the Admin.';
    toast('Password updated'); await this.loadProfile(Auth.user);
  },

  /* ---------- app shell ---------- */
  startApp() {
    const p = Auth.profile; const groups = [...new Set(this.routes().map(r => r.group))];
    $('#app').innerHTML = `<div class="shell">
      <aside class="sidebar">
        <div class="brand">${logoMark({ tree: '#fff', branch: '#18214F', ground: '#C9A24B' })}<div class="bt"><b>PROPERTY MANAGEMENT</b><span>DIAMOND TEAM</span></div></div>
        <nav class="nav">${groups.map(g => `<div class="nav-group">${g}</div>${this.routes().filter(r => r.group === g).map(r => `<a href="#/${r.id}" data-r="${r.id}">${icon(r.icon)}<span>${r.label}</span>${r.id === 'reminders' ? '<span class="cnt hidden" id="navRemCnt"></span>' : ''}</a>`).join('')}`).join('')}
          <a href="javascript:void 0" class="install-btn ${this.installEvt ? '' : 'hidden'}" onclick="APP.install()">${icon('smartphone')}<span>Install App</span></a></nav>
        <div class="side-user"><span class="avatar">${esc(initials(p.full_name))}</span><div style="flex:1;min-width:0"><div class="nm">${esc(p.full_name)}</div><div class="rl">${esc(Auth.roleLabel)}</div></div>
          <button class="icon-btn sm" title="Change password" onclick="APP.changePassword()">${icon('key', 'sm')}</button><button class="icon-btn sm" title="Sign out" onclick="APP.signOut()">${icon('logout', 'sm')}</button></div>
      </aside>
      <div class="scrim" onclick="document.body.classList.remove('nav-open')"></div>
      <div class="main">
        <header class="topbar">
          <button class="icon-btn menu-btn" onclick="document.body.classList.toggle('nav-open')" aria-label="Menu">${icon('menu')}</button>
          <div class="ttl"><h1 id="pgTitle"></h1><p id="pgSub"></p></div>
          <button class="icon-btn bell" title="Due reminders" onclick="APP.bellClick()">${icon('bell')}<span class="dot hidden" id="bellDot"></span></button>
          <span class="badge ${Auth.isAdmin ? 'gold' : 'navy'}" style="display:none" id="roleBadge">${esc(Auth.isAdmin ? 'ADMIN' : 'AGENT')}</span>
          <button class="avatar" style="border:0;cursor:pointer" title="${esc(p.full_name)}" onclick="APP.userMenu()">${esc(initials(p.full_name))}</button>
        </header>
        <main class="page" id="page"></main>
      </div>
      <nav class="bottom-nav">
        <a href="#/dashboard" data-r="dashboard">${icon('grid')}Home</a><a href="#/inventory" data-r="inventory">${icon('home')}Inventory</a>
        <a href="javascript:void 0" class="add" onclick="APP.go('inventory');setTimeout(()=>Inv.openForm(),50)"><span class="fab">${icon('plus')}</span><em>Add</em></a>
        <a href="#/reminders" data-r="reminders">${icon('bell')}Reminder</a><a href="javascript:void 0" onclick="document.body.classList.add('nav-open')">${icon('menu')}Menu</a>
      </nav></div>`;
    if (innerWidth > 700) $('#roleBadge').style.display = '';
    window.onhashchange = () => this.fromHash();
    Bus.on(topic => {
      if (topic === 'properties') { if (this.route === 'inventory') Inv.renderResults(); else if (this.route === 'listing') PIL.renderTable(); else if (this.route === 'dashboard') Dash.render($('#page')); }
      if (topic === 'reminders') { APP.setBell(Reminders.due().length); }
    });
    Props.load(); Props.subscribe(); Reminders.start();
    this.fromHash();
  },
  fromHash() {
    const id = (location.hash.match(/^#\/([\w-]+)/) || [])[1] || 'dashboard';
    this.route = this.routes().some(r => r.id === id) ? id : 'dashboard'; this.rerender();
  },
  go(id) { if (location.hash === '#/' + id) this.rerender(); else location.hash = '#/' + id; },
  rerender() {
    if (this.visitor) return Visitor.render();
    const r = this.current(); const el = $('#page'); if (!el) return;
    document.body.classList.remove('nav-open');
    $$('[data-r]').forEach(a => a.classList.toggle('on', a.dataset.r === r.id));
    $('#pgTitle').textContent = r.label; $('#pgSub').textContent = r.sub; document.title = r.label + ' · Diamond Team';
    const y = el.dataset.r === r.id ? scrollY : 0; el.dataset.r = r.id;
    r.render(el); if (!y) scrollTo(0, 0);
  },
  setBell(n) {
    const d = $('#bellDot'), c = $('#navRemCnt');
    [d, c].forEach(x => { if (!x) return; x.textContent = n; x.classList.toggle('hidden', !n); });
  },
  bellClick() { const due = Reminders.due(); if (due.length) Reminders.popup(due, true); else { toast('No reminders due right now', 'info'); this.go('reminders'); } },
  userMenu() {
    const p = Auth.profile;
    openModal({
      title: 'My Account',
      body: `<div class="row" style="margin-bottom:16px"><span class="avatar" style="width:52px;height:52px;font-size:18px">${esc(initials(p.full_name))}</span>
        <div><h3>${esc(p.full_name)}</h3><div class="small muted">${esc(Auth.roleLabel)}${p.ren_number ? ' · ' + esc(p.ren_number) : ''}</div><div class="small muted">${esc(Auth.user.email || '')} · ${esc(p.phone || '')}</div></div></div>
        <div class="grid" style="gap:8px">
          <button class="btn block" onclick="APP.changePassword()">${icon('key')} Change Password</button>
          <button class="btn block install-btn ${this.installEvt ? '' : 'hidden'}" onclick="APP.install()">${icon('smartphone')} Install App</button>
          <button class="btn block" onclick="APP.iosHint()">${icon('info')} How to install on iPhone</button>
          <button class="btn danger block" onclick="APP.signOut()">${icon('logout')} Sign Out</button></div>`,
    });
  },
  changePassword() {
    openModal({
      title: 'Change Password',
      body: `<form id="pwForm" class="grid" style="gap:12px" onsubmit="event.preventDefault();APP.savePassword()">
        <div class="field"><label>Current password</label><input class="input" id="pwCur" type="password" autocomplete="current-password" required></div>
        <div class="field"><label>New password</label><input class="input" id="pwNew" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></div>
        <div class="field"><label>Confirm new password</label><input class="input" id="pwCon" type="password" minlength="8" autocomplete="new-password" required></div>
        <p id="pwMsg" class="small" style="color:var(--red);margin:0"></p></form>`,
      foot: `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" id="pwBtn" onclick="$('#pwForm').requestSubmit()">Update Password</button>`,
    });
  },
  async savePassword() {
    const cur = $('#pwCur').value, n = $('#pwNew').value, c = $('#pwCon').value, m = $('#pwMsg');
    if (n.length < 8) return m.textContent = 'Use at least 8 characters.';
    if (n !== c) return m.textContent = 'The new passwords do not match.';
    if (n === cur) return m.textContent = 'Choose a password different from the current one.';
    $('#pwBtn').disabled = true;
    const chk = await SB.auth.signInWithPassword({ email: Auth.user.email, password: cur });
    if (chk.error) { $('#pwBtn').disabled = false; return m.textContent = 'Current password is incorrect.'; }
    const { error } = await SB.auth.updateUser({ password: n });
    if (error) { $('#pwBtn').disabled = false; return m.textContent = error.message; }
    closeModal(); toast('Password changed successfully');
  },
  async signOut() { closeModal(); clearInterval(Reminders.timer); await SB.auth.signOut(); location.hash = ''; },
  async install() {
    if (this.installEvt) { this.installEvt.prompt(); const r = await this.installEvt.userChoice; if (r.outcome === 'accepted') { this.installEvt = null; $$('.install-btn').forEach(b => b.classList.add('hidden')); } }
    else this.iosHint();
  },
  iosHint() {
    openModal({
      title: 'Install on your phone', body: `<div class="grid" style="gap:14px">
        <div><h4>iPhone / iPad (Safari)</h4><ol class="small" style="margin:6px 0 0;padding-left:18px;line-height:1.8"><li>Open this website in <b>Safari</b>.</li><li>Tap the <b>Share</b> button ${icon('share', 'sm')}.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol></div>
        <div><h4>Android (Chrome)</h4><ol class="small" style="margin:6px 0 0;padding-left:18px;line-height:1.8"><li>Open the ⋮ menu.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li></ol></div></div>`,
    });
  },

  /* ---------- visitor ---------- */
  async startVisitor() {
    this.visitor = true; document.title = 'Property Listings · Diamond Team';
    Bus.on(t => t === 'properties' && $('#page') && Inv.renderResults());
    Visitor.render(); await Props.load({ publicMode: true });
    if (ShareCtx.listing && Props.get(ShareCtx.listing)) { const p = Props.get(ShareCtx.listing); Inv.mode = Props.isRental(p) ? 'rent' : 'buy'; Visitor.render(); Inv.view(p.id); }
  },
};

const Visitor = {
  render() {
    const ag = sharingAgent();
    $('#app').innerHTML = `<div class="visitor-top"><div class="brand">${logoMark()}<div class="bt"><b>PROPERTY MANAGEMENT</b><span>DIAMOND TEAM</span></div></div><div class="spacer"></div>
        <button class="btn sm ghost install-btn ${APP.installEvt ? '' : 'hidden'}" onclick="APP.install()">${icon('smartphone', 'sm')} Install</button>
        <a class="btn sm" href="${esc(BASE_URL())}">${icon('user', 'sm')} Team Sign In</a></div>
      <div class="visitor-hero"><h1>Find your next property</h1><p>${ag.name ? `Listings shared by <b style="color:#fff">${esc(ag.name)}</b> · Diamond Team` : 'Curated listings by Diamond Team'}</p></div>
      <div class="visitor-wrap" style="margin-top:-36px;position:relative;z-index:2">
        ${ag.phone ? `<div class="agent-strip" style="box-shadow:var(--shadow)"><span class="avatar navy">${esc(initials(ag.name || 'DT'))}</span><div style="flex:1"><b>${esc(ag.name || 'Diamond Team Agent')}</b><div class="xs muted">Your property agent</div></div>
          <a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/${esc(ag.phone)}?text=${encodeURIComponent('HI, I AM INTERESTED IN YOUR PROPERTY LISTINGS.')}">${BRAND_ICONS.whatsapp} Contact Agent</a></div>` : ''}
        <div id="page"></div></div>`;
    Inv.render($('#page'));
  },
};

/* ---------------- DASHBOARD ---------------- */
const Dash = {
  extra: { appts: [], shares: [], loadedAt: 0 },
  async loadExtra() {
    if (Date.now() - this.extra.loadedAt < 30000) return;
    const today = todayISO(); const in30 = toISODate(new Date(Date.now() + 30 * 864e5)); const monthStart = today.slice(0, 8) + '01';
    const [diary, rem, mk] = await Promise.all([
      SB.from('team_diary').select('id,entry_type,entry_date,entry_time,title,location,person').eq('user_id', Auth.user.id).gte('entry_date', today).lte('entry_date', in30).order('entry_date').order('entry_time'),
      Reminders.loaded ? Promise.resolve() : Reminders.load().catch(() => { }),
      (() => { let q = SB.from('marketing_tracker_activities').select('user_id,agent,platform,property_title,shared_at').gte('shared_at', monthStart).order('shared_at', { ascending: false }).limit(2000); if (!Auth.isAdmin) q = q.eq('user_id', Auth.user.id); return q; })(),
    ]);
    const appts = (diary.data || []).filter(e => e.entry_type !== 'Daily Note' && e.entry_type !== 'Personal Task').map(e => ({ date: e.entry_date, time: String(e.entry_time).slice(0, 5), title: e.title, type: e.entry_type, where: e.location || e.person || '' }));
    (Reminders.items || []).filter(r => (r.type === 'Appointment Viewing' || r.type === 'Team Meeting') && r.date >= today && r.date <= in30)
      .forEach(r => appts.push({ date: r.date, time: r.time, title: r.title, type: r.type === 'Team Meeting' ? 'Team Meeting' : 'Viewing', where: r.venue || (r.names || [])[1] || '' }));
    appts.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    this.extra = { appts, shares: (mk.data || []).filter(r => Auth.isAdmin || r.user_id === Auth.user.id), loadedAt: Date.now() };
  },
  async render(el) {
    this.draw(el); try { await this.loadExtra(); if (APP.route === 'dashboard') this.draw(el); } catch (e) { console.warn(e); }
  },
  draw(el) {
    const vis = Props.visible(); const mine = vis.filter(p => p.is_mine);
    const sub = vis.filter(p => !Props.isRental(p)).length, ren = vis.length - sub; const avail = vis.filter(p => (p.status || 'Available') === 'Available').length;
    const { appts, shares } = this.extra; const due = Reminders.due();
    const plat = Object.keys(PLATFORMS).map(k => ({ k, n: shares.filter(s => s.platform === k).length })); const maxP = Math.max(1, ...plat.map(x => x.n));
    const hr = new Date().getHours(); const greet = hr < 12 ? 'Selamat pagi' : hr < 15 ? 'Selamat tengah hari' : hr < 19 ? 'Selamat petang' : 'Selamat malam';
    const L = DT_CONFIG.LIMITS;
    el.innerHTML = `<div class="hero"><div class="row" style="flex:1"><div><h2>${greet}, ${esc((Auth.profile.full_name || '').split(' ')[0])} 👋</h2><p>${new Date().toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${esc(Auth.roleLabel)}</p></div></div>
        <div class="row wrap"><button class="btn gold" onclick="APP.go('inventory');setTimeout(()=>Inv.openForm(),50)">${icon('plus')} Add Property</button><button class="btn" style="background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.2)" onclick="Inv.shareInventoryLink()">${icon('link')} Share Inventory</button></div></div>
      ${due.length ? `<div class="install-banner" style="cursor:pointer" onclick="Reminders.popup(Reminders.due(),true)">${icon('bell')}<span style="flex:1"><b>${due.length} reminder${due.length > 1 ? 's' : ''} due</b> — tap to send WhatsApp messages.</span>${icon('chevR')}</div>` : ''}
      ${APP.installEvt ? `<div class="install-banner">${icon('smartphone')}<span style="flex:1">Install this app on your phone for one-tap access.</span><button class="btn sm gold" onclick="APP.install()">Install</button></div>` : ''}
      <div class="grid g4" style="margin-bottom:18px">
        <div class="card stat" style="cursor:pointer" onclick="APP.go('inventory')"><div class="s-top"><span class="s-lbl">Property Listings</span><span class="s-ic navy">${icon('building')}</span></div><div class="s-val">${Props.loaded ? vis.length : '…'}</div><div class="s-sub"><span>Subsale <b>${sub}</b>/${L.subsale}</span><span>Rental <b>${ren}</b>/${L.rental}</span></div></div>
        <div class="card stat" style="cursor:pointer" onclick="Inv.mine=true;APP.go('inventory')"><div class="s-top"><span class="s-lbl">My Listings</span><span class="s-ic gold">${icon('home')}</span></div><div class="s-val">${Props.loaded ? mine.length : '…'}</div><div class="s-sub"><span>Available <b>${mine.filter(p => (p.status || 'Available') === 'Available').length}</b></span><span>Team available <b>${avail}</b></span></div></div>
        <div class="card stat" style="cursor:pointer" onclick="APP.go('diary')"><div class="s-top"><span class="s-lbl">Upcoming Appointments</span><span class="s-ic blue">${icon('calendar')}</span></div><div class="s-val">${appts.length}</div><div class="s-sub"><span>Next 30 days</span>${appts[0] ? `<span>Next: <b>${fmtDDMMYY(appts[0].date)}</b></span>` : ''}</div></div>
        <div class="card stat" style="cursor:pointer" onclick="APP.go('marketing')"><div class="s-top"><span class="s-lbl">Marketing Activities</span><span class="s-ic green">${icon('megaphone')}</span></div><div class="s-val">${shares.length}</div><div class="s-sub"><span>${Auth.isAdmin ? 'Team' : 'My'} shares this month</span></div></div>
      </div>
      <div class="grid g2">
        <div class="card"><div class="card-h"><h3>Upcoming Appointments</h3><button class="btn sm ghost" onclick="APP.go('diary')">Open diary ${icon('chevR', 'sm')}</button></div>
          ${appts.length ? appts.slice(0, 6).map(a => { const d = new Date(a.date + 'T12:00:00'); return `<div class="list-item"><div class="date-chip"><b>${MONTHS[d.getMonth()]}</b><span>${d.getDate()}</span></div><div class="li-main"><div class="li-t">${esc(a.title)}</div><div class="li-s">${fmtTime(a.time)} · ${esc(a.type)}${a.where ? ' · ' + esc(a.where) : ''}</div></div></div>`; }).join('')
        : `<div class="empty small">${icon('calendar')}<p>No appointments in the next 30 days.</p><button class="btn sm" onclick="APP.go('diary')">${icon('plus', 'sm')} Add to diary</button></div>`}</div>
        <div class="card"><div class="card-h"><h3>Recently Added Properties</h3><button class="btn sm ghost" onclick="APP.go('inventory')">View all ${icon('chevR', 'sm')}</button></div>
          ${vis.slice(0, 5).map(p => `<div class="list-item" style="cursor:pointer" onclick="Inv.view('${p.id}')">${Props.ordered(p)[0] ? `<img src="${esc(Props.ordered(p)[0])}" style="width:56px;height:42px;border-radius:8px;object-fit:cover" alt="">` : '<div style="width:56px;height:42px;border-radius:8px;background:var(--line-2)"></div>'}
            <div class="li-main"><div class="li-t">${esc(p.title)}</div><div class="li-s">${esc(p.location)}${Auth.isAdmin && p.owner_name ? ' · ' + esc(p.owner_name) : ''}</div></div><b class="small nowrap">${RM0(p.price)}</b></div>`).join('') || `<div class="empty small">${icon('home')}<p>No property stock yet. Add your first listing.</p></div>`}</div>
        <div class="card"><div class="card-h"><h3>Marketing This Month</h3><span class="small muted">${Auth.isAdmin ? 'All agents' : 'My shares'}</span></div><div class="card-b">
          ${plat.map(x => `<div class="bar-row"><span>${PLATFORMS[x.k].label}</span><div class="bar"><i style="width:${x.n / maxP * 100}%;background:${PLATFORMS[x.k].color}"></i></div><b class="right">${x.n}</b></div>`).join('')}
          ${shares[0] ? `<div class="xs muted mt-2">Latest: ${esc(shares[0].agent)} shared <b>${esc(shares[0].property_title)}</b> to ${esc(PLATFORMS[shares[0].platform]?.label || shares[0].platform)} · ${ago(new Date(shares[0].shared_at).getTime())}</div>` : ''}</div></div>
        <div class="card"><div class="card-h"><h3>System Rules</h3></div><div class="card-b small" style="display:grid;gap:9px">
          ${['One property can only be registered once (address & photo check).', 'Every member sees all team listings; only the owner or Admin can edit/delete.', 'Only Admin can see who originally registered a listing. Agents and visitors only see the agent who shares it.', `Each listing requires ${L.minPhotos}–${L.maxPhotos} photos.`, 'Client contacts, notes, diary and reminders are private to the account owner.', 'Sold listings are hidden after 6 months, rented after 3 months.']
        .map(t => `<div class="row" style="align-items:flex-start;gap:8px">${icon('checkCircle', 'sm')}<span>${t}</span></div>`).join('')}</div></div>
      </div>`;
  },
};

/* ---------------- TEAM & ACCESS (Admin / Senior Manager) ---------------- */
const POSITIONS = ['Agent', 'Senior Agent', 'Team Leader', 'Senior Manager'];
const Team = {
  members: [],
  async render(el) {
    if (!Auth.isAdmin) { el.innerHTML = `<div class="card empty">${icon('shield')}<h3>Admin / Senior Manager only</h3><p>Contact your Admin for account changes. You can change your own password from the account menu.</p></div>`; return; }
    el.innerHTML = `<div class="page-actions"><div class="small muted" style="flex:1;min-width:240px">Register new team members and manage their access. New members must change their initial password on first login.</div>
      <button class="btn gold" onclick="Team.openRegister()">${icon('plus')} Register New Member</button></div>
      <div class="card"><div class="card-h"><h3>Team Directory</h3><span class="badge navy" id="tmCount"></span></div><div id="tmBody">${loadingBox()}</div></div>
      <div class="card mt-3"><div class="card-h"><h3>Move old data into Supabase</h3><span class="badge gold">One-time</span></div><div class="card-b small" id="migrate"></div></div>`;
    this.load(); this.drawMigrate();
  },
  async load() {
    const { data, error } = await selectProfiles('id, full_name, phone, ren_number, role, position, is_active', q => q.order('full_name'));
    if (error) { $('#tmBody').innerHTML = errorBox(error); return; }
    this.members = data || []; $('#tmCount').textContent = `${this.members.length} MEMBERS`;
    $('#tmBody').innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Team Member</th><th>Position</th><th>System Role</th><th>WhatsApp</th><th>REN</th><th>Status</th><th></th></tr></thead><tbody>
      ${this.members.map(m => `<tr><td><div class="row"><span class="avatar sm ${m.role === 'Admin' ? '' : 'navy'}">${esc(initials(m.full_name))}</span><b>${esc(m.full_name || '—')}</b>${m.id === Auth.user.id ? '<span class="badge">You</span>' : ''}</div></td>
        <td>${esc(m.role === 'Admin' && (!m.position || m.position === 'Agent') ? 'Senior Manager' : m.position || m.role || 'Agent')}</td><td><span class="badge ${m.role === 'Admin' ? 'gold' : 'navy'}">${esc(m.role || 'Agent')}</span></td>
        <td>${m.phone ? `<a href="https://wa.me/${waNum(m.phone)}" target="_blank" rel="noopener">${esc(m.phone)}</a>` : '—'}</td><td>${esc(m.ren_number || '—')}</td>
        <td><span class="badge ${m.is_active ? 'green' : 'red'}">${m.is_active ? 'Active' : 'Inactive'}</span></td>
        <td class="nowrap">${m.role === 'Admin' ? '' : m.is_active ? `<button class="btn xs" onclick="Team.deactivate('${m.id}')">Deactivate</button>` : `<button class="btn xs danger" onclick="Team.del('${m.id}')">${icon('trash', 'sm')} Delete</button>`}</td></tr>`).join('')}
      </tbody></table></div>`;
  },
  openRegister() {
    openModal({
      title: 'Register New Team Member', size: 'wide',
      body: `<form id="regForm" class="form-grid" autocomplete="off" onsubmit="event.preventDefault();Team.register()">
        <div class="field full"><label>Full Name *</label><input class="input" name="full_name" required maxlength="120"></div>
        <div class="field"><label>Position *</label><select class="select" name="position">${POSITIONS.map(p => `<option>${p}</option>`).join('')}</select><span class="hint">Senior Manager receives Admin access (Team & Access, all reports).</span></div>
        <div class="field"><label>REN Number (optional)</label><input class="input" name="ren_number" maxlength="40" placeholder="REN 12345"></div>
        <div class="field"><label>Email Address *</label><input class="input" name="email" type="email" required maxlength="254" autocomplete="off"></div>
        <div class="field"><label>WhatsApp Number *</label><input class="input" name="phone" type="tel" required maxlength="25" placeholder="60123456789"></div>
        <div class="field"><label>Initial Password *</label><input class="input" name="password" type="password" minlength="12" required autocomplete="new-password" placeholder="Minimum 12 characters"></div>
        <div class="field"><label>Confirm Password *</label><input class="input" name="confirm" type="password" minlength="12" required autocomplete="new-password" placeholder="Re-enter initial password"></div>
        <p class="full xs muted" style="margin:0">The password goes directly to Supabase Auth through the secure Edge Function and is never stored in plain text. Share it privately — the member must change it after first login.</p>
        <p id="regMsg" class="full small" style="margin:0;color:var(--red)"></p></form>`,
      foot: `<button class="btn" data-act="closeModal">Cancel</button><button class="btn primary" id="regBtn" onclick="$('#regForm').requestSubmit()">Create Account</button>`,
    });
  },
  async register() {
    const f = Object.fromEntries(new FormData($('#regForm')).entries()); const m = $('#regMsg'), b = $('#regBtn');
    if (f.password.length < 12) return m.textContent = 'Initial password must contain at least 12 characters.';
    if (f.password !== f.confirm) return m.textContent = 'Password confirmation does not match.';
    b.disabled = true; b.textContent = 'Creating account…'; m.textContent = '';
    const body = { full_name: f.full_name.trim(), position: f.position, role: f.position === 'Senior Manager' ? 'Admin' : 'Agent', ren_number: f.ren_number.trim() || null, email: f.email.trim().toLowerCase(), phone: f.phone.trim(), password: f.password, must_change_password: true };
    try {
      const { data, error } = await SB.functions.invoke('create-team-member', { body });
      if (error) throw new Error(await fnError(error)); if (data?.error) throw new Error(String(data.error));
      closeModal(); toast(`Account created for ${data?.member?.full_name || body.full_name}`); this.load();
    } catch (e) { m.textContent = 'Registration failed: ' + e.message; b.disabled = false; b.textContent = 'Create Account'; }
  },
  async deactivate(id) {
    const m = this.members.find(x => x.id === id); if (!m) return;
    if (!await confirmBox(`Deactivate <b>${esc(m.full_name)}</b>? They will no longer be able to sign in. You can permanently delete them afterwards.`, { okText: 'Deactivate' })) return;
    const { data, error } = await SB.functions.invoke('admin-deactivate-team-member', { body: { user_id: id } });
    if (error) return toast('Deactivation failed: ' + await fnError(error), 'err');
    toast(data?.message || 'Team member deactivated'); this.load();
  },
  async del(id) {
    const m = this.members.find(x => x.id === id); if (!m) return;
    if (!await confirmBox(`Permanently delete <b>${esc(m.full_name)}</b>? This cannot be undone.`)) return;
    const { data, error } = await SB.functions.invoke('admin-delete-team-member', { body: { user_id: id } });
    if (error) return toast('Delete failed: ' + await fnError(error), 'err');
    toast(data?.message || 'Team member deleted'); this.load();
  },
  /* Old site kept listings, subsale reports and diary in each browser. Import them once. */
  localData() {
    const g = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
    return { props: g('property_listing_diamond_team_properties').filter(p => !String(p.id || '').startsWith('demo-')), subs: g('lp_subsale_reports_v1'), diary: g('diamond_team_diary_v1') };
  },
  drawMigrate() {
    const d = this.localData(); const host = $('#migrate'); if (!host) return;
    host.innerHTML = `<p style="margin-top:0">The old site saved <b>property listings, subsale reports and diary</b> only inside each browser. Open this page on each device that used the old site, then import. Duplicates (same address) are skipped.</p>
      <div class="row wrap"><span class="badge navy">${d.props.length} listings</span><span class="badge navy">${d.subs.length} subsale reports</span><span class="badge navy">${d.diary.length} diary entries</span>
      <div class="spacer"></div><button class="btn sm primary" ${d.props.length + d.subs.length + d.diary.length ? '' : 'disabled'} onclick="Team.migrate(this)">${icon('upload', 'sm')} Import from this browser</button></div>`;
  },
  async migrate(btn) {
    const d = this.localData(); btn.disabled = true; let ok = 0, skip = 0;
    for (const p of d.props) {
      btn.textContent = `Listing ${ok + skip + 1}/${d.props.length}…`;
      const key = String(p.address || p.title || '').trim().toLowerCase().replace(/\s+/g, ' '); if (!key || Props.list.some(x => x.address_key === key)) { skip++; continue; }
      const id = crypto.randomUUID(); const urls = [], paths = [], hashes = [];
      for (let i = 0; i < (p.photos || []).length && i < 10; i++) {
        try {
          const small = await shrinkDataURL(p.photos[i], 1600, 0.82); const blob = await (await fetch(small)).blob(); const path = `${id}/import-${i}.jpg`;
          const { error } = await SB.storage.from(DT_CONFIG.PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg' }); if (error) throw error;
          urls.push(SB.storage.from(DT_CONFIG.PHOTO_BUCKET).getPublicUrl(path).data.publicUrl); paths.push(path); hashes.push(p.photoHashes?.[i] || await imageDHash(blob));
        } catch (e) { console.warn('photo', e); }
      }
      const { error } = await SB.from('properties').insert({ id, title: String(p.title || 'PROPERTY').toUpperCase(), location: String(p.location || '').toUpperCase() || '—', address: String(p.address || p.title).toUpperCase(), address_key: key,
        price: num(p.price) || 1, category: /rent/i.test(p.category) ? 'Rental' : 'Subsale', type: p.type || null, tenure: p.tenure || null, lot: p.lot || null, beds: p.beds === '' || p.beds == null ? null : parseInt(p.beds), baths: p.baths === '' || p.baths == null ? null : parseInt(p.baths),
        size: num(p.size) || null, description: p.description || null, status: ['Available', 'Booked', 'Sold', 'Rented'].includes(p.status) ? p.status : 'Available', photos: urls, photo_paths: paths, photo_hashes: hashes, cover_index: 0, });
      if (error) { console.warn(error); skip++; } else { ok++; await Props.refresh(id); }
    }
    let s = 0; for (const r of d.subs) { const { error } = await SB.from('subsale_reports').insert({ user_id: Auth.user.id, agent_name: r.agent || Auth.name, address: r.address || '—', commission: num(r.commission), date_sold: r.dateSold || null, date_approved: r.dateApproved || null, date_disbursed: r.dateDisbursed || null, note: r.note || null }); if (!error) s++; }
    let di = 0; for (const e of d.diary) { const { error } = await SB.from('team_diary').insert({ user_id: Auth.user.id, entry_type: e.type || 'Daily Note', entry_date: e.date, entry_time: e.time || '09:00', title: e.title || '—', location: e.location || null, person: e.person || null, notes: e.notes || null }); if (!error) di++; }
    toast(`Imported ${ok} listings (${skip} skipped), ${s} subsale reports, ${di} diary entries`); btn.textContent = 'Done';
  },
};

document.addEventListener('DOMContentLoaded', () => APP.boot());
