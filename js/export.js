/* =========================================================
   EXPORT — script loader, date formats, PDF and Excel
   ========================================================= */
function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}
const fmtDDMMYY = v => {
  if (!v) return '—'; const d = new Date(String(v).length === 10 ? v + 'T12:00:00' : v);
  if (isNaN(d)) return String(v); return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)}`;
};
const fmtDDMMYYTime = v => { if (!v) return '—'; const d = new Date(v); if (isNaN(d)) return String(v); return `${fmtDDMMYY(toISODate(d))} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

/* PDF
   mode 'fit'   → whole sheet scaled onto exactly ONE A4 page (calculators, brochures, notes)
   mode 'pages' → long reports split across as many A4 pages as needed (tables) */
const PDF = {
  async libs() {
    await loadScript('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js');
    await loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js');
  },
  async make(html, filename, { mode = 'fit' } = {}) {
    toast('Preparing PDF…', 'info');
    try { await this.libs(); } catch (e) { toast('PDF library could not load. Check your internet connection.', 'err'); return; }
    const stage = document.createElement('div'); stage.className = 'pdf-stage'; stage.innerHTML = html; document.body.appendChild(stage);
    try {
      await Promise.all($$('img', stage).map(img => img.complete ? 0 : new Promise(r => { img.onload = img.onerror = r; })));
      if (document.fonts?.ready) await document.fonts.ready;
      const canvas = await html2canvas(stage.firstElementChild || stage, { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false });
      const { jsPDF } = window.jspdf; const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
      const PW = 595.28, PH = 841.89;
      if (mode === 'fit') {
        const ratio = canvas.width / canvas.height; let w = PW, h = PW / ratio; if (h > PH) { h = PH; w = PH * ratio; }
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (PW - w) / 2, 0, w, h);
      } else {
        const pagePx = Math.floor(canvas.width * PH / PW); let y = 0, first = true;
        while (y < canvas.height) {
          const sliceH = Math.min(pagePx, canvas.height - y);
          const c = document.createElement('canvas'); c.width = canvas.width; c.height = sliceH;
          const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(canvas, 0, -y);
          if (!first) pdf.addPage(); first = false;
          pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, PW, sliceH * PW / canvas.width);
          y += sliceH;
        }
      }
      pdf.save(filename.replace(/[^\w\-. ]+/g, '').trim().replace(/\s+/g, '_') + '.pdf');
      toast('PDF downloaded');
    } catch (e) { console.error(e); toast('Failed to create PDF', 'err'); }
    finally { stage.remove(); }
  },
  header(right = '') {
    return `<div style="display:flex;align-items:center;gap:16px;border-bottom:3px solid #C9A24B;padding-bottom:14px">
      <div style="width:78px">${logoMark()}</div>
      <div style="flex:1"><div style="font-family:Montserrat,Arial;font-weight:700;color:#2C3E91;font-size:15px;letter-spacing:.06em">PROPERTY MANAGEMENT</div>
      <div style="font-family:Cinzel,Georgia,serif;color:#2C3E91;letter-spacing:.25em;font-size:12px;margin-top:2px"><span style="color:#C9A24B;font-family:Montserrat;font-size:10px;letter-spacing:.2em">BY</span> DIAMOND TEAM</div></div>
      <div style="text-align:right;font-size:11px;color:#6E7387">${right}</div></div>`;
  },
  sheet({ title, subtitle = '', body, footnote = '', minH = true }) {
    return `<div style="width:794px;${minH ? 'min-height:1123px;' : ''}padding:40px 50px;font-family:Inter,Arial,sans-serif;color:#1B2033;background:#fff;box-sizing:border-box;font-size:12.5px;line-height:1.45">
      ${this.header('Generated<br><b style="color:#1B2033">' + fmtDDMMYY(todayISO()) + '</b>')}
      <div style="margin:18px 0 14px"><div style="font-family:Montserrat,Arial;font-size:20px;font-weight:700;color:#18214F">${esc(title)}</div>
      ${subtitle ? `<div style="color:#6E7387;margin-top:3px">${subtitle}</div>` : ''}</div>
      ${body}
      ${footnote ? `<div style="margin-top:16px;font-size:10px;color:#6E7387;border-top:1px solid #eee;padding-top:10px;line-height:1.5">${footnote}</div>` : ''}
    </div>`;
  },
  kv(rows) {
    return `<table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:6px">${rows.map(([k, v]) =>
      `<tr><td style="padding:4px 0;width:120px;color:#6E7387;font-weight:600;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;font-weight:600">${esc(v)}</td></tr>`).join('')}</table>`;
  },
  rows(rows) {
    return `<table style="width:100%;border-collapse:collapse;font-size:12.5px">${rows.map(r => {
      if (r.head) return `<tr><td colspan="2" style="padding:14px 0 6px;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#B08A35;font-weight:700">${esc(r.head)}</td></tr>`;
      if (r.total) return `<tr><td style="padding:10px 12px;background:#18214F;color:#fff;font-weight:700;font-size:13.5px">${esc(r.label)}</td><td style="padding:10px 12px;background:#18214F;color:#fff;font-weight:700;font-size:15px;text-align:right;white-space:nowrap">${r.value}</td></tr>`;
      if (r.strong) return `<tr><td style="padding:8px 10px;background:#F3F0E8;font-weight:700">${esc(r.label)}</td><td style="padding:8px 10px;background:#F3F0E8;text-align:right;font-weight:700;white-space:nowrap">${r.value}</td></tr>`;
      return `<tr><td style="padding:6px 0;border-bottom:1px solid #EFECE6;color:${r.muted ? '#6E7387' : '#1B2033'}">${esc(r.label)}${r.note ? `<span style="color:#8a8f9f;font-size:11px"> · ${esc(r.note)}</span>` : ''}</td><td style="padding:6px 0;border-bottom:1px solid #EFECE6;text-align:right;font-weight:600;white-space:nowrap;color:${r.neg ? '#B42318' : r.pos ? '#15803D' : '#1B2033'}">${r.value}</td></tr>`;
    }).join('')}</table>`;
  },
  grid(headers, data) {
    return `<table style="width:100%;border-collapse:collapse;font-size:11px">
      <thead><tr>${headers.map(h => `<th style="background:#18214F;color:#fff;text-align:left;padding:7px 8px;font-weight:600">${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${data.length ? data.map((r, i) => `<tr>${r.map(v => `<td style="padding:7px 8px;border-bottom:1px solid #E6E2D9;background:${i % 2 ? '#FAF8F4' : '#fff'};vertical-align:top">${esc(v)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${headers.length}" style="padding:14px;text-align:center;color:#6E7387">No records.</td></tr>`}</tbody></table>`;
  },
};

/* Excel (.xls via HTML table — opens in Excel / Google Sheets / Numbers) */
function downloadXLS(filename, title, headers, rows, sections) {
  const e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const table = (h, r) => `<table border="1"><tr>${h.map(x => `<th style="background:#18214F;color:#fff">${e(x)}</th>`).join('')}</tr>${r.map(row => `<tr>${row.map(x => `<td>${e(x)}</td>`).join('')}</tr>`).join('')}</table>`;
  let body = `<h2>${e(title)}</h2>`;
  if (sections) sections.forEach(s => { body += `<h3>${e(s.title)}</h3>` + table(headers, s.rows); });
  else body += table(headers, rows);
  const blob = new Blob(['\ufeff' + `<html><head><meta charset="utf-8"></head><body>${body}</body></html>`], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename + '.xls'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) { } ta.remove(); return ok; }
}
