(() => {
  'use strict';

  function track(eventName, params = {}) {
    try {
      const payload = { page: 'e-signature', ...params };
      if (typeof window.gtag === 'function') window.gtag('event', eventName, payload);
      else if (Array.isArray(window.dataLayer)) window.dataLayer.push({ event: eventName, ...payload });
    } catch (_) {}
  }

  function initFaq() {
    document.querySelectorAll('.hc-faq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panel = document.getElementById(btn.getAttribute('aria-controls'));
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        panel?.classList.toggle('is-open', open);
        if (open) track('esign_faq_open', { question_id: btn.id });
      });
    });
  }

  function initTracking() {
    document.querySelectorAll('[data-es-track]').forEach((el) => {
      el.addEventListener('click', () => {
        track(el.dataset.esTrack, {
          label: (el.textContent || '').trim().slice(0, 60),
          href: el.getAttribute('href') || '',
        });
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initFaq();
    initTracking();
  });
})();
