// Create Account page controller — multi-role registration, password strength meter, and Google Sign-In

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const redirectParam = params.get('redirect');
  if (redirectParam) {
    saveRequestedRedirect(redirectParam);
  }

  initGoogleAuthFlow({
    buttonContainerId: 'googleSignUpBtn',
    statusContainerId: 'errorMessage',
    statusTextId: 'errorText',
    buttonText: 'continue_with'
  });

  // Password visibility toggles
  document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-pass');
      const input = document.getElementById(targetId);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.innerHTML = `<i class="fas ${showing ? 'fa-eye' : 'fa-eye-slash'}" aria-hidden="true"></i>`;
    });
  });

  // Real-time password strength & confirmation match
  const passEl = document.getElementById('regPassword');
  const confirmEl = document.getElementById('regConfirmPassword');
  const barEl = document.getElementById('regStrengthBar');
  const lblEl = document.getElementById('regStrengthLabel');
  const matchEl = document.getElementById('regMatchLabel');

  const evaluateStrength = (pw) => {
    let score = 0;
    if (pw.length >= 6) score += 1;
    if (pw.length >= 10) score += 1;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
    if (/\d/.test(pw)) score += 1;
    if (/[^A-Za-z0-9]/.test(pw)) score += 1;
    return score;
  };

  let hasSubmitted = false;

  const updatePasswordFeedback = () => {
    const pw = passEl?.value || '';
    const cf = confirmEl?.value || '';
    if (barEl && lblEl) {
      if (!pw) {
        barEl.style.width = '0%';
        barEl.className = 'h-full w-0 bg-slate-500 transition-all duration-200';
        lblEl.textContent = 'Password strength: —';
      } else {
        const s = evaluateStrength(pw);
        const cfg = s <= 1
          ? { w: '25%', cls: 'bg-rose-500', txt: 'Weak' }
          : s === 2
            ? { w: '50%', cls: 'bg-amber-500', txt: 'Fair' }
            : s === 3
              ? { w: '75%', cls: 'bg-blue-500', txt: 'Good' }
              : { w: '100%', cls: 'bg-emerald-500', txt: 'Strong' };
        barEl.style.width = cfg.w;
        barEl.className = `h-full ${cfg.cls} transition-all duration-200`;
        lblEl.textContent = `Password strength: ${cfg.txt}`;
      }
    }
    if (matchEl) {
      if (!cf) {
        matchEl.textContent = '';
      } else if (pw === cf) {
        matchEl.textContent = 'Passwords match ✓';
        matchEl.className = 'text-emerald-400 font-semibold';
      } else if (hasSubmitted) {
        matchEl.textContent = 'Passwords do not match';
        matchEl.className = 'text-rose-400 font-semibold';
      } else {
        matchEl.textContent = '';
      }
    }
  };

  passEl?.addEventListener('input', updatePasswordFeedback);
  confirmEl?.addEventListener('input', updatePasswordFeedback);

  // Role tab switching
  let activeRole = 'candidate';
  const tabs = document.querySelectorAll('[data-role-tab]');
  const panels = {
    candidate: document.getElementById('roleFieldsCandidate'),
    employer: document.getElementById('roleFieldsEmployer'),
    recruiter: document.getElementById('roleFieldsRecruiter')
  };
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRole = btn.getAttribute('data-role-tab');
      tabs.forEach((t) => {
        const on = t === btn;
        t.className = on
          ? 'py-2 rounded-lg bg-[#1C2E52] text-white shadow-sm transition'
          : 'py-2 rounded-lg text-slate-400 hover:text-white transition';
      });
      Object.entries(panels).forEach(([k, el]) => el?.classList.toggle('hidden', k !== activeRole));
    });
  });

  const form = document.getElementById('multiRoleSignupForm');
  const errBox = document.getElementById('errorMessage');
  const errTxt = document.getElementById('errorText');
  const submitBtn = document.getElementById('regSubmitBtn');

  const showError = (msg) => {
    if (errBox && errTxt) {
      errTxt.textContent = msg;
      errBox.classList.remove('hidden');
    }
  };

  form?.addEventListener('input', () => {
    errBox?.classList.add('hidden');
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hasSubmitted = true;
    updatePasswordFeedback();
    errBox?.classList.add('hidden');
    const v = (id) => (document.getElementById(id)?.value || '').trim();
    const pw = passEl?.value || '';
    const cf = confirmEl?.value || '';

    if (pw.length < 6) {
      showError('Password must be at least 6 characters.');
      return;
    }
    if (pw !== cf) {
      showError('Passwords do not match.');
      return;
    }
    if (!document.getElementById('regConsent')?.checked) {
      showError('Please accept the Terms of Service and Privacy Policy.');
      return;
    }

    let endpoint = '/api/auth/register-candidate';
    let body = {};
    if (activeRole === 'candidate') {
      const email = v('regCandEmail');
      if (!v('regCandName') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('Please enter your Full Name and a valid Email Address.');
        return;
      }
      body = {
        name: v('regCandName'),
        email,
        phone: v('regCandPhone'),
        college: v('regCandCollege'),
        graduationYear: v('regCandGradYear'),
        skills: v('regCandSkills'),
        password: pw
      };
    } else if (activeRole === 'employer') {
      const email = v('regEmpEmail');
      if (!v('regEmpContact') || !v('regEmpCompany') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('Full Name, Company Name, and a valid Official Work Email are required.');
        return;
      }
      endpoint = '/api/auth/register-employer';
      body = {
        companyName: v('regEmpCompany'),
        email,
        contactPerson: v('regEmpContact'),
        designation: v('regEmpDesignation'),
        phone: v('regEmpPhone'),
        website: v('regEmpWebsite'),
        industry: v('regEmpIndustry'),
        headquarters: v('regEmpHq'),
        password: pw
      };
    } else {
      const email = v('regRecEmail');
      if (!v('regRecName') || !v('regRecCompany') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('Full Name, Company Name, and a valid Official Email are required.');
        return;
      }
      endpoint = '/api/auth/register-recruiter';
      body = {
        fullName: v('regRecName'),
        email,
        companyName: v('regRecCompany'),
        designation: v('regRecDesignation'),
        phone: v('regRecPhone'),
        password: pw
      };
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> <span>Creating Account...</span>';
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Registration failed.');
      }

      if (typeof persistSessionUser === 'function' && data.user) {
        persistSessionUser(data.user);
      }

      const dest = activeRole === 'candidate' ? 'home.html' : 'employer.html';
      document.getElementById('regFormContainer')?.classList.add('hidden');
      const successEl = document.getElementById('regSuccessScreen');
      const contLink = document.getElementById('regContinueLink');
      if (contLink) contLink.href = dest;
      successEl?.classList.remove('hidden');
      setTimeout(() => { window.location.href = dest; }, 900);
    } catch (err) {
      showError(err.message || 'Registration failed.');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span>Create Account</span>';
      }
    }
  });
});

document.addEventListener('careerhub:auth-changed', (event) => {
  if (event.detail && event.detail.user) {
    handlePostLoginRedirect('home.html');
  }
});
