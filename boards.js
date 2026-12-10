(() => {
  'use strict';
  const ADMINS = ['uk7186979@gmail.com', 'xyz970440@gmail.com'];
  const config = window.HAIRGO_CONFIG || {};
  if (!window.supabase || !config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) return;
  const db = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
  const $ = (s) => document.querySelector(s);
  const escapeHTML = (v) => String(v || '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
      : '<img src="' + src + '" alt="" loading="lazy">';
  }
  function renderBoards() {
    if (grid) {
      $('#boardCount').textContent = boards.length + (boards.length === 1 ? ' BOARD' : ' BOARDS');
      if (!boards.length) {
        grid.innerHTML = '<div class="empty-state"><span>✦</span><h3>Boards are getting ready.</h3><p>HairGO collections created by our editors will appear here.</p></div>';
      } else {
        grid.innerHTML = boards.map((b) => {
          const items = pins.filter((p) => p.board_id === b.id).slice(0, 4);
          const cover = items.length
            ? '<div class="board-cover ' + (items.length === 1 ? 'single-cover' : '') + '">' +
              items.map((p) => '<div class="board-cover-item">' + thumb(p) + '</div>').join('') + '</div>'
            : '<div class="board-cover board-cover-empty"><span>✦</span></div>';
          const n = pins.filter((p) => p.board_id === b.id).length;
          return '<a class="board-card" href="board.html?slug=' + encodeURIComponent(b.slug) + '">' + cover +
            '<div class="board-card-info"><div><h3>' + escapeHTML(b.name) + '</h3><p>' +
            escapeHTML(b.description || 'Explore this HairGO collection.') + '</p></div><span>' + n + '</span></div></a>';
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
        ? '<button type="button" data-board-delete="' + escapeHTML(b.id) + '">Delete board ×</button>'
        : '';
      return '<div class="admin-board-row"><div><strong>' + escapeHTML(b.name) + '</strong><small>' +
        n + ' pins · <a href="board.html?slug=' + encodeURIComponent(b.slug) + '" target="_blank" rel="noopener">Open board ↗</a></small></div>' +
        action + '</div>';
    }).join('');
  }
  async function load() {
    const { data: sessionData } = await db.auth.getSession();
    const user = sessionData.session && sessionData.session.user;
    admin = Boolean(user && ADMINS.includes(String(user.email || '').trim().toLowerCase()));
    const [boardResult, pinResult] = await Promise.all([
      db.from('boards').select('id,name,slug,description,is_published,created_at').eq('is_published', true).order('name'),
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
    const slug = slugify(name);
    if (!name || !slug) {
      say('Enter a board name using letters or numbers.', true);
      return;
    }
    const button = $('#createBoardButton');
    button.disabled = true;
    button.textContent = 'Creating…';
    const { error } = await db.from('boards').insert({name, slug, description, is_published:true});
    button.disabled = false;
    button.innerHTML = 'Create board <span>＋</span>';
    if (error) {
      say(/duplicate|unique/i.test(error.message) ? 'That board name or link already exists. Try a different name.' : error.message, true);
      return;
    }
    $('#createBoardForm').reset();
    say('Board created. It is now available in Choose a board.');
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
    document.addEventListener('click', (event) => {
      const button = event.target.closest('[data-board-delete]');
      if (button) deleteBoard(button.dataset.boardDelete);
    });
    db.auth.onAuthStateChange(() => load());
    load();
  });
})();