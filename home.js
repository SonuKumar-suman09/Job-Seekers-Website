// ====== CAREERHUB REAL-TIME SAAS JOB WORKSPACE ======

const PAGE_SIZE = 15;
let liveJobsCatalog = [];
let currentFilteredJobs = [];
let visibleCount = PAGE_SIZE;
let activeJobView = 'all'; // 'all' | 'saved' | 'pending' | 'applied'
let activeCategory = '';
let searchTimeout = null;
let activeJobsController = null;
let filterDropdowns = {};

const STATIC_FILTER_OPTIONS = {
    location: [
        { value: 'Bengaluru', label: 'Bengaluru', meta: 'Karnataka • Tech Hub' },
        { value: 'Hyderabad', label: 'Hyderabad', meta: 'Telangana • HITEC City' },
        { value: 'Pune', label: 'Pune', meta: 'Maharashtra • IT & SaaS' },
        { value: 'Mumbai', label: 'Mumbai', meta: 'Maharashtra • FinTech & Corp' },
        { value: 'Delhi', label: 'Delhi', meta: 'NCR • Capital Region' },
        { value: 'Noida', label: 'Noida', meta: 'UP • NCR Tech' },
        { value: 'Gurugram', label: 'Gurugram', meta: 'Haryana • Cyber City' },
        { value: 'Chennai', label: 'Chennai', meta: 'Tamil Nadu • SaaS & Auto' },
        { value: 'Kolkata', label: 'Kolkata', meta: 'West Bengal • Salt Lake' },
        { value: 'Ahmedabad', label: 'Ahmedabad', meta: 'Gujarat' },
        { value: 'Jaipur', label: 'Jaipur', meta: 'Rajasthan' },
        { value: 'Chandigarh', label: 'Chandigarh', meta: 'Tricity' },
        { value: 'Mohali', label: 'Mohali', meta: 'Punjab • IT Park' },
        { value: 'Ludhiana', label: 'Ludhiana', meta: 'Punjab' },
        { value: 'Indore', label: 'Indore', meta: 'Madhya Pradesh' },
        { value: 'Kochi', label: 'Kochi', meta: 'Kerala • Infopark' },
        { value: 'Coimbatore', label: 'Coimbatore', meta: 'Tamil Nadu' },
        { value: 'Bhubaneswar', label: 'Bhubaneswar', meta: 'Odisha' },
        { value: 'Lucknow', label: 'Lucknow', meta: 'Uttar Pradesh' },
        { value: 'Remote India', label: 'Remote India', meta: 'Work from anywhere in India' },
        { value: 'Anywhere in India', label: 'Anywhere in India', meta: 'Pan-India' }
    ],
    role: [
        { value: 'Software Engineer', label: 'Software Engineer', meta: 'Engineering' },
        { value: 'Software Developer', label: 'Software Developer', meta: 'Engineering' },
        { value: 'Frontend Developer', label: 'Frontend Developer', meta: 'UI / Web' },
        { value: 'Backend Developer', label: 'Backend Developer', meta: 'APIs / Systems' },
        { value: 'Full Stack Developer', label: 'Full Stack Developer', meta: 'End-to-End' },
        { value: 'Java Developer', label: 'Java Developer', meta: 'Enterprise / Spring' },
        { value: 'Python Developer', label: 'Python Developer', meta: 'Backend / Scripting' },
        { value: 'React Developer', label: 'React Developer', meta: 'Frontend' },
        { value: 'Node.js Developer', label: 'Node.js Developer', meta: 'JavaScript Backend' },
        { value: 'Data Analyst', label: 'Data Analyst', meta: 'Analytics / BI' },
        { value: 'Data Scientist', label: 'Data Scientist', meta: 'ML / Statistics' },
        { value: 'Data Engineer', label: 'Data Engineer', meta: 'ETL / Pipelines' },
        { value: 'Machine Learning Engineer', label: 'Machine Learning Engineer', meta: 'MLOps / Models' },
        { value: 'AI Engineer', label: 'AI Engineer', meta: 'Artificial Intelligence' },
        { value: 'Generative AI Engineer', label: 'Generative AI Engineer', meta: 'LLMs / RAG' },
        { value: 'Agentic AI Engineer', label: 'Agentic AI Engineer', meta: 'AI Agents' },
        { value: 'Business Analyst', label: 'Business Analyst', meta: 'Product / Strategy' },
        { value: 'Power BI Developer', label: 'Power BI Developer', meta: 'BI & Reporting' },
        { value: 'Cloud Engineer', label: 'Cloud Engineer', meta: 'AWS / GCP / Azure' },
        { value: 'DevOps Engineer', label: 'DevOps Engineer', meta: 'CI/CD / Kubernetes' },
        { value: 'Cybersecurity Analyst', label: 'Cybersecurity Analyst', meta: 'Security' },
        { value: 'QA Engineer', label: 'QA Engineer', meta: 'Testing / Automation' },
        { value: 'Graduate Engineer Trainee', label: 'Graduate Engineer Trainee', meta: 'Entry Level' },
        { value: 'Associate Software Engineer', label: 'Associate Software Engineer', meta: 'Entry Level' },
        { value: 'Technical Trainee', label: 'Technical Trainee', meta: 'Trainee' },
        { value: 'Intern', label: 'Intern', meta: 'Internship' }
    ],
    experience: [
        { value: 'Internship', label: 'Internship', meta: 'Students & Grads' },
        { value: 'Fresher', label: 'Fresher', meta: 'Entry Level / 0 Yrs' },
        { value: '0-1 Years', label: '0–1 Years', meta: 'Early Career' },
        { value: '0-2 Years', label: '0–2 Years', meta: 'Junior' },
        { value: '1-3 Years', label: '1–3 Years', meta: 'Associate / Mid' },
        { value: '3-5 Years', label: '3–5 Years', meta: 'Mid-Senior' },
        { value: '5-8 Years', label: '5–8 Years', meta: 'Senior' },
        { value: '8+ Years', label: '8+ Years', meta: 'Staff / Principal / Lead' }
    ],
    employment: [
        { value: 'Full-time', label: 'Full-time' },
        { value: 'Part-time', label: 'Part-time' },
        { value: 'Internship', label: 'Internship' },
        { value: 'Contract', label: 'Contract' },
        { value: 'Freelance', label: 'Freelance' },
        { value: 'Temporary', label: 'Temporary' }
    ],
    workmode: [
        { value: 'Remote', label: 'Remote' },
        { value: 'Hybrid', label: 'Hybrid' },
        { value: 'Work from Office', label: 'Work from Office' },
        { value: 'Remote India', label: 'Remote India' }
    ],
    salary: [
        { value: 'Unpaid / Not Disclosed', label: 'Unpaid / Not Disclosed' },
        { value: 'Below ₹3 LPA', label: 'Below ₹3 LPA' },
        { value: '₹3–5 LPA', label: '₹3–5 LPA' },
        { value: '₹5–8 LPA', label: '₹5–8 LPA' },
        { value: '₹8–12 LPA', label: '₹8–12 LPA' },
        { value: '₹12–20 LPA', label: '₹12–20 LPA' },
        { value: '₹20–30 LPA', label: '₹20–30 LPA' },
        { value: '₹30+ LPA', label: '₹30+ LPA' }
    ],
    posted: [
        { value: '24h', label: 'Last 24 Hours' },
        { value: '3d', label: 'Last 3 Days' },
        { value: '7d', label: 'Last 7 Days' },
        { value: '15d', label: 'Last 15 Days' },
        { value: '30d', label: 'Last 30 Days' }
    ],
    education: [
        { value: 'Any Qualification', label: 'Any Qualification' },
        { value: 'B.Tech', label: 'B.Tech' },
        { value: 'B.E.', label: 'B.E.' },
        { value: 'BCA', label: 'BCA' },
        { value: 'MCA', label: 'MCA' },
        { value: 'M.Tech', label: 'M.Tech' },
        { value: 'B.Sc', label: 'B.Sc' },
        { value: 'M.Sc', label: 'M.Sc' },
        { value: 'MBA', label: 'MBA' },
        { value: 'Diploma', label: 'Diploma' },
        { value: 'Other', label: 'Other' }
    ]
};

// ====== SAFE STORAGE & ESCAPING HELPERS ======
function safeReadArray(key) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function safeWriteJson(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore storage errors (private mode / quota exceeded)
    }
}

function safeEscapeHtml(value) {
    if (typeof escapeHtml === 'function') return escapeHtml(value);
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatRelativeTime(isoDate) {
    const time = new Date(isoDate).getTime();
    if (!Number.isFinite(time)) return 'Recently';
    const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    const days = Math.floor(diffSec / 86400);
    if (days < 30) return `${days}d ago`;
    return new Date(time).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
}

function getCompanyInitials(companyName) {
    return (companyName || 'J')
        .split(' ')
        .filter(Boolean)
        .map((w) => w.charAt(0))
        .join('')
        .substring(0, 2)
        .toUpperCase();
}

function renderLogoHtml(job) {
    const initials = safeEscapeHtml(getCompanyInitials(job.company));
    const safeCompany = safeEscapeHtml(job.company);
    if (job.logo && typeof job.logo === 'string' && job.logo.startsWith('https://')) {
        return `
            <div class="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden flex-shrink-0">
                <img src="${safeEscapeHtml(job.logo)}" alt="${safeCompany} logo" class="w-full h-full object-contain p-1.5" loading="lazy" onerror="this.parentElement.innerHTML='<span class=\\'font-bold text-blue-600 text-sm\\'>${initials}</span>'">
            </div>
        `;
    }
    return `
        <div class="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-sm">
            ${initials}
        </div>
    `;
}

// ====== PERSISTENT USER STATE (SERVER-BACKED WHEN AUTHENTICATED) ======
let isAuthenticatedUser = false;
let serverApplications = [];
let serverSavedJobs = [];
let serverCounts = null;
let savedJobs = safeReadArray('savedJobs');
let savedJobsDetails = safeReadArray('savedJobsDetails');
let appliedJobs = safeReadArray('appliedJobs');
let applicationTracking = safeReadArray('applicationTracking');
let savedAlerts = safeReadArray('careerhubJobAlerts');

async function syncPlatformStateFromServer() {
    try {
        const meRes = await fetch('/api/auth/me', { headers: { Accept: 'application/json' } });
        const me = await meRes.json().catch(() => ({ authenticated: false }));
        isAuthenticatedUser = Boolean(me.authenticated);
        if (!isAuthenticatedUser) {
            updateUI();
            return;
        }
        const [appsRes, savedRes] = await Promise.all([
            fetch('/api/applications', { headers: { Accept: 'application/json' } }),
            fetch('/api/saved-jobs', { headers: { Accept: 'application/json' } })
        ]);
        if (appsRes.ok) {
            const data = await appsRes.json();
            serverApplications = Array.isArray(data.applications) ? data.applications : [];
            serverCounts = data.counts || null;
        }
        if (savedRes.ok) {
            const sData = await savedRes.json();
            serverSavedJobs = Array.isArray(sData.savedJobs) ? sData.savedJobs : [];
            savedJobs = serverSavedJobs.map((s) => s.job_id);
            savedJobsDetails = serverSavedJobs.map((s) => ({ ...(s.job_snapshot || {}), id: s.job_id }));
        }
        updateUI();
        if (currentFilteredJobs.length > 0 || activeJobView !== 'all') {
            applyClientSideViewFiltersOrDisplay();
        }
    } catch {
        // Ignore network errors
    }
}

function applyClientSideViewFiltersOrDisplay() {
    if (activeJobView === 'all') {
        displayJobs(currentFilteredJobs, getActiveViewTitle());
    } else {
        applyClientSideViewFilters();
    }
}

function findServerApplicationForJob(jobId) {
    return serverApplications.find((a) => String(a.job_id) === String(jobId) && a.status !== 'Withdrawn')
        || serverApplications.find((a) => String(a.job_id) === String(jobId))
        || null;
}

function findJobById(jobId) {
    return (
        liveJobsCatalog.find((j) => String(j.id) === String(jobId)) ||
        savedJobsDetails.find((j) => String(j.id) === String(jobId)) ||
        applicationTracking.find((j) => String(j.jobId) === String(jobId))
    );
}

function getUserSkillsList() {
    const saved = safeReadArray('userSkills');
    return saved.length > 0 ? saved : ['JavaScript', 'React', 'Web Development'];
}

const COMMON_ATS_KEYWORDS = [
    'JavaScript', 'TypeScript', 'React', 'Node.js', 'Python', 'Java', 'Go',
    'SQL', 'AWS', 'Docker', 'Kubernetes', 'Product Management', 'Analytics',
    'Figma', 'UI/UX', 'Marketing', 'Sales', 'Finance', 'API', 'Agile'
];

function getSkillMatch(job) {
    const userSkills = getUserSkillsList();
    const haystack = `${job.title || ''} ${(job.tags || []).join(' ')} ${job.fullDescription || job.description || ''}`.toLowerCase();

    const matched = userSkills.filter((skill) => {
        const s = String(skill || '').trim().toLowerCase();
        return s.length >= 2 && haystack.includes(s);
    });

    const jobKeywords = COMMON_ATS_KEYWORDS.filter((kw) => haystack.includes(kw.toLowerCase()));
    const userLower = new Set(userSkills.map((s) => String(s).toLowerCase()));
    const missing = jobKeywords.filter((kw) => !userLower.has(kw.toLowerCase())).slice(0, 5);

    const denominator = Math.max(Math.min(userSkills.length, 4), 1);
    const rawScore = Math.round((matched.length / denominator) * 100);
    const score = Math.min(100, Math.max(matched.length > 0 ? 35 : 0, rawScore));

    return { score, matched, missing };
}

function getApplicationEntry(jobId) {
    return applicationTracking.find((t) => String(t.jobId) === String(jobId)) || null;
}

function getApplicationStatus(jobId) {
    const entry = getApplicationEntry(jobId);
    if (entry && entry.status) return entry.status;
    return appliedJobs.some((id) => String(id) === String(jobId)) ? 'applied' : null;
}

function updateApplicationStage(jobId, nextStage) {
    const job = findJobById(jobId);
    if (!job) return;
    trackJobApplication(job, nextStage);
    showNotification(`Updated stage for "${job.title}" to ${nextStage}.`, 'success');
    updateUI();
    applyFiltersAndRender();
}

function editApplicationNote(jobId) {
    const entry = getApplicationEntry(jobId);
    if (!entry) return;
    const currentNote = entry.note || '';
    const nextNote = window.prompt('Add a private note (recruiter name, interview date, referral):', currentNote);
    if (nextNote === null) return;
    entry.note = nextNote.trim().slice(0, 240);
    entry.updatedAt = new Date().toISOString();
    safeWriteJson('applicationTracking', applicationTracking);
    showNotification('Application note saved.', 'success');
    applyFiltersAndRender();
}

function trackJobApplication(job, status = 'clicked') {
    const idStr = String(job.id);
    const existing = applicationTracking.find((t) => String(t.jobId) === idStr);
    const now = new Date().toISOString();

    if (existing) {
        existing.status = status;
        existing.updatedAt = now;
    } else {
        applicationTracking.push({
            jobId: job.id,
            title: job.title,
            company: job.company,
            location: job.location,
            logo: job.logo || '',
            applyLink: job.applyLink || '',
            source: job.source || 'Live',
            status,
            clickedAt: now,
            updatedAt: now
        });
    }

    if (status === 'applied' || status === 'interviewing' || status === 'offer' || status === 'rejected') {
        if (!appliedJobs.some((id) => String(id) === idStr)) {
            appliedJobs.push(job.id);
            safeWriteJson('appliedJobs', appliedJobs);
        }
    }
    safeWriteJson('applicationTracking', applicationTracking);
}

async function toggleSaveJob(jobId) {
    const idStr = String(jobId);
    const job = findJobById(jobId);

    if (isAuthenticatedUser) {
        try {
            const res = await fetch('/api/saved-jobs/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ jobId, jobSnapshot: job || {} })
            });
            if (res.ok) {
                const data = await res.json();
                serverCounts = data.counts || serverCounts;
                await syncPlatformStateFromServer();
                showNotification(data.saved ? 'Job saved to your account!' : 'Removed from saved jobs.', data.saved ? 'success' : 'info');
                return;
            }
        } catch {}
    }

    const idx = savedJobs.findIndex((id) => String(id) === idStr);
    if (idx > -1) {
        savedJobs.splice(idx, 1);
        savedJobsDetails = savedJobsDetails.filter((j) => String(j.id) !== idStr);
        showNotification('Removed from saved jobs.', 'info');
    } else {
        savedJobs.push(jobId);
        if (job && !savedJobsDetails.some((j) => String(j.id) === idStr)) {
            savedJobsDetails.push({
                id: job.id,
                title: job.title,
                company: job.company,
                location: job.location,
                type: job.type,
                salary: job.salary,
                category: job.category,
                description: job.description,
                fullDescription: job.fullDescription || job.description,
                companyWebsite: job.companyWebsite,
                applyLink: job.applyLink,
                logo: job.logo || '',
                postedAt: job.postedAt,
                source: job.source || 'Live',
                tags: job.tags || [],
                savedAt: new Date().toISOString()
            });
        }
        showNotification('Job saved to your workspace!', 'success');
    }

    safeWriteJson('savedJobs', savedJobs);
    safeWriteJson('savedJobsDetails', savedJobsDetails);
    updateUI();
    applyClientSideViewFiltersOrDisplay();
}

function showExternalConfirmDialog({ job, appId, officialUrl }) {
    document.getElementById('chExtConfirmModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'chExtConfirmModal';
    modal.className = 'fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div class="flex items-start gap-3">
                <div class="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <i class="fas fa-external-link-alt"></i>
                </div>
                <div>
                    <h3 class="text-base font-extrabold text-slate-900">Did you successfully submit your application on the company's official website?</h3>
                    <p class="text-xs text-slate-600 mt-1">${safeEscapeHtml(job?.title || 'Role')} at <strong>${safeEscapeHtml(job?.company || 'Employer')}</strong></p>
                </div>
            </div>
            <div class="flex flex-col gap-2 pt-1 text-xs font-bold">
                <button type="button" id="chExtYesBtn" class="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition">
                    Yes, I submitted my application.
                </button>
                <button type="button" id="chExtNoBtn" class="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 transition">
                    No, I haven't applied yet.
                </button>
                ${officialUrl ? `<a href="${safeEscapeHtml(officialUrl)}" target="_blank" rel="noopener noreferrer" class="text-center text-[11px] font-semibold text-blue-600 hover:underline pt-1">Re-open official website →</a>` : ''}
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    const closeModal = () => modal.remove();
    document.getElementById('chExtYesBtn').onclick = async () => {
        if (isAuthenticatedUser && appId) {
            const res = await fetch(`/api/applications/${encodeURIComponent(appId)}/confirm-external`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ confirmed: true })
            });
            if (res.ok) {
                await syncPlatformStateFromServer();
                showNotification(`Application marked as Applied (User Confirmed) for "${job?.title || 'Job'}".`, 'success');
                closeModal();
                return;
            }
        }
        if (job) trackJobApplication(job, 'applied');
        showNotification(`Application recorded as Applied for "${job?.title || 'Job'}".`, 'success');
        updateUI();
        applyClientSideViewFiltersOrDisplay();
        closeModal();
    };
    document.getElementById('chExtNoBtn').onclick = async () => {
        if (isAuthenticatedUser && appId) {
            await fetch(`/api/applications/${encodeURIComponent(appId)}/confirm-external`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ confirmed: false })
            }).catch(() => {});
            await syncPlatformStateFromServer();
        }
        showNotification('Retained as External Pending until you submit.', 'info');
        closeModal();
    };
}

async function requestJobVerification(jobId, companyName, source) {
    if (!isAuthenticatedUser) {
        window.location.href = `login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
        return;
    }
    try {
        const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/request-verification`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ companyName, source })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not submit verification request.');
        showNotification(data.message || 'Verification request submitted for admin review.', 'success', 4000);
    } catch (err) {
        showNotification(err.message || 'Verification request failed.', 'error');
    }
}
window.requestJobVerification = requestJobVerification;

async function applyToJob(jobId) {
    const job = findJobById(jobId);
    if (!job) {
        showNotification('Job details not found.', 'error');
        return;
    }

    // Smart Application Routing Engine (Method A / B / C) — always verified server-side
    showNotification('Checking application destination...', 'info', 1800);
    let route = null;
    try {
        const routeRes = await fetch('/api/applications/resolve-route', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jobId: job.id, job })
        });
        const routeData = await routeRes.json().catch(() => ({}));
        if (routeRes.ok && routeData.route) route = routeData.route;
    } catch {}

    if (!route) {
        route = job.application_type === 'internal'
            ? { method: 'careerhub_direct', code: 'A', provider: 'careerhub' }
            : { method: 'unverified', code: 'C', reason: 'Unable to verify application destination right now. Please try again.' };
    }

    // Method C: Unverified or closed (block unsafe/aggregator redirects cleanly)
    if (route.method === 'unverified' || route.method === 'closed') {
        showNotification(route.reason || 'Application destination unavailable for this listing.', 'info', 4500);
        return;
    }

    // Method A: Direct CareerHub / Authorized ATS Submission
    if (route.method === 'careerhub_direct' || route.method === 'ats_direct') {
        job._route = route;
        if (window.CareerHubPlatform?.openInternalApplicationModal) {
            window.CareerHubPlatform.openInternalApplicationModal(job);
        } else {
            showNotification('Application modal unavailable.', 'error');
        }
        return;
    }

    // Method B: Official Company Website (External Pending + Return Confirmation)
    const targetUrl = route.officialUrl || job.applyLink;
    let createdAppId = null;
    if (isAuthenticatedUser) {
        try {
            const existing = findServerApplicationForJob(job.id);
            if (!existing || existing.status === 'Withdrawn') {
                const res = await fetch('/api/applications', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        jobId: job.id,
                        jobSnapshot: {
                            title: job.title,
                            company: job.company,
                            location: job.location,
                            logo: job.logo || '',
                            salary: job.salary || 'Not Disclosed',
                            type: job.type || 'Full-Time',
                            source: job.source || 'External',
                            applyLink: targetUrl,
                            companyWebsite: job.companyWebsite || '',
                            description: job.description || ''
                        },
                        applicationType: 'external',
                        isDraft: false
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    createdAppId = data.application?.id || null;
                    await syncPlatformStateFromServer();
                } else {
                    showNotification(data.error || 'Could not record external application.', 'error');
                    return;
                }
            } else {
                createdAppId = existing.id;
            }
        } catch {}
    } else {
        const currentStatus = getApplicationStatus(jobId);
        if (currentStatus !== 'applied') {
            trackJobApplication(job, 'pending');
        }
    }

    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    showNotification(`Opened ${job.company} official website. Confirm once you submit.`, 'info', 4500);
    updateUI();
    applyClientSideViewFiltersOrDisplay();

    // Prompt user when they return from the external official website
    let prompted = false;
    const onReturn = () => {
        if (prompted || document.hidden) return;
        prompted = true;
        window.removeEventListener('focus', onReturn);
        document.removeEventListener('visibilitychange', onReturn);
        showExternalConfirmDialog({ job, appId: createdAppId, officialUrl: targetUrl });
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
}

async function confirmJobApplied(jobId) {
    const job = findJobById(jobId);
    const app = isAuthenticatedUser ? findServerApplicationForJob(jobId) : null;
    showExternalConfirmDialog({
        job,
        appId: app?.id || null,
        officialUrl: app?.external_application_url || job?.applyLink || ''
    });
}

async function withdrawJobApplication(applicationId) {
    if (!applicationId) return;
    const res = await fetch(`/api/applications/${encodeURIComponent(applicationId)}/withdraw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Withdrawn by candidate from workspace' })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        showNotification(data.error || 'Could not withdraw application.', 'error');
        return;
    }
    showNotification('Application withdrawn.', 'info');
    await syncPlatformStateFromServer();
}

function clearJobPending(jobId) {
    const idStr = String(jobId);
    applicationTracking = applicationTracking.filter((t) => String(t.jobId) !== idStr);
    appliedJobs = appliedJobs.filter((id) => String(id) !== idStr);
    safeWriteJson('applicationTracking', applicationTracking);
    safeWriteJson('appliedJobs', appliedJobs);
    showNotification('Application status cleared.', 'info');
    updateUI();
    applyFiltersAndRender();
}

// ====== REAL-TIME API FETCHING ======
function showJobsLoading(isLoading) {
    const loadingEl = document.getElementById('jobsLoading');
    const jobsList = document.getElementById('jobsList');
    const errorEl = document.getElementById('jobsError');
    const loadMore = document.getElementById('loadMoreContainer');
    if (loadingEl) loadingEl.classList.toggle('hidden', !isLoading);
    if (isLoading) {
        if (jobsList) jobsList.classList.add('hidden');
        if (errorEl) errorEl.classList.add('hidden');
        if (loadMore) loadMore.classList.add('hidden');
    } else if (jobsList) {
        jobsList.classList.remove('hidden');
    }
}

function showJobsError(message) {
    const errorEl = document.getElementById('jobsError');
    const errorText = document.getElementById('jobsErrorText');
    const jobsList = document.getElementById('jobsList');
    const noResults = document.getElementById('noResults');
    const loadMore = document.getElementById('loadMoreContainer');
    if (jobsList) jobsList.innerHTML = '';
    if (noResults) noResults.classList.add('hidden');
    if (loadMore) loadMore.classList.add('hidden');
    if (errorText) errorText.textContent = message || 'Unable to load live jobs.';
    if (errorEl) errorEl.classList.remove('hidden');
}

async function fetchLiveJobsFromServer(forceRefresh = false, filtersOverride = null) {
    const btn = document.getElementById('loadLiveJobsBtn');
    const metaEl = document.getElementById('liveFeedMeta');
    const filters = filtersOverride || getSelectedFilters();
    const hasServerFilters = hasAnyActiveServerFilter(filters);

    if (activeJobsController) {
        activeJobsController.abort();
    }
    activeJobsController = new AbortController();
    const { signal } = activeJobsController;

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Syncing...';
    }
    showJobsLoading(true);
    if (metaEl) {
        metaEl.textContent = filters.companies.length
            ? `Searching live openings for ${filters.companies.join(', ')}...`
            : 'Syncing real-time listings across India & global remote boards...';
    }

    try {
        const params = buildJobQueryParams(filters, forceRefresh);
        const queryString = params.toString();
        const endpoint = queryString ? `/api/jobs?${queryString}` : '/api/jobs';
        const res = await fetch(endpoint, { headers: { Accept: 'application/json' }, signal });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.error || `Server returned HTTP ${res.status}`);
        }

        const incomingJobs = Array.isArray(data.jobs) ? data.jobs : [];
        if (!hasServerFilters) {
            liveJobsCatalog = incomingJobs;
            populateDatalists();
            updateCategoryButtonsUI();
        } else if (liveJobsCatalog.length === 0) {
            liveJobsCatalog = incomingJobs;
            updateCategoryButtonsUI();
        }

        const sourceSummary = Object.entries(data.sources || {})
            .filter(([, count]) => count > 0)
            .map(([name, count]) => `${name}: ${count}`)
            .join(', ');
        const fetchedLabel = data.fetchedAt ? formatRelativeTime(data.fetchedAt) : 'just now';
        const providerErrors = Array.isArray(data.errors) && data.errors.length
            ? ` (${data.errors.length} provider degraded)`
            : '';

        if (metaEl) {
            metaEl.textContent = `Live Indian Companies Feed • ${data.total ?? incomingJobs.length} jobs (${sourceSummary || 'Live'}) • Synced ${fetchedLabel}${providerErrors}`;
        }

        showJobsLoading(false);
        currentFilteredJobs = incomingJobs;
        if (activeJobView === 'all') {
            displayJobs(incomingJobs, getActiveViewTitle());
        } else {
            applyClientSideViewFilters();
        }

        if (forceRefresh) {
            showNotification(`Synced ${incomingJobs.length} real-time jobs!`, 'success');
        }
    } catch (err) {
        if (err && err.name === 'AbortError') return;
        showJobsLoading(false);
        if (metaEl) metaEl.textContent = 'Live feed unavailable — check server or internet connection.';
        showJobsError(err.message || 'Could not reach /api/jobs. Make sure the Node server is running.');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-bolt" aria-hidden="true"></i> Refresh Live Feed';
        }
    }
}

// ====== FILTERING, TABS & PAGINATION ======
function setActiveJobView(view) {
    activeJobView = view;
    document.querySelectorAll('[data-view-tab]').forEach((tab) => {
        const isActive = tab.getAttribute('data-view-tab') === view;
        tab.setAttribute('aria-selected', String(isActive));
        tab.className = isActive
            ? 'px-3 py-1.5 text-xs font-semibold rounded-md bg-white text-blue-600 shadow-sm transition'
            : 'px-3 py-1.5 text-xs font-semibold rounded-md text-slate-600 hover:text-slate-900 transition';
    });
    visibleCount = PAGE_SIZE;
    applyFiltersAndRender();
}

function mapServerAppToJobCard(app) {
    const snap = app.job_snapshot || {};
    return findJobById(app.job_id) || {
        id: app.job_id,
        title: snap.title || 'Job Application',
        company: snap.company || 'Company',
        location: snap.location || 'India',
        type: snap.type || 'Full-Time',
        salary: snap.salary || 'Not Disclosed',
        category: 'Technology',
        description: snap.description || `Application ${app.id} • Status: ${app.status}`,
        applyLink: snap.applyLink || '',
        companyWebsite: snap.applyLink || '',
        logo: snap.logo || '',
        postedAt: app.updated_at || app.applied_at,
        source: snap.source || 'CareerHub',
        application_type: app.application_type,
        tags: []
    };
}

function getBaseJobsForActiveView() {
    if (activeJobView === 'saved') {
        return savedJobsDetails.map((s) => findJobById(s.id) || s);
    }
    if (isAuthenticatedUser) {
        if (activeJobView === 'applied') {
            return serverApplications
                .filter((a) => !['Draft', 'In Progress', 'Not Applied', 'Saved', 'Pending', 'External Pending', 'Withdrawn'].includes(a.status))
                .map(mapServerAppToJobCard);
        }
        if (activeJobView !== 'all') {
            if (activeJobView === 'pending' || activeJobView === 'Pending') {
                return serverApplications
                    .filter((a) => a.status === 'Pending' || a.status === 'External Pending')
                    .map(mapServerAppToJobCard);
            }
            if (activeJobView === 'Interview Scheduled' || activeJobView === 'Interview') {
                return serverApplications
                    .filter((a) => a.status === 'Interview Scheduled' || a.status === 'Interview')
                    .map(mapServerAppToJobCard);
            }
            return serverApplications
                .filter((a) => a.status === activeJobView)
                .map(mapServerAppToJobCard);
        }
        return liveJobsCatalog;
    }

    if (activeJobView === 'pending' || activeJobView === 'Pending') {
        return applicationTracking
            .filter((t) => t.status === 'pending' || t.status === 'clicked')
            .map((t) => findJobById(t.jobId) || {
                id: t.jobId,
                title: t.title,
                company: t.company,
                location: t.location || 'India',
                type: 'Full-Time',
                salary: 'Not Disclosed',
                category: 'Technology',
                description: 'External portal opened — record once submitted.',
                applyLink: t.applyLink,
                companyWebsite: t.applyLink,
                logo: t.logo || '',
                postedAt: t.updatedAt || t.clickedAt,
                source: t.source || 'Tracked',
                application_type: 'external',
                tags: []
            });
    }
    if (activeJobView === 'applied') {
        const appliedStages = new Set(['applied', 'interviewing', 'offer', 'rejected']);
        return applicationTracking
            .filter((t) => appliedStages.has(t.status))
            .map((t) => findJobById(t.jobId) || {
                id: t.jobId,
                title: t.title,
                company: t.company,
                location: t.location || 'India',
                type: 'Full-Time',
                salary: 'Not Disclosed',
                category: 'Technology',
                description: 'Application recorded.',
                applyLink: t.applyLink,
                companyWebsite: t.applyLink,
                logo: t.logo || '',
                postedAt: t.updatedAt || t.clickedAt,
                source: t.source || 'Tracked',
                application_type: 'external',
                tags: []
            });
    }
    if (activeJobView !== 'all') return [];
    return liveJobsCatalog;
}

function getSelectedFilters() {
    const q = (document.getElementById('titleSearch')?.value || '').trim();
    const sort = document.getElementById('sortBy')?.value || 'newest';
    return {
        q,
        companies: filterDropdowns.company ? filterDropdowns.company.getValues() : [],
        locations: filterDropdowns.location ? filterDropdowns.location.getValues() : [],
        roles: filterDropdowns.role ? filterDropdowns.role.getValues() : [],
        experience: filterDropdowns.experience ? filterDropdowns.experience.getValues() : [],
        employmentTypes: filterDropdowns.employment ? filterDropdowns.employment.getValues() : [],
        workModes: filterDropdowns.workmode ? filterDropdowns.workmode.getValues() : [],
        salary: filterDropdowns.salary ? (filterDropdowns.salary.getValues()[0] || '') : '',
        postedWithin: filterDropdowns.posted ? (filterDropdowns.posted.getValues()[0] || '') : '',
        education: filterDropdowns.education ? filterDropdowns.education.getValues() : [],
        category: activeCategory || '',
        sort
    };
}

function hasAnyActiveServerFilter(filters) {
    return Boolean(
        filters.q ||
        filters.companies.length ||
        filters.locations.length ||
        filters.roles.length ||
        filters.experience.length ||
        filters.employmentTypes.length ||
        filters.workModes.length ||
        filters.salary ||
        filters.postedWithin ||
        filters.education.length ||
        filters.category ||
        (filters.sort && filters.sort !== 'newest')
    );
}

function buildJobQueryParams(filters, forceRefresh = false) {
    const params = new URLSearchParams();
    if (forceRefresh) params.set('refresh', 'true');
    if (filters.q) params.set('q', filters.q);
    if (filters.companies.length) params.set('companies', filters.companies.join(','));
    if (filters.locations.length) params.set('locations', filters.locations.join(','));
    if (filters.roles.length) params.set('roles', filters.roles.join(','));
    if (filters.experience.length) params.set('experience', filters.experience.join(','));
    if (filters.employmentTypes.length) params.set('employmentTypes', filters.employmentTypes.join(','));
    if (filters.workModes.length) params.set('workModes', filters.workModes.join(','));
    if (filters.salary) params.set('salary', filters.salary);
    if (filters.postedWithin) params.set('postedWithin', filters.postedWithin);
    if (filters.education.length) params.set('education', filters.education.join(','));
    if (filters.category) params.set('categories', filters.category);
    if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort);
    return params;
}

function syncUrlWithFilters(filters) {
    try {
        const params = buildJobQueryParams(filters, false);
        const nextQuery = params.toString();
        const nextUrl = nextQuery ? `${window.location.pathname}?${nextQuery}` : window.location.pathname;
        window.history.replaceState(null, '', nextUrl);
    } catch {
        // Ignore history API errors
    }
}

function restoreFiltersFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const csv = (key) => (params.get(key) || '').split(',').map((s) => s.trim()).filter(Boolean);

    const q = params.get('q') || '';
    const titleInput = document.getElementById('titleSearch');
    if (titleInput && q) titleInput.value = q;

    const sort = params.get('sort') || 'newest';
    const sortEl = document.getElementById('sortBy');
    if (sortEl) sortEl.value = sort;

    activeCategory = (params.get('categories') || '').split(',')[0] || '';

    if (filterDropdowns.company) filterDropdowns.company.setSelectedValues(csv('companies'), false);
    if (filterDropdowns.location) filterDropdowns.location.setSelectedValues(csv('locations'), false);
    if (filterDropdowns.role) filterDropdowns.role.setSelectedValues(csv('roles'), false);
    if (filterDropdowns.experience) filterDropdowns.experience.setSelectedValues(csv('experience'), false);
    if (filterDropdowns.employment) filterDropdowns.employment.setSelectedValues(csv('employmentTypes'), false);
    if (filterDropdowns.workmode) filterDropdowns.workmode.setSelectedValues(csv('workModes'), false);
    if (filterDropdowns.salary && params.get('salary')) filterDropdowns.salary.setSelectedValues([params.get('salary')], false);
    if (filterDropdowns.posted && params.get('postedWithin')) filterDropdowns.posted.setSelectedValues([params.get('postedWithin')], false);
    if (filterDropdowns.education) filterDropdowns.education.setSelectedValues(csv('education'), false);
}

function renderActiveFilterChips(filters) {
    const host = document.getElementById('activeFilterChips');
    if (!host) return;
    host.replaceChildren();

    const chips = [];
    if (filters.q) {
        chips.push({ label: `Keyword: ${filters.q}`, onRemove: () => {
            const el = document.getElementById('titleSearch');
            if (el) el.value = '';
            searchJobs();
        }});
    }
    if (filters.category) {
        chips.push({ label: `Category: ${filters.category}`, onRemove: () => filterByCategory('') });
    }
    const addDropdownChips = (key, prefix, values) => {
        values.forEach((val) => {
            chips.push({
                label: `${prefix}: ${val}`,
                onRemove: () => filterDropdowns[key]?.removeValue(val, true)
            });
        });
    };
    addDropdownChips('company', 'Company', filters.companies);
    addDropdownChips('location', 'Location', filters.locations);
    addDropdownChips('role', 'Role', filters.roles);
    addDropdownChips('experience', 'Exp', filters.experience);
    addDropdownChips('employment', 'Type', filters.employmentTypes);
    addDropdownChips('workmode', 'Mode', filters.workModes);
    if (filters.salary) addDropdownChips('salary', 'Salary', [filters.salary]);
    if (filters.postedWithin) addDropdownChips('posted', 'Posted', [filters.postedWithin]);
    addDropdownChips('education', 'Edu', filters.education);

    if (!chips.length) {
        host.classList.add('hidden');
        return;
    }

    host.classList.remove('hidden');
    chips.forEach((item) => {
        const pill = document.createElement('span');
        pill.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold';
        pill.textContent = item.label;
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'hover:text-red-600 font-bold leading-none ml-0.5';
        closeBtn.setAttribute('aria-label', `Remove ${item.label}`);
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', item.onRemove);
        pill.appendChild(closeBtn);
        host.appendChild(pill);
    });

    const clearAllBtn = document.createElement('button');
    clearAllBtn.type = 'button';
    clearAllBtn.className = 'text-xs font-semibold text-red-600 hover:text-red-700 underline ml-1';
    clearAllBtn.textContent = 'Clear All';
    clearAllBtn.addEventListener('click', resetFilters);
    host.appendChild(clearAllBtn);
}

function getActiveViewTitle() {
    if (activeCategory) return `${activeCategory} • Live Jobs`;
    if (activeJobView === 'saved') return 'Saved Jobs';
    if (activeJobView === 'pending') return 'Pending Confirmation';
    if (activeJobView === 'applied') return 'Applied Jobs';
    return 'Live Job Feed';
}

function applyClientSideViewFilters() {
    const filters = getSelectedFilters();
    const sourceList = getBaseJobsForActiveView();
    const qLower = filters.q.toLowerCase();

    let filtered = sourceList.filter((job) => {
        const titleMatch = !qLower ||
            (job.title || '').toLowerCase().includes(qLower) ||
            (job.company || '').toLowerCase().includes(qLower) ||
            (job.tags || []).some((t) => String(t).toLowerCase().includes(qLower));
        const companyMatch = !filters.companies.length || filters.companies.some((c) => (job.company || '').toLowerCase().includes(c.toLowerCase()));
        const locationMatch = !filters.locations.length || filters.locations.some((loc) => (job.location || '').toLowerCase().includes(loc.toLowerCase()));
        const roleMatch = !filters.roles.length || filters.roles.some((r) => (job.title || '').toLowerCase().includes(r.toLowerCase()));
        const typeMatch = !filters.employmentTypes.length || filters.employmentTypes.some((t) => (job.type || '').toLowerCase().includes(t.toLowerCase()));
        const catMatch = !filters.category || job.category === filters.category;
        return titleMatch && companyMatch && locationMatch && roleMatch && typeMatch && catMatch;
    });

    if (filters.sort === 'newest') {
        filtered = [...filtered].sort((a, b) => new Date(b.postedAt || 0) - new Date(a.postedAt || 0));
    } else if (filters.sort === 'match') {
        filtered = [...filtered].sort((a, b) => getSkillMatch(b).score - getSkillMatch(a).score);
    } else if (filters.sort === 'company') {
        filtered = [...filtered].sort((a, b) => (a.company || '').localeCompare(b.company || ''));
    }

    currentFilteredJobs = filtered;
    displayJobs(filtered, getActiveViewTitle());
}

function applyFiltersAndRender() {
    const filters = getSelectedFilters();
    renderActiveFilterChips(filters);
    syncUrlWithFilters(filters);

    if (activeJobView === 'all') {
        fetchLiveJobsFromServer(false, filters);
        return;
    }

    applyClientSideViewFilters();
}

function searchJobs() {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        visibleCount = PAGE_SIZE;
        applyFiltersAndRender();
    }, 220);
}

async function triggerImmediateSearch() {
    clearTimeout(searchTimeout);
    visibleCount = PAGE_SIZE;
    const btn = document.getElementById('searchJobsBtn');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> <span>Searching...</span>';
    }
    try {
        applyFiltersAndRender();
        await fetchLiveJobsFromServer(true);
        document.getElementById('jobsTitle')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-search" aria-hidden="true"></i> <span>Search Jobs</span>';
        }
    }
}

function updateCategoryButtonsUI() {
    const counts = {};
    liveJobsCatalog.forEach((j) => {
        const cat = j.category || 'Technology';
        counts[cat] = (counts[cat] || 0) + 1;
    });
    document.querySelectorAll('[data-cat-count]').forEach((el) => {
        const cat = el.getAttribute('data-cat-count');
        el.textContent = counts[cat] || 0;
    });
    document.querySelectorAll('#categoryList [data-category]').forEach((btn) => {
        const cat = btn.getAttribute('data-category');
        const isActive = activeCategory === cat;
        btn.classList.toggle('bg-blue-50', isActive);
        btn.classList.toggle('text-blue-700', isActive);
        btn.classList.toggle('ring-1', isActive);
        btn.classList.toggle('ring-blue-300', isActive);
    });
}

function filterByCategory(category) {
    activeCategory = !category || activeCategory === category ? '' : category;
    visibleCount = PAGE_SIZE;
    updateCategoryButtonsUI();
    applyFiltersAndRender();
}

function resetFilters() {
    activeCategory = '';
    visibleCount = PAGE_SIZE;
    const titleEl = document.getElementById('titleSearch');
    if (titleEl) titleEl.value = '';
    Object.values(filterDropdowns).forEach((dd) => dd?.clearAll(false));
    const sortEl = document.getElementById('sortBy');
    if (sortEl) sortEl.value = 'newest';
    updateCategoryButtonsUI();
    setActiveJobView('all');
    showNotification('Filters reset.', 'info');
}

function loadMoreJobs() {
    visibleCount += PAGE_SIZE;
    displayJobs(currentFilteredJobs, document.getElementById('jobsTitle')?.textContent || 'Live Job Feed');
}

// ====== RENDERING ======
function displayJobs(jobs, title = 'Live Job Feed') {
    const jobsList = document.getElementById('jobsList');
    const noResults = document.getElementById('noResults');
    const errorEl = document.getElementById('jobsError');
    const jobsTitle = document.getElementById('jobsTitle');
    const jobsCount = document.getElementById('jobsCount');
    const loadMoreContainer = document.getElementById('loadMoreContainer');
    const loadMoreBtn = document.getElementById('loadMoreBtn');

    if (errorEl) errorEl.classList.add('hidden');
    if (jobsTitle) jobsTitle.textContent = title;
    if (jobsCount) jobsCount.textContent = jobs.length;

    if (jobs.length === 0) {
        if (jobsList) jobsList.innerHTML = '';
        if (noResults) {
            noResults.classList.remove('hidden');
            const selectedCompanies = filterDropdowns.company ? filterDropdowns.company.getValues() : [];
            const noResultsTitle = document.getElementById('noResultsTitle');
            const noResultsText = document.getElementById('noResultsText');
            if (selectedCompanies.length > 0) {
                if (noResultsTitle) noResultsTitle.textContent = 'No active jobs currently available for this company. Try again later.';
                if (noResultsText) noResultsText.textContent = `Checked live job feeds and career boards for ${selectedCompanies.join(', ')}. Try another company or clear filters.`;
            } else {
                if (noResultsTitle) noResultsTitle.textContent = 'No matching jobs found';
                if (noResultsText) noResultsText.textContent = 'Try adjusting your search keywords, company, or filters to see more results.';
            }
        }
        if (loadMoreContainer) loadMoreContainer.classList.add('hidden');
        updateUI();
        return;
    }

    if (noResults) noResults.classList.add('hidden');
    const slice = jobs.slice(0, visibleCount);

    jobsList.innerHTML = slice.map((job) => {
        const isSaved = savedJobs.some((id) => String(id) === String(job.id));
        const serverApp = isAuthenticatedUser ? findServerApplicationForJob(job.id) : null;
        const appEntry = getApplicationEntry(job.id);
        const appStatus = serverApp ? serverApp.status : getApplicationStatus(job.id);
        const isInternal = job.application_type === 'internal';
        const isPending = appStatus === 'Pending' || appStatus === 'External Pending' || appStatus === 'pending' || appStatus === 'clicked';
        const isDraft = appStatus === 'Draft' || appStatus === 'In Progress';
        const isWithdrawn = appStatus === 'Withdrawn' || appStatus === 'Not Applied';
        const isActiveSubmitted = Boolean(appStatus) && !isPending && !isDraft && !isWithdrawn;
        const hasApply = isInternal || (typeof job.applyLink === 'string' && job.applyLink.startsWith('https://'));
        const matchInfo = getSkillMatch(job);
        const tagsHtml = (job.tags || []).slice(0, 4).map((tag) =>
            `<span class="px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">${safeEscapeHtml(tag)}</span>`
        ).join('');

        let statusBadgeHtml = '';
        if (serverApp) {
            const confirmTag = serverApp.submission_confirmation_type === 'User Confirmed' ? ' (User Confirmed)' : '';
            const label = `${serverApp.status}${confirmTag}`;
            const badgeColor = serverApp.status === 'Selected'
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : serverApp.status === 'Rejected' || serverApp.status === 'Withdrawn'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : isPending || isDraft
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200';
            statusBadgeHtml = `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeColor}">${safeEscapeHtml(label)}</span>`;
        } else if (isPending) {
            statusBadgeHtml = '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">External Pending</span>';
        }

        let actionButtonsHtml = '';
        if (serverApp && isActiveSubmitted) {
            const canWithdraw = !['Withdrawn', 'Selected', 'Rejected', 'Closed'].includes(serverApp.status);
            actionButtonsHtml = `
                <a href="application.html?id=${encodeURIComponent(serverApp.id)}" class="flex-1 py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg transition text-xs sm:text-sm flex items-center justify-center gap-2">
                    <i class="fas fa-stream" aria-hidden="true"></i> Track Application (${safeEscapeHtml(serverApp.id)})
                </a>
                ${canWithdraw ? `<button type="button" onclick='withdrawJobApplication(${JSON.stringify(serverApp.id)})' class="px-3.5 py-2 border border-rose-300 text-rose-600 font-semibold rounded-lg hover:bg-rose-50 transition text-xs sm:text-sm">Withdraw</button>` : ''}
            `;
        } else if (isDraft) {
            actionButtonsHtml = `
                <button type="button" onclick='applyToJob(${JSON.stringify(job.id)})' class="flex-1 py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg transition text-xs sm:text-sm flex items-center justify-center gap-2">
                    <i class="fas fa-edit" aria-hidden="true"></i> Resume Draft
                </button>
            `;
        } else if (isPending) {
            actionButtonsHtml = `
                <button type="button" onclick='confirmJobApplied(${JSON.stringify(job.id)})' class="flex-1 py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg transition text-xs sm:text-sm flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
                    <i class="fas fa-check" aria-hidden="true"></i> Record as Applied
                </button>
                <button type="button" onclick='applyToJob(${JSON.stringify(job.id)})' class="px-3.5 py-2 border border-blue-600 text-blue-600 font-semibold rounded-lg hover:bg-blue-50 transition text-xs sm:text-sm">
                    Re-open Portal
                </button>
                ${serverApp ? `<button type="button" onclick='withdrawJobApplication(${JSON.stringify(serverApp.id)})' aria-label="Withdraw pending application" class="px-3 py-2 border border-slate-300 text-slate-500 hover:text-red-600 font-semibold rounded-lg hover:bg-slate-50 transition text-xs">✕</button>` : `<button type="button" onclick='clearJobPending(${JSON.stringify(job.id)})' aria-label="Cancel pending application" class="px-3 py-2 border border-slate-300 text-slate-500 hover:text-red-600 font-semibold rounded-lg hover:bg-slate-50 transition text-xs">✕</button>`}
            `;
        } else if (!isAuthenticatedUser && appStatus === 'applied') {
            actionButtonsHtml = `
                <span class="px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 font-semibold text-xs sm:text-sm">Application Recorded ✓</span>
            `;
        } else if (isInternal || job.application_method === 'careerhub_direct' || job.application_method === 'ats_direct') {
            actionButtonsHtml = `
                <button type="button" onclick='applyToJob(${JSON.stringify(job.id)})' class="flex-1 py-2 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-lg transition text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm">
                    <i class="fas fa-paper-plane" aria-hidden="true"></i> Apply Now – Internal Application
                </button>
            `;
        } else if (job.application_method === 'verified_ats' || (job.application_method === 'official_website' && hasApply)) {
            actionButtonsHtml = `
                <button type="button" onclick='applyToJob(${JSON.stringify(job.id)})' class="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition text-xs sm:text-sm flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                    <i class="fas fa-external-link-alt" aria-hidden="true"></i> Apply on Verified Company Website
                </button>
            `;
        } else if (job.application_method === 'pending_review') {
            actionButtonsHtml = `
                <button type="button" disabled class="flex-1 py-2 px-4 bg-amber-100 text-amber-800 border border-amber-300 font-semibold rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed">
                    <i class="fas fa-clock" aria-hidden="true"></i> Verification Pending
                </button>
            `;
        } else {
            const unavailReason = job.verification_reason || 'Application currently unavailable — employer verification needed.';
            actionButtonsHtml = `
                <button type="button" disabled title="${safeEscapeHtml(unavailReason)}" class="flex-1 py-2 px-4 bg-slate-200 text-slate-600 font-semibold rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed">
                    <i class="fas fa-shield-alt" aria-hidden="true"></i> Application Unavailable
                </button>
                <button type="button" onclick='requestJobVerification(${JSON.stringify(job.id)}, ${JSON.stringify(job.company || '')}, ${JSON.stringify(job.source || '')})' class="px-3 py-2 border border-amber-400 text-amber-700 hover:bg-amber-50 font-semibold rounded-lg text-xs transition shrink-0">
                    Request Verification
                </button>
            `;
        }

        const verificationBadgeHtml = (() => {
            const m = job.application_method;
            if (m === 'careerhub_direct' || isInternal) {
                return '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200"><i class="fas fa-check-circle mr-1" aria-hidden="true"></i>CareerHub Direct</span>';
            }
            if (m === 'ats_direct' || m === 'verified_ats') {
                const prov = job.ats_provider ? ` (${safeEscapeHtml(job.ats_provider)})` : '';
                return `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fas fa-check-circle mr-1" aria-hidden="true"></i>Verified ATS${prov}</span>`;
            }
            if (m === 'official_website') {
                return '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fas fa-check-circle mr-1" aria-hidden="true"></i>Official Employer Site</span>';
            }
            if (m === 'closed') {
                return '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">Closed / Expired</span>';
            }
            return '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200" title="External aggregator listing without verified employer URL">Unverified Destination</span>';
        })();

        return `
            <article class="bg-white rounded-xl p-5 shadow-sm hover:shadow-lg border border-slate-200 hover:border-blue-300 transition-all duration-200">
                <div class="flex items-start justify-between gap-4 mb-3">
                    <div class="flex items-center gap-3.5 min-w-0">
                        ${renderLogoHtml(job)}
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2 mb-0.5">
                                <h3 class="text-base sm:text-lg font-bold text-slate-900 truncate">${safeEscapeHtml(job.title)}</h3>
                                ${verificationBadgeHtml}
                                <span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                                    ${safeEscapeHtml(job.source || (isInternal ? 'CareerHub' : 'Feed'))}
                                </span>
                                ${matchInfo.score > 0 ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">${matchInfo.score}% Skill Match</span>` : ''}
                                ${statusBadgeHtml}
                            </div>
                            <p class="text-sm font-semibold text-blue-600 flex items-center gap-1.5">
                                <i class="fas fa-building text-xs" aria-hidden="true"></i>
                                ${safeEscapeHtml(job.company)}
                            </p>
                        </div>
                    </div>

                    <button type="button" onclick='toggleSaveJob(${JSON.stringify(job.id)})' aria-label="${isSaved ? 'Remove from saved jobs' : 'Save job'}" aria-pressed="${isSaved}" class="p-2 text-lg rounded-lg ${isSaved ? 'text-rose-500' : 'text-slate-400'} hover:text-rose-500 hover:bg-slate-50 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                        <i class="fas fa-heart" aria-hidden="true"></i>
                    </button>
                </div>

                <p class="text-sm text-slate-600 mb-3 line-clamp-2">${safeEscapeHtml(job.description)}</p>
                ${appEntry && appEntry.note ? `<p class="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 mb-3"><i class="fas fa-sticky-note mr-1.5" aria-hidden="true"></i>Note: ${safeEscapeHtml(appEntry.note)}</p>` : ''}

                <div class="flex flex-wrap items-center gap-2 mb-3 text-xs text-slate-600">
                    <span class="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold">
                        <i class="fas fa-map-marker-alt mr-1" aria-hidden="true"></i>${safeEscapeHtml(job.location)}
                    </span>
                    <span class="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 font-semibold">
                        <i class="fas fa-briefcase mr-1" aria-hidden="true"></i>${safeEscapeHtml(job.type)}
                    </span>
                    <span class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold">
                        <i class="fas fa-coins mr-1" aria-hidden="true"></i>${safeEscapeHtml(job.salary || 'Not Disclosed')}
                    </span>
                    <span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                        <i class="fas fa-clock mr-1" aria-hidden="true"></i>${safeEscapeHtml(formatRelativeTime(job.postedAt))}
                    </span>
                </div>

                ${tagsHtml ? `<div class="flex flex-wrap gap-1.5 mb-4">${tagsHtml}</div>` : ''}

                <div class="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100">
                    <button type="button" onclick='openJobDetailModal(${JSON.stringify(job.id)})' class="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 transition text-xs sm:text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                        <i class="fas fa-eye mr-1.5" aria-hidden="true"></i>View Details
                    </button>
                    ${actionButtonsHtml}
                </div>
            </article>
        `;
    }).join('');

    if (loadMoreContainer && loadMoreBtn) {
        if (jobs.length > visibleCount) {
            loadMoreContainer.classList.remove('hidden');
            loadMoreBtn.textContent = `Load More (${jobs.length - visibleCount} remaining)`;
        } else {
            loadMoreContainer.classList.add('hidden');
        }
    }

    updateUI();
}

function updateUI() {
    const counts = isAuthenticatedUser && serverCounts
        ? serverCounts
        : {
            saved: savedJobs.length,
            draft: 0,
            pending: applicationTracking.filter((t) => t.status === 'pending' || t.status === 'clicked').length,
            applied: applicationTracking.filter((t) => ['applied', 'interviewing', 'offer', 'rejected'].includes(t.status)).length,
            underReview: 0,
            shortlisted: 0,
            interviewScheduled: 0,
            assessment: 0,
            selected: 0,
            rejected: 0,
            withdrawn: 0
        };

    const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(val ?? 0);
    };
    setText('savedCount', counts.saved);
    setText('pendingCount', counts.pending);
    setText('appliedCount', counts.applied);
    setText('tabAllCount', liveJobsCatalog.length);
    setText('tabSavedCount', counts.saved);
    setText('tabDraftCount', counts.draft);
    setText('tabPendingCount', counts.pending);
    setText('tabAppliedCount', counts.applied);
    setText('tabUnderReviewCount', counts.underReview);
    setText('tabShortlistedCount', counts.shortlisted);
    setText('tabInterviewCount', counts.interviewScheduled);
    setText('tabAssessmentCount', counts.assessment);
    setText('tabSelectedCount', counts.selected);
    setText('tabRejectedCount', counts.rejected);
    setText('tabWithdrawnCount', counts.withdrawn);
    updateCategoryButtonsUI();
}

// ====== SAAS JOB DETAIL MODAL ======
function openJobDetailModal(jobId) {
    const job = findJobById(jobId);
    const modal = document.getElementById('jobDetailModal');
    if (!job || !modal) return;

    document.getElementById('modalJobTitle').textContent = job.title || 'Position';
    document.getElementById('modalJobCompany').textContent = job.company || 'Company';
    document.getElementById('modalJobSource').textContent = `Live • ${job.source || 'Feed'} • ${formatRelativeTime(job.postedAt)}`;
    document.getElementById('modalJobDescription').textContent = job.fullDescription || job.description || 'No description provided.';

    const metaEl = document.getElementById('modalJobMeta');
    metaEl.replaceChildren();
    [job.location, job.type, job.salary || 'Not Disclosed', job.category].filter(Boolean).forEach((item) => {
        const badge = document.createElement('span');
        badge.className = 'px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200';
        badge.textContent = item;
        metaEl.appendChild(badge);
    });

    const tagsEl = document.getElementById('modalJobTags');
    tagsEl.replaceChildren();
    (job.tags || []).forEach((tag) => {
        const chip = document.createElement('span');
        chip.className = 'px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-medium';
        chip.textContent = `#${tag}`;
        tagsEl.appendChild(chip);
    });

    // Populate Profile Skill Fit & 1-Click Outreach Pitch
    const matchInfo = getSkillMatch(job);
    const matchBadge = document.getElementById('modalMatchBadge');
    const fitDetails = document.getElementById('modalSkillFitDetails');
    if (matchBadge) {
        matchBadge.textContent = `${matchInfo.score}% Match`;
    }
    if (fitDetails) {
        fitDetails.replaceChildren();
        const matchedLine = document.createElement('p');
        matchedLine.textContent = matchInfo.matched.length
            ? `Matched from your profile: ${matchInfo.matched.join(', ')}`
            : `Your profile skills (${getUserSkillsList().join(', ')}) did not directly match keywords here — add relevant skills in Account Centre.`;
        fitDetails.appendChild(matchedLine);

        if (matchInfo.missing.length) {
            const missingLine = document.createElement('p');
            missingLine.className = 'font-semibold text-blue-700';
            missingLine.textContent = `Keywords mentioned in role: ${matchInfo.missing.join(', ')}`;
            fitDetails.appendChild(missingLine);
        }
    }

    const copyBtn = document.getElementById('modalCopyPitchBtn');
    if (copyBtn) {
        copyBtn.onclick = async () => {
            const user = typeof getUserProfile === 'function' ? getUserProfile() : null;
            const senderName = (user && user.name) || (localStorage.getItem('userName') || 'Candidate');
            const skillsText = matchInfo.matched.length ? matchInfo.matched.join(', ') : getUserSkillsList().slice(0, 3).join(', ');
            const pitch = `Hi Hiring Team at ${job.company},\n\nI am ${senderName} and I'm very interested in the ${job.title} role (${job.location}). With hands-on experience in ${skillsText}, I would love to contribute to ${job.company}.\n\nLooking forward to connecting!`;
            try {
                await navigator.clipboard.writeText(pitch);
                showNotification('Tailored outreach pitch copied to clipboard!', 'success');
            } catch {
                showNotification('Could not access clipboard.', 'error');
            }
        };
    }

    const applyLink = document.getElementById('modalApplyLink');
    if (applyLink) {
        const safeHref = typeof job.applyLink === 'string' && job.applyLink.startsWith('https://') ? job.applyLink : '#';
        applyLink.href = safeHref;
        applyLink.onclick = () => {
            if (getApplicationStatus(job.id) !== 'applied') {
                trackJobApplication(job, 'pending');
                updateUI();
                applyFiltersAndRender();
            }
        };
    }

    modal.classList.remove('hidden');
}

function closeJobDetailModal() {
    const modal = document.getElementById('jobDetailModal');
    if (modal) modal.classList.add('hidden');
}

// ====== SAVED SEARCH ALERTS & CSV EXPORT ======
function renderSavedAlerts() {
    const bar = document.getElementById('savedAlertsBar');
    if (!bar) return;
    if (savedAlerts.length === 0) {
        bar.classList.add('hidden');
        bar.replaceChildren();
        return;
    }

    bar.classList.remove('hidden');
    bar.replaceChildren();

    const label = document.createElement('span');
    label.className = 'font-semibold text-slate-600';
    label.textContent = 'Saved Alerts:';
    bar.appendChild(label);

    savedAlerts.forEach((alertItem) => {
        const chip = document.createElement('div');
        chip.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200';

        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'font-semibold hover:underline';
        applyBtn.textContent = alertItem.label;
        applyBtn.addEventListener('click', () => applySearchAlert(alertItem.id));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.setAttribute('aria-label', `Delete alert ${alertItem.label}`);
        delBtn.className = 'text-amber-700 hover:text-red-600 font-bold ml-1';
        delBtn.textContent = '×';
        delBtn.addEventListener('click', () => deleteSearchAlert(alertItem.id));

        chip.appendChild(applyBtn);
        chip.appendChild(delBtn);
        bar.appendChild(chip);
    });
}

function saveCurrentSearchAlert() {
    const filters = getSelectedFilters();
    const parts = [
        filters.q,
        ...filters.companies,
        ...filters.locations,
        ...filters.roles,
        ...filters.experience,
        ...filters.employmentTypes,
        filters.category
    ].filter(Boolean);
    if (parts.length === 0) {
        showNotification('Enter a keyword, company, location, or filter before saving an alert.', 'info');
        return;
    }

    savedAlerts.unshift({
        id: Date.now(),
        label: parts.slice(0, 4).join(' • '),
        title: filters.q,
        companies: filters.companies,
        locations: filters.locations,
        roles: filters.roles,
        experience: filters.experience,
        employmentTypes: filters.employmentTypes,
        category: filters.category
    });
    savedAlerts = savedAlerts.slice(0, 6);
    safeWriteJson('careerhubJobAlerts', savedAlerts);
    renderSavedAlerts();
    showNotification('Search alert saved!', 'success');
}

function applySearchAlert(alertId) {
    const item = savedAlerts.find((a) => a.id === alertId);
    if (!item) return;
    if (document.getElementById('titleSearch')) document.getElementById('titleSearch').value = item.title || '';
    if (filterDropdowns.company) filterDropdowns.company.setSelectedValues(item.companies || [], false);
    if (filterDropdowns.location) filterDropdowns.location.setSelectedValues(item.locations || (item.location ? [item.location] : []), false);
    if (filterDropdowns.role) filterDropdowns.role.setSelectedValues(item.roles || [], false);
    if (filterDropdowns.experience) filterDropdowns.experience.setSelectedValues(item.experience || [], false);
    if (filterDropdowns.employment) filterDropdowns.employment.setSelectedValues(item.employmentTypes || (item.jobType ? [item.jobType] : []), false);
    activeCategory = item.category || '';
    updateCategoryButtonsUI();
    applyFiltersAndRender();
}

function deleteSearchAlert(alertId) {
    savedAlerts = savedAlerts.filter((a) => a.id !== alertId);
    safeWriteJson('careerhubJobAlerts', savedAlerts);
    renderSavedAlerts();
}

function exportFilteredJobs() {
    const list = currentFilteredJobs.length ? currentFilteredJobs : liveJobsCatalog;
    if (!list.length) {
        showNotification('No jobs available to export.', 'info');
        return;
    }
    const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
        ['Title', 'Company', 'Location', 'Type', 'Salary', 'Source', 'Posted', 'Apply URL'].join(','),
        ...list.map((j) =>
            [j.title, j.company, j.location, j.type, j.salary, j.source, j.postedAt, j.applyLink].map(escapeCsv).join(',')
        )
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'careerhub-live-jobs.csv';
    a.click();
    URL.revokeObjectURL(url);
    showNotification(`Exported ${list.length} jobs to CSV.`, 'success');
}

// ====== DATALISTS, SUGGESTIONS & GEOLOCATION ======
function populateDatalists() {
    const titleList = document.getElementById('jobTitleOptions');
    if (titleList) {
        const titles = [...new Set(liveJobsCatalog.map((j) => j.title))].slice(0, 40);
        titleList.replaceChildren();
        titles.forEach((t) => {
            const opt = document.createElement('option');
            opt.value = t;
            titleList.appendChild(opt);
        });
    }
}

function updateSearchSuggestions() {
    const host = document.getElementById('searchSuggestions');
    if (!host) return;
    host.replaceChildren();
    ['React', 'Python', 'DevOps', 'Remote', 'Designer', 'AI'].forEach((kw) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-semibold transition border border-slate-200';
        btn.textContent = kw;
        btn.addEventListener('click', () => {
            const titleInput = document.getElementById('titleSearch');
            if (titleInput) titleInput.value = kw;
            searchJobs();
        });
        host.appendChild(btn);
    });
}

function detectUserLocation() {
    if (!navigator.geolocation) {
        showNotification('Geolocation is not supported by your browser.', 'error');
        return;
    }
    navigator.geolocation.getCurrentPosition(
        async (pos) => {
            try {
                const { latitude, longitude } = pos.coords;
                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`);
                const data = await res.json();
                const addr = data.address || {};
                const city = addr.city || addr.town || addr.village || addr.state || '';
                if (city && filterDropdowns.location) {
                    const current = filterDropdowns.location.getValues();
                    if (!current.includes(city)) {
                        filterDropdowns.location.setSelectedValues([...current, city], true);
                    }
                    try { localStorage.setItem('userLocation', city); } catch {}
                    showNotification(`Added location: ${city}`, 'success');
                }
            } catch {
                showNotification('Could not resolve your city name.', 'info');
            }
        },
        () => showNotification('Location permission denied.', 'info')
    );
}

// ====== NOTIFICATIONS ======
function showNotification(message, type = 'info', duration = 3500) {
    const toast = document.createElement('div');
    const bgMap = {
        success: 'bg-emerald-600',
        error: 'bg-red-600',
        info: 'bg-blue-600'
    };
    toast.className = `fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl text-white text-sm font-semibold shadow-xl ${bgMap[type] || bgMap.info} transition-opacity duration-300`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

function initFilterDropdowns() {
    if (typeof SearchableDropdown !== 'function') return;

    const triggerFilter = () => {
        visibleCount = PAGE_SIZE;
        applyFiltersAndRender();
    };

    filterDropdowns.company = new SearchableDropdown({
        host: document.getElementById('dd-company'),
        id: 'company',
        label: 'Company',
        placeholder: 'All Companies',
        searchPlaceholder: 'Search any company (e.g. Google, TCS, Razorpay)...',
        multi: true,
        allowCustom: true,
        allOptionLabel: 'All Companies',
        recentKey: 'careerhubRecentCompanies',
        asyncFetcher: async (query, signal) => {
            const res = await fetch(`/api/companies?q=${encodeURIComponent(query || '')}`, {
                headers: { Accept: 'application/json' },
                signal
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        },
        onChange: triggerFilter
    });

    filterDropdowns.location = new SearchableDropdown({
        host: document.getElementById('dd-location'),
        id: 'location',
        label: 'Location',
        placeholder: 'All Locations',
        searchPlaceholder: 'Search city or Remote India...',
        multi: true,
        allowCustom: true,
        allOptionLabel: 'All Locations',
        recentKey: 'careerhubRecentLocations',
        options: STATIC_FILTER_OPTIONS.location,
        onChange: triggerFilter
    });

    filterDropdowns.role = new SearchableDropdown({
        host: document.getElementById('dd-role'),
        id: 'role',
        label: 'Job Role',
        placeholder: 'All Roles',
        searchPlaceholder: 'Search or enter custom role...',
        multi: true,
        allowCustom: true,
        allOptionLabel: 'All Roles',
        recentKey: 'careerhubRecentRoles',
        options: STATIC_FILTER_OPTIONS.role,
        onChange: triggerFilter
    });

    filterDropdowns.experience = new SearchableDropdown({
        host: document.getElementById('dd-experience'),
        id: 'experience',
        label: 'Experience',
        placeholder: 'Any Experience',
        searchPlaceholder: 'Filter experience level...',
        multi: true,
        allowCustom: false,
        allOptionLabel: 'Any Experience',
        options: STATIC_FILTER_OPTIONS.experience,
        onChange: triggerFilter
    });

    filterDropdowns.employment = new SearchableDropdown({
        host: document.getElementById('dd-employment'),
        id: 'employment',
        label: 'Employment Type',
        placeholder: 'All Types',
        searchPlaceholder: 'Filter job type...',
        multi: true,
        allowCustom: false,
        allOptionLabel: 'All Types',
        options: STATIC_FILTER_OPTIONS.employment,
        onChange: triggerFilter
    });

    filterDropdowns.workmode = new SearchableDropdown({
        host: document.getElementById('dd-workmode'),
        id: 'workmode',
        label: 'Work Mode',
        placeholder: 'All Work Modes',
        searchPlaceholder: 'Filter work mode...',
        multi: true,
        allowCustom: false,
        allOptionLabel: 'All Work Modes',
        options: STATIC_FILTER_OPTIONS.workmode,
        onChange: triggerFilter
    });

    filterDropdowns.salary = new SearchableDropdown({
        host: document.getElementById('dd-salary'),
        id: 'salary',
        label: 'Salary',
        placeholder: 'Any Salary',
        searchPlaceholder: 'Select or enter custom LPA...',
        multi: false,
        allowCustom: true,
        allOptionLabel: 'Any Salary',
        options: STATIC_FILTER_OPTIONS.salary,
        onChange: triggerFilter
    });

    filterDropdowns.posted = new SearchableDropdown({
        host: document.getElementById('dd-posted'),
        id: 'posted',
        label: 'Job Posted',
        placeholder: 'Any Time',
        searchPlaceholder: 'Filter posted date...',
        multi: false,
        allowCustom: false,
        allOptionLabel: 'Any Time',
        options: STATIC_FILTER_OPTIONS.posted,
        onChange: triggerFilter
    });

    filterDropdowns.education = new SearchableDropdown({
        host: document.getElementById('dd-education'),
        id: 'education',
        label: 'Education',
        placeholder: 'Any Qualification',
        searchPlaceholder: 'Search qualification...',
        multi: true,
        allowCustom: true,
        allOptionLabel: 'Any Qualification',
        options: STATIC_FILTER_OPTIONS.education,
        onChange: triggerFilter
    });
}

// ====== INIT ======
document.addEventListener('DOMContentLoaded', () => {
    initFilterDropdowns();
    restoreFiltersFromUrl();
    renderActiveFilterChips(getSelectedFilters());
    updateSearchSuggestions();
    renderSavedAlerts();
    updateUI();
    syncPlatformStateFromServer();
    fetchLiveJobsFromServer(false);

    if (window.CareerHubPlatform?.subscribe) {
        window.CareerHubPlatform.subscribe((eventName, payload) => {
            if (eventName === 'counts:updated' && payload?.counts) {
                serverCounts = payload.counts;
                if (Array.isArray(payload.applications)) serverApplications = payload.applications;
                updateUI();
            }
            if (eventName === 'application:created' || eventName === 'application:status_changed') {
                syncPlatformStateFromServer();
            }
        });
    }

    document.getElementById('titleSearch')?.addEventListener('input', searchJobs);
    document.getElementById('titleSearch')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            triggerImmediateSearch();
        }
    });
    document.getElementById('searchJobsBtn')?.addEventListener('click', triggerImmediateSearch);
    document.getElementById('sortBy')?.addEventListener('change', searchJobs);
    document.getElementById('loadLiveJobsBtn')?.addEventListener('click', () => fetchLiveJobsFromServer(true));
    document.getElementById('detectLocationBtn')?.addEventListener('click', detectUserLocation);

    const modal = document.getElementById('jobDetailModal');
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeJobDetailModal();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeJobDetailModal();
    });
});
