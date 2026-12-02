// ====== CAREERHUB COMPLETE CANDIDATE PORTAL ======
const esc = (v) => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

let candState = {
    user: null,
    profile: null,
    resumes: [],
    applications: [],
    counts: {},
    savedJobs: [],
    interviews: [],
    assessments: [],
    notifications: [],
    conversations: [],
    liveJobs: []
};

// Sidebar navigation
document.querySelectorAll('#candSidebar [data-csec]').forEach((btn) => {
    btn.addEventListener('click', () => {
        const sec = btn.getAttribute('data-csec');
        document.querySelectorAll('#candSidebar [data-csec]').forEach((b) => {
            const on = b === btn;
            const hasBadge = Boolean(b.querySelector('span[id]'));
            const layout = hasBadge ? 'flex items-center justify-between' : 'flex items-center gap-2.5';
            b.className = on
                ? `w-full text-left px-3 py-2.5 rounded-xl bg-blue-50 text-blue-700 ${layout}`
                : `w-full text-left px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-50 ${layout}`;
        });
        document.querySelectorAll('[data-cpanel]').forEach((p) => {
            p.classList.toggle('hidden', p.getAttribute('data-cpanel') !== sec);
        });
    });
});

(function applyInitialCandTab() {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab) {
        const btn = document.querySelector(`#candSidebar [data-csec="${CSS.escape(tab)}"]`);
        if (btn) btn.click();
    }
})();

function calculateProfileCompletion(profile, resumes) {
    if (!profile) return 0;
    const checks = [
        Boolean(profile.fullName),
        Boolean(profile.phone),
        Boolean(profile.location),
        Boolean(profile.education?.highestQualification),
        Boolean(profile.education?.university),
        Boolean(profile.education?.graduationYear),
        Array.isArray(profile.skills) && profile.skills.length > 0,
        Boolean(profile.experience?.expectedSalary),
        Boolean(profile.linkedin || profile.github || profile.portfolio),
        Array.isArray(resumes) && resumes.length > 0
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
}

async function loadCandidatePortal() {
    const meRes = await fetch('/api/auth/me', { headers: { Accept: 'application/json' } });
    const me = await meRes.json().catch(() => ({ authenticated: false }));
    if (!me.authenticated) {
        document.getElementById('candGuestGate')?.classList.remove('hidden');
        document.getElementById('candWorkspace')?.classList.add('hidden');
        return;
    }

    candState.user = me.user;
    document.getElementById('candGuestGate')?.classList.add('hidden');
    document.getElementById('candWorkspace')?.classList.remove('hidden');

    const [profRes, resRes, appsRes, savRes, intvRes, asmRes, notifRes, convRes, jobsRes, copilotRes, histRes] = await Promise.all([
        fetch('/api/profile'),
        fetch('/api/resumes'),
        fetch('/api/applications'),
        fetch('/api/saved-jobs'),
        fetch('/api/candidate/interviews'),
        fetch('/api/candidate/assessments'),
        fetch('/api/notifications'),
        fetch('/api/messages/conversations'),
        fetch('/api/jobs'),
        fetch('/api/ai/career-copilot'),
        fetch('/api/auth/login-history')
    ]);

    if (profRes.ok) candState.profile = (await profRes.json()).profile;
    if (resRes.ok) candState.resumes = (await resRes.json()).resumes || [];
    if (appsRes.ok) {
        const ad = await appsRes.json();
        candState.applications = ad.applications || [];
        candState.counts = ad.counts || {};
    }
    if (savRes.ok) candState.savedJobs = (await savRes.json()).savedJobs || [];
    if (intvRes.ok) candState.interviews = (await intvRes.json()).interviews || [];
    if (asmRes.ok) candState.assessments = (await asmRes.json()).submissions || [];
    if (notifRes.ok) {
        const nd = await notifRes.json();
        candState.notifications = nd.notifications || [];
        document.getElementById('sbNotifCount').textContent = nd.unreadCount || 0;
    }
    if (convRes.ok) candState.conversations = (await convRes.json()).conversations || [];
    if (jobsRes.ok) candState.liveJobs = ((await jobsRes.json()).jobs || []).slice(0, 5);

    renderOverview(copilotRes.ok ? await copilotRes.json() : null);
    renderSavedJobs();
    renderApplications();
    renderResumes();
    populateProfileForm();
    renderNotifications();
    renderConversations();
    renderInterviews();
    renderAssessments();
    if (histRes.ok) renderLoginHistory((await histRes.json()).history || []);
}

function renderOverview(copilot) {
    const u = candState.user || {};
    document.getElementById('candWelcomeTitle').textContent = `Welcome, ${u.name || 'Candidate'}`;
    document.getElementById('candWelcomeSub').textContent = `${u.email || ''} • Role: ${u.role || 'candidate'}`;
    if (u.picture) {
        const av = document.getElementById('candAvatar');
        av.src = u.picture;
        av.classList.remove('hidden');
    }

    const pct = calculateProfileCompletion(candState.profile, candState.resumes);
    document.getElementById('profCompPct').textContent = `${pct}%`;
    document.getElementById('profCompBar').style.width = `${pct}%`;

    const c = candState.counts || {};
    document.getElementById('sbSavedCount').textContent = c.saved ?? candState.savedJobs.length;
    document.getElementById('sbAppsCount').textContent = c.applied ?? candState.applications.length;

    const metrics = [
        ['Total Applied', c.applied || 0],
        ['Under Review', c.underReview || 0],
        ['Shortlisted', c.shortlisted || 0],
        ['Interviews', candState.interviews.length],
        ['Saved Jobs', c.saved || 0],
        ['Profile %', `${pct}%`]
    ];
    document.getElementById('candMetricsGrid').innerHTML = metrics.map(([k, v]) => `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p class="text-[11px] font-semibold text-slate-500">${k}</p>
            <p class="text-xl font-extrabold text-slate-900 mt-1">${v}</p>
        </div>
    `).join('');

    const recentEl = document.getElementById('candRecentActivity');
    recentEl.innerHTML = candState.applications.length
        ? candState.applications.slice(0, 5).map((a) => `
            <div class="p-3 rounded-xl border border-slate-100 bg-slate-50 flex justify-between items-center">
                <div>
                    <p class="font-bold text-slate-900">${esc(a.job_snapshot?.title || 'Job')}</p>
                    <p class="text-slate-500">${esc(a.job_snapshot?.company || '')} • ${esc(a.status)}</p>
                </div>
                <a href="application.html?id=${encodeURIComponent(a.id)}" class="text-blue-600 font-bold hover:underline">Timeline →</a>
            </div>
        `).join('')
        : '<p class="text-slate-500">No applications yet. Explore <a href="home.html" class="text-blue-600 font-bold hover:underline">Live Jobs</a> to apply.</p>';

    document.getElementById('candRecommendedJobs').innerHTML = candState.liveJobs.length
        ? candState.liveJobs.map((j) => `
            <div class="p-3 rounded-xl border border-slate-100 bg-slate-50 flex justify-between items-center gap-2">
                <div class="min-w-0">
                    <p class="font-bold text-slate-900 truncate">${esc(j.title)}</p>
                    <p class="text-slate-500 truncate">${esc(j.company)} • ${esc(j.location)}</p>
                </div>
                <a href="home.html?q=${encodeURIComponent(j.title)}" class="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold shrink-0">View</a>
            </div>
        `).join('')
        : '<p class="text-slate-500">Loading live recommendations...</p>';

    if (copilot) {
        document.getElementById('candCopilotBox').innerHTML = `
            <p class="font-bold text-slate-900">AI Career Copilot</p>
            <p class="text-slate-700">${esc(copilot.guidance)}</p>
            <div class="flex flex-wrap gap-1.5 pt-1">
                ${(copilot.recommendedSkillsToLearn || []).map((s) => `<span class="px-2 py-0.5 rounded-full bg-white border border-blue-200 text-blue-700 font-semibold">${esc(s.skill)} (${s.demandCount} roles)</span>`).join('')}
            </div>
        `;
    }
}

function renderSavedJobs() {
    const host = document.getElementById('candSavedList');
    if (!candState.savedJobs.length) {
        host.innerHTML = '<p class="text-slate-500">No saved jobs yet. Save jobs from <a href="home.html" class="text-blue-600 font-bold hover:underline">Live Jobs</a>.</p>';
        return;
    }
    host.innerHTML = candState.savedJobs.map((s) => {
        const j = s.job_snapshot || {};
        return `
            <div class="p-4 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-3">
                <div>
                    <p class="font-bold text-slate-900">${esc(j.title || s.job_id)}</p>
                    <p class="text-slate-600">${esc(j.company || '')} • ${esc(j.location || 'India')}</p>
                </div>
                <div class="flex gap-2">
                    <a href="home.html?q=${encodeURIComponent(j.title || '')}" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold">Open &amp; Apply</a>
                    <button type="button" onclick="removeSavedJob('${esc(s.job_id)}')" class="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 font-semibold">Remove</button>
                </div>
            </div>
        `;
    }).join('');
}

async function removeSavedJob(jobId) {
    await fetch('/api/saved-jobs/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId }) });
    loadCandidatePortal();
}

function renderApplications() {
    const filter = document.getElementById('candAppStatusFilter')?.value || '';
    const list = candState.applications.filter((a) => !filter || a.status === filter);
    const host = document.getElementById('candAppsList');
    if (!list.length) {
        host.innerHTML = '<p class="text-slate-500">No applications match this view.</p>';
        return;
    }
    host.innerHTML = list.map((a) => {
        const canWithdraw = !['Withdrawn', 'Selected', 'Rejected', 'Closed'].includes(a.status);
        const latest = (a.timeline || [])[a.timeline.length - 1];
        const statusLabel = (a.application_type === 'external' && a.status === 'Submitted') ? 'Application Recorded' : a.status;
        return `
            <div class="p-4 rounded-xl border border-slate-200 space-y-2">
                <div class="flex flex-wrap justify-between items-start gap-2">
                    <div>
                        <p class="font-bold text-slate-900 text-sm">${esc(a.job_snapshot?.title || 'Job Application')}</p>
                        <p class="text-slate-600">${esc(a.job_snapshot?.company || 'Company')} • ID: <code>${esc(a.id)}</code> • ${a.applied_at ? new Date(a.applied_at).toLocaleDateString('en-IN') : 'Draft'}</p>
                    </div>
                    <span class="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold">${esc(statusLabel)}</span>
                </div>
                ${latest ? `<p class="text-slate-600">Latest: ${esc(latest.description)}</p>` : ''}
                <div class="flex flex-wrap gap-2 pt-1">
                    <a href="application.html?id=${encodeURIComponent(a.id)}" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold">View Timeline</a>
                    ${canWithdraw ? `<button type="button" onclick="withdrawCandidateApp('${esc(a.id)}')" class="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 font-semibold">Withdraw</button>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

async function withdrawCandidateApp(id) {
    await fetch(`/api/applications/${encodeURIComponent(id)}/withdraw`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'Withdrawn from Candidate Portal' }) });
    loadCandidatePortal();
}

function renderResumes() {
    const host = document.getElementById('candResumesList');
    if (!candState.resumes.length) {
        host.innerHTML = '<p class="text-slate-500">No resumes uploaded yet.</p>';
        return;
    }
    host.innerHTML = candState.resumes.map((r) => `
        <div class="p-3.5 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
            <div>
                <span class="font-bold text-slate-900">${esc(r.file_name)}</span>
                <span class="text-slate-500 ml-2">${Math.max(1, Math.round((r.file_size || 0) / 1024))} KB • ${new Date(r.created_at).toLocaleDateString('en-IN')}</span>
                ${r.is_default ? '<span class="ml-2 px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-bold text-[10px]">Primary</span>' : ''}
            </div>
            <div class="flex gap-2.5">
                <a href="${esc(r.signedDownloadUrl)}&preview=1" target="_blank" class="text-blue-600 font-semibold hover:underline">Preview</a>
                <a href="${esc(r.signedDownloadUrl)}" class="text-slate-600 hover:underline">Download</a>
                ${!r.is_default ? `<button type="button" onclick="setPrimaryResume('${esc(r.id)}')" class="text-emerald-600 font-semibold hover:underline">Set Primary</button>` : ''}
                <button type="button" onclick="deleteCandidateResume('${esc(r.id)}')" class="text-rose-600 font-semibold hover:underline">Delete</button>
            </div>
        </div>
    `).join('');
}

async function setPrimaryResume(id) {
    await fetch(`/api/resumes/${encodeURIComponent(id)}/default`, { method: 'PATCH' });
    loadCandidatePortal();
}

async function deleteCandidateResume(id) {
    await fetch(`/api/resumes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    loadCandidatePortal();
}

function populateProfileForm() {
    const p = candState.profile || {};
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    set('profName', p.fullName || candState.user?.name);
    set('profPhone', p.phone);
    set('profLocation', p.location);
    set('profExpLevel', p.experience?.level);
    set('profQual', p.education?.highestQualification);
    set('profCollege', p.education?.university);
    set('profGradYear', p.education?.graduationYear);
    set('profSpec', p.education?.specialization);
    set('profSkills', (p.skills || []).join(', '));
    set('profPrefRoles', (p.experience?.preferredRoles || []).join(', '));
    set('profPrefLocs', (p.experience?.preferredLocations || []).join(', '));
    set('profExpSalary', p.experience?.expectedSalary);
    set('profWorkMode', p.experience?.preferredWorkMode);
    set('profLinkedin', p.linkedin);
    set('profGithub', p.github);
    set('profPortfolio', p.portfolio);
    set('profObjective', p.experience?.careerObjective);
    set('profProjects', p.experience?.projects);
    if (document.getElementById('prefInApp')) document.getElementById('prefInApp').checked = p.notificationPreferences?.inApp !== false;
    if (document.getElementById('prefEmail')) document.getElementById('prefEmail').checked = Boolean(p.notificationPreferences?.email);
}

function renderNotifications() {
    const host = document.getElementById('candNotificationsList');
    host.innerHTML = candState.notifications.length
        ? candState.notifications.map((n) => `
            <div class="p-3 rounded-xl border ${n.is_read ? 'border-slate-200' : 'border-blue-300 bg-blue-50/50'} flex justify-between items-start gap-2">
                <div><p class="font-bold text-slate-900">${esc(n.title)}</p><p class="text-slate-600">${esc(n.message)}</p></div>
                ${!n.is_read ? `<button type="button" onclick="markNotifRead('${esc(n.id)}')" class="text-blue-600 font-semibold shrink-0">Mark read</button>` : ''}
            </div>
        `).join('')
        : '<p class="text-slate-500">No notifications yet.</p>';
}

async function markNotifRead(id) {
    await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
    loadCandidatePortal();
}

function renderConversations() {
    const host = document.getElementById('candConversationsList');
    host.innerHTML = candState.conversations.length
        ? candState.conversations.map((c) => `
            <div class="p-4 rounded-xl border border-slate-200 space-y-2">
                <p class="font-bold text-slate-900">${esc(c.subject)} • <code>${esc(c.applicationId)}</code></p>
                <form onsubmit="replyConv(event, '${esc(c.id)}')" class="flex gap-2">
                    <input id="rep-${esc(c.id)}" required placeholder="Reply to recruiter..." class="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg" />
                    <button type="submit" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold">Send</button>
                </form>
            </div>
        `).join('')
        : '<p class="text-slate-500">No recruiter messages yet.</p>';
}

async function replyConv(e, convId) {
    e.preventDefault();
    const inp = document.getElementById(`rep-${convId}`);
    if (!inp?.value.trim()) return;
    await fetch(`/api/messages/conversations/${encodeURIComponent(convId)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: inp.value.trim() }) });
    inp.value = '';
    loadCandidatePortal();
}

function renderInterviews() {
    const host = document.getElementById('candInterviewsList');
    host.innerHTML = candState.interviews.length
        ? candState.interviews.map((i) => `
            <div class="p-4 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
                <div>
                    <p class="font-bold text-slate-900">${esc(i.jobTitle)} — ${esc(i.interviewType)}</p>
                    <p class="text-slate-600">${esc(i.date)} at ${esc(i.startTime)} • Interviewer: ${esc(i.interviewerName)}</p>
                </div>
                <span class="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-bold">${esc(i.status)}</span>
            </div>
        `).join('')
        : '<p class="text-slate-500">No upcoming interviews scheduled.</p>';
}

function renderAssessments() {
    const host = document.getElementById('candAssessmentsList');
    host.innerHTML = candState.assessments.length
        ? candState.assessments.map((s) => `
            <div class="p-4 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2">
                <div>
                    <p class="font-bold text-slate-900">${esc(s.assessmentTitle || 'Assessment')}</p>
                    <p class="text-slate-600">Status: ${esc(s.status)}</p>
                </div>
                ${s.status === 'Assigned' ? `<button type="button" onclick="submitCandAsm('${esc(s.id)}')" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold">Submit Answers</button>` : ''}
            </div>
        `).join('')
        : '<p class="text-slate-500">No assessments assigned yet.</p>';
}

async function submitCandAsm(subId) {
    const ans = window.prompt('Enter your assessment response / GitHub solution link:');
    if (!ans) return;
    await fetch(`/api/candidate/assessments/${encodeURIComponent(subId)}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: { response: ans } }) });
    loadCandidatePortal();
}

function renderLoginHistory(history) {
    document.getElementById('candLoginHistory').innerHTML = history.length
        ? history.map((h) => `<p>${new Date(h.createdAt).toLocaleString('en-IN')} • IP: ${esc(h.ip || 'local')}</p>`).join('')
        : '<p>No login history recorded.</p>';
}

// Event bindings
document.getElementById('candAppStatusFilter')?.addEventListener('change', renderApplications);
document.getElementById('candLogoutBtn')?.addEventListener('click', () => { if (typeof logoutUser === 'function') logoutUser(); });
document.getElementById('candMarkAllReadBtn')?.addEventListener('click', async () => { await fetch('/api/notifications/read-all', { method: 'POST' }); loadCandidatePortal(); });

document.getElementById('candResumeUploadBtn')?.addEventListener('click', async () => {
    const inp = document.getElementById('candResumeUploadInput');
    const msg = document.getElementById('candResumeMsg');
    if (!inp?.files?.[0]) return;
    const fd = new FormData();
    fd.append('resume', inp.files[0]);
    fd.append('makeDefault', 'true');
    const res = await fetch('/api/resumes', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    msg.classList.remove('hidden');
    if (!res.ok) {
        msg.className = 'text-xs font-semibold text-rose-600';
        msg.textContent = data.error || 'Upload failed.';
    } else {
        msg.className = 'text-xs font-semibold text-emerald-700';
        msg.textContent = `Uploaded ${data.resume.file_name} successfully.`;
        inp.value = '';
        loadCandidatePortal();
    }
});

document.getElementById('candProfileForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = (id) => (document.getElementById(id)?.value || '').trim();
    const split = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
    const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            fullName: v('profName'),
            phone: v('profPhone'),
            location: v('profLocation'),
            linkedin: v('profLinkedin'),
            github: v('profGithub'),
            portfolio: v('profPortfolio'),
            skills: split(v('profSkills')),
            education: { highestQualification: v('profQual'), university: v('profCollege'), graduationYear: v('profGradYear'), specialization: v('profSpec') },
            experience: {
                level: v('profExpLevel'),
                expectedSalary: v('profExpSalary'),
                preferredWorkMode: v('profWorkMode'),
                preferredRoles: split(v('profPrefRoles')),
                preferredLocations: split(v('profPrefLocs')),
                careerObjective: v('profObjective'),
                projects: v('profProjects')
            }
        })
    });
    if (res.ok) {
        const st = document.getElementById('profSaveStatus');
        st.textContent = 'Profile saved to database!';
        st.classList.remove('hidden');
        loadCandidatePortal();
    }
});

document.getElementById('aiCoachBtn')?.addEventListener('click', async () => {
    const role = document.getElementById('aiCoachRole')?.value || 'Software Engineer';
    const res = await fetch('/api/ai/interview-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobTitle: role, skills: candState.profile?.skills || [] })
    });
    const data = await res.json();
    document.getElementById('aiCoachResults').innerHTML = (data.questions || []).map((q) => `
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50"><strong class="text-indigo-700">${esc(q.category)}:</strong> ${esc(q.question)}</div>
    `).join('');
});

document.getElementById('savePrefsBtn')?.addEventListener('click', async () => {
    await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            notificationPreferences: {
                inApp: Boolean(document.getElementById('prefInApp')?.checked),
                email: Boolean(document.getElementById('prefEmail')?.checked)
            }
        })
    });
    alert('Preferences saved.');
});

document.addEventListener('DOMContentLoaded', () => {
    loadCandidatePortal();
    window.CareerHubPlatform?.subscribe((evt) => {
        if (['application:created', 'application:status_changed', 'interview:scheduled', 'message:new', 'notification:new'].includes(evt)) {
            loadCandidatePortal();
        }
    });
});
