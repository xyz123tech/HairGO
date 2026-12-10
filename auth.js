(() => {
  'use strict';

  const ADMINS = ['uk7186979@gmail.com', 'xyz970440@gmail.com'];
  const $ = (selector) => document.querySelector(selector);
  const ui = {
    loginTab: $('#loginTab'), signupTab: $('#signupTab'), title: $('#authTitle'), intro: $('#authIntro'),
    loginForm: $('#loginForm'), signupForm: $('#signupForm'), googleButton: $('#googleButton'),
    loginEmail: $('#loginEmail'), loginPassword: $('#loginPassword'), loginButton: $('#loginButton'),
    signupEmail: $('#signupEmail'), signupPassword: $('#signupPassword'), signupButton: $('#signupButton'),
    message: $('#authMessage'), switchText: $('#authSwitch'), accountState: $('#accountState'),
    accountEmail: $('#accountEmail'), continueButton: $('#continueButton'), signOut: $('#authSignOut')
  };

  const query = new URLSearchParams(window.location.search);
  const mode = query.get('mode') === 'signup' ? 'signup' : 'login';
  const config = window.HAIRGO_CONFIG || {};
  const configured = config.SUPABASE_URL && config.SUPABASE_ANON_KEY
    && !config.SUPABASE_URL.includes('YOUR-PROJECT')
    && !config.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE');
  let supabase = null;

  function showMessage(message, error = false) {
    ui.message.textContent = message;
    ui.message.classList.toggle('error', error);
  }

  function isAdmin(user) {
    return Boolean(user && ADMINS.includes(String(user.email || '').trim().toLowerCase()));
  }

  function continueToSite(user) {
    window.location.replace(isAdmin(user) ? 'index.html?admin=1#adminPanel' : 'index.html');
  }

  function setMode() {
    const signup = mode === 'signup';
    ui.loginTab.classList.toggle('active', !signup);
    ui.signupTab.classList.toggle('active', signup);
    ui.loginTab.setAttribute('aria-selected', String(!signup));
    ui.signupTab.setAttribute('aria-selected', String(signup));
    ui.loginForm.hidden = signup;
    ui.signupForm.hidden = !signup;
    ui.title.textContent = signup ? 'Create your HairGO account.' : 'Welcome back to HairGO.';
    ui.intro.textContent = signup
      ? 'Sign up to discover and save your next hairstyle.'
      : 'Log in to continue exploring your style.';
    ui.switchText.innerHTML = signup
      ? 'Already have an account? <a href="auth.html?mode=login">Log in</a>'
      : 'New to HairGO? <a href="auth.html?mode=signup">Create an account</a>';
  }

  async function signIn(event) {
    event.preventDefault();
    showMessage('');
    ui.loginButton.disabled = true;
    ui.loginButton.innerHTML = 'Signing in…';
    const { data, error } = await supabase.auth.signInWithPassword({
      email: ui.loginEmail.value.trim().toLowerCase(),
      password: ui.loginPassword.value
    });
    ui.loginButton.disabled = false;
    ui.loginButton.innerHTML = 'Log in <span>→</span>';
    if (error) {
      showMessage(error.message, true);
      return;
    }
    continueToSite(data.user);
  }

  async function signUp(event) {
    event.preventDefault();
    showMessage('');
    ui.signupButton.disabled = true;
    ui.signupButton.innerHTML = 'Creating account…';
    const { data, error } = await supabase.auth.signUp({
      email: ui.signupEmail.value.trim().toLowerCase(),
      password: ui.signupPassword.value,
      options: {
        emailRedirectTo: window.location.origin + '/auth.html?mode=login'
      }
    });
    ui.signupButton.disabled = false;
    ui.signupButton.innerHTML = 'Create account <span>→</span>';
    if (error) {
      showMessage(error.message, true);
      return;
    }
    if (data.session && data.user) {
      continueToSite(data.user);
    } else {
      ui.signupForm.reset();
      showMessage('Account created. Check your email to confirm it, then log in.');
    }
  }

  async function googleSignIn() {
    showMessage('');
    ui.googleButton.disabled = true;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth.html' }
    });
    if (error) {
      ui.googleButton.disabled = false;
      showMessage(error.message + ' — Google sign-in needs to be enabled in Supabase Authentication settings.', true);
    }
  }

  async function init() {
    setMode();
    if (!window.supabase || !configured) {
      showMessage('HairGO is not connected to Supabase. Please contact the site administrator.', true);
      ui.googleButton.disabled = true;
      ui.loginButton.disabled = true;
      ui.signupButton.disabled = true;
      return;
    }

    supabase = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    ui.loginForm.addEventListener('submit', signIn);
    ui.signupForm.addEventListener('submit', signUp);
    ui.googleButton.addEventListener('click', googleSignIn);

    ui.continueButton.addEventListener('click', async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) continueToSite(data.session.user);
    });

    ui.signOut.addEventListener('click', async () => {
      const { error } = await supabase.auth.signOut();
      if (error) {
        showMessage(error.message, true);
      } else {
        window.location.replace('index.html');
      }
    });

    const oauthReturn = query.has('code') || window.location.hash.includes('access_token=');
    const { data: { session } } = await supabase.auth.getSession();

    if (oauthReturn && session?.user) {
      continueToSite(session.user);
      return;
    }

    if (session?.user) {
      ui.loginForm.hidden = true;
      ui.signupForm.hidden = true;
      ui.googleButton.hidden = true;
      $('.auth-divider').hidden = true;
      ui.accountState.hidden = false;
      ui.accountEmail.textContent = session.user.email || 'Signed-in account';
      ui.title.textContent = 'Your account is ready.';
      ui.intro.textContent = 'You are currently signed in to HairGO.';
      ui.switchText.textContent = '';
    }

    const oauthError = query.get('error_description') || query.get('error');
    if (oauthError) showMessage(oauthError, true);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
