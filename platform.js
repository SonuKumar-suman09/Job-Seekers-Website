// ====== CAREERHUB REAL-TIME APPLICATION, PROFILE, RESUME & NOTIFICATION CLIENT ======
(function () {
    const listeners = new Set();
    let eventSource = null;
    let pollTimer = null;
    let sseConnected = false;

    function notifyListeners(eventName, payload) {
        listeners.forEach((fn) => {
            try { fn(eventName, payload); } catch {}
        });
    }

    function startPollingFallback() {
        if (pollTimer) return;
        pollTimer = setInterval(async () => {
            if (sseConnected) return;
            try {
                const [appsRes, notifRes] = await Promise.all([
                    fetch('/api/applications', { headers: { Accept: 'application/json' } }),
                    fetch('/api/notifications', { headers: { Accept: 'application/json' } })
                ]);
                if (appsRes.ok) {
                    const data = await appsRes.json();
                    notifyListeners('counts:updated', { counts: data.counts, applications: data.applications });
                }
                if (notifRes.ok) {
                    const nData = await notifRes.json();
                    renderNotificationBell(nData.notifications || [], nData.unreadCount || 0);
                }
            } catch {
                // Ignore transient network errors
            }
        }, 25000);
    }

    function connectRealtime() {
        if (eventSource) {
            eventSource.close();
            eventSource = null;
        }
        try {
            eventSource = new EventSource('/api/events');
            eventSource.addEventListener('connected', () => {
                sseConnected = true;
            });
            ['application:created', 'application:status_changed', 'counts:updated', 'notification:new'].forEach((evt) => {
                eventSource.addEventListener(evt, (e) => {
                    try {
                        const data = JSON.parse(e.data || '{}');
                        if (evt === 'notification:new' && data.notification) {
                            refreshNotifications();
                            if (typeof showNotification === 'function') {
                                showNotification(`${data.notification.title}: ${data.notification.message}`, 'info', 4500);
                            }
                        }
                        notifyListeners(evt, data);
                    } catch {}
                });
            });
            eventSource.onerror = () => {
                sseConnected = false;
                startPollingFallback();
            };
        } catch {
            sseConnected = false;
            startPollingFallback();
        }
    }

    async function refreshNotifications() {
        try {
            const res = await fetch('/api/notifications', { headers: { Accept: 'application/json' } });
            if (!res.ok) return;
            const data = await res.json();
            renderNotificationBell(data.notifications || [], data.unreadCount || 0);
        } catch {}
    }

    function renderNotificationBell(notifications, unreadCount) {
        const badge = document.getElementById('chNotifBadge');
        if (badge) {
            badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
            badge.classList.toggle('hidden', unreadCount === 0);
        }
        const list = document.getElementById('chNotifList');
        if (!list) return;
        if (!notifications.length) {
            list.innerHTML = '<div class="p-4 text-xs text-slate-500 text-center">No notifications yet.</div>';
            return;
        }
        list.innerHTML = notifications.slice(0, 20).map((n) => `
            <div class="p-3 border-b border-slate-100 ${n.is_read ? 'opacity-75' : 'bg-blue-50/50'} hover:bg-slate-50 transition">
                <div class="flex items-start justify-between gap-2">
                    <p class="text-xs font-bold text-slate-900">${escapeSafe(n.title)}</p>
                    ${!n.is_read ? `<button type="button" data-mark-read="${escapeSafe(n.id)}" class="text-[10px] font-semibold text-blue-600 hover:underline shrink-0">Mark read</button>` : ''}
                </div>
                <p class="text-xs text-slate-600 mt-0.5">${escapeSafe(n.message)}</p>
                <div class="flex items-center justify-between mt-1.5">
                    <span class="text-[10px] text-slate-400">${new Date(n.created_at).toLocaleString('en-IN')}</span>
                    ${n.application_id ? `<a href="application.html?id=${encodeURIComponent(n.application_id)}" class="text-[10px] font-semibold text-blue-600 hover:underline">View Application →</a>` : ''}
                </div>
            </div>
        `).join('');

        list.querySelectorAll('[data-mark-read]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-mark-read');
                await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
                refreshNotifications();
            });
        });
    }

    function escapeSafe(v) {
        return String(v ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function initNotificationDrawer() {
        const bellBtn = document.getElementById('chNotifBtn');
        const panel = document.getElementById('chNotifPanel');
        const markAllBtn = document.getElementById('chNotifMarkAll');
        if (!bellBtn || !panel) return;

        bellBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            panel.classList.toggle('hidden');
            if (!panel.classList.contains('hidden')) refreshNotifications();
        });
        document.addEventListener('click', (e) => {
            if (!panel.contains(e.target) && !bellBtn.contains(e.target)) {
                panel.classList.add('hidden');
            }
        });
        if (markAllBtn) {
            markAllBtn.addEventListener('click', async () => {
                await fetch('/api/notifications/read-all', { method: 'POST' });
                refreshNotifications();
            });
        }
    }

    // ====== IN-PLATFORM APPLICATION MODAL ======
    let currentModalJob = null;
    let userResumesCache = [];

    function ensureApplicationModalDom() {
        if (document.getElementById('chApplyModal')) return;
        const wrap = document.createElement('div');
        wrap.id = 'chApplyModal';
        wrap.className = 'fixed inset-0 z-[70] hidden bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6';
        wrap.innerHTML = `
            <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
                <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
                    <div>
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-700 mb-1">
                            <i class="fas fa-shield-alt"></i> Apply Directly on CareerHub
                        </span>
                        <h2 id="chApplyJobTitle" class="text-lg font-extrabold text-slate-900">Job Application</h2>
                        <p id="chApplyJobMeta" class="text-xs text-slate-600"></p>
                    </div>
                    <button type="button" id="chApplyCloseBtn" class="w-9 h-9 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <form id="chApplyForm" class="flex-1 overflow-y-auto p-5 space-y-5">
                    <div id="chApplyError" class="hidden p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold"></div>
                    <div id="chApplySuccess" class="hidden p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-2"></div>

                    <div id="chApplyFieldsWrap" class="space-y-5">
                        <!-- Personal Info -->
                        <section class="space-y-3">
                            <h3 class="text-xs font-extrabold uppercase tracking-wider text-blue-600">1. Personal Information</h3>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label><input id="appFullName" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label><input id="appEmail" type="email" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label><input id="appPhone" required placeholder="+91 98765 43210" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Current Location *</label><input id="appLocation" required placeholder="Bengaluru, India" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">LinkedIn Profile</label><input id="appLinkedin" placeholder="https://linkedin.com/in/..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">GitHub Profile</label><input id="appGithub" placeholder="https://github.com/..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-700 mb-1">Portfolio Website</label><input id="appPortfolio" placeholder="https://..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                            </div>
                        </section>

                        <!-- Education -->
                        <section class="space-y-3">
                            <h3 class="text-xs font-extrabold uppercase tracking-wider text-blue-600">2. Education</h3>
                            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Highest Qualification</label><input id="appQualification" placeholder="B.Tech / MCA" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">University / College</label><input id="appUniversity" placeholder="IIT / NIT / State Univ" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Graduation Year</label><input id="appGradYear" placeholder="2025" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Degree</label><input id="appDegree" placeholder="B.Tech" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Specialization</label><input id="appSpecialization" placeholder="Computer Science" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">CGPA / Percentage</label><input id="appCgpa" placeholder="8.5 CGPA" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                            </div>
                        </section>

                        <!-- Professional -->
                        <section class="space-y-3">
                            <h3 class="text-xs font-extrabold uppercase tracking-wider text-blue-600">3. Professional Information</h3>
                            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Experience Level</label><input id="appExpLevel" placeholder="Fresher / 1-3 Years" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Employment Status</label><input id="appEmpStatus" placeholder="Actively Looking" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Notice Period</label><input id="appNotice" placeholder="Immediate / 30 days" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-700 mb-1">Relevant Skills (comma-separated)</label><input id="appSkills" placeholder="React, Node.js, SQL, Python" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Previous Internship</label><input id="appInternship" placeholder="Company / Role" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Current Salary (Optional)</label><input id="appCurrentSalary" placeholder="₹6 LPA" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                                <div><label class="block text-xs font-semibold text-slate-700 mb-1">Expected Salary</label><input id="appExpectedSalary" placeholder="₹10-14 LPA" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                            </div>
                        </section>

                        <!-- Resume -->
                        <section class="space-y-3">
                            <h3 class="text-xs font-extrabold uppercase tracking-wider text-blue-600">4. Resume (PDF / DOCX, max 5 MB) *</h3>
                            <div id="chResumeList" class="space-y-2"></div>
                            <div class="flex flex-wrap items-center gap-3 p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50">
                                <input id="chResumeFileInput" type="file" accept=".pdf,.doc,.docx" class="text-xs" />
                                <button type="button" id="chUploadResumeBtn" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800">
                                    Upload & Select Resume
                                </button>
                            </div>
                        </section>

                        <!-- Additional -->
                        <section class="space-y-3">
                            <h3 class="text-xs font-extrabold uppercase tracking-wider text-blue-600">5. Additional Details</h3>
                            <div><label class="block text-xs font-semibold text-slate-700 mb-1">Cover Letter</label><textarea id="appCoverLetter" rows="3" placeholder="Brief introduction..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"></textarea></div>
                            <div><label class="block text-xs font-semibold text-slate-700 mb-1">Why do you want this job?</label><textarea id="appMotivation" rows="2" placeholder="Share what excites you about this role..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"></textarea></div>
                            <div><label class="block text-xs font-semibold text-slate-700 mb-1">Additional Information</label><input id="appExtraInfo" placeholder="Availability, certifications, etc." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" /></div>
                            <label class="flex items-center gap-2 text-xs text-slate-700">
                                <input id="appSaveProfile" type="checkbox" checked class="rounded" />
                                Save personal, education, and professional details to my profile for future applications
                            </label>
                            <label class="flex items-center gap-2 text-xs font-semibold text-slate-800">
                                <input id="appConsent" type="checkbox" required class="rounded" />
                                I confirm that all submitted information is accurate and authorize CareerHub to share it with the hiring team for this role. *
                            </label>
                        </section>
                    </div>

                    <div id="chApplyPreviewBox" class="hidden p-4 rounded-xl border border-blue-200 bg-blue-50/50 space-y-2 text-xs text-slate-800"></div>
                </form>

                <div id="chApplyFooter" class="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                    <button type="button" id="chSaveDraftBtn" class="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold text-xs sm:text-sm hover:bg-slate-100">
                        Save as Draft
                    </button>
                    <div class="flex items-center gap-2">
                        <button type="button" id="chPreviewBtn" class="px-4 py-2 rounded-lg border border-blue-600 text-blue-600 font-semibold text-xs sm:text-sm hover:bg-blue-50">
                            Preview Application
                        </button>
                        <button type="submit" form="chApplyForm" id="chSubmitApplyBtn" class="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm shadow-sm">
                            Submit Application
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(wrap);

        document.getElementById('chApplyCloseBtn').addEventListener('click', closeApplicationModal);
        document.getElementById('chUploadResumeBtn').addEventListener('click', handleInlineResumeUpload);
        document.getElementById('chSaveDraftBtn').addEventListener('click', () => submitApplicationForm(true));
        document.getElementById('chPreviewBtn').addEventListener('click', toggleApplicationPreview);
        document.getElementById('chApplyForm').addEventListener('submit', (e) => {
            e.preventDefault();
            submitApplicationForm(false);
        });
    }

    function closeApplicationModal() {
        const modal = document.getElementById('chApplyModal');
        if (modal) modal.classList.add('hidden');
        currentModalJob = null;
    }

    async function loadUserResumes() {
        const host = document.getElementById('chResumeList');
        if (!host) return;
        const res = await fetch('/api/resumes', { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const data = await res.json();
        userResumesCache = data.resumes || [];
        if (!userResumesCache.length) {
            host.innerHTML = '<p class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">No resumes uploaded yet. Upload a PDF/DOCX below.</p>';
            return;
        }
        host.innerHTML = userResumesCache.map((r, idx) => `
            <label class="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs">
                <span class="flex items-center gap-2 min-w-0">
                    <input type="radio" name="selectedResumeId" value="${escapeSafe(r.id)}" ${(r.is_default || idx === 0) ? 'checked' : ''} />
                    <span class="font-semibold text-slate-800 truncate">${escapeSafe(r.file_name)}</span>
                    ${r.is_default ? '<span class="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-bold">Default</span>' : ''}
                </span>
                <span class="flex items-center gap-2 shrink-0">
                    <a href="${escapeSafe(r.signedDownloadUrl)}&preview=1" target="_blank" rel="noopener" class="text-blue-600 hover:underline font-semibold">Preview</a>
                    <a href="${escapeSafe(r.signedDownloadUrl)}" class="text-slate-600 hover:underline">Download</a>
                </span>
            </label>
        `).join('');
    }

    async function handleInlineResumeUpload() {
        const input = document.getElementById('chResumeFileInput');
        const errBox = document.getElementById('chApplyError');
        if (!input || !input.files || !input.files[0]) {
            if (errBox) { errBox.textContent = 'Select a PDF or DOCX file first.'; errBox.classList.remove('hidden'); }
            return;
        }
        const file = input.files[0];
        if (file.size > 5 * 1024 * 1024) {
            if (errBox) { errBox.textContent = 'Resume file must be 5 MB or smaller.'; errBox.classList.remove('hidden'); }
            return;
        }
        const base64Content = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        const res = await fetch('/api/resumes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fileName: file.name, fileType: file.type, base64Content, makeDefault: true })
        });
        const data = await res.json();
        if (!res.ok) {
            if (errBox) { errBox.textContent = data.error || 'Resume upload failed.'; errBox.classList.remove('hidden'); }
            return;
        }
        if (errBox) errBox.classList.add('hidden');
        input.value = '';
        await loadUserResumes();
    }

    function collectFormPayload() {
        const v = (id) => (document.getElementById(id)?.value || '').trim();
        const selectedResume = document.querySelector('input[name="selectedResumeId"]:checked')?.value || null;
        return {
            resumeId: selectedResume,
            saveToProfile: Boolean(document.getElementById('appSaveProfile')?.checked),
            submittedData: {
                personal: {
                    fullName: v('appFullName'),
                    email: v('appEmail'),
                    phone: v('appPhone'),
                    location: v('appLocation'),
                    linkedin: v('appLinkedin'),
                    github: v('appGithub'),
                    portfolio: v('appPortfolio')
                },
                education: {
                    highestQualification: v('appQualification'),
                    university: v('appUniversity'),
                    graduationYear: v('appGradYear'),
                    degree: v('appDegree'),
                    specialization: v('appSpecialization'),
                    cgpa: v('appCgpa')
                },
                professional: {
                    experienceLevel: v('appExpLevel'),
                    employmentStatus: v('appEmpStatus'),
                    noticePeriod: v('appNotice'),
                    skills: v('appSkills').split(',').map((s) => s.trim()).filter(Boolean),
                    previousInternship: v('appInternship'),
                    currentSalary: v('appCurrentSalary'),
                    expectedSalary: v('appExpectedSalary')
                },
                coverLetter: v('appCoverLetter'),
                whyThisJob: v('appMotivation'),
                additionalInfo: v('appExtraInfo'),
                consentAccepted: Boolean(document.getElementById('appConsent')?.checked)
            }
        };
    }

    function toggleApplicationPreview() {
        const box = document.getElementById('chApplyPreviewBox');
        const fields = document.getElementById('chApplyFieldsWrap');
        const btn = document.getElementById('chPreviewBtn');
        if (!box || !fields || !btn) return;
        const showingPreview = !box.classList.contains('hidden');
        if (showingPreview) {
            box.classList.add('hidden');
            fields.classList.remove('hidden');
            btn.textContent = 'Preview Application';
            return;
        }
        const payload = collectFormPayload();
        const p = payload.submittedData.personal;
        const r = userResumesCache.find((x) => x.id === payload.resumeId);
        box.innerHTML = `
            <h4 class="font-extrabold text-sm text-slate-900">Application Preview</h4>
            <p><strong>Candidate:</strong> ${escapeSafe(p.fullName)} (${escapeSafe(p.email)} • ${escapeSafe(p.phone)})</p>
            <p><strong>Location:</strong> ${escapeSafe(p.location)}</p>
            <p><strong>Skills:</strong> ${escapeSafe(payload.submittedData.professional.skills.join(', ') || 'None specified')}</p>
            <p><strong>Resume:</strong> ${escapeSafe(r ? r.file_name : 'Not selected')}</p>
            <p><strong>Motivation:</strong> ${escapeSafe(payload.submittedData.whyThisJob || '—')}</p>
        `;
        fields.classList.add('hidden');
        box.classList.remove('hidden');
        btn.textContent = 'Back to Edit';
    }

    async function submitApplicationForm(isDraft) {
        if (!currentModalJob) return;
        const errBox = document.getElementById('chApplyError');
        const okBox = document.getElementById('chApplySuccess');
        if (errBox) errBox.classList.add('hidden');

        const payload = collectFormPayload();
        if (payload.saveToProfile) {
            fetch('/api/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fullName: payload.submittedData.personal.fullName,
                    phone: payload.submittedData.personal.phone,
                    location: payload.submittedData.personal.location,
                    linkedin: payload.submittedData.personal.linkedin,
                    github: payload.submittedData.personal.github,
                    portfolio: payload.submittedData.personal.portfolio,
                    education: payload.submittedData.education,
                    skills: payload.submittedData.professional.skills,
                    experience: {
                        level: payload.submittedData.professional.experienceLevel,
                        employmentStatus: payload.submittedData.professional.employmentStatus,
                        previousInternship: payload.submittedData.professional.previousInternship,
                        currentSalary: payload.submittedData.professional.currentSalary,
                        expectedSalary: payload.submittedData.professional.expectedSalary,
                        noticePeriod: payload.submittedData.professional.noticePeriod
                    },
                    defaultCoverLetter: payload.submittedData.coverLetter
                })
            }).catch(() => {});
        }

        const res = await fetch('/api/applications', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jobId: currentModalJob.id,
                jobSnapshot: {
                    title: currentModalJob.title,
                    company: currentModalJob.company,
                    company_id: currentModalJob.company_id || '',
                    location: currentModalJob.location,
                    logo: currentModalJob.logo || '',
                    salary: currentModalJob.salary || 'Not Disclosed',
                    type: currentModalJob.type || 'Full-Time',
                    source: currentModalJob.source || 'CareerHub Direct',
                    description: currentModalJob.description || ''
                },
                applicationType: 'internal',
                resumeId: payload.resumeId,
                submittedData: payload.submittedData,
                isDraft
            })
        });
        const data = await res.json();
        if (!res.ok) {
            if (errBox) {
                errBox.textContent = data.error || 'Could not save application.';
                errBox.classList.remove('hidden');
            }
            return;
        }

        document.getElementById('chApplyFieldsWrap')?.classList.add('hidden');
        document.getElementById('chApplyPreviewBox')?.classList.add('hidden');
        document.getElementById('chApplyFooter')?.classList.add('hidden');
        if (okBox) {
            okBox.classList.remove('hidden');
            okBox.innerHTML = `
                <h4 class="font-extrabold text-base">${isDraft ? 'Draft Saved!' : 'Application Submitted Successfully!'}</h4>
                <p class="text-xs">Application ID: <strong class="font-mono">${escapeSafe(data.application.id)}</strong></p>
                <div class="flex flex-wrap gap-2 pt-2">
                    <a href="application.html?id=${encodeURIComponent(data.application.id)}" class="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
                        View Application & Timeline
                    </a>
                    <button type="button" onclick="document.getElementById('chApplyCloseBtn').click()" class="px-4 py-2 rounded-lg border border-emerald-400 text-emerald-800 text-xs font-semibold">
                        Back to Jobs
                    </button>
                </div>
            `;
        }
        notifyListeners('application:created', data);
    }

    async function openInternalApplicationModal(job) {
        const meRes = await fetch('/api/auth/me', { headers: { Accept: 'application/json' } });
        const me = await meRes.json().catch(() => ({ authenticated: false }));
        if (!me.authenticated) {
            window.location.href = `login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
            return;
        }

        ensureApplicationModalDom();
        currentModalJob = job;

        document.getElementById('chApplyFieldsWrap')?.classList.remove('hidden');
        document.getElementById('chApplyPreviewBox')?.classList.add('hidden');
        document.getElementById('chApplyFooter')?.classList.remove('hidden');
        document.getElementById('chApplyError')?.classList.add('hidden');
        document.getElementById('chApplySuccess')?.classList.add('hidden');
        document.getElementById('chPreviewBtn').textContent = 'Preview Application';
        document.getElementById('chApplyJobTitle').textContent = job.title;
        document.getElementById('chApplyJobMeta').textContent = `${job.company} • ${job.location} • ${job.salary || 'Competitive'}`;

        const profRes = await fetch('/api/profile', { headers: { Accept: 'application/json' } });
        if (profRes.ok) {
            const { profile } = await profRes.json();
            const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
            set('appFullName', profile.fullName || me.user?.name);
            set('appEmail', profile.email || me.user?.email);
            set('appPhone', profile.phone);
            set('appLocation', profile.location);
            set('appLinkedin', profile.linkedin);
            set('appGithub', profile.github);
            set('appPortfolio', profile.portfolio);
            set('appQualification', profile.education?.highestQualification);
            set('appUniversity', profile.education?.university);
            set('appGradYear', profile.education?.graduationYear);
            set('appDegree', profile.education?.degree);
            set('appSpecialization', profile.education?.specialization);
            set('appCgpa', profile.education?.cgpa);
            set('appExpLevel', profile.experience?.level);
            set('appEmpStatus', profile.experience?.employmentStatus);
            set('appNotice', profile.experience?.noticePeriod);
            set('appSkills', (profile.skills || []).join(', '));
            set('appInternship', profile.experience?.previousInternship);
            set('appCurrentSalary', profile.experience?.currentSalary);
            set('appExpectedSalary', profile.experience?.expectedSalary);
            set('appCoverLetter', profile.defaultCoverLetter);
        }

        await loadUserResumes();
        document.getElementById('chApplyModal').classList.remove('hidden');
    }

    window.CareerHubPlatform = {
        connectRealtime,
        refreshNotifications,
        openInternalApplicationModal,
        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        }
    };

    document.addEventListener('DOMContentLoaded', async () => {
        initNotificationDrawer();
        try {
            const res = await fetch('/api/auth/me', { headers: { Accept: 'application/json' } });
            const me = await res.json();
            if (me.authenticated) {
                connectRealtime();
                refreshNotifications();
                const recLink = document.getElementById('chRecruiterNavLink');
                if (recLink && ['employer', 'recruiter', 'admin'].includes(me.user?.role)) {
                    recLink.classList.remove('hidden');
                }
                const admLink = document.getElementById('chAdminNavLink');
                if (admLink && me.user?.role === 'admin') {
                    admLink.classList.remove('hidden');
                }
            }
        } catch {}
    });
})();
