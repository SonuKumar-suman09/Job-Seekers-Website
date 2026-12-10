const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const KANBAN_STAGES = ['Submitted', 'Under Review', 'Shortlisted', 'Assessment', 'Interview Scheduled', 'Selected', 'Rejected'];

let employerJobsCache = [];
let recruiterAppsCache = [];
let atsViewMode = 'table';
let atsStageFilter = 'ALL';

function showEmpToast(message, type = 'success') {
  const host = document.getElementById('empToastContainer');
  if (!host) return;
  const el = document.createElement('div');
  const cls = type === 'error'
    ? 'bg-rose-600 text-white'
    : type === 'info'
      ? 'bg-blue-600 text-white'
      : 'bg-emerald-600 text-white';
  el.className = `px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold ${cls} transition-opacity duration-300`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

function confirmEmpAction(title, msg) {
  return new Promise((resolve) => {
    const modal = document.getElementById('empConfirmModal');
    if (!modal) return resolve(window.confirm(msg));
    document.getElementById('empConfirmTitle').textContent = title;
    document.getElementById('empConfirmMsg').textContent = msg;
    modal.classList.remove('hidden');
    const okBtn = document.getElementById('empConfirmOk');
    const cancelBtn = document.getElementById('empConfirmCancel');
    const cleanup = (val) => {
      modal.classList.add('hidden');
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      resolve(val);
    };
    okBtn.onclick = () => cleanup(true);
    cancelBtn.onclick = () => cleanup(false);
  });
}

function switchEmpTab(sec) {
  document.querySelectorAll('#empSidebar [data-sec]').forEach((b) => {
    const active = b.getAttribute('data-sec') === sec;
    b.className = active
      ? 'w-full text-left px-3 py-2.5 rounded-xl bg-blue-50 text-blue-700 flex items-center gap-2'
      : 'w-full text-left px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-50 flex items-center gap-2';
  });
  document.querySelectorAll('[data-panel]').forEach((p) => {
    p.classList.toggle('hidden', p.getAttribute('data-panel') !== sec);
  });
}
window.switchEmpTab = switchEmpTab;

document.querySelectorAll('#empSidebar [data-sec]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sec = btn.getAttribute('data-sec');
    switchEmpTab(sec);
    if (sec === 'notifications') loadEmpNotifications();
  });
});

async function switchToEmployerAccount() {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  } catch {}
  try {
    localStorage.removeItem('careerhubSessionUser');
    sessionStorage.removeItem('careerhubSessionUser');
  } catch {}
  window.location.href = 'login.html?redirect=employer.html';
}
window.switchToEmployerAccount = switchToEmployerAccount;

function renderEmpAccessCard({ unauthenticated = false, user = null, message = '' }) {
  const sidebar = document.getElementById('empSidebar');
  const mainWs = document.getElementById('empMainWorkspace');
  const badge = document.getElementById('empCompanyBadge');
  const err = document.getElementById('empAuthError');

  if (sidebar) sidebar.classList.add('hidden');
  document.querySelectorAll('[data-panel]').forEach((p) => p.classList.add('hidden'));
  if (mainWs) {
    mainWs.classList.remove('lg:col-span-4');
    mainWs.classList.add('lg:col-span-5');
  }

  if (badge) {
    badge.textContent = unauthenticated ? 'Sign In Required' : 'Access Restricted';
    badge.className = 'hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200';
  }

  const role = String(user?.role || '').toLowerCase();
  const isCandidate = role === 'candidate';
  const isAdmin = role === 'admin' || role === 'moderator' || role === 'support';
  const primaryHref = isAdmin ? 'admin.html' : isCandidate ? 'dashboard.html' : 'login.html?redirect=employer.html';
  const primaryLabel = isAdmin ? 'Go to Admin Control Panel' : isCandidate ? 'Go to Candidate Dashboard' : 'Sign In as Employer';

  const accountSummary = user
    ? `<p class="text-xs text-slate-500 mt-1">Currently signed in as <strong class="text-slate-700">${esc(user.name || user.email)}</strong> (${esc(user.email || '')}) &bull; Role: <span class="uppercase font-bold">${esc(user.role || 'user')}</span></p>`
    : '';

  err.className = 'max-w-xl mx-auto my-8 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm text-center space-y-4';
  err.innerHTML = `
    <div class="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto text-lg">
      <i class="fas ${unauthenticated ? 'fa-lock' : 'fa-user-shield'}"></i>
    </div>
    <div>
      <h1 class="text-lg font-extrabold text-slate-900">${unauthenticated ? 'Employer & Recruiter Sign-In Required' : 'Employer Portal Access Restricted'}</h1>
      <p class="text-xs sm:text-sm text-slate-600 mt-1.5">
        ${unauthenticated
          ? 'Please sign in with an Employer or Recruiter account to post jobs, manage your company profile, and review applicants.'
          : esc(message || 'Only Employer or Recruiter accounts can access the Employer Portal.')}
      </p>
      ${accountSummary}
    </div>
    <div class="flex flex-wrap items-center justify-center gap-2.5 pt-2 text-xs font-bold">
      <a href="${primaryHref}" class="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition">${primaryLabel}</a>
      <a href="home.html" class="px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 transition">Browse Live Jobs</a>
      ${user ? `<button type="button" onclick="switchToEmployerAccount()" class="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 transition">Switch to Employer Account</button>` : ''}
    </div>
  `;
  err.classList.remove('hidden');
}

async function loadEmployerDashboard() {
  const err = document.getElementById('empAuthError');
  const ovRes = await fetch('/api/employer/overview');
  const ov = await ovRes.json().catch(() => ({}));
  if (!ovRes.ok) {
    let meUser = null;
    try {
      const meRes = await fetch('/api/auth/me', { credentials: 'include' });
      if (meRes.ok) {
        const meData = await meRes.json().catch(() => ({}));
        meUser = meData.user || null;
      }
    } catch {}
    renderEmpAccessCard({
      unauthenticated: ovRes.status === 401 || !meUser,
      user: meUser,
      message: ovRes.status === 403
        ? 'Your current account does not have Employer or Recruiter permissions for this workspace.'
        : (ov.error || 'Employer or Recruiter sign-in required.')
    });
    return;
  }
  err.classList.add('hidden');
  const m = ov.metrics || {};
  document.getElementById('empCompanyBadge').textContent = ov.company?.officialName || 'Employer';
  const verBadge = document.getElementById('empVerifiedBadge');
  if (verBadge) {
    verBadge.classList.toggle('hidden', ov.company?.verificationStatus !== 'verified');
  }
  if (ov.company?.slug) {
    const lnk = document.getElementById('publicCompanyLink');
    lnk.href = `/companies/${encodeURIComponent(ov.company.slug)}`;
    lnk.classList.remove('hidden');
  }
  document.getElementById('empCurrentPlan').textContent = ov.subscription?.plan || 'Free Employer';

  const pct = Number(ov.profileCompletion || 0);
  const pctEl = document.getElementById('empProfilePct');
  const barEl = document.getElementById('empProfileBar');
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (barEl) barEl.style.width = `${pct}%`;

  const cards = [
    ['Total Jobs', m.totalJobsPosted], ['Active Jobs', m.activeJobs],
    ['Draft Jobs', m.draftJobs], ['Pending Approval', m.pendingApprovalJobs],
    ['Total Applications', m.totalApplications], ['New Applicants', m.newApplications],
    ['Shortlisted', m.shortlistedCandidates], ['Upcoming Interviews', m.interviewsScheduled]
  ];
  document.getElementById('empMetricsGrid').innerHTML = cards.map(([k, v]) => `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
      <p class="text-[11px] font-semibold text-slate-500">${k}</p>
      <p class="text-xl font-extrabold text-slate-900 mt-1">${v ?? 0}</p>
    </div>
  `).join('');

  const pipe = ov.pipeline || {};
  const maxPipe = Math.max(1, ...Object.values(pipe));
  document.getElementById('empPipelineBars').innerHTML = Object.entries(pipe).map(([stage, count]) => `
    <div class="flex items-center gap-3">
      <span class="w-36 font-semibold text-slate-700">${esc(stage)}</span>
      <div class="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
        <div class="h-full bg-blue-600 rounded-full" style="width:${Math.round((count / maxPipe) * 100)}%"></div>
      </div>
      <span class="w-8 text-right font-bold">${count}</span>
    </div>
  `).join('') || '<p class="text-slate-500">No applications yet.</p>';

  const tlHost = document.getElementById('empActivityTimeline');
  if (tlHost) {
    const tl = ov.activityTimeline || [];
    tlHost.innerHTML = tl.length
      ? tl.map((a) => `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
            <span class="font-semibold text-slate-800">${esc(a.action)}</span>
            <span class="text-[10px] text-slate-500">${new Date(a.createdAt || a.created_at).toLocaleString('en-IN')}</span>
          </div>
        `).join('')
      : '<p class="text-slate-500">No recent hiring activity yet.</p>';
  }

  const rjHost = document.getElementById('empRecentJobs');
  if (rjHost) {
    const rj = ov.recentJobs || [];
    rjHost.innerHTML = rj.length
      ? rj.map((j) => `
          <div class="p-2.5 rounded-xl border border-slate-100 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="font-bold text-slate-900 truncate">${esc(j.title)}</p>
              <p class="text-[11px] text-slate-500">${esc(j.location)} • ${j.views || 0} views</p>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold shrink-0">${esc(j.status)}</span>
          </div>
        `).join('')
      : '<p class="text-slate-500">No jobs posted yet. Click "+ Post a Job" to start hiring.</p>';
  }

  const raHost = document.getElementById('empRecentApps');
  if (raHost) {
    const ra = ov.recentApplications || [];
    raHost.innerHTML = ra.length
      ? ra.map((a) => `
          <div class="p-2.5 rounded-xl border border-slate-100 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="font-bold text-slate-900 truncate">${esc(a.candidateName)}</p>
              <p class="text-[11px] text-slate-500 truncate">${esc(a.jobTitle)} • ${esc(a.id)}</p>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold shrink-0">${esc(a.status)}</span>
          </div>
        `).join('')
      : '<p class="text-slate-500">No applications received yet.</p>';
  }

  if (ov.company) {
    const c = ov.company;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    set('cmpOfficialName', c.officialName);
    set('cmpLogoUrl', c.logoUrl);
    set('cmpWebsite', c.website);
    set('cmpIndustry', c.industry);
    set('cmpSize', c.size);
    set('cmpHq', c.headquarters);
    set('cmpFounded', c.foundedYear);
    set('cmpLocations', (c.officeLocations || []).join(', '));
    set('cmpContactEmail', c.contactEmail);
    set('cmpContactPhone', c.contactPhone);
    set('cmpLinkedin', c.socialLinks?.linkedin || '');
    set('cmpTech', (c.technologies || []).join(', '));
    set('cmpBenefits', (c.benefits || []).join(', '));
    set('cmpCulture', c.workCulture);
    set('cmpAbout', c.about);

    const vStatus = c.verificationStatus || 'pending';
    const vb = document.getElementById('cmpVerifStatusBadge');
    if (vb) {
      vb.textContent = vStatus === 'verified' ? '✓ Verified Company' : vStatus === 'pending_review' ? 'Pending Admin Review' : 'Pending Verification';
      vb.className = `px-2.5 py-1 rounded-full text-[11px] font-bold ${vStatus === 'verified' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`;
    }
  }

  if (ov.currentUser) {
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    set('accName', ov.currentUser.name);
    set('accEmail', ov.currentUser.email);
    set('accPhone', ov.currentUser.phone);
    set('accDesignation', ov.currentUser.designation);
  }

  await Promise.all([
    loadCompanyJobs(),
    loadKanbanAts(),
    loadInterviews(),
    loadAssessments(),
    loadConversations(),
    loadTeam(),
    loadEmpNotifications(),
    loadBillingData()
  ]);
}

// ====== MANAGE JOBS ======
async function loadCompanyJobs() {
  const res = await fetch('/api/employer/jobs');
  if (!res.ok) return;
  const { jobs } = await res.json();
  employerJobsCache = jobs || [];

  const atsJobSel = document.getElementById('atsJobFilter');
  if (atsJobSel) {
    const cur = atsJobSel.value;
    atsJobSel.innerHTML = '<option value="">All Jobs</option>' + employerJobsCache.map((j) => `<option value="${esc(j.id)}">${esc(j.title)}</option>`).join('');
    atsJobSel.value = cur;
  }
  renderManageJobsList();
}

function renderManageJobsList() {
  const filter = document.getElementById('mjStatusFilter')?.value || 'ALL';
  const list = filter === 'ALL' ? employerJobsCache : employerJobsCache.filter((j) => j.status === filter);
  document.getElementById('empJobsList').innerHTML = list.map((j) => `
    <div class="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <p class="font-bold text-slate-900">${esc(j.title)} <span class="ml-2 px-2 py-0.5 rounded-full bg-slate-100 text-[10px]">${esc(j.status)}</span></p>
        <p class="text-slate-600 mt-0.5">${esc(j.location)} • ${esc(j.salary)} • ${esc(j.workMode || '')} • ${j.views || 0} views</p>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button type="button" onclick="editCompanyJob('${esc(j.id)}')" class="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold">Edit</button>
        <button type="button" onclick="previewCompanyJob('${esc(j.id)}')" class="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold">Preview</button>
        <button type="button" onclick="setJobStatus('${esc(j.id)}','Pending Approval')" class="px-2.5 py-1 rounded bg-indigo-600 text-white font-semibold">Submit Approval</button>
        <button type="button" onclick="setJobStatus('${esc(j.id)}','Published')" class="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Publish</button>
        <button type="button" onclick="setJobStatus('${esc(j.id)}','Paused')" class="px-2.5 py-1 rounded bg-amber-500 text-white font-semibold">Pause</button>
        <button type="button" onclick="setJobStatus('${esc(j.id)}','Closed')" class="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold">Close</button>
        <button type="button" onclick="duplicateCompanyJob('${esc(j.id)}')" class="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">Duplicate</button>
        ${!j.featured ? `<button type="button" onclick="startFeaturedJobCheckout('${esc(j.id)}')" class="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-bold">★ Boost Job</button>` : '<span class="px-2 py-1 rounded bg-emerald-100 text-emerald-700 font-bold">★ Featured</span>'}
      </div>
    </div>
  `).join('') || '<p class="text-slate-500 py-4 text-center">No jobs match this filter.</p>';
}
document.getElementById('mjStatusFilter')?.addEventListener('change', renderManageJobsList);

function editCompanyJob(jobId) {
  const j = employerJobsCache.find((x) => x.id === jobId);
  if (!j) return;
  document.getElementById('pjEditId').value = j.id;
  document.getElementById('pjHeading').textContent = `Edit Job: ${j.title}`;
  document.getElementById('pjCancelEditBtn').classList.remove('hidden');
  document.getElementById('pjSubmitBtn').textContent = 'Update Job Listing';
  document.getElementById('pjTitle').value = j.title || '';
  document.getElementById('pjDepartment').value = j.department || '';
  document.getElementById('pjCategory').value = j.category || '';
  document.getElementById('pjLocation').value = j.location || '';
  document.getElementById('pjType').value = j.type || 'Full-Time';
  document.getElementById('pjWorkMode').value = j.workMode || 'Hybrid';
  document.getElementById('pjExp').value = j.experienceLevel || '';
  document.getElementById('pjEducation').value = j.education || '';
  document.getElementById('pjOpenings').value = j.vacancies || 1;
  document.getElementById('pjSalMin').value = j.salaryMin || '';
  document.getElementById('pjSalMax').value = j.salaryMax || '';
  document.getElementById('pjDeadline').value = j.deadline || '';
  document.getElementById('pjSkills').value = (j.tags || []).join(', ');
  document.getElementById('pjPrefSkills').value = j.preferredQualifications || '';
  document.getElementById('pjDesc').value = j.fullDescription || j.description || '';
  document.getElementById('pjResp').value = j.responsibilities || '';
  document.getElementById('pjScreening').value = (j.screeningQuestions || []).map((q) => q.question || q).join('\n');
  document.getElementById('pjStatus').value = ['Draft', 'Pending Approval', 'Published'].includes(j.status) ? j.status : 'Draft';
  switchEmpTab('post-job');
}
window.editCompanyJob = editCompanyJob;

document.getElementById('pjCancelEditBtn')?.addEventListener('click', () => {
  document.getElementById('empPostJobForm').reset();
  document.getElementById('pjEditId').value = '';
  document.getElementById('pjHeading').textContent = 'Post a Job on CareerHub';
  document.getElementById('pjSubmitBtn').textContent = 'Save Job Listing';
  document.getElementById('pjCancelEditBtn').classList.add('hidden');
});

function previewCompanyJob(jobId) {
  const j = jobId ? employerJobsCache.find((x) => x.id === jobId) : {
    title: document.getElementById('pjTitle').value || 'Untitled Job',
    location: document.getElementById('pjLocation').value || 'India',
    type: document.getElementById('pjType').value,
    workMode: document.getElementById('pjWorkMode').value,
    experienceLevel: document.getElementById('pjExp').value || 'Any',
    salary: document.getElementById('pjSalMin').value && document.getElementById('pjSalMax').value
      ? `₹${document.getElementById('pjSalMin').value}–${document.getElementById('pjSalMax').value} LPA` : 'Not Disclosed',
    fullDescription: document.getElementById('pjDesc').value,
    responsibilities: document.getElementById('pjResp').value,
    tags: document.getElementById('pjSkills').value.split(',').map((s) => s.trim()).filter(Boolean)
  };
  if (!j) return;
  document.getElementById('jpTitle').textContent = j.title;
  document.getElementById('jpBody').innerHTML = `
    <p class="font-semibold text-blue-600">${esc(j.location)} • ${esc(j.type)} • ${esc(j.workMode)} • ${esc(j.salary)}</p>
    <p><strong>Experience:</strong> ${esc(j.experienceLevel)} ${j.education ? `• <strong>Education:</strong> ${esc(j.education)}` : ''}</p>
    <div class="flex flex-wrap gap-1">${(j.tags || []).map((t) => `<span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">${esc(t)}</span>`).join('')}</div>
    <p class="pt-2 whitespace-pre-line">${esc(j.fullDescription || j.description || '')}</p>
    ${j.responsibilities ? `<p class="pt-2"><strong>Responsibilities:</strong><br/>${esc(j.responsibilities)}</p>` : ''}
  `;
  document.getElementById('empJobPreviewModal').classList.remove('hidden');
}
window.previewCompanyJob = previewCompanyJob;
document.getElementById('pjPreviewBtn')?.addEventListener('click', () => previewCompanyJob(null));

async function setJobStatus(jobId, status) {
  if (status === 'Closed') {
    const ok = await confirmEmpAction('Close Job Posting', 'Closing this job removes it from public listings. Continue?');
    if (!ok) return;
  }
  const res = await fetch(`/api/employer/jobs/${encodeURIComponent(jobId)}/status`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
  });
  if (res.ok) {
    showEmpToast(`Job marked as ${status}`);
    loadEmployerDashboard();
  }
}
window.setJobStatus = setJobStatus;

async function duplicateCompanyJob(jobId) {
  const res = await fetch(`/api/employer/jobs/${encodeURIComponent(jobId)}/duplicate`, { method: 'POST' });
  if (res.ok) {
    showEmpToast('Job duplicated as Draft');
    loadEmployerDashboard();
  }
}
window.duplicateCompanyJob = duplicateCompanyJob;

// ====== RECRUITER ATS (TABLE + KANBAN + CANDIDATE MODAL) ======
async function loadKanbanAts() {
  const res = await fetch('/api/recruiter/applications');
  if (!res.ok) return;
  const { applications } = await res.json();
  recruiterAppsCache = applications || [];
  renderAtsStageTabs();
  renderAtsView();
}

function renderAtsStageTabs() {
  const host = document.getElementById('atsStageTabs');
  if (!host) return;
  const tabs = ['ALL', ...KANBAN_STAGES];
  host.innerHTML = tabs.map((st) => {
    const count = st === 'ALL' ? recruiterAppsCache.length : recruiterAppsCache.filter((a) => a.status === st).length;
    const on = atsStageFilter === st;
    return `<button type="button" data-ats-tab="${esc(st)}" class="px-2.5 py-1 rounded-lg border ${on ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}">${st === 'ALL' ? 'All' : esc(st)} (${count})</button>`;
  }).join('');
  host.querySelectorAll('[data-ats-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      atsStageFilter = b.getAttribute('data-ats-tab');
      renderAtsStageTabs();
      renderAtsView();
    });
  });
}

function getFilteredAtsApps() {
  const q = (document.getElementById('atsSearchInput')?.value || '').trim().toLowerCase();
  const jobId = document.getElementById('atsJobFilter')?.value || '';
  const skillQ = (document.getElementById('atsSkillFilter')?.value || '').trim().toLowerCase();
  const expQ = (document.getElementById('atsExpFilter')?.value || '').trim().toLowerCase();

  return recruiterAppsCache.filter((a) => {
    if (atsStageFilter !== 'ALL' && a.status !== atsStageFilter) return false;
    if (jobId && a.job_id !== jobId) return false;
    const p = a.submitted_data?.personal || {};
    const pr = a.submitted_data?.professional || {};
    const skills = (pr.skills || []).join(' ').toLowerCase();
    const exp = String(pr.experienceLevel || '').toLowerCase();
    if (skillQ && !skills.includes(skillQ)) return false;
    if (expQ && !exp.includes(expQ)) return false;
    if (q) {
      const hay = `${p.fullName || ''} ${p.email || ''} ${a.job_snapshot?.title || ''} ${skills} ${a.id}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderAtsView() {
  const apps = getFilteredAtsApps();
  const tableWrap = document.getElementById('empAtsTableWrap');
  const kanbanWrap = document.getElementById('empKanbanBoard');

  tableWrap.classList.toggle('hidden', atsViewMode !== 'table');
  kanbanWrap.classList.toggle('hidden', atsViewMode !== 'kanban');

  if (atsViewMode === 'table') {
    if (!apps.length) {
      tableWrap.innerHTML = '<p class="text-xs text-slate-500 py-6 text-center">No applicants match the current filters.</p>';
    } else {
      tableWrap.innerHTML = `
        <table class="w-full text-left text-xs border-collapse">
          <thead>
            <tr class="border-b border-slate-200 text-slate-500">
              <th class="py-2 pr-3">Candidate</th>
              <th class="py-2 pr-3">Job</th>
              <th class="py-2 pr-3">Skills / Exp</th>
              <th class="py-2 pr-3">Stage</th>
              <th class="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${apps.map((a) => {
              const p = a.submitted_data?.personal || {};
              const pr = a.submitted_data?.professional || {};
              return `
                <tr>
                  <td class="py-2.5 pr-3">
                    <p class="font-bold text-slate-900">${esc(p.fullName || 'Applicant')}</p>
                    <p class="text-[11px] text-slate-500">${esc(p.email || '')} • <code>${esc(a.id)}</code></p>
                  </td>
                  <td class="py-2.5 pr-3 text-slate-700 font-semibold">${esc(a.job_snapshot?.title || '')}</td>
                  <td class="py-2.5 pr-3 text-slate-600">${esc(pr.experienceLevel || '—')} • ${esc((pr.skills || []).slice(0, 3).join(', '))}</td>
                  <td class="py-2.5 pr-3">
                    <select onchange="moveApplicationStage('${esc(a.id)}', this.value)" class="px-2 py-1 rounded-lg border border-slate-300 text-[11px] bg-white">
                      ${KANBAN_STAGES.map((st) => `<option value="${st}" ${a.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                  </td>
                  <td class="py-2.5 text-right space-x-1 whitespace-nowrap">
                    <button type="button" onclick="openCandidateModal('${esc(a.id)}')" class="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">Profile &amp; Resume</button>
                    <button type="button" onclick="moveApplicationStage('${esc(a.id)}','Shortlisted')" class="px-2 py-1 rounded bg-emerald-600 text-white font-semibold">Shortlist</button>
                    <button type="button" onclick="moveApplicationStage('${esc(a.id)}','Rejected')" class="px-2 py-1 rounded bg-rose-600 text-white font-semibold">Reject</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;
    }
  } else {
    kanbanWrap.innerHTML = KANBAN_STAGES.map((stage) => {
      const col = apps.filter((a) => a.status === stage);
      return `
        <div class="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <div class="flex justify-between items-center font-extrabold text-slate-900">
            <span>${esc(stage)}</span>
            <span class="px-2 py-0.5 rounded-full bg-white border border-slate-200">${col.length}</span>
          </div>
          <div class="space-y-2 max-h-96 overflow-y-auto">
            ${col.map((a) => `
              <div class="p-3 rounded-lg bg-white border border-slate-200 space-y-1.5 shadow-sm">
                <p class="font-bold text-slate-900">${esc(a.submitted_data?.personal?.fullName || 'Applicant')}</p>
                <p class="text-[11px] text-slate-600">${esc(a.job_snapshot?.title || '')}</p>
                <p class="text-[10px] text-slate-500"><code>${esc(a.id)}</code></p>
                <div class="flex gap-1 pt-1">
                  <button type="button" onclick="openCandidateModal('${esc(a.id)}')" class="flex-1 py-1 rounded bg-blue-600 text-white text-[10px] font-bold">View</button>
                  <select onchange="moveApplicationStage('${esc(a.id)}', this.value)" class="flex-1 px-1.5 py-1 rounded border border-slate-300 text-[10px] bg-white">
                    ${KANBAN_STAGES.map((st) => `<option value="${st}" ${a.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                  </select>
                </div>
              </div>
            `).join('') || '<p class="text-[11px] text-slate-400">Empty</p>'}
          </div>
        </div>
      `;
    }).join('');
  }
}

['atsSearchInput', 'atsJobFilter', 'atsSkillFilter', 'atsExpFilter'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', renderAtsView);
  document.getElementById(id)?.addEventListener('change', renderAtsView);
});
document.getElementById('atsViewTableBtn')?.addEventListener('click', () => {
  atsViewMode = 'table';
  document.getElementById('atsViewTableBtn').className = 'px-3 py-1 rounded-lg bg-blue-600 text-white';
  document.getElementById('atsViewKanbanBtn').className = 'px-3 py-1 rounded-lg text-slate-600';
  renderAtsView();
});
document.getElementById('atsViewKanbanBtn')?.addEventListener('click', () => {
  atsViewMode = 'kanban';
  document.getElementById('atsViewKanbanBtn').className = 'px-3 py-1 rounded-lg bg-blue-600 text-white';
  document.getElementById('atsViewTableBtn').className = 'px-3 py-1 rounded-lg text-slate-600';
  renderAtsView();
});

async function openCandidateModal(appId) {
  const a = recruiterAppsCache.find((x) => x.id === appId);
  if (!a) return;
  const p = a.submitted_data?.personal || {};
  const e = a.submitted_data?.education || {};
  const pr = a.submitted_data?.professional || {};
  const q = a.submitted_data?.questions || {};
  document.getElementById('cmCandName').textContent = p.fullName || 'Candidate Profile';
  document.getElementById('cmCandMeta').textContent = `${p.email || ''} • ${p.phone || ''} • ${p.location || ''} • Applied for ${a.job_snapshot?.title || ''}`;

  const notesRes = await fetch(`/api/employer/applications/${encodeURIComponent(appId)}/notes`);
  const notesData = notesRes.ok ? await notesRes.json() : { notes: [] };
  const resumeBtn = a.resumeSignedUrl
    ? `<a href="${esc(a.resumeSignedUrl)}&preview=1" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1"><i class="fas fa-file-pdf"></i>Preview Resume</a>`
    : '<span class="text-slate-500">No resume attached</span>';

  document.getElementById('cmCandBody').innerHTML = `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
      <div><strong>Current Stage:</strong> ${esc(a.status)} • <strong>ID:</strong> <code>${esc(a.id)}</code></div>
      <div class="flex flex-wrap gap-2">${resumeBtn}</div>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div class="p-3 rounded-xl border border-slate-200">
        <p class="font-bold text-slate-900 mb-1">Education &amp; Experience</p>
        <p>${esc(e.highestQualification || '')} • ${esc(e.university || '')} (${esc(e.graduationYear || '')})</p>
        <p class="mt-1"><strong>Experience:</strong> ${esc(pr.experienceLevel || '—')}</p>
        <p class="mt-1"><strong>Skills:</strong> ${esc((pr.skills || []).join(', '))}</p>
      </div>
      <div class="p-3 rounded-xl border border-slate-200">
        <p class="font-bold text-slate-900 mb-1">Screening &amp; Preferences</p>
        <p><strong>Salary:</strong> ${esc(q.expectedSalary || 'Flexible')} • <strong>Notice:</strong> ${esc(q.noticePeriod || '—')}</p>
        <p class="mt-1"><strong>Why this job:</strong> ${esc(q.whyThisJob || '—')}</p>
      </div>
    </div>
    <div class="flex flex-wrap gap-2">
      <button type="button" onclick="document.getElementById('intvAppId').value='${esc(a.id)}';document.getElementById('empCandModal').classList.add('hidden');switchEmpTab('interviews')" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold">Schedule Interview</button>
      <button type="button" onclick="document.getElementById('msgAppId').value='${esc(a.id)}';document.getElementById('empCandModal').classList.add('hidden');switchEmpTab('messages')" class="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold">Send Message</button>
    </div>
    <div class="border-t border-slate-200 pt-3 space-y-2">
      <p class="font-bold text-slate-900">Private Recruiter Notes</p>
      <div id="cmNotesList" class="space-y-1.5 max-h-36 overflow-y-auto">
        ${(notesData.notes || []).map((n) => `<div class="p-2 rounded-lg bg-slate-50 border border-slate-100"><strong>${esc(n.authorName)}:</strong> ${esc(n.note)}</div>`).join('') || '<p class="text-slate-500">No notes yet.</p>'}
      </div>
      <form id="cmAddNoteForm" class="flex gap-2">
        <input id="cmNoteInput" required placeholder="Add private recruiter note..." class="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg" />
        <button type="submit" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold">Add Note</button>
      </form>
    </div>
  `;
  document.getElementById('cmAddNoteForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const note = document.getElementById('cmNoteInput').value.trim();
    if (!note) return;
    const r = await fetch(`/api/employer/applications/${encodeURIComponent(appId)}/notes`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note })
    });
    if (r.ok) {
      showEmpToast('Recruiter note saved');
      openCandidateModal(appId);
    }
  });
  document.getElementById('empCandModal').classList.remove('hidden');
}
window.openCandidateModal = openCandidateModal;

async function moveApplicationStage(appId, status) {
  const res = await fetch(`/api/recruiter/applications/${encodeURIComponent(appId)}/status`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
  });
  if (res.ok) {
    showEmpToast(`Moved application to ${status}`);
    loadEmployerDashboard();
  }
}
window.moveApplicationStage = moveApplicationStage;

async function searchCompanyCandidates() {
  const q = document.getElementById('candSearchQ').value.trim();
  const res = await fetch(`/api/employer/candidates/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) return;
  const { candidates } = await res.json();
  document.getElementById('empCandResults').innerHTML = (candidates || []).map((c) => `
    <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
      <div>
        <p class="font-bold text-slate-900">${esc(c.name)} <span class="text-slate-500 font-normal">(${esc(c.email)})</span></p>
        <p class="text-slate-600">${esc(c.jobTitle)} • ${esc(c.experienceLevel)} • Skills: ${esc((c.skills || []).join(', '))}</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">${esc(c.status)}</span>
        <button type="button" onclick="openCandidateModal('${esc(c.applicationId)}')" class="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">View</button>
      </div>
    </div>
  `).join('') || '<p class="text-slate-500">No matching applicants found.</p>';
}
window.searchCompanyCandidates = searchCompanyCandidates;

// ====== INTERVIEWS ======
async function loadInterviews() {
  const res = await fetch('/api/employer/interviews');
  if (!res.ok) return;
  const { interviews } = await res.json();
  document.getElementById('empInterviewsList').innerHTML = (interviews || []).map((i) => `
    <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
      <div>
        <p class="font-bold text-slate-900">${esc(i.candidateName)} — ${esc(i.interviewType)}</p>
        <p class="text-slate-600">${esc(i.jobTitle)} • ${esc(i.date)} ${esc(i.startTime)} • Interviewer: ${esc(i.interviewerName)}</p>
        ${i.meetingLink ? `<a href="${esc(i.meetingLink)}" target="_blank" rel="noopener" class="text-blue-600 hover:underline text-[11px]">Join Meeting Link →</a>` : ''}
      </div>
      <div class="flex items-center gap-1.5">
        <span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">${esc(i.status)}</span>
        ${i.status !== 'Cancelled' ? `<button type="button" onclick="rescheduleInterview('${esc(i.id)}')" class="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold">Reschedule</button>` : ''}
        ${i.status !== 'Cancelled' ? `<button type="button" onclick="cancelInterview('${esc(i.id)}')" class="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold">Cancel</button>` : ''}
      </div>
    </div>
  `).join('') || '<p class="text-slate-500">No interviews scheduled.</p>';
}

async function rescheduleInterview(id) {
  const date = window.prompt('New interview date (YYYY-MM-DD):');
  if (!date) return;
  const startTime = window.prompt('New start time (HH:MM):', '11:00');
  if (!startTime) return;
  const res = await fetch(`/api/employer/interviews/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Rescheduled', date, startTime })
  });
  if (res.ok) { showEmpToast('Interview rescheduled & candidate notified'); loadInterviews(); }
}
window.rescheduleInterview = rescheduleInterview;

async function cancelInterview(id) {
  const ok = await confirmEmpAction('Cancel Interview', 'Cancel this interview and notify the candidate?');
  if (!ok) return;
  const res = await fetch(`/api/employer/interviews/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Cancelled' })
  });
  if (res.ok) { showEmpToast('Interview cancelled & candidate notified'); loadInterviews(); }
}
window.cancelInterview = cancelInterview;

// ====== ASSESSMENTS, MESSAGES, TEAM, NOTIFICATIONS, ACCOUNT ======
async function loadAssessments() {
  const res = await fetch('/api/employer/assessments');
  if (!res.ok) return;
  const { assessments } = await res.json();
  document.getElementById('empAsmList').innerHTML = (assessments || []).map((a) => `
    <div class="p-3 rounded-xl border border-slate-200 flex justify-between items-center">
      <strong>${esc(a.title)}</strong>
      <button type="button" onclick="assignAsm('${esc(a.id)}')" class="px-3 py-1 rounded bg-blue-600 text-white font-semibold">Assign to Applicant</button>
    </div>
  `).join('') || '<p class="text-slate-500">No assessments created yet.</p>';
}

async function assignAsm(asmId) {
  const applicationId = window.prompt('Enter Application ID (APP-...):');
  if (!applicationId) return;
  await fetch(`/api/employer/assessments/${encodeURIComponent(asmId)}/assign`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ applicationId })
  });
  showEmpToast('Assessment assigned to applicant');
  loadEmployerDashboard();
}
window.assignAsm = assignAsm;

async function loadConversations() {
  const res = await fetch('/api/messages/conversations');
  if (!res.ok) return;
  const { conversations } = await res.json();
  document.getElementById('empConversations').innerHTML = (conversations || []).map((c) => `
    <div class="p-3 rounded-xl border border-slate-200"><strong>${esc(c.subject)}</strong> • App: <code>${esc(c.applicationId)}</code></div>
  `).join('') || '<p class="text-slate-500">No conversations yet.</p>';
}

async function loadTeam() {
  const res = await fetch('/api/employer/team');
  if (!res.ok) return;
  const { members } = await res.json();
  document.getElementById('empTeamList').innerHTML = (members || []).map((m) => `
    <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
      <div>
        <span class="font-bold text-slate-900">${esc(m.name)}</span> <span class="text-slate-500">(${esc(m.email)})</span>
        <p class="text-[11px] text-slate-500">${esc(m.designation)} • Status: ${esc(m.status || 'active')}</p>
      </div>
      <div class="flex items-center gap-2">
        ${m.role !== 'owner' ? `
          <select onchange="updateTeamRole('${esc(m.id)}', this.value)" class="px-2 py-1 rounded border border-slate-300 bg-white text-[11px]">
            <option value="recruiter" ${m.role === 'recruiter' ? 'selected' : ''}>Recruiter</option>
            <option value="manager" ${m.role === 'manager' ? 'selected' : ''}>Hiring Manager</option>
            <option value="interviewer" ${m.role === 'interviewer' ? 'selected' : ''}>Interviewer</option>
          </select>
          <button type="button" onclick="revokeTeamMember('${esc(m.id)}')" class="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold">Revoke</button>
        ` : '<span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">Owner</span>'}
      </div>
    </div>
  `).join('') || '<p class="text-slate-500">No team members.</p>';
}

async function updateTeamRole(id, role) {
  const res = await fetch(`/api/employer/team/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role })
  });
  if (res.ok) { showEmpToast('Team role updated'); loadTeam(); }
}
window.updateTeamRole = updateTeamRole;

async function revokeTeamMember(id) {
  const ok = await confirmEmpAction('Revoke Team Access', 'Remove this member from your company workspace?');
  if (!ok) return;
  const res = await fetch(`/api/employer/team/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (res.ok) { showEmpToast('Team access revoked'); loadTeam(); }
}
window.revokeTeamMember = revokeTeamMember;

async function loadEmpNotifications() {
  const res = await fetch('/api/notifications');
  if (!res.ok) return;
  const { notifications } = await res.json();
  const host = document.getElementById('empNotificationsList');
  if (!host) return;
  host.innerHTML = (notifications || []).map((n) => `
    <div class="p-3 rounded-xl border border-slate-200 ${n.is_read ? '' : 'bg-blue-50/50 border-l-2 border-l-blue-600'} flex justify-between items-start gap-2">
      <div>
        <p class="font-bold text-slate-900">${esc(n.title)}</p>
        <p class="text-slate-600 mt-0.5">${esc(n.message)}</p>
        <span class="text-[10px] text-slate-400">${new Date(n.created_at).toLocaleString('en-IN')}</span>
      </div>
    </div>
  `).join('') || '<p class="text-slate-500">No notifications yet.</p>';
}

document.getElementById('empNotifMarkAllBtn')?.addEventListener('click', async () => {
  await fetch('/api/notifications/read-all', { method: 'POST' });
  showEmpToast('All notifications marked as read');
  loadEmpNotifications();
});

// ====== FORM SUBMISSIONS ======
document.getElementById('empCompanyForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/employer/company', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      officialName: document.getElementById('cmpOfficialName').value,
      logoUrl: document.getElementById('cmpLogoUrl').value,
      website: document.getElementById('cmpWebsite').value,
      industry: document.getElementById('cmpIndustry').value,
      size: document.getElementById('cmpSize').value,
      headquarters: document.getElementById('cmpHq').value,
      foundedYear: document.getElementById('cmpFounded').value,
      officeLocations: document.getElementById('cmpLocations').value.split(',').map((s) => s.trim()).filter(Boolean),
      contactEmail: document.getElementById('cmpContactEmail').value,
      contactPhone: document.getElementById('cmpContactPhone').value,
      socialLinks: { linkedin: document.getElementById('cmpLinkedin').value.trim() },
      technologies: document.getElementById('cmpTech').value.split(',').map((s) => s.trim()).filter(Boolean),
      benefits: document.getElementById('cmpBenefits').value.split(',').map((s) => s.trim()).filter(Boolean),
      workCulture: document.getElementById('cmpCulture').value,
      about: document.getElementById('cmpAbout').value
    })
  });
  if (res.ok) { showEmpToast('Company profile saved'); loadEmployerDashboard(); }
});

document.getElementById('empVerifForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/employer/company/verification-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      registrationNumber: document.getElementById('verifRegNum').value,
      documentUrl: document.getElementById('verifDocUrl').value,
      supportingNote: document.getElementById('verifNote').value
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showEmpToast(data.error || 'Verification request failed', 'error');
  showEmpToast('Verification request submitted for Admin review');
  loadEmployerDashboard();
});

document.getElementById('empPostJobForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = document.getElementById('pjEditId').value;
  const screeningLines = document.getElementById('pjScreening').value.split('\n').map((s) => s.trim()).filter(Boolean);
  const payload = {
    title: document.getElementById('pjTitle').value,
    department: document.getElementById('pjDepartment').value,
    category: document.getElementById('pjCategory').value,
    location: document.getElementById('pjLocation').value,
    employmentType: document.getElementById('pjType').value,
    workMode: document.getElementById('pjWorkMode').value,
    experienceLevel: document.getElementById('pjExp').value,
    educationRequirements: document.getElementById('pjEducation').value,
    vacancies: Number(document.getElementById('pjOpenings').value || 1),
    salaryMin: document.getElementById('pjSalMin').value,
    salaryMax: document.getElementById('pjSalMax').value,
    requiredSkills: document.getElementById('pjSkills').value,
    preferredQualifications: document.getElementById('pjPrefSkills').value,
    deadline: document.getElementById('pjDeadline').value,
    description: document.getElementById('pjDesc').value,
    responsibilities: document.getElementById('pjResp').value,
    screeningQuestions: screeningLines.map((q) => ({ question: q, type: 'text', required: false })),
    status: document.getElementById('pjStatus').value
  };
  const res = await fetch(editId ? `/api/employer/jobs/${encodeURIComponent(editId)}` : '/api/employer/jobs', {
    method: editId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showEmpToast(data.error || 'Failed to save job', 'error');
  e.target.reset();
  document.getElementById('pjEditId').value = '';
  document.getElementById('pjHeading').textContent = 'Post a Job on CareerHub';
  document.getElementById('pjSubmitBtn').textContent = 'Save Job Listing';
  document.getElementById('pjCancelEditBtn').classList.add('hidden');
  showEmpToast(editId ? 'Job updated' : 'Job saved');
  loadEmployerDashboard();
  switchEmpTab('manage-jobs');
});

document.getElementById('empInterviewForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/employer/interviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: document.getElementById('intvAppId').value,
      interviewType: document.getElementById('intvType').value,
      interviewerName: document.getElementById('intvInterviewer').value,
      date: document.getElementById('intvDate').value,
      startTime: document.getElementById('intvStart').value,
      meetingLink: document.getElementById('intvLink').value,
      notes: document.getElementById('intvNotes').value
    })
  });
  if (res.ok) {
    e.target.reset();
    showEmpToast('Interview scheduled & candidate notified');
    loadEmployerDashboard();
  }
});

document.getElementById('empAsmForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/employer/assessments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: document.getElementById('asmTitle').value,
      deadline: document.getElementById('asmDeadline').value
    })
  });
  e.target.reset();
  showEmpToast('Assessment created');
  loadAssessments();
});

document.getElementById('empMsgStartForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/messages/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: document.getElementById('msgAppId').value,
      initialMessage: document.getElementById('msgBody').value
    })
  });
  e.target.reset();
  showEmpToast('Message sent to candidate');
  loadConversations();
});

document.getElementById('empInviteTeamForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/employer/team/invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: document.getElementById('tmName').value,
      email: document.getElementById('tmEmail').value,
      role: document.getElementById('tmRole').value,
      designation: document.getElementById('tmDesignation').value
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showEmpToast(data.error || 'Invite failed', 'error');
  e.target.reset();
  showEmpToast('Team member invited');
  loadTeam();
});

document.getElementById('empAccountForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/employer/account', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: document.getElementById('accName').value,
      phone: document.getElementById('accPhone').value,
      designation: document.getElementById('accDesignation').value,
      newPassword: document.getElementById('accNewPassword').value
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showEmpToast(data.error || 'Account update failed', 'error');
  document.getElementById('accNewPassword').value = '';
  showEmpToast('Account settings updated');
});

// ====== EMPLOYER BILLING & PAYMENT METHODS ======
let billingCache = { plans: [], subscription: null, paymentMethods: [], payments: [], gateway: { mode: 'sandbox' } };
let pendingCheckoutOrder = null;
let pendingCheckoutGateway = null;
let checkoutPollTimer = null;
let qrCountdownTimer = null;

function stopCheckoutTimers() {
  clearInterval(checkoutPollTimer);
  clearInterval(qrCountdownTimer);
  checkoutPollTimer = null;
  qrCountdownTimer = null;
}

function showBillingAlert(msg, isError = false) {
  const el = document.getElementById('empBillingAlert');
  if (!el) return;
  el.className = `p-3 rounded-xl text-xs font-semibold border ${isError ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`;
  el.textContent = msg;
  el.classList.remove('hidden');
}

function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

async function loadBillingData() {
  const res = await fetch('/api/employer/billing');
  if (!res.ok) return;
  billingCache = await res.json();
  const sub = billingCache.subscription || { plan: 'Free Employer', planId: 'free', maxActiveJobs: 5 };
  const gw = billingCache.gateway || { mode: 'sandbox' };

  const planEl = document.getElementById('empCurrentPlan');
  const quotaEl = document.getElementById('empPlanQuotaText');
  const gwBadge = document.getElementById('empGatewayBadge');
  if (planEl) planEl.textContent = sub.plan || 'Free Employer';
  if (quotaEl) quotaEl.textContent = sub.maxActiveJobs >= 999 ? 'Unlimited active jobs' : `Up to ${sub.maxActiveJobs || 5} active jobs`;
  if (gwBadge) {
    gwBadge.textContent = gw.mode === 'live' ? 'Razorpay Live' : 'Razorpay Sandbox';
    gwBadge.className = `px-3 py-1 rounded-full text-[11px] font-bold ${gw.mode === 'live' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`;
  }

  const plansGrid = document.getElementById('empPlansGrid');
  if (plansGrid) {
    plansGrid.innerHTML = (billingCache.plans || []).map((p) => {
      const isCurrent = (sub.planId || '').toLowerCase() === p.id || sub.plan === p.name;
      return `
        <div class="p-4 rounded-xl border-2 ${isCurrent ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200'} flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-extrabold text-slate-900">${esc(p.name)}</h3>
              ${isCurrent ? '<span class="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">Active</span>' : ''}
            </div>
            <p class="text-lg font-extrabold text-slate-900 mt-1">${p.priceInr === 0 ? 'Free' : `₹${p.priceInr.toLocaleString('en-IN')}<span class="text-[11px] font-normal text-slate-500">/mo</span>`}</p>
            <p class="mt-1 text-slate-600">${esc(p.description)}</p>
          </div>
          <button type="button" data-select-plan="${esc(p.id)}" ${isCurrent ? 'disabled' : ''}
            class="w-full py-2 rounded-xl font-bold text-xs ${isCurrent ? 'bg-slate-200 text-slate-500 cursor-default' : 'bg-blue-600 hover:bg-blue-700 text-white'}">
            ${isCurrent ? 'Current Plan' : p.priceInr === 0 ? 'Switch to Free' : `Upgrade • ₹${p.priceInr.toLocaleString('en-IN')}`}
          </button>
        </div>
      `;
    }).join('');
    plansGrid.querySelectorAll('[data-select-plan]').forEach((btn) => {
      btn.addEventListener('click', () => startPlanCheckout(btn.getAttribute('data-select-plan')));
    });
  }

  const pmHost = document.getElementById('empPaymentMethodsList');
  if (pmHost) {
    const methods = billingCache.paymentMethods || [];
    pmHost.innerHTML = !methods.length
      ? '<p class="text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">No payment methods saved yet.</p>'
      : methods.map((m) => `
          <div class="p-3 rounded-xl border ${m.isDefault ? 'border-blue-500 bg-blue-50/30' : 'border-slate-200'} flex items-center justify-between gap-2">
            <div>
              <p class="font-bold text-slate-900">${esc(m.label)} ${m.isDefault ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px]">Default</span>' : ''}</p>
              <p class="text-[11px] text-slate-500 uppercase">${esc(m.type)}</p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${!m.isDefault ? `<button type="button" data-default-pm="${esc(m.id)}" class="text-blue-600 font-semibold hover:underline">Set Default</button>` : ''}
              <button type="button" data-del-pm="${esc(m.id)}" class="text-rose-600 font-semibold hover:underline">Remove</button>
            </div>
          </div>
        `).join('');
    pmHost.querySelectorAll('[data-default-pm]').forEach((b) => {
      b.addEventListener('click', async () => {
        await fetch(`/api/employer/payment-methods/${encodeURIComponent(b.getAttribute('data-default-pm'))}/default`, { method: 'PATCH' });
        loadBillingData();
      });
    });
    pmHost.querySelectorAll('[data-del-pm]').forEach((b) => {
      b.addEventListener('click', async () => {
        await fetch(`/api/employer/payment-methods/${encodeURIComponent(b.getAttribute('data-del-pm'))}`, { method: 'DELETE' });
        loadBillingData();
      });
    });
  }

  const histHost = document.getElementById('empPaymentsHistory');
  if (histHost) {
    const pays = billingCache.payments || [];
    histHost.innerHTML = !pays.length
      ? '<p class="text-slate-500">No transactions recorded yet.</p>'
      : pays.map((p) => `
          <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="font-bold text-slate-900">${esc(p.planName)} ${p.invoiceId ? `• <code class="text-blue-600">${esc(p.invoiceId)}</code>` : ''}</p>
              <p class="text-[11px] text-slate-500">${new Date(p.createdAt).toLocaleString('en-IN')} • ${esc(p.methodSummary || p.mode)}</p>
            </div>
            <div class="flex items-center gap-2">
              <span class="font-extrabold text-slate-900">₹${Math.round((p.amountPaise || 0) / 100).toLocaleString('en-IN')}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${p.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : p.status === 'failed' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}">${esc(p.status)}</span>
            </div>
          </div>
        `).join('');
  }
}

async function startPlanCheckout(planId) {
  const res = await fetch('/api/employer/billing/create-order', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ planId })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showBillingAlert(data.error || 'Could not initiate checkout.', true);
  if (data.freeSwitch) {
    showBillingAlert('Switched to Free Employer plan.');
    return loadBillingData();
  }
  openCheckoutModal(data.order, data.gateway || { mode: 'sandbox' });
}

async function startFeaturedJobCheckout(featuredJobId) {
  const res = await fetch('/api/employer/billing/create-order', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ featuredJobId })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showEmpToast(data.error || 'Could not initiate job boost checkout.', 'error');
  openCheckoutModal(data.order, data.gateway || { mode: 'sandbox' });
}
window.startFeaturedJobCheckout = startFeaturedJobCheckout;

function openCheckoutModal(order, gateway) {
  stopCheckoutTimers();
  pendingCheckoutOrder = order;
  pendingCheckoutGateway = gateway;

  document.getElementById('coPlanName').textContent = order.planName;
  document.getElementById('coOrderId').textContent = order.id;
  document.getElementById('coPlanAmount').textContent = `₹${Math.round(order.amount / 100).toLocaleString('en-IN')}`;
  document.getElementById('coQrBox').classList.add('hidden');
  document.getElementById('coMobileIntentLink').classList.add('hidden');
  document.getElementById('coStatusText').textContent = 'Status: Awaiting payment method';
  document.getElementById('coStatusText').className = 'font-semibold text-[#A7B4CC]';

  const modeBadge = document.getElementById('coModeBadge');
  modeBadge.textContent = gateway.mode === 'live' ? 'Razorpay Live' : gateway.mode === 'test' ? 'Razorpay Test Mode' : 'Razorpay Sandbox (Keys Not Set)';
  document.getElementById('coSandboxActions').classList.toggle('hidden', gateway.mode !== 'sandbox');

  const sel = document.getElementById('coMethodSelect');
  const methods = billingCache.paymentMethods || [];
  sel.innerHTML = methods.length
    ? methods.map((m) => `<option value="${esc(m.id)}" ${m.isDefault ? 'selected' : ''}>${esc(m.label)}</option>`).join('')
    : '<option value="">UPI / Google Pay / PhonePe</option>';

  document.getElementById('empCheckoutModal').classList.remove('hidden');
  startStatusPolling(order.id);
}

function startStatusPolling(orderId) {
  clearInterval(checkoutPollTimer);
  checkoutPollTimer = setInterval(() => pollOrderStatus(orderId), 3000);
}

async function pollOrderStatus(orderId) {
  if (!orderId) return;
  const res = await fetch(`/api/employer/billing/status/${encodeURIComponent(orderId)}`);
  if (!res.ok) return;
  const data = await res.json();
  const stEl = document.getElementById('coStatusText');
  if (data.status === 'paid') {
    stopCheckoutTimers();
    stEl.textContent = `Status: Paid ✓ (${data.payment?.invoiceId || ''})`;
    stEl.className = 'font-bold text-[#10B981]';
    showEmpToast('Payment verified and activated!');
    showBillingAlert(`${data.payment?.planName || 'Plan'} activated! Invoice ${data.payment?.invoiceId || ''}`);
    loadEmployerDashboard();
    setTimeout(() => closeCheckoutModal(), 1500);
  } else if (data.status === 'expired') {
    stopCheckoutTimers();
    stEl.textContent = 'Status: QR Expired — Click Generate QR to retry';
    stEl.className = 'font-bold text-[#F59E0B]';
  } else if (data.status === 'failed') {
    stEl.textContent = `Status: Failed — ${data.payment?.failureReason || 'Please retry'}`;
    stEl.className = 'font-bold text-[#EF4444]';
  } else if (data.status === 'pending') {
    stEl.textContent = 'Status: Pending confirmation...';
    stEl.className = 'font-semibold text-[#F59E0B]';
  }
}

async function launchRazorpayUpiCheckout(preferredApp = '') {
  if (!pendingCheckoutOrder) return;
  const gw = pendingCheckoutGateway || { mode: 'sandbox' };
  if (gw.mode === 'sandbox' || !gw.keyId) {
    showEmpToast(`Selected ${preferredApp || 'UPI'} — generate QR or use Sandbox verification`, 'info');
    return;
  }
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) return showBillingAlert('Could not load Razorpay Checkout script.', true);
  const rzp = new window.Razorpay({
    key: gw.keyId,
    amount: pendingCheckoutOrder.amount,
    currency: pendingCheckoutOrder.currency,
    name: 'CareerHub India',
    description: pendingCheckoutOrder.planName,
    order_id: pendingCheckoutOrder.id,
    config: preferredApp ? { display: { preferences: { show_default_blocks: true } } } : undefined,
    handler: async (resp) => {
      const vRes = await fetch('/api/employer/billing/verify-payment', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(resp)
      });
      const vData = await vRes.json().catch(() => ({}));
      if (!vRes.ok) {
        document.getElementById('coStatusText').textContent = `Status: Failed — ${vData.error || 'Verification failed'}`;
        document.getElementById('coStatusText').className = 'font-bold text-[#EF4444]';
        return;
      }
      await pollOrderStatus(pendingCheckoutOrder.id);
    }
  });
  rzp.open();
}

document.querySelectorAll('.co-upi-app').forEach((btn) => {
  btn.addEventListener('click', () => launchRazorpayUpiCheckout(btn.getAttribute('data-upi-app')));
});
document.getElementById('coLaunchRazorpayBtn')?.addEventListener('click', () => launchRazorpayUpiCheckout(''));

document.getElementById('coGenQrBtn')?.addEventListener('click', async () => {
  if (!pendingCheckoutOrder) return;
  const res = await fetch('/api/employer/billing/create-qr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: pendingCheckoutOrder.id })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showEmpToast(data.error || 'Could not generate QR', 'error');
  const qr = data.qr;
  document.getElementById('coQrImg').src = qr.imageUrl;
  document.getElementById('coQrBox').classList.remove('hidden');
  document.getElementById('coStatusText').textContent = 'Status: Pending QR scan...';
  document.getElementById('coStatusText').className = 'font-semibold text-[#F59E0B]';

  const intentLink = document.getElementById('coMobileIntentLink');
  if (qr.upiUri && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    intentLink.href = qr.upiUri;
    intentLink.classList.remove('hidden');
  }

  clearInterval(qrCountdownTimer);
  const expMs = new Date(qr.expiresAt).getTime();
  qrCountdownTimer = setInterval(() => {
    const rem = Math.max(0, Math.floor((expMs - Date.now()) / 1000));
    const m = String(Math.floor(rem / 60)).padStart(2, '0');
    const s = String(rem % 60).padStart(2, '0');
    document.getElementById('coQrTimer').textContent = rem > 0 ? `Expires in ${m}:${s}` : 'QR Expired';
    if (rem === 0) pollOrderStatus(pendingCheckoutOrder.id);
  }, 1000);
});

document.getElementById('coCheckStatusBtn')?.addEventListener('click', () => {
  if (pendingCheckoutOrder) pollOrderStatus(pendingCheckoutOrder.id);
});

document.getElementById('pmType')?.addEventListener('change', (e) => {
  const t = e.target.value;
  document.getElementById('pmUpiFields').classList.toggle('hidden', t !== 'upi');
  document.getElementById('pmCardFields').classList.toggle('hidden', t !== 'card');
  document.getElementById('pmProviderFields').classList.toggle('hidden', t !== 'netbanking' && t !== 'wallet');
});

document.getElementById('empAddPmForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    type: document.getElementById('pmType').value,
    upiId: document.getElementById('pmUpiId').value,
    brand: document.getElementById('pmCardBrand').value,
    last4: document.getElementById('pmCardLast4').value,
    expiryMonth: document.getElementById('pmCardExpMonth').value,
    expiryYear: document.getElementById('pmCardExpYear').value,
    provider: document.getElementById('pmProviderName').value,
    isDefault: document.getElementById('pmIsDefault').checked
  };
  const res = await fetch('/api/employer/payment-methods', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showBillingAlert(data.error || 'Could not save payment method.', true);
  e.target.reset();
  document.getElementById('pmType').dispatchEvent(new Event('change'));
  showBillingAlert(`Saved ${data.paymentMethod.label}`);
  loadBillingData();
});

const closeCheckoutModal = () => {
  stopCheckoutTimers();
  pendingCheckoutOrder = null;
  pendingCheckoutGateway = null;
  document.getElementById('empCheckoutModal')?.classList.add('hidden');
};
document.getElementById('coCloseBtn')?.addEventListener('click', closeCheckoutModal);
document.getElementById('coSandboxPayBtn')?.addEventListener('click', async () => {
  if (!pendingCheckoutOrder) return;
  const methodId = document.getElementById('coMethodSelect').value;
  const res = await fetch('/api/employer/billing/verify-payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: pendingCheckoutOrder.id, paymentMethodId: methodId, methodSummary: methodId ? undefined : 'Sandbox UPI (GPay/PhonePe)' })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showBillingAlert(data.error || 'Payment verification failed.', true);
  await pollOrderStatus(pendingCheckoutOrder.id);
});

document.getElementById('empClaimForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    officialName: document.getElementById('claimOfficialName')?.value?.trim(),
    officialDomain: document.getElementById('claimOfficialDomain')?.value?.trim(),
    registrationNumber: document.getElementById('claimRegNumber')?.value?.trim(),
    authorizeInternalApplications: Boolean(document.getElementById('claimAuthorizeInternal')?.checked)
  };
  const res = await fetch('/api/employer/company/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showEmpToast(data.error || 'Could not submit company claim.', 'error');
  showEmpToast(data.message || 'Company claim submitted for Admin approval.');
  loadEmployerDashboard();
});

document.getElementById('empToggleInternalAuthBtn')?.addEventListener('click', async () => {
  const curText = document.getElementById('empInternalAuthStatus')?.textContent || '';
  const currentlyEnabled = curText.includes('Enabled');
  const res = await fetch('/api/employer/company/authorize-internal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ authorizeInternalApplications: !currentlyEnabled })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return showEmpToast(data.error || 'Could not update internal application authorization.', 'error');
  showEmpToast(`Internal applications ${data.company?.authorizeInternalApplications ? 'enabled' : 'disabled'}.`);
  const st = document.getElementById('empInternalAuthStatus');
  if (st) st.textContent = `Internal Applications Authorization: ${data.company?.authorizeInternalApplications ? 'Enabled (Mode A Active)' : 'Disabled'}`;
});

document.addEventListener('DOMContentLoaded', () => {
  const sec = new URLSearchParams(window.location.search).get('sec');
  if (sec) switchEmpTab(sec);
  loadEmployerDashboard();
});
