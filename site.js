/* HairGO site chrome: mobile nav, footer year, trending searches,
   and the hero photo fallback. No data or auth logic here. */
(() => {
  'use strict';

  function init() {
    var year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();

    /* Mobile navigation */
    var toggle = document.querySelector('.menu-toggle');
    var nav = document.getElementById('primaryNav');
    if (toggle && nav) {
      toggle.addEventListener('click', function () {
        var open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', String(open));
      });
      nav.addEventListener('click', function (event) {
        if (event.target.closest('a')) {
          nav.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && nav.classList.contains('open')) {
          nav.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
          toggle.focus();
        }
      });
    }

    /* Trending searches drive the real gallery search */
    var search = document.getElementById('searchInput');
    document.querySelectorAll('[data-search]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (!search) return;
        search.value = button.dataset.search;
        search.dispatchEvent(new Event('input', { bubbles: true }));
        var grid = document.getElementById('top10');
        if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    /* Back-to-top button (NailHalo footer chrome) */
    var backToTop = document.querySelector('[data-back-to-top]');
    if (backToTop) {
      var onScroll = function () {
        backToTop.classList.toggle('visible', window.scrollY > 600);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      backToTop.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    /* If the featured hero photo fails, reveal the designed fallback */
    var heroImage = document.querySelector('.hero-feature-image');
    if (heroImage) {
      var markFailed = function () { heroImage.classList.add('is-failed'); };
      heroImage.addEventListener('error', markFailed);
      if (heroImage.complete && heroImage.naturalWidth === 0 && heroImage.currentSrc) markFailed();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
