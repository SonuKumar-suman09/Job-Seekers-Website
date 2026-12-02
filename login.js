// Login page controller — uses shared server-verified Google Sign-In flow in auth.js

document.addEventListener('DOMContentLoaded', () => {
  // Capture redirect query parameter if present
  const params = new URLSearchParams(window.location.search);
  const redirectParam = params.get('redirect');
  if (redirectParam) {
    saveRequestedRedirect(redirectParam);
  }

  // Initialize shared Google Identity Services flow
  initGoogleAuthFlow({
    buttonContainerId: 'googleSignInBtn',
    statusContainerId: 'error-msg',
    statusTextId: 'errorText',
    buttonText: 'signin_with'
  });

  // Password login is intentionally disabled until a server-side user database is configured
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const errorMsg = document.getElementById('error-msg');
      const errorText = document.getElementById('errorText');
      if (errorMsg && errorText) {
        errorText.textContent =
          'Password login is disabled because no user database is configured. Please sign in with Google above.';
        errorMsg.className = 'p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm';
        errorText.className = 'text-amber-800 font-semibold';
        errorMsg.classList.remove('hidden');
      }
    });
  }
});

// If user already has a valid server session, redirect to requested destination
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
