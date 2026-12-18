(() => {
  'use strict';
  const ADMINS = ['uk7186979@gmail.com', 'xyz970440@gmail.com'];
  const config = window.HAIRGO_CONFIG || {};
  if (!window.supabase || !config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) return;
  const db = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
  const $ = (s) => document.querySelector(s);
  const escapeHTML = (v) => String(v || '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cleanTitle = (v) => {
    let t = String(v || '').trim(); let prev;
    do { prev = t; t = t.replace(/\s*(?:\||[-\u2013\u2014])\s*HairGO\s*$/i, '').trim(); } while (t !== prev);
    return t;
  };
  const slugify = (v) => String(v || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70);
  let boards = [];
  let pins = [];
  let admin = false;
  const grid = $('#boardsGrid');
  const select = $('#styleBoard');
  const list = $('#adminBoardList');
  const count = $('#adminBoardCount');
  const message = $('#createBoardMessage');

  function say(text, error) {
    if (!message) return;
    message.textContent = text;
    message.classList.toggle('error', Boolean(error));
  }
  function publicUrl(path) {
    return db.storage.from('hairgo-media').getPublicUrl(path).data.publicUrl;
  }
  function thumb(pin) {
    const src = escapeHTML(publicUrl(pin.media_path));
    return pin.media_type === 'video'
      ? '<video src="' + src + '" muted loop autoplay playsinline preload="metadata"></video>'
      : '<img src="' + src + '" alt="" loading="lazy" decoding="async">';
  }
  function renderBoards() {
    window.HAIRGO_BOARDS = boards;
    if (grid) {
      $('#boardCount').textContent = boards.length + (boards.length === 1 ? ' BOARD' : ' BOARDS');
      if (!boards.length) {
        grid.innerHTML = '<div class="empty-state"><span>✦</span><h3>Boards are getting ready.</h3><p>HairGO collections created by our editors will appear here.</p></div>';
      } else {
        grid.innerHTML = boards.map((b) => {
          const items = pins.filter((p) => p.board_id === b.id).slice(0, 4);
          const cover = b.thumbnail_path
            ? '<div class="board-cover single-cover"><div class="board-cover-item"><img src="' + escapeHTML(publicUrl(b.thumbnail_path)) + '" alt="' + escapeHTML(cleanTitle(b.name)) + '" loading="lazy" decoding="async"></div></div>'
            : items.length
              ? '<div class="board-cover ' + (items.length === 1 ? 'single-cover' : '') + '">' +
                items.map((p) => '<div class="board-cover-item">' + thumb(p) + '</div>').join('') + '</div>'
              : '<div class="board-cover board-cover-empty"><span>✦</span></div>';
          const n = pins.filter((p) => p.board_id === b.id).length;
          return '<a class="board-card" href="board.html?slug=' + encodeURIComponent(b.slug) + '">' + cover +
            '<div class="board-card-info"><p class="board-card-term">Board</p><h3>' + escapeHTML(cleanTitle(b.name)) + '</h3><p>' +
            escapeHTML(b.description || 'Explore this HairGO collection.') + '</p>' +
            '<p class="board-card-meta"><span class="count">' + n + '</span> ' + (n === 1 ? 'hairstyle' : 'hairstyles') + '</p></div></a>';
        }).join('');
      }
    }
    if (select) {
      const old = select.value;
      select.innerHTML = boards.length
        ? '<option value="">Choose a board…</option>' + boards.map((b) => '<option value="' + escapeHTML(b.id) + '">' + escapeHTML(b.name) + '</option>').join('')
        : '<option value="">Create a board first</option>';
      select.disabled = !boards.length;
      if (boards.some((b) => b.id === old)) select.value = old;
    }
    renderAdminBoards();
  }
  function renderAdminBoards() {
    if (!list) return;
    if (count) count.textContent = boards.length + (boards.length === 1 ? ' board' : ' boards');
    if (!boards.length) {
      list.innerHTML = '<p class="muted">No boards created yet.</p>';
      return;
    }
    list.innerHTML = boards.map((b) => {
      const n = pins.filter((p) => p.board_id === b.id).length;
      const action = admin
        ? '<div class="admin-row-actions"><button type="button" data-board-edit="' + escapeHTML(b.id) + '">Edit board</button><button type="button" data-board-delete="' + escapeHTML(b.id) + '">Delete board ×</button></div>'
        : '';
      return '<div class="admin-board-row"><div><strong>' + escapeHTML(cleanTitle(b.name)) + '</strong><small>' +
        n + ' pins · <a href="board.html?slug=' + encodeURIComponent(b.slug) + '" target="_blank" rel="noopener">Open board ↗</a></small></div>' +
        action + '</div>';
    }).join('');
  }
  async function load() {
    const { data: sessionData } = await db.auth.getSession();
    const user = sessionData.session && sessionData.session.user;
    admin = Boolean(user && ADMINS.includes(String(user.email || '').trim().toLowerCase()));
    const [boardResult, pinResult] = await Promise.all([
      db.from('boards').select('id,name,slug,description,thumbnail_path,is_published,created_at').eq('is_published', true).order('name'),
      db.from('hairstyles').select('id,title,category,description,media_path,media_type,board_id,rank,created_at').eq('is_published', true).order('rank').order('created_at', {ascending:false}).limit(500)
    ]);
    if (boardResult.error) {
      console.error('HairGO boards migration is not installed:', boardResult.error);
      boards = [];
      pins = pinResult.data || [];
      if (grid) grid.innerHTML = '<div class="empty-state"><span>✦</span><h3>One setup step remains.</h3><p>Run boards.sql from the HairGO GitHub repository in the Supabase SQL Editor to activate boards.</p></div>';
    } else {
      boards = boardResult.data || [];
      pins = pinResult.data || [];
      if (pinResult.error) console.error('Could not load board pins:', pinResult.error);
    }
    renderBoards();
  }
  async function createBoard(event) {
    event.preventDefault();
    say('');
    const { data } = await db.auth.getSession();
    const user = data.session && data.session.user;
    if (!user || !ADMINS.includes(String(user.email || '').toLowerCase())) {
      say('Please sign in with an approved HairGO admin account.', true);
      return;
    }
    const name = $('#boardName').value.trim();
    const description = $('#boardDescription').value.trim();
    const thumbnail = $('#boardThumbnail').files[0];
    const slug = slugify(name);
    if (!name || !slug) {
      say('Enter a board name using letters or numbers.', true);
      return;
    }
    const button = $('#createBoardButton');
    button.disabled = true;
    button.textContent = 'Creating…';
    let thumbnailPath = null;
    if (thumbnail) {
      if (!['image/jpeg','image/png','image/webp','image/gif'].includes(thumbnail.type) || thumbnail.size > 50 * 1024 * 1024) {
        button.disabled = false;
        button.innerHTML = 'Create board <span>＋</span>';
        say('Thumbnail must be JPG, PNG, WEBP or GIF and no larger than 50 MB.', true);
        return;
      }
      thumbnailPath = 'board-covers/' + crypto.randomUUID() + '-' + thumbnail.name.replace(/[^a-zA-Z0-9._-]/g,'-');
      const { error: uploadError } = await db.storage.from('hairgo-media').upload(thumbnailPath, thumbnail, {contentType:thumbnail.type,cacheControl:'3600'});
      if (uploadError) {
        button.disabled = false;
        button.innerHTML = 'Create board <span>＋</span>';
        say('Could not upload board thumbnail: ' + uploadError.message, true);
        return;
      }
    }
    const { error } = await db.from('boards').insert({name, slug, description, thumbnail_path:thumbnailPath, is_published:true});
    button.disabled = false;
    button.innerHTML = 'Create board <span>＋</span>';
    if (error) {
      if (thumbnailPath) await db.storage.from('hairgo-media').remove([thumbnailPath]);
      say(/duplicate|unique/i.test(error.message) ? 'That board name or link already exists. Try a different name.' : error.message, true);
      return;
    }
    $('#createBoardForm').reset();
    say('Board created. It is now available in Choose a board.');
    await load();
  }
  function openBoardEditor(id) {
    if (!admin) return;
    const b = boards.find((item) => item.id === id);
    if (!b) return;
    $('#editBoardId').value = b.id;
    $('#editBoardName').value = b.name;
    $('#editBoardDescription').value = b.description || '';
    $('#editBoardThumbnail').value = '';
    $('#editBoardMessage').textContent = '';
    $('#boardEditDialog').showModal();
  }
  async function saveBoardEdit(event) {
    event.preventDefault();
    if (!admin) return;
    const id = $('#editBoardId').value;
    const b = boards.find((item) => item.id === id);
    if (!b) return;
    const name = $('#editBoardName').value.trim();
    const description = $('#editBoardDescription').value.trim();
    const slug = slugify(name);
    const file = $('#editBoardThumbnail').files[0];
    const msg = $('#editBoardMessage');
    if (!name || !slug) { msg.textContent = 'Enter a valid board name.'; return; }
    msg.textContent = 'Saving…';
    let thumbnailPath = b.thumbnail_path || null;
    if (file) {
      if (!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type) || file.size > 50 * 1024 * 1024) {
        msg.textContent = 'Thumbnail must be JPG, PNG, WEBP or GIF and no larger than 50 MB.';
        return;
      }
      thumbnailPath = 'board-covers/' + crypto.randomUUID() + '-' + file.name.replace(/[^a-zA-Z0-9._-]/g,'-');
      const { error: uploadError } = await db.storage.from('hairgo-media').upload(thumbnailPath, file, {contentType:file.type,cacheControl:'3600'});
      if (uploadError) { msg.textContent = uploadError.message; return; }
    }
    const { error } = await db.from('boards').update({name,slug,description,thumbnail_path:thumbnailPath}).eq('id',id);
    if (error) {
      if (file && thumbnailPath) await db.storage.from('hairgo-media').remove([thumbnailPath]);
      msg.textContent = error.message;
      return;
    }
    if (file && b.thumbnail_path) await db.storage.from('hairgo-media').remove([b.thumbnail_path]);
    $('#boardEditDialog').close();
    await load();
  }
  async function deleteBoard(id) {
    if (!admin) {
      window.alert('Only approved HairGO admins can delete boards.');
      return;
    }
    const b = boards.find((item) => item.id === id);
    if (!b) return;
    const boardPins = pins.filter((p) => p.board_id === id);
    const pinCount = boardPins.length;
    const warning = pinCount
      ? 'Delete the board "' + b.name + '" and permanently delete its ' + pinCount + ' image/video ' + (pinCount === 1 ? 'pin' : 'pins') + ' too? This cannot be undone.'
      : 'Delete the empty board "' + b.name + '"? This cannot be undone.';
    if (!window.confirm(warning)) return;

    const { data: sessionData } = await db.auth.getSession();
    const user = sessionData.session && sessionData.session.user;
    if (!user || !ADMINS.includes(String(user.email || '').trim().toLowerCase())) {
      admin = false;
      window.alert('Your admin session has expired. Please sign in again.');
      return;
    }

    // Remove pin rows first so the board's foreign-key restriction is respected.
    if (pinCount) {
      const { error: pinsError } = await db.from('hairstyles').delete().eq('board_id', id);
      if (pinsError) {
        window.alert('Could not delete this board’s pins: ' + pinsError.message);
        return;
      }
    }

    const { error: boardError } = await db.from('boards').delete().eq('id', id);
    if (boardError) {
      window.alert('The pins were deleted, but the board could not be deleted: ' + boardError.message);
      await load();
      return;
    }

    // Storage cleanup follows successful database deletion.
    const paths = boardPins.map((p) => p.media_path).filter(Boolean);
    if (b.thumbnail_path) paths.push(b.thumbnail_path);
    if (paths.length) {
      const { error: storageError } = await db.storage.from('hairgo-media').remove(paths);
      if (storageError) {
        console.warn('Board and pin records were deleted, but some media files may remain in storage:', storageError);
        window.alert('Board and pins deleted. Some media files could not be removed from storage; check the browser console.');
      }
    }
    window.location.reload();
  }
  document.addEventListener('DOMContentLoaded', () => {
    const form = $('#createBoardForm');
    if (form) form.addEventListener('submit', createBoard);
    const editForm = $('#boardEditForm');
    if (editForm) editForm.addEventListener('submit', saveBoardEdit);
    document.querySelectorAll('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => {
      const dialog = document.getElementById(button.dataset.closeDialog);
      if (dialog) dialog.close();
    }));
    document.addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-board-edit]');
      if (editButton) openBoardEditor(editButton.dataset.boardEdit);
      const button = event.target.closest('[data-board-delete]');
      if (button) deleteBoard(button.dataset.boardDelete);
    });
    db.auth.onAuthStateChange(() => load());
    load();
  });
})();