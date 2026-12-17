// Shows the phone call bar once the page is scrolled a little past the top (past the sentinel).
// An IntersectionObserver avoids a scroll listener and layout reads.

function initMobileCallBar(): void {
  const bar = document.querySelector<HTMLElement>('[data-call-bar]');
  const sentinel = document.querySelector<HTMLElement>('[data-call-bar-sentinel]');
  if (!bar || !sentinel) return;

  const observer = new IntersectionObserver(([entry]) => {
    if (entry) bar.toggleAttribute('data-show', !entry.isIntersecting);
  });
  observer.observe(sentinel);
}

// Module scripts run once the page's HTML has been parsed.
initMobileCallBar();
