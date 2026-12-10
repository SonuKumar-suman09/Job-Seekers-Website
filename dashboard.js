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
        const legacyBox = document.getElementById('candCopilotBox');
        if (legacyBox) {
            legacyBox.innerHTML = `
                <p class="font-bold text-slate-900">AI Career Copilot</p>
                <p class="text-slate-700">${esc(copilot.guidance)}</p>
            `;
        }
        renderAiCopilot(copilot);
    }
}

let aiCoachSession = { questions: [], index: 0, evaluations: {} };
let lastCopilotData = null;

function renderAiCopilot(copilot) {
    lastCopilotData = copilot;
    const provBadge = document.getElementById('aiProviderBadge');
    if (provBadge) {
        const p = copilot.aiProvider;
        if (p?.configured) {
            provBadge.textContent = `${p.provider.toUpperCase()} (${p.model}) Ready`;
            provBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold';
        } else {
            provBadge.textContent = 'LLM Key Not Set (Data Analytics Active)';
            provBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold';
        }
    }

    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setEl('aiCopilotGuidance', copilot.guidance || '');
    setEl('aiStatJobs', String(copilot.totalJobsAnalyzed || 0));
    setEl('aiStatMatched', String((copilot.matchedSkills || []).length));
    setEl('aiStatMissing', String((copilot.missingSkills || []).length));
    setEl('aiStatProfileSkills', String(copilot.currentSkillsCount || 0));

    const prefRolesInp = document.getElementById('aiPrefRolesInput');
    if (prefRolesInp && !prefRolesInp.value && candState.profile?.experience?.preferredRoles) {
        prefRolesInp.value = candState.profile.experience.preferredRoles.join(', ');
    }
    const prefSkillsInp = document.getElementById('aiPrefSkillsInput');
    if (prefSkillsInp && !prefSkillsInp.value && candState.profile?.skills) {
        prefSkillsInp.value = candState.profile.skills.join(', ');
    }

    const chipsHost = document.getElementById('aiDemandedChips');
    if (chipsHost) {
        const skills = copilot.mostDemandedSkills || [];
        chipsHost.innerHTML = skills.length
            ? skills.map((s, idx) => {
                const cls = s.matchedByUser
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:border-emerald-400'
                    : 'bg-blue-50 border-blue-200 text-blue-800 hover:border-blue-400';
                return `<button type="button" data-skill-idx="${idx}" class="px-3 py-1.5 rounded-xl border text-xs font-bold transition ${cls}">
                    ${esc(s.skill)} <span class="opacity-75 font-semibold">(${s.demandCount} • ${s.demandPercent}%)</span>
                    ${s.matchedByUser ? '<i class="fas fa-check ml-1 text-emerald-600" aria-hidden="true"></i>' : ''}
                </button>`;
            }).join('')
            : '<p class="text-xs text-slate-500">No skill tags found in analyzed jobs.</p>';

        chipsHost.querySelectorAll('[data-skill-idx]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const item = skills[Number(btn.getAttribute('data-skill-idx'))];
                const drawer = document.getElementById('aiSkillInsightDrawer');
                if (!item || !drawer) return;
                drawer.classList.remove('hidden');
                drawer.innerHTML = `
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <span class="font-extrabold text-slate-900 text-sm">${esc(item.skill)}</span>
                            <span class="ml-2 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-[11px]">${esc(item.category)}</span>
                        </div>
                        <span class="font-bold text-blue-700">Requested in ${item.demandCount} of ${copilot.totalJobsAnalyzed} jobs (${item.demandPercent}%)</span>
                    </div>
                    <p class="text-slate-600">${item.matchedByUser ? 'This skill is already in your verified profile.' : 'This skill is missing from your profile. Adding/learning it matches the live roles below:'}</p>
                    <div class="space-y-1.5 pt-1">
                        ${(item.sampleJobs || []).map((j) => `
                            <div class="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2">
                                <span class="truncate font-semibold text-slate-800">${esc(j.title)} — ${esc(j.company)} (${esc(j.location)})</span>
                                <a href="home.html?q=${encodeURIComponent(item.skill)}" class="text-blue-600 font-bold shrink-0 hover:underline">Open</a>
                            </div>
                        `).join('')}
                    </div>
                `;
            });
        });
    }

    const catHost = document.getElementById('aiSkillCategoriesGrid');
    if (catHost) {
        const cats = Object.entries(copilot.skillsByCategory || {});
        catHost.innerHTML = cats.length
            ? cats.map(([cat, list]) => `
                <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <p class="font-extrabold text-slate-800">${esc(cat)}</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${list.slice(0, 6).map((s) => `<span class="px-2 py-0.5 rounded-lg ${s.matchedByUser ? 'bg-emerald-100 text-emerald-800' : 'bg-white border border-slate-200 text-slate-700'} font-semibold">${esc(s.skill)} (${s.demandCount})</span>`).join('')}
                    </div>
                </div>
            `).join('')
            : '<p class="text-slate-500">No categorized skill demand data available.</p>';
    }

    const matchHost = document.getElementById('aiJobMatchesList');
    if (matchHost) {
        const jobs = copilot.topMatchedJobs || [];
        matchHost.innerHTML = jobs.length
            ? jobs.map((j) => `
                <div class="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h4 class="text-sm font-extrabold text-slate-900">${esc(j.title)}</h4>
                            <p class="text-xs text-slate-500">${esc(j.company)} • ${esc(j.location)} • ${esc(j.source)}</p>
                        </div>
                        <span class="px-3 py-1 rounded-full bg-blue-600 text-white font-extrabold text-xs">${j.match.overallScore}% Match</span>
                    </div>
                    <p class="text-slate-700">${esc(j.match.explanation)}</p>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div class="p-2 rounded-lg bg-white border border-slate-200">Skills: <strong>${j.match.breakdown.technicalSkills}%</strong></div>
                        <div class="p-2 rounded-lg bg-white border border-slate-200">Experience: <strong>${j.match.breakdown.experience}%</strong></div>
                        <div class="p-2 rounded-lg bg-white border border-slate-200">Education: <strong>${j.match.breakdown.education}%</strong></div>
                        <div class="p-2 rounded-lg bg-white border border-slate-200">Location: <strong>${j.match.breakdown.locationAndMode}%</strong></div>
                    </div>
                    ${(j.match.missingRequirements || []).length ? `<p class="text-amber-700"><strong>Missing:</strong> ${esc(j.match.missingRequirements.join(' | '))}</p>` : ''}
                    ${(j.match.recommendedPrepTopics || []).length ? `<p class="text-indigo-700"><strong>Prep Topics:</strong> ${esc(j.match.recommendedPrepTopics.join(', '))}</p>` : ''}
                </div>
            `).join('')
            : '<p class="text-slate-500">No active jobs available to score right now.</p>';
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
    const strip = document.getElementById('candAppSummaryStrip');
    if (strip) {
        const all = candState.applications || [];
        const stats = [
            { label: 'Total', val: all.length, cls: 'bg-slate-50 border-slate-200 text-slate-900' },
            { label: 'Submitted', val: all.filter((a) => ['Applied', 'Submitted', 'Pending'].includes(a.status)).length, cls: 'bg-blue-50 border-blue-200 text-blue-700' },
            { label: 'Under Review', val: all.filter((a) => a.status === 'Under Review').length, cls: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
            { label: 'Shortlisted', val: all.filter((a) => a.status === 'Shortlisted').length, cls: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
            { label: 'Interview', val: all.filter((a) => ['Interview Scheduled', 'Interview'].includes(a.status)).length, cls: 'bg-purple-50 border-purple-200 text-purple-700' },
            { label: 'Rejected', val: all.filter((a) => a.status === 'Rejected').length, cls: 'bg-rose-50 border-rose-200 text-rose-700' }
        ];
        strip.innerHTML = stats.map((s) => `
            <div class="p-3 rounded-xl border ${s.cls}">
                <p class="text-[11px] font-semibold opacity-80">${s.label}</p>
                <p class="text-lg font-extrabold mt-0.5">${s.val}</p>
            </div>
        `).join('');
    }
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

// Copilot sub-tabs
document.querySelectorAll('[data-aitab]').forEach((btn) => {
    btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-aitab');
        document.querySelectorAll('[data-aitab]').forEach((b) => {
            const active = b === btn;
            b.className = active
                ? 'px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 text-white shadow-sm transition'
                : 'px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0B1222]/70 text-slate-300 border border-slate-700 hover:border-indigo-400 transition';
        });
        document.querySelectorAll('[data-aipanel]').forEach((p) => {
            p.classList.toggle('hidden', p.getAttribute('data-aipanel') !== target);
        });
    });
});

document.getElementById('aiRefreshIntelBtn')?.addEventListener('click', async () => {
    const role = document.getElementById('aiRoleFilterInput')?.value || '';
    const res = await fetch(`/api/ai/career-copilot?role=${encodeURIComponent(role)}`);
    if (res.ok) renderAiCopilot(await res.json());
});

document.getElementById('aiSavePrefsBtn')?.addEventListener('click', async () => {
    const split = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
    const roles = split(document.getElementById('aiPrefRolesInput')?.value);
    const skills = split(document.getElementById('aiPrefSkillsInput')?.value);
    const msg = document.getElementById('aiPrefsMsg');
    const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            skills,
            experience: { ...(candState.profile?.experience || {}), preferredRoles: roles }
        })
    });
    if (res.ok) {
        if (msg) {
            msg.textContent = 'Preferences saved! Refreshing Copilot...';
            msg.classList.remove('hidden');
        }
        const copRes = await fetch(`/api/ai/career-copilot?role=${encodeURIComponent(document.getElementById('aiRoleFilterInput')?.value || '')}`);
        if (copRes.ok) renderAiCopilot(await copRes.json());
    }
});

function renderCoachQuestion() {
    const host = document.getElementById('aiCoachResults');
    const prog = document.getElementById('aiCoachProgress');
    const { questions, index, evaluations } = aiCoachSession;
    if (!questions.length) {
        if (host) host.innerHTML = '';
        if (prog) prog.textContent = '';
        return;
    }
    const q = questions[index];
    const doneCount = Object.keys(evaluations).length;
    if (prog) prog.textContent = `Question ${index + 1} of ${questions.length} (${doneCount} evaluated)`;
    const ev = evaluations[index];

    host.innerHTML = `
        <div class="p-5 rounded-2xl border border-indigo-200 bg-indigo-50/40 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">${esc(q.category || 'Interview')}</span>
                <span class="text-slate-500 font-semibold">Difficulty: ${esc(q.difficulty || 'Medium')}</span>
            </div>
            <p class="text-sm font-bold text-slate-900">${esc(q.question)}</p>
            <textarea id="aiCoachAnswerInput" rows="4" placeholder="Write your answer here..." class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">${esc(ev?.userAnswer || '')}</textarea>
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex gap-2">
                    <button type="button" id="aiCoachPrevBtn" ${index === 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold disabled:opacity-40">Previous</button>
                    <button type="button" id="aiCoachNextBtn" ${index >= questions.length - 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold disabled:opacity-40">Next</button>
                </div>
                <button type="button" id="aiCoachEvalBtn" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition">Evaluate Answer with AI</button>
            </div>
            ${ev ? `
                <div class="mt-3 p-4 rounded-xl bg-white border border-slate-200 space-y-2">
                    <div class="flex items-center justify-between">
                        <strong class="text-slate-900">AI Evaluation: ${esc(ev.verdict || '')}</strong>
                        <span class="px-2.5 py-0.5 rounded-full bg-blue-600 text-white font-extrabold">${ev.score}/100</span>
                    </div>
                    ${(ev.strengths || []).length ? `<p class="text-emerald-700"><strong>Strengths:</strong> ${esc(ev.strengths.join(' • '))}</p>` : ''}
                    ${(ev.improvements || []).length ? `<p class="text-amber-700"><strong>Improvements:</strong> ${esc(ev.improvements.join(' • '))}</p>` : ''}
                    ${ev.modelAnswer ? `<p class="text-slate-700 pt-1 border-t border-slate-100"><strong>Model Answer:</strong> ${esc(ev.modelAnswer)}</p>` : ''}
                </div>
            ` : ''}
        </div>
    `;

    document.getElementById('aiCoachPrevBtn')?.addEventListener('click', () => { aiCoachSession.index = Math.max(0, index - 1); renderCoachQuestion(); });
    document.getElementById('aiCoachNextBtn')?.addEventListener('click', () => { aiCoachSession.index = Math.min(questions.length - 1, index + 1); renderCoachQuestion(); });
    document.getElementById('aiCoachEvalBtn')?.addEventListener('click', async () => {
        const answer = document.getElementById('aiCoachAnswerInput')?.value?.trim();
        const errBox = document.getElementById('aiCoachError');
        if (!answer) return;
        errBox?.classList.add('hidden');
        const res = await fetch('/api/ai/interview-evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jobTitle: document.getElementById('aiCoachRole')?.value || 'Software Engineer',
                interviewType: document.getElementById('aiCoachType')?.value || 'Technical',
                difficulty: document.getElementById('aiCoachDiff')?.value || 'Medium',
                question: q.question,
                answer
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            if (errBox) { errBox.textContent = data.error || 'AI evaluation failed.'; errBox.classList.remove('hidden'); }
            return;
        }
        aiCoachSession.evaluations[index] = { ...(data.evaluation || {}), userAnswer: answer };
        renderCoachQuestion();
    });
}

document.getElementById('aiCoachBtn')?.addEventListener('click', async () => {
    const errBox = document.getElementById('aiCoachError');
    const btn = document.getElementById('aiCoachBtn');
    errBox?.classList.add('hidden');
    if (btn) btn.disabled = true;
    try {
        const res = await fetch('/api/ai/interview-prep', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jobTitle: document.getElementById('aiCoachRole')?.value || 'Software Engineer',
                experienceLevel: document.getElementById('aiCoachExp')?.value || '1–3 Years',
                interviewType: document.getElementById('aiCoachType')?.value || 'Technical',
                difficulty: document.getElementById('aiCoachDiff')?.value || 'Medium',
                count: Number(document.getElementById('aiCoachCount')?.value || 5)
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            if (errBox) {
                errBox.textContent = data.error || 'Could not generate AI interview session.';
                errBox.classList.remove('hidden');
            }
            aiCoachSession = { questions: [], index: 0, evaluations: {} };
            renderCoachQuestion();
            return;
        }
        aiCoachSession = { questions: data.questions || [], index: 0, evaluations: {} };
        renderCoachQuestion();
    } finally {
        if (btn) btn.disabled = false;
    }
});

document.getElementById('aiAnalyzeResumeBtn')?.addEventListener('click', async () => {
    const fileInput = document.getElementById('aiResumeFile');
    const textVal = (document.getElementById('aiResumeText')?.value || '').trim();
    const jdVal = (document.getElementById('aiResumeJd')?.value || '').trim();
    const statusEl = document.getElementById('aiResumeStatus');
    const resHost = document.getElementById('aiResumeResults');
    const file = fileInput?.files?.[0];

    if (!file && !textVal) {
        if (statusEl) statusEl.textContent = 'Please upload a PDF/DOCX/TXT resume or paste resume text.';
        return;
    }
    if (statusEl) statusEl.textContent = 'Analyzing resume...';

    let payload = { text: textVal, jobDescription: jdVal };
    if (file) {
        const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        payload = { fileName: file.name, mimeType: file.type, fileBase64: base64, jobDescription: jdVal };
    }

    const res = await fetch('/api/ai/analyze-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        if (statusEl) statusEl.textContent = data.error || 'Resume analysis failed.';
        resHost?.classList.add('hidden');
        return;
    }
    if (statusEl) statusEl.textContent = `Analyzed ${data.fileName} (${data.analysis.wordCount} words)`;
    const a = data.analysis;
    resHost.classList.remove('hidden');
    resHost.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200"><p class="text-slate-500">ATS Compatibility</p><p class="text-xl font-extrabold text-blue-700">${a.atsCompatibility.score}%</p></div>
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200"><p class="text-slate-500">Technical Skills Found</p><p class="text-xl font-extrabold text-slate-900">${a.technicalSkills.length}</p></div>
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200"><p class="text-slate-500">JD Keyword Match</p><p class="text-xl font-extrabold text-emerald-700">${a.jobMatchPercentage !== null ? a.jobMatchPercentage + '%' : 'No JD'}</p></div>
        </div>
        <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p><strong>Detected Skills:</strong> ${a.technicalSkills.length ? esc(a.technicalSkills.join(', ')) : 'None detected'}</p>
            ${a.missingKeywords.length ? `<p class="text-amber-700"><strong>Missing JD Keywords:</strong> ${esc(a.missingKeywords.join(', '))}</p>` : ''}
            <p><strong>Experience Relevance:</strong> ${esc(a.experienceRelevance)}</p>
            ${a.formattingIssues.length ? `<p class="text-rose-700"><strong>Formatting Checks:</strong> ${esc(a.formattingIssues.join(' | '))}</p>` : '<p class="text-emerald-700"><strong>Formatting Checks:</strong> All core ATS structure checks passed.</p>'}
        </div>
    `;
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
