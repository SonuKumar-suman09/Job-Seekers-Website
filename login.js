// Login page controller — supports Google Sign-In and local email/password login via /api/auth/login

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
    buttonText: 'signin_with'
  });

  const loginForm = document.getElementById('loginForm');
  const submitBtn = document.getElementById('loginSubmitBtn');
  if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = String(document.getElementById('username')?.value || '').trim();
      const password = String(document.getElementById('password')?.value || '');
      const errorMsg = document.getElementById('error-msg');
      const errorText = document.getElementById('errorText');
      if (errorMsg) errorMsg.classList.add('hidden');

      if (!email || !password) {
        if (errorMsg && errorText) {
          errorText.textContent = 'Please enter your email address and password.';
          errorMsg.classList.remove('hidden');
        }
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Signing in...';
      }

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.authenticated || !data.user) {
          throw new Error(data.error || 'Invalid email or password.');
        }

        if (typeof persistSessionUser === 'function') {
          persistSessionUser(data.user);
        }

        const role = data.user.role;
        const fallback = ['super_admin', 'admin', 'moderator', 'support'].includes(role)
          ? 'admin.html'
          : (role === 'employer' || role === 'recruiter')
            ? 'employer.html'
            : 'dashboard.html';
        handlePostLoginRedirect(fallback);
      } catch (err) {
        if (errorMsg && errorText) {
          errorText.textContent = err.message || 'Sign-in failed. Please try again.';
          errorMsg.className = 'p-4 bg-red-50 border border-red-200 rounded-xl';
          errorText.className = 'text-red-700 font-semibold text-sm';
          errorMsg.classList.remove('hidden');
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Sign In with Email';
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
