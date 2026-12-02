// Opens the pop-up forms: `data-quote-open` buttons open the free quote form,
// `data-appointment-open` buttons open the appointment form.

// Listeners from the previous page, dropped when a new page is swapped in.
let modalListeners: AbortController | undefined;

const openers = { quote: '[data-quote-open]', appointment: '[data-appointment-open]' } as const;

function initQuoteModal(): void {
  modalListeners?.abort();
  modalListeners = new AbortController();
  const { signal } = modalListeners;

  document.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      for (const [kind, selector] of Object.entries(openers)) {
        if (!event.target.closest(selector)) continue;
        const modal = document.querySelector<HTMLDialogElement>(`dialog[data-modal="${kind}"]`);
        if (!modal || modal.open) return;
        modal.showModal();
        document.body.classList.add('overflow-hidden');
        return;
      }
    },
    { signal }
  );

  document.querySelectorAll<HTMLDialogElement>('dialog[data-modal]').forEach((modal) => {
    modal.addEventListener(
      'click',
      (event) => {
        if (!(event.target instanceof Element)) return;
        // A click on the dialog itself lands on the backdrop; the content sits in a child.
        if (event.target === modal || event.target.closest('[data-modal-close]')) modal.close();
      },
      { signal }
    );

    // Also fires when the dialog is closed with Escape.
    modal.addEventListener('close', () => document.body.classList.remove('overflow-hidden'), { signal });
  });
}

// Runs on first load and after every client-side navigation.
document.addEventListener('astro:page-load', initQuoteModal);
