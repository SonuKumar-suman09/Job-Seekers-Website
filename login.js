// Login page controller — supports local email/password login (with Remember Me) and server-verified Google Sign-In

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const redirectParam = params.get('redirect');
  if (redirectParam) {
    saveRequestedRedirect(redirectParam);
  }

  initGoogleAuthFlow({
    buttonContainerId: 'googleSignInBtn',
    statusContainerId: 'error-msg',
    statusTextId: 'errorText',
    buttonText: 'continue_with'
  });

  // Show/Hide Password toggle
  const passInput = document.getElementById('password');
  const toggleBtn = document.getElementById('toggleLoginPass');
  if (passInput && toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const showing = passInput.type === 'text';
      passInput.type = showing ? 'password' : 'text';
      toggleBtn.setAttribute('aria-pressed', String(!showing));
      toggleBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      toggleBtn.innerHTML = `<i class="fas ${showing ? 'fa-eye' : 'fa-eye-slash'}" aria-hidden="true"></i>`;
    });
  }

  const loginForm = document.getElementById('loginForm');
  const submitBtn = document.getElementById('loginSubmitBtn');
  const errorMsg = document.getElementById('error-msg');
  const errorText = document.getElementById('errorText');
  const errorIcon = document.getElementById('errorIcon');

  const showStatus = (msg, isSuccess = false) => {
    if (!errorMsg || !errorText) return;
    errorText.textContent = msg;
    errorMsg.className = isSuccess
      ? 'p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl'
      : 'p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl';
    errorText.className = isSuccess
      ? 'text-emerald-300 font-semibold text-xs sm:text-sm'
      : 'text-rose-300 font-semibold text-xs sm:text-sm';
    if (errorIcon) {
      errorIcon.className = isSuccess
        ? 'fas fa-check-circle text-emerald-400 text-base shrink-0 mt-0.5'
        : 'fas fa-exclamation-circle text-rose-400 text-base shrink-0 mt-0.5';
    }
    errorMsg.classList.remove('hidden');
  };

  if (loginForm) {
    ['username', 'password'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', () => {
        errorMsg?.classList.add('hidden');
      });
    });

    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = String(document.getElementById('username')?.value || '').trim();
      const password = String(document.getElementById('password')?.value || '');
      const rememberMe = Boolean(document.getElementById('rememberMe')?.checked);
      if (errorMsg) errorMsg.classList.add('hidden');

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showStatus('Please enter a valid email address.');
        return;
      }
      if (!password) {
        showStatus('Please enter your password.');
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> <span>Signing in...</span>';
      }

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email, password, rememberMe })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.authenticated || !data.user) {
          throw new Error(data.error || 'Invalid email or password.');
        }

        if (typeof persistSessionUser === 'function') {
          persistSessionUser(data.user);
        }

        showStatus('Signed in successfully! Redirecting...', true);
        const role = data.user.role;
        const fallback = ['super_admin', 'admin', 'moderator', 'support'].includes(role)
          ? 'admin.html'
          : (role === 'employer' || role === 'recruiter')
            ? 'employer.html'
            : 'dashboard.html';
        handlePostLoginRedirect(fallback);
      } catch (err) {
        showStatus(err.message || 'Sign-in failed. Please try again.');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<span>Sign In with Email</span>';
        }
      }
    });
  }
});

document.addEventListener('careerhub:auth-changed', (event) => {
  if (event.detail && event.detail.user) {
    const r = event.detail.user.role;
    const fallback = ['super_admin', 'admin', 'moderator', 'support'].includes(r)
      ? 'admin.html'
      : (r === 'employer' || r === 'recruiter')
        ? 'employer.html'
        : 'home.html';
    handlePostLoginRedirect(fallback);
  }
});
