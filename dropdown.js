// ====== REUSABLE SAAS SEARCHABLE MULTI-SELECT DROPDOWN COMPONENT ======

class SearchableDropdown {
    constructor(config) {
        this.host = typeof config.host === 'string' ? document.getElementById(config.host) : config.host;
        if (!this.host) return;

        this.id = config.id || `dd-${Math.random().toString(36).slice(2, 8)}`;
        this.label = config.label || 'Select';
        this.placeholder = config.placeholder || 'Select...';
        this.searchPlaceholder = config.searchPlaceholder || 'Search...';
        this.multi = config.multi !== false;
        this.allowCustom = Boolean(config.allowCustom);
        this.allOptionLabel = config.allOptionLabel || '';
        this.staticOptions = Array.isArray(config.options) ? config.options : [];
        this.asyncFetcher = typeof config.asyncFetcher === 'function' ? config.asyncFetcher : null;
        this.recentKey = config.recentKey || '';
        this.onChange = typeof config.onChange === 'function' ? config.onChange : () => {};

        this.selected = []; // array of { value, label, meta? }
        this.searchQuery = '';
        this.isOpen = false;
        this.isLoading = false;
        this.errorMsg = '';
        this.asyncData = null;
        this.debounceTimer = null;
        this.abortCtrl = null;
        this.activeIndex = -1;

        this.renderShell();
        this.bindGlobalEvents();
    }

    esc(v) {
        if (typeof escapeHtml === 'function') return escapeHtml(v);
        return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    getRecentItems() {
        if (!this.recentKey) return [];
        try {
            const raw = localStorage.getItem(this.recentKey);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch {
            return [];
        }
    }

    saveRecentItem(item) {
        if (!this.recentKey || !item || !item.value) return;
        const current = this.getRecentItems().filter((x) => x.value.toLowerCase() !== item.value.toLowerCase());
        current.unshift({ value: item.value, label: item.label, logo: item.logo || '', industry: item.industry || '', location: item.location || '' });
        try {
            localStorage.setItem(this.recentKey, JSON.stringify(current.slice(0, 6)));
        } catch {}
    }

    setSelectedValues(values = [], triggerChange = false) {
        const list = Array.isArray(values) ? values : [values].filter(Boolean);
        this.selected = list.map((v) => {
            if (typeof v === 'object' && v.value) return v;
            const found = this.staticOptions.find((o) => String(o.value).toLowerCase() === String(v).toLowerCase());
            return found || { value: String(v), label: String(v) };
        });
        this.updateTriggerLabel();
        if (this.isOpen) this.renderMenu();
        if (triggerChange) this.onChange(this.getValues());
    }

    getValues() {
        return this.selected.map((s) => s.value);
    }

    clearAll(triggerChange = true) {
        this.selected = [];
        this.updateTriggerLabel();
        if (this.isOpen) this.renderMenu();
        if (triggerChange) this.onChange([]);
    }

    removeValue(value, triggerChange = true) {
        this.selected = this.selected.filter((s) => s.value.toLowerCase() !== String(value).toLowerCase());
        this.updateTriggerLabel();
        if (this.isOpen) this.renderMenu();
        if (triggerChange) this.onChange(this.getValues());
    }

    renderShell() {
        this.host.classList.add('relative');
        this.host.innerHTML = `
            <label for="${this.id}-trigger" class="block text-xs font-semibold text-slate-600 mb-1.5">${this.esc(this.label)}</label>
            <button type="button" id="${this.id}-trigger" aria-haspopup="listbox" aria-expanded="false" class="w-full h-10 px-3 text-left text-sm bg-white !border !border-slate-300 rounded-xl hover:!border-blue-400 focus:outline-none focus:!border-blue-500 focus:ring-2 focus:ring-blue-100 transition flex items-center justify-between gap-2">
                <span id="${this.id}-summary" class="truncate text-slate-500">${this.esc(this.placeholder)}</span>
                <span class="flex items-center gap-1.5 flex-shrink-0">
                    <span id="${this.id}-count" class="hidden px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-blue-600 text-white">0</span>
                    <i class="fas fa-chevron-down text-xs text-slate-400 transition-transform" id="${this.id}-arrow" aria-hidden="true"></i>
                </span>
            </button>
            <div id="${this.id}-menu" role="listbox" aria-multiselectable="${this.multi}" class="hidden absolute left-0 right-0 mt-1.5 z-50 bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden min-w-[260px]">
                <div class="p-2.5 border-b border-slate-100 bg-slate-50/70">
                    <div class="relative flex items-center">
                        <i class="fas fa-search absolute left-3 text-xs text-slate-400" aria-hidden="true"></i>
                        <input type="text" id="${this.id}-search" placeholder="${this.esc(this.searchPlaceholder)}" autocomplete="off" class="w-full pl-8 pr-8 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                        <button type="button" id="${this.id}-search-clear" aria-label="Clear search" class="hidden absolute right-2.5 text-slate-400 hover:text-slate-700 text-xs">
                            <i class="fas fa-times-circle" aria-hidden="true"></i>
                        </button>
                    </div>
                </div>
                <div id="${this.id}-body" class="max-h-64 overflow-y-auto p-1.5 space-y-1 text-sm"></div>
                <div id="${this.id}-footer" class="px-3 py-2 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2 text-xs"></div>
            </div>
        `;

        this.triggerEl = document.getElementById(`${this.id}-trigger`);
        this.summaryEl = document.getElementById(`${this.id}-summary`);
        this.countEl = document.getElementById(`${this.id}-count`);
        this.arrowEl = document.getElementById(`${this.id}-arrow`);
        this.menuEl = document.getElementById(`${this.id}-menu`);
        this.searchEl = document.getElementById(`${this.id}-search`);
        this.searchClearEl = document.getElementById(`${this.id}-search-clear`);
        this.bodyEl = document.getElementById(`${this.id}-body`);
        this.footerEl = document.getElementById(`${this.id}-footer`);

        this.triggerEl.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggle();
        });

        this.searchEl.addEventListener('input', () => {
            this.searchQuery = this.searchEl.value.trim();
            this.searchClearEl.classList.toggle('hidden', !this.searchQuery);
            this.activeIndex = -1;
            if (this.asyncFetcher) {
                clearTimeout(this.debounceTimer);
                this.debounceTimer = setTimeout(() => this.runAsyncFetch(this.searchQuery), 300);
            } else {
                this.renderMenu();
            }
        });

        this.searchClearEl.addEventListener('click', () => {
            this.searchEl.value = '';
            this.searchQuery = '';
            this.searchClearEl.classList.add('hidden');
            if (this.asyncFetcher) this.runAsyncFetch('');
            else this.renderMenu();
            this.searchEl.focus();
        });

        this.searchEl.addEventListener('keydown', (e) => this.handleKeyDown(e));
        this.triggerEl.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (!this.isOpen) this.open();
            }
        });
    }

    bindGlobalEvents() {
        document.addEventListener('click', (e) => {
            if (this.isOpen && !this.host.contains(e.target)) {
                this.close();
            }
        });
        document.addEventListener('keydown', (e) => {
            if (this.isOpen && e.key === 'Escape') {
                this.close();
                this.triggerEl.focus();
            }
        });
    }

    toggle() {
        if (this.isOpen) this.close();
        else this.open();
    }

    open() {
        // Close any other open dropdowns
        document.querySelectorAll('[id$="-menu"]').forEach((m) => {
            if (m !== this.menuEl) m.classList.add('hidden');
        });
        this.isOpen = true;
        this.menuEl.classList.remove('hidden');
        this.triggerEl.setAttribute('aria-expanded', 'true');
        if (this.arrowEl) this.arrowEl.style.transform = 'rotate(180deg)';

        // Prevent menu from overflowing right edge on small screens
        const rect = this.menuEl.getBoundingClientRect();
        if (rect.right > window.innerWidth - 12) {
            this.menuEl.style.left = 'auto';
            this.menuEl.style.right = '0';
        }

        if (this.asyncFetcher && !this.asyncData) {
            this.runAsyncFetch(this.searchQuery);
        } else {
            this.renderMenu();
        }
        setTimeout(() => this.searchEl?.focus(), 30);
    }

    close() {
        this.isOpen = false;
        this.menuEl.classList.add('hidden');
        this.triggerEl.setAttribute('aria-expanded', 'false');
        if (this.arrowEl) this.arrowEl.style.transform = 'rotate(0deg)';
    }

    async runAsyncFetch(query) {
        if (this.abortCtrl) this.abortCtrl.abort();
        this.abortCtrl = new AbortController();
        this.isLoading = true;
        this.errorMsg = '';
        this.renderMenu();

        try {
            const data = await this.asyncFetcher(query, this.abortCtrl.signal);
            this.asyncData = data;
            this.isLoading = false;
            this.renderMenu();
        } catch (err) {
            if (err.name === 'AbortError') return;
            this.isLoading = false;
            this.errorMsg = err.message || 'Unable to load options.';
            this.renderMenu();
        }
    }

    updateTriggerLabel() {
        if (this.selected.length === 0) {
            this.summaryEl.textContent = this.placeholder;
            this.summaryEl.className = 'truncate text-slate-500';
            this.countEl.classList.add('hidden');
            return;
        }
        this.summaryEl.textContent = this.selected.map((s) => s.label).join(', ');
        this.summaryEl.className = 'truncate text-slate-900 font-semibold';
        if (this.multi) {
            this.countEl.textContent = String(this.selected.length);
            this.countEl.classList.remove('hidden');
        } else {
            this.countEl.classList.add('hidden');
        }
    }

    isItemSelected(value) {
        return this.selected.some((s) => s.value.toLowerCase() === String(value).toLowerCase());
    }

    toggleItem(item) {
        if (this.multi) {
            if (this.isItemSelected(item.value)) {
                this.selected = this.selected.filter((s) => s.value.toLowerCase() !== item.value.toLowerCase());
            } else {
                this.selected.push(item);
                this.saveRecentItem(item);
            }
            this.updateTriggerLabel();
            this.renderMenu();
            this.onChange(this.getValues());
        } else {
            this.selected = [item];
            this.saveRecentItem(item);
            this.updateTriggerLabel();
            this.close();
            this.onChange(this.getValues());
        }
    }

    handleKeyDown(e) {
        const items = Array.from(this.bodyEl.querySelectorAll('[data-dd-option]'));
        if (!items.length) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            this.activeIndex = (this.activeIndex + 1) % items.length;
            this.highlightActive(items);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            this.activeIndex = (this.activeIndex - 1 + items.length) % items.length;
            this.highlightActive(items);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (this.activeIndex >= 0 && items[this.activeIndex]) {
                items[this.activeIndex].click();
            } else if (this.allowCustom && this.searchQuery) {
                this.toggleItem({ value: this.searchQuery, label: this.searchQuery });
            }
        }
    }

    highlightActive(items) {
        items.forEach((el, idx) => {
            el.classList.toggle('bg-blue-50', idx === this.activeIndex);
            if (idx === this.activeIndex) el.scrollIntoView({ block: 'nearest' });
        });
    }

    renderOptionRow(item) {
        const checked = this.isItemSelected(item.value);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-dd-option', item.value);
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', String(checked));
        btn.className = `w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition ${checked ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-100 text-slate-800'}`;

        const left = document.createElement('div');
        left.className = 'flex items-center gap-2.5 min-w-0 flex-1';

        if (this.multi) {
            const box = document.createElement('span');
            box.className = `w-4 h-4 rounded flex items-center justify-center border text-[10px] flex-shrink-0 transition ${checked ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white'}`;
            box.innerHTML = checked ? '<i class="fas fa-check" aria-hidden="true"></i>' : '';
            left.appendChild(box);
        }

        if (item.logo !== undefined) {
            const initials = this.esc((item.label || 'C').slice(0, 2).toUpperCase());
            const avatar = document.createElement('div');
            avatar.className = 'w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden flex-shrink-0 p-0.5 text-[10px] font-bold text-blue-600';
            if (item.logo && item.logo.startsWith('https://')) {
                avatar.innerHTML = `<img src="${this.esc(item.logo)}" alt="" class="w-full h-full object-contain" onerror="this.parentElement.textContent='${initials}'">`;
            } else {
                avatar.textContent = initials;
            }
            left.appendChild(avatar);
        }

        const textWrap = document.createElement('div');
        textWrap.className = 'min-w-0 flex-1';
        const titleEl = document.createElement('p');
        titleEl.className = 'text-xs sm:text-sm font-semibold truncate';
        titleEl.textContent = item.label;
        textWrap.appendChild(titleEl);

        if (item.industry || item.location) {
            const sub = document.createElement('p');
            sub.className = 'text-[11px] text-slate-500 truncate';
            sub.textContent = [item.industry, item.location].filter(Boolean).join(' • ');
            textWrap.appendChild(sub);
        }

        left.appendChild(textWrap);
        btn.appendChild(left);

        if (item.badge) {
            const badge = document.createElement('span');
            badge.className = 'px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex-shrink-0';
            badge.textContent = item.badge;
            btn.appendChild(badge);
        }

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleItem(item);
        });
        return btn;
    }

    renderSectionHeading(text) {
        const h = document.createElement('div');
        h.className = 'px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400';
        h.textContent = text;
        return h;
    }

    renderMenu() {
        this.bodyEl.replaceChildren();
        this.footerEl.replaceChildren();

        if (this.isLoading) {
            this.bodyEl.innerHTML = '<div class="py-6 text-center text-xs text-slate-500"><i class="fas fa-spinner fa-spin mr-1.5 text-blue-600"></i>Searching...</div>';
        } else if (this.errorMsg) {
            this.bodyEl.innerHTML = `<div class="p-3 text-center text-xs text-red-600 bg-red-50 rounded-xl">${this.esc(this.errorMsg)}</div>`;
        } else if (this.asyncFetcher && this.asyncData) {
            const q = this.searchQuery;
            if (!q) {
                if (this.allOptionLabel) {
                    const allBtn = document.createElement('button');
                    allBtn.type = 'button';
                    allBtn.className = 'w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-blue-600 hover:bg-blue-50 transition';
                    allBtn.textContent = this.allOptionLabel;
                    allBtn.addEventListener('click', () => { this.clearAll(); this.close(); });
                    this.bodyEl.appendChild(allBtn);
                }

                const recent = this.getRecentItems();
                if (recent.length) {
                    this.bodyEl.appendChild(this.renderSectionHeading('Recently Searched'));
                    recent.forEach((r) => this.bodyEl.appendChild(this.renderOptionRow(r)));
                }

                const popular = (this.asyncData.popular || []).map((c) => ({
                    value: c.display_name,
                    label: c.display_name,
                    logo: c.logo_url || '',
                    industry: c.industry,
                    location: c.headquarters
                }));
                if (popular.length) {
                    this.bodyEl.appendChild(this.renderSectionHeading('Popular Companies'));
                    popular.forEach((p) => this.bodyEl.appendChild(this.renderOptionRow(p)));
                }

                const trending = (this.asyncData.trending || []).filter((t) => !t.is_popular).map((c) => ({
                    value: c.display_name,
                    label: c.display_name,
                    logo: c.logo_url || '',
                    industry: c.industry,
                    location: c.headquarters,
                    badge: 'Trending'
                }));
                if (trending.length) {
                    this.bodyEl.appendChild(this.renderSectionHeading('Trending Startups'));
                    trending.forEach((t) => this.bodyEl.appendChild(this.renderOptionRow(t)));
                }
            } else {
                const list = (this.asyncData.companies || []).map((c) => ({
                    value: c.display_name,
                    label: c.display_name,
                    logo: c.logo_url || '',
                    industry: c.industry,
                    location: c.headquarters,
                    badge: c.verification_status === 'discovered' ? 'Discovered' : ''
                }));
                if (list.length) {
                    this.bodyEl.appendChild(this.renderSectionHeading(`Search Results (${this.asyncData.total})`));
                    list.forEach((item) => this.bodyEl.appendChild(this.renderOptionRow(item)));
                } else {
                    const empty = document.createElement('p');
                    empty.className = 'py-4 px-3 text-center text-xs text-slate-500';
                    empty.textContent = `No indexed company matched "${q}".`;
                    this.bodyEl.appendChild(empty);
                }
            }
        } else {
            // Static / local filterable options
            const qLower = this.searchQuery.toLowerCase();
            if (!qLower && this.allOptionLabel) {
                const allBtn = document.createElement('button');
                allBtn.type = 'button';
                allBtn.className = 'w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-blue-600 hover:bg-blue-50 transition';
                allBtn.textContent = this.allOptionLabel;
                allBtn.addEventListener('click', () => { this.clearAll(); this.close(); });
                this.bodyEl.appendChild(allBtn);
            }
            const matches = this.staticOptions.filter((o) =>
                !qLower || o.label.toLowerCase().includes(qLower) || (o.value || '').toLowerCase().includes(qLower)
            );
            if (matches.length === 0) {
                const empty = document.createElement('p');
                empty.className = 'py-4 px-3 text-center text-xs text-slate-500';
                empty.textContent = `No match for "${this.searchQuery}".`;
                this.bodyEl.appendChild(empty);
            } else {
                matches.forEach((item) => this.bodyEl.appendChild(this.renderOptionRow(item)));
            }
        }

        // Custom search option in body/footer when allowCustom is enabled
        if (this.allowCustom && this.searchQuery.length >= 2) {
            const customBtn = document.createElement('button');
            customBtn.type = 'button';
            customBtn.className = 'w-full mt-1 px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold text-left flex items-center gap-2 transition';
            customBtn.innerHTML = '<i class="fas fa-plus-circle" aria-hidden="true"></i>';
            const span = document.createElement('span');
            span.textContent = `Search custom: "${this.searchQuery}"`;
            customBtn.appendChild(span);
            customBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleItem({ value: this.searchQuery, label: this.searchQuery, logo: '' });
            });
            this.bodyEl.appendChild(customBtn);
        }

        // Footer actions
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'text-slate-500 hover:text-red-600 font-semibold';
        clearBtn.textContent = 'Clear';
        clearBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.clearAll();
        });
        this.footerEl.appendChild(clearBtn);

        if (this.multi) {
            const applyBtn = document.createElement('button');
            applyBtn.type = 'button';
            applyBtn.className = 'px-3 py-1 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition';
            applyBtn.textContent = `Apply (${this.selected.length})`;
            applyBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.close();
                this.onChange(this.getValues());
            });
            this.footerEl.appendChild(applyBtn);
        }
    }
}
