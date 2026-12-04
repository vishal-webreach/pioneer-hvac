// Forms that send a request by email (`data-mail-form`): checks every field before sending,
// shows an error under each field that needs fixing, posts the form to the form handler,
// and opens the thank-you page once the request is sent.

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

interface HandlerResponse {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
}

// Message for an empty required field, by field name.
const requiredMessages: Record<string, string> = {
  name: 'Please enter your full name.',
  email: 'Please enter your email address.',
  phone: 'Please enter your phone number.',
  address: 'Please enter your full address.',
  zip: 'Please enter your ZIP code.',
  service: 'Please select a service.',
  serviceType: 'Please select a service type.',
  serviceDate: 'Please choose a service date.',
  appointmentDateTime: 'Please choose an appointment date and time.',
};

const pad = (part: number): string => String(part).padStart(2, '0');

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** US phone number: 10 digits (an optional leading 1 is allowed), no letters. */
function isPhone(value: string): boolean {
  if (/[^\d\s().+-]/.test(value)) return false;
  const digits = value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits);
}

// Checks for a filled-in field, by field name; each returns an error message or nothing.
const rules: Record<string, (value: string) => string | undefined> = {
  name: (value) =>
    value.length < 2
      ? 'Please enter at least 2 characters.'
      : !/^[\p{L}\p{M}][\p{L}\p{M}' .,-]*$/u.test(value)
        ? 'Please enter your full name using letters only.'
        : undefined,
  email: (value) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? undefined : 'Please enter a valid email address, like name@example.com.',
  phone: (value) => (isPhone(value) ? undefined : 'Please enter a valid 10-digit phone number.'),
  address: (value) => (value.length < 5 ? 'Please enter your full street address.' : undefined),
  zip: (value) => (/^\d{5}(-\d{4})?$/.test(value) ? undefined : 'Please enter a valid 5-digit ZIP code.'),
  serviceDate: (value) =>
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
      ? 'Please choose a valid date.'
      : value < today()
        ? 'Please choose today or a later date.'
        : undefined,
  appointmentDateTime: (value) =>
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
      ? 'Please choose a valid date and time.'
      : new Date(value).getTime() < Date.now()
        ? 'Please choose a date and time that is not in the past.'
        : undefined,
  message: (value) => (value.length > 2000 ? 'Please keep this under 2,000 characters.' : undefined),
};

function errorFor(field: Field): string | undefined {
  if (field.disabled) return undefined;
  const value = field.value.trim();
  if (!value) return field.required ? (requiredMessages[field.name] ?? 'This field is required.') : undefined;
  return rules[field.name]?.(value);
}

function showError(field: Field, message: string | undefined): void {
  const error = field.form?.querySelector<HTMLElement>(`#${CSS.escape(field.id)}-error`);
  if (message) {
    field.setAttribute('aria-invalid', 'true');
    if (error) {
      error.textContent = message;
      error.hidden = false;
      field.setAttribute('aria-describedby', error.id);
    }
  } else {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
  }
}

function initMailForm(form: HTMLFormElement): void {
  // The script shows its own messages instead of the browser's bubbles.
  form.noValidate = true;

  const fields = (): Field[] =>
    Array.from(form.querySelectorAll<Field>('input[name], select[name], textarea[name]')).filter(
      (field) => field.type !== 'hidden' && field.name !== 'website'
    );
  const status = form.querySelector<HTMLElement>('[data-form-status]');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const submitLabel = submit?.innerHTML ?? '';

  const setStatus = (message = ''): void => {
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
  };

  const setSending = (sending: boolean): void => {
    if (!submit) return;
    submit.disabled = sending;
    submit.setAttribute('aria-busy', String(sending));
    submit.classList.toggle('opacity-70', sending);
    submit.classList.toggle('cursor-wait', sending);
    if (sending) submit.textContent = 'Sending…';
    else submit.innerHTML = submitLabel;
  };

  // A field is checked again as soon as it is changed, once it has shown an error or been left.
  const touched = new WeakSet<Field>();
  form.addEventListener('focusout', (event) => {
    const field = event.target as Field;
    if (!fields().includes(field) || !field.value.trim()) return;
    touched.add(field);
    showError(field, errorFor(field));
  });
  const recheck = (event: Event): void => {
    const field = event.target as Field;
    if (touched.has(field)) showError(field, errorFor(field));
    // Picking a service resets the service type list.
    if (field.name === 'service') {
      const serviceType = form.querySelector<HTMLSelectElement>('select[name="serviceType"]');
      if (serviceType) setTimeout(() => showError(serviceType, undefined));
    }
  };
  form.addEventListener('input', recheck);
  form.addEventListener('change', recheck);

  form.addEventListener('reset', () => {
    fields().forEach((field) => showError(field, undefined));
    setStatus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setStatus();

    let firstInvalid: Field | undefined;
    for (const field of fields()) {
      const message = errorFor(field);
      showError(field, message);
      touched.add(field);
      if (message) firstInvalid ??= field;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    setSending(true);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      const result: HandlerResponse = await response.json().catch(() => ({ ok: false }));

      if (response.ok && result.ok) {
        form.reset();
        setSending(false);
        window.location.assign(form.dataset.thankYou ?? '/thank-you/');
        return;
      }

      // The handler found a problem with a field: show it there.
      let firstRejected: Field | undefined;
      for (const [name, message] of Object.entries(result.errors ?? {})) {
        const field = fields().find((candidate) => candidate.name === name);
        if (!field) continue;
        showError(field, message);
        firstRejected ??= field;
      }
      setStatus(result.message ?? form.dataset.errorMessage);
      firstRejected?.focus();
    } catch {
      setStatus(form.dataset.errorMessage);
    }
    setSending(false);
  });

  // Coming back with the Back button can restore the page as it was left: sending, with its fields filled.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) setSending(false);
  });
}

// Module scripts run once the page's HTML has been parsed.
document.querySelectorAll<HTMLFormElement>('form[data-mail-form]').forEach(initMailForm);
