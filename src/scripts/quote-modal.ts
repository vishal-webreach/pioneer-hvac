// Opens the pop-up forms: `data-quote-open` buttons open the free quote form,
// `data-appointment-open` buttons open the appointment form.

const openers = { quote: '[data-quote-open]', appointment: '[data-appointment-open]' } as const;

function initQuoteModal(): void {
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
    }
  );

  document.querySelectorAll<HTMLDialogElement>('dialog[data-modal]').forEach((modal) => {
    modal.addEventListener(
      'click',
      (event) => {
        if (!(event.target instanceof Element)) return;
        // A click on the dialog itself lands on the backdrop; the content sits in a child.
        if (event.target === modal || event.target.closest('[data-modal-close]')) modal.close();
      }
    );

    // Also fires when the dialog is closed with Escape.
    modal.addEventListener('close', () => document.body.classList.remove('overflow-hidden'));
  });
}

// Module scripts run once the page's HTML has been parsed.
initQuoteModal();
