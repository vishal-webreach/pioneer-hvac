// Hero banner slider: moves to the next banner every few seconds, and the dots jump to a banner.
// It pauses while the pointer or keyboard focus is on the banner, and with reduced motion it only
// changes when a dot is used.

const INTERVAL = 7000;

// Timer and listeners from the previous page, dropped when a new page is swapped in.
let timer: number | undefined;
let sliderListeners: AbortController | undefined;

function initHeroSlider(): void {
  window.clearInterval(timer);
  sliderListeners?.abort();
  sliderListeners = new AbortController();
  const { signal } = sliderListeners;

  const slider = document.querySelector<HTMLElement>('[data-hero-slider]');
  if (!slider) return;

  // Background photos and text panels, in the same order.
  const slides = [...slider.querySelectorAll<HTMLElement>('[data-hero-slide]')];
  const panels = [...slider.querySelectorAll<HTMLElement>('[data-hero-panel]')];
  const dots = [...slider.querySelectorAll<HTMLButtonElement>('[data-hero-dot]')];
  if (panels.length < 2) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = 0;

  const show = (index: number): void => {
    current = (index + panels.length) % panels.length;
    slides.forEach((slide, i) => slide.toggleAttribute('data-active', i === current));
    panels.forEach((panel, i) => {
      panel.toggleAttribute('data-active', i === current);
      // Hidden banners can't be reached with the keyboard or read out.
      panel.inert = i !== current;
    });
    dots.forEach((dot, i) => dot.setAttribute('aria-current', String(i === current)));
  };

  const stop = (): void => window.clearInterval(timer);
  const start = (): void => {
    stop();
    if (!reduceMotion) timer = window.setInterval(() => show(current + 1), INTERVAL);
  };

  dots.forEach((dot, i) =>
    dot.addEventListener(
      'click',
      () => {
        show(i);
        start();
      },
      { signal }
    )
  );
  slider.addEventListener('mouseenter', stop, { signal });
  slider.addEventListener('mouseleave', start, { signal });
  slider.addEventListener('focusin', stop, { signal });
  slider.addEventListener('focusout', start, { signal });

  show(0);
  start();
}

// Runs on first load and after every client-side navigation.
document.addEventListener('astro:page-load', initHeroSlider);
document.addEventListener('astro:before-swap', () => window.clearInterval(timer));
