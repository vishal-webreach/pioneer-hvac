// Hero banner slider: moves to the next banner every few seconds, and the dots jump to a banner.
// It pauses while the pointer or keyboard focus is on the banner, and with reduced motion it only
// changes when a dot is used.

const INTERVAL = 7000;

// Timer for moving to the next banner.
let timer: number | undefined;

function initHeroSlider(): void {
  window.clearInterval(timer);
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
      }
    )
  );
  slider.addEventListener('mouseenter', stop);
  slider.addEventListener('mouseleave', start);
  slider.addEventListener('focusin', stop);
  slider.addEventListener('focusout', start);

  show(0);
  start();
}

// Module scripts run once the page's HTML has been parsed.
initHeroSlider();
