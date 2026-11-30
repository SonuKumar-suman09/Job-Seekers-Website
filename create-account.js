// Create Account page controller — uses shared server-verified Google Sign-In flow in auth.js

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const redirectParam = params.get('redirect');
  if (redirectParam) {
    saveRequestedRedirect(redirectParam);
  }

  // Initialize shared Google Identity Services flow
  initGoogleAuthFlow({
    buttonContainerId: 'googleSignUpBtn',
    statusContainerId: 'errorMessage',
    statusTextId: 'errorText',
    buttonText: 'signup_with'
  });

  // Password registration is intentionally disabled until a server-side user database is configured
  const signupForm = document.getElementById('signupForm');
  if (signupForm) {
    signupForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const errorMessage = document.getElementById('errorMessage');
      const errorText = document.getElementById('errorText');
      if (errorMessage && errorText) {
        errorText.textContent =
          'Email/password registration is disabled because no user database is configured. Please continue with Google above.';
        errorMessage.className = 'p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm';
        errorText.className = 'text-amber-800 font-semibold';
        errorMessage.classList.remove('hidden');
      }
    });
  }
});

// If user already has a valid server session, redirect to requested destination
document.addEventListener('careerhub:auth-changed', (event) => {
  if (event.detail && event.detail.user) {
    handlePostLoginRedirect('home.html');
  }
});
