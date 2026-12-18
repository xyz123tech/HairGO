(() => {
  'use strict';
  const cfg = window.HAIRGO_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v || '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cleanTitle = (v) => {
    let t = String(v || '').trim(); let prev;
    do { prev = t; t = t.replace(/\s*(?:\||[-\u2013\u2014])\s*HairGO\s*$/i, '').trim(); } while (t !== prev);
    return t;
  };
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  let client;

  function fail(message) {
    $('#pinTitle').textContent = 'Pin not found';
    $('#pinDescription').textContent = message;
    $('#pinImagePanel').innerHTML = '<div class="detail-empty">' + esc(message) + '</div>';
    $('#pinBoardToc').innerHTML = '<li><a href="index.html#boards">Back to all boards</a></li>';
    $('#pinStatus').textContent = message;
  }
  function media(pin) {
    const url = esc(client.storage.from('hairgo-media').getPublicUrl(pin.media_path).data.publicUrl);
    if (pin.media_type === 'video') return '<video src="' + url + '" controls muted playsinline preload="metadata"></video>';
    return '<img src="' + url + '" alt="' + esc(cleanTitle(pin.title)) + '" fetchpriority="high" decoding="async">';
  }
  async function init() {
    if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return fail('HairGO could not connect to its content service.');
    if (!id) return fail('This pin link is missing its unique ID.');
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const {data: pin, error} = await client.from('hairstyles')
      .select('id,title,category,description,media_path,media_type,rank,created_at,board_id')
      .eq('id', id).eq('is_published', true).maybeSingle();
    if (error || !pin) return fail('This pin does not exist or is not available.');
    $('#pinTitle').textContent = cleanTitle(pin.title);
    $('#pinDescription').textContent = pin.description || 'A hairstyle idea saved in the HairGO inspiration collection.';
    $('#pinCategory').textContent = pin.category || 'Hair inspiration';
    if ($('#pinCategoryCell')) $('#pinCategoryCell').textContent = pin.category || 'Hair inspiration';
    $('#pinDate').textContent = pin.created_at
      ? new Date(pin.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : '—';
    $('#pinImagePanel').innerHTML = media(pin);
    const permalink = window.location.href;
    $('#pinPermalink').value = permalink;
    document.title = cleanTitle(pin.title) + ' | HairGO';

    if (pin.board_id) {
      const [{data: board}, {data: pins}] = await Promise.all([
        client.from('boards').select('id,name,slug').eq('id', pin.board_id).maybeSingle(),
        client.from('hairstyles').select('id,title').eq('board_id', pin.board_id).eq('is_published', true)
          .order('rank', {ascending:true}).order('created_at', {ascending:false}).limit(500)
      ]);
      if (board) {
        $('#pinBoardName').textContent = cleanTitle(board.name);
        $('#pinBoardBreadcrumb').textContent = cleanTitle(board.name);
        $('#pinBoardBreadcrumb').href = 'board.html?slug=' + encodeURIComponent(board.slug);
        $('#pinBoardLink').href = 'board.html?slug=' + encodeURIComponent(board.slug);
        $('#pinBoardLink').textContent = 'Open ' + cleanTitle(board.name) + ' board ↗';
      }
      const items = pins || [];
      $('#pinBoardToc').innerHTML = items.map((item) =>
        '<li><a href="pin.html?id=' + encodeURIComponent(item.id) + '"' + (item.id === pin.id ? ' aria-current="page"' : '') + '>' + esc(cleanTitle(item.title)) + '</a></li>'
      ).join('') || '<li><a href="index.html#boards">Back to all boards</a></li>';
    }
    const shareLink = $('#pinPinterestShare');
    if (shareLink && pin.media_type !== 'video') {
      const mediaUrl = client.storage.from('hairgo-media').getPublicUrl(pin.media_path).data.publicUrl;
      shareLink.href = 'https://www.pinterest.com/pin/create/button/?url=' + encodeURIComponent(permalink) +
        '&media=' + encodeURIComponent(mediaUrl) + '&description=' + encodeURIComponent(cleanTitle(pin.title));
    }
    const copyHandler = async () => {
      try {
        await navigator.clipboard.writeText(permalink);
        $('#pinStatus').textContent = 'Pin link copied.';
      } catch (e) {
        $('#pinPermalink').focus();
        $('#pinPermalink').select();
        $('#pinStatus').textContent = 'Select the link and copy it.';
      }
    };
    $('#copyPinLink').addEventListener('click', copyHandler);
    if ($('#copyPinLink2')) $('#copyPinLink2').addEventListener('click', copyHandler);
  }
  document.addEventListener('DOMContentLoaded', init);
})();