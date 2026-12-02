const esc = (v) => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const KANBAN_STAGES = ['Submitted', 'Under Review', 'Shortlisted', 'Assessment', 'Interview Scheduled', 'Selected', 'Rejected'];

document.querySelectorAll('#empSidebar [data-sec]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sec = btn.getAttribute('data-sec');
    document.querySelectorAll('#empSidebar [data-sec]').forEach((b) => {
      b.className = b === btn
        ? 'w-full text-left px-3 py-2.5 rounded-xl bg-blue-50 text-blue-700 flex items-center gap-2'
        : 'w-full text-left px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-50 flex items-center gap-2';
    });
    document.querySelectorAll('[data-panel]').forEach((p) => {
      p.classList.toggle('hidden', p.getAttribute('data-panel') !== sec);
    });
  });
});

async function loadEmployerDashboard() {
  const err = document.getElementById('empAuthError');
  const ovRes = await fetch('/api/employer/overview');
  const ov = await ovRes.json().catch(() => ({}));
  if (!ovRes.ok) {
    err.textContent = ov.error || 'Employer or Recruiter sign-in required.';
    err.classList.remove('hidden');
    return;
  }
  err.classList.add('hidden');
  const m = ov.metrics || {};
  document.getElementById('empCompanyBadge').textContent = ov.company?.officialName || 'Employer';
  if (ov.company?.slug) {
    const lnk = document.getElementById('publicCompanyLink');
    lnk.href = `/companies/${encodeURIComponent(ov.company.slug)}`;
    lnk.classList.remove('hidden');
  }
  document.getElementById('empCurrentPlan').textContent = ov.subscription?.plan || 'Free Employer';

  const cards = [
    ['Total Jobs', m.totalJobsPosted], ['Active Jobs', m.activeJobs],
    ['Applications', m.totalApplications], ['New', m.newApplications],
    ['Shortlisted', m.shortlistedCandidates], ['Interviews', m.interviewsScheduled],
    ['Hired', m.hiredCandidates], ['Conversion', `${m.conversionRate}% (${m.jobViews} views)`]
  ];
  document.getElementById('empMetricsGrid').innerHTML = cards.map(([k, v]) => `
    <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
      <p class="text-[11px] font-semibold text-slate-500">${k}</p>
      <p class="text-xl font-extrabold text-slate-900 mt-1">${v ?? 0}</p>
    </div>
  `).join('');

  const pipe = ov.pipeline || {};
  const maxVal = Math.max(1, ...Object.values(pipe));
  document.getElementById('empPipelineBars').innerHTML = Object.entries(pipe)
    .filter(([, count]) => count > 0)
    .map(([stage, count]) => `
      <div class="flex items-center gap-3">
        <span class="w-36 font-semibold text-slate-700">${esc(stage)}</span>
        <div class="flex-1 bg-slate-100 h-3 rounded-full overflow-hidden">
          <div class="bg-blue-600 h-full rounded-full" style="width:${Math.round((count / maxVal) * 100)}%"></div>
        </div>
        <span class="w-8 text-right font-bold">${count}</span>
      </div>
    `).join('') || '<p class="text-slate-500">No applications yet.</p>';

  if (ov.company) {
    const c = ov.company;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    set('cmpOfficialName', c.officialName); set('cmpWebsite', c.website);
    set('cmpIndustry', c.industry); set('cmpSize', c.size);
    set('cmpHq', c.headquarters); set('cmpFounded', c.foundedYear);
    set('cmpTech', (c.technologies || []).join(', '));
    set('cmpBenefits', (c.benefits || []).join(', '));
    set('cmpAbout', c.about);
  }

  await Promise.all([loadCompanyJobs(), loadKanbanAts(), loadInterviews(), loadAssessments(), loadConversations(), loadTeam()]);
}

async function loadCompanyJobs() {
  const res = await fetch('/api/employer/jobs');
  if (!res.ok) return;
  const { jobs } = await res.json();
  document.getElementById('empJobsList').innerHTML = (jobs || []).map((j) => `
    <div class="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p class="font-bold text-slate-900">${esc(j.title)} <span class="ml-2 px-2 py-0.5 rounded-full bg-slate-100 text-[10px]">${esc(j.status)}</span></p>
        <p class="text-slate-600">${esc(j.location)} • ${esc(j.salary)} • ${j.views || 0} views</p>
      </div>
      <div class="flex gap-1.5">
        <button type="button" onclick="setJobStatus('${esc(j.id)}','Published')" class="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Publish</button>
        <button type="button" onclick="setJobStatus('${esc(j.id)}','Paused')" class="px-2.5 py-1 rounded bg-amber-500 text-white font-semibold">Pause</button>
        <button type="button" onclick="setJobStatus('${esc(j.id)}','Closed')" class="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold">Close</button>
        <button type="button" onclick="duplicateJob('${esc(j.id)}')" class="px-2.5 py-1 rounded border border-slate-300 font-semibold">Duplicate</button>
      </div>
    </div>
  `).join('') || '<p class="text-slate-500">No jobs posted yet.</p>';
}

async function setJobStatus(id, status) {
  await fetch(`/api/employer/jobs/${encodeURIComponent(id)}/status`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
  });
  loadEmployerDashboard();
}

async function duplicateJob(id) {
  await fetch(`/api/employer/jobs/${encodeURIComponent(id)}/duplicate`, { method: 'POST' });
  loadCompanyJobs();
}

async function loadKanbanAts() {
  const res = await fetch('/api/recruiter/applications');
  if (!res.ok) return;
  const { applications } = await res.json();
  const apps = applications || [];
  document.getElementById('empKanbanBoard').innerHTML = KANBAN_STAGES.map((stage) => {
    const colApps = apps.filter((a) => a.status === stage);
    return `
      <div class="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-2">
        <div class="flex items-center justify-between font-extrabold text-slate-800">
          <span>${esc(stage)}</span><span class="px-2 py-0.5 rounded-full bg-white border text-[10px]">${colApps.length}</span>
        </div>
        ${colApps.map((a) => `
          <div class="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5 shadow-sm">
            <p class="font-bold text-slate-900">${esc(a.submitted_data?.personal?.fullName || 'Candidate')}</p>
            <p class="text-[11px] text-slate-600">${esc(a.job_snapshot?.title || '')} • <code>${esc(a.id)}</code></p>
            <div class="flex flex-wrap gap-1.5 pt-1">
              ${a.resumeDownloadUrl ? `<a href="${esc(a.resumeDownloadUrl)}" class="text-blue-600 font-semibold hover:underline">Resume</a>` : ''}
              <button type="button" onclick="addPrivateNote('${esc(a.id)}')" class="text-amber-700 font-semibold hover:underline">+ Private Note</button>
            </div>
            <select onchange="moveAtsStage('${esc(a.id)}', this.value)" class="w-full mt-1 px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold">
              ${KANBAN_STAGES.map((s) => `<option value="${s}" ${s === a.status ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        `).join('') || '<p class="text-[11px] text-slate-400">Empty</p>'}
      </div>
    `;
  }).join('');
}

async function moveAtsStage(appId, status) {
  await fetch(`/api/recruiter/applications/${encodeURIComponent(appId)}/status`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
  });
  loadEmployerDashboard();
}

async function addPrivateNote(appId) {
  const note = window.prompt('Private internal note (only visible to authorized company recruiters):');
  if (!note) return;
  await fetch(`/api/employer/applications/${encodeURIComponent(appId)}/notes`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note })
  });
  alert('Private note saved.');
}

async function searchCompanyCandidates() {
  const q = document.getElementById('candSearchQ').value;
  const res = await fetch(`/api/employer/candidates/search?q=${encodeURIComponent(q)}`);
  const { candidates } = await res.json();
  document.getElementById('empCandResults').innerHTML = (candidates || []).map((c) => `
    <div class="p-3 rounded-xl border border-slate-200 flex justify-between items-center">
      <div><strong>${esc(c.name)}</strong> (${esc(c.location)}) — ${esc((c.skills || []).join(', '))}</div>
      <span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">${esc(c.latestStatus)}</span>
    </div>
  `).join('') || '<p class="text-slate-500">No matching applicants.</p>';
}

async function loadInterviews() {
  const res = await fetch('/api/employer/interviews');
  if (!res.ok) return;
  const { interviews } = await res.json();
  document.getElementById('empInterviewsList').innerHTML = (interviews || []).map((i) => `
    <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap justify-between gap-2">
      <div><strong>${esc(i.candidateName)}</strong> • ${esc(i.interviewType)} • ${esc(i.date)} ${esc(i.startTime)}</div>
      <span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">${esc(i.status)}</span>
    </div>
  `).join('') || '<p class="text-slate-500">No interviews scheduled.</p>';
}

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
  loadEmployerDashboard();
}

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
    <div class="p-3 rounded-xl border border-slate-200 flex justify-between">
      <span><strong>${esc(m.name)}</strong> (${esc(m.email)})</span>
      <span class="px-2 py-0.5 rounded bg-slate-100 font-bold">${esc(m.role)} • ${esc(m.designation)}</span>
    </div>
  `).join('') || '<p class="text-slate-500">No team members.</p>';
}

document.getElementById('empCompanyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/employer/company', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      officialName: document.getElementById('cmpOfficialName').value,
      website: document.getElementById('cmpWebsite').value,
      industry: document.getElementById('cmpIndustry').value,
      size: document.getElementById('cmpSize').value,
      headquarters: document.getElementById('cmpHq').value,
      foundedYear: document.getElementById('cmpFounded').value,
      technologies: document.getElementById('cmpTech').value.split(',').map((s) => s.trim()).filter(Boolean),
      benefits: document.getElementById('cmpBenefits').value.split(',').map((s) => s.trim()).filter(Boolean),
      about: document.getElementById('cmpAbout').value
    })
  });
  loadEmployerDashboard();
});

document.getElementById('empPostJobForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/employer/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: document.getElementById('pjTitle').value,
      department: document.getElementById('pjDepartment').value,
      category: document.getElementById('pjCategory').value,
      location: document.getElementById('pjLocation').value,
      employmentType: document.getElementById('pjType').value,
      workMode: document.getElementById('pjWorkMode').value,
      experienceLevel: document.getElementById('pjExp').value,
      salaryMin: document.getElementById('pjSalMin').value,
      salaryMax: document.getElementById('pjSalMax').value,
      requiredSkills: document.getElementById('pjSkills').value,
      deadline: document.getElementById('pjDeadline').value,
      description: document.getElementById('pjDesc').value,
      status: document.getElementById('pjStatus').value
    })
  });
  e.target.reset();
  loadEmployerDashboard();
});

document.getElementById('empInterviewForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/employer/interviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: document.getElementById('intvAppId').value,
      interviewType: document.getElementById('intvType').value,
      interviewerName: document.getElementById('intvInterviewer').value,
      date: document.getElementById('intvDate').value,
      startTime: document.getElementById('intvStart').value,
      meetingLink: document.getElementById('intvLink').value
    })
  });
  e.target.reset();
  loadEmployerDashboard();
});

document.getElementById('empAsmForm').addEventListener('submit', async (e) => {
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
  loadAssessments();
});

document.getElementById('empMsgStartForm').addEventListener('submit', async (e) => {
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
  loadConversations();
});

document.addEventListener('DOMContentLoaded', loadEmployerDashboard);
