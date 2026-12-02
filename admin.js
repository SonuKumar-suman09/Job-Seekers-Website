const esc = (v) => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
let adminData = null;

document.querySelectorAll('#admSidebar [data-asec]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sec = btn.getAttribute('data-asec');
    document.querySelectorAll('#admSidebar [data-asec]').forEach((b) => {
      b.className = b === btn
        ? 'w-full text-left px-3 py-2.5 rounded-xl bg-slate-900 text-white flex items-center gap-2'
        : 'w-full text-left px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-50 flex items-center gap-2';
    });
    document.querySelectorAll('[data-apanel]').forEach((p) => {
      p.classList.toggle('hidden', p.getAttribute('data-apanel') !== sec);
    });
  });
});

async function loadAdmin() {
  const err = document.getElementById('admErr');
  const [dashRes, healthRes, jobsRes] = await Promise.all([
    fetch('/api/admin/dashboard'),
    fetch('/api/health'),
    fetch('/api/jobs')
  ]);
  const data = await dashRes.json().catch(() => ({}));
  if (!dashRes.ok) {
    err.textContent = data.error || 'Admin authentication required.';
    err.classList.remove('hidden');
    return;
  }
  err.classList.add('hidden');
  adminData = data;
  const s = data.stats || {};
  document.getElementById('admStats').innerHTML = [
    ['Candidates', `${s.activeCandidates ?? 0} / ${s.candidates ?? 0}`],
    ['Employers', s.employers ?? 0],
    ['Verified Companies', `${s.verifiedCompanies ?? 0} / ${s.companies ?? 0}`],
    ['Active Jobs', `${s.activeJobs ?? 0} / ${s.jobs ?? 0}`],
    ['Pending Jobs', s.pendingJobs ?? 0],
    ['Applications', s.applications ?? 0],
    ['Recruiters', s.recruiters ?? 0],
    ['Open Reports', s.openReports ?? 0]
  ].map(([k, v]) => `
    <div class="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <p class="text-[11px] text-slate-500 font-semibold">${k}</p>
      <p class="text-xl font-extrabold text-slate-900">${v}</p>
    </div>
  `).join('');

  renderUsers();
  document.getElementById('admCompanies').innerHTML = (data.companies || []).map((c) => `
    <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
      <div><strong>${esc(c.officialName)}</strong> (${esc(c.headquarters)}) <span class="px-2 py-0.5 rounded bg-slate-100 font-bold">${esc(c.verificationStatus)}</span></div>
      <div class="flex gap-1.5">
        <button onclick="verifyCompany('${esc(c.id)}','verified')" class="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Verify</button>
        <button onclick="verifyCompany('${esc(c.id)}','rejected')" class="px-2.5 py-1 rounded bg-amber-500 text-white font-semibold">Reject</button>
        <button onclick="verifyCompany('${esc(c.id)}','suspended')" class="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold">Suspend</button>
      </div>
    </div>
  `).join('');

  document.getElementById('admRecruiters').innerHTML = (data.recruiters || []).map((r) => `
    <div class="p-3 rounded-xl border border-slate-200 flex justify-between items-center">
      <div><strong>${esc(r.company_name || r.company_id)}</strong> • User: <code>${esc(r.user_id)}</code> <span class="px-2 py-0.5 rounded bg-slate-100">${esc(r.status || 'active')}</span></div>
      <button onclick="toggleRecruiter('${esc(r.id)}','${r.status === 'suspended' ? 'active' : 'suspended'}')" class="px-2.5 py-1 rounded border border-slate-300 font-semibold">${r.status === 'suspended' ? 'Restore' : 'Suspend'}</button>
    </div>
  `).join('') || '<p class="text-slate-500">No recruiters registered.</p>';

  document.getElementById('admJobs').innerHTML = (data.jobs || []).map((j) => `
    <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
      <div><strong>${esc(j.title)}</strong> (${esc(j.company)}) <span class="px-2 py-0.5 rounded bg-slate-100 font-bold">${esc(j.status)}</span></div>
      <div class="flex gap-1.5">
        <button onclick="moderateJob('${esc(j.id)}','Published')" class="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Approve</button>
        <button onclick="moderateJob('${esc(j.id)}','Rejected')" class="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold">Reject</button>
        <button onclick="moderateJob('${esc(j.id)}','Closed')" class="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold">Close</button>
      </div>
    </div>
  `).join('');

  document.getElementById('admApps').innerHTML = (data.applications || []).map((a) => `
    <div class="p-3 rounded-xl border border-slate-200 flex justify-between items-center">
      <div><strong>${esc(a.title)}</strong> (${esc(a.company)}) • <code>${esc(a.id)}</code> • ${esc(a.application_type)}</div>
      <span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">${esc(a.status)}</span>
    </div>
  `).join('') || '<p class="text-slate-500">No applications yet.</p>';

  document.getElementById('admDirectoryList').innerHTML = (data.companyDirectory || []).map((c) => `
    <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
      <div><strong>${esc(c.display_name)}</strong> (<code>${esc(c.company_id)}</code>) • Aliases: ${esc((c.aliases || []).join(', ') || '—')}</div>
      <span class="text-slate-500">${esc(c.data_source)}</span>
    </div>
  `).join('');

  const an = data.analytics || {};
  document.getElementById('admAnalyticsBars').innerHTML = `
    <p><strong>Conversion Rate:</strong> ${an.conversionRate ?? 0}% (${an.totalViews ?? 0} total views)</p>
    <p><strong>By Category:</strong> ${esc(JSON.stringify(an.jobsByCategory || {}))}</p>
    <p><strong>By Status:</strong> ${esc(JSON.stringify(an.appsByStatus || {}))}</p>
  `;

  document.getElementById('admReportsList').innerHTML = (data.reports || []).map((r) => `
    <div class="p-3 rounded-xl border border-slate-200 flex justify-between items-center">
      <div>Job <code>${esc(r.jobId)}</code>: ${esc(r.reason)} (${esc(r.status)})</div>
      ${r.status === 'open' ? `<button onclick="resolveReport('${esc(r.id)}')" class="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold">Resolve</button>` : ''}
    </div>
  `).join('') || '<p class="text-slate-500">No abuse reports.</p>';

  const auditHtml = (data.auditLogs || []).map((a) => `
    <div class="p-2.5 rounded-lg border border-slate-100 bg-slate-50">
      <strong>${esc(a.action)}</strong> • ${esc(a.target_type)}:<code>${esc(a.target_id)}</code>
      <span class="text-slate-400 ml-1">${new Date(a.created_at).toLocaleString('en-IN')}</span>
    </div>
  `).join('') || '<p class="text-slate-500">No audit events yet.</p>';
  document.getElementById('admAudit').innerHTML = auditHtml;
  document.getElementById('admOverviewAudit').innerHTML = (data.auditLogs || []).slice(0, 6).map((a) => `
    <div class="p-2 rounded-lg bg-slate-50 border border-slate-100"><strong>${esc(a.action)}</strong> • <code>${esc(a.target_id)}</code></div>
  `).join('') || '<p class="text-slate-500">No recent activity.</p>';

  if (data.settings) {
    document.getElementById('taxCats').value = (data.settings.categories || []).join(', ');
    document.getElementById('taxSkills').value = (data.settings.skills || []).join(', ');
    document.getElementById('setRequireApproval').checked = Boolean(data.settings.requireJobApproval);
  }

  if (healthRes.ok) {
    const h = await healthRes.json();
    document.getElementById('admDbHealth').innerHTML = `<strong>Database Driver:</strong> ${esc(h.database?.driver)} • <strong>Connected:</strong> ${Boolean(h.database?.connected)} • <strong>Uptime:</strong> ${h.uptimeSeconds}s`;
  }
  if (jobsRes.ok) {
    const jd = await jobsRes.json();
    document.getElementById('admSourcesList').innerHTML = Object.entries(jd.sources || {}).map(([name, cnt]) => `
      <div class="p-3 rounded-xl border border-slate-200 flex justify-between"><strong>${esc(name)}</strong><span>${cnt} active listings</span></div>
    `).join('');
  }
}

function renderUsers() {
  if (!adminData) return;
  const q = (document.getElementById('admUserSearch')?.value || '').toLowerCase();
  const list = (adminData.users || []).filter((u) => !q || `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q));
  document.getElementById('admUsers').innerHTML = list.map((u) => `
    <div class="p-3 rounded-xl border border-slate-200 flex justify-between items-center">
      <div><strong>${esc(u.name)}</strong> (${esc(u.role)}) • ${esc(u.email)} <span class="px-1.5 py-0.5 rounded bg-slate-100">${esc(u.status || 'active')}</span></div>
      <button onclick="toggleUser('${esc(u.id)}','${u.status === 'suspended' ? 'active' : 'suspended'}')" class="px-2.5 py-1 rounded border border-slate-300 font-semibold">${u.status === 'suspended' ? 'Restore' : 'Suspend'}</button>
    </div>
  `).join('');
}

document.getElementById('admUserSearch')?.addEventListener('input', renderUsers);
async function verifyCompany(id, verificationStatus) {
  await fetch(`/api/admin/companies/${encodeURIComponent(id)}/verify`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ verificationStatus }) });
  loadAdmin();
}
async function toggleRecruiter(id, status) {
  await fetch(`/api/admin/recruiters/${encodeURIComponent(id)}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
  loadAdmin();
}
async function moderateJob(id, status) {
  await fetch(`/api/admin/jobs/${encodeURIComponent(id)}/moderate`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
  loadAdmin();
}
async function toggleUser(id, status) {
  await fetch(`/api/admin/users/${encodeURIComponent(id)}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
  loadAdmin();
}
async function resolveReport(id) {
  await fetch(`/api/admin/reports/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'resolved' }) });
  loadAdmin();
}

document.getElementById('admMergeForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/admin/company-directory/merge', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sourceId: document.getElementById('mergeSourceId').value, targetId: document.getElementById('mergeTargetId').value })
  });
  e.target.reset();
  loadAdmin();
});

document.getElementById('admTaxonomyForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/admin/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      categories: document.getElementById('taxCats').value.split(',').map((s) => s.trim()).filter(Boolean),
      skills: document.getElementById('taxSkills').value.split(',').map((s) => s.trim()).filter(Boolean)
    })
  });
  loadAdmin();
});

document.getElementById('saveSysSettingsBtn')?.addEventListener('click', async () => {
  await fetch('/api/admin/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requireJobApproval: Boolean(document.getElementById('setRequireApproval')?.checked) })
  });
  loadAdmin();
});

document.addEventListener('DOMContentLoaded', loadAdmin);
