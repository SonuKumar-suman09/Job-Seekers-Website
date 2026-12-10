// ====== AUTHENTICATION, THEME & SECURITY UTILITIES ======

let currentSessionUser = null;
let authReadyPromise = null;
const THEME_STORAGE_KEY = 'careerhubTheme';

function getThemeMode() {
    const saved = safeStorageGet(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
    return 'system';
}

function getPreferredTheme() {
    const mode = getThemeMode();
    if (mode === 'dark' || mode === 'light') return mode;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
    }
    return 'light';
}

function injectFavicon() {
    if (!document.querySelector('link[rel="icon"]')) {
        const link = document.createElement('link');
        link.rel = 'icon';
        link.type = 'image/svg+xml';
        link.href = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Cdefs%3E%3ClinearGradient id=%22g%22 x1=%220%22 y1=%220%22 x2=%221%22 y2=%221%22%3E%3Cstop offset=%220%25%22 stop-color=%22%230066cc%22/%3E%3Cstop offset=%22100%25%22 stop-color=%22%2300d4ff%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%2264%22 height=%2264%22 rx=%2216%22 fill=%22url(%23g)%22/%3E%3Ctext x=%2232%22 y=%2244%22 font-size=%2234%22 text-anchor=%22middle%22 fill=%22white%22 font-family=%22Arial,sans-serif%22 font-weight=%22bold%22%3EC%3C/text%3E%3C/svg%3E';
        document.head.appendChild(link);
    }
    if (!document.querySelector('link[rel="manifest"]')) {
        const manifest = document.createElement('link');
        manifest.rel = 'manifest';
        manifest.href = '/manifest.webmanifest';
        document.head.appendChild(manifest);
    }
    if (!document.querySelector('meta[name="theme-color"]')) {
        const meta = document.createElement('meta');
        meta.name = 'theme-color';
        meta.content = '#0066cc';
        document.head.appendChild(meta);
    }
}

function injectThemeStyles() {
    injectFavicon();
    if (document.getElementById('careerhub-theme-styles')) return;
    const style = document.createElement('style');
    style.id = 'careerhub-theme-styles';
    style.textContent = `
        html, body {
            overflow-x: clip;
            max-width: 100%;
        }
        body {
            padding-top: 64px;
        }
        nav {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            right: 0 !important;
            z-index: 50 !important;
        }
        body, nav, section, article, input, select, textarea {
            transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease;
        }
        html.dark .text-blue-600 { color: #60A5FA !important; }
        html.dark .text-blue-700 { color: #93c5fd !important; }
        html.dark .text-indigo-700 { color: #a5b4fc !important; }
        html.dark .text-purple-700 { color: #d8b4fe !important; }
        html.dark .text-emerald-700 { color: #6ee7b7 !important; }
        html.dark .text-rose-600,
        html.dark .text-red-600 { color: #FDA4AF !important; }
        html.dark .bg-red-100,
        html.dark .bg-rose-100 {
            background-color: rgba(239, 68, 68, 0.2) !important;
            color: #FECACA !important;
        }
        html.dark .border-amber-200 { border-color: rgba(245, 158, 11, 0.35) !important; }
        html.dark .border-emerald-200 { border-color: rgba(16, 185, 129, 0.35) !important; }
        html.dark {
            color-scheme: dark;
        }
        html:not(.dark) {
            color-scheme: light;
        }
        /* Light & Dark Account Trigger + Dropdown */
        html:not(.dark) #chAccountTrigger {
            background-color: #FFFFFF !important;
            border-color: #CBD5E1 !important;
            color: #0F172A !important;
        }
        html:not(.dark) #chAccountTrigger:hover {
            border-color: #2563EB !important;
            background-color: #F8FAFC !important;
        }
        html:not(.dark) #chAccountTrigger p:first-child { color: #0F172A !important; }
        html:not(.dark) #chAccountTrigger p:last-child,
        html:not(.dark) #chAccountTrigger i.fa-chevron-down { color: #475569 !important; }
        html:not(.dark) #chAccountDropdown {
            background-color: #FFFFFF !important;
            border-color: #E2E8F0 !important;
            color: #0F172A !important;
            box-shadow: 0 20px 45px rgba(15, 23, 42, 0.14) !important;
        }
        html:not(.dark) #chAccountDropdown .ch-dd-divider { border-color: #E2E8F0 !important; }
        html:not(.dark) #chAccountDropdown .ch-dd-title { color: #0F172A !important; }
        html:not(.dark) #chAccountDropdown .ch-dd-sub { color: #475569 !important; }
        html:not(.dark) #chAccountDropdown .ch-dd-item:hover { background-color: #F1F5F9 !important; }
        html:not(.dark) #chAccountDropdown .ch-dd-track {
            background-color: #F1F5F9 !important;
            border-color: #CBD5E1 !important;
        }
        html:not(.dark) #chAccountDropdown [data-ch-theme-choice]:not(.ch-theme-active) {
            color: #475569 !important;
        }
        html:not(.dark) #chAccountDropdown [data-ch-theme-choice]:not(.ch-theme-active):hover {
            color: #0F172A !important;
        }
        html.dark #chAccountTrigger {
            background-color: #14213D !important;
            border-color: #263653 !important;
        }
        html.dark #chAccountDropdown {
            background-color: #14213D !important;
            border-color: #263653 !important;
        }
        html.dark body {
            background: #080F20 !important;
            background-image: none !important;
            color: #F8FAFC !important;
        }
        html.dark p {
            color: #CBD5E1;
        }
        html.dark ::-webkit-scrollbar {
            width: 8px;
            height: 8px;
        }
        html.dark ::-webkit-scrollbar-track {
            background: #0B152A;
        }
        html.dark ::-webkit-scrollbar-thumb {
            background: #263653;
            border-radius: 9999px;
        }
        html.dark ::-webkit-scrollbar-thumb:hover {
            background: #3978F6;
        }
        html.dark nav,
        html.dark header {
            background-color: rgba(11, 19, 43, 0.96) !important;
            backdrop-filter: blur(12px);
            color: #F8FAFC !important;
            border-color: #263653 !important;
        }
        html.dark .bg-white,
        html.dark .bg-white\\/90,
        html.dark .bg-white\\/95,
        html.dark .bg-white\\/80 {
            background-color: #101B33 !important;
            color: #F8FAFC !important;
        }
        html.dark [role="listbox"],
        html.dark #chNotifPanel {
            background-color: #101B33 !important;
            border-color: #263653 !important;
            color: #F8FAFC !important;
        }
        html.dark [role="listbox"] [role="option"],
        html.dark [role="listbox"] [role="option"] p {
            color: #F8FAFC !important;
        }
        html.dark [role="listbox"] [role="option"][aria-selected="true"],
        html.dark [role="listbox"] [role="option"][aria-selected="true"] p {
            background-color: rgba(57, 120, 246, 0.22) !important;
            color: #93C5FD !important;
        }
        html.dark [role="listbox"] [role="option"] .text-slate-500 {
            color: #A7B4CC !important;
        }
        html.dark .focus\\:ring-blue-100:focus,
        html.dark [role="listbox"] input:focus {
            --tw-ring-color: rgba(57, 120, 246, 0.35) !important;
            border-color: #3978F6 !important;
        }
        html.dark input[type="checkbox"],
        html.dark input[type="radio"] {
            accent-color: #3978F6;
        }
        html.dark .bg-slate-50,
        html.dark .bg-slate-50\\/40,
        html.dark .bg-slate-50\\/50,
        html.dark .bg-slate-50\\/60,
        html.dark .bg-slate-50\\/70,
        html.dark .bg-slate-50\\/80,
        html.dark .bg-slate-100,
        html.dark .bg-slate-100\\/80,
        html.dark .bg-slate-100\\/90,
        html.dark .from-slate-50 {
            background-color: #14213D !important;
            border-color: #263653 !important;
        }
        html.dark nav a {
            color: #CBD5E1 !important;
        }
        html.dark nav a.text-white {
            color: #FFFFFF !important;
        }
        html.dark nav a:hover {
            color: #ffffff !important;
            background-color: rgba(255, 255, 255, 0.08) !important;
        }
        html.dark nav a[aria-current="page"] {
            background-color: rgba(57, 120, 246, 0.28) !important;
            color: #FFFFFF !important;
        }
        html.dark .bg-slate-200 {
            background-color: #263653 !important;
            color: #F8FAFC !important;
        }
        html.dark .bg-gradient-to-br.from-blue-50,
        html.dark .bg-gradient-to-br.from-purple-50,
        html.dark .bg-gradient-to-br.from-green-50,
        html.dark .bg-gradient-to-br.from-orange-50,
        html.dark .bg-gradient-to-br.from-cyan-50,
        html.dark .bg-gradient-to-br.from-slate-50,
        html.dark .bg-gradient-to-r.from-blue-50,
        html.dark .bg-gradient-to-r.from-slate-50 {
            background-image: none !important;
            background-color: #14213D !important;
        }
        html.dark .company-logos-container {
            background: transparent !important;
            -webkit-mask-image: linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%);
            mask-image: linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%);
        }
        html.dark .company-logos-container::before,
        html.dark .company-logos-container::after {
            display: none !important;
        }
        html.dark .bg-blue-50,
        html.dark .bg-blue-50\\/30,
        html.dark .bg-blue-50\\/40,
        html.dark .bg-blue-50\\/50,
        html.dark .bg-blue-50\\/70,
        html.dark .bg-blue-50\\/80,
        html.dark .from-blue-50 {
            background-color: #162749 !important;
        }
        html.dark .bg-rose-50,
        html.dark .bg-red-50 {
            background-color: #2B1726 !important;
        }
        html.dark .bg-emerald-50,
        html.dark .bg-emerald-50\\/70,
        html.dark .bg-green-50 {
            background-color: #0E292B !important;
        }
        html.dark .bg-indigo-50,
        html.dark .bg-purple-50 {
            background-color: #1D2148 !important;
        }
        html.dark .bg-amber-50 {
            background-color: #292116 !important;
        }
        html.dark .border-slate-100,
        html.dark .border-slate-200,
        html.dark .border-slate-300,
        html.dark .border-blue-100,
        html.dark .border-purple-100,
        html.dark .border-green-100,
        html.dark .border-orange-100,
        html.dark .border-cyan-100 {
            border-color: #263653 !important;
        }
        html.dark .divide-slate-100 > :not([hidden]) ~ :not([hidden]),
        html.dark .divide-slate-200 > :not([hidden]) ~ :not([hidden]) {
            border-color: #263653 !important;
        }
        html.dark .border-blue-200 {
            border-color: rgba(59, 130, 246, 0.4) !important;
        }
        html.dark .text-slate-900,
        html.dark .text-slate-800 {
            color: #F8FAFC !important;
        }
        html.dark .text-slate-700 {
            color: #CBD5E1 !important;
        }
        html.dark .text-slate-600 {
            color: #CBD5E1 !important;
        }
        html.dark .text-slate-500,
        html.dark .text-slate-400 {
            color: #94A3B8 !important;
        }
        html.dark .text-red-900,
        html.dark .text-red-700,
        html.dark .text-rose-700 {
            color: #FCA5A5 !important;
        }
        html.dark .text-amber-900,
        html.dark .text-amber-800,
        html.dark .text-amber-700 {
            color: #FCD34D !important;
        }
        html.dark input:not(.bg-transparent):not([type="checkbox"]):not([type="radio"]),
        html.dark select,
        html.dark textarea {
            background-color: #0B152A !important;
            color: #F8FAFC !important;
            border-color: #263653 !important;
        }
        html.dark input.bg-transparent,
        html.dark #heroQuickSearch {
            background-color: transparent !important;
            border-color: transparent !important;
            color: #ffffff !important;
        }
        html.dark input::placeholder,
        html.dark textarea::placeholder {
            color: #8291AA !important;
        }
        html.dark .hover\\:bg-slate-50:hover,
        html.dark .hover\\:bg-slate-100:hover,
        html.dark .hover\\:bg-blue-50:hover {
            background-color: #1B2C4E !important;
        }
    `;
    document.head.appendChild(style);
}

function applyTheme(modeOrTheme) {
    injectThemeStyles();
    const mode = (modeOrTheme === 'system' || modeOrTheme === 'light' || modeOrTheme === 'dark')
        ? modeOrTheme
        : getThemeMode();
    const resolved = mode === 'system'
        ? ((window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light')
        : mode;
    const isDark = resolved === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-theme-mode', mode);
    updateThemeToggleButtons(isDark, mode);
    document.querySelectorAll('[data-ch-theme-choice]').forEach((el) => {
        const active = el.getAttribute('data-ch-theme-choice') === mode;
        el.classList.toggle('ch-theme-active', active);
        el.classList.toggle('bg-[#3978F6]', active);
        el.classList.toggle('text-white', active);
        el.classList.toggle('text-[#A7B4CC]', !active);
    });
}

function setThemeMode(mode) {
    const next = ['system', 'light', 'dark'].includes(mode) ? mode : 'system';
    safeStorageSet(THEME_STORAGE_KEY, next);
    applyTheme(next);
}

window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY) {
        applyTheme(e.newValue || 'system');
    }
});

function toggleTheme() {
    const order = ['system', 'light', 'dark'];
    const cur = getThemeMode();
    const next = order[(order.indexOf(cur) + 1) % order.length];
    setThemeMode(next);
}

if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
        if (getThemeMode() === 'system') applyTheme('system');
    };
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onSystemChange);
    else if (typeof mq.addListener === 'function') mq.addListener(onSystemChange);
}

function updateThemeToggleButtons(isDark, mode = getThemeMode()) {
    const labelMap = { system: 'System', light: 'Day', dark: 'Night' };
    const iconMap = {
        system: '<i class="fas fa-desktop text-[#3978F6]" aria-hidden="true"></i>',
        light: '<i class="fas fa-sun text-amber-500" aria-hidden="true"></i>',
        dark: '<i class="fas fa-moon text-indigo-400" aria-hidden="true"></i>'
    };
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', `Theme: ${labelMap[mode] || 'System'} (click to switch)`);
        btn.title = `Theme: ${labelMap[mode] || 'System'} (System → Day → Night)`;
        btn.innerHTML = `${iconMap[mode] || iconMap.system}<span class="hidden sm:inline">${labelMap[mode] || 'System'}</span>`;
    });
}

function ensureThemeToggleInNav() {
    const nav = document.querySelector('nav');
    if (!nav) return;
    const container = nav.querySelector('.flex.items-center.justify-between') || nav.firstElementChild;
    if (!container) return;
    ensureMobileMenuInNav(nav, container);
}

function ensureMobileMenuInNav(nav, container) {
    if (!nav || !container || nav.querySelector('[data-mobile-menu-btn]') || document.getElementById('chMobileNavBtn') || nav.querySelector('.hidden.md\\:flex')) return;

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.setAttribute('data-mobile-menu-btn', 'true');
    menuBtn.setAttribute('aria-label', 'Toggle navigation menu');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.className = 'md:hidden p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
    menuBtn.innerHTML = '<i class="fas fa-bars text-base" aria-hidden="true"></i>';

    const drawer = document.createElement('div');
    drawer.setAttribute('data-mobile-drawer', 'true');
    drawer.className = 'hidden md:hidden border-t border-slate-200 px-4 py-3 space-y-2 bg-white';
    drawer.innerHTML = `
        <a href="index.html" class="block px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100"><i class="fas fa-home mr-2 text-blue-600" aria-hidden="true"></i>Home</a>
        <a href="home.html" class="block px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100"><i class="fas fa-briefcase mr-2 text-blue-600" aria-hidden="true"></i>Live Jobs</a>
        <a href="dashboard.html" class="block px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100"><i class="fas fa-chart-line mr-2 text-blue-600" aria-hidden="true"></i>Account Centre</a>
        <a href="apply.html" class="block px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100"><i class="fas fa-file-alt mr-2 text-blue-600" aria-hidden="true"></i>Quick Apply</a>
    `;

    menuBtn.addEventListener('click', () => {
        const isOpen = !drawer.classList.contains('hidden');
        drawer.classList.toggle('hidden', isOpen);
        menuBtn.setAttribute('aria-expanded', String(!isOpen));
    });

    const rightGroup = container.querySelector('[data-theme-toggle]')?.parentElement;
    if (rightGroup && rightGroup !== container) {
        rightGroup.appendChild(menuBtn);
    } else {
        container.appendChild(menuBtn);
    }
    nav.appendChild(drawer);
}

// Safe HTML escaping to prevent XSS when rendering untrusted values
function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Safe URL validation (allows only http/https or relative paths)
function sanitizeUrl(url, allowRelative = false) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (allowRelative && (trimmed.startsWith('/') || /^[a-zA-Z0-9._-]+\.html([?#].*)?$/.test(trimmed))) {
        return trimmed;
    }
    try {
        const parsed = new URL(trimmed, window.location.origin);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.href;
        }
    } catch {
        return '';
    }
    return '';
}

// Safe storage helpers to handle disabled/full/corrupted browser storage
function safeStorageGet(key, storage = window.localStorage) {
    try {
        return storage.getItem(key);
    } catch {
        return null;
    }
}

function safeStorageSet(key, value, storage = window.localStorage) {
    try {
        storage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

function safeStorageRemove(key, storage = window.localStorage) {
    try {
        storage.removeItem(key);
        return true;
    } catch {
        return false;
    }
}

function safeJsonParse(raw, fallback = null) {
    if (!raw || typeof raw !== 'string') return fallback;
    try {
        const parsed = JSON.parse(raw);
        return parsed === null ? fallback : parsed;
    } catch {
        return fallback;
    }
}

// Remove legacy insecure localStorage keys that previously held plaintext passwords or unverified sessions
function purgeLegacyInsecureStorage() {
    safeStorageRemove('careerhubUsers');
    safeStorageRemove('careerhubUser');
    safeStorageRemove('loggedInAt');
}

// Validate redirect target to prevent open-redirect vulnerabilities
function getSafeRedirectTarget(rawTarget, fallback = 'home.html') {
    if (!rawTarget || typeof rawTarget !== 'string') return fallback;
    try {
        const resolved = new URL(rawTarget, window.location.origin);
        if (resolved.origin !== window.location.origin) return fallback;
        const pathAndQuery = resolved.pathname + resolved.search + resolved.hash;
        // Avoid redirecting back to login or signup pages
        if (/\/(login|create-account)\.html/i.test(resolved.pathname)) {
            return fallback;
        }
        return pathAndQuery || fallback;
    } catch {
        return fallback;
    }
}

function saveRequestedRedirect(url) {
    const safeTarget = getSafeRedirectTarget(url || window.location.href, '');
    if (safeTarget) {
        safeStorageSet('redirectAfterLogin', safeTarget, window.sessionStorage);
    }
}

function handlePostLoginRedirect(defaultTarget = 'home.html') {
    const params = new URLSearchParams(window.location.search);
    const paramRedirect = params.get('redirect');
    const storedRedirect = safeStorageGet('redirectAfterLogin', window.sessionStorage);
    safeStorageRemove('redirectAfterLogin', window.sessionStorage);

    const target = getSafeRedirectTarget(paramRedirect || storedRedirect, defaultTarget);
    window.location.href = target;
}

// Fetch verified session from server
async function fetchSessionUser() {
    if (window.location.protocol === 'file:') {
        currentSessionUser = null;
        return null;
    }
    try {
        const res = await fetch('/api/auth/me', {
            method: 'GET',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' }
        });
        if (!res.ok) {
            currentSessionUser = null;
            return null;
        }
        const data = await res.json();
        currentSessionUser = data && data.authenticated ? data.user : null;
        return currentSessionUser;
    } catch {
        currentSessionUser = null;
        return null;
    }
}

function initializeAuth() {
    purgeLegacyInsecureStorage();
    authReadyPromise = fetchSessionUser().then((user) => {
        updateNavBarAuth(user);
        document.dispatchEvent(new CustomEvent('careerhub:auth-changed', { detail: { user } }));
        return user;
    });
    return authReadyPromise;
}

function getUserProfile() {
    return currentSessionUser;
}

function isUserLoggedIn() {
    return currentSessionUser !== null;
}

async function logoutUser() {
    try {
        await fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'same-origin'
        });
    } catch {
        // Ignore network errors on logout and clear client state anyway
    }
    currentSessionUser = null;
    safeStorageRemove('redirectAfterLogin', window.sessionStorage);
    window.location.href = 'login.html';
}

function requireAuth() {
    const ready = authReadyPromise || initializeAuth();
    return ready.then((user) => {
        if (!user) {
            saveRequestedRedirect(window.location.href);
            window.location.href = `login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
            return null;
        }
        return user;
    });
}

// Safely update navigation bar based on verified auth state (no untrusted innerHTML interpolation)
function getAccountMenuForRole(role) {
    const r = String(role || 'candidate').toLowerCase();
    if (['super_admin', 'admin', 'moderator', 'support'].includes(r)) {
        return {
            badgeText: r === 'super_admin' ? 'Super Admin' : r === 'moderator' ? 'Moderator' : r === 'support' ? 'Support Staff' : 'Admin Account',
            badgeCls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
            items: [
                { label: 'Admin Dashboard', sub: 'Platform overview & tasks', href: 'admin.html', icon: 'fa-tachometer-alt' },
                { label: 'User Management', sub: 'Search & moderate users', href: 'admin.html?sec=users', icon: 'fa-users' },
                { label: 'Company Management', sub: 'Verify & manage employers', href: 'admin.html?sec=companies', icon: 'fa-building' },
                { label: 'Job Moderation', sub: 'Approve & review listings', href: 'admin.html?sec=jobs', icon: 'fa-briefcase' },
                { label: 'Platform Analytics', sub: 'Growth & CSV exports', href: 'admin.html?sec=analytics', icon: 'fa-chart-bar' },
                { label: 'System Settings', sub: 'Moderation & platform rules', href: 'admin.html?sec=settings', icon: 'fa-cogs' }
            ]
        };
    }
    if (r === 'employer' || r === 'recruiter') {
        return {
            badgeText: r === 'employer' ? 'Employer Account' : 'Recruiter Account',
            badgeCls: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
            items: [
                { label: 'Company Profile', sub: 'Brand & verification details', href: 'employer.html?sec=company', icon: 'fa-building' },
                { label: 'Recruiter Dashboard', sub: 'Overview & hiring metrics', href: 'employer.html', icon: 'fa-chart-pie' },
                { label: 'Manage Jobs', sub: 'Edit, publish & boost jobs', href: 'employer.html?sec=manage-jobs', icon: 'fa-list' },
                { label: 'Applicants / ATS', sub: 'Review candidates & stages', href: 'employer.html?sec=ats', icon: 'fa-columns' },
                { label: 'Interviews', sub: 'Schedule & track interviews', href: 'employer.html?sec=interviews', icon: 'fa-calendar-alt' },
                { label: 'Messages', sub: 'Candidate conversations', href: 'employer.html?sec=messages', icon: 'fa-comments' },
                { label: 'Account Settings', sub: 'Profile & password settings', href: 'employer.html?sec=account', icon: 'fa-cog' }
            ]
        };
    }
    return {
        badgeText: 'Candidate Account',
        badgeCls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        items: [
            { label: 'My Profile', sub: 'Manage personal information', href: 'dashboard.html?tab=profile', icon: 'fa-user' },
            { label: 'Account Centre', sub: 'Your dashboard and activity', href: 'dashboard.html', icon: 'fa-th-large' },
            { label: 'My Applications', sub: 'Track submitted applications', href: 'dashboard.html?tab=applications', icon: 'fa-file-alt' },
            { label: 'Saved Jobs', sub: 'Your bookmarked openings', href: 'dashboard.html?tab=saved', icon: 'fa-bookmark' },
            { label: 'Resume Manager', sub: 'Manage uploaded resumes', href: 'dashboard.html?tab=resumes', icon: 'fa-file-pdf' },
            { label: 'Notifications', sub: 'Manage your alerts', href: 'dashboard.html?tab=notifications', icon: 'fa-bell' },
            { label: 'Account Settings', sub: 'Privacy and preferences', href: 'dashboard.html?tab=settings', icon: 'fa-cog' }
        ]
    };
}

let activeAccountDropdownCleanup = null;

function updateNavBarAuth(user) {
    const authContainer = document.getElementById('authContainer');
    if (!authContainer) return;

    if (typeof activeAccountDropdownCleanup === 'function') {
        activeAccountDropdownCleanup();
        activeAccountDropdownCleanup = null;
    }

    authContainer.replaceChildren();

    if (user) {
        const fullName = String(user.name || 'User').trim();
        const shortName = fullName.split(' ')[0] || 'User';
        const initial = fullName.charAt(0).toUpperCase() || 'U';
        const roleMeta = getAccountMenuForRole(user.role);

        const wrap = document.createElement('div');
        wrap.className = 'relative';

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.id = 'chAccountTrigger';
        trigger.setAttribute('aria-haspopup', 'menu');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.setAttribute('aria-label', `Open account menu for ${fullName}`);
        trigger.className = 'flex items-center gap-2.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-[#263653] bg-[#14213D] hover:border-[#3978F6]/70 text-left transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3978F6]';

        const safePic = sanitizeUrl(user.picture);
        if (safePic) {
            const avatar = document.createElement('img');
            avatar.src = safePic;
            avatar.alt = `${shortName} profile photo`;
            avatar.className = 'w-8 h-8 rounded-full object-cover border border-[#3978F6]/50 shrink-0';
            avatar.referrerPolicy = 'no-referrer';
            trigger.appendChild(avatar);
        } else {
            const avatarCircle = document.createElement('span');
            avatarCircle.className = 'w-8 h-8 rounded-full bg-[#5B5CE6] text-white font-bold text-xs flex items-center justify-center shrink-0';
            avatarCircle.textContent = initial;
            trigger.appendChild(avatarCircle);
        }

        const textWrap = document.createElement('div');
        textWrap.className = 'hidden sm:block min-w-0';

        const nameEl = document.createElement('p');
        nameEl.className = 'text-xs font-bold text-[#F8FAFC] leading-tight truncate max-w-[140px]';
        nameEl.textContent = shortName;

        const emailEl = document.createElement('p');
        emailEl.className = 'text-[11px] text-[#A7B4CC] leading-tight truncate max-w-[165px]';
        emailEl.textContent = user.email || '';

        textWrap.appendChild(nameEl);
        textWrap.appendChild(emailEl);
        trigger.appendChild(textWrap);

        const chevron = document.createElement('i');
        chevron.className = 'fas fa-chevron-down text-[10px] text-[#A7B4CC] transition-transform duration-200 ml-0.5 shrink-0';
        chevron.setAttribute('aria-hidden', 'true');
        trigger.appendChild(chevron);

        // Dropdown Menu Panel
        const menu = document.createElement('div');
        menu.id = 'chAccountDropdown';
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-labelledby', 'chAccountTrigger');
        menu.className = 'absolute right-0 mt-2.5 w-[calc(100vw-2rem)] sm:w-80 max-w-[320px] rounded-2xl bg-[#14213D] border border-[#263653] shadow-2xl overflow-hidden z-[80] opacity-0 scale-95 pointer-events-none transition-all duration-150 origin-top-right';

        // Dropdown Header
        const header = document.createElement('div');
        header.className = 'ch-dd-divider px-4 py-3.5 border-b border-[#263653] space-y-1.5';

        const hName = document.createElement('p');
        hName.className = 'ch-dd-title text-sm font-bold text-[#F8FAFC] leading-tight truncate';
        hName.textContent = fullName;

        const hEmail = document.createElement('p');
        hEmail.className = 'ch-dd-sub text-xs text-[#A7B4CC] leading-tight truncate';
        hEmail.textContent = user.email || '';

        const hBadge = document.createElement('span');
        hBadge.className = `inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${roleMeta.badgeCls}`;
        hBadge.textContent = roleMeta.badgeText;

        header.appendChild(hName);
        header.appendChild(hEmail);
        header.appendChild(hBadge);
        menu.appendChild(header);

        // Menu Items
        const itemsWrap = document.createElement('div');
        itemsWrap.className = 'py-1.5 max-h-[60vh] overflow-y-auto';
        const curHref = `${window.location.pathname.split('/').pop() || 'home.html'}${window.location.search}`;

        roleMeta.items.forEach((item) => {
            const a = document.createElement('a');
            a.href = item.href;
            a.setAttribute('role', 'menuitem');
            const isActive = curHref === item.href;
            a.className = `ch-dd-item flex items-center justify-between gap-3 px-4 py-2.5 transition group ${isActive ? 'bg-[#3978F6]/15 border-l-2 border-l-[#3978F6]' : 'hover:bg-[#1B2C4E]'}`;

            const left = document.createElement('div');
            left.className = 'flex items-center gap-3 min-w-0';

            const ic = document.createElement('i');
            ic.className = `fas ${item.icon} w-4 text-center text-xs ${isActive ? 'text-[#3978F6]' : 'text-[#3978F6]/90 group-hover:text-[#3978F6]'}`;
            ic.setAttribute('aria-hidden', 'true');

            const txt = document.createElement('div');
            txt.className = 'min-w-0';

            const lbl = document.createElement('p');
            lbl.className = 'ch-dd-title text-xs font-semibold text-[#F8FAFC] leading-tight';
            lbl.textContent = item.label;

            const sub = document.createElement('p');
            sub.className = 'ch-dd-sub text-[11px] text-[#8291AA] leading-tight mt-0.5 truncate';
            sub.textContent = item.sub;

            txt.appendChild(lbl);
            txt.appendChild(sub);
            left.appendChild(ic);
            left.appendChild(txt);

            const arrow = document.createElement('i');
            arrow.className = 'fas fa-chevron-right text-[10px] text-[#8291AA] group-hover:text-[#F8FAFC] shrink-0';
            arrow.setAttribute('aria-hidden', 'true');

            a.appendChild(left);
            a.appendChild(arrow);
            itemsWrap.appendChild(a);
        });
        menu.appendChild(itemsWrap);

        // Theme Switcher Row (System / Light / Dark)
        const themeRow = document.createElement('div');
        themeRow.className = 'ch-dd-divider px-4 py-2.5 border-t border-[#263653] flex items-center justify-between gap-2';
        const themeLbl = document.createElement('span');
        themeLbl.className = 'ch-dd-sub text-[11px] font-semibold text-[#A7B4CC] flex items-center gap-2';
        themeLbl.innerHTML = '<i class="fas fa-adjust text-[#3978F6]" aria-hidden="true"></i> Theme';
        const themeGroup = document.createElement('div');
        themeGroup.className = 'ch-dd-track inline-flex rounded-lg bg-[#0B152A] border border-[#263653] p-0.5 text-[10px] font-bold';
        const curMode = getThemeMode();
        [
            ['system', 'System'],
            ['light', 'Light'],
            ['dark', 'Dark']
        ].forEach(([mVal, mLbl]) => {
            const tb = document.createElement('button');
            tb.type = 'button';
            tb.setAttribute('data-ch-theme-choice', mVal);
            const active = curMode === mVal;
            tb.className = `px-2 py-1 rounded-md transition ${active ? 'ch-theme-active bg-[#3978F6] text-white' : 'text-[#A7B4CC] hover:text-white'}`;
            tb.textContent = mLbl;
            tb.addEventListener('click', (e) => {
                e.stopPropagation();
                setThemeMode(mVal);
            });
            themeGroup.appendChild(tb);
        });
        themeRow.appendChild(themeLbl);
        themeRow.appendChild(themeGroup);
        menu.appendChild(themeRow);

        // Separated Logout Footer
        const footer = document.createElement('div');
        footer.className = 'ch-dd-divider border-t border-[#263653] p-1.5';

        const logoutBtn = document.createElement('button');
        logoutBtn.type = 'button';
        logoutBtn.setAttribute('role', 'menuitem');
        logoutBtn.className = 'w-full px-3 py-2.5 rounded-xl text-[#F87171] hover:bg-[#EF4444]/10 flex items-center gap-2.5 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F87171]';
        logoutBtn.innerHTML = '<i class="fas fa-sign-out-alt w-4 text-center" aria-hidden="true"></i> <span>Logout</span>';
        logoutBtn.addEventListener('click', async () => {
            logoutBtn.disabled = true;
            logoutBtn.querySelector('span').textContent = 'Signing out...';
            await logoutUser();
        });
        footer.appendChild(logoutBtn);
        menu.appendChild(footer);

        let isOpen = false;
        const setOpen = (next) => {
            isOpen = Boolean(next);
            trigger.setAttribute('aria-expanded', String(isOpen));
            chevron.style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
            if (isOpen) {
                menu.classList.remove('opacity-0', 'scale-95', 'pointer-events-none');
                menu.classList.add('opacity-100', 'scale-100', 'pointer-events-auto');
            } else {
                menu.classList.add('opacity-0', 'scale-95', 'pointer-events-none');
                menu.classList.remove('opacity-100', 'scale-100', 'pointer-events-auto');
            }
        };

        const onTriggerClick = (e) => {
            e.stopPropagation();
            setOpen(!isOpen);
        };
        const onDocClick = (e) => {
            if (isOpen && !wrap.contains(e.target)) setOpen(false);
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                setOpen(false);
                trigger.focus();
            }
        };

        trigger.addEventListener('click', onTriggerClick);
        document.addEventListener('click', onDocClick);
        document.addEventListener('keydown', onKeyDown);

        activeAccountDropdownCleanup = () => {
            document.removeEventListener('click', onDocClick);
            document.removeEventListener('keydown', onKeyDown);
        };

        wrap.appendChild(trigger);
        wrap.appendChild(menu);
        authContainer.appendChild(wrap);
        return;
    }

    const currentPath = encodeURIComponent(window.location.pathname + window.location.search);
    const loginHref = /\/(login|create-account)\.html/i.test(window.location.pathname)
        ? 'login.html'
        : `login.html?redirect=${currentPath}`;
    const signupHref = /\/(login|create-account)\.html/i.test(window.location.pathname)
        ? 'create-account.html'
        : `create-account.html?redirect=${currentPath}`;

    const loginLink = document.createElement('a');
    loginLink.href = loginHref;
    loginLink.className = 'px-3.5 py-2 text-sm text-slate-700 font-semibold rounded-lg hover:bg-slate-100 transition flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
    loginLink.innerHTML = '<i class="fas fa-sign-in-alt text-xs" aria-hidden="true"></i> Login';

    const signupLink = document.createElement('a');
    signupLink.href = signupHref;
    signupLink.className = 'px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-sm transition flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
    signupLink.innerHTML = '<i class="fas fa-user-plus text-xs" aria-hidden="true"></i> Sign Up';

    authContainer.appendChild(loginLink);
    authContainer.appendChild(signupLink);
}

// Shared Google Identity Services flow for login.html and create-account.html
async function initGoogleAuthFlow({
    buttonContainerId,
    statusContainerId,
    statusTextId,
    buttonText = 'continue_with'
}) {
    const btnHost = document.getElementById(buttonContainerId);
    const statusBox = document.getElementById(statusContainerId);
    const statusText = document.getElementById(statusTextId);

    function showStatus(message, isError = true) {
        if (!statusBox || !statusText) return;
        statusText.textContent = message;
        statusBox.classList.remove('hidden');
        if (isError) {
            statusBox.className = 'p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs sm:text-sm';
            statusText.className = 'text-rose-300 font-semibold';
        } else {
            statusBox.className = 'p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs sm:text-sm';
            statusText.className = 'text-emerald-300 font-semibold';
        }
    }

    const googleSvgLogo = `
        <svg viewBox="0 0 24 24" class="w-5 h-5 shrink-0" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
        </svg>
    `;

    function renderDisabledGoogleButton(label) {
        if (!btnHost) return;
        btnHost.replaceChildren();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = true;
        btn.className = 'ch-google-btn';
        btn.innerHTML = `${googleSvgLogo}<span class="ch-google-btn-title">${escapeHtml(label)}</span>`;
        btnHost.appendChild(btn);
    }

    if (window.location.protocol === 'file:') {
        renderDisabledGoogleButton('Google Sign-In requires http://localhost');
        showStatus('Google Sign-In cannot run from file://. Start the Node server with "npm start" and open http://localhost:8000.');
        return;
    }

    let config;
    try {
        const res = await fetch('/api/config', {
            method: 'GET',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' }
        });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        config = await res.json();
    } catch {
        renderDisabledGoogleButton('Google Sign-In unavailable (server not running)');
        showStatus('Auth backend is not reachable. Start the Express server ("npm start") so Google tokens can be verified securely on the server.');
        return;
    }

    if (!config.googleEnabled || !config.googleClientId) {
        renderDisabledGoogleButton('Google Sign-In not configured');
        showStatus('Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID in your .env or deployment environment variables to enable it.');
        return;
    }

    // Wait briefly for async Google Identity Services script if needed
    const waitForGsi = () =>
        new Promise((resolve) => {
            if (window.google?.accounts?.id) return resolve(true);
            let attempts = 0;
            const timer = setInterval(() => {
                attempts += 1;
                if (window.google?.accounts?.id) {
                    clearInterval(timer);
                    resolve(true);
                } else if (attempts >= 30) {
                    clearInterval(timer);
                    resolve(false);
                }
            }, 100);
        });

    const gsiLoaded = await waitForGsi();
    if (!gsiLoaded) {
        renderDisabledGoogleButton('Google Sign-In failed to load');
        showStatus('Google Identity Services failed to load. Check your internet connection or ad-blocker and refresh.');
        return;
    }

    window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: async (response) => {
            if (!response || !response.credential) {
                showStatus('Google did not return a credential token. Please try again.');
                return;
            }
            try {
                showStatus('Verifying your Google account...', false);
                const verifyRes = await fetch('/api/auth/google', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ credential: response.credential })
                });
                const data = await verifyRes.json().catch(() => ({}));
                if (!verifyRes.ok || !data.authenticated) {
                    throw new Error(data.error || 'Server failed to verify Google sign-in.');
                }
                currentSessionUser = data.user;
                const role = data.user?.role;
                const roleFallback = ['super_admin', 'admin', 'moderator', 'support'].includes(role)
                    ? 'admin.html'
                    : (role === 'employer' || role === 'recruiter')
                        ? 'employer.html'
                        : 'home.html';
                showStatus('Signed in with Google! Redirecting...', false);
                setTimeout(() => handlePostLoginRedirect(roleFallback), 600);
            } catch (err) {
                showStatus(err.message || 'Google sign-in failed. Please try again.');
            }
        }
    });

    if (btnHost) {
        btnHost.style.colorScheme = 'light';
        btnHost.classList.add('flex', 'justify-center', 'items-center', 'w-full');

        let renderedWidth = 0;
        const renderGisBtn = () => {
            const measured = Math.floor(btnHost.getBoundingClientRect().width || btnHost.clientWidth || 360);
            const viewportCap = Math.max(200, (document.documentElement.clientWidth || window.innerWidth || 375) - 84);
            const available = Math.min(measured, viewportCap);
            const targetWidth = Math.min(360, Math.max(196, available - 32));
            if (renderedWidth && Math.abs(targetWidth - renderedWidth) < 4) return;
            renderedWidth = targetWidth;
            btnHost.replaceChildren();
            window.google.accounts.id.renderButton(btnHost, {
                type: 'standard',
                theme: 'outline',
                size: 'large',
                shape: 'pill',
                logo_alignment: 'left',
                width: targetWidth,
                text: buttonText || 'continue_with'
            });
            const gsiIframe = btnHost.querySelector('iframe');
            if (gsiIframe && gsiIframe.style.width && gsiIframe.style.width.endsWith('px')) {
                const w = parseInt(gsiIframe.style.width, 10);
                if (w > 0) gsiIframe.style.width = `${w + 8}px`;
            }
        };

        renderGisBtn();

        if (!btnHost.dataset.chGisBound) {
            btnHost.dataset.chGisBound = '1';
            let resizeTimer = null;
            const scheduleRerender = () => {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(renderGisBtn, 120);
            };
            window.addEventListener('resize', scheduleRerender);
            if (typeof ResizeObserver === 'function') {
                const observer = new ResizeObserver(scheduleRerender);
                observer.observe(btnHost);
            }
        }
    }
}

function ensureMobileHamburgerNav() {
    const nav = document.querySelector('nav');
    if (!nav || document.getElementById('chMobileNavBtn')) return;
    const desktopMenu = nav.querySelector('.hidden.md\\:flex');
    if (!desktopMenu) return;
    desktopMenu.classList.add('ch-nav-pills');

    const links = Array.from(desktopMenu.querySelectorAll('a'));
    if (!links.length) return;

    const rightBox = nav.querySelector('#authContainer')?.parentElement || nav.querySelector('.max-w-7xl');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'chMobileNavBtn';
    btn.setAttribute('aria-label', 'Toggle navigation menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.className = 'md:hidden w-9 h-9 rounded-xl border border-slate-200 dark:border-[#263653] bg-white dark:bg-[#14213D] text-slate-700 dark:text-slate-200 hover:border-blue-400 flex items-center justify-center shrink-0 transition';
    btn.innerHTML = '<i class="fas fa-bars text-sm" aria-hidden="true"></i>';

    const authContainer = nav.querySelector('#authContainer');
    if (authContainer && authContainer.parentElement) {
        authContainer.parentElement.insertBefore(btn, authContainer.nextSibling);
    } else if (rightBox) {
        rightBox.appendChild(btn);
    }

    const drawer = document.createElement('div');
    drawer.id = 'chMobileNavDrawer';
    drawer.className = 'hidden md:hidden border-t border-slate-200 dark:border-[#263653] bg-white dark:bg-[#0B1222] px-4 py-3 space-y-1 shadow-lg';
    const currentPath = window.location.pathname.split('/').pop() || 'index.html';

    drawer.innerHTML = links.map((a) => {
        const href = a.getAttribute('href') || '#';
        const targetFile = href.replace(/^\//, '').split('?')[0];
        const isCurrent = targetFile === currentPath || (currentPath === '' && targetFile === 'index.html');
        const cls = isCurrent
            ? 'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold bg-blue-50 dark:bg-blue-600/20 text-blue-600 dark:text-blue-400'
            : 'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#14213D]';
        return `<a href="${href}" class="${cls}">${a.innerHTML}</a>`;
    }).join('');
    nav.appendChild(drawer);

    const toggleDrawer = (open) => {
        const willOpen = typeof open === 'boolean' ? open : drawer.classList.contains('hidden');
        drawer.classList.toggle('hidden', !willOpen);
        btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        btn.innerHTML = willOpen
            ? '<i class="fas fa-times text-sm" aria-hidden="true"></i>'
            : '<i class="fas fa-bars text-sm" aria-hidden="true"></i>';
    };

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDrawer();
    });
    document.addEventListener('click', (e) => {
        if (!nav.contains(e.target)) toggleDrawer(false);
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') toggleDrawer(false);
    });
}

// Apply saved theme immediately to minimize flash, then wire nav toggle on DOMContentLoaded
applyTheme(getPreferredTheme());

document.addEventListener('DOMContentLoaded', () => {
    applyTheme(getPreferredTheme());
    ensureThemeToggleInNav();
    ensureMobileHamburgerNav();
    initializeAuth();
});
