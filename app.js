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
    loginLink: $('#loginLink'), signupLink: $('#signupLink'), accountLink: $('#accountLink'),
    adminPanelToggle: $('#adminPanelToggle'), adminPanel: $('#adminPanel'), closeAdmin: $('#closeAdmin'),
    workspace: $('#workspace'), uploadForm: $('#uploadForm'), uploadButton: $('#uploadButton'),
    uploadMessage: $('#uploadMessage'), signedInEmail: $('#signedInEmail'), signOutButton: $('#signOutButton'),
    search: $('#searchInput'), categoryFilters: $('#categoryFilters'), grid: $('#hairstyleGrid'),
    resultCount: $('#resultCount'), noResults: $('#noResults'),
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


  /* Display-only: stored titles sometimes end in "| HairGO" (or "- HairGO").
     Strip that suffix for display; never alter the stored data. */
  function cleanTitle(value) {
    let title = String(value || '').trim();
    let previous;
    do {
      previous = title;
      title = title.replace(/\s*(?:\||[-\u2013\u2014])\s*HairGO\s*$/i, '').trim();
    } while (title !== previous);
    return title;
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
    return `<img class="${extraClass}" src="${url}" alt="${escapeHTML(cleanTitle(style.title))}" loading="lazy" decoding="async">`;
  }

  function renderGrid(styles) {
    const filtered = styles.filter((style) => {
      const categoryMatches = activeCategory === 'all' || String(style.category).toLowerCase() === activeCategory;
      const q = ui.search.value.trim().toLowerCase();
      const searchMatches = !q || [cleanTitle(style.title), style.category, style.description].some((value) => String(value || '').toLowerCase().includes(q));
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
      <article class="post-card style-card">
        <a class="post-card-media style-media-link" href="pin.html?id=${encodeURIComponent(style.id)}" aria-label="Open ${escapeHTML(cleanTitle(style.title))}">
          <div class="style-media">
            ${mediaMarkup(style)}
            <span class="style-rank">NO. ${String(index + 1).padStart(2, '0')}</span>
            ${style.is_best ? '<span class="style-best">BEST LOOK ✦</span>' : ''}
          </div>
        </a>
        <div class="post-card-body style-info">
          <p class="post-card-term style-category">${escapeHTML(style.category)}</p>
          <h3 class="post-card-title"><a href="pin.html?id=${encodeURIComponent(style.id)}">${escapeHTML(cleanTitle(style.title))}</a></h3>
          <p class="post-card-excerpt">${escapeHTML(style.description || 'A fresh HairGO look to inspire your next style.')}</p>
          ${style.created_at ? `<p class="post-card-meta style-meta"><time datetime="${escapeHTML(String(style.created_at).slice(0, 10))}">${escapeHTML(new Date(style.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))}</time></p>` : ''}
          ${isAdmin ? `<button class="admin-delete" type="button" data-delete="${escapeHTML(style.id)}">Delete style ×</button>` : ''}
        </div>
      </article>`).join('');
  }

  function renderCategoryFilters(styles) {
    const categories = [...new Set(styles.map((style) => String(style.category || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    const countFor = (value) => value === 'all'
      ? styles.length
      : styles.filter((style) => String(style.category || '').trim().toLowerCase() === value).length;
    const buttons = [{ value: 'all', label: 'All styles' }, ...categories.map((value) => ({ value: value.toLowerCase(), label: value }))];
    ui.categoryFilters.innerHTML = buttons.map((item) => `
      <button class="category-chip ${activeCategory === item.value ? 'active' : ''}" type="button" data-category="${escapeHTML(item.value)}" aria-pressed="${activeCategory === item.value}">${escapeHTML(item.label)} <span class="count">${countFor(item.value)}</span></button>`).join('');
  }

  function renderAdminList(styles) {
    ui.adminStyleCount.textContent = `${styles.length} ${styles.length === 1 ? 'item' : 'items'}`;
    if (!styles.length) {
      ui.adminStyleList.innerHTML = '<p class="muted">No hairstyles uploaded yet.</p>';
      return;
    }
    ui.adminStyleList.innerHTML = styles.map((style) => `
      <div class="admin-style-row">
        <div><strong>${escapeHTML(cleanTitle(style.title))}</strong><small>${escapeHTML(style.category)} · Rank ${style.rank}${style.is_best ? ' · Best hairstyle' : ''}</small></div>
        <div class="admin-row-actions"><button type="button" data-edit-style="${escapeHTML(style.id)}">Edit</button><button type="button" data-delete="${escapeHTML(style.id)}">Delete</button></div>
      </div>`).join('');
  }

  function renderAll() {
    const sorted = [...allStyles].sort((a, b) => Number(a.rank) - Number(b.rank) || new Date(b.created_at) - new Date(a.created_at));
    renderGrid(sorted);
    renderCategoryFilters(sorted);
    if (isAdmin) renderAdminList(sorted);
  }

  async function loadStyles() {
    try {
      const { data, error } = await supabase.from(TABLE)
        .select('id,title,category,description,media_path,media_type,board_id,rank,is_best,created_at')
        .eq('is_published', true)
        .order('rank', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      allStyles = data || [];
      renderAll();
    } catch (error) {
      console.error('[HairGO] Could not load published hairstyles:', error);
      const detail = error && error.message ? error.message : 'The gallery request could not be completed.';
      ui.grid.innerHTML = '<div class="empty-state"><span>!</span><h3>Could not load hairstyles.</h3><p>' + escapeHTML(detail) + '</p></div>';
    }
  }

  function setAdminUI(user) {
    isAdmin = Boolean(user && allowedEmail(user.email));
    if (ui.loginLink) ui.loginLink.hidden = Boolean(user);
    if (ui.signupLink) ui.signupLink.hidden = Boolean(user);
    if (ui.accountLink) ui.accountLink.hidden = !user || isAdmin;
    if (ui.adminPanelToggle) ui.adminPanelToggle.hidden = !isAdmin;
    ui.workspace.hidden = !isAdmin;
    if (isAdmin) {
      ui.signedInEmail.textContent = user.email;
      renderGrid(allStyles);
      renderAdminList(allStyles);
    } else {
      ui.adminPanel.hidden = true;
      renderGrid(allStyles);
    }
  }

  function openAdminPanel() {
    if (!isAdmin) return;
    ui.adminPanel.hidden = false;
    ui.adminPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (ui.adminPanelToggle) ui.adminPanelToggle.setAttribute('aria-expanded', 'true');
  }

  function closeAdminPanel() {
    ui.adminPanel.hidden = true;
    if (ui.adminPanelToggle) ui.adminPanelToggle.setAttribute('aria-expanded', 'false');
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      showMessage(ui.uploadMessage, error.message, true);
      return;
    }
    setAdminUI(null);
    window.location.href = 'auth.html?mode=login';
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
    const boardSelect = $('#styleBoard');
    const boardId = boardSelect.value;
    const category = boardSelect.selectedOptions[0]?.textContent.trim() || '';
    const description = $('#styleDescription').value.trim();
    const rank = Number($('#styleRank').value);
    const isBest = $('#styleIsBest').checked;

    if (!file) return showMessage(ui.uploadMessage, 'Choose a photo or video first.', true);
    if (!ALLOWED_TYPES.has(file.type)) return showMessage(ui.uploadMessage, 'This file type is not allowed. Please use JPG, PNG, WEBP, GIF, MP4, WEBM or MOV.', true);
    if (file.size > MAX_FILE_BYTES) return showMessage(ui.uploadMessage, 'File is larger than 50 MB. Please choose a smaller file.', true);
    if (!title || !boardId || !category || !Number.isInteger(rank) || rank < 1 || rank > 100) return showMessage(ui.uploadMessage, 'Enter a title, choose a board and set a rank from 1 to 100.', true);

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
        title, category, board_id: boardId, description, media_path: path, media_type: mediaType,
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

  async function openStyleEditor(id) {
    if (!isAdmin) return;
    const style = allStyles.find((item) => item.id === id);
    if (!style) return;
    $('#editStyleId').value = style.id;
    $('#editStyleTitle').value = style.title || '';
    $('#editStyleDescription').value = style.description || '';
    $('#editStyleRank').value = style.rank || 10;
    $('#editStyleBest').checked = Boolean(style.is_best);
    $('#editStyleFile').value = '';
    const boardSelect = $('#editStyleBoard');
    const { data: boards, error: boardsError } = await supabase.from('boards').select('id,name').eq('is_published', true).order('name');
    if (boardsError) { window.alert('Could not load boards: ' + boardsError.message); return; }
    boardSelect.innerHTML = (boards || []).map((b) => '<option value="' + escapeHTML(b.id) + '">' + escapeHTML(b.name) + '</option>').join('');
    boardSelect.value = style.board_id || '';
    $('#editStyleMessage').textContent = '';
    $('#styleEditDialog').showModal();
  }

  async function saveStyleEdit(event) {
    event.preventDefault();
    if (!isAdmin) return;
    const id = $('#editStyleId').value;
    const style = allStyles.find((item) => item.id === id);
    if (!style) return;
    const title = $('#editStyleTitle').value.trim();
    const description = $('#editStyleDescription').value.trim();
    const boardId = $('#editStyleBoard').value;
    const rank = Number($('#editStyleRank').value);
    const isBest = $('#editStyleBest').checked;
    const file = $('#editStyleFile').files[0];
    const msg = $('#editStyleMessage');
    if (!title || !boardId || !Number.isInteger(rank) || rank < 1 || rank > 100) {
      msg.textContent = 'Enter a title, choose a board and set rank from 1 to 100.';
      msg.classList.add('error');
      return;
    }
    msg.classList.remove('error');
    msg.textContent = 'Saving changes…';
    let newPath = style.media_path;
    let newType = style.media_type;
    if (file) {
      if (!ALLOWED_TYPES.has(file.type) || file.size > MAX_FILE_BYTES) {
        msg.textContent = 'Choose a supported image/video file no larger than 50 MB.';
        msg.classList.add('error');
        return;
      }
      newPath = crypto.randomUUID() + '-' + safeFileName(file.name);
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(newPath, file, {cacheControl:'3600',contentType:file.type,upsert:false});
      if (uploadError) { msg.textContent = uploadError.message; msg.classList.add('error'); return; }
      newType = file.type.startsWith('video/') ? 'video' : 'image';
    }
    const selectedBoard = $('#editStyleBoard').selectedOptions[0];
    const patch = {title,description,board_id:boardId,category:selectedBoard ? selectedBoard.textContent.trim() : style.category,rank,is_best:isBest,media_path:newPath,media_type:newType};
    if (isBest) {
      const { error: unsetError } = await supabase.from(TABLE).update({is_best:false}).eq('is_best',true).neq('id',id);
      if (unsetError) {
        if (file) await supabase.storage.from(BUCKET).remove([newPath]);
        msg.textContent = unsetError.message; msg.classList.add('error'); return;
      }
    }
    const { error } = await supabase.from(TABLE).update(patch).eq('id',id);
    if (error) {
      if (file) await supabase.storage.from(BUCKET).remove([newPath]);
      msg.textContent = error.message; msg.classList.add('error'); return;
    }
    if (file && style.media_path) await supabase.storage.from(BUCKET).remove([style.media_path]);
    $('#styleEditDialog').close();
    await loadStyles();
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
    const year = $('#year');
    if (year) year.textContent = new Date().getFullYear();
    if (ui.adminPanelToggle) ui.adminPanelToggle.addEventListener('click', openAdminPanel);
    if (ui.closeAdmin) ui.closeAdmin.addEventListener('click', closeAdminPanel);
    if (ui.uploadForm) ui.uploadForm.addEventListener('submit', uploadStyle);
    const styleEditForm = $('#styleEditForm');
    if (styleEditForm) styleEditForm.addEventListener('submit', saveStyleEdit);
    document.querySelectorAll('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => { const dialog = document.getElementById(button.dataset.closeDialog); if (dialog) dialog.close(); }));
    if (ui.signOutButton) ui.signOutButton.addEventListener('click', signOut);
    if (ui.search) ui.search.addEventListener('input', () => renderGrid(allStyles));
    if (ui.categoryFilters) ui.categoryFilters.addEventListener('click', (event) => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      activeCategory = button.dataset.category;
      renderCategoryFilters(allStyles);
      renderGrid(allStyles);
    });
    document.addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-edit-style]');
      if (editButton) openStyleEditor(editButton.dataset.editStyle);
      const button = event.target.closest('[data-delete]');
      if (button) deleteStyle(button.dataset.delete);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && ui.search && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
        event.preventDefault();
        ui.search.focus();
      }
      if (event.key === 'Escape' && ui.adminPanel && !ui.adminPanel.hidden) closeAdminPanel();
    });

    const config = window.HAIRGO_CONFIG || {};
    const configured = config.SUPABASE_URL && config.SUPABASE_ANON_KEY
      && !config.SUPABASE_URL.includes('YOUR-PROJECT')
      && !config.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE');
    if (!window.supabase || !configured) {
      if (ui.grid) ui.grid.innerHTML = '<div class="empty-state"><span>✳</span><h3>One last setup step.</h3><p>Connect HairGO to its Supabase project in supabase-config.js.</p></div>';
      return;
    }

    supabase = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    supabase.auth.onAuthStateChange((_event, session) => {
      setAdminUI(session?.user || null);
    });
    (async () => {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) console.warn('[HairGO] Could not restore the previous sign-in session:', sessionError);
        setAdminUI(session?.user || null);
        await loadStyles();
        if (session?.user && allowedEmail(session.user.email)
            && new URLSearchParams(window.location.search).get('admin') === '1') {
          openAdminPanel();
        }
      } catch (error) {
        console.error('[HairGO] Website startup failed:', error);
        const detail = error && error.message ? error.message : 'Please refresh the page and try again.';
        if (ui.grid) ui.grid.innerHTML = '<div class="empty-state"><span>!</span><h3>HairGO could not start.</h3><p>' + escapeHTML(detail) + '</p></div>';
      }
    })();
  }
  document.addEventListener('DOMContentLoaded', initialise);
})();
