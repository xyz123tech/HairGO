(() => {
  'use strict';

  const ALLOWED_ADMINS = ['uk7186979@gmail.com', 'xyz970440@gmail.com'];
  const BUCKET = 'hairgo-media';
  const TABLE = 'hairstyles';
  const SAVED_KEY = 'hairgo-saved-styles-v1';
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const ALLOWED_TYPES = ['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'];
  const SUGGESTED_CATEGORIES = ['Curly','Wavy','Straight','Short hair','Long hair','Layers','Braids','Bangs','Bridal'];
  const $ = (selector) => document.querySelector(selector);
  const ui = {
    adminToggle:$('#adminToggle'),adminPanel:$('#adminPanel'),closeAdmin:$('#closeAdmin'),
    loginCard:$('#loginCard'),workspace:$('#workspace'),loginForm:$('#loginForm'),
    loginEmail:$('#adminEmail'),loginPassword:$('#adminPassword'),loginButton:$('#loginButton'),
    loginMessage:$('#loginMessage'),uploadForm:$('#uploadForm'),uploadButton:$('#uploadButton'),
    uploadMessage:$('#uploadMessage'),signedInEmail:$('#signedInEmail'),signOutButton:$('#signOutButton'),
    search:$('#searchInput'),categoryFilters:$('#categoryFilters'),grid:$('#hairstyleGrid'),
    bestContent:$('#bestContent'),resultCount:$('#resultCount'),noResults:$('#noResults'),
    adminStyleList:$('#adminStyleList'),adminStyleCount:$('#adminStyleCount'),
    savedToggle:$('#savedToggle'),savedCount:$('#savedCount'),dialog:$('#styleDialog'),
    dialogContent:$('#dialogContent'),dialogClose:$('#dialogClose')
  };

  let supabase = null;
  let allStyles = [];
  let activeCategory = 'all';
  let isAdmin = false;
  let savedOnly = false;
  let savedIds = loadSavedIds();

  function loadSavedIds() {
    try {
      const value = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
      return new Set(Array.isArray(value) ? value.map(String) : []);
    } catch (_error) { return new Set(); }
  }

  function persistSavedIds() {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(Array.from(savedIds))); }
    catch (error) { console.warn('Could not save favourites in this browser:', error); }
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function(char) {
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char];
    });
  }

  function allowedEmail(email) {
    return ALLOWED_ADMINS.indexOf(String(email || '').trim().toLowerCase()) !== -1;
  }

  function showMessage(element, message, isError) {
    element.textContent = message || '';
    element.classList.toggle('error', Boolean(isError));
  }

  function publicMediaUrl(path) {
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  function mediaMarkup(style, className, controls) {
    const url = escapeHTML(publicMediaUrl(style.media_path));
    if (style.media_type === 'video') {
      return '<video class="' + className + '" src="' + url + '" ' + (controls ? 'controls' : 'muted') + ' playsinline preload="metadata"></video>';
    }
    return '<img class="' + className + '" src="' + url + '" alt="' + escapeHTML(style.title) + '" loading="lazy">';
  }

  function loadSavedUI() {
    ui.savedCount.textContent = String(savedIds.size);
    ui.savedToggle.setAttribute('aria-pressed', String(savedOnly));
    ui.savedToggle.classList.toggle('selected', savedOnly);
  }

  function renderBest(styles) {
    const best = styles.find(function(style) { return style.is_best; }) || styles[0];
    if (!best) {
      ui.bestContent.innerHTML = '<div class="best-placeholder"><span>✳</span><div><strong>Your next favourite look could be here.</strong><p>Our editors will feature their favourite hairstyle in this spot.</p></div></div>';
      return;
    }
    ui.bestContent.innerHTML = '<div class="best-layout"><div class="best-media">' +
      mediaMarkup(best, 'best-asset', false) +
      '</div><div class="best-copy"><span class="featured-label">✦ HAIRGO FAVOURITE</span><h3>' +
      escapeHTML(best.title) + '</h3><p>' + escapeHTML(best.description || 'A look worth saving for your next salon visit.') +
      '</p><span class="best-meta">' + escapeHTML(best.category) + (best.is_best ? ' · EDITOR’S PICK' : ' · TRENDING LOOK') +
      '</span><div><button class="best-view" type="button" data-open="' + escapeHTML(best.id) + '">View this look ↗</button></div></div></div>';
  }

  function filteredStyles(styles) {
    const query = ui.search.value.trim().toLowerCase();
    return styles.filter(function(style) {
      const categoryMatches = activeCategory === 'all' || String(style.category || '').trim().toLowerCase() === activeCategory;
      const searchMatches = !query || [style.title,style.category,style.description].some(function(value) {
        return String(value || '').toLowerCase().includes(query);
      });
      const savedMatches = !savedOnly || savedIds.has(String(style.id));
      return categoryMatches && searchMatches && savedMatches;
    });
  }

  function renderGrid(styles) {
    const filtered = filteredStyles(styles);
    ui.resultCount.textContent = filtered.length + (filtered.length === 1 ? ' style' : ' styles');
    ui.noResults.hidden = filtered.length !== 0 || allStyles.length === 0;

    if (!filtered.length) {
      if (!allStyles.length) {
        ui.grid.innerHTML = '<div class="empty-state"><span>✳</span><h3>Your inspiration board is ready.</h3><p>Hairstyle photos and videos uploaded by HairGO admins will appear here.</p></div>';
      } else if (savedOnly && savedIds.size === 0) {
        ui.grid.innerHTML = '<div class="empty-state"><span>♡</span><h3>Your saved board is empty.</h3><p>Tap Save on any hairstyle you love and it will be collected here on this device.</p></div>';
      } else {
        ui.grid.innerHTML = '<div class="empty-state"><span>⌕</span><h3>No matching hairstyles.</h3><p>Try a different search or category.</p></div>';
      }
      return;
    }

    ui.grid.innerHTML = filtered.map(function(style,index) {
      const saved = savedIds.has(String(style.id));
      const badge = style.is_best ? '✦ HAIRGO PICK' : (index < 10 ? 'TOP ' + (index + 1) : '');
      return '<article class="pin-card"><div class="pin-media">' +
        mediaMarkup(style,'pin-asset',false) +
        '<div class="pin-overlay"><button class="pin-save ' + (saved ? 'saved' : '') + '" type="button" data-save="' + escapeHTML(style.id) + '" aria-pressed="' + saved + '">' +
        (saved ? 'Saved ✓' : 'Save') + '</button><button class="pin-open" type="button" data-open="' + escapeHTML(style.id) + '" aria-label="View hairstyle">↗</button></div>' +
        (badge ? '<span class="pin-badge">' + badge + '</span>' : '') +
        '</div><div class="pin-info"><div><h3>' + escapeHTML(style.title) + '</h3><p>' + escapeHTML(style.category) + '</p></div>' +
        '<button class="save-mini ' + (saved ? 'saved' : '') + '" type="button" data-save="' + escapeHTML(style.id) + '" aria-label="Save hairstyle" aria-pressed="' + saved + '">' +
        (saved ? '♥' : '♡') + '</button></div>' +
        (isAdmin ? '<button class="pin-admin-delete" type="button" data-delete="' + escapeHTML(style.id) + '">Delete pin ×</button>' : '') +
        '</article>';
    }).join('');
  }

  function renderCategories(styles) {
    const current = styles.map(function(style) { return String(style.category || '').trim(); }).filter(Boolean);
    const categories = Array.from(new Map(SUGGESTED_CATEGORIES.concat(current).map(function(value) {
      return [value.toLowerCase(),value];
    })).values());
    const all = [{value:'all',label:'For you'}].concat(categories.map(function(value) {
      return {value:value.toLowerCase(),label:value};
    }));
    ui.categoryFilters.innerHTML = all.map(function(item) {
      return '<button class="category-chip ' + (activeCategory === item.value ? 'active' : '') + '" type="button" data-category="' +
        escapeHTML(item.value) + '">' + escapeHTML(item.label) + '</button>';
    }).join('');
  }

  function renderAdminList(styles) {
    ui.adminStyleCount.textContent = styles.length + (styles.length === 1 ? ' item' : ' items');
    if (!styles.length) {
      ui.adminStyleList.innerHTML = '<p class="muted">No hairstyles uploaded yet.</p>';
      return;
    }
    ui.adminStyleList.innerHTML = styles.map(function(style) {
      return '<div class="admin-style-row"><div><strong>' + escapeHTML(style.title) + '</strong><small>' +
        escapeHTML(style.category) + ' · Rank ' + Number(style.rank) + (style.is_best ? ' · HairGO favourite' : '') +
        '</small></div><button type="button" data-delete="' + escapeHTML(style.id) + '">Delete</button></div>';
    }).join('');
  }

  function renderAll() {
    const sorted = allStyles.slice().sort(function(a,b) {
      return Number(a.rank) - Number(b.rank) || new Date(b.created_at) - new Date(a.created_at);
    });
    renderBest(sorted);
    renderGrid(sorted);
    renderCategories(sorted);
    loadSavedUI();
    if (isAdmin) renderAdminList(sorted);
  }

  async function loadStyles() {
    const result = await supabase.from(TABLE).select('id,title,category,description,media_path,media_type,rank,is_best,is_published,created_at')
      .eq('is_published',true).order('rank',{ascending:true}).order('created_at',{ascending:false}).limit(200);
    if (result.error) {
      console.error(result.error);
      ui.grid.innerHTML = '<div class="empty-state"><span>!</span><h3>Could not load hairstyles.</h3><p>Check that the Supabase SQL setup has been run and the project URL/key are correct.</p></div>';
      return;
    }
    allStyles = result.data || [];
    renderAll();
  }

  function setAdminUI(user) {
    isAdmin = Boolean(user && allowedEmail(user.email));
    ui.loginCard.hidden = isAdmin;
    ui.workspace.hidden = !isAdmin;
    if (isAdmin) {
      ui.signedInEmail.textContent = user.email;
      renderAdminList(allStyles);
    }
    renderGrid(allStyles);
  }

  function openAdminPanel() {
    ui.adminPanel.hidden = false;
    ui.adminToggle.setAttribute('aria-expanded','true');
    ui.adminPanel.scrollIntoView({behavior:'smooth',block:'start'});
  }

  function closeAdminPanel() {
    ui.adminPanel.hidden = true;
    ui.adminToggle.setAttribute('aria-expanded','false');
  }

  async function signIn(event) {
    event.preventDefault();
    showMessage(ui.loginMessage,'');
    const email = ui.loginEmail.value.trim().toLowerCase();
    const password = ui.loginPassword.value;
    if (!allowedEmail(email)) {
      showMessage(ui.loginMessage,'This email is not approved for HairGO admin access.',true);
      return;
    }
    if (!supabase) {
      showMessage(ui.loginMessage,'Connect Supabase before signing in.',true);
      return;
    }
    ui.loginButton.disabled = true;
    try {
      const result = await supabase.auth.signInWithPassword({email:email,password:password});
      if (result.error) throw result.error;
      if (!allowedEmail(result.data.user.email)) {
        await supabase.auth.signOut();
        throw new Error('This account is not approved for HairGO admin access.');
      }
      ui.loginPassword.value = '';
      showMessage(ui.loginMessage,'Signed in successfully.');
      setAdminUI(result.data.user);
      await loadStyles();
    } catch (error) {
      showMessage(ui.loginMessage,error.message || 'Sign in failed.',true);
    } finally {
      ui.loginButton.disabled = false;
    }
  }

  async function signOut() {
    if (!supabase) return;
    const result = await supabase.auth.signOut();
    if (result.error) {
      showMessage(ui.uploadMessage,result.error.message,true);
      return;
    }
    setAdminUI(null);
    showMessage(ui.loginMessage,'You have been signed out.');
  }

  function safeFileName(name) {
    return String(name || 'hairgo-media').normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(-90) || 'hairgo-media';
  }

  async function uploadStyle(event) {
    event.preventDefault();
    showMessage(ui.uploadMessage,'');
    const sessionResult = await supabase.auth.getSession();
    const user = sessionResult.data && sessionResult.data.session && sessionResult.data.session.user;
    if (!user || !allowedEmail(user.email)) {
      setAdminUI(null);
      showMessage(ui.uploadMessage,'Please sign in with an approved HairGO admin account.',true);
      return;
    }

    const file = $('#styleFile').files[0];
    const title = $('#styleTitle').value.trim();
    const category = $('#styleCategory').value.trim();
    const description = $('#styleDescription').value.trim();
    const rank = Number($('#styleRank').value);
    const isBest = $('#styleIsBest').checked;

    if (!file) return showMessage(ui.uploadMessage,'Choose a photo or video first.',true);
    if (ALLOWED_TYPES.indexOf(file.type) === -1) return showMessage(ui.uploadMessage,'Use JPG, PNG, WEBP, GIF, MP4, WEBM or MOV.',true);
    if (file.size > MAX_FILE_BYTES) return showMessage(ui.uploadMessage,'File is larger than 50 MB. Please choose a smaller file.',true);
    if (!title || !category || !Number.isInteger(rank) || rank < 1 || rank > 100) return showMessage(ui.uploadMessage,'Enter a title, category and a rank from 1 to 100.',true);

    ui.uploadButton.disabled = true;
    ui.uploadButton.textContent = 'Uploading…';
    const mediaType = file.type.indexOf('video/') === 0 ? 'video' : 'image';
    const uuid = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(16).slice(2);
    const path = uuid + '-' + safeFileName(file.name);
    let oldBestId = null;

    try {
      const uploadResult = await supabase.storage.from(BUCKET).upload(path,file,{cacheControl:'3600',contentType:file.type,upsert:false});
      if (uploadResult.error) throw uploadResult.error;

      if (isBest) {
        const previous = await supabase.from(TABLE).select('id').eq('is_best',true).limit(1).maybeSingle();
        if (previous.error) throw previous.error;
        oldBestId = previous.data ? previous.data.id : null;
        if (oldBestId) {
          const unset = await supabase.from(TABLE).update({is_best:false}).eq('id',oldBestId);
          if (unset.error) throw unset.error;
        }
      }

      const insertResult = await supabase.from(TABLE).insert({
        title:title,category:category,description:description,media_path:path,media_type:mediaType,
        rank:rank,is_best:isBest,is_published:true
      });
      if (insertResult.error) {
        if (oldBestId) await supabase.from(TABLE).update({is_best:true}).eq('id',oldBestId);
        throw insertResult.error;
      }

      ui.uploadForm.reset();
      $('#styleRank').value = '10';
      showMessage(ui.uploadMessage,'Your hairstyle pin is now published.');
      await loadStyles();
    } catch (error) {
      await supabase.storage.from(BUCKET).remove([path]);
      showMessage(ui.uploadMessage,error.message || 'Upload failed. Please try again.',true);
    } finally {
      ui.uploadButton.disabled = false;
      ui.uploadButton.innerHTML = 'Publish hairstyle <span>↑</span>';
    }
  }

  async function deleteStyle(id) {
    if (!isAdmin || !window.confirm('Delete this hairstyle from HairGO?')) return;
    const style = allStyles.find(function(item) { return String(item.id) === String(id); });
    if (!style) return;
    const deletion = await supabase.from(TABLE).delete().eq('id',id);
    if (deletion.error) {
      window.alert('Could not delete hairstyle: ' + deletion.error.message);
      return;
    }
    const fileRemoval = await supabase.storage.from(BUCKET).remove([style.media_path]);
    if (fileRemoval.error) console.warn('Database row deleted, but media cleanup failed:',fileRemoval.error);
    savedIds.delete(String(id));
    persistSavedIds();
    if (ui.dialog.open) ui.dialog.close();
    await loadStyles();
  }

  function toggleSaved(id) {
    const key = String(id);
    if (savedIds.has(key)) savedIds.delete(key);
    else savedIds.add(key);
    persistSavedIds();
    renderAll();
  }

  function openStyle(id) {
    const style = allStyles.find(function(item) { return String(item.id) === String(id); });
    if (!style) return;
    const saved = savedIds.has(String(style.id));
    ui.dialogContent.innerHTML = '<div class="dialog-layout"><div class="dialog-media">' +
      mediaMarkup(style,'dialog-asset',true) +
      '</div><div class="dialog-copy"><span class="dialog-category">' + escapeHTML(style.category) +
      '</span><h2 id="dialogTitle">' + escapeHTML(style.title) + '</h2><p>' +
      escapeHTML(style.description || 'Save this look and show it to your hairstylist.') +
      '</p>' + (style.is_best ? '<span class="best-meta">✦ HAIRGO FAVOURITE</span>' : '') +
      '<div><button class="dialog-save" type="button" data-save="' + escapeHTML(style.id) + '">' +
      (saved ? 'Saved ✓' : 'Save this look ♡') + '</button></div></div></div>';
    if (typeof ui.dialog.showModal === 'function') ui.dialog.showModal();
  }

  function initialise() {
    $('#year').textContent = String(new Date().getFullYear());
    ui.adminToggle.addEventListener('click',openAdminPanel);
    ui.closeAdmin.addEventListener('click',closeAdminPanel);
    ui.loginForm.addEventListener('submit',signIn);
    ui.uploadForm.addEventListener('submit',uploadStyle);
    ui.signOutButton.addEventListener('click',signOut);
    ui.dialogClose.addEventListener('click',function() { ui.dialog.close(); });
    ui.dialog.addEventListener('click',function(event) { if (event.target === ui.dialog) ui.dialog.close(); });

    ui.savedToggle.addEventListener('click',function() {
      savedOnly = !savedOnly;
      loadSavedUI();
      renderGrid(allStyles);
      $('#gallery').scrollIntoView({behavior:'smooth',block:'start'});
    });
    ui.search.addEventListener('input',function() { renderGrid(allStyles); });
    ui.categoryFilters.addEventListener('click',function(event) {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      activeCategory = button.dataset.category;
      savedOnly = false;
      renderCategories(allStyles);
      loadSavedUI();
      renderGrid(allStyles);
    });
    ui.grid.addEventListener('click',function(event) {
      const save = event.target.closest('[data-save]');
      if (save) { toggleSaved(save.dataset.save); return; }
      const open = event.target.closest('[data-open]');
      if (open) { openStyle(open.dataset.open); return; }
      const remove = event.target.closest('[data-delete]');
      if (remove) deleteStyle(remove.dataset.delete);
    });
    ui.bestContent.addEventListener('click',function(event) {
      const open = event.target.closest('[data-open]');
      if (open) openStyle(open.dataset.open);
    });
    ui.dialogContent.addEventListener('click',function(event) {
      const save = event.target.closest('[data-save]');
      if (save) {
        const id = save.dataset.save;
        toggleSaved(id);
        const nowSaved = savedIds.has(String(id));
        save.textContent = nowSaved ? 'Saved ✓' : 'Save this look ♡';
      }
    });
    document.addEventListener('click',function(event) {
      const remove = event.target.closest('[data-delete]');
      if (remove && !ui.grid.contains(remove)) deleteStyle(remove.dataset.delete);
    });
    document.addEventListener('keydown',function(event) {
      if (event.key === '/' && !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)) {
        event.preventDefault();
        ui.search.focus();
      }
      if (event.key === 'Escape' && !ui.adminPanel.hidden) closeAdminPanel();
    });

    loadSavedUI();
    const config = window.HAIRGO_CONFIG || {};
    const configured = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY &&
      config.SUPABASE_URL.indexOf('YOUR-PROJECT') === -1 &&
      config.SUPABASE_ANON_KEY.indexOf('YOUR_SUPABASE') === -1);
    if (!window.supabase || !configured) {
      ui.grid.innerHTML = '<div class="empty-state"><span>✳</span><h3>Connect your HairGO gallery.</h3><p>Add your Supabase Project URL and Publishable key in supabase-config.js to load uploaded hairstyles.</p></div>';
      ui.loginButton.disabled = true;
      showMessage(ui.loginMessage,'Connect Supabase in supabase-config.js before signing in.',true);
      return;
    }

    supabase = window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_ANON_KEY);
    (async function() {
      const sessionResult = await supabase.auth.getSession();
      const session = sessionResult.data && sessionResult.data.session;
      if (session && !allowedEmail(session.user.email)) {
        await supabase.auth.signOut();
        setAdminUI(null);
      } else {
        setAdminUI(session ? session.user : null);
      }
      await loadStyles();
    })();
  }

  document.addEventListener('DOMContentLoaded',initialise);
})();