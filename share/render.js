// Janch doctor view renderer. Pure: takes a payload from share_open() and a
// root element, paints it. No network, no storage, no writes.
//
// Every value from the database is escaped before it reaches the DOM.

const STATUS_LABEL = {
  normal: 'Normal',
  high: 'High',
  low: 'Low',
  unknown: 'Not marked',
};

const STATUS_CLASS = {
  normal: 'ok',
  high: 'hi',
  low: 'lo',
  unknown: 'un',
};

function esc(value) {
  return String(value === null || value === undefined ? '' : value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]),
  );
}

function fmtDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return esc(value);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function chip(status) {
  const key = STATUS_CLASS[status] ? status : 'unknown';
  return `<span class="chip ${STATUS_CLASS[key]}">${esc(STATUS_LABEL[key])}</span>`;
}

function metaRow(report) {
  const bits = [];
  if (report.patient_name) bits.push(esc(report.patient_name));
  if (report.patient_age) bits.push(`${esc(report.patient_age)} years`);
  if (report.patient_sex) bits.push(esc(report.patient_sex));
  if (report.report_date) bits.push(`Reported ${fmtDate(report.report_date)}`);
  return bits.join(' <span class="dot">·</span> ');
}

function reportView(payload) {
  const report = payload.report || {};
  const values = Array.isArray(payload.values) ? payload.values : [];
  const questions = Array.isArray(report.questions) ? report.questions : [];
  const unreadable = Array.isArray(report.unreadable) ? report.unreadable : [];

  const rows = values
    .map(
      (v) => `
        <tr>
          <td class="test">
            <div class="name">${esc(v.name)}</div>
            ${v.plain ? `<div class="plain">${esc(v.plain)}</div>` : ''}
          </td>
          <td class="result">
            <span class="num">${esc(v.value_text)}</span>
            ${v.unit ? `<span class="unit">${esc(v.unit)}</span>` : ''}
          </td>
          <td class="ref">${esc(v.reference_range || '—')}</td>
          <td class="status">${chip(v.status)}</td>
        </tr>`,
    )
    .join('');

  return `
    <section class="card">
      <div class="card-head">
        <div>
          <h2>${esc(report.document_type || 'Report')}</h2>
          <p class="meta">${metaRow(report)}</p>
        </div>
        <span class="tag">Read only</span>
      </div>
      ${report.summary ? `<p class="summary">${esc(report.summary)}</p>` : ''}
      ${
        values.length
          ? `<table class="values">
               <thead>
                 <tr><th>Test</th><th>Result</th><th>Printed range</th><th>Reading</th></tr>
               </thead>
               <tbody>${rows}</tbody>
             </table>`
          : '<p class="empty">No values were captured from this report.</p>'
      }
      ${
        unreadable.length
          ? `<p class="note"><strong>Not readable on the photo:</strong> ${unreadable.map(esc).join(', ')}</p>`
          : ''
      }
    </section>
    ${
      questions.length
        ? `<section class="card">
             <h2 class="small">Questions to ask the doctor</h2>
             <ol class="questions">${questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
           </section>`
        : ''
    }`;
}

function trendView(payload) {
  const values = Array.isArray(payload.values) ? payload.values : [];
  const reports = Array.isArray(payload.reports) ? payload.reports : [];

  if (!values.length) {
    return '<section class="card"><p class="empty">No values have been recorded yet.</p></section>';
  }

  const byTest = new Map();
  for (const v of values) {
    if (!byTest.has(v.name)) byTest.set(v.name, []);
    byTest.get(v.name).push(v);
  }

  const blocks = [...byTest.entries()]
    .map(([name, rows]) => {
      const ordered = [...rows].sort(
        (a, b) => new Date(a.report_date || a.created_at) - new Date(b.report_date || b.created_at),
      );
      const cells = ordered
        .map(
          (r) => `
            <tr>
              <td class="ref">${fmtDate(r.report_date || r.created_at)}</td>
              <td class="result"><span class="num">${esc(r.value_text)}</span>${
                r.unit ? `<span class="unit">${esc(r.unit)}</span>` : ''
              }</td>
              <td class="ref">${esc(r.reference_range || '—')}</td>
              <td class="status">${chip(r.status)}</td>
            </tr>`,
        )
        .join('');
      return `
        <section class="card test-block">
          <h2 class="small">${esc(name)}</h2>
          <table class="values compact">
            <thead><tr><th>Date</th><th>Result</th><th>Printed range</th><th>Reading</th></tr></thead>
            <tbody>${cells}</tbody>
          </table>
        </section>`;
    })
    .join('');

  return `
    <section class="card">
      <div class="card-head">
        <div>
          <h2>Trend across ${reports.length} report${reports.length === 1 ? '' : 's'}</h2>
          <p class="meta">${[...reports]
            .sort((a, b) => new Date(a.report_date || a.created_at) - new Date(b.report_date || b.created_at))
            .map((r) => `${esc(r.document_type || 'Report')} ${fmtDate(r.report_date || r.created_at)}`)
            .join(' <span class="dot">·</span> ')}</p>
        </div>
        <span class="tag">Read only</span>
      </div>
      <p class="note">Same test, oldest to newest. Values are exactly as printed on each report.</p>
    </section>
    ${blocks}`;
}

export function renderShare(root, payload) {
  const doc = root.ownerDocument || document;
  const body = payload && payload.scope === 'trend' ? trendView(payload) : reportView(payload || {});
  const label = payload && payload.label ? `<span class="shared-by">${esc(payload.label)}</span>` : '';
  const expires = payload && payload.expires_at ? `Link expires ${fmtDate(payload.expires_at)}` : '';

  root.innerHTML = `
    <div class="page">
      <header class="topbar">
        <div class="brand">
          <span class="logo" aria-hidden="true"></span>
          <span class="wordmark">Janch</span>
        </div>
        <div class="topbar-right">
          ${label}
          <button type="button" class="print" id="print-btn">Print or save PDF</button>
        </div>
      </header>
      <p class="lede">A read-only view shared with you by the person whose report this is.</p>
      <main>${body}</main>
      <footer class="foot">
        <p><strong>Janch explains a report. It does not diagnose anything.</strong> The values and
        ranges are transcribed from the original document. Decisions about care belong to the
        patient's own doctor.</p>
        <p class="fine">${expires}${expires ? ' · ' : ''}Shared view, not a medical record.</p>
      </footer>
    </div>`;

  const btn = doc.getElementById('print-btn');
  if (btn) btn.addEventListener('click', () => (root.ownerDocument || document).defaultView.print());
  return root;
}

export const __test__ = { esc, fmtDate, chip };
