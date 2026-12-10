(() => {
  'use strict';
  const cfg = window.HAIRGO_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v || '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('slug');
  const grid = $('#boardPinGrid');
  const toc = $('#boardToc');
  function showError(message) {
    $('#boardTitle').textContent = 'Board not found';
    $('#boardDescription').textContent = message;
    grid.innerHTML = '<div class="detail-empty">' + esc(message) + '</div>';
    toc.innerHTML = '<li><a href="index.html#boards">Back to all boards</a></li>';
  }
  function media(pin, className) {
    const url = esc(client.storage.from('hairgo-media').getPublicUrl(pin.media_path).data.publicUrl);
    if (pin.media_type === 'video') return '<video class="' + className + '" src="' + url + '" controls muted playsinline preload="metadata"></video>';
    return '<img class="' + className + '" src="' + url + '" alt="' + esc(pin.title) + '" loading="lazy">';
  }
  let client;
  async function init() {
    if ($('#year')) $('#year').textContent = new Date().getFullYear();
    if (!slug) return showError('This board link is missing its board name.');
    if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return showError('HairGO could not connect to its content service.');
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const {data: board, error: boardError} = await client.from('boards')
      .select('id,name,slug,description').eq('slug', slug).eq('is_published', true).maybeSingle();
    if (boardError || !board) return showError('This board does not exist or is not available.');
    document.title = board.name + ' | HairGO Board';
    $('#boardTitle').textContent = board.name;
    $('#boardBreadcrumb').textContent = board.name;
    $('#boardDescription').textContent = board.description || 'Explore hairstyle ideas collected in this HairGO board.';
    const {data: pins, error} = await client.from('hairstyles')
      .select('id,title,category,description,media_path,media_type,rank,created_at')
      .eq('board_id', board.id).eq('is_published', true)
      .order('rank', {ascending:true}).order('created_at', {ascending:false}).limit(500);
    if (error) return showError('Could not load this board: ' + error.message);
    const items = pins || [];
    $('#boardPinCount').textContent = items.length + (items.length === 1 ? ' PIN' : ' PINS');
    if (!items.length) {
      grid.innerHTML = '<div class="detail-empty">This board is ready. Images will appear here when an admin uploads pins to it.</div>';
      toc.innerHTML = '<li><a href="index.html#boards">Back to all boards</a></li>';
      return;
    }
    grid.innerHTML = items.map((pin) =>
      '<article class="pin-card"><a href="pin.html?id=' + encodeURIComponent(pin.id) + '" aria-label="Open ' + esc(pin.title) + '">' +
      media(pin, '') + '<div class="pin-card-info"><h2>' + esc(pin.title) + '</h2><p>' +
      esc(pin.description || 'Open this pin to see more.') + '</p></div></a></article>'
    ).join('');
    toc.innerHTML = items.map((pin) =>
      '<li><a href="pin.html?id=' + encodeURIComponent(pin.id) + '">' + esc(pin.title) + '</a></li>'
    ).join('');
  }
  document.addEventListener('DOMContentLoaded', init);
})();