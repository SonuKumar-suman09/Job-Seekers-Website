// ====== AUTHENTICATION, THEME & SECURITY UTILITIES ======

let currentSessionUser = null;
let authReadyPromise = null;
const THEME_STORAGE_KEY = 'careerhubTheme';

function getPreferredTheme() {
    const saved = safeStorageGet(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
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
        html.dark .text-blue-700 { color: #93c5fd !important; }
        html.dark .text-purple-700 { color: #d8b4fe !important; }
        html.dark .text-emerald-700 { color: #6ee7b7 !important; }
        html.dark .border-amber-200 { border-color: rgba(245, 158, 11, 0.35) !important; }
        html.dark .border-emerald-200 { border-color: rgba(16, 185, 129, 0.35) !important; }
        html.dark body {
            background: #080F20 !important;
            background-image: none !important;
            color: #F8FAFC !important;
        }
        html.dark nav {
            background-color: rgba(11, 19, 43, 0.96) !important;
            backdrop-filter: blur(12px);
            color: #F8FAFC !important;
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
        html.dark nav a:hover {
            color: #ffffff !important;
            background-color: rgba(255, 255, 255, 0.08) !important;
        }
        html.dark nav a[aria-current="page"] {
            background-color: rgba(57, 120, 246, 0.22) !important;
            color: #60a5fa !important;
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
            color: #A7B4CC !important;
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

function applyTheme(theme) {
    injectThemeStyles();
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    updateThemeToggleButtons(isDark);
}

function toggleTheme() {
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    const nextTheme = isCurrentlyDark ? 'light' : 'dark';
    safeStorageSet(THEME_STORAGE_KEY, nextTheme);
    applyTheme(nextTheme);
}

function updateThemeToggleButtons(isDark) {
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', isDark ? 'Switch to Day theme' : 'Switch to Night theme');
        btn.title = isDark ? 'Switch to Day theme' : 'Switch to Night theme';
        btn.innerHTML = isDark
            ? '<i class="fas fa-sun text-amber-400" aria-hidden="true"></i><span class="hidden sm:inline">Day</span>'
            : '<i class="fas fa-moon text-indigo-600" aria-hidden="true"></i><span class="hidden sm:inline">Night</span>';
    });
}

function ensureThemeToggleInNav() {
    const nav = document.querySelector('nav');
    if (!nav || nav.querySelector('[data-theme-toggle]')) return;
    const container = nav.querySelector('.flex.items-center.justify-between') || nav.firstElementChild;
    if (!container) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-theme-toggle', 'true');
    btn.className = 'px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
    btn.addEventListener('click', toggleTheme);

    const authContainer = document.getElementById('authContainer');
    if (authContainer && authContainer.parentElement === container) {
        const rightGroup = document.createElement('div');
        rightGroup.className = 'flex items-center gap-2.5';
        container.insertBefore(rightGroup, authContainer);
        rightGroup.appendChild(btn);
        rightGroup.appendChild(authContainer);
    } else {
        container.appendChild(btn);
    }

    updateThemeToggleButtons(document.documentElement.classList.contains('dark'));
    ensureMobileMenuInNav(nav, container);
}

function ensureMobileMenuInNav(nav, container) {
    if (!nav || !container || nav.querySelector('[data-mobile-menu-btn]')) return;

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
function updateNavBarAuth(user) {
    const authContainer = document.getElementById('authContainer');
    if (!authContainer) return;

    authContainer.replaceChildren();

    if (user) {
        const shortName = user.name ? String(user.name).split(' ')[0] : 'User';

        const wrapper = document.createElement('div');
        wrapper.className = 'flex items-center gap-3';

        const badge = document.createElement('div');
        badge.className = 'flex items-center gap-2.5 px-3.5 py-2 bg-gradient-to-r from-blue-50 to-blue-100 rounded-lg border border-blue-200 shadow-sm';

        const safePic = sanitizeUrl(user.picture);
        if (safePic) {
            const avatar = document.createElement('img');
            avatar.src = safePic;
            avatar.alt = `${shortName} profile photo`;
            avatar.className = 'w-7 h-7 rounded-full object-cover border border-blue-300';
            avatar.referrerPolicy = 'no-referrer';
            badge.appendChild(avatar);
        } else {
            const icon = document.createElement('i');
            icon.className = 'fas fa-user-circle text-blue-600 text-xl';
            icon.setAttribute('aria-hidden', 'true');
            badge.appendChild(icon);
        }

        const textWrap = document.createElement('div');
        textWrap.className = 'text-sm hidden sm:block';

        const nameEl = document.createElement('p');
        nameEl.className = 'font-bold text-slate-900 leading-tight';
        nameEl.textContent = shortName;

        const emailEl = document.createElement('p');
        emailEl.className = 'text-xs text-slate-600 leading-tight';
        emailEl.textContent = user.email || 'Signed in with Google';

        textWrap.appendChild(nameEl);
        textWrap.appendChild(emailEl);
        badge.appendChild(textWrap);

        const logoutBtn = document.createElement('button');
        logoutBtn.type = 'button';
        logoutBtn.className = 'px-4 py-2 bg-gradient-to-r from-red-500 to-red-600 text-white font-semibold rounded-lg hover:from-red-600 hover:to-red-700 hover:shadow-lg transition-all flex items-center gap-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400';
        logoutBtn.setAttribute('aria-label', 'Log out of CareerHub');
        logoutBtn.addEventListener('click', logoutUser);

        const outIcon = document.createElement('i');
        outIcon.className = 'fas fa-sign-out-alt';
        outIcon.setAttribute('aria-hidden', 'true');
        const outLabel = document.createElement('span');
        outLabel.className = 'hidden sm:inline';
        outLabel.textContent = 'Logout';

        logoutBtn.appendChild(outIcon);
        logoutBtn.appendChild(outLabel);

        wrapper.appendChild(badge);
        wrapper.appendChild(logoutBtn);
        authContainer.appendChild(wrapper);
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
            statusBox.className = 'p-4 bg-red-50 border border-red-200 rounded-lg text-sm';
            statusText.className = 'text-red-700 font-semibold';
        } else {
            statusBox.className = 'p-4 bg-green-50 border border-green-200 rounded-lg text-sm';
            statusText.className = 'text-green-700 font-semibold';
        }
    }

    function renderDisabledGoogleButton(label) {
        if (!btnHost) return;
        btnHost.replaceChildren();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = true;
        btn.className = 'w-full py-2.5 px-4 border border-slate-300 bg-slate-100 text-slate-500 font-semibold rounded-lg cursor-not-allowed flex items-center justify-center gap-2 text-sm';
        btn.innerHTML = '<i class="fab fa-google" aria-hidden="true"></i>';
        const span = document.createElement('span');
        span.textContent = label;
        btn.appendChild(span);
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
                showStatus('Signed in with Google! Redirecting...', false);
                setTimeout(() => handlePostLoginRedirect('home.html'), 600);
            } catch (err) {
                showStatus(err.message || 'Google sign-in failed. Please try again.');
            }
        }
    });

    if (btnHost) {
        btnHost.replaceChildren();
        window.google.accounts.id.renderButton(btnHost, {
            theme: 'outline',
            size: 'large',
            width: 320,
            text: buttonText
        });
    }
}

// Apply saved theme immediately to minimize flash, then wire nav toggle on DOMContentLoaded
applyTheme(getPreferredTheme());

document.addEventListener('DOMContentLoaded', () => {
    applyTheme(getPreferredTheme());
    ensureThemeToggleInNav();
    initializeAuth();
});
