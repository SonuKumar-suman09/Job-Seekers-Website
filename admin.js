const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let adminData = null;
let adminMe = null;
let jobModTab = 'ALL';

function showAdmToast(msg, type = 'success') {
  const host = document.getElementById('admToastHost');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold ${type === 'error' ? 'bg-[#EF4444] text-white' : 'bg-[#10B981] text-white'}`;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function confirmAdmAction(title, msg) {
  return new Promise((resolve) => {
    const modal = document.getElementById('admConfirmModal');
    if (!modal) return resolve(window.confirm(msg));
    document.getElementById('admConfirmTitle').textContent = title;
    document.getElementById('admConfirmMsg').textContent = msg;
    modal.classList.remove('hidden');
    const okBtn = document.getElementById('admConfirmOk');
    const cancelBtn = document.getElementById('admConfirmCancel');
    const done = (val) => {
      modal.classList.add('hidden');
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      resolve(val);
    };
    okBtn.onclick = () => done(true);
    cancelBtn.onclick = () => done(false);
  });
}

function hasPerm(perm) {
  const perms = adminMe?.permissions || [];
  return perms.includes('*') || perms.includes(perm);
}

function switchAdminTab(sec) {
  document.querySelectorAll('#admSidebar [data-asec]').forEach((b) => {
    const on = b.getAttribute('data-asec') === sec;
    b.className = on
      ? 'w-full text-left px-3 py-2 rounded-xl bg-[#3978F6] text-white flex items-center gap-2'
      : 'w-full text-left px-3 py-2 rounded-xl text-[#A7B4CC] hover:bg-[#14213D] hover:text-white flex items-center gap-2';
  });
  document.querySelectorAll('[data-apanel]').forEach((p) => {
    p.classList.toggle('hidden', p.getAttribute('data-apanel') !== sec);
  });
}

document.querySelectorAll('#admSidebar [data-asec]').forEach((btn) => {
  btn.addEventListener('click', () => switchAdminTab(btn.getAttribute('data-asec')));
});

document.getElementById('admMobileMenuBtn')?.addEventListener('click', () => {
  document.getElementById('admSidebarWrap')?.classList.toggle('hidden');
});

document.getElementById('admSidebarToggle')?.addEventListener('click', () => {
  const wrap = document.getElementById('admSidebarWrap');
  const main = document.getElementById('admMain');
  if (!wrap || !main) return;
  wrap.classList.toggle('lg:hidden');
  main.classList.toggle('lg:col-span-5');
  main.classList.toggle('lg:col-span-4');
});

document.getElementById('admNavSearch')?.addEventListener('input', (e) => {
  const q = e.target.value.trim().toLowerCase();
  document.querySelectorAll('#admSidebar [data-asec]').forEach((btn) => {
    const txt = btn.textContent.toLowerCase();
    btn.classList.toggle('hidden', Boolean(q && !txt.includes(q)));
  });
});

document.getElementById('admProfileBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  document.getElementById('admProfileMenu')?.classList.toggle('hidden');
});
document.addEventListener('click', () => document.getElementById('admProfileMenu')?.classList.add('hidden'));

document.getElementById('admLogoutBtn')?.addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = 'admin-login.html';
});

async function loadAdmin() {
  const err = document.getElementById('admErr');
  const meRes = await fetch('/api/admin/me');
  if (meRes.status === 401 || meRes.status === 403) {
    window.location.href = 'admin-login.html';
    return;
  }
  adminMe = await meRes.json().catch(() => ({}));
  document.getElementById('admProfileName').textContent = adminMe.user?.name || 'Admin';
  document.getElementById('admProfileEmail').textContent = adminMe.user?.email || '';
  document.getElementById('admRoleBadge').textContent = String(adminMe.adminRole || 'admin').replace('_', ' ');

  // Hide unauthorized nav items based on RBAC
  document.querySelectorAll('#admSidebar [data-perm]').forEach((btn) => {
    const p = btn.getAttribute('data-perm');
    if (p && !hasPerm(p)) btn.classList.add('hidden');
  });
  if (hasPerm('manage_admins')) {
    document.getElementById('admStaffProvisionWrap')?.classList.remove('hidden');
  }

  const [dashRes, healthRes] = await Promise.all([
    fetch('/api/admin/dashboard'),
    fetch('/api/health')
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
    ['Candidates (Active/Total)', `${s.activeCandidates ?? 0} / ${s.candidates ?? 0}`],
    ['Employers', s.employers ?? 0],
    ['Verified Companies', `${s.verifiedCompanies ?? 0} / ${s.companies ?? 0}`],
    ['Pending Verifications', s.pendingVerifications ?? 0],
    ['Jobs (Active/Total)', `${s.activeJobs ?? 0} / ${s.jobs ?? 0}`],
    ['Draft / Pending Jobs', `${s.draftJobs ?? 0} / ${s.pendingJobs ?? 0}`],
    ['Applications / Shortlisted', `${s.applications ?? 0} / ${s.shortlistedApplications ?? 0}`],
    ['Interviews / Open Reports', `${s.interviewsScheduled ?? 0} / ${s.openReports ?? 0}`]
  ].map(([k, v]) => `
    <div class="bg-[#101B33] rounded-2xl border border-[#263653] p-4">
      <p class="text-[11px] text-[#A7B4CC] font-semibold">${k}</p>
      <p class="text-xl font-extrabold text-[#F8FAFC] mt-1">${v}</p>
    </div>
  `).join('');

  document.getElementById('admPendingTasks').innerHTML = `
    <button type="button" onclick="switchAdminTab('companies')" class="w-full p-3 rounded-xl bg-[#14213D] border border-[#263653] flex justify-between items-center hover:border-[#3978F6]">
      <span>Company Verification Requests</span>
      <span class="px-2 py-0.5 rounded-full bg-[#F59E0B]/20 text-[#F59E0B] font-bold">${s.pendingVerifications ?? 0}</span>
    </button>
    <button type="button" onclick="switchAdminTab('jobs')" class="w-full p-3 rounded-xl bg-[#14213D] border border-[#263653] flex justify-between items-center hover:border-[#3978F6]">
      <span>Jobs Pending Approval</span>
      <span class="px-2 py-0.5 rounded-full bg-[#3978F6]/20 text-[#3978F6] font-bold">${s.pendingJobs ?? 0}</span>
    </button>
    <button type="button" onclick="switchAdminTab('reports')" class="w-full p-3 rounded-xl bg-[#14213D] border border-[#263653] flex justify-between items-center hover:border-[#3978F6]">
      <span>Open Abuse Reports</span>
      <span class="px-2 py-0.5 rounded-full bg-[#EF4444]/20 text-[#EF4444] font-bold">${s.openReports ?? 0}</span>
    </button>
  `;

  renderUsers();
  renderCompanies();
  renderRecruiters();
  renderJobTabs();
  renderJobs();
  renderApplications();
  renderDirectory();
  renderSources();
  renderReports();
  renderAnalytics();
  renderAnnouncements();
  renderAuditLogs();

  document.getElementById('admOverviewAudit').innerHTML = (data.auditLogs || []).slice(0, 6).map((a) => `
    <div class="p-2.5 rounded-xl bg-[#14213D] border border-[#263653] flex justify-between gap-2">
      <span><strong class="text-[#F8FAFC]">${esc(a.action)}</strong> • <code>${esc(a.target_id)}</code></span>
      <span class="text-[#8291AA] text-[10px]">${new Date(a.created_at).toLocaleString('en-IN')}</span>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No recent activity.</p>';

  if (data.settings) {
    document.getElementById('taxCats').value = (data.settings.categories || []).join(', ');
    document.getElementById('taxRoles').value = (data.settings.jobRoles || []).join(', ');
    document.getElementById('taxSkills').value = (data.settings.skills || []).join(', ');
    document.getElementById('taxExp').value = (data.settings.experienceLevels || []).join(', ');
    document.getElementById('taxLocs').value = (data.settings.locations || []).join(', ');
    document.getElementById('setPlatformName').value = data.settings.platformName || 'CareerHub India';
    document.getElementById('setExpDays').value = data.settings.jobExpirationDays || 45;
    document.getElementById('setRequireApproval').checked = Boolean(data.settings.requireJobApproval);
    document.getElementById('setAllowReg').checked = data.settings.allowPublicRegistration !== false;
    document.getElementById('setReqVerif').checked = data.settings.requireCompanyVerification !== false;
    document.getElementById('setMaintMode').checked = Boolean(data.settings.maintenanceMode);
  }

  if (healthRes.ok) {
    const h = await healthRes.json();
    document.getElementById('admDbHealth').innerHTML = `<strong>Database Driver:</strong> ${esc(h.database?.driver)} • <strong>Connected:</strong> ${Boolean(h.database?.connected)} • <strong>Uptime:</strong> ${h.uptimeSeconds}s`;
  }
}

function renderUsers() {
  if (!adminData) return;
  const q = (document.getElementById('admUserSearch')?.value || '').toLowerCase();
  const roleF = document.getElementById('admUserRoleFilter')?.value || '';
  const statusF = document.getElementById('admUserStatusFilter')?.value || '';
  const list = (adminData.users || []).filter((u) => {
    if (roleF && u.role !== roleF) return false;
    if (statusF && (u.status || 'active') !== statusF) return false;
    if (q && !`${u.id} ${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q)) return false;
    return true;
  });
  document.getElementById('admUsers').innerHTML = list.map((u) => `
    <div class="p-3 rounded-xl border border-[#263653] bg-[#14213D] flex flex-wrap justify-between items-center gap-2">
      <div>
        <strong class="text-[#F8FAFC]">${esc(u.name)}</strong> (${esc(u.email)})
        <span class="ml-1 px-2 py-0.5 rounded bg-[#0B152A] border border-[#263653] text-[#3978F6] font-bold">${esc(u.role)}</span>
        <span class="ml-1 px-2 py-0.5 rounded ${u.status === 'suspended' ? 'bg-[#EF4444]/20 text-[#EF4444]' : 'bg-[#10B981]/20 text-[#10B981]'} font-bold">${esc(u.status || 'active')}</span>
        <p class="text-[10px] text-[#8291AA] mt-0.5">ID: <code>${esc(u.id)}</code> • Registered ${u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—'}</p>
      </div>
      <div class="flex gap-1.5">
        <button onclick="viewUserActivity('${esc(u.id)}')" class="px-2.5 py-1 rounded-lg bg-[#0B152A] border border-[#263653] text-[#A7B4CC] hover:text-white font-semibold">Activity</button>
        <button onclick="toggleUser('${esc(u.id)}','${u.status === 'suspended' ? 'active' : 'suspended'}')" class="px-2.5 py-1 rounded-lg ${u.status === 'suspended' ? 'bg-[#10B981] text-white' : 'bg-[#EF4444] text-white'} font-semibold">
          ${u.status === 'suspended' ? 'Restore' : 'Suspend'}
        </button>
      </div>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No users match filters.</p>';
}
['admUserSearch', 'admUserRoleFilter', 'admUserStatusFilter'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', renderUsers);
  document.getElementById(id)?.addEventListener('change', renderUsers);
});

async function viewUserActivity(id) {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/activity`);
  if (!res.ok) return showAdmToast('Cannot load user activity', 'error');
  const d = await res.json();
  document.getElementById('admModalTitle').textContent = `User Activity: ${d.user?.name}`;
  document.getElementById('admModalBody').innerHTML = `
    <p><strong>Email:</strong> ${esc(d.user?.email)} • <strong>Role:</strong> ${esc(d.user?.role)} • <strong>Applications:</strong> ${d.appsCount}</p>
    <p class="font-bold text-[#F8FAFC] pt-2">Recent Audit Events</p>
    ${(d.audits || []).map((a) => `<div class="p-2 rounded bg-[#0B152A] border border-[#263653]">${esc(a.action)} • ${new Date(a.created_at).toLocaleString('en-IN')}</div>`).join('') || '<p>None</p>'}
  `;
  document.getElementById('admDetailModal').classList.remove('hidden');
}
window.viewUserActivity = viewUserActivity;

async function toggleUser(id, status) {
  const ok = await confirmAdmAction(`${status === 'suspended' ? 'Suspend' : 'Restore'} User`, `Are you sure you want to mark this user as ${status}?`);
  if (!ok) return;
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/status`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
  });
  if (res.ok) { showAdmToast(`User ${status}`); loadAdmin(); }
}
window.toggleUser = toggleUser;

function renderCompanies() {
  if (!adminData) return;
  const q = (document.getElementById('admCompanySearch')?.value || '').toLowerCase();
  const list = (adminData.companies || []).filter((c) => !q || `${c.officialName} ${c.headquarters} ${c.industry}`.toLowerCase().includes(q));
  document.getElementById('admCompanies').innerHTML = list.map((c) => `
    <div class="p-3.5 rounded-xl border border-[#263653] bg-[#14213D] flex flex-wrap justify-between items-center gap-2">
      <div>
        <strong class="text-[#F8FAFC]">${esc(c.officialName)}</strong> (${esc(c.headquarters)})
        <span class="ml-1 px-2 py-0.5 rounded bg-[#0B152A] border border-[#263653] font-bold ${c.verificationStatus === 'verified' ? 'text-[#10B981]' : 'text-[#F59E0B]'}">${esc(c.verificationStatus)}</span>
        ${c.verificationRequest?.registrationNumber ? `<p class="text-[11px] text-[#A7B4CC] mt-0.5">Reg: ${esc(c.verificationRequest.registrationNumber)} ${c.verificationRequest.supportingNote ? `• ${esc(c.verificationRequest.supportingNote)}` : ''}</p>` : ''}
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button onclick="verifyCompany('${esc(c.id)}','verified')" class="px-2.5 py-1 rounded-lg bg-[#10B981] text-white font-semibold">Verify</button>
        <button onclick="verifyCompany('${esc(c.id)}','docs_requested')" class="px-2.5 py-1 rounded-lg bg-[#3978F6] text-white font-semibold">Req Docs</button>
        <button onclick="verifyCompany('${esc(c.id)}','rejected')" class="px-2.5 py-1 rounded-lg bg-[#F59E0B] text-slate-950 font-semibold">Reject</button>
        <button onclick="verifyCompany('${esc(c.id)}','suspended')" class="px-2.5 py-1 rounded-lg bg-[#EF4444] text-white font-semibold">Suspend</button>
      </div>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No companies found.</p>';
}
document.getElementById('admCompanySearch')?.addEventListener('input', renderCompanies);

async function verifyCompany(id, verificationStatus) {
  let reason = '';
  if (verificationStatus === 'rejected' || verificationStatus === 'docs_requested') {
    reason = window.prompt(`Reason / instructions for ${verificationStatus}:`, '') || '';
  }
  const res = await fetch(`/api/admin/companies/${encodeURIComponent(id)}/verify`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ verificationStatus, reason })
  });
  if (res.ok) { showAdmToast(`Company status: ${verificationStatus}`); loadAdmin(); }
}
window.verifyCompany = verifyCompany;

function renderRecruiters() {
  document.getElementById('admRecruiters').innerHTML = (adminData?.recruiters || []).map((r) => `
    <div class="p-3 rounded-xl border border-[#263653] bg-[#14213D] flex justify-between items-center">
      <div><strong>${esc(r.company_name || r.company_id)}</strong> • User: <code>${esc(r.user_id)}</code> <span class="px-2 py-0.5 rounded bg-[#0B152A]">${esc(r.status || 'active')}</span></div>
      <button onclick="toggleRecruiter('${esc(r.id)}','${r.status === 'suspended' ? 'active' : 'suspended'}')" class="px-2.5 py-1 rounded-lg border border-[#263653] bg-[#0B152A] font-semibold">${r.status === 'suspended' ? 'Restore' : 'Suspend'}</button>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No recruiters registered.</p>';
}

async function toggleRecruiter(id, status) {
  const res = await fetch(`/api/admin/recruiters/${encodeURIComponent(id)}/status`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
  });
  if (res.ok) { showAdmToast(`Recruiter ${status}`); loadAdmin(); }
}
window.toggleRecruiter = toggleRecruiter;

function renderJobTabs() {
  const tabs = ['ALL', 'Pending Approval', 'Published', 'Draft', 'Rejected', 'Expired', 'Suspended', 'Closed'];
  const jobs = adminData?.jobs || [];
  document.getElementById('admJobTabs').innerHTML = tabs.map((t) => {
    const cnt = t === 'ALL' ? jobs.length : jobs.filter((j) => j.status === t).length;
    return `<button type="button" onclick="jobModTab='${t}';renderJobTabs();renderJobs()" class="px-2.5 py-1 rounded-lg border ${jobModTab === t ? 'bg-[#3978F6] text-white border-[#3978F6]' : 'bg-[#14213D] text-[#A7B4CC] border-[#263653]'}">${t === 'ALL' ? 'All Jobs' : t} (${cnt})</button>`;
  }).join('');
}

function renderJobs() {
  const q = (document.getElementById('admJobSearch')?.value || '').toLowerCase();
  const list = (adminData?.jobs || []).filter((j) => {
    if (jobModTab !== 'ALL' && j.status !== jobModTab) return false;
    if (q && !`${j.title} ${j.company} ${j.location}`.toLowerCase().includes(q)) return false;
    return true;
  });
  document.getElementById('admJobs').innerHTML = list.map((j) => `
    <div class="p-3 rounded-xl border border-[#263653] bg-[#14213D] flex flex-wrap justify-between items-center gap-2">
      <div>
        <strong class="text-[#F8FAFC]">${esc(j.title)}</strong> (${esc(j.company)})
        <span class="ml-1 px-2 py-0.5 rounded bg-[#0B152A] border border-[#263653] font-bold">${esc(j.status)}</span>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button onclick="moderateJob('${esc(j.id)}','Published')" class="px-2.5 py-1 rounded-lg bg-[#10B981] text-white font-semibold">Approve</button>
        <button onclick="moderateJob('${esc(j.id)}','Rejected')" class="px-2.5 py-1 rounded-lg bg-[#F59E0B] text-slate-950 font-semibold">Reject</button>
        <button onclick="moderateJob('${esc(j.id)}','Suspended')" class="px-2.5 py-1 rounded-lg bg-[#EF4444] text-white font-semibold">Suspend</button>
        <button onclick="moderateJob('${esc(j.id)}','Expired')" class="px-2.5 py-1 rounded-lg bg-[#0B152A] border border-[#263653] text-[#A7B4CC] font-semibold">Expire</button>
      </div>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No jobs in this tab.</p>';
}
document.getElementById('admJobSearch')?.addEventListener('input', renderJobs);

async function moderateJob(id, status) {
  let moderationReason = '';
  if (status === 'Rejected' || status === 'Suspended') {
    moderationReason = window.prompt(`Reason for marking job ${status}:`, '') || '';
  }
  const res = await fetch(`/api/admin/jobs/${encodeURIComponent(id)}/moderate`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, moderationReason })
  });
  if (res.ok) { showAdmToast(`Job status updated: ${status}`); loadAdmin(); }
}
window.moderateJob = moderateJob;

function renderApplications() {
  const q = (document.getElementById('admAppSearch')?.value || '').toLowerCase();
  const st = document.getElementById('admAppStatusFilter')?.value || '';
  const list = (adminData?.applications || []).filter((a) => {
    if (st && a.status !== st) return false;
    if (q && !`${a.id} ${a.title} ${a.company} ${a.candidateName}`.toLowerCase().includes(q)) return false;
    return true;
  });
  document.getElementById('admApps').innerHTML = list.map((a) => `
    <div class="p-3 rounded-xl border border-[#263653] bg-[#14213D] flex flex-wrap justify-between items-center gap-2">
      <div>
        <strong class="text-[#F8FAFC]">${esc(a.title)}</strong> (${esc(a.company)}) • <code>${esc(a.id)}</code> • ${esc(a.application_type)}
        <p class="text-[10px] text-[#8291AA]">Candidate: ${esc(a.candidateName)} • Submitted ${a.applied_at ? new Date(a.applied_at).toLocaleDateString('en-IN') : '—'}</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="px-2 py-0.5 rounded bg-[#3978F6]/20 text-[#3978F6] font-bold">${esc(a.status)}</span>
        <button onclick="viewAppEvents('${esc(a.id)}')" class="px-2.5 py-1 rounded-lg bg-[#0B152A] border border-[#263653] text-[#A7B4CC] font-semibold">Audit Events</button>
      </div>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No applications found.</p>';
}
['admAppSearch', 'admAppStatusFilter'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', renderApplications);
  document.getElementById(id)?.addEventListener('change', renderApplications);
});

async function viewAppEvents(id) {
  const res = await fetch(`/api/admin/applications/${encodeURIComponent(id)}/events`);
  if (!res.ok) return;
  const d = await res.json();
  document.getElementById('admModalTitle').textContent = `Application Events: ${id}`;
  document.getElementById('admModalBody').innerHTML = (d.events || []).map((e) => `
    <div class="p-2.5 rounded-lg bg-[#0B152A] border border-[#263653]">
      <strong class="text-[#F8FAFC]">${esc(e.from_status || '—')} → ${esc(e.to_status)}</strong>
      <p class="text-[#A7B4CC]">${esc(e.note || '')} (${esc(e.actor || '')})</p>
    </div>
  `).join('') || '<p>No application events recorded.</p>';
  document.getElementById('admDetailModal').classList.remove('hidden');
}
window.viewAppEvents = viewAppEvents;

function renderDirectory() {
  document.getElementById('admDirectoryList').innerHTML = (adminData?.companyDirectory || []).map((c) => `
    <div class="p-3 rounded-xl border border-[#263653] bg-[#14213D] flex flex-wrap justify-between items-center gap-2">
      <div><strong class="text-[#F8FAFC]">${esc(c.display_name)}</strong> (<code>${esc(c.company_id)}</code>) • Aliases: ${esc((c.aliases || []).join(', ') || '—')}</div>
      <span class="text-[#8291AA]">${esc(c.data_source)}</span>
    </div>
  `).join('');
}

function renderSources() {
  document.getElementById('admSourcesList').innerHTML = (adminData?.sourcesHealth || []).map((s) => `
    <div class="p-3 rounded-xl border border-[#263653] bg-[#14213D] flex flex-wrap justify-between items-center gap-2">
      <div>
        <strong class="text-[#F8FAFC]">${esc(s.name)}</strong>
        <span class="ml-2 px-2 py-0.5 rounded text-[10px] font-bold ${s.enabled ? 'bg-[#10B981]/20 text-[#10B981]' : 'bg-[#EF4444]/20 text-[#EF4444]'}">${s.enabled ? 'Enabled' : 'Disabled'}</span>
        <span class="ml-2 text-[#8291AA]">${s.importedCount} internal records</span>
      </div>
      <button onclick="toggleSource('${esc(s.name)}', ${!s.enabled})" class="px-3 py-1 rounded-lg bg-[#0B152A] border border-[#263653] font-semibold">
        ${s.enabled ? 'Disable' : 'Enable'}
      </button>
    </div>
  `).join('');
}

async function toggleSource(name, enabled) {
  const res = await fetch(`/api/admin/sources/${encodeURIComponent(name)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled })
  });
  if (res.ok) { showAdmToast(`${name} ${enabled ? 'enabled' : 'disabled'}`); loadAdmin(); }
}
window.toggleSource = toggleSource;

function renderReports() {
  const st = document.getElementById('admReportFilter')?.value || '';
  const list = (adminData?.reports || []).filter((r) => !st || r.status === st);
  document.getElementById('admReportsList').innerHTML = list.map((r) => `
    <div class="p-3 rounded-xl border border-[#263653] bg-[#14213D] flex flex-wrap justify-between items-center gap-2">
      <div>
        Job <code>${esc(r.jobId)}</code>: <strong class="text-[#F8FAFC]">${esc(r.reason)}</strong>
        <span class="ml-1 px-2 py-0.5 rounded bg-[#0B152A] font-bold">${esc(r.status)}</span>
      </div>
      <div class="flex gap-1.5">
        <button onclick="updateReport('${esc(r.id)}','investigating')" class="px-2.5 py-1 rounded bg-[#3978F6] text-white font-semibold">Investigate</button>
        <button onclick="updateReport('${esc(r.id)}','resolved')" class="px-2.5 py-1 rounded bg-[#10B981] text-white font-semibold">Resolve</button>
      </div>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No abuse reports.</p>';
}
document.getElementById('admReportFilter')?.addEventListener('change', renderReports);

async function updateReport(id, status) {
  const resolutionReason = status === 'resolved' ? (window.prompt('Resolution reason:', 'Reviewed and resolved') || '') : '';
  const res = await fetch(`/api/admin/reports/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, resolutionReason })
  });
  if (res.ok) { showAdmToast(`Report marked ${status}`); loadAdmin(); }
}
window.updateReport = updateReport;

function renderAnalytics() {
  const an = adminData?.analytics || {};
  const barGroup = (title, obj) => {
    const entries = Object.entries(obj || {});
    const max = Math.max(1, ...entries.map(([, v]) => v));
    return `
      <div class="p-4 rounded-xl bg-[#14213D] border border-[#263653] space-y-2">
        <h3 class="font-bold text-[#F8FAFC]">${title}</h3>
        ${entries.map(([k, v]) => `
          <div class="flex items-center gap-2">
            <span class="w-36 truncate text-[#A7B4CC]">${esc(k)}</span>
            <div class="flex-1 h-2 bg-[#0B152A] rounded-full overflow-hidden"><div class="h-full bg-[#3978F6]" style="width:${Math.round((v / max) * 100)}%"></div></div>
            <span class="w-8 text-right font-bold">${v}</span>
          </div>
        `).join('') || '<p class="text-[#8291AA]">No data yet</p>'}
      </div>
    `;
  };
  document.getElementById('admAnalyticsBars').innerHTML = `
    <div class="p-3 rounded-xl bg-[#14213D] border border-[#263653]">
      <strong>Conversion Rate:</strong> ${an.conversionRate ?? 0}% (${an.totalViews ?? 0} total job views)
    </div>
    ${barGroup('Jobs by Category', an.jobsByCategory)}
    ${barGroup('Applications by Status', an.appsByStatus)}
    ${barGroup('Jobs by Location', an.jobsByLocation)}
  `;
}

document.getElementById('admExportCsvBtn')?.addEventListener('click', () => {
  if (!adminData) return;
  const rows = [['Metric', 'Value'], ...Object.entries(adminData.stats || {})];
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'careerhub-admin-analytics.csv';
  a.click();
  showAdmToast('Analytics CSV exported');
});

function renderAnnouncements() {
  document.getElementById('admAnnouncementsList').innerHTML = (adminData?.adminAnnouncements || []).map((a) => `
    <div class="p-3 rounded-xl border border-[#263653] bg-[#14213D] flex justify-between items-center gap-2">
      <div><strong class="text-[#F8FAFC]">${esc(a.title)}</strong> (${esc(a.targetRole)})<p class="text-[#A7B4CC]">${esc(a.message)}</p></div>
      <span class="px-2 py-0.5 rounded bg-[#10B981]/20 text-[#10B981] font-bold">${a.deliveredCount} delivered</span>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No announcements sent yet.</p>';
}

function renderAuditLogs() {
  const q = (document.getElementById('admAuditSearch')?.value || '').toLowerCase();
  const list = (adminData?.auditLogs || []).filter((a) => !q || `${a.action} ${a.target_type} ${a.target_id} ${a.actor_id}`.toLowerCase().includes(q));
  document.getElementById('admAudit').innerHTML = list.map((a) => `
    <div class="p-2.5 rounded-xl border border-[#263653] bg-[#14213D]">
      <strong class="text-[#F8FAFC]">${esc(a.action)}</strong> • ${esc(a.target_type)}:<code>${esc(a.target_id)}</code>
      <span class="text-[#8291AA] ml-1">by ${esc(a.actor_id)} • ${new Date(a.created_at).toLocaleString('en-IN')}</span>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No audit events match.</p>';
}
document.getElementById('admAuditSearch')?.addEventListener('input', renderAuditLogs);

// Forms
document.getElementById('admAddDirForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/company-directory', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      display_name: document.getElementById('dirAddName').value,
      industry: document.getElementById('dirAddIndustry').value,
      website: document.getElementById('dirAddWebsite').value
    })
  });
  if (res.ok) { e.target.reset(); showAdmToast('Company added to directory'); loadAdmin(); }
});

document.getElementById('admMergeForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/company-directory/merge', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sourceId: document.getElementById('mergeSourceId').value.trim(), targetId: document.getElementById('mergeTargetId').value.trim() })
  });
  if (res.ok) { e.target.reset(); showAdmToast('Duplicate merged'); loadAdmin(); }
});

document.getElementById('admTaxonomyForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const split = (id) => document.getElementById(id).value.split(',').map((s) => s.trim()).filter(Boolean);
  const res = await fetch('/api/admin/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      categories: split('taxCats'),
      jobRoles: split('taxRoles'),
      skills: split('taxSkills'),
      experienceLevels: split('taxExp'),
      locations: split('taxLocs')
    })
  });
  if (res.ok) { showAdmToast('Taxonomy updated'); loadAdmin(); }
});

document.getElementById('admBroadcastForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/notifications/broadcast', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: document.getElementById('bcTitle').value,
      targetRole: document.getElementById('bcTargetRole').value,
      message: document.getElementById('bcMessage').value
    })
  });
  if (res.ok) { e.target.reset(); showAdmToast('Announcement broadcast sent'); loadAdmin(); }
});

document.getElementById('saveSysSettingsBtn')?.addEventListener('click', async () => {
  const res = await fetch('/api/admin/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platformName: document.getElementById('setPlatformName').value,
      jobExpirationDays: Number(document.getElementById('setExpDays').value || 45),
      requireJobApproval: document.getElementById('setRequireApproval').checked,
      allowPublicRegistration: document.getElementById('setAllowReg').checked,
      requireCompanyVerification: document.getElementById('setReqVerif').checked,
      maintenanceMode: document.getElementById('setMaintMode').checked
    })
  });
  if (res.ok) showAdmToast('Platform settings saved');
});

document.getElementById('admStaffForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/staff', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: document.getElementById('stName').value,
      email: document.getElementById('stEmail').value,
      adminRole: document.getElementById('stRole').value,
      password: document.getElementById('stPass').value
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showAdmToast(data.error || 'Failed to provision staff', 'error');
  e.target.reset();
  showAdmToast('Admin staff account provisioned');
  loadAdmin();
});

async function loadEmailSchedulerPanel() {
  const statsEl = document.getElementById('admEmailStats');
  const queueEl = document.getElementById('admEmailQueue');
  const fbEl = document.getElementById('admFeedbackList');
  const logsEl = document.getElementById('admEmailLogs');
  if (!statsEl || !queueEl || !fbEl || !logsEl) return;

  const res = await fetch('/api/admin/email-scheduler');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return;

  const s = data.stats || {};
  const cards = [
    ['Total Scheduled', s.total ?? 0, 'text-[#F8FAFC]'],
    ['Pending', s.pending ?? 0, 'text-[#F59E0B]'],
    ['Sent', s.sent ?? 0, 'text-[#10B981]'],
    ['Failed', s.failed ?? 0, 'text-[#EF4444]'],
    ['Feedback', s.feedbackCount ?? 0, 'text-[#3978F6]'],
    ['Avg Rating', s.avgRating ? `${s.avgRating} ★` : '—', 'text-[#F59E0B]']
  ];
  statsEl.innerHTML = cards.map(([k, v, cls]) => `
    <div class="p-3 rounded-xl bg-[#14213D] border border-[#263653]">
      <p class="text-[11px] text-[#A7B4CC]">${k}</p>
      <p class="text-lg font-extrabold ${cls} mt-0.5">${v}</p>
    </div>
  `).join('');

  const badgeCls = (st) => {
    if (st === 'sent') return 'bg-[#10B981]/15 text-[#10B981]';
    if (st === 'failed') return 'bg-[#EF4444]/15 text-[#EF4444]';
    if (st === 'cancelled') return 'bg-slate-500/20 text-[#A7B4CC]';
    if (st === 'processing') return 'bg-[#3978F6]/20 text-[#93C5FD]';
    return 'bg-[#F59E0B]/15 text-[#F59E0B]';
  };

  queueEl.innerHTML = (data.emails || []).map((em) => `
    <div class="p-3 rounded-xl bg-[#14213D] border border-[#263653] flex items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="font-bold text-[#F8FAFC] truncate">${esc(em.recipient_name || 'User')} <span class="font-normal text-[#A7B4CC]">(${esc(em.recipient_email)})</span></p>
        <p class="text-[11px] text-[#A7B4CC] mt-0.5">Scheduled: ${new Date(em.scheduled_at).toLocaleString()} ${em.sent_at ? `• Sent: ${new Date(em.sent_at).toLocaleString()}` : ''}</p>
        ${em.retry_count ? `<p class="text-[10px] text-[#F59E0B]">Retries: ${em.retry_count}/${em.max_retries || 3}</p>` : ''}
        ${em.last_error ? `<p class="text-[10px] text-[#EF4444] mt-0.5">${esc(em.last_error)}</p>` : ''}
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${badgeCls(em.status)}">${esc(em.status)}</span>
        ${(em.status === 'pending' || em.status === 'failed') ? `<button type="button" onclick="cancelScheduledEmail('${esc(em.id)}')" class="px-2 py-1 rounded bg-[#0B152A] border border-[#263653] text-[#A7B4CC] hover:text-white text-[10px]">Cancel</button>` : ''}
      </div>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No scheduled welcome emails yet.</p>';

  fbEl.innerHTML = (data.feedback || []).map((f) => `
    <div class="p-3 rounded-xl bg-[#14213D] border border-[#263653] space-y-1">
      <div class="flex items-center justify-between gap-2">
        <span class="font-bold text-[#F8FAFC]">${esc(f.user_name || 'User')}</span>
        <span class="text-[#F59E0B] font-extrabold">${'★'.repeat(Number(f.rating || 0))}${'☆'.repeat(5 - Number(f.rating || 0))} (${f.rating}/5)</span>
      </div>
      ${f.liked ? `<p class="text-[11px] text-[#CBD5E1]"><strong>Liked:</strong> ${esc(f.liked)}</p>` : ''}
      ${f.improvement ? `<p class="text-[11px] text-[#CBD5E1]"><strong>Improve:</strong> ${esc(f.improvement)}</p>` : ''}
      ${f.comment ? `<p class="text-[11px] text-[#A7B4CC]">${esc(f.comment)}</p>` : ''}
      <p class="text-[10px] text-[#8291AA]">${new Date(f.created_at).toLocaleString()}</p>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No user feedback submitted yet.</p>';

  logsEl.innerHTML = (data.logs || []).map((l) => `
    <div class="p-2 rounded-lg bg-[#14213D] border border-[#263653] flex items-center justify-between gap-2">
      <span><strong class="text-[#93C5FD]">${esc(l.event)}</strong> • ${esc(l.scheduled_email_id)} ${l.details ? `— <span class="text-[#A7B4CC]">${esc(l.details)}</span>` : ''}</span>
      <span class="text-[10px] text-[#8291AA] shrink-0">${new Date(l.created_at).toLocaleString()}</span>
    </div>
  `).join('') || '<p class="text-[#8291AA]">No email activity logs yet.</p>';
}
window.loadEmailSchedulerPanel = loadEmailSchedulerPanel;

async function runEmailSchedulerNow() {
  const res = await fetch('/api/admin/email-scheduler/run', { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showAdmToast(data.error || 'Failed to run scheduler', 'error');
  const s = data.summary || {};
  showAdmToast(`Processed ${s.processed || 0} email(s): ${s.sent || 0} sent, ${s.retried || 0} retried`);
  loadEmailSchedulerPanel();
}
window.runEmailSchedulerNow = runEmailSchedulerNow;

async function cancelScheduledEmail(id) {
  const res = await fetch(`/api/admin/email-scheduler/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
  if (res.ok) {
    showAdmToast('Scheduled email cancelled');
    loadEmailSchedulerPanel();
  }
}
window.cancelScheduledEmail = cancelScheduledEmail;

document.addEventListener('DOMContentLoaded', () => {
  const sec = new URLSearchParams(window.location.search).get('sec');
  if (sec) switchAdminTab(sec);
  loadAdmin();
  loadEmailSchedulerPanel();
});
