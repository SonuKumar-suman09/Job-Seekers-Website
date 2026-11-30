// Dashboard Analytics and Statistics

// Safe storage & escaping helpers for Dashboard
function dashSafeReadJson(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return parsed === null ? fallback : parsed;
    } catch {
        return fallback;
    }
}

function dashSafeReadStr(key, fallback = '') {
    try {
        return localStorage.getItem(key) || fallback;
    } catch {
        return fallback;
    }
}

function dashEscape(value) {
    if (typeof escapeHtml === 'function') return escapeHtml(value);
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

class DashboardAnalytics {
    constructor() {
        const apps = dashSafeReadJson('jobApplications', []);
        const saved = dashSafeReadJson('savedJobs', []);
        const savedDetails = dashSafeReadJson('savedJobsDetails', []);
        const applied = dashSafeReadJson('appliedJobs', []);
        const tracking = dashSafeReadJson('applicationTracking', []);
        const viewed = dashSafeReadJson('viewedJobs', []);

        this.applications = Array.isArray(apps) ? apps : [];
        this.savedJobs = Array.isArray(saved) ? saved : [];
        this.savedJobsDetails = Array.isArray(savedDetails) ? savedDetails : [];
        this.appliedJobs = Array.isArray(applied) ? applied : [];
        this.applicationTracking = Array.isArray(tracking) ? tracking : [];
        this.viewedJobs = Array.isArray(viewed) ? viewed : [];
        
        // Job Seeker Profile
        this.seekerProfile = {
            name: dashSafeReadStr('userName', 'Guest User'),
            email: dashSafeReadStr('userEmail', 'Sign in with Google to sync profile'),
            phone: dashSafeReadStr('userPhone', 'Not provided'),
            location: dashSafeReadStr('userLocation', 'Bengaluru, Karnataka'),
            accountType: dashSafeReadStr('userAccountType', 'job-seeker'),
            skills: dashSafeReadJson('userSkills', ['JavaScript', 'React', 'Web Development']),
            experience: dashSafeReadJson('userExperience', [
                { title: 'Junior Web Developer', company: 'TCS', duration: '1-2 Years' },
                { title: 'B.Tech in Computer Science', company: 'University', duration: '2024 Passed Out' }
            ]),
            education: dashSafeReadJson('userEducation', []),
            resume: dashSafeReadStr('userResume', null),
            profilePhoto: dashSafeReadStr('userProfilePhoto', null),
            bio: dashSafeReadStr('userBio', 'Passionate job seeker looking for exciting opportunities'),
            loggedInAt: new Date().toISOString()
        };
    }

    getTotalStats() {
        return {
            totalApplications: this.applications.length + this.appliedJobs.length,
            totalSaved: this.savedJobs.length + this.savedJobsDetails.length,
            totalApplied: this.appliedJobs.length,
            totalViewed: this.viewedJobs.length,
            profileCompletion: this.getProfileCompletion()
        };
    }

    getProfileCompletion() {
        let completion = 0;
        const profile = this.seekerProfile;

        if (profile.name && profile.name !== 'User') completion += 15;
        if (profile.email) completion += 15;
        if (profile.phone) completion += 10;
        if (profile.location) completion += 10;
        if (profile.skills && profile.skills.length > 0) completion += 15;
        if (profile.experience && profile.experience.length > 0) completion += 15;
        if (profile.profilePhoto) completion += 10;

        return Math.min(completion, 100);
    }

    getRecentApplications(limit = 5) {
        const appliedTracking = this.applicationTracking.filter(t => t.status === 'applied');
        if (appliedTracking.length) {
            return appliedTracking.slice(-limit).reverse();
        }
        return this.applications.slice(-limit).reverse();
    }

    getSeekerProfile() {
        return this.seekerProfile;
    }

    updateSeekerProfile(updates) {
        this.seekerProfile = { ...this.seekerProfile, ...updates };
        
        // Save to localStorage
        localStorage.setItem('userName', this.seekerProfile.name);
        localStorage.setItem('userEmail', this.seekerProfile.email);
        localStorage.setItem('userPhone', this.seekerProfile.phone);
        localStorage.setItem('userLocation', this.seekerProfile.location);
        localStorage.setItem('userSkills', JSON.stringify(this.seekerProfile.skills));
        localStorage.setItem('userExperience', JSON.stringify(this.seekerProfile.experience));
        localStorage.setItem('userBio', this.seekerProfile.bio);
        if (updates.profilePhoto !== undefined) {
            localStorage.setItem('userProfilePhoto', this.seekerProfile.profilePhoto || '');
        }
        
        return this.seekerProfile;
    }

    addSkill(skill) {
        if (!this.seekerProfile.skills.includes(skill)) {
            this.seekerProfile.skills.push(skill);
            localStorage.setItem('userSkills', JSON.stringify(this.seekerProfile.skills));
        }
    }

    removeSkill(skill) {
        this.seekerProfile.skills = this.seekerProfile.skills.filter(s => s !== skill);
        localStorage.setItem('userSkills', JSON.stringify(this.seekerProfile.skills));
    }

    addExperience(exp) {
        this.seekerProfile.experience.push(exp);
        localStorage.setItem('userExperience', JSON.stringify(this.seekerProfile.experience));
    }

    getApplicationTrends() {
        const trends = {};
        this.applications.forEach(app => {
            const date = new Date(app.timestamp).toLocaleDateString();
            trends[date] = (trends[date] || 0) + 1;
        });
        return trends;
    }

    getMostActiveCategory() {
        const categories = {};
        // Would need job database for this
        return categories;
    }
}

const analytics = new DashboardAnalytics();

// ====== INTERACTIVE ACCOUNT CENTRE TABS, CHECKLIST & PIPELINE ======

function setAccountTab(tabName) {
    document.querySelectorAll('[data-account-tab]').forEach((btn) => {
        const active = btn.getAttribute('data-account-tab') === tabName;
        btn.setAttribute('aria-selected', String(active));
        btn.className = active
            ? 'flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 text-white shadow-sm transition flex items-center justify-center gap-2'
            : 'flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 transition flex items-center justify-center gap-2';
    });
    document.querySelectorAll('[data-account-panel]').forEach((panel) => {
        panel.classList.toggle('hidden', panel.getAttribute('data-account-panel') !== tabName);
    });
}

function renderCareerChecklist() {
    const host = document.getElementById('careerChecklist');
    if (!host) return;
    const profile = analytics.getSeekerProfile();
    const prefs = dashSafeReadJson('careerhubPreferences', {});
    const isGoogleVerified = typeof isUserLoggedIn === 'function' && isUserLoggedIn();

    const items = [
        {
            done: Boolean(profile.name && profile.name !== 'Guest User'),
            label: 'Set your full name & headline',
            actionLabel: 'Edit',
            onClick: 'editProfile()'
        },
        {
            done: Boolean(profile.phone && profile.phone !== 'Not provided'),
            label: 'Add contact phone number',
            actionLabel: 'Add',
            onClick: 'editProfile()'
        },
        {
            done: Array.isArray(profile.skills) && profile.skills.length >= 3,
            label: 'Add at least 3 skills',
            actionLabel: 'Add Skill',
            onClick: 'setAccountTab("skills"); addSkill();'
        },
        {
            done: Array.isArray(profile.experience) && profile.experience.length >= 1,
            label: 'Add work or education entry',
            actionLabel: 'Add',
            onClick: 'setAccountTab("skills"); addExperience();'
        },
        {
            done: Boolean(prefs.targetRole),
            label: 'Set target role preference',
            actionLabel: 'Set',
            onClick: 'setAccountTab("skills")'
        },
        {
            done: isGoogleVerified,
            label: 'Verify account with Google',
            actionLabel: 'Sign In',
            href: 'login.html?redirect=%2Fdashboard.html'
        }
    ];

    host.innerHTML = items.map((item) => {
        const icon = item.done
            ? '<i class="fas fa-check-circle text-emerald-500" aria-hidden="true"></i>'
            : '<i class="far fa-circle text-slate-400" aria-hidden="true"></i>';
        const actionHtml = item.done
            ? '<span class="text-xs font-semibold text-emerald-600">Done</span>'
            : item.href
                ? `<a href="${item.href}" class="text-xs font-semibold text-blue-600 hover:underline">${item.actionLabel} →</a>`
                : `<button type="button" onclick='${item.onClick}' class="text-xs font-semibold text-blue-600 hover:underline">${item.actionLabel} →</button>`;
        return `
            <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                <span class="flex items-center gap-2 text-xs sm:text-sm ${item.done ? 'text-slate-500 line-through' : 'text-slate-800 font-medium'}">
                    ${icon}
                    <span>${item.label}</span>
                </span>
                ${actionHtml}
            </div>
        `;
    }).join('');
}

function renderPipelineTab() {
    const summaryHost = document.getElementById('pipelineSummaryGrid');
    const listHost = document.getElementById('pipelineAppsList');
    const tracking = dashSafeReadJson('applicationTracking', []);
    const list = Array.isArray(tracking) ? tracking : [];

    if (summaryHost) {
        const counts = {
            pending: list.filter((t) => t.status === 'pending' || t.status === 'clicked').length,
            applied: list.filter((t) => t.status === 'applied').length,
            interviewing: list.filter((t) => t.status === 'interviewing').length,
            offer: list.filter((t) => t.status === 'offer').length
        };
        const cards = [
            { label: 'Pending', count: counts.pending, cls: 'bg-amber-50 border-amber-200 text-amber-700' },
            { label: 'Applied', count: counts.applied, cls: 'bg-blue-50 border-blue-200 text-blue-700' },
            { label: 'Interviewing', count: counts.interviewing, cls: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
            { label: 'Offers', count: counts.offer, cls: 'bg-emerald-50 border-emerald-200 text-emerald-700' }
        ];
        summaryHost.innerHTML = cards.map((c) => `
            <div class="p-3.5 rounded-xl border ${c.cls}">
                <p class="text-xs font-semibold uppercase tracking-wider">${c.label}</p>
                <p class="text-2xl font-bold mt-1">${c.count}</p>
            </div>
        `).join('');
    }

    if (listHost) {
        if (list.length === 0) {
            listHost.innerHTML = '<p class="text-slate-500 text-sm text-center py-6">No tracked applications yet. Explore Live Jobs to start tracking!</p>';
            return;
        }
        listHost.innerHTML = [...list].reverse().map((item) => {
            const st = (item.status || 'pending').toLowerCase();
            return `
                <div class="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div class="min-w-0">
                        <p class="font-bold text-sm text-slate-900 truncate">${dashEscape(item.title || 'Role')}</p>
                        <p class="text-xs text-slate-600">${dashEscape(item.company || 'Company')}${item.note ? ' • ' + dashEscape(item.note) : ''}</p>
                    </div>
                    <select aria-label="Update stage for ${dashEscape(item.title || 'role')}" onchange='updateDashboardStage(${JSON.stringify(item.jobId)}, this.value)' class="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white text-slate-800">
                        <option value="pending" ${st === 'pending' || st === 'clicked' ? 'selected' : ''}>Pending</option>
                        <option value="applied" ${st === 'applied' ? 'selected' : ''}>Applied</option>
                        <option value="interviewing" ${st === 'interviewing' ? 'selected' : ''}>Interviewing</option>
                        <option value="offer" ${st === 'offer' ? 'selected' : ''}>Offer</option>
                        <option value="rejected" ${st === 'rejected' ? 'selected' : ''}>Rejected</option>
                    </select>
                </div>
            `;
        }).join('');
    }
}

function updateDashboardStage(jobId, nextStage) {
    const tracking = dashSafeReadJson('applicationTracking', []);
    if (!Array.isArray(tracking)) return;
    const item = tracking.find((t) => String(t.jobId) === String(jobId));
    if (!item) return;
    item.status = nextStage;
    item.updatedAt = new Date().toISOString();
    try {
        localStorage.setItem('applicationTracking', JSON.stringify(tracking));
    } catch {}
    analytics.applicationTracking = tracking;
    updateDashboard();
    displayRecentApplications();
    renderPipelineTab();
    showNotification(`Updated stage to ${nextStage}.`, 'success');
}

function loadCareerPreferences() {
    const prefs = dashSafeReadJson('careerhubPreferences', {});
    const roleEl = document.getElementById('prefTargetRole');
    const modeEl = document.getElementById('prefWorkMode');
    if (roleEl && prefs.targetRole) roleEl.value = prefs.targetRole;
    if (modeEl && prefs.workMode) modeEl.value = prefs.workMode;
}

function saveCareerPreferences(event) {
    event.preventDefault();
    const targetRole = (document.getElementById('prefTargetRole')?.value || '').trim();
    const workMode = document.getElementById('prefWorkMode')?.value || 'Any';
    try {
        localStorage.setItem('careerhubPreferences', JSON.stringify({ targetRole, workMode, updatedAt: new Date().toISOString() }));
    } catch {}
    renderCareerChecklist();
    showNotification('Career preferences saved!', 'success');
}

function resetLocalAccountData() {
    if (!window.confirm('Reset all local saved jobs, application tracking, skills, and preferences in this browser?')) {
        return;
    }
    ['jobApplications', 'savedJobs', 'savedJobsDetails', 'appliedJobs', 'applicationTracking', 'careerhubPreferences', 'careerhubJobAlerts', 'userSkills', 'userExperience', 'userName', 'userEmail', 'userPhone', 'userLocation', 'userBio', 'userProfilePhoto'].forEach((k) => {
        try { localStorage.removeItem(k); } catch {}
    });
    window.location.reload();
}

// Close any open Account Centre modal on Escape key
document.addEventListener('keydown', function(event) {
    if (event.key !== 'Escape') return;
    if (document.getElementById('editProfileModal') && typeof closeEditModal === 'function') closeEditModal();
    if (document.getElementById('addSkillModal') && typeof closeAddSkillModal === 'function') closeAddSkillModal();
    if (document.getElementById('addExperienceModal') && typeof closeAddExperienceModal === 'function') closeAddExperienceModal();
    if (document.getElementById('cameraModal') && typeof closeCameraModal === 'function') closeCameraModal();
});

// Initialize Dashboard
document.addEventListener('DOMContentLoaded', function() {
    loadSeekerProfile();
    updateDashboard();
    displayRecentApplications();
    displaySavedJobs();
    displayActivityTimeline();
    renderCareerChecklist();
    renderPipelineTab();
    loadCareerPreferences();
});

// Sync verified Google session user into dashboard profile when available
document.addEventListener('careerhub:auth-changed', function(event) {
    const user = event.detail && event.detail.user;
    const banner = document.getElementById('dashboardAuthBanner');
    const statusBadge = document.getElementById('accountStatusBadge');
    const securityProviderText = document.getElementById('securityProviderText');

    if (user) {
        if (banner) banner.classList.add('hidden');
        if (statusBadge) {
            statusBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200';
            statusBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Verified Google Account';
        }
        if (securityProviderText) {
            securityProviderText.textContent = 'Google OAuth (Verified)';
        }
        analytics.seekerProfile.name = user.name || analytics.seekerProfile.name;
        analytics.seekerProfile.email = user.email || analytics.seekerProfile.email;
        if (!analytics.seekerProfile.profilePhoto && user.picture) {
            analytics.seekerProfile.profilePhoto = user.picture;
        }
        if (user.loggedInAt) {
            analytics.seekerProfile.loggedInAt = user.loggedInAt;
        }
        loadSeekerProfile();
        updateDashboard();
    } else {
        if (banner) banner.classList.remove('hidden');
        if (statusBadge) {
            statusBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200';
            statusBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span>Guest Mode';
        }
        if (securityProviderText) {
            securityProviderText.textContent = 'Guest (Local)';
        }
    }
});

function loadSeekerProfile() {
    const profile = analytics.getSeekerProfile();
    
    // Update profile photo in dashboard header
    const profilePhotoElement = document.getElementById('profilePhoto');
    const profilePhotoIcon = document.getElementById('profilePhotoIcon');
    if (profilePhotoElement && profile.profilePhoto) {
        profilePhotoElement.src = profile.profilePhoto;
        profilePhotoElement.classList.remove('hidden');
        if (profilePhotoIcon) {
            profilePhotoIcon.classList.add('hidden');
        }
    }
    
    // Update profile photo in navigation bar
    const navProfilePhoto = document.getElementById('navProfilePhoto');
    const navProfileIcon = document.getElementById('navProfileIcon');
    if (navProfilePhoto && profile.profilePhoto) {
        navProfilePhoto.src = profile.profilePhoto;
        navProfilePhoto.classList.remove('hidden');
        if (navProfileIcon) {
            navProfileIcon.classList.add('hidden');
        }
    }
    
    // Update profile display safely
    const nameEl = document.getElementById('seekerName');
    const emailTextEl = document.getElementById('seekerEmailText');
    const bioTextEl = document.getElementById('seekerBioText');
    const phoneEl = document.getElementById('seekerPhone');
    const locationEl = document.getElementById('seekerLocation');
    const memberSinceEl = document.getElementById('memberSince');

    if (nameEl) nameEl.textContent = profile.name || 'Guest User';
    if (emailTextEl) emailTextEl.textContent = profile.email || 'Not signed in';
    if (bioTextEl && profile.bio) bioTextEl.textContent = profile.bio;
    if (phoneEl) phoneEl.textContent = profile.phone || 'Not provided';
    if (locationEl) locationEl.textContent = profile.location || 'Bengaluru, Karnataka';
    if (memberSinceEl) memberSinceEl.textContent = new Date(profile.loggedInAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'short' });
    
    // Update skills safely (escaped)
    const skillsList = document.getElementById('skillsList');
    if (skillsList && profile.skills && profile.skills.length > 0) {
        const skillsHTML = profile.skills.map(skill => {
            const safeSkill = dashEscape(skill);
            return `
            <div class="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-50 to-cyan-50 rounded-full border-2 border-blue-200 shadow-sm hover:shadow-md transition">
                <i class="fas fa-star text-yellow-500 text-sm" aria-hidden="true"></i>
                <span class="font-semibold text-slate-900">${safeSkill}</span>
                <button type="button" data-skill="${safeSkill}" onclick="removeSkill(this.dataset.skill)" aria-label="Remove ${safeSkill}" class="text-slate-500 hover:text-red-600 text-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 rounded">✕</button>
            </div>
        `;
        }).join('') + `
            <button type="button" onclick="addSkill()" class="inline-flex items-center gap-1 px-4 py-2 border-2 border-blue-300 text-blue-600 rounded-full font-semibold text-sm hover:bg-blue-50 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                <i class="fas fa-plus" aria-hidden="true"></i> Add Skill
            </button>
        `;
        skillsList.innerHTML = skillsHTML;
    }
    
    // Update experience safely (escaped)
    const expList = document.getElementById('experienceList');
    if (expList && profile.experience && profile.experience.length > 0) {
        const expHTML = profile.experience.map((exp, index) =>
            `<div class="pb-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-transparent p-4 rounded-lg hover:shadow-md transition">
                <div class="flex items-start justify-between">
                    <div class="flex-1">
                        <div class="flex items-center gap-2 mb-1">
                            <i class="fas fa-briefcase text-blue-600 text-lg" aria-hidden="true"></i>
                            <p class="font-bold text-slate-900 text-lg">${dashEscape(exp.title || 'Position')}</p>
                        </div>
                        <div class="flex items-center gap-2 text-slate-600 mb-1">
                            <i class="fas fa-building text-green-600" aria-hidden="true"></i>
                            <p class="text-sm">${dashEscape(exp.company || 'Company')}</p>
                        </div>
                        <div class="flex items-center gap-2 text-slate-600">
                            <i class="fas fa-calendar text-purple-600" aria-hidden="true"></i>
                            <p class="text-sm font-medium">${dashEscape(exp.duration || 'Duration')}</p>
                        </div>
                        ${exp.description ? `<p class="text-slate-600 text-sm mt-2 pl-6 border-l-2 border-slate-300 italic">"${dashEscape(exp.description)}"</p>` : ''}
                    </div>
                    <button type="button" onclick="removeExperience(${Number(index)})" aria-label="Remove experience ${dashEscape(exp.title || 'item')}" class="ml-2 px-3 py-1 text-red-600 hover:bg-red-50 rounded-lg transition font-semibold text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
                        <i class="fas fa-trash" aria-hidden="true"></i> Remove
                    </button>
                </div>
            </div>`
        ).join('');
        expList.innerHTML = expHTML + `
            <button type="button" onclick="addExperience()" class="w-full px-4 py-3 border-2 border-blue-300 text-blue-600 rounded-lg font-bold hover:bg-blue-50 transition flex items-center justify-center gap-2 mt-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                <i class="fas fa-plus text-lg" aria-hidden="true"></i> Add Experience
            </button>
        `;
    }
}

function updateDashboard() {
    const stats = analytics.getTotalStats();
    
    document.getElementById('totalApps').textContent = stats.totalApplications;
    document.getElementById('savedCount').textContent = stats.totalSaved;
    document.getElementById('appliedCount').textContent = stats.totalApplied;
    
    const completion = stats.profileCompletion;
    document.getElementById('profilePercent').textContent = completion + '%';
    const profileBar = document.getElementById('profileBar');
    if (profileBar) {
        profileBar.querySelector('div').style.width = completion + '%';
    }
    if (typeof renderCareerChecklist === 'function') renderCareerChecklist();
}

function resolveCompanyLogoUrl(company, explicitLogo) {
    if (explicitLogo && typeof explicitLogo === 'string' && explicitLogo.startsWith('https://')) {
        return explicitLogo;
    }
    const cleanDomain = String(company || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
    if (!cleanDomain) return '';
    const tld = cleanDomain === 'cred' ? 'club' : cleanDomain === 'groww' ? 'in' : 'com';
    return `https://www.google.com/s2/favicons?domain=${cleanDomain}.${tld}&sz=128`;
}

function renderCompanyAvatar(company, explicitLogo) {
    const safeCompany = dashEscape(company || 'Company');
    const initials = dashEscape((company || 'C').split(' ').filter(Boolean).map((w) => w.charAt(0)).join('').slice(0, 2).toUpperCase() || 'C');
    const logoUrl = resolveCompanyLogoUrl(company, explicitLogo);
    if (!logoUrl) {
        return `<div class="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs flex-shrink-0">${initials}</div>`;
    }
    return `
        <div class="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden p-1">
            <img src="${dashEscape(logoUrl)}" alt="${safeCompany} logo" class="w-full h-full object-contain" onerror="this.parentElement.textContent='${initials}';this.parentElement.className='w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs flex-shrink-0';">
        </div>
    `;
}

function displayRecentApplications() {
    const apps = analytics.getRecentApplications();
    const container = document.getElementById('recentApps');
    if (!container) return;

    if (apps.length === 0) {
        container.innerHTML = '<p class="text-slate-500 text-sm text-center py-6">No tracked applications yet. Explore Live Jobs to begin.</p>';
        return;
    }

    container.innerHTML = apps.map((app) => {
        const title = dashEscape(app.title || app.position || 'Position Not Specified');
        const companyName = dashEscape(app.company || '');
        const status = (app.status || 'pending').toLowerCase();
        const time = app.appliedAt || app.clickedAt || app.updatedAt || app.timestamp;
        const dateStr = time ? new Date(time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

        const badgeMap = {
            applied: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            interviewing: 'bg-indigo-50 text-indigo-700 border-indigo-200',
            offer: 'bg-cyan-50 text-cyan-700 border-cyan-200',
            rejected: 'bg-rose-50 text-rose-700 border-rose-200',
            pending: 'bg-amber-50 text-amber-700 border-amber-200',
            clicked: 'bg-amber-50 text-amber-700 border-amber-200'
        };
        const badge = badgeMap[status] || 'bg-slate-100 text-slate-700 border-slate-200';
        const label = status === 'clicked' ? 'Pending' : status.charAt(0).toUpperCase() + status.slice(1);

        return `
            <div onclick="setAccountTab('pipeline')" role="button" tabindex="0" class="cursor-pointer flex items-center justify-between gap-3 p-3.5 border border-slate-200 rounded-xl hover:border-blue-400 hover:bg-slate-50 transition">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    ${renderCompanyAvatar(app.company, app.logo)}
                    <div class="min-w-0 flex-1">
                        <h4 class="font-bold text-sm text-slate-900 truncate">${title}</h4>
                        <p class="text-xs text-slate-600 flex items-center gap-1.5 mt-0.5 truncate">
                            <i class="fas fa-calendar-alt text-slate-400" aria-hidden="true"></i>
                            <span>${dashEscape(dateStr)}${companyName ? ` • ${companyName}` : ''}</span>
                        </p>
                    </div>
                </div>
                <span class="px-2.5 py-1 border ${badge} text-xs font-semibold rounded-full whitespace-nowrap">${dashEscape(label)}</span>
            </div>
        `;
    }).join('');
}

function displaySavedJobs() {
    const container = document.getElementById('savedJobsList');
    if (!container) return;

    if (analytics.savedJobsDetails.length === 0) {
        container.innerHTML = '<p class="text-slate-500 text-sm text-center py-6">No bookmarked roles yet.</p>';
        return;
    }

    container.innerHTML = analytics.savedJobsDetails.map((job) => {
        const safeUrl = typeof job.applyLink === 'string' && job.applyLink.startsWith('https://')
            ? job.applyLink
            : (typeof job.companyWebsite === 'string' && job.companyWebsite.startsWith('https://') ? job.companyWebsite : '#');
        return `
            <div class="flex items-center justify-between gap-3 p-3.5 border border-slate-200 rounded-xl hover:border-blue-300 hover:bg-slate-50 transition">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    ${renderCompanyAvatar(job.company, job.logo)}
                    <div class="min-w-0 flex-1">
                        <h4 class="font-bold text-sm text-slate-900 truncate">${dashEscape(job.title || 'Role')}</h4>
                        <p class="text-xs text-slate-600 truncate mt-0.5">
                            ${dashEscape(job.company || 'Company')} • ${dashEscape(job.location || 'India')}
                        </p>
                    </div>
                </div>
                <div class="flex items-center gap-2 flex-shrink-0">
                    ${safeUrl !== '#' ? `<a href="${dashEscape(safeUrl)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 bg-blue-50 text-blue-600 border border-blue-200 text-xs font-semibold rounded-lg hover:bg-blue-100 transition"><i class="fas fa-external-link-alt mr-1" aria-hidden="true"></i>Apply</a>` : ''}
                    <button type="button" onclick='removeSavedJob(${JSON.stringify(job.id)})' aria-label="Remove saved job" class="px-2.5 py-1.5 bg-red-50 text-red-600 border border-red-200 text-xs font-semibold rounded-lg hover:bg-red-100 transition">
                        <i class="fas fa-trash" aria-hidden="true"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function displayActivityTimeline() {
    const container = document.getElementById('timeline');
    const allEvents = [];

    // Combine all events
    analytics.applicationTracking.forEach(app => {
        const status = (app.status || 'applied').toLowerCase();
        const title = status === 'applied'
            ? 'Applied to Job'
            : status === 'clicked'
                ? 'Opened Application'
                : status === 'pending'
                    ? 'Application Submitted'
                    : 'Application Update';
        const time = app.appliedAt || app.clickedAt || app.updatedAt || app.timestamp || Date.now();
        allEvents.push({
            type: 'application',
            title: title,
            description: `${app.title || 'Position'}${app.company ? ' • ' + app.company : ''}`,
            logo: app.logo,
            company: app.company,
            timestamp: new Date(time),
            icon: status === 'clicked' ? 'fa-arrow-up-right-from-square' : 'fa-file-alt',
            color: status === 'clicked' ? 'amber' : 'blue'
        });
    });

    analytics.savedJobsDetails.forEach(job => {
        allEvents.push({
            type: 'save',
            title: 'Saved Job',
            description: `${job.title} • ${job.company}`,
            logo: job.logo,
            company: job.company,
            timestamp: new Date(job.savedAt || Date.now()),
            icon: 'fa-heart',
            color: 'red'
        });
    });

    // Sort by timestamp (newest first)
    allEvents.sort((a, b) => b.timestamp - a.timestamp);

    // Display timeline (show latest 10 events)
    if (container) {
        container.innerHTML = allEvents.slice(0, 10).map(event => `
            <div class="flex gap-4 items-start">
                <div class="flex-shrink-0 w-10 h-10 rounded-full bg-${event.color}-100 flex items-center justify-center">
                    <i class="fas ${event.icon} text-${event.color}-600"></i>
                </div>
                <div class="flex-1">
                    <p class="font-semibold text-slate-900">${event.title}</p>
                    <p class="text-sm text-slate-600">${event.description}</p>
                    <p class="text-xs text-slate-500 mt-1">${event.timestamp.toLocaleString()}</p>
                </div>
            </div>
        `).join('');
    }
}

// ====== PROFILE MANAGEMENT FUNCTIONS ======

function editProfile() {
    const profile = analytics.getSeekerProfile();

    const modalHTML = `
        <div id="editProfileModal" class="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-labelledby="editProfileTitle">
            <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
                <!-- Clean SaaS Modal Header -->
                <div class="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                            <i class="fas fa-user-cog text-lg" aria-hidden="true"></i>
                        </div>
                        <div>
                            <h2 id="editProfileTitle" class="text-lg sm:text-xl font-bold text-slate-900">Account Settings</h2>
                            <p class="text-xs text-slate-500">Update your profile photo, contact info, and bio</p>
                        </div>
                    </div>
                    <button onclick="closeEditModal()" aria-label="Close settings modal" class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition" type="button">
                        <i class="fas fa-times text-lg" aria-hidden="true"></i>
                    </button>
                </div>

                <!-- Scrollable Form Body -->
                <div class="p-6 overflow-y-auto space-y-6">
                    <!-- Profile Photo Row -->
                    <div class="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-slate-50 border border-slate-200">
                        <label class="cursor-pointer block flex-shrink-0">
                            <div class="w-20 h-20 rounded-2xl bg-slate-200 flex items-center justify-center overflow-hidden border-2 border-white shadow-sm relative group">
                                <img id="profilePhotoPreview" src="" alt="Profile preview" class="w-full h-full object-cover hidden">
                                <div id="profilePhotoPlaceholder" class="text-3xl text-slate-400">
                                    <i class="fas fa-user" aria-hidden="true"></i>
                                </div>
                                <div class="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                                    <i class="fas fa-camera text-white text-sm" aria-hidden="true"></i>
                                </div>
                            </div>
                            <input type="file" id="profilePhotoInput" accept="image/*" class="hidden" onchange="handleProfilePhotoChange(event)">
                        </label>

                        <div class="flex-1 text-center sm:text-left">
                            <p class="text-sm font-bold text-slate-900 mb-1">Profile Picture</p>
                            <p class="text-xs text-slate-500 mb-3">Upload a photo, use your camera, or pick an avatar</p>
                            <div class="flex flex-wrap justify-center sm:justify-start gap-2">
                                <button type="button" class="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition" onclick="document.getElementById('profilePhotoInput').click()">
                                    <i class="fas fa-upload mr-1" aria-hidden="true"></i> Upload
                                </button>
                                <button type="button" class="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition" onclick="captureCamera()">
                                    <i class="fas fa-camera mr-1" aria-hidden="true"></i> Camera
                                </button>
                                <button type="button" class="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition" onclick="showAvatarSelector()">
                                    <i class="fas fa-smile mr-1" aria-hidden="true"></i> Avatar
                                </button>
                                <button type="button" id="removePhotoBtn" class="px-3 py-1.5 bg-red-50 text-red-600 border border-red-200 rounded-lg text-xs font-semibold hover:bg-red-100 transition hidden" onclick="removeProfilePhoto()">
                                    <i class="fas fa-trash mr-1" aria-hidden="true"></i> Remove
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Avatar Selector Modal -->
                    <div id="avatarSelectorModal" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
                        <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
                            <div class="px-5 py-4 border-b border-slate-200 flex justify-between items-center">
                                <h3 class="text-base font-bold text-slate-900">Choose an Avatar</h3>
                                <button type="button" aria-label="Close avatar selector" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" onclick="closeAvatarSelector()">
                                    <i class="fas fa-times" aria-hidden="true"></i>
                                </button>
                            </div>
                            <div class="p-5 grid grid-cols-4 gap-3 max-h-80 overflow-y-auto">
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-blue-50 hover:to-cyan-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('👨‍💼')">
                                    <span class="text-5xl">👨‍💼</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-pink-50 hover:to-purple-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('👩‍💼')">
                                    <span class="text-5xl">👩‍💼</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-blue-50 hover:to-indigo-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('👨‍💻')">
                                    <span class="text-5xl">👨‍💻</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-purple-50 hover:to-pink-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('👩‍💻')">
                                    <span class="text-5xl">👩‍💻</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-green-50 hover:to-emerald-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('🧑‍🎓')">
                                    <span class="text-5xl">🧑‍🎓</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-orange-50 hover:to-red-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('👨‍🎨')">
                                    <span class="text-5xl">👨‍🎨</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-pink-50 hover:to-rose-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('👩‍🎨')">
                                    <span class="text-5xl">👩‍🎨</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-cyan-50 hover:to-blue-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('🧑‍🔬')">
                                    <span class="text-5xl">🧑‍🔬</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-amber-50 hover:to-yellow-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('💼')">
                                    <span class="text-5xl">💼</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-red-50 hover:to-orange-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('🎯')">
                                    <span class="text-5xl">🎯</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-yellow-50 hover:to-amber-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('⭐')">
                                    <span class="text-5xl">⭐</span>
                                </button>
                                <button type="button" class="avatar-option p-4 rounded-2xl hover:bg-gradient-to-br hover:from-indigo-50 hover:to-purple-50 transition-all duration-300 hover:scale-110 hover:shadow-lg" onclick="selectAvatar('🚀')">
                                    <span class="text-5xl">🚀</span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Form Section -->
                    <form id="editProfileForm" class="space-y-4" onsubmit="saveProfileChanges(event)">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label for="editName" class="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
                                <input type="text" id="editName" value="${dashEscape(profile.name)}" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition" placeholder="Your full name" required>
                            </div>

                            <div>
                                <label for="editEmail" class="block text-xs font-semibold text-slate-700 mb-1.5">Email Address *</label>
                                <input type="email" id="editEmail" value="${dashEscape(profile.email)}" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition" placeholder="you@example.com" required>
                            </div>

                            <div>
                                <label for="editPhone" class="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number *</label>
                                <input type="tel" id="editPhone" value="${dashEscape(profile.phone)}" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition" placeholder="+91 98765-43210" required>
                            </div>

                            <div>
                                <label for="editLocation" class="block text-xs font-semibold text-slate-700 mb-1.5">Location</label>
                                <input type="text" id="editLocation" value="${dashEscape(profile.location)}" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition" placeholder="Bengaluru, Karnataka">
                            </div>
                        </div>

                        <div>
                            <label for="editBio" class="block text-xs font-semibold text-slate-700 mb-1.5">Headline / Bio</label>
                            <textarea id="editBio" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition resize-none" rows="3" placeholder="Tell employers about your role &amp; expertise">${dashEscape(profile.bio || '')}</textarea>
                        </div>

                        <div class="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
                            <button type="button" onclick="closeEditModal()" class="px-4 py-2.5 border border-slate-300 text-slate-700 text-sm font-semibold rounded-xl hover:bg-slate-50 transition">
                                Cancel
                            </button>
                            <button type="submit" class="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 shadow-sm transition">
                                <i class="fas fa-check mr-1.5" aria-hidden="true"></i>Save Changes
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;

    // Add modal to page
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    
    // Show/hide remove photo button
    if (profile.profilePhoto) {
        document.getElementById('profilePhotoPreview').src = profile.profilePhoto;
        document.getElementById('profilePhotoPreview').classList.remove('hidden');
        document.getElementById('profilePhotoPlaceholder').classList.add('hidden');
        document.getElementById('removePhotoBtn').classList.remove('hidden');
    }
}

function saveProfileChanges(event) {
    event.preventDefault();
    
    const updatedProfile = {
        name: document.getElementById('editName').value.trim(),
        email: document.getElementById('editEmail').value.trim(),
        phone: document.getElementById('editPhone').value.trim(),
        location: document.getElementById('editLocation').value.trim(),
        bio: document.getElementById('editBio').value.trim()
    };

    // Validate
    if (!updatedProfile.name || !updatedProfile.email || !updatedProfile.phone) {
        showNotification('❌ Please fill all required fields', 'error');
        return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(updatedProfile.email)) {
        showNotification('❌ Please enter a valid email', 'error');
        return;
    }

    // Update profile
    analytics.updateSeekerProfile(updatedProfile);
    loadSeekerProfile();
    closeEditModal();
    showNotification('✅ Profile updated successfully!', 'success');
}

function handleProfilePhotoChange(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
        showNotification('❌ Please select an image file', 'error');
        return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
        showNotification('❌ Image size must be less than 2MB', 'error');
        return;
    }

    // Read and convert to base64
    const reader = new FileReader();
    reader.onload = function(e) {
        const base64String = e.target.result;
        
        // Update preview in modal
        const preview = document.getElementById('profilePhotoPreview');
        const placeholder = document.getElementById('profilePhotoPlaceholder');
        
        if (preview) {
            preview.src = base64String;
            preview.classList.remove('hidden');
        }
        if (placeholder) {
            placeholder.classList.add('hidden');
        }

        // Update main dashboard profile photo
        const mainProfilePhoto = document.getElementById('profilePhoto');
        if (mainProfilePhoto) {
            mainProfilePhoto.src = base64String;
            mainProfilePhoto.classList.remove('hidden');
            // Hide the icon placeholder in main dashboard
            const mainPlaceholder = mainProfilePhoto.parentElement.querySelector('[class*="fa-user"]');
            if (mainPlaceholder) {
                mainPlaceholder.classList.add('hidden');
            }
        }

        // Update navigation bar profile photo
        const navProfilePhoto = document.getElementById('navProfilePhoto');
        const navProfileIcon = document.getElementById('navProfileIcon');
        if (navProfilePhoto) {
            navProfilePhoto.src = base64String;
            navProfilePhoto.classList.remove('hidden');
            if (navProfileIcon) {
                navProfileIcon.classList.add('hidden');
            }
        }

        // Store in localStorage
        analytics.updateSeekerProfile({ profilePhoto: base64String });
        
        // Show remove button
        const removeBtn = document.getElementById('removePhotoBtn');
        if (removeBtn) {
            removeBtn.classList.remove('hidden');
        }
        
        showNotification('✅ Photo updated successfully!', 'success');
    };

    reader.readAsDataURL(file);
}

function removeProfilePhoto() {
    if (confirm('Remove profile photo?')) {
        analytics.updateSeekerProfile({ profilePhoto: null });
        
        // Update preview in modal
        const preview = document.getElementById('profilePhotoPreview');
        const placeholder = document.getElementById('profilePhotoPlaceholder');
        
        if (preview) {
            preview.src = '';
            preview.classList.add('hidden');
        }
        if (placeholder) {
            placeholder.classList.remove('hidden');
        }
        
        // Update main dashboard profile photo
        const mainProfilePhoto = document.getElementById('profilePhoto');
        if (mainProfilePhoto) {
            mainProfilePhoto.src = '';
            mainProfilePhoto.classList.add('hidden');
            // Show the icon placeholder in main dashboard
            const mainPlaceholder = mainProfilePhoto.parentElement.querySelector('[class*="fa-user"]');
            if (mainPlaceholder) {
                mainPlaceholder.classList.remove('hidden');
            }
        }
        
        // Update navigation bar profile photo
        const navProfilePhoto = document.getElementById('navProfilePhoto');
        const navProfileIcon = document.getElementById('navProfileIcon');
        if (navProfilePhoto) {
            navProfilePhoto.src = '';
            navProfilePhoto.classList.add('hidden');
            if (navProfileIcon) {
                navProfileIcon.classList.remove('hidden');
            }
        }
        
        // Hide remove button
        const removeBtn = document.getElementById('removePhotoBtn');
        if (removeBtn) {
            removeBtn.classList.add('hidden');
        }

        showNotification('❌ Photo removed!', 'info');
    }
}

// Camera capture functionality
function captureCamera() {
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    
    navigator.mediaDevices.getUserMedia({ video: true })
        .then(function(stream) {
            // Create modal for camera preview
            const cameraModal = document.createElement('div');
            cameraModal.className = 'fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[70] p-4';
            cameraModal.id = 'cameraModal';
            
            cameraModal.innerHTML = `
                <div class="bg-white rounded-xl shadow-2xl w-full max-w-md">
                    <div class="bg-gradient-to-r from-green-600 to-emerald-600 p-4 flex justify-between items-center">
                        <h3 class="text-lg font-bold text-white flex items-center gap-2">
                            <i class="fas fa-camera"></i> Capture Photo
                        </h3>
                        <button type="button" class="text-white text-2xl hover:scale-125 transition" onclick="closeCameraModal()">×</button>
                    </div>
                    <div class="p-4">
                        <video id="cameraVideo" autoplay playsinline class="w-full rounded-lg mb-4" style="max-height: 400px;"></video>
                        <div class="flex gap-2">
                            <button type="button" class="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center justify-center gap-2 font-semibold" onclick="captureFrame()">
                                <i class="fas fa-camera"></i> Capture
                            </button>
                            <button type="button" class="flex-1 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition flex items-center justify-center gap-2 font-semibold" onclick="closeCameraModal()">
                                <i class="fas fa-times"></i> Cancel
                            </button>
                        </div>
                    </div>
                </div>
            `;
            
            document.body.appendChild(cameraModal);
            
            const videoElement = document.getElementById('cameraVideo');
            videoElement.srcObject = stream;
            
            window.currentStream = stream;
            window.currentCanvas = canvas;
            window.currentVideo = videoElement;
            
            showNotification('📷 Camera ready! Click Capture to take photo', 'info');
        })
        .catch(function(err) {
            showNotification('❌ Camera access denied: ' + err.message, 'error');
        });
}

function captureFrame() {
    const video = window.currentVideo;
    const canvas = window.currentCanvas;
    
    if (!video || !canvas) {
        showNotification('❌ Error accessing camera', 'error');
        return;
    }
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);
    
    const imageData = canvas.toDataURL('image/jpeg', 0.9);
    
    // Update profile photo in modal
    const preview = document.getElementById('profilePhotoPreview');
    const placeholder = document.getElementById('profilePhotoPlaceholder');
    
    if (preview) {
        preview.src = imageData;
        preview.classList.remove('hidden');
    }
    if (placeholder) {
        placeholder.classList.add('hidden');
    }
    
    // Update main dashboard profile photo
    const mainProfilePhoto = document.getElementById('profilePhoto');
    if (mainProfilePhoto) {
        mainProfilePhoto.src = imageData;
        mainProfilePhoto.classList.remove('hidden');
        // Hide the icon placeholder in main dashboard
        const mainPlaceholder = mainProfilePhoto.parentElement.querySelector('[class*="fa-user"]');
        if (mainPlaceholder) {
            mainPlaceholder.classList.add('hidden');
        }
    }
    
    // Update navigation bar profile photo
    const navProfilePhoto = document.getElementById('navProfilePhoto');
    const navProfileIcon = document.getElementById('navProfileIcon');
    if (navProfilePhoto) {
        navProfilePhoto.src = imageData;
        navProfilePhoto.classList.remove('hidden');
        if (navProfileIcon) {
            navProfileIcon.classList.add('hidden');
        }
    }
    
    // Show remove button
    const removeBtn = document.getElementById('removePhotoBtn');
    if (removeBtn) {
        removeBtn.classList.remove('hidden');
    }
    
    analytics.updateSeekerProfile({ profilePhoto: imageData });
    
    closeCameraModal();
    showNotification('✅ Photo captured successfully!', 'success');
}

function closeCameraModal() {
    const modal = document.getElementById('cameraModal');
    if (modal) {
        const stream = window.currentStream;
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        modal.remove();
    }
}

// Avatar selector functionality
function showAvatarSelector() {
    const modal = document.getElementById('avatarSelectorModal');
    if (modal) {
        modal.classList.remove('hidden');
    }
}

function closeAvatarSelector() {
    const modal = document.getElementById('avatarSelectorModal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

function selectAvatar(emoji) {
    // Create a canvas with emoji background
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 200;
    
    const ctx = canvas.getContext('2d');
    
    // Create gradient background
    const gradient = ctx.createLinearGradient(0, 0, 200, 200);
    gradient.addColorStop(0, '#3b82f6');
    gradient.addColorStop(1, '#06b6d4');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 200, 200);
    
    // Add emoji
    ctx.font = 'bold 100px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 100, 100);
    
    const imageData = canvas.toDataURL('image/png');
    
    // Update profile photo in modal
    const preview = document.getElementById('profilePhotoPreview');
    const placeholder = document.getElementById('profilePhotoPlaceholder');
    
    if (preview) {
        preview.src = imageData;
        preview.classList.remove('hidden');
    }
    if (placeholder) {
        placeholder.classList.add('hidden');
    }
    
    // Update main dashboard profile photo
    const mainProfilePhoto = document.getElementById('profilePhoto');
    if (mainProfilePhoto) {
        mainProfilePhoto.src = imageData;
        mainProfilePhoto.classList.remove('hidden');
        // Hide the icon placeholder in main dashboard
        const mainPlaceholder = mainProfilePhoto.parentElement.querySelector('[class*="fa-user"]');
        if (mainPlaceholder) {
            mainPlaceholder.classList.add('hidden');
        }
    }
    
    // Update navigation bar profile photo
    const navProfilePhoto = document.getElementById('navProfilePhoto');
    const navProfileIcon = document.getElementById('navProfileIcon');
    if (navProfilePhoto) {
        navProfilePhoto.src = imageData;
        navProfilePhoto.classList.remove('hidden');
        if (navProfileIcon) {
            navProfileIcon.classList.add('hidden');
        }
    }
    
    // Show remove button
    const removeBtn = document.getElementById('removePhotoBtn');
    if (removeBtn) {
        removeBtn.classList.remove('hidden');
    }
    
    analytics.updateSeekerProfile({ profilePhoto: imageData });
    
    closeAvatarSelector();
    showNotification('✅ Avatar selected successfully!', 'success');
}

function closeEditModal() {
    const modal = document.getElementById('editProfileModal');
    if (modal) {
        modal.remove();
    }
}

function addSkill() {
    const modalHTML = `
        <div id="addSkillModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div class="bg-white rounded-xl shadow-2xl max-w-md w-full">
                <!-- Header -->
                <div style="background: linear-gradient(135deg, #0066cc 0%, #00d4ff 100%);" class="text-white p-6 flex items-center justify-between">
                    <h2 class="text-2xl font-bold flex items-center gap-2">
                        <i class="fas fa-star"></i> Add Skill
                    </h2>
                    <button onclick="closeAddSkillModal()" class="text-2xl hover:text-slate-200 transition">✕</button>
                </div>
                
                <!-- Content -->
                <form id="addSkillForm" class="p-6 space-y-4" onsubmit="saveNewSkill(event)">
                    <div>
                        <label class="block text-sm font-semibold text-slate-900 mb-2">
                            <i class="fas fa-code mr-1 text-blue-600"></i> Skill Name
                        </label>
                        <input type="text" id="newSkillInput" placeholder="e.g. JavaScript, React, Python, AWS" class="w-full px-4 py-3 border-2 border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition" required>
                    </div>
                    
                    <!-- Suggested Skills -->
                    <div class="pt-2">
                        <p class="text-xs font-semibold text-slate-600 mb-2">Popular Skills:</p>
                        <div class="grid grid-cols-2 gap-2">
                            <button type="button" class="px-3 py-2 bg-slate-100 hover:bg-blue-100 text-slate-700 rounded-lg text-sm transition" onclick="selectSkill('JavaScript')">JavaScript</button>
                            <button type="button" class="px-3 py-2 bg-slate-100 hover:bg-blue-100 text-slate-700 rounded-lg text-sm transition" onclick="selectSkill('React')">React</button>
                            <button type="button" class="px-3 py-2 bg-slate-100 hover:bg-blue-100 text-slate-700 rounded-lg text-sm transition" onclick="selectSkill('Python')">Python</button>
                            <button type="button" class="px-3 py-2 bg-slate-100 hover:bg-blue-100 text-slate-700 rounded-lg text-sm transition" onclick="selectSkill('Node.js')">Node.js</button>
                            <button type="button" class="px-3 py-2 bg-slate-100 hover:bg-blue-100 text-slate-700 rounded-lg text-sm transition" onclick="selectSkill('AWS')">AWS</button>
                            <button type="button" class="px-3 py-2 bg-slate-100 hover:bg-blue-100 text-slate-700 rounded-lg text-sm transition" onclick="selectSkill('Git')">Git</button>
                        </div>
                    </div>
                    
                    <!-- Buttons -->
                    <div class="flex gap-3 pt-4 border-t border-slate-200">
                        <button type="submit" class="flex-1 px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-bold rounded-lg hover:shadow-lg transition flex items-center justify-center gap-2">
                            <i class="fas fa-check"></i> Add Skill
                        </button>
                        <button type="button" onclick="closeAddSkillModal()" class="px-6 py-3 border-2 border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 transition">
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    document.getElementById('newSkillInput').focus();
}

function closeAddSkillModal() {
    const modal = document.getElementById('addSkillModal');
    if (modal) modal.remove();
}

function selectSkill(skillName) {
    const input = document.getElementById('newSkillInput');
    if (input) input.value = skillName;
}

function saveNewSkill(event) {
    event.preventDefault();
    const skill = document.getElementById('newSkillInput').value.trim();
    
    if (!skill) {
        showNotification('❌ Please enter a skill name', 'error');
        return;
    }
    
    analytics.addSkill(skill);
    closeAddSkillModal();
    loadSeekerProfile();
    showNotification(`✅ "${skill}" skill added successfully!`, 'success');
}

function removeSkill(skill) {
    if (confirm(`Remove "${skill}" skill?`)) {
        analytics.removeSkill(skill);
        loadSeekerProfile();
        showNotification(`❌ Skill "${skill}" removed!`, 'info');
    }
}

function addExperience() {
    const profile = analytics.getSeekerProfile();
    
    const modalHTML = `
        <div id="addExperienceModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full">
                <!-- Header -->
                <div style="background: linear-gradient(135deg, #00d4ff 0%, #0066cc 100%);" class="text-white p-6 flex items-center justify-between">
                    <h2 class="text-2xl font-bold flex items-center gap-2">
                        <i class="fas fa-briefcase"></i> Add Experience
                    </h2>
                    <button onclick="closeAddExperienceModal()" class="text-2xl hover:text-slate-200 transition">✕</button>
                </div>
                
                <!-- Content -->
                <form id="addExperienceForm" class="p-6 space-y-4" onsubmit="saveExperience(event)">
                    <!-- Job Title -->
                    <div>
                        <label class="block text-sm font-semibold text-slate-900 mb-2">
                            <i class="fas fa-heading mr-1 text-blue-600"></i> Job Title / Qualification *
                        </label>
                        <input type="text" id="expTitle" placeholder="e.g. Senior Software Engineer" class="w-full px-4 py-3 border-2 border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200" required>
                    </div>
                    
                    <!-- Company -->
                    <div>
                        <label class="block text-sm font-semibold text-slate-900 mb-2">
                            <i class="fas fa-building mr-1 text-green-600"></i> Company / Institution *
                        </label>
                        <input type="text" id="expCompany" placeholder="e.g. TCS, Google, Your University" class="w-full px-4 py-3 border-2 border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200" required>
                    </div>
                    
                    <!-- Duration -->
                    <div>
                        <label class="block text-sm font-semibold text-slate-900 mb-2">
                            <i class="fas fa-calendar mr-1 text-purple-600"></i> Duration *
                        </label>
                        <input type="text" id="expDuration" placeholder="e.g. 1-2 Years, Jan 2023 - Present, 2024" class="w-full px-4 py-3 border-2 border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200" required>
                    </div>
                    
                    <!-- Description -->
                    <div>
                        <label class="block text-sm font-semibold text-slate-900 mb-2">
                            <i class="fas fa-pencil-alt mr-1 text-cyan-600"></i> Description (Optional)
                        </label>
                        <textarea id="expDesc" placeholder="Describe your responsibilities and achievements" class="w-full px-4 py-3 border-2 border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 resize-none" rows="3"></textarea>
                    </div>
                    
                    <!-- Buttons -->
                    <div class="flex gap-3 pt-4 border-t border-slate-200">
                        <button type="submit" class="flex-1 px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-bold rounded-lg hover:shadow-lg transition flex items-center justify-center gap-2">
                            <i class="fas fa-save"></i> Add Experience
                        </button>
                        <button type="button" onclick="closeAddExperienceModal()" class="px-6 py-3 border-2 border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 transition">
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    document.getElementById('addExperienceModal').style.animation = 'fadeIn 0.3s ease-out';
}

function closeAddExperienceModal() {
    const modal = document.getElementById('addExperienceModal');
    if (modal) modal.remove();
}

function saveExperience(event) {
    event.preventDefault();
    
    const title = document.getElementById('expTitle').value.trim();
    const company = document.getElementById('expCompany').value.trim();
    const duration = document.getElementById('expDuration').value.trim();
    const description = document.getElementById('expDesc').value.trim();
    
    if (!title || !company || !duration) {
        alert('Please fill in all required fields');
        return;
    }
    
    const experience = { title, company, duration, description };
    analytics.addExperience(experience);
    
    closeAddExperienceModal();
    loadSeekerProfile();
    showNotification(`✅ "${title}" experience added successfully!`, 'success');
}

function removeExperience(index) {
    if (confirm('Are you sure you want to remove this experience?')) {
        const profile = analytics.getSeekerProfile();
        const expTitle = profile.experience[index]?.title || 'Experience';
        profile.experience.splice(index, 1);
        analytics.updateSeekerProfile(profile);
        loadSeekerProfile();
        showNotification(`✅ "${expTitle}" removed!`, 'success');
    }
}

// ====== NOTIFICATION SYSTEM ======

function showNotification(message, type = 'success') {
    const notification = document.createElement('div');
    const styles = {
        success: 'bg-gradient-to-r from-green-500 to-green-600',
        error: 'bg-gradient-to-r from-red-500 to-red-600',
        info: 'bg-gradient-to-r from-blue-500 to-cyan-500',
        warning: 'bg-gradient-to-r from-yellow-500 to-orange-500'
    };
    
    notification.className = `fixed bottom-4 right-4 ${styles[type] || styles.info} text-white px-6 py-3 rounded-lg shadow-lg z-[9999] animate-pulse`;
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Export Dashboard Data
function exportDashboardData() {
    const stats = analytics.getTotalStats();
    const data = {
        stats,
        applications: analytics.applications,
        timestamp: new Date().toISOString()
    };
    
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dashboard-data.json';
    a.click();
}

// Handle quick profile photo upload from profile picture area
function handleQuickPhotoUpload(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const photoData = e.target.result;
            analytics.updateSeekerProfile({ profilePhoto: photoData });
            displayProfile();
            
            // Show success message
            showNotification('Profile photo updated successfully!', 'success');
        };
        reader.readAsDataURL(file);
    }
}

// Show notification helper
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `fixed top-6 right-6 px-6 py-4 rounded-lg font-semibold shadow-lg z-50 animate-fade-in ${
        type === 'success' ? 'bg-green-500 text-white' : 
        type === 'error' ? 'bg-red-500 text-white' : 
        'bg-blue-500 text-white'
    }`;
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

