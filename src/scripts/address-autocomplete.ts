// Address suggestions from Google Places (Places API (New)) under every form's address field.
// The Maps script loads only when someone first clicks into an address field. Without an API key
// (PUBLIC_GOOGLE_MAPS_API_KEY), or when Google cannot be reached, the field stays a plain text field.

const apiKey: string = import.meta.env.PUBLIC_GOOGLE_MAPS_API_KEY ?? '';

// Suggestions favour addresses around the service area (Northern Virginia, DC and nearby Maryland).
const serviceArea = { center: { lat: 38.85, lng: -77.25 }, radius: 50000 };
const addressTypes = ['street_address', 'premise', 'subpremise', 'route'];
const minLength = 3;
const maxSuggestions = 5;
const attributionLogo = 'https://maps.gstatic.com/mapfiles/api-3/images/powered-by-google-on-white3_hdpi.png';

// The parts of the Places library this script uses.
interface FormattableText {
  text: string;
}
interface Place {
  formattedAddress?: string | null;
  fetchFields(options: { fields: string[] }): Promise<unknown>;
}
interface PlacePrediction {
  text: FormattableText;
  mainText: FormattableText | null;
  secondaryText: FormattableText | null;
  toPlace(): Place;
}
interface PlacesLibrary {
  AutocompleteSessionToken: new () => object;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions(
      request: Record<string, unknown>
    ): Promise<{ suggestions: { placePrediction: PlacePrediction | null }[] }>;
  };
}
type MapsWindow = Window & {
  google?: { maps?: { importLibrary(name: string): Promise<unknown> } };
  gm_authFailure?: () => void;
  __pioneerMapsReady?: () => void;
};

const mapsWindow = window as MapsWindow;
// Set when the key is refused or the script fails: the fields go back to plain text.
let unavailable = false;
const closers: (() => void)[] = [];

let placesPromise: Promise<PlacesLibrary> | undefined;
function loadPlaces(): Promise<PlacesLibrary> {
  placesPromise ??= new Promise<void>((resolve, reject) => {
    const callback = '__pioneerMapsReady';
    mapsWindow[callback] = () => resolve();
    // Google calls this when the key is wrong, or not allowed on this website.
    mapsWindow.gm_authFailure = () => {
      unavailable = true;
      closers.forEach((close) => close());
    };
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: apiKey, v: 'weekly', loading: 'async', callback })}`;
    script.async = true;
    script.onerror = () => reject(new Error('Google Maps did not load'));
    document.head.append(script);
  }).then(() => mapsWindow.google!.maps!.importLibrary('places') as Promise<PlacesLibrary>);
  placesPromise.catch(() => {
    unavailable = true;
  });
  return placesPromise;
}

function initAddressField(input: HTMLInputElement): void {
  const list = document.createElement('ul');
  list.id = `${input.id}-suggestions`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Address suggestions');
  list.className = 'm-0 overflow-y-auto rounded-card border border-line bg-white px-0 py-1 text-ink shadow-card';
  // The list opens in the browser's top layer, so no form card (overflow hidden) or pop-up can cut it off
  // or cover it. Browsers without the Popover API show it below the field, inside the form.
  const inTopLayer = typeof HTMLElement.prototype.showPopover === 'function';
  if (inTopLayer) {
    list.popover = 'manual';
    list.style.position = 'fixed';
    list.style.inset = 'auto';
  } else {
    list.hidden = true;
    list.classList.add('absolute', 'inset-x-0', 'z-20', 'max-h-80');
    input.parentElement?.classList.add('relative');
  }
  input.after(list);
  let open = false;

  // Sits under the field, or above it when there is more room there; follows the field as the page scrolls.
  const position = (): void => {
    if (!inTopLayer) {
      list.style.top = `${input.offsetTop + input.offsetHeight + 4}px`;
      return;
    }
    const field = input.getBoundingClientRect();
    const gap = 4;
    const margin = 8;
    const below = window.innerHeight - field.bottom - gap - margin;
    const above = field.top - gap - margin;
    const openUp = below < 200 && above > below;
    list.style.left = `${field.left}px`;
    list.style.width = `${field.width}px`;
    list.style.maxHeight = `${Math.min(320, openUp ? above : below)}px`;
    list.style.top = openUp ? 'auto' : `${field.bottom + gap}px`;
    list.style.bottom = openUp ? `${window.innerHeight - field.top + gap}px` : 'auto';
  };

  const show = (): void => {
    position();
    if (open) return;
    open = true;
    if (inTopLayer) {
      list.showPopover();
      window.addEventListener('scroll', position, { capture: true, passive: true });
      window.addEventListener('resize', position, { passive: true });
    } else {
      list.hidden = false;
    }
    input.setAttribute('aria-expanded', 'true');
  };

  const hide = (): void => {
    if (!open) return;
    open = false;
    if (inTopLayer) {
      list.hidePopover();
      window.removeEventListener('scroll', position, { capture: true });
      window.removeEventListener('resize', position);
    } else {
      list.hidden = true;
    }
    input.setAttribute('aria-expanded', 'false');
  };

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', list.id);
  // The browser's own autofill list would cover the suggestions.
  input.autocomplete = 'off';

  let predictions: PlacePrediction[] = [];
  let active = -1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let requestId = 0;
  // One session per address typed and picked: Google bills it as a single lookup.
  let sessionToken: object | undefined;
  let settingValue = false;

  const close = (): void => {
    clearTimeout(timer);
    requestId++;
    hide();
    list.replaceChildren();
    predictions = [];
    active = -1;
    input.removeAttribute('aria-activedescendant');
  };
  closers.push(close);

  const highlight = (index: number): void => {
    active = index;
    list.querySelectorAll<HTMLElement>('[role="option"]').forEach((option, i) => {
      option.setAttribute('aria-selected', String(i === index));
      if (i === index) {
        input.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView({ block: 'nearest' });
      }
    });
    if (index < 0) input.removeAttribute('aria-activedescendant');
  };

  const setValue = (value: string): void => {
    const limit = input.maxLength > 0 ? input.maxLength : undefined;
    settingValue = true;
    input.value = value.replace(/, USA$/, '').slice(0, limit);
    // Lets the form script check the field again.
    input.dispatchEvent(new Event('input', { bubbles: true }));
    settingValue = false;
  };

  const choose = async (index: number): Promise<void> => {
    const prediction = predictions[index];
    if (!prediction) return;
    close();
    setValue(prediction.text.text);
    const picked = input.value;
    // The full address adds the ZIP code, which the suggestion leaves out.
    try {
      const place = prediction.toPlace();
      await place.fetchFields({ fields: ['formattedAddress'] });
      if (place.formattedAddress && input.value === picked) setValue(place.formattedAddress);
    } catch {
      // Keep the suggestion's text.
    }
    sessionToken = undefined;
  };

  const render = (): void => {
    list.replaceChildren();
    predictions.forEach((prediction, i) => {
      const option = document.createElement('li');
      option.id = `${list.id}-${i}`;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.className =
        'cursor-pointer px-3.75 py-2.5 text-[15px] leading-snug text-ink hover:bg-soft aria-selected:bg-soft';
      const main = document.createElement('span');
      main.className = 'block font-semibold';
      main.textContent = prediction.mainText?.text ?? prediction.text.text;
      option.append(main);
      if (prediction.secondaryText?.text) {
        const secondary = document.createElement('span');
        secondary.className = 'block text-[14px] text-body';
        secondary.textContent = prediction.secondaryText.text.replace(/, USA$/, '');
        option.append(secondary);
      }
      option.addEventListener('click', () => void choose(i));
      list.append(option);
    });

    // Google requires its logo next to Places results shown without a map.
    const attribution = document.createElement('li');
    attribution.setAttribute('role', 'presentation');
    attribution.className = 'flex justify-end px-3.75 pt-1.5 pb-1';
    const logo = document.createElement('img');
    logo.src = attributionLogo;
    logo.alt = 'Powered by Google';
    logo.width = 144;
    logo.height = 18;
    attribution.append(logo);
    list.append(attribution);

    active = -1;
    input.removeAttribute('aria-activedescendant');
    show();
  };

  const search = async (query: string): Promise<void> => {
    const id = ++requestId;
    try {
      const places = await loadPlaces();
      sessionToken ??= new places.AutocompleteSessionToken();
      const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: query,
        sessionToken,
        includedRegionCodes: ['us'],
        includedPrimaryTypes: addressTypes,
        locationBias: serviceArea,
        language: 'en-US',
      });
      if (id !== requestId || unavailable || document.activeElement !== input) return;
      predictions = suggestions
        .flatMap(({ placePrediction }) => (placePrediction ? [placePrediction] : []))
        .slice(0, maxSuggestions);
      if (predictions.length) render();
      else close();
    } catch {
      if (id === requestId) close();
    }
  };

  // Start loading the Maps script as soon as the field is used, so the first suggestions come quickly.
  input.addEventListener('focus', () => {
    if (!unavailable) loadPlaces().catch(() => undefined);
  });

  input.addEventListener('input', () => {
    if (settingValue) return;
    const query = input.value.trim();
    if (unavailable || query.length < minLength) {
      close();
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => void search(query), 250);
  });

  input.addEventListener('keydown', (event) => {
    if (!open || !predictions.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const count = predictions.length;
      const next = event.key === 'ArrowDown' ? active + 1 : active < 0 ? count - 1 : active - 1;
      highlight((next + count) % count);
    } else if (event.key === 'Enter' && active >= 0) {
      // Picks the suggestion instead of sending the form.
      event.preventDefault();
      void choose(active);
    } else if (event.key === 'Escape') {
      // Closes the suggestions without closing the pop-up form around them.
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });

  input.addEventListener('blur', close);
  // Clicking a suggestion must not take the focus away from the field first.
  list.addEventListener('mousedown', (event) => event.preventDefault());
  input.form?.addEventListener('reset', close);
  input.form?.addEventListener('submit', close);
}

if (apiKey) {
  document.querySelectorAll<HTMLInputElement>('form[data-mail-form] input[name="address"]').forEach(initAddressField);
}
