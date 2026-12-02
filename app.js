(() => {
  'use strict';

  const ALLOWED_ADMINS = [
    'uk7186979@gmail.com',
    'xyz970440@gmail.com'
  ];
  const BUCKET = 'hairgo-media';
  const TABLE = 'hairstyles';
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const ALLOWED_TYPES = new Set([
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/quicktime'
  ]);

  const $ = (selector) => document.querySelector(selector);
  const ui = {
    adminToggle: $('#adminToggle'), signupToggle: $('#signupToggle'), adminPanel: $('#adminPanel'), closeAdmin: $('#closeAdmin'),
    loginCard: $('#loginCard'), workspace: $('#workspace'), loginForm: $('#loginForm'), signupForm: $('#signupForm'), accountCard: $('#accountCard'), accountMessage: $('#accountMessage'), accountSignOut: $('#accountSignOut'), signupEmail: $('#signupEmail'), signupPassword: $('#signupPassword'), signupButton: $('#signupButton'),
    loginEmail: $('#adminEmail'), loginPassword: $('#adminPassword'), loginButton: $('#loginButton'),
    loginMessage: $('#loginMessage'), uploadForm: $('#uploadForm'), uploadButton: $('#uploadButton'),
    uploadMessage: $('#uploadMessage'), signedInEmail: $('#signedInEmail'), signOutButton: $('#signOutButton'),
    search: $('#searchInput'), categoryFilters: $('#categoryFilters'), grid: $('#hairstyleGrid'),
    bestContent: $('#bestContent'), resultCount: $('#resultCount'), noResults: $('#noResults'),
    adminStyleList: $('#adminStyleList'), adminStyleCount: $('#adminStyleCount')
  };

  let supabase = null;
  let allStyles = [];
  let activeCategory = 'all';
  let isAdmin = false;

  function showMessage(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle('error', isError);
  }

  function escapeHTML(value = '') {
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function allowedEmail(email) {
    return ALLOWED_ADMINS.includes(String(email || '').trim().toLowerCase());
  }

  function publicMediaUrl(path) {
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  function mediaMarkup(style, extraClass = '') {
    const url = escapeHTML(publicMediaUrl(style.media_path));
    if (style.media_type === 'video') {
      return `<video class="${extraClass}" src="${url}" controls muted playsinline preload="metadata"></video>`;
    }
    return `<img class="${extraClass}" src="${url}" alt="${escapeHTML(style.title)}" loading="lazy">`;
  }

  function renderBest(styles) {
    const best = styles.find((style) => style.is_best) || styles[0];
    if (!best) {
      ui.bestContent.innerHTML = `<div class="best-placeholder"><span class="placeholder-spark">✳</span><p>Your best hairstyle will appear here.</p><small>Our admin team can choose the featured look.</small></div>`;
      return;
    }
    ui.bestContent.innerHTML = `
      <div class="best-media">${mediaMarkup(best)}</div>
      <div class="best-copy">
        <span class="featured-label">✦ THE HAIRGO FAVOURITE</span>
        <h3>${escapeHTML(best.title)}</h3>
        <p>${escapeHTML(best.description || 'A look worth saving for your next salon visit.')}</p>
        <span class="best-meta">${escapeHTML(best.category)} · ${best.is_best ? 'EDITOR’S PICK' : 'TOP RATED LOOK'}</span>
      </div>`;
  }

  function renderGrid(styles) {
    const filtered = styles.filter((style) => {
      const categoryMatches = activeCategory === 'all' || String(style.category).toLowerCase() === activeCategory;
      const q = ui.search.value.trim().toLowerCase();
      const searchMatches = !q || [style.title, style.category, style.description].some((value) => String(value || '').toLowerCase().includes(q));
      return categoryMatches && searchMatches;
    });
    const topTen = filtered.slice(0, 10);
    ui.resultCount.textContent = `${topTen.length} ${topTen.length === 1 ? 'STYLE' : 'STYLES'}`;
    ui.noResults.hidden = filtered.length !== 0;

    if (topTen.length === 0) {
      ui.grid.innerHTML = allStyles.length === 0
        ? `<div class="empty-state"><span>✳</span><h3>The style edit is on its way.</h3><p>Hairstyles uploaded by the HairGO admins will show up here.</p></div>`
        : '';
      return;
    }

    ui.grid.innerHTML = topTen.map((style, index) => `
      <article class="style-card">
        <div class="style-media">
          ${mediaMarkup(style)}
          <span class="style-rank">NO. ${String(index + 1).padStart(2, '0')}</span>
          ${style.is_best ? '<span class="style-best">BEST LOOK ✦</span>' : ''}
        </div>
        <div class="style-info">
          <span class="style-category">${escapeHTML(style.category)}</span>
          <h3>${escapeHTML(style.title)}</h3>
          <p>${escapeHTML(style.description || 'A fresh HairGO look to inspire your next style.')}</p>
          ${isAdmin ? `<button class="admin-delete" type="button" data-delete="${escapeHTML(style.id)}">Delete style ×</button>` : ''}
        </div>
      </article>`).join('');
  }

  function renderCategoryFilters(styles) {
    const categories = [...new Set(styles.map((style) => String(style.category || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    const buttons = [{ value: 'all', label: 'All styles' }, ...categories.map((value) => ({ value: value.toLowerCase(), label: value }))];
    ui.categoryFilters.innerHTML = buttons.map((item) => `
      <button class="category-chip ${activeCategory === item.value ? 'active' : ''}" type="button" data-category="${escapeHTML(item.value)}">${escapeHTML(item.label)}</button>`).join('');
  }

  function renderAdminList(styles) {
    ui.adminStyleCount.textContent = `${styles.length} ${styles.length === 1 ? 'item' : 'items'}`;
    if (!styles.length) {
      ui.adminStyleList.innerHTML = '<p class="muted">No hairstyles uploaded yet.</p>';
      return;
    }
    ui.adminStyleList.innerHTML = styles.map((style) => `
      <div class="admin-style-row">
        <div><strong>${escapeHTML(style.title)}</strong><small>${escapeHTML(style.category)} · Rank ${style.rank}${style.is_best ? ' · Best hairstyle' : ''}</small></div>
        <button type="button" data-delete="${escapeHTML(style.id)}">Delete</button>
      </div>`).join('');
  }

  function renderAll() {
    const sorted = [...allStyles].sort((a, b) => Number(a.rank) - Number(b.rank) || new Date(b.created_at) - new Date(a.created_at));
    renderBest(sorted);
    renderGrid(sorted);
    renderCategoryFilters(sorted);
    if (isAdmin) renderAdminList(sorted);
  }

  async function loadStyles() {
    const { data, error } = await supabase.from(TABLE)
      .select('id,title,category,description,media_path,media_type,rank,is_best,created_at')
      .eq('is_published', true)
      .order('rank', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      console.error(error);
      ui.grid.innerHTML = '<div class="empty-state"><span>!</span><h3>Could not load hairstyles.</h3><p>Check your Supabase setup and SQL policies.</p></div>';
      return;
    }
    allStyles = data || [];
    renderAll();
  }

  function setAdminUI(user) {
    isAdmin = Boolean(user && allowedEmail(user.email));
    ui.loginCard.hidden = isAdmin || Boolean(user);
    ui.accountCard.hidden = isAdmin || !user;
    if (user && !isAdmin) ui.accountMessage.textContent = `You are signed in as ${user.email}. Your account does not have admin access.`;
    ui.workspace.hidden = !isAdmin;
    if (isAdmin) {
      ui.signedInEmail.textContent = user.email;
      renderGrid(allStyles);
      renderAdminList(allStyles);
    } else {
      renderGrid(allStyles);
    }
  }

  function openAdminPanel() {
    ui.adminPanel.hidden = false;
    ui.adminPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    ui.adminToggle.setAttribute('aria-expanded', 'true');
  }

  function closeAdminPanel() {
    ui.adminPanel.hidden = true;
    ui.adminToggle.setAttribute('aria-expanded', 'false');
  }

  async function signIn(event) {
    event.preventDefault();
    showMessage(ui.loginMessage, '');
    const email = ui.loginEmail.value.trim().toLowerCase();
    const password = ui.loginPassword.value;
    if (!allowedEmail(email)) {
      showMessage(ui.loginMessage, 'This email is not on the HairGO admin list.', true);
      return;
    }
    ui.loginButton.disabled = true;
    ui.loginButton.innerHTML = 'Signing in…';
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    ui.loginButton.disabled = false;
    ui.loginButton.innerHTML = 'Log in <span>→</span>';
    if (error) {
      showMessage(ui.loginMessage, error.message, true);
      return;
    }
    if (!allowedEmail(data.user?.email)) {
      await supabase.auth.signOut();
      showMessage(ui.loginMessage, 'This account is not approved for HairGO admin access.', true);
      return;
    }
    ui.loginPassword.value = '';
    showMessage(ui.loginMessage, 'Signed in successfully.');
    setAdminUI(data.user);
    await loadStyles();
  }

  async function signUp(event) {
    event.preventDefault();
    showMessage(ui.loginMessage, '');
    const email = ui.signupEmail.value.trim().toLowerCase();
    const password = ui.signupPassword.value;
    ui.signupButton.disabled = true;
    ui.signupButton.textContent = 'Creating account…';
    const { data, error } = await supabase.auth.signUp({ email, password });
    ui.signupButton.disabled = false;
    ui.signupButton.innerHTML = 'Sign up <span>→</span>';
    if (error) {
      showMessage(ui.loginMessage, error.message, true);
      return;
    }
    ui.signupForm.reset();
    if (data.session && data.user) {
      showMessage(ui.loginMessage, 'Account created successfully. You are now signed in.');
      setAdminUI(data.user);
    } else {
      showMessage(ui.loginMessage, 'Account created. Check your email to confirm it, then log in.');
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      showMessage(ui.uploadMessage, error.message, true);
      return;
    }
    setAdminUI(null);
    showMessage(ui.loginMessage, 'You have been signed out.');
  }

  function safeFileName(name) {
    return name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-90) || 'hairgo-media';
  }

  async function uploadStyle(event) {
    event.preventDefault();
    showMessage(ui.uploadMessage, '');
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user || !allowedEmail(user.email)) {
      setAdminUI(null);
      showMessage(ui.uploadMessage, 'Please sign in with an approved HairGO admin account.', true);
      return;
    }

    const file = $('#styleFile').files[0];
    const title = $('#styleTitle').value.trim();
    const category = $('#styleCategory').value.trim();
    const description = $('#styleDescription').value.trim();
    const rank = Number($('#styleRank').value);
    const isBest = $('#styleIsBest').checked;

    if (!file) return showMessage(ui.uploadMessage, 'Choose a photo or video first.', true);
    if (!ALLOWED_TYPES.has(file.type)) return showMessage(ui.uploadMessage, 'This file type is not allowed. Please use JPG, PNG, WEBP, GIF, MP4, WEBM or MOV.', true);
    if (file.size > MAX_FILE_BYTES) return showMessage(ui.uploadMessage, 'File is larger than 50 MB. Please choose a smaller file.', true);
    if (!title || !category || !Number.isInteger(rank) || rank < 1 || rank > 100) return showMessage(ui.uploadMessage, 'Enter a title, category and a rank from 1 to 100.', true);

    ui.uploadButton.disabled = true;
    ui.uploadButton.textContent = 'Uploading…';
    const mediaType = file.type.startsWith('video/') ? 'video' : 'image';
    const path = `${crypto.randomUUID()}-${safeFileName(file.name)}`;
    let previousBestId = null;

    try {
      const { error: storageError } = await supabase.storage.from(BUCKET).upload(path, file, {
        cacheControl: '3600',
        contentType: file.type,
        upsert: false
      });
      if (storageError) throw storageError;

      if (isBest) {
        const { data: previousBest, error: bestLookupError } = await supabase.from(TABLE)
          .select('id').eq('is_best', true).limit(1).maybeSingle();
        if (bestLookupError) throw bestLookupError;
        previousBestId = previousBest?.id || null;
        if (previousBestId) {
          const { error: unsetError } = await supabase.from(TABLE).update({ is_best: false }).eq('id', previousBestId);
          if (unsetError) throw unsetError;
        }
      }

      const { error: insertError } = await supabase.from(TABLE).insert({
        title, category, description, media_path: path, media_type: mediaType,
        rank, is_best: isBest, is_published: true
      });
      if (insertError) {
        if (previousBestId) await supabase.from(TABLE).update({ is_best: true }).eq('id', previousBestId);
        throw insertError;
      }

      ui.uploadForm.reset();
      $('#styleRank').value = '10';
      showMessage(ui.uploadMessage, 'Your hairstyle has been uploaded and published.');
      await loadStyles();
    } catch (error) {
      console.error(error);
      await supabase.storage.from(BUCKET).remove([path]).catch(() => {});
      showMessage(ui.uploadMessage, error.message || 'Upload failed. Please try again.', true);
    } finally {
      ui.uploadButton.disabled = false;
      ui.uploadButton.innerHTML = 'Upload hairstyle <span>↑</span>';
    }
  }

  async function deleteStyle(id) {
    if (!isAdmin || !window.confirm('Delete this hairstyle from HairGO?')) return;
    const style = allStyles.find((item) => item.id === id);
    if (!style) return;
    const { error: rowError } = await supabase.from(TABLE).delete().eq('id', id);
    if (rowError) {
      window.alert(`Could not delete hairstyle: ${rowError.message}`);
      return;
    }
    const { error: fileError } = await supabase.storage.from(BUCKET).remove([style.media_path]);
    if (fileError) console.warn('The gallery item was deleted, but its media file could not be removed:', fileError);
    await loadStyles();
  }

  function initialise() {
    $('#year').textContent = new Date().getFullYear();
    ui.adminToggle.addEventListener('click', openAdminPanel);
    ui.signupToggle.addEventListener('click', openAdminPanel);
    ui.closeAdmin.addEventListener('click', closeAdminPanel);
    ui.loginForm.addEventListener('submit', signIn);
    ui.signupForm.addEventListener('submit', signUp);
    ui.accountSignOut.addEventListener('click', signOut);
    ui.uploadForm.addEventListener('submit', uploadStyle);
    ui.signOutButton.addEventListener('click', signOut);
    ui.search.addEventListener('input', () => renderGrid(allStyles));
    ui.categoryFilters.addEventListener('click', (event) => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      activeCategory = button.dataset.category;
      renderCategoryFilters(allStyles);
      renderGrid(allStyles);
    });
    document.addEventListener('click', (event) => {
      const button = event.target.closest('[data-delete]');
      if (button) deleteStyle(button.dataset.delete);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
        event.preventDefault();
        ui.search.focus();
      }
      if (event.key === 'Escape' && !ui.adminPanel.hidden) closeAdminPanel();
    });

    const config = window.HAIRGO_CONFIG || {};
    const configured = config.SUPABASE_URL && config.SUPABASE_ANON_KEY
      && !config.SUPABASE_URL.includes('YOUR-PROJECT')
      && !config.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE');
    if (!window.supabase || !configured) {
      ui.grid.innerHTML = '<div class="empty-state"><span>✳</span><h3>One last setup step.</h3><p>Add your Supabase Project URL and Publishable key in <strong>supabase-config.js</strong> to connect HairGO.</p></div>';
      return;
    }

    supabase = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    supabase.auth.onAuthStateChange((_event, session) => {
      setAdminUI(session?.user || null);
    });
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user && !allowedEmail(session.user.email)) {
        await supabase.auth.signOut();
        setAdminUI(null);
      } else {
        setAdminUI(session?.user || null);
      }
      await loadStyles();
    })();
  }

  document.addEventListener('DOMContentLoaded', initialise);
})();
