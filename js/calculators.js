/* =========================================================
   BUYER ELIGIBILITY · BUYER COST ESTIMATOR · OWNER COST CALCULATOR
   Formulas are identical to the original Lubuk Property Listing site.
   ========================================================= */
const money = n => 'RM ' + (Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf = (label, key, obj, { step = 'any', suffix = '', prefix = '', hint = '', type = 'number', ph = '' } = {}) => `
  <div class="field"><label>${label}</label>
    ${prefix || suffix ? `<div class="input-group">${prefix ? `<span class="addon">${prefix}</span>` : ''}<input type="${type}" ${type === 'number' ? `min="0" step="${step}"` : ''} value="${esc(obj.s[key])}" placeholder="${esc(ph)}" oninput="${obj.name}.set('${key}',this.value)">${suffix ? `<span class="addon r">${suffix}</span>` : ''}</div>`
    : `<input class="input" type="${type}" ${type === 'number' ? `min="0" step="${step}"` : ''} value="${esc(obj.s[key])}" placeholder="${esc(ph)}" oninput="${obj.name}.set('${key}',this.value)">`}
    ${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
const rrow = (label, value, cls = '') => `<tr class="${cls}"><td>${label}</td><td>${value}</td></tr>`;

/* ---------------- Buyer Loan Eligibility ---------------- */
const Elig = {
  name: 'Elig',
  s: { income: 6000, commit: 1200, dsr: 60, years: 35, rate: 4.2, margin: 90, client: '' },
  set(k, v) { this.s[k] = v; this.update(); },
  calc() {
    const s = this.s; const income = num(s.income), commit = num(s.commit), dsr = num(s.dsr) / 100, years = num(s.years), rate = num(s.rate) / 1200, margin = num(s.margin) / 100;
    const payment = Math.max(0, income * dsr - commit), n = years * 12;
    const loan = rate ? (payment * (1 - Math.pow(1 + rate, -n))) / rate : payment * n;
    const price = margin ? loan / margin : 0;
    return { income, commit, dsr, payment, loan, price, allowance: income * dsr, usedPct: income ? commit / income * 100 : 0 };
  },
  render(el) {
    el.innerHTML = `<div class="calc-layout">
      <div class="card"><div class="card-h"><h3>Applicant & Financing</h3><span class="badge navy">Indicative only</span></div><div class="card-b">
        <div class="form-grid">
          <div class="full">${nf('Client Name (optional)', 'client', this, { type: 'text', ph: 'For the PDF report' })}</div>
          ${nf('Monthly Gross Income', 'income', this, { prefix: 'RM' })}
          ${nf('Existing Monthly Commitments', 'commit', this, { prefix: 'RM', hint: 'Car loan, PTPTN, personal loan, cards…' })}
          ${nf('Estimated DSR Limit', 'dsr', this, { suffix: '%' })}
          ${nf('Loan Tenure', 'years', this, { suffix: 'years' })}
          ${nf('Annual Interest / Profit Rate', 'rate', this, { suffix: '%', step: '0.01' })}
          ${nf('Financing Margin', 'margin', this, { suffix: '%' })}
        </div>
        <p class="small muted mt-3" style="margin-bottom:0">This simplified estimate does not replace a bank's assessment of net income, CCRIS/CTOS, DSR policy, age or credit history.</p>
      </div></div>
      <div class="calc-sticky"><div class="card" id="eligOut"></div></div></div>`;
    this.update();
  },
  update() {
    const host = $('#eligOut'); if (!host) return; const x = this.calc();
    const pct = Math.min(100, x.income ? (x.commit / x.income) / (x.dsr || 1) * 100 : 0);
    host.innerHTML = `<div class="result-hero"><small>Estimated Property Price</small><b>${money(x.price)}</b>
        <div class="rh-sub"><span>Loan eligibility <b>${money(x.loan)}</b></span></div></div>
      <div class="card-b">
        <table class="rtable">
          ${rrow('ESTIMATED MAXIMUM MONTHLY INSTALMENT', money(x.payment))}
          ${rrow('ESTIMATED LOAN ELIGIBILITY', money(x.loan))}
          ${rrow('ESTIMATED PROPERTY PRICE', money(x.price), 'total')}
        </table>
        <div class="mt-3"><div class="row small" style="justify-content:space-between"><span class="muted">Existing commitments vs DSR allowance (${money(x.allowance)})</span><b>${fmt(pct, 0)}%</b></div>
          <div class="gauge mt-1"><i style="width:${pct}%;background:${pct > 85 ? 'var(--red)' : pct > 60 ? 'var(--amber)' : 'var(--green)'}"></i></div></div>
        ${x.payment <= 0 ? `<div class="verdict no mt-3">${icon('xCircle')}<span>Commitments already exceed the DSR limit — no further financing capacity.</span></div>`
        : `<div class="verdict ok mt-3">${icon('checkCircle')}<span>Room for a monthly instalment of up to ${money(x.payment)}.</span></div>`}
        <button class="btn primary block mt-3" onclick="Elig.pdf()">${icon('download')} Download PDF</button>
      </div>`;
  },
  pdf() {
    const s = this.s, x = this.calc();
    const body = PDF.kv([['Prepared for', s.client || '—'], ['Prepared by', Auth.name], ['Date', fmtDDMMYY(todayISO())]]) + PDF.rows([
      { head: 'Applicant & Financing' }, { label: 'Monthly Gross Income', value: money(x.income) }, { label: 'Existing Monthly Commitments', value: money(x.commit) },
      { label: 'Estimated DSR Limit', value: fmt(s.dsr, 2) + '%' }, { label: 'Loan Tenure', value: num(s.years) + ' years' }, { label: 'Annual Interest / Profit Rate', value: fmt(s.rate, 2) + '%' }, { label: 'Financing Margin', value: fmt(s.margin, 2) + '%' },
      { head: 'Result' }, { label: 'Estimated Maximum Monthly Instalment', value: money(x.payment) }, { label: 'Estimated Loan Eligibility', value: money(x.loan) }, { total: true, label: 'ESTIMATED PROPERTY PRICE', value: money(x.price) }]);
    PDF.make(PDF.sheet({ title: 'Buyer Loan Eligibility', subtitle: 'Indicative affordability estimate · not a bank approval', body, footnote: "This simplified estimate does not replace a bank's assessment of net income, CCRIS/CTOS, DSR policy, age or credit history." }), `Buyer-Eligibility-${s.client || 'Client'}`);
  },
};

/* ---------------- Buyer Cost & Cashback Estimator ---------------- */
const DEFAULT_COSTS = () => [
  { id: 1, label: 'Refund Deposit', amount: 500, kind: 'add', included: 'no' },
  { id: 2, label: 'Consent', amount: 2500, kind: 'deduct', included: 'no' },
  { id: 3, label: 'Penalty Consent', amount: 500, kind: 'deduct', included: 'no' },
];
const Est = {
  name: 'Est',
  s: { buyer: '', agent: '', property: '', spa: 300000, loan: 300000, selling: 285000, legalRate: 6.5, spaShare: 60, loanShare: 40, valuation: 1500, valuationIncluded: 'yes', loanLegalManual: '', loanLegalIncluded: 'yes' },
  costs: DEFAULT_COSTS(),
  set(k, v) { this.s[k] = v; this.update(); },
  setCost(id, k, v) { const c = this.costs.find(x => x.id === id); if (!c) return; c[k] = k === 'amount' ? Math.max(0, Number(v) || 0) : v; this.update(); },
  calc() {
    const s = this.s; const spa = num(s.spa), loan = num(s.loan), selling = num(s.selling);
    const base = Math.max(spa, loan), total = (base * num(s.legalRate)) / 100, spaLegal = (total * num(s.spaShare)) / 100;
    const loanLegal = s.loanLegalManual !== '' ? num(s.loanLegalManual) : (total * num(s.loanShare)) / 100;
    const valuation = num(s.valuation), valuationInLoan = s.valuationIncluded === 'yes', loanLegalInLoan = s.loanLegalIncluded === 'yes';
    let cash = loan - selling - spaLegal; if (!valuationInLoan) cash -= valuation; if (!loanLegalInLoan) cash -= loanLegal;
    this.costs.forEach(c => { if (c.included !== 'yes') cash += (c.kind === 'add' ? 1 : -1) * (+c.amount || 0); });
    return { spa, loan, selling, base, total, spaLegal, loanLegal, cash, totalCashback: loan - selling, valuation, includedVal: valuationInLoan ? valuation : 0, includedLoanLegal: loanLegalInLoan ? loanLegal : 0 };
  },
  reset() { this.s = { ...this.s, buyer: '', property: '', spa: 300000, loan: 300000, selling: 285000, legalRate: 6.5, spaShare: 60, loanShare: 40, valuation: 1500, valuationIncluded: 'yes', loanLegalManual: '', loanLegalIncluded: 'yes' }; this.costs = DEFAULT_COSTS(); APP.rerender(); },
  render(el) {
    if (!this.s.agent) this.s.agent = Auth.name;
    const yn = (key) => `<select class="select" onchange="Est.set('${key}',this.value)"><option value="yes" ${this.s[key] === 'yes' ? 'selected' : ''}>Yes</option><option value="no" ${this.s[key] === 'no' ? 'selected' : ''}>No</option></select>`;
    el.innerHTML = `<div class="info-banner">${icon('info')}<div>Estimates only. Actual legal fees, stamp duty, valuation charges, bank financing and disbursements must be confirmed by the appointed lawyer, bank and valuer. The ${esc(this.s.legalRate)}% rate is a configurable estimate, not a statutory fee quotation.</div></div>
    <div class="calc-layout">
      <div>
        <div class="card"><div class="card-h"><h3>Property & Loan Details</h3></div><div class="card-b"><div class="form-grid">
          ${nf('Buyer Name', 'buyer', this, { type: 'text', ph: 'Buyer full name' })}
          ${nf('Agent Name', 'agent', this, { type: 'text' })}
          <div class="full">${nf('Property / Location', 'property', this, { type: 'text', ph: 'Property address or title' })}</div>
          ${nf('SPA Price', 'spa', this, { prefix: 'RM' })}
          ${nf('Loan Amount', 'loan', this, { prefix: 'RM' })}
          ${nf('Selling Price', 'selling', this, { prefix: 'RM' })}
          ${nf('Estimated Legal Fee Rate', 'legalRate', this, { suffix: '%', step: '0.1' })}
          ${nf('SPA Portion', 'spaShare', this, { suffix: '%' })}
          ${nf('Loan Portion', 'loanShare', this, { suffix: '%' })}
        </div></div></div>
        <div class="card mt-3"><div class="card-h"><h3>Additional Cost Details</h3><span class="small muted">Details & remarks fixed · choose type and amount</span></div><div class="card-b">
          <div class="verdict mid" style="margin-bottom:12px"><span style="flex:1">TOTAL CASHBACK <span class="small" style="font-weight:500">(Loan − Selling Price)</span></span><b id="estCashback"></b></div>
          ${this.costs.map(c => `<div class="cm-row" style="grid-template-columns:1fr 120px 130px">
            <label><b>${esc(c.label)}</b><br><span class="xs muted">Cash Calculation</span></label>
            <select class="select" onchange="Est.setCost(${c.id},'kind',this.value)"><option value="add" ${c.kind === 'add' ? 'selected' : ''}>＋ Add</option><option value="deduct" ${c.kind === 'deduct' ? 'selected' : ''}>− Deduct</option></select>
            <div class="input-group"><span class="addon">RM</span><input type="number" min="0" step="0.01" value="${c.amount}" oninput="Est.setCost(${c.id},'amount',this.value)"></div></div>`).join('')}
          <div class="cm-row" style="grid-template-columns:1fr auto;background:var(--navy-50);padding:10px 12px;border-radius:10px;margin:4px 0 0">
            <label><b>SPA Legal Fees (<span id="estSpaPct"></span>%)</b><br><span class="xs muted">Automatic Deduction · Cash Calculation</span></label><b id="estSpaAuto" style="color:var(--red)"></b></div>
        </div></div>
        <div class="card mt-3"><div class="card-h"><h3>Costs Included in Loan</h3></div><div class="card-b"><div class="form-grid">
          ${nf('Estimated Valuation Fees', 'valuation', this, { prefix: 'RM' })}
          <div class="field"><label>Valuation Fee Included in Loan?</label>${yn('valuationIncluded')}</div>
          ${nf('Loan Legal Fees', 'loanLegalManual', this, { prefix: 'RM', ph: 'Auto-calculated', hint: 'Leave empty to auto-calculate from Loan Portion.' })}
          <div class="field"><label>Loan Legal Fees Included in Loan?</label>${yn('loanLegalIncluded')}</div>
        </div></div></div>
      </div>
      <div class="calc-sticky"><div class="card" id="estOut"></div></div>
    </div>`;
    this.update();
  },
  update() {
    const host = $('#estOut'); if (!host) return; const x = this.calc(), s = this.s;
    $('#estCashback').textContent = money(x.totalCashback); $('#estSpaPct').textContent = s.spaShare; $('#estSpaAuto').textContent = '− ' + money(x.spaLegal);
    host.innerHTML = `<div class="result-hero"><small>Estimated Cashback in Hand</small><b style="color:${x.cash >= 0 ? '#86efac' : '#fca5a5'}">${money(x.cash)}</b>
      <div class="rh-sub"><span>Total cashback <b>${money(x.totalCashback)}</b></span><span>Legal fees <b>${money(x.total)}</b></span></div></div>
      <div class="card-b"><table class="rtable">
        ${rrow('SPA Price', money(x.spa))}${rrow('Loan Approved', money(x.loan))}${rrow('Selling Price', money(x.selling))}
        ${rrow('TOTAL CASHBACK (LOAN AMOUNT − SELLING PRICE)', money(x.totalCashback))}
        ${rrow(`Total Estimated Legal Fees (${esc(s.legalRate)}%)`, money(x.total))}
        ${rrow(`Loan Legal Fees (${esc(s.loanShare)}%)`, money(x.loanLegal) + `<div class="xs muted" style="font-weight:500">${s.loanLegalIncluded === 'yes' ? 'Included in Loan' : 'Not Included in Loan'}</div>`)}
        ${rrow('Valuation Fees (reference amount)', money(x.valuation))}${rrow('Valuation Fees Included in Loan', money(x.includedVal))}
        ${this.costs.map(c => rrow(esc(c.label), (c.kind === 'add' ? '+ ' : '− ') + money(c.amount), c.kind === 'add' ? '' : 'neg')).join('')}
        ${rrow(`SPA Legal Fees (${esc(s.spaShare)}%) · Cash Calculation`, '− ' + money(x.spaLegal), 'neg')}
        ${rrow('Estimated Cashback in Hand', money(x.cash), 'total')}
      </table>
      <p class="xs muted">Formula: LOAN APPROVED − SELLING PRICE − SPA LEGAL FEES − any valuation / loan legal fees NOT included in the loan + Cash Additions − Cash Deductions. Valuation fees and loan legal fees already included in the loan are NOT deducted from cashback.</p>
      <div class="row"><button class="btn primary" style="flex:1" onclick="Est.pdf()">${icon('download')} Download PDF</button><button class="btn" onclick="confirmBox('Reset the estimate?',{okText:'Reset',danger:false}).then(ok=>ok&&Est.reset())">Reset</button></div></div>`;
  },
  pdf() {
    const x = this.calc(), s = this.s;
    const td = 'padding:7px 8px;border-bottom:1px solid #E6E2D9;text-align:left', th = 'padding:7px 8px;background:#EEF1FA;text-align:left;font-size:11px';
    const cost = [`<tr><td style="${td}"><b>Total Cashback</b></td><td style="${td}">Starting Cashback</td><td style="${td};text-align:right;white-space:nowrap"><b>+ ${money(x.totalCashback)}</b></td><td style="${td}">Loan Amount − Selling Price</td></tr>`,
    ...this.costs.map(c => `<tr><td style="${td}">${esc(c.label)}</td><td style="${td}">${c.kind === 'add' ? 'Add (+)' : 'Deduct (−)'}</td><td style="${td};text-align:right;white-space:nowrap">${c.kind === 'add' ? '+ ' : '− '}${money(c.amount)}</td><td style="${td}">Cash Calculation</td></tr>`),
    `<tr><td style="${td}">SPA Legal Fees (${esc(s.spaShare)}%)</td><td style="${td}">Deduct (−)</td><td style="${td};text-align:right;white-space:nowrap">− ${money(x.spaLegal)}</td><td style="${td}">Cash Calculation</td></tr>`].join('');
    const body = PDF.kv([['Prepared for', s.buyer || 'Buyer'], ['Prepared by', s.agent || 'Agent'], ['Property', s.property || 'Property details not provided'], ['Date', fmtDDMMYY(todayISO())]])
      + PDF.rows([{ head: 'Property & Financing' }, { label: 'SPA Price', value: money(x.spa) }, { label: 'Loan Amount', value: money(x.loan) }, { label: 'Selling Price', value: money(x.selling) },
      { label: 'TOTAL CASHBACK (LOAN AMOUNT − SELLING PRICE)', value: money(x.totalCashback) }, { label: `Total Estimated Legal Fees (${s.legalRate}%)`, value: money(x.total) },
      { label: `Loan Legal Fees (${s.loanShare}%)`, note: s.loanLegalIncluded === 'yes' ? 'Included in Loan' : 'Not Included in Loan', value: money(x.loanLegal) },
      { label: 'Estimated Valuation Fees', note: s.valuationIncluded === 'yes' ? 'Included in loan' : 'Not included in loan', value: money(x.valuation) }, { head: 'Additional Cost Details' }])
      + `<table style="width:100%;border-collapse:collapse;font-size:12px"><tr><th style="${th}">Details</th><th style="${th}">Type</th><th style="${th};text-align:right">Amount</th><th style="${th}">Remarks</th></tr>${cost}</table>
      <div style="margin-top:16px;background:#18214F;color:#fff;border-radius:10px;padding:14px 18px;display:flex;justify-content:space-between;align-items:center">
        <div style="font-size:11px;letter-spacing:.08em;color:#c9cfe6">ESTIMATED CASH POSITION<br><span style="font-size:10px">(items not marked included in loan)</span></div><div style="font-family:Montserrat,Arial;font-size:24px;font-weight:700;color:#E3C27A">${money(x.cash)}</div></div>`;
    PDF.make(PDF.sheet({ title: 'Buyer Cost & Cashback Estimation', body, footnote: `IMPORTANT: This document is an estimate for discussion purposes only and is not a bank approval, legal fee quotation or valuation report. Actual amounts are subject to confirmation by the appointed bank, lawyer and valuer. The ${esc(s.legalRate)}% legal fee rate and ${esc(s.spaShare)}% / ${esc(s.loanShare)}% allocation are configurable working assumptions.` }), `Buyer-Cost-Estimation-${s.buyer || 'Buyer'}`);
  },
};

/* ---------------- Owner Cost & Net Proceeds ---------------- */
const OWNER_BILLS = [['legal', 'Legal Fees'], ['assessment', 'Cukai Harta'], ['quitRent', 'Cukai Tanah'], ['penaltyConsent', 'Penalty Consent (if any)'], ['tnb', 'TNB'], ['water', 'SAJ / Air'], ['iwk', 'IWK'], ['maintenance', 'Maintenance Fees']];
const Owner = {
  name: 'Owner',
  s: { preparedFor: '', preparedBy: '', address: '', date: '', sale: 195000, loan: 30000, rate: 3.24, perfection: 4000, perfectionStatus: 'not-done', assessment: 0, quitRent: 0, penaltyConsent: 0, tnb: 0, water: 0, iwk: 0, maintenance: 0, legal: 0, otherDesc: '', other: 0 },
  set(k, v) { this.s[k] = v; this.update(); },
  calc() {
    const s = this.s, v = k => Math.max(0, num(s[k]));
    const sale = v('sale'), loan = v('loan'), rate = v('rate'), commission = (sale * rate) / 100;
    const perfectionDone = s.perfectionStatus === 'done', perfection = perfectionDone ? 0 : v('perfection');
    const balance = sale - loan - commission - perfection;
    const items = OWNER_BILLS.map(([k, l]) => [l.replace(' (if any)', ''), v(k)]);
    if (v('other') || String(s.otherDesc).trim()) items.push([String(s.otherDesc).trim() || 'Other Costs', v('other')]);
    const additional = items.reduce((a, [, n]) => a + n, 0);
    return { sale, loan, rate, commission, perfection, perfectionDone, balance, items, additional, finalNet: balance - additional };
  },
  render(el) {
    if (!this.s.preparedBy) this.s.preparedBy = Auth.name; if (!this.s.date) this.s.date = todayISO();
    el.innerHTML = `<div class="info-banner">${icon('info')}<div>Enter the agreed selling price and outstanding amounts. Commission is calculated using the editable percentage multiplied by the owner's agreed selling price.</div></div>
    <div class="calc-layout"><div>
      <div class="card"><div class="card-h"><h3>Report Details</h3></div><div class="card-b"><div class="form-grid">
        ${nf('Prepared for', 'preparedFor', this, { type: 'text', ph: 'Owner / client name' })}${nf('Prepared by', 'preparedBy', this, { type: 'text', ph: 'Agent name' })}
        ${nf('Full Address', 'address', this, { type: 'text', ph: 'Full property address' })}${nf('Date', 'date', this, { type: 'date' })}
      </div></div></div>
      <div class="card mt-3"><div class="card-h"><h3>Main Calculation</h3></div><div class="card-b"><div class="form-grid">
        ${nf('Agreed Selling Price with Owner', 'sale', this, { prefix: 'RM' })}${nf('Outstanding Bank Loan', 'loan', this, { prefix: 'RM' })}
        ${nf('Company Commission', 'rate', this, { suffix: '%', step: '0.01' })}
        <div class="field"><label>Company Commission (RM)</label><input class="input" id="ownComm" readonly style="background:var(--cream);font-weight:600"></div>
        ${nf('Perfection (if not completed)', 'perfection', this, { prefix: 'RM' })}
        <div class="field"><label>Perfection Status</label><select class="select" onchange="Owner.set('perfectionStatus',this.value)">
          <option value="not-done" ${this.s.perfectionStatus === 'not-done' ? 'selected' : ''}>Not completed – deduct cost</option>
          <option value="done" ${this.s.perfectionStatus === 'done' ? 'selected' : ''}>Already completed – no deduction</option></select></div>
      </div>
      <div class="verdict mid mt-3"><span style="flex:1">BALANCE BEFORE ADDITIONAL COST</span><b id="ownBal"></b></div></div></div>
      <div class="card mt-3"><div class="card-h"><h3>Additional Cost / Outstanding Bills</h3><span class="small muted">Leave RM0.00 if no arrears</span></div><div class="card-b">
        <div class="form-grid">${OWNER_BILLS.map(([k, l]) => nf(l, k, this, { prefix: 'RM', step: '0.01', hint: k === 'legal' ? 'Owner\'s lawyer fees for the sale (SPA / discharge).' : '' })).join('')}
          ${nf('Other Costs – Description', 'otherDesc', this, { type: 'text', ph: 'Other cost description' })}${nf('Other Costs', 'other', this, { prefix: 'RM', step: '0.01' })}</div>
      </div></div>
    </div><div class="calc-sticky"><div class="card" id="ownOut"></div></div></div>`;
    this.update();
  },
  update() {
    const host = $('#ownOut'); if (!host) return; const x = this.calc();
    $('#ownComm').value = money(x.commission); $('#ownBal').textContent = money(x.balance);
    host.innerHTML = `<div class="result-hero"><small>Final Net Proceeds to Owner</small><b style="color:${x.finalNet >= 0 ? '#fff' : '#fca5a5'}">${money(x.finalNet)}</b>
      <div class="rh-sub"><span>Balance <b>${money(x.balance)}</b></span><span>Additional <b>${money(x.additional)}</b></span></div></div>
      <div class="card-b"><table class="rtable">
        <tr class="head"><td colspan="2">Main Calculation</td></tr>
        ${rrow('Agreed Selling Price', money(x.sale))}${rrow('Less: Outstanding Bank Loan', '− ' + money(x.loan), 'neg')}
        ${rrow(`Less: Company Commission (${x.rate.toFixed(2)}%)`, '− ' + money(x.commission), 'neg')}
        ${rrow(`Less: Perfection (${x.perfectionDone ? 'Already completed' : 'Not completed'})`, '− ' + money(x.perfection), 'neg')}
        ${rrow('<b>BALANCE</b>', `<b>${money(x.balance)}</b>`)}
        <tr class="head"><td colspan="2">Additional Cost</td></tr>
        ${x.items.map(([l, n]) => rrow(esc(l), money(n), 'sub')).join('')}
        ${rrow('<b>Total Additional Cost</b>', '− ' + money(x.additional), 'neg')}
        ${rrow('FINAL NET PROCEEDS TO OWNER', money(x.finalNet), 'total')}
      </table>
      <p class="xs muted">Estimate only. Final settlement amounts may differ depending on the bank redemption statement, actual perfection charges, legal fees and confirmed outstanding bills.</p>
      <button class="btn primary block" onclick="Owner.pdf()">${icon('download')} Download PDF</button></div>`;
  },
  pdf() {
    const x = this.calc(), s = this.s;
    const body = PDF.kv([['Prepared for', s.preparedFor || '—'], ['Prepared by', s.preparedBy || '—'], ['Full Address', s.address || '—'], ['Date', s.date ? fmtDDMMYY(s.date) : '—']])
      + PDF.rows([{ head: 'Main Calculation' }, { label: 'Agreed Selling Price with Owner', value: money(x.sale) }, { label: 'Less: Outstanding Bank Loan', value: '− ' + money(x.loan), neg: true },
      { label: `Less: Company Commission (${x.rate.toFixed(2)}%)`, value: '− ' + money(x.commission), neg: true }, { label: `Less: Perfection (${x.perfectionDone ? 'Already completed' : 'Not completed'})`, value: '− ' + money(x.perfection), neg: true },
      { strong: true, label: 'BALANCE BEFORE ADDITIONAL COST', value: money(x.balance) },
      { head: 'Additional Cost / Outstanding Bills' }, ...x.items.map(([l, n]) => ({ label: l, value: money(n) })), { strong: true, label: 'Total Additional Cost', value: money(x.additional) },
      { head: ' ' }, { total: true, label: 'FINAL NET PROCEEDS TO OWNER', value: money(x.finalNet) }]);
    PDF.make(PDF.sheet({ title: 'Owner Cost & Net Proceeds Estimation', body, footnote: 'IMPORTANT: This is an estimate for discussion purposes only. Final settlement amounts are subject to confirmation of the bank redemption statement, actual perfection charges, legal fees and outstanding bills.' }), `Owner-Cost-Estimation-${s.preparedFor || 'Owner'}`);
  },
};
