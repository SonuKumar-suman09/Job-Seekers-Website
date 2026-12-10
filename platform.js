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
            list.innerHTML = '<div class="p-5 text-xs text-slate-500 text-center bg-white">No notifications yet.</div>';
            return;
        }
        list.innerHTML = notifications.slice(0, 20).map((n) => `
            <div class="p-3.5 border-b border-slate-100 ${n.is_read ? 'bg-white' : 'bg-blue-50/50 border-l-2 border-l-blue-600'} hover:bg-slate-50 transition">
                <div class="flex items-start justify-between gap-2">
                    <p class="text-xs font-bold text-slate-900">${escapeSafe(n.title)}</p>
                    ${!n.is_read ? `<button type="button" data-mark-read="${escapeSafe(n.id)}" class="text-[11px] font-semibold text-blue-600 hover:underline shrink-0">Mark read</button>` : ''}
                </div>
                <p class="text-xs text-slate-600 mt-1 leading-relaxed">${escapeSafe(n.message)}</p>
                <div class="flex items-center justify-between mt-2">
                    <span class="text-[10px] text-slate-400">${new Date(n.created_at).toLocaleString('en-IN')}</span>
                    ${n.application_id ? `<a href="application.html?id=${encodeURIComponent(n.application_id)}" class="text-[11px] font-semibold text-blue-600 hover:underline">View Application →</a>` : ''}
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

    // ====== 5-STEP GUIDED IN-PLATFORM APPLICATION WIZARD ======
    const WIZARD_STEPS = [
        { num: 1, short: 'Personal', title: 'Personal Information', subtitle: 'Tell us about yourself' },
        { num: 2, short: 'Education & Pro', title: 'Education & Professional Details', subtitle: 'Academic background, experience & skills' },
        { num: 3, short: 'Resume & Docs', title: 'Resume & Documents', subtitle: 'Upload or select your resume (PDF, DOC, DOCX)' },
        { num: 4, short: 'Job Questions', title: 'Job-Specific Questions', subtitle: 'Role alignment, compensation & screening' },
        { num: 5, short: 'Review & Submit', title: 'Review & Submit', subtitle: 'Verify all details before final submission' }
    ];

    let currentModalJob = null;
    let userResumesCache = [];
    let currentStep = 1;
    let autoSaveTimer = null;
    let isSubmittingWizard = false;
    let wizardState = createEmptyWizardState();

    function createEmptyWizardState() {
        return {
            personal: { fullName: '', email: '', phone: '', location: '', linkedin: '', github: '', portfolio: '' },
            education: { highestQualification: 'B.Tech', university: '', degree: '', specialization: '', graduationYear: '2025', cgpa: '' },
            professional: { experienceLevel: 'Fresher', employmentStatus: 'Actively Looking', skills: [], workExperienceSummary: '', previousInternship: '' },
            resumeId: null,
            coverLetter: '',
            coverLetterFileName: '',
            questions: { whyThisJob: '', relevantExperience: '', expectedSalary: '', noticePeriod: 'Immediate', workModePreference: 'Hybrid', screeningAnswers: {} },
            saveToProfile: true,
            consentAccepted: false
        };
    }

    function ensureApplicationModalDom() {
        if (document.getElementById('chApplyModal')) return;
        const wrap = document.createElement('div');
        if (!document.getElementById('ch-wizard-theme')) {
            const st = document.createElement('style');
            st.id = 'ch-wizard-theme';
            st.textContent = `
                #chApplyModal input:not([type="checkbox"]):not([type="radio"]),
                #chApplyModal select,
                #chApplyModal textarea {
                    background-color: #0B152A !important;
                    color: #F8FAFC !important;
                    border-color: #263653 !important;
                }
                #chApplyModal input::placeholder,
                #chApplyModal textarea::placeholder {
                    color: #8291AA !important;
                    opacity: 1;
                }
                #chApplyModal input:not([type="checkbox"]):not([type="radio"]):focus,
                #chApplyModal select:focus,
                #chApplyModal textarea:focus {
                    border-color: #3978F6 !important;
                    box-shadow: 0 0 0 3px rgba(57, 120, 246, 0.2) !important;
                    outline: none !important;
                }
                #chApplyModal select option {
                    background-color: #0B152A;
                    color: #F8FAFC;
                }
                #chApplyModal input[type="checkbox"],
                #chApplyModal input[type="radio"] {
                    accent-color: #3978F6;
                }
                #chWizardBody::-webkit-scrollbar { width: 8px; }
                #chWizardBody::-webkit-scrollbar-track { background: #0B152A; }
                #chWizardBody::-webkit-scrollbar-thumb { background: #263653; border-radius: 9999px; }
                #chWizardBody::-webkit-scrollbar-thumb:hover { background: #3978F6; }
                #chWizardIndicators::-webkit-scrollbar { height: 4px; }
                #chWizardIndicators::-webkit-scrollbar-thumb { background: #263653; border-radius: 9999px; }
                @keyframes chStepFade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
                #chApplyModal .ch-step:not(.hidden) { animation: chStepFade 0.18s ease-out; }
            `;
            document.head.appendChild(st);
        }

        wrap.id = 'chApplyModal';
        wrap.className = 'fixed inset-0 z-[70] hidden bg-[#080F20]/85 backdrop-blur-md flex items-center justify-center p-0 sm:p-4 md:p-6';
        wrap.innerHTML = `
            <div class="bg-[#101B33] text-[#F8FAFC] w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-3xl sm:rounded-2xl shadow-2xl border border-[#263653] flex flex-col overflow-hidden transition-all duration-200">
                <!-- Header + Progress -->
                <div class="px-4 sm:px-6 pt-4 pb-3.5 border-b border-[#263653] bg-[#0B152A]/60 shrink-0 space-y-3">
                    <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2 mb-1">
                                <span id="chWizardStepPill" class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#3978F6]/20 text-[#3978F6] border border-[#3978F6]/30">Step 1 of 5</span>
                                <span id="chWizardRestoredBadge" class="hidden px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">Draft Restored</span>
                            </div>
                            <h2 id="chApplyJobTitle" class="text-base sm:text-lg font-extrabold text-[#F8FAFC] truncate">Apply for Role</h2>
                            <p id="chApplyJobMeta" class="text-xs text-[#A7B4CC] truncate mt-0.5"></p>
                        </div>
                        <button type="button" id="chApplyCloseBtn" aria-label="Close application wizard" class="w-9 h-9 rounded-xl border border-[#263653] bg-[#14213D] text-[#A7B4CC] hover:text-[#F8FAFC] hover:border-[#3978F6]/60 flex items-center justify-center shrink-0 transition">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>

                    <!-- 5-Segment Progress Bar -->
                    <div id="chWizardBars" class="grid grid-cols-5 gap-1.5"></div>

                    <!-- Step Indicators -->
                    <div id="chWizardIndicators" class="flex items-center justify-between gap-1.5 overflow-x-auto pb-0.5"></div>
                </div>

                <!-- Step Body -->
                <div id="chWizardBody" class="flex-1 overflow-y-auto p-4 sm:p-6 pb-6 space-y-4 bg-[#101B33]">
                    <div id="chApplyError" role="alert" class="hidden p-3.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 text-[#EF4444] text-xs font-semibold"></div>
                    <div id="chApplySuccess" class="hidden"></div>

                    <div id="chWizardStepHeader" class="pb-3 border-b border-[#263653]">
                        <p id="chWizardStepEyebrow" class="text-[11px] font-extrabold uppercase tracking-wider text-[#3978F6]"></p>
                        <h3 id="chWizardStepHeading" class="text-base sm:text-lg font-bold text-[#F8FAFC] mt-0.5"></h3>
                    </div>

                    <!-- Step 1: Personal -->
                    <div id="chStep1" class="ch-step space-y-3">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Full Name <span class="text-[#EF4444]">*</span></label><input id="wizFullName" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="Your full name" /></div>
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Email Address <span class="text-[#EF4444]">*</span></label><input id="wizEmail" type="email" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="you@example.com" /></div>
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Phone Number <span class="text-[#EF4444]">*</span></label><input id="wizPhone" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="+91 98765 43210" /></div>
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Current Location <span class="text-[#EF4444]">*</span></label><input id="wizLocation" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="Bengaluru, Karnataka" /></div>
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">LinkedIn Profile <span class="text-[#8291AA] font-normal">(Optional)</span></label><input id="wizLinkedin" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="https://linkedin.com/in/..." /></div>
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">GitHub Profile <span class="text-[#8291AA] font-normal">(Optional)</span></label><input id="wizGithub" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="https://github.com/..." /></div>
                            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Portfolio Website <span class="text-[#8291AA] font-normal">(Optional)</span></label><input id="wizPortfolio" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="https://yourportfolio.dev" /></div>
                        </div>
                    </div>

                    <!-- Step 2: Education & Professional -->
                    <div id="chStep2" class="ch-step hidden space-y-4">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                                <label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Highest Education <span class="text-[#EF4444]">*</span></label>
                                <select id="wizQualification" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]">
                                    <option value="B.Tech">B.Tech</option><option value="B.E.">B.E.</option><option value="BCA">BCA</option><option value="MCA">MCA</option>
                                    <option value="M.Tech">M.Tech</option><option value="B.Sc">B.Sc</option><option value="M.Sc">M.Sc</option><option value="MBA">MBA</option>
                                    <option value="Diploma">Diploma</option><option value="Other">Other</option>
                                </select>
                            </div>
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">College / University <span class="text-[#EF4444]">*</span></label><input id="wizUniversity" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="IIT / NIT / University Name" /></div>
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Degree</label><input id="wizDegree" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="B.Tech in CSE" /></div>
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Specialization</label><input id="wizSpecialization" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="Computer Science / AI" /></div>
                            <div>
                                <label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Graduation Year</label>
                                <select id="wizGradYear" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]">
                                    <option value="2028">2028</option><option value="2027">2027</option><option value="2026">2026</option>
                                    <option value="2025">2025</option><option value="2024">2024</option><option value="2023">2023</option><option value="2022">2022 or earlier</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Experience Level <span class="text-[#EF4444]">*</span></label>
                                <select id="wizExpLevel" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]">
                                    <option value="Fresher">Fresher (0 Years)</option><option value="Internship">Internship</option>
                                    <option value="0–1 Years">0–1 Years</option><option value="0–2 Years">0–2 Years</option>
                                    <option value="1–3 Years">1–3 Years</option><option value="3–5 Years">3–5 Years</option>
                                    <option value="5–8 Years">5–8 Years</option><option value="8+ Years">8+ Years</option>
                                </select>
                            </div>
                            <div class="sm:col-span-2">
                                <label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Current Employment Status</label>
                                <select id="wizEmpStatus" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]">
                                    <option value="Student / Fresher">Student / Fresher</option>
                                    <option value="Actively Looking">Actively Looking</option>
                                    <option value="Employed - Open to Offers">Employed - Open to Offers</option>
                                    <option value="Immediate Joiner">Immediate Joiner</option>
                                </select>
                            </div>
                        </div>

                        <!-- Interactive Skills Chips -->
                        <div class="space-y-2.5 p-4 rounded-xl bg-[#14213D] border border-[#263653]">
                            <label class="block text-xs font-semibold text-[#A7B4CC]">Technical Skills <span class="text-[#EF4444]">*</span></label>
                            <div id="wizSkillsChips" class="flex flex-wrap gap-1.5"></div>
                            <div class="flex gap-2">
                                <input id="wizSkillInput" class="flex-1 px-3.5 py-2 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="Type a skill (e.g. React, Python) and press Add" />
                                <button type="button" id="wizAddSkillBtn" class="px-4 py-2 rounded-xl bg-[#3978F6] hover:bg-[#2563EB] text-white text-xs font-bold transition shrink-0">Add</button>
                            </div>
                            <div class="flex flex-wrap gap-1.5 pt-1" id="wizQuickSkills">
                                ${['React', 'Node.js', 'Python', 'Java', 'SQL', 'TypeScript', 'AWS', 'Machine Learning'].map((sk) =>
                                    `<button type="button" data-quick-skill="${sk}" class="px-2.5 py-1 rounded-full bg-[#0B152A] hover:bg-[#3978F6]/20 text-[#A7B4CC] hover:text-[#F8FAFC] text-[11px] font-semibold border border-[#263653] hover:border-[#3978F6]/50 transition">+ ${sk}</button>`
                                ).join('')}
                            </div>
                        </div>

                        <!-- Relevant Work Experience (hidden for Fresher/Internship) -->
                        <div id="wizExpSummaryWrap" class="hidden">
                            <label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Relevant Work Experience</label>
                            <textarea id="wizWorkExp" rows="3" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="Summarize your past roles, key projects, and measurable impact..."></textarea>
                        </div>
                    </div>

                    <!-- Step 3: Resume & Documents -->
                    <div id="chStep3" class="ch-step hidden space-y-4">
                        <div id="wizDropZone" class="p-6 rounded-2xl border-2 border-dashed border-[#3978F6]/60 bg-[#14213D]/60 hover:bg-[#14213D] hover:border-[#3978F6] transition text-center cursor-pointer space-y-2.5">
                            <div class="w-11 h-11 rounded-full bg-[#3978F6]/15 text-[#3978F6] border border-[#3978F6]/30 flex items-center justify-center mx-auto"><i class="fas fa-cloud-upload-alt text-lg"></i></div>
                            <p class="text-sm font-bold text-[#F8FAFC]">Drag &amp; drop your resume here, or click to browse</p>
                            <p class="text-xs text-[#A7B4CC]">PDF, DOC, or DOCX • Maximum 5 MB • Private signed storage</p>
                            <input id="chResumeFileInput" type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" class="hidden" />
                        </div>

                        <!-- Live Upload State Card (Selected / Uploading / Success / Error + Retry) -->
                        <div id="wizUploadStatusCard" class="hidden"></div>

                        <div class="space-y-2.5">
                            <h4 class="text-xs font-bold uppercase tracking-wider text-[#A7B4CC]">Your Saved Resumes</h4>
                            <div id="chResumeList" class="space-y-2"></div>
                        </div>

                        <div class="space-y-2 pt-3 border-t border-[#263653]">
                            <div class="flex items-center justify-between">
                                <label class="block text-xs font-semibold text-[#A7B4CC]">Cover Letter <span class="text-[#8291AA] font-normal">(Optional)</span></label>
                                <label class="text-xs font-semibold text-[#3978F6] hover:underline cursor-pointer">
                                    <i class="fas fa-paperclip mr-1"></i>Attach cover letter
                                    <input id="wizCoverFile" type="file" accept=".pdf,.doc,.docx,.txt" class="hidden" />
                                </label>
                            </div>
                            <p id="wizCoverFileName" class="hidden text-xs text-[#10B981] font-semibold"></p>
                            <textarea id="wizCoverLetter" rows="3" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="Optional note to the hiring manager..."></textarea>
                        </div>
                    </div>

                    <!-- Step 4: Job-Specific Questions -->
                    <div id="chStep4" class="ch-step hidden space-y-4">
                        <div>
                            <label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Why are you interested in this position? <span class="text-[#EF4444]">*</span></label>
                            <textarea id="wizWhyJob" rows="3" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="Share what excites you about this role and company..."></textarea>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">What relevant skills or experience do you have? <span class="text-[#EF4444]">*</span></label>
                            <textarea id="wizRelExp" rows="3" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="Highlight projects, internships, or production experience matching this job..."></textarea>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Expected Salary (INR)</label><input id="wizExpectedSalary" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" placeholder="e.g. ₹10–14 LPA" /></div>
                            <div>
                                <label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">Notice Period / Availability</label>
                                <select id="wizNoticePeriod" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]">
                                    <option value="Immediate">Immediate</option><option value="15 Days">15 Days</option>
                                    <option value="30 Days">30 Days</option><option value="60 Days">60 Days</option><option value="90 Days">90 Days</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-[#A7B4CC] mb-2">Work Mode Preference</label>
                            <div class="flex flex-wrap gap-2" id="wizWorkModeRadios">
                                ${['Remote', 'Hybrid', 'Work from Office', 'Flexible'].map((m) => `
                                    <label class="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#263653] bg-[#14213D] hover:border-[#3978F6]/60 text-xs font-semibold text-[#F8FAFC] cursor-pointer transition">
                                        <input type="radio" name="wizWorkMode" value="${m}" /> ${m}
                                    </label>
                                `).join('')}
                            </div>
                        </div>
                        <div id="wizCustomScreeningWrap" class="space-y-3"></div>
                    </div>

                    <!-- Step 5: Review & Submit -->
                    <div id="chStep5" class="ch-step hidden space-y-4 pb-2">
                        <div id="wizReviewSummary" class="space-y-3"></div>
                        <label class="flex items-start gap-2.5 text-xs text-[#A7B4CC] pt-1 cursor-pointer">
                            <input id="wizSaveProfile" type="checkbox" checked class="mt-0.5 rounded" />
                            <span>Save my personal, education, and skills information to my CareerHub profile for future applications.</span>
                        </label>
                        <label class="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#14213D] border border-[#3978F6]/40 text-xs font-semibold text-[#F8FAFC] cursor-pointer">
                            <input id="wizConsent" type="checkbox" class="mt-0.5 rounded" />
                            <span>I confirm that all information provided in this application is accurate and complete. <span class="text-[#EF4444]">*</span></span>
                        </label>
                    </div>
                </div>

                <!-- Sticky Footer -->
                <div id="chApplyFooter" class="px-4 sm:px-6 py-3.5 border-t border-[#263653] bg-[#0B152A] shrink-0 space-y-2.5">
                    <div class="flex items-center justify-between text-[11px]">
                        <span id="chDraftStatusText" class="text-[#8291AA] font-medium">Draft saved automatically</span>
                        <span id="chProgressBadge" class="px-2.5 py-0.5 rounded-full bg-[#3978F6]/15 text-[#3978F6] border border-[#3978F6]/30 font-bold">Progress 20%</span>
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <button type="button" id="chWizBackBtn" class="hidden px-4 py-2.5 rounded-xl border border-[#263653] bg-[#14213D] text-[#F8FAFC] font-semibold text-xs sm:text-sm hover:border-[#3978F6]/60 transition">
                                ← Back
                            </button>
                            <button type="button" id="chSaveDraftBtn" class="px-3.5 py-2.5 rounded-xl border border-[#263653] bg-[#14213D] text-[#A7B4CC] hover:text-[#F8FAFC] font-semibold text-xs sm:text-sm hover:border-[#3978F6]/60 transition">
                                Save Draft
                            </button>
                        </div>
                        <div class="flex items-center gap-2 ml-auto">
                            <button type="button" id="chWizNextBtn" class="px-5 py-2.5 rounded-xl bg-[#3978F6] hover:bg-[#2563EB] text-white font-bold text-xs sm:text-sm shadow-sm transition disabled:opacity-50">
                                Continue →
                            </button>
                            <button type="button" id="chWizSubmitBtn" class="hidden px-5 py-2.5 rounded-xl bg-[#3978F6] hover:bg-[#2563EB] text-white font-bold text-xs sm:text-sm shadow-sm transition disabled:opacity-50">
                                Submit Application
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(wrap);

        // Bind events
        document.getElementById('chApplyCloseBtn').addEventListener('click', closeApplicationModal);
        document.getElementById('chWizBackBtn').addEventListener('click', () => goToStep(currentStep - 1, false));
        document.getElementById('chWizNextBtn').addEventListener('click', () => {
            syncDomToState();
            if (validateStep(currentStep)) {
                scheduleAutoDraftSave();
                goToStep(currentStep + 1, false);
            }
        });
        document.getElementById('chSaveDraftBtn').addEventListener('click', () => {
            syncDomToState();
            submitApplicationForm(true, false);
        });
        document.getElementById('chWizSubmitBtn').addEventListener('click', () => {
            syncDomToState();
            if (validateStep(5)) submitApplicationForm(false, false);
        });

        // Skills builder
        const addSkillFromInput = () => {
            const inp = document.getElementById('wizSkillInput');
            const val = (inp?.value || '').trim();
            if (!val) return;
            if (!wizardState.professional.skills.some((s) => s.toLowerCase() === val.toLowerCase())) {
                wizardState.professional.skills.push(val);
                renderSkillChips();
                scheduleAutoDraftSave();
            }
            inp.value = '';
        };
        document.getElementById('wizAddSkillBtn').addEventListener('click', addSkillFromInput);
        document.getElementById('wizSkillInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); addSkillFromInput(); }
        });
        document.querySelectorAll('[data-quick-skill]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const sk = btn.getAttribute('data-quick-skill');
                if (sk && !wizardState.professional.skills.some((s) => s.toLowerCase() === sk.toLowerCase())) {
                    wizardState.professional.skills.push(sk);
                    renderSkillChips();
                    scheduleAutoDraftSave();
                }
            });
        });

        // Experience level conditional field
        document.getElementById('wizExpLevel').addEventListener('change', (e) => {
            const isFresher = e.target.value === 'Fresher' || e.target.value === 'Internship';
            document.getElementById('wizExpSummaryWrap').classList.toggle('hidden', isFresher);
        });

        // Drag & drop + file input
        const dropZone = document.getElementById('wizDropZone');
        const fileInp = document.getElementById('chResumeFileInput');
        dropZone.addEventListener('click', () => fileInp.click());
        dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('border-blue-600', 'bg-blue-100/50'); });
        dropZone.addEventListener('dragleave', () => { dropZone.classList.remove('border-blue-600', 'bg-blue-100/50'); });
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('border-blue-600', 'bg-blue-100/50');
            if (e.dataTransfer?.files?.[0]) handleResumeFile(e.dataTransfer.files[0]);
        });
        fileInp.addEventListener('change', () => {
            const f = fileInp.files?.[0];
            fileInp.value = '';
            if (f) handleResumeFile(f);
        });

        // Optional cover letter file
        document.getElementById('wizCoverFile').addEventListener('change', (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            wizardState.coverLetterFileName = f.name;
            const lbl = document.getElementById('wizCoverFileName');
            lbl.textContent = `Attached: ${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`;
            lbl.classList.remove('hidden');
            scheduleAutoDraftSave();
        });

        // Auto-save on input changes
        document.getElementById('chWizardBody').addEventListener('input', () => {
            syncDomToState();
            scheduleAutoDraftSave();
        });
    }

    function closeApplicationModal() {
        const modal = document.getElementById('chApplyModal');
        if (modal) modal.classList.add('hidden');
        clearTimeout(autoSaveTimer);
        currentModalJob = null;
    }

    function renderWizardChrome() {
        const meta = WIZARD_STEPS[currentStep - 1];
        document.getElementById('chWizardStepPill').textContent = `Step ${currentStep} of 5`;
        document.getElementById('chWizardStepEyebrow').textContent = meta.title.toUpperCase();
        document.getElementById('chWizardStepHeading').textContent = meta.subtitle;

        const pct = currentStep * 20;
        document.getElementById('chProgressBadge').textContent = `Progress ${pct}%`;

        document.getElementById('chWizardBars').innerHTML = WIZARD_STEPS.map((s) => `
            <div class="h-1.5 rounded-full transition-all duration-300 ${s.num < currentStep ? 'bg-[#10B981]' : s.num === currentStep ? 'bg-[#3978F6]' : 'bg-[#263653]'}"></div>
        `).join('');

        document.getElementById('chWizardIndicators').innerHTML = WIZARD_STEPS.map((s) => {
            const done = s.num < currentStep;
            const active = s.num === currentStep;
            return `
                <button type="button" data-jump-step="${s.num}" ${s.num <= currentStep ? '' : 'disabled'}
                    class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition border ${active ? 'bg-[#3978F6]/15 text-[#F8FAFC] border-[#3978F6]/40' : done ? 'text-[#10B981] hover:bg-[#10B981]/10 border-transparent' : 'text-[#8291AA] border-transparent cursor-default'}">
                    <span class="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${done ? 'bg-[#10B981] text-white' : active ? 'bg-[#3978F6] text-white' : 'bg-[#14213D] text-[#8291AA] border border-[#263653]'}">
                        ${done ? '✓' : s.num}
                    </span>
                    <span class="hidden sm:inline">${s.short}</span>
                </button>
            `;
        }).join('');

        document.querySelectorAll('[data-jump-step]').forEach((b) => {
            b.addEventListener('click', () => {
                const target = Number(b.getAttribute('data-jump-step'));
                if (target < currentStep) {
                    syncDomToState();
                    goToStep(target, false);
                }
            });
        });

        for (let i = 1; i <= 5; i++) {
            document.getElementById(`chStep${i}`)?.classList.toggle('hidden', i !== currentStep);
        }
        document.getElementById('chWizBackBtn').classList.toggle('hidden', currentStep === 1);
        document.getElementById('chWizNextBtn').classList.toggle('hidden', currentStep === 5);
        document.getElementById('chWizSubmitBtn').classList.toggle('hidden', currentStep !== 5);
    }

    function goToStep(step, skipReview = false) {
        currentStep = Math.max(1, Math.min(5, step));
        document.getElementById('chApplyError')?.classList.add('hidden');
        if (currentStep === 5 && !skipReview) renderReviewSummary();
        renderWizardChrome();
        const body = document.getElementById('chWizardBody');
        if (body) body.scrollTop = 0;
    }

    function showWizardError(msg) {
        const box = document.getElementById('chApplyError');
        if (!box) return;
        box.textContent = msg;
        box.classList.remove('hidden');
        document.getElementById('chWizardBody')?.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function validateStep(step) {
        if (step === 1) {
            const p = wizardState.personal;
            if (!p.fullName || !p.email || !p.phone || !p.location) {
                showWizardError('Please fill in Full Name, Email Address, Phone Number, and Current Location.');
                return false;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) {
                showWizardError('Please enter a valid email address.');
                return false;
            }
            if (p.phone.replace(/\D/g, '').length < 8) {
                showWizardError('Please enter a valid phone number (at least 8 digits).');
                return false;
            }
        } else if (step === 2) {
            if (!wizardState.education.highestQualification || !wizardState.education.university) {
                showWizardError('Please enter your Highest Education and College / University.');
                return false;
            }
            if (wizardState.professional.skills.length === 0) {
                showWizardError('Please add at least one technical skill.');
                return false;
            }
        } else if (step === 3) {
            if (isUploadingResume) {
                showWizardError('Please wait for your resume upload to finish.');
                return false;
            }
            if (!wizardState.resumeId) {
                showWizardError('Please upload or select a resume before continuing.');
                return false;
            }
        } else if (step === 4) {
            if (!wizardState.questions.whyThisJob || !wizardState.questions.relevantExperience) {
                showWizardError('Please answer why you are interested in this position and your relevant skills/experience.');
                return false;
            }
            const customQs = Array.isArray(currentModalJob?.screeningQuestions) ? currentModalJob.screeningQuestions : [];
            for (let idx = 0; idx < customQs.length; idx++) {
                const q = customQs[idx];
                if (q.required && !String(wizardState.questions.screeningAnswers[`q_${idx}`] || '').trim()) {
                    showWizardError(`Please answer required screening question: "${q.question || q.label}"`);
                    return false;
                }
            }
        } else if (step === 5) {
            if (!wizardState.consentAccepted) {
                showWizardError('Please confirm the accuracy declaration checkbox before submitting.');
                return false;
            }
        }
        return true;
    }

    function renderSkillChips() {
        const host = document.getElementById('wizSkillsChips');
        if (!host) return;
        host.innerHTML = wizardState.professional.skills.map((sk, idx) => `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#3978F6]/15 text-[#F8FAFC] border border-[#3978F6]/40 text-xs font-semibold">
                ${escapeSafe(sk)}
                <button type="button" data-rm-skill="${idx}" class="text-[#A7B4CC] hover:text-[#EF4444] font-bold transition">×</button>
            </span>
        `).join('');
        host.querySelectorAll('[data-rm-skill]').forEach((b) => {
            b.addEventListener('click', () => {
                wizardState.professional.skills.splice(Number(b.getAttribute('data-rm-skill')), 1);
                renderSkillChips();
                scheduleAutoDraftSave();
            });
        });
    }

    function renderScreeningQuestions() {
        const host = document.getElementById('wizCustomScreeningWrap');
        if (!host) return;
        const qs = Array.isArray(currentModalJob?.screeningQuestions) ? currentModalJob.screeningQuestions : [];
        if (!qs.length) { host.innerHTML = ''; return; }
        host.innerHTML = `<h4 class="text-xs font-bold uppercase tracking-wider text-[#A7B4CC] pt-3 border-t border-[#263653]">Employer Screening Questions</h4>` + qs.map((q, idx) => {
            const key = `q_${idx}`;
            const cur = wizardState.questions.screeningAnswers[key] || '';
            const reqMark = q.required ? '<span class="text-[#EF4444]">*</span>' : '';
            if (q.type === 'select' && Array.isArray(q.options)) {
                return `<div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">${escapeSafe(q.question || q.label)} ${reqMark}</label>
                    <select data-sq="${key}" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]">${q.options.map((o) => `<option value="${escapeSafe(o)}" ${cur === o ? 'selected' : ''}>${escapeSafe(o)}</option>`).join('')}</select></div>`;
            }
            return `<div><label class="block text-xs font-semibold text-[#A7B4CC] mb-1.5">${escapeSafe(q.question || q.label)} ${reqMark}</label>
                <input data-sq="${key}" value="${escapeSafe(cur)}" class="w-full px-3.5 py-2.5 bg-[#0B152A] border border-[#263653] rounded-xl text-sm text-[#F8FAFC]" /></div>`;
        }).join('');
    }

    function syncDomToState() {
        const val = (id) => (document.getElementById(id)?.value || '').trim();
        wizardState.personal = {
            fullName: val('wizFullName'),
            email: val('wizEmail'),
            phone: val('wizPhone'),
            location: val('wizLocation'),
            linkedin: val('wizLinkedin'),
            github: val('wizGithub'),
            portfolio: val('wizPortfolio')
        };
        wizardState.education = {
            highestQualification: val('wizQualification'),
            university: val('wizUniversity'),
            degree: val('wizDegree'),
            specialization: val('wizSpecialization'),
            graduationYear: val('wizGradYear'),
            cgpa: wizardState.education.cgpa || ''
        };
        wizardState.professional.experienceLevel = val('wizExpLevel') || 'Fresher';
        wizardState.professional.employmentStatus = val('wizEmpStatus') || 'Actively Looking';
        wizardState.professional.workExperienceSummary = val('wizWorkExp');

        const selectedRes = document.querySelector('input[name="selectedResumeId"]:checked')?.value;
        if (selectedRes) wizardState.resumeId = selectedRes;
        wizardState.coverLetter = val('wizCoverLetter');

        wizardState.questions.whyThisJob = val('wizWhyJob');
        wizardState.questions.relevantExperience = val('wizRelExp');
        wizardState.questions.expectedSalary = val('wizExpectedSalary');
        wizardState.questions.noticePeriod = val('wizNoticePeriod') || 'Immediate';
        const wm = document.querySelector('input[name="wizWorkMode"]:checked')?.value;
        if (wm) wizardState.questions.workModePreference = wm;

        document.querySelectorAll('[data-sq]').forEach((el) => {
            wizardState.questions.screeningAnswers[el.getAttribute('data-sq')] = el.value.trim();
        });

        wizardState.saveToProfile = Boolean(document.getElementById('wizSaveProfile')?.checked);
        wizardState.consentAccepted = Boolean(document.getElementById('wizConsent')?.checked);
    }

    function applyStateToDom() {
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
        set('wizFullName', wizardState.personal.fullName);
        set('wizEmail', wizardState.personal.email);
        set('wizPhone', wizardState.personal.phone);
        set('wizLocation', wizardState.personal.location);
        set('wizLinkedin', wizardState.personal.linkedin);
        set('wizGithub', wizardState.personal.github);
        set('wizPortfolio', wizardState.personal.portfolio);

        set('wizQualification', wizardState.education.highestQualification || 'B.Tech');
        set('wizUniversity', wizardState.education.university);
        set('wizDegree', wizardState.education.degree);
        set('wizSpecialization', wizardState.education.specialization);
        set('wizGradYear', wizardState.education.graduationYear || '2025');
        set('wizExpLevel', wizardState.professional.experienceLevel || 'Fresher');
        set('wizEmpStatus', wizardState.professional.employmentStatus || 'Actively Looking');
        set('wizWorkExp', wizardState.professional.workExperienceSummary);

        const isFresher = wizardState.professional.experienceLevel === 'Fresher' || wizardState.professional.experienceLevel === 'Internship';
        document.getElementById('wizExpSummaryWrap')?.classList.toggle('hidden', isFresher);
        renderSkillChips();

        set('wizCoverLetter', wizardState.coverLetter);
        set('wizWhyJob', wizardState.questions.whyThisJob);
        set('wizRelExp', wizardState.questions.relevantExperience);
        set('wizExpectedSalary', wizardState.questions.expectedSalary);
        set('wizNoticePeriod', wizardState.questions.noticePeriod || 'Immediate');
        document.querySelectorAll('input[name="wizWorkMode"]').forEach((r) => {
            r.checked = r.value === (wizardState.questions.workModePreference || 'Hybrid');
        });
        renderScreeningQuestions();
    }

    function renderReviewSummary() {
        const r = userResumesCache.find((x) => x.id === wizardState.resumeId);
        const p = wizardState.personal;
        const e = wizardState.education;
        const pr = wizardState.professional;
        const q = wizardState.questions;
        const editBtn = (step) => `<button type="button" data-edit-step="${step}" class="text-[#3978F6] hover:text-[#2563EB] font-bold text-xs inline-flex items-center gap-1 hover:underline shrink-0"><i class="fas fa-pen text-[10px]"></i>Edit</button>`;
        const kv = (label, val) => `<div class="min-w-0"><span class="block text-[11px] text-[#8291AA]">${label}</span><span class="block text-xs font-semibold text-[#F8FAFC] break-words mt-0.5">${val}</span></div>`;
        document.getElementById('wizReviewSummary').innerHTML = `
            <div class="p-4 rounded-xl border border-[#263653] bg-[#14213D] space-y-3">
                <div class="flex justify-between items-center pb-2 border-b border-[#263653]">
                    <div class="flex items-center gap-2"><span class="w-6 h-6 rounded-lg bg-[#3978F6]/15 text-[#3978F6] flex items-center justify-center text-xs"><i class="fas fa-user"></i></span><strong class="text-[#F8FAFC] text-sm">Personal Information</strong></div>
                    ${editBtn(1)}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    ${kv('Full Name', escapeSafe(p.fullName || '—'))}
                    ${kv('Email', escapeSafe(p.email || '—'))}
                    ${kv('Phone', escapeSafe(p.phone || '—'))}
                    ${kv('Location', escapeSafe(p.location || '—'))}
                </div>
            </div>
            <div class="p-4 rounded-xl border border-[#263653] bg-[#14213D] space-y-3">
                <div class="flex justify-between items-center pb-2 border-b border-[#263653]">
                    <div class="flex items-center gap-2"><span class="w-6 h-6 rounded-lg bg-[#3978F6]/15 text-[#3978F6] flex items-center justify-center text-xs"><i class="fas fa-graduation-cap"></i></span><strong class="text-[#F8FAFC] text-sm">Education</strong></div>
                    ${editBtn(2)}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    ${kv('Qualification', `${escapeSafe(e.highestQualification || '—')}${e.degree ? ` • ${escapeSafe(e.degree)}` : ''}`)}
                    ${kv('Institution', `${escapeSafe(e.university || '—')}${e.graduationYear ? ` (${escapeSafe(e.graduationYear)})` : ''}`)}
                </div>
            </div>
            <div class="p-4 rounded-xl border border-[#263653] bg-[#14213D] space-y-3">
                <div class="flex justify-between items-center pb-2 border-b border-[#263653]">
                    <div class="flex items-center gap-2"><span class="w-6 h-6 rounded-lg bg-[#3978F6]/15 text-[#3978F6] flex items-center justify-center text-xs"><i class="fas fa-briefcase"></i></span><strong class="text-[#F8FAFC] text-sm">Professional Profile</strong></div>
                    ${editBtn(2)}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    ${kv('Experience Level', escapeSafe(pr.experienceLevel || '—'))}
                    ${kv('Employment Status', escapeSafe(pr.employmentStatus || '—'))}
                </div>
                <div>
                    <span class="block text-[11px] text-[#8291AA] mb-1.5">Skills</span>
                    <div class="flex flex-wrap gap-1.5">${pr.skills.length ? pr.skills.map((s) => `<span class="px-2 py-0.5 rounded-full bg-[#0B152A] border border-[#263653] text-[#A7B4CC] text-[11px] font-semibold">${escapeSafe(s)}</span>`).join('') : '<span class="text-xs text-[#8291AA]">None listed</span>'}</div>
                </div>
            </div>
            <div class="p-4 rounded-xl border border-[#263653] bg-[#14213D] space-y-3">
                <div class="flex justify-between items-center pb-2 border-b border-[#263653]">
                    <div class="flex items-center gap-2"><span class="w-6 h-6 rounded-lg bg-[#10B981]/15 text-[#10B981] flex items-center justify-center text-xs"><i class="fas fa-file-alt"></i></span><strong class="text-[#F8FAFC] text-sm">Resume &amp; Documents</strong></div>
                    ${editBtn(3)}
                </div>
                <div class="space-y-1.5 text-xs">
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0B152A] border border-[#263653]">
                        <span class="font-semibold text-[#F8FAFC] truncate"><i class="fas fa-check-circle text-[#10B981] mr-1.5"></i>${r ? escapeSafe(r.file_name) : '<span class="text-[#EF4444]">No resume selected</span>'}</span>
                        ${r ? `<span class="text-[11px] text-[#8291AA] shrink-0">${formatFileSize(r.file_size)}</span>` : ''}
                    </div>
                    ${wizardState.coverLetterFileName ? `<p class="text-[11px] text-[#A7B4CC]"><strong class="text-[#F8FAFC]">Cover Letter File:</strong> ${escapeSafe(wizardState.coverLetterFileName)}</p>` : ''}
                    ${q.coverLetter ? `<p class="text-[11px] text-[#A7B4CC]"><strong class="text-[#F8FAFC]">Cover Letter:</strong> ${escapeSafe(q.coverLetter.slice(0, 140))}${q.coverLetter.length > 140 ? '…' : ''}</p>` : ''}
                </div>
            </div>
            <div class="p-4 rounded-xl border border-[#263653] bg-[#14213D] space-y-3">
                <div class="flex justify-between items-center pb-2 border-b border-[#263653]">
                    <div class="flex items-center gap-2"><span class="w-6 h-6 rounded-lg bg-[#3978F6]/15 text-[#3978F6] flex items-center justify-center text-xs"><i class="fas fa-comment-dots"></i></span><strong class="text-[#F8FAFC] text-sm">Job Questions &amp; Preferences</strong></div>
                    ${editBtn(4)}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    ${kv('Notice Period', escapeSafe(q.noticePeriod || '—'))}
                    ${kv('Work Mode', escapeSafe(q.workModePreference || '—'))}
                    ${kv('Expected Salary', escapeSafe(q.expectedSalary || 'Flexible'))}
                </div>
                ${kv('Why This Role', escapeSafe(q.whyThisJob || '—'))}
            </div>
        `;
        document.querySelectorAll('[data-edit-step]').forEach((b) => {
            b.addEventListener('click', () => goToStep(Number(b.getAttribute('data-edit-step')), true));
        });
    }

    let isUploadingResume = false;
    let lastPendingResumeFile = null;

    function formatFileSize(bytes) {
        const b = Number(bytes || 0);
        if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
        return `${Math.max(1, Math.round(b / 1024))} KB`;
    }

    function renderUploadStatusCard(state, info = {}) {
        const card = document.getElementById('wizUploadStatusCard');
        const nextBtn = document.getElementById('chWizNextBtn');
        if (!card) return;

        if (state === 'empty') {
            card.classList.add('hidden');
            card.innerHTML = '';
            if (nextBtn) nextBtn.disabled = false;
            return;
        }

        card.classList.remove('hidden');
        if (state === 'uploading') {
            if (nextBtn) nextBtn.disabled = true;
            const pct = Math.min(100, Math.max(5, Number(info.progress || 0)));
            card.className = 'p-3.5 rounded-xl border border-[#3978F6]/40 bg-[#14213D] space-y-2 text-xs';
            card.innerHTML = `
                <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-[#F8FAFC] truncate"><i class="fas fa-spinner fa-spin text-[#3978F6] mr-1.5"></i>${escapeSafe(info.fileName)} (${formatFileSize(info.fileSize)})</span>
                    <span class="font-bold text-[#3978F6]">${pct}%</span>
                </div>
                <div class="w-full h-1.5 rounded-full bg-[#0B152A] overflow-hidden">
                    <div class="h-full bg-[#3978F6] transition-all duration-150" style="width:${pct}%"></div>
                </div>
            `;
        } else if (state === 'success') {
            if (nextBtn) nextBtn.disabled = false;
            const r = info.resume;
            card.className = 'p-3.5 rounded-xl border border-[#10B981]/50 bg-[#14213D] flex flex-wrap items-center justify-between gap-3 text-xs';
            card.innerHTML = `
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-8 h-8 rounded-lg bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30 flex items-center justify-center shrink-0"><i class="fas fa-file-alt"></i></span>
                    <div class="min-w-0">
                        <p class="font-bold text-[#F8FAFC] truncate">${escapeSafe(r.file_name)}</p>
                        <p class="text-[11px] text-[#10B981] font-semibold">${formatFileSize(r.file_size)} • Uploaded &amp; verified ✓</p>
                    </div>
                </div>
                <div class="flex items-center gap-3 shrink-0">
                    <a href="${escapeSafe(r.signedDownloadUrl)}&preview=1" target="_blank" rel="noopener" class="font-bold text-[#3978F6] hover:underline">Preview</a>
                    <button type="button" id="wizReplaceResumeBtn" class="font-bold text-[#A7B4CC] hover:text-[#F8FAFC] hover:underline">Replace</button>
                    <button type="button" id="wizRemoveUploadedBtn" class="font-bold text-[#EF4444] hover:underline">Remove</button>
                </div>
            `;
            document.getElementById('wizReplaceResumeBtn')?.addEventListener('click', () => document.getElementById('chResumeFileInput')?.click());
            document.getElementById('wizRemoveUploadedBtn')?.addEventListener('click', async () => {
                await fetch(`/api/resumes/${encodeURIComponent(r.id)}`, { method: 'DELETE' });
                if (wizardState.resumeId === r.id) wizardState.resumeId = null;
                renderUploadStatusCard('empty');
                await loadUserResumes();
                scheduleAutoDraftSave();
            });
        } else if (state === 'error') {
            if (nextBtn) nextBtn.disabled = false;
            card.className = 'p-3.5 rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#EF4444]';
            card.innerHTML = `
                <span class="font-semibold"><i class="fas fa-exclamation-triangle mr-1.5"></i>${escapeSafe(info.message || 'Upload failed.')}</span>
                ${lastPendingResumeFile ? '<button type="button" id="wizRetryUploadBtn" class="px-3 py-1 rounded-lg bg-[#EF4444] text-white font-bold hover:bg-[#EF4444]/90">Retry</button>' : ''}
            `;
            document.getElementById('wizRetryUploadBtn')?.addEventListener('click', () => {
                if (lastPendingResumeFile) handleResumeFile(lastPendingResumeFile);
            });
        }
    }

    async function loadUserResumes() {
        const host = document.getElementById('chResumeList');
        if (!host) return;
        const res = await fetch('/api/resumes', { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const data = await res.json();
        userResumesCache = data.resumes || [];
        if (!userResumesCache.length) {
            wizardState.resumeId = null;
            host.innerHTML = '<p class="text-xs text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-xl p-3.5">No resumes saved yet. Upload a PDF, DOC, or DOCX above.</p>';
            return;
        }
        if (!wizardState.resumeId || !userResumesCache.some((r) => r.id === wizardState.resumeId)) {
            const def = userResumesCache.find((r) => r.is_default) || userResumesCache[0];
            wizardState.resumeId = def.id;
        }
        host.innerHTML = userResumesCache.map((r) => {
            const checked = r.id === wizardState.resumeId ? 'checked' : '';
            const dateStr = r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
            return `
                <label class="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl border ${checked ? 'border-[#3978F6] bg-[#14213D]' : 'border-[#263653] bg-[#14213D]/60'} hover:border-[#3978F6]/60 cursor-pointer text-xs transition">
                    <span class="flex items-center gap-2 min-w-0">
                        <input type="radio" name="selectedResumeId" value="${escapeSafe(r.id)}" ${checked} />
                        <span class="font-bold text-[#F8FAFC] truncate">${escapeSafe(r.file_name)}</span>
                        <span class="text-[#8291AA]">(${formatFileSize(r.file_size)}${dateStr ? ` • ${dateStr}` : ''})</span>
                        ${r.is_default ? '<span class="px-2 py-0.5 rounded bg-[#3978F6]/20 text-[#3978F6] text-[10px] font-bold">Default</span>' : ''}
                    </span>
                    <span class="flex items-center gap-3 shrink-0">
                        <a href="${escapeSafe(r.signedDownloadUrl)}&preview=1" target="_blank" rel="noopener" class="text-[#3978F6] hover:underline font-semibold">Preview</a>
                        <a href="${escapeSafe(r.signedDownloadUrl)}" class="text-[#A7B4CC] hover:text-[#F8FAFC] hover:underline">Download</a>
                        <button type="button" data-del-resume="${escapeSafe(r.id)}" class="text-[#EF4444] hover:underline font-semibold">Remove</button>
                    </span>
                </label>
            `;
        }).join('');

        host.querySelectorAll('input[name="selectedResumeId"]').forEach((r) => {
            r.addEventListener('change', () => { wizardState.resumeId = r.value; scheduleAutoDraftSave(); });
        });
        host.querySelectorAll('[data-del-resume]').forEach((btn) => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                const id = btn.getAttribute('data-del-resume');
                await fetch(`/api/resumes/${encodeURIComponent(id)}`, { method: 'DELETE' });
                if (wizardState.resumeId === id) wizardState.resumeId = null;
                await loadUserResumes();
                scheduleAutoDraftSave();
            });
        });
    }

    function handleResumeFile(file) {
        if (!file || isUploadingResume) return;
        const ext = file.name.split('.').pop()?.toLowerCase();
        if (!['pdf', 'doc', 'docx'].includes(ext || '')) {
            lastPendingResumeFile = null;
            renderUploadStatusCard('error', { message: 'Only PDF, DOC, and DOCX resume files are supported.' });
            showWizardError('Only PDF, DOC, and DOCX resume files are supported.');
            return;
        }
        if (file.size === 0) {
            lastPendingResumeFile = null;
            renderUploadStatusCard('error', { message: 'Selected file is empty.' });
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            lastPendingResumeFile = null;
            renderUploadStatusCard('error', { message: 'Resume file exceeds the 5 MB limit.' });
            showWizardError('Resume file must be 5 MB or smaller.');
            return;
        }

        document.getElementById('chApplyError')?.classList.add('hidden');
        lastPendingResumeFile = file;
        isUploadingResume = true;
        renderUploadStatusCard('uploading', { fileName: file.name, fileSize: file.size, progress: 10 });

        const formData = new FormData();
        formData.append('resume', file);
        formData.append('makeDefault', 'true');

        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/resumes', true);
        xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) {
                const pct = Math.round((ev.loaded / ev.total) * 95);
                renderUploadStatusCard('uploading', { fileName: file.name, fileSize: file.size, progress: pct });
            }
        };
        xhr.onload = async () => {
            isUploadingResume = false;
            let data = {};
            try { data = JSON.parse(xhr.responseText || '{}'); } catch {}
            if (xhr.status >= 200 && xhr.status < 300 && data.resume?.id) {
                wizardState.resumeId = data.resume.id;
                renderUploadStatusCard('success', { resume: data.resume });
                await loadUserResumes();
                scheduleAutoDraftSave();
            } else {
                const msg = data.error || `Upload failed (HTTP ${xhr.status}).`;
                renderUploadStatusCard('error', { message: msg });
                showWizardError(msg);
            }
        };
        xhr.onerror = () => {
            isUploadingResume = false;
            renderUploadStatusCard('error', { message: 'Network error while uploading resume. Please retry.' });
        };
        xhr.send(formData);
    }

    function scheduleAutoDraftSave() {
        clearTimeout(autoSaveTimer);
        const st = document.getElementById('chDraftStatusText');
        if (st) st.textContent = 'Saving draft...';
        autoSaveTimer = setTimeout(() => {
            submitApplicationForm(true, true);
        }, 900);
    }

    async function submitApplicationForm(isDraft, silentAutoSave = false) {
        if (!currentModalJob) return;
        if (!isDraft && isSubmittingWizard) return;
        if (!isDraft) {
            isSubmittingWizard = true;
            const btn = document.getElementById('chWizSubmitBtn');
            if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Submitting...'; }
        }

        if (wizardState.saveToProfile && !silentAutoSave) {
            fetch('/api/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fullName: wizardState.personal.fullName,
                    phone: wizardState.personal.phone,
                    location: wizardState.personal.location,
                    linkedin: wizardState.personal.linkedin,
                    github: wizardState.personal.github,
                    portfolio: wizardState.personal.portfolio,
                    education: wizardState.education,
                    skills: wizardState.professional.skills,
                    experience: {
                        level: wizardState.professional.experienceLevel,
                        employmentStatus: wizardState.professional.employmentStatus,
                        expectedSalary: wizardState.questions.expectedSalary,
                        noticePeriod: wizardState.questions.noticePeriod
                    },
                    defaultCoverLetter: wizardState.coverLetter
                })
            }).catch(() => {});
        }

        try {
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
                    resumeId: wizardState.resumeId,
                    submittedData: {
                        wizardStep: currentStep,
                        personal: wizardState.personal,
                        education: wizardState.education,
                        professional: wizardState.professional,
                        coverLetter: wizardState.coverLetter,
                        coverLetterFileName: wizardState.coverLetterFileName,
                        whyThisJob: wizardState.questions.whyThisJob,
                        relevantExperience: wizardState.questions.relevantExperience,
                        screeningAnswers: wizardState.questions.screeningAnswers,
                        consentAccepted: wizardState.consentAccepted
                    },
                    isDraft
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (!silentAutoSave) showWizardError(data.error || 'Could not save application.');
                return;
            }

            if (isDraft) {
                const st = document.getElementById('chDraftStatusText');
                if (st) st.textContent = silentAutoSave ? 'Draft saved automatically' : 'Draft saved to your account';
                notifyListeners('application:created', data);
                return;
            }

            // Final submission success screen
            clearTimeout(autoSaveTimer);
            document.querySelectorAll('.ch-step').forEach((el) => el.classList.add('hidden'));
            document.getElementById('chWizardStepHeader')?.classList.add('hidden');
            document.getElementById('chApplyFooter')?.classList.add('hidden');
            const okBox = document.getElementById('chApplySuccess');
            if (okBox) {
                okBox.classList.remove('hidden');
                okBox.className = 'p-6 sm:p-8 rounded-2xl bg-[#14213D] border border-[#10B981]/40 text-[#F8FAFC] space-y-5 text-center';
                okBox.innerHTML = `
                    <div class="w-14 h-14 rounded-full bg-[#10B981] text-white flex items-center justify-center mx-auto text-2xl shadow-lg"><i class="fas fa-check"></i></div>
                    <div>
                        <h3 class="text-xl font-extrabold text-[#F8FAFC]">Application Submitted!</h3>
                        <p class="text-xs text-[#A7B4CC] mt-1">${escapeSafe(currentModalJob.title)} at <strong class="text-[#F8FAFC]">${escapeSafe(currentModalJob.company)}</strong></p>
                        <p class="text-xs text-[#8291AA] mt-0.5">Submitted ${new Date().toLocaleString('en-IN')}</p>
                    </div>
                    <div class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B152A] border border-[#263653]">
                        <span class="text-xs text-[#8291AA]">Application ID:</span>
                        <code class="font-bold text-sm text-[#10B981]">${escapeSafe(data.application.id)}</code>
                        <button type="button" onclick="navigator.clipboard?.writeText('${escapeSafe(data.application.id)}')" class="text-xs font-bold text-[#3978F6] hover:underline ml-1">Copy</button>
                    </div>
                    <div class="flex flex-wrap justify-center gap-3 pt-2">
                        <a href="application.html?id=${encodeURIComponent(data.application.id)}" class="px-5 py-2.5 rounded-xl bg-[#3978F6] hover:bg-[#2563EB] text-white text-xs sm:text-sm font-bold shadow-sm transition">
                            View Application Status
                        </a>
                        <button type="button" onclick="document.getElementById('chApplyCloseBtn').click()" class="px-5 py-2.5 rounded-xl border border-[#263653] bg-[#0B152A] text-[#F8FAFC] text-xs sm:text-sm font-semibold hover:border-[#3978F6]/60 transition">
                            Back to Dashboard
                        </button>
                    </div>
                `;
            }
            notifyListeners('application:created', data);
        } finally {
            isSubmittingWizard = false;
            const btn = document.getElementById('chWizSubmitBtn');
            if (btn) { btn.disabled = false; btn.textContent = 'Submit Application'; }
        }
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
        wizardState = createEmptyWizardState();
        currentStep = 1;
        isUploadingResume = false;
        lastPendingResumeFile = null;
        renderUploadStatusCard('empty');

        document.getElementById('chWizardStepHeader')?.classList.remove('hidden');
        document.getElementById('chApplyFooter')?.classList.remove('hidden');
        document.getElementById('chApplyError')?.classList.add('hidden');
        document.getElementById('chApplySuccess')?.classList.add('hidden');
        document.getElementById('chWizardRestoredBadge')?.classList.add('hidden');
        document.getElementById('chApplyJobTitle').textContent = `Apply for ${job.title}`;
        document.getElementById('chApplyJobMeta').textContent = `${job.company} • ${job.location} • ${job.salary || 'Competitive'}`;

        // 1. Intelligent Profile Autofill & Missing Info Detection via POST /api/applications/prepare
        let prepData = null;
        try {
            const prepRes = await fetch('/api/applications/prepare', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ jobId: job.id, jobSnapshot: job })
            });
            if (prepRes.ok) prepData = await prepRes.json();
        } catch {}

        if (prepData && prepData.prefilled) {
            const p = prepData.prefilled;
            wizardState.personal = { ...wizardState.personal, ...p.personal };
            wizardState.education = {
                highestQualification: p.education?.highestQualification || 'B.Tech',
                university: p.education?.university || '',
                degree: p.education?.degree || '',
                specialization: p.education?.specialization || '',
                graduationYear: p.education?.graduationYear || '',
                cgpa: p.education?.cgpa || ''
            };
            wizardState.professional.experienceLevel = p.experience?.level || 'Fresher';
            wizardState.professional.employmentStatus = p.experience?.employmentStatus || 'Actively Looking';
            wizardState.professional.skills = Array.isArray(p.skills) ? [...p.skills] : [];
            wizardState.coverLetter = p.defaultCoverLetter || '';
            wizardState.questions.expectedSalary = p.experience?.expectedSalary || '';
            wizardState.questions.noticePeriod = p.experience?.noticePeriod || 'Immediate';
            if (p.defaultResumeId) wizardState.resumeId = p.defaultResumeId;
        } else {
            const profRes = await fetch('/api/profile', { headers: { Accept: 'application/json' } });
            if (profRes.ok) {
                const { profile } = await profRes.json();
                wizardState.personal = {
                    fullName: profile.fullName || me.user?.name || '',
                    email: profile.email || me.user?.email || '',
                    phone: profile.phone || '',
                    location: profile.location || '',
                    linkedin: profile.linkedin || '',
                    github: profile.github || '',
                    portfolio: profile.portfolio || ''
                };
                wizardState.education = {
                    highestQualification: profile.education?.highestQualification || 'B.Tech',
                    university: profile.education?.university || '',
                    degree: profile.education?.degree || '',
                    specialization: profile.education?.specialization || '',
                    graduationYear: profile.education?.graduationYear || '2025',
                    cgpa: profile.education?.cgpa || ''
                };
                wizardState.professional.experienceLevel = profile.experience?.level || 'Fresher';
                wizardState.professional.employmentStatus = profile.experience?.employmentStatus || 'Actively Looking';
                wizardState.professional.skills = Array.isArray(profile.skills) ? [...profile.skills] : [];
                wizardState.coverLetter = profile.defaultCoverLetter || '';
                wizardState.questions.expectedSalary = profile.experience?.expectedSalary || '';
                wizardState.questions.noticePeriod = profile.experience?.noticePeriod || 'Immediate';
            }
        }

        // Render One-Click Readiness & Missing-Info Banner inside modal header
        const headerEl = document.getElementById('chWizardStepHeader');
        let banner = document.getElementById('chOneClickBanner');
        if (!banner && headerEl && headerEl.parentElement) {
            banner = document.createElement('div');
            banner.id = 'chOneClickBanner';
            banner.className = 'mb-3';
            headerEl.parentElement.insertBefore(banner, headerEl);
        }
        if (banner && prepData) {
            const pct = prepData.profileCompletionPercent ?? 0;
            const r = prepData.readiness || {};
            const missing = Array.isArray(prepData.missingMandatory) ? prepData.missingMandatory : [];
            if (r.readyForOneClick) {
                banner.innerHTML = `
                    <div class="p-3.5 rounded-xl bg-gradient-to-r from-blue-600/10 to-indigo-600/10 border border-blue-300 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                            <p class="font-extrabold text-slate-900"><i class="fas fa-bolt text-blue-600 mr-1" aria-hidden="true"></i> Ready for One-Click Apply (${pct}% Profile Complete)</p>
                            <p class="text-slate-600 mt-0.5">${escapeSafe(r.message)}</p>
                        </div>
                        <button type="button" id="chOneClickSubmitBtn" class="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold shadow-sm hover:opacity-95 transition">
                            One-Click Apply with My Profile
                        </button>
                    </div>
                `;
                document.getElementById('chOneClickSubmitBtn')?.addEventListener('click', async () => {
                    const btn = document.getElementById('chOneClickSubmitBtn');
                    if (btn) { btn.disabled = true; btn.textContent = 'Submitting...'; }
                    try {
                        const subRes = await fetch('/api/applications/submit', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                jobId: job.id,
                                jobSnapshot: job,
                                useProfile: true,
                                resumeId: wizardState.resumeId || prepData.prefilled?.defaultResumeId
                            })
                        });
                        const subData = await subRes.json().catch(() => ({}));
                        if (!subRes.ok) throw new Error(subData.error || 'One-Click submission failed.');
                        document.getElementById('chWizardStepHeader')?.classList.add('hidden');
                        document.getElementById('chApplyFooter')?.classList.add('hidden');
                        banner.classList.add('hidden');
                        const succ = document.getElementById('chApplySuccess');
                        if (succ) {
                            succ.classList.remove('hidden');
                            succ.innerHTML = `<div class="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-2 text-xs">
                                <p class="text-sm font-extrabold">Application Submitted (${escapeSafe(subData.application?.id || '')})</p>
                                <p>${escapeSafe(subData.message || 'Submitted using your saved CareerHub profile.')}</p>
                            </div>`;
                        }
                        notifyListeners('application:created', subData);
                    } catch (err) {
                        const errEl = document.getElementById('chApplyError');
                        if (errEl) { errEl.textContent = err.message; errEl.classList.remove('hidden'); }
                    } finally {
                        if (btn) { btn.disabled = false; btn.textContent = 'One-Click Apply with My Profile'; }
                    }
                });
            } else if (missing.length > 0) {
                banner.innerHTML = `
                    <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1.5">
                        <p class="font-extrabold text-amber-900">Profile ${pct}% Complete • ${missing.length} Missing Requirement${missing.length === 1 ? '' : 's'}</p>
                        <p class="text-amber-800">Already prefilled your saved details. Complete only: <strong>${missing.map((m) => escapeSafe(m.label)).join(', ')}</strong></p>
                    </div>
                `;
                if (missing[0]?.step) currentStep = missing[0].step;
            } else {
                banner.innerHTML = `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 font-semibold">Profile ${pct}% Complete • ${escapeSafe(r.message || '')}</div>`;
            }
            banner.classList.remove('hidden');
        }

        // 2. Restore server draft for this job if present
        const draftRes = await fetch(`/api/applications/draft/${encodeURIComponent(job.id)}`, { headers: { Accept: 'application/json' } });
        if (draftRes.ok) {
            const { draft } = await draftRes.json();
            if (draft && draft.submitted_data) {
                const sd = draft.submitted_data;
                if (sd.personal) wizardState.personal = { ...wizardState.personal, ...sd.personal };
                if (sd.education) wizardState.education = { ...wizardState.education, ...sd.education };
                if (sd.professional) wizardState.professional = { ...wizardState.professional, ...sd.professional };
                if (draft.resume_id) wizardState.resumeId = draft.resume_id;
                if (sd.coverLetter !== undefined) wizardState.coverLetter = sd.coverLetter;
                if (sd.coverLetterFileName) wizardState.coverLetterFileName = sd.coverLetterFileName;
                if (sd.whyThisJob) wizardState.questions.whyThisJob = sd.whyThisJob;
                if (sd.relevantExperience) wizardState.questions.relevantExperience = sd.relevantExperience;
                if (sd.screeningAnswers) wizardState.questions.screeningAnswers = sd.screeningAnswers;
                if (sd.wizardStep >= 1 && sd.wizardStep <= 5) currentStep = sd.wizardStep;
                document.getElementById('chWizardRestoredBadge')?.classList.remove('hidden');
            }
        }

        await loadUserResumes();
        applyStateToDom();
        goToStep(currentStep, false);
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
