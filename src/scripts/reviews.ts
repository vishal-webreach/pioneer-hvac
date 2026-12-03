// "More" / "Less" toggle for long reviews.
// Reviews are clamped to a few lines in CSS; the toggle only shows when text is actually cut off.
// Each review is on the page twice (the marquee repeats the row), so both copies open together.

function initReviews(): void {
  const reviews = [...document.querySelectorAll<HTMLElement>('[data-review]')].flatMap((review) => {
    const text = review.querySelector<HTMLElement>('[data-review-text]');
    const toggle = review.querySelector<HTMLButtonElement>('[data-review-toggle]');
    return text && toggle ? [{ key: review.dataset.review, text, toggle }] : [];
  });
  if (!reviews.length) return;

  // Reads every height before changing anything, so the browser lays the row out once.
  const measure = (): void => {
    const clipped = reviews.map(({ text }) => text.scrollHeight > text.clientHeight + 1);
    reviews.forEach(({ text, toggle }, index) => {
      if (!text.hasAttribute('data-expanded')) toggle.hidden = !clipped[index];
    });
  };

  // Measures after the first paint, when the page is already laid out. Measuring straight away
  // would make the browser lay out the whole page early, which holds up the first view.
  const measureAfterPaint = (): void => {
    requestAnimationFrame(() => setTimeout(measure));
  };

  measureAfterPaint();
  // Line count changes with the card width and once the web font has loaded.
  window.addEventListener('resize', measureAfterPaint);
  void document.fonts.ready.then(measureAfterPaint);

  reviews.forEach(({ key, text, toggle }) => {
    toggle.addEventListener(
      'click',
      () => {
        const open = !text.hasAttribute('data-expanded');
        reviews
          .filter((review) => review.key === key)
          .forEach((review) => {
            review.text.toggleAttribute('data-expanded', open);
            review.toggle.setAttribute('aria-expanded', String(open));
            review.toggle.textContent = open ? 'Less' : 'More';
          });
      }
    );
  });
}

// Module scripts run once the page's HTML has been parsed.
initReviews();
