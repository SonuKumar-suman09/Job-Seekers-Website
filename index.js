// ====== DOM ELEMENTS ====== 
const searchBtn = document.getElementById('search-btn');
const loginBtn = document.getElementById('login-btn');
const menuBtn = document.getElementById('menu-btn');
const searchPanel = document.getElementById('search-panel');
const loginPanel = document.getElementById('login-panel');
const searchInput = document.getElementById('search-input');

// ====== NAVIGATION & MENU FUNCTIONS ====== 
if (menuBtn) {
    menuBtn.addEventListener('click', () => {
        console.log('Menu clicked');
    });
}

if (searchBtn && searchPanel) {
    searchBtn.addEventListener('click', (e) => {
        e.preventDefault();
        searchPanel.classList.toggle('active');
        if (loginPanel) loginPanel.classList.remove('active');
    });
}

if (loginBtn && loginPanel) {
    loginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        loginPanel.classList.toggle('active');
        if (searchPanel) searchPanel.classList.remove('active');
    });
}

// Close panels when clicking outside
document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-panel') && 
        !e.target.closest('.login-panel') &&
        !e.target.closest('#search-btn') &&
        !e.target.closest('#login-btn')) {
        if (searchPanel) searchPanel.classList.remove('active');
        if (loginPanel) loginPanel.classList.remove('active');
    }
});

// ====== SEARCH FUNCTIONALITY ====== 
if (searchInput) {
    searchInput.addEventListener('keyup', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        console.log('Searching for:', searchTerm);
    });
}

// ====== LOGIN HANDLER ====== 
function handleLogin(event) {
    event.preventDefault();
    const email = event.target.querySelector('input[type="email"]').value;
    const password = event.target.querySelector('input[type="password"]').value;
    
    if (email && password.length >= 6) {
        alert('Login successful! Redirecting...');
        setTimeout(() => {
            window.location.href = 'home.html';
        }, 1000);
    } else {
        alert('Please enter valid email and password (min 6 characters)');
    }
}

// ====== SMOOTH SCROLL & ANIMATIONS ====== 
window.addEventListener('scroll', () => {
    if (searchPanel) searchPanel.classList.remove('active');
    if (loginPanel) loginPanel.classList.remove('active');
});

// ====== UTILITY FUNCTIONS ====== 
function showNotification(message, type = 'success', duration = 4000) {
    const notification = document.createElement('div');
    
    const styles = {
        success: { bg: 'bg-gradient-to-r from-green-500 to-green-600', icon: 'check-circle', ring: 'ring-green-300' },
        error: { bg: 'bg-gradient-to-r from-red-500 to-red-600', icon: 'times-circle', ring: 'ring-red-300' },
        info: { bg: 'bg-gradient-to-r from-blue-500 to-cyan-500', icon: 'info-circle', ring: 'ring-blue-300' }
    };
    
    const style = styles[type] || styles.success;
    const existingNotifs = document.querySelectorAll('.custom-notification');
    const topOffset = 20 + (existingNotifs.length * 90);
    
    notification.className = `custom-notification fixed right-4 p-4 pr-12 rounded-xl text-white font-semibold z-50 shadow-2xl ring-2 ${style.bg} ${style.ring} transform transition-all duration-300`;
    notification.style.top = `${topOffset}px`;
    notification.style.opacity = '0';
    notification.style.transform = 'translateX(400px)';
    notification.style.minWidth = '320px';
    
    const safeMsg = typeof escapeHtml === 'function' ? escapeHtml(message) : String(message ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    notification.innerHTML = `
        <div class="flex items-start gap-3">
            <i class="fas fa-${style.icon} text-2xl flex-shrink-0 mt-1" aria-hidden="true"></i>
            <p class="flex-1">${safeMsg}</p>
            <button type="button" onclick="this.parentElement.parentElement.remove()" aria-label="Close notification" class="absolute top-3 right-3 text-white hover:text-gray-200">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
        </div>
    `;
    
    document.body.appendChild(notification);
    setTimeout(() => { notification.style.opacity = '1'; notification.style.transform = 'translateX(0)'; }, 10);
    setTimeout(() => {
        notification.style.opacity = '0';
        notification.style.transform = 'translateX(400px)';
        setTimeout(() => notification.remove(), 300);
    }, duration);
}

// ====== HERO LIVE WORKSPACE PREVIEW ======
async function loadHeroLivePreview() {
    const host = document.getElementById('heroLivePreview');
    if (!host || window.location.protocol === 'file:') return;
    try {
        const res = await fetch('/api/jobs', { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const data = await res.json();
        const jobs = Array.isArray(data.jobs) ? data.jobs : [];
        if (jobs.length === 0) return;

        // Pick up to 3 diverse companies
        const seen = new Set();
        const picks = [];
        for (const job of jobs) {
            if (!seen.has(job.company)) {
                seen.add(job.company);
                picks.push(job);
            }
            if (picks.length >= 3) break;
        }

        const esc = typeof escapeHtml === 'function'
            ? escapeHtml
            : (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

        host.innerHTML = picks.map((job) => {
            const initial = esc((job.company || 'C').charAt(0).toUpperCase());
            const logoUrl = typeof job.logo === 'string' && job.logo.startsWith('https://') ? esc(job.logo) : '';
            const avatarHtml = logoUrl
                ? `<div class="w-10 h-10 rounded-xl bg-white border border-white/20 flex items-center justify-center overflow-hidden flex-shrink-0 p-1"><img src="${logoUrl}" alt="${esc(job.company)} logo" class="w-full h-full object-contain" onerror="this.parentElement.innerHTML='<span class=\\'font-bold text-slate-900 text-sm\\'>${initial}</span>'"></div>`
                : `<div class="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center font-bold text-sm flex-shrink-0 text-white">${initial}</div>`;
            return `
                <a href="home.html" class="block p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition group">
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3 min-w-0">
                            ${avatarHtml}
                            <div class="min-w-0">
                                <p class="text-sm font-bold text-white truncate group-hover:text-cyan-300 transition">${esc(job.title)}</p>
                                <p class="text-xs text-slate-300 truncate">${esc(job.company)} • ${esc(job.location)}</p>
                            </div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 whitespace-nowrap">
                            ${esc(job.source || 'Live')}
                        </span>
                    </div>
                </a>
            `;
        }).join('');
    } catch {
        // Keep fallback preview silently
    }
}

document.addEventListener('DOMContentLoaded', loadHeroLivePreview);