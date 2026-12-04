# Website Forms with SendGrid: Setup Guide

How the forms on this site send email: validation in the browser and on the server, a spam trap, two emails per request (one to the business, a confirmation to the customer) with optional CC and BCC, and a thank-you page. Follow it to set up the same thing on another Astro site.

All the code is included below, copied from this project. Search it for `Pioneer`, `pioneer-hvac.com` and the phone number, and replace them with the new site's details.

## Contents

1. [How it works](#1-how-it-works)
2. [What you need](#2-what-you-need)
3. [Files](#3-files)
4. [Step by step](#4-step-by-step)
5. [Adding or changing a field](#5-adding-or-changing-a-field)
6. [Testing](#6-testing)
7. [Problems we already hit](#7-problems-we-already-hit)
8. [Launch checklist](#8-launch-checklist)
9. [Full code](#9-full-code)

---

## 1. How it works

```
Visitor fills in the form
        │
        ▼
mail-form.ts (browser)
  • checks every field, shows an error under each wrong one
  • posts the form with fetch, asking for JSON back
        │
        ▼
/api/send-mail.php (server)
  • spam trap filled in?  → answer "ok", send nothing
  • checks every field again (never trust the browser)
  • email 1 → the business (To, CC, BCC; Reply-To = customer)
  • email 2 → the customer (confirmation + copy of the request)
        │
        ▼
Browser opens /thank-you/
```

- **The SendGrid API key never reaches the browser.** The site is static (Astro, no adapter) on Apache, so a small PHP file does the sending.
- **It still works without JavaScript.** The form posts straight to the PHP file, which redirects to the thank-you page, or shows a plain list of errors.
- **If email 1 fails**, the visitor sees an error with the phone number. **If only email 2 fails**, the request still counts as sent: the business has it. The failure is written to the PHP error log.

## 2. What you need

| What | Notes |
|---|---|
| Static Astro site on Apache | Any shared host with PHP 7.4 or newer and `.htaccess` support. cURL is used when available; otherwise PHP's built-in HTTP. |
| SendGrid account | Free plan is enough for a contact form. |
| SendGrid API key | Settings → API Keys → Create. Give it **Restricted Access → Mail Send** only. |
| Authenticated sending domain | Settings → Sender Authentication → **Authenticate Your Domain**, then add the DNS records it gives you. Send from an address on that domain, for example `no-reply@example.com`. **Do not send "from" a Gmail or other free address:** it fails DMARC and lands in spam or is rejected. |

## 3. Files

| File | What it does |
|---|---|
| `public/api/send-mail.php` | Checks the request and sends both emails through SendGrid. |
| `public/api/mail-config.example.php` | Template for the settings. Safe to commit. |
| `public/api/mail-config.php` | The real settings, including the API key. **Git-ignored**, and blocked from the web in `.htaccess`. |
| `public/.htaccess` | Add the rule that refuses to serve `mail-config*.php`. |
| `src/scripts/mail-form.ts` | Browser validation, sending, error messages, opening the thank-you page. |
| `src/components/ui/FormField.astro` | One label + input/select/textarea + the error line under it. |
| `src/components/ui/FormStatus.astro` | The spam-trap field and the "couldn't send" message, shared by every form. |
| `src/pages/thank-you.astro` | Page shown after a request is sent. `noindex`, left out of the sitemap. |
| `src/data/site.ts` | `formAction: '/api/send-mail.php'` and `thankYouHref: '/thank-you/'`. |
| `astro.config.mjs` | Sitemap filter that leaves out `/thank-you/`. |
| `.gitignore` | Add `public/api/mail-config.php`. |

## 4. Step by step

### Step 1: Server files

1. Copy `send-mail.php` and `mail-config.example.php` into `public/api/` ([code below](#9-full-code)).
2. Copy `mail-config.example.php` to `mail-config.php` in the same folder and fill it in:

   | Setting | Meaning |
   |---|---|
   | `sendgrid_api_key` | Starts with `SG.`. Until it does, the handler treats itself as not set up and every form shows the error message. |
   | `from_email`, `from_name` | Sender of both emails. Must be on the authenticated domain. |
   | `to_email` | Who receives the requests. Several allowed, separated by commas. |
   | `cc_email`, `bcc_email` | Visible / hidden copy of every **request** email. `''` for none. |
   | `confirmation_cc_email`, `confirmation_bcc_email` | Visible / hidden copy of every **confirmation** email to customers. With CC the customer sees the address. Usually left `''`. |
   | `reply_to_email` | Where customers' replies to the confirmation go. |
   | `business_name`, `business_phone` | Used in the emails and error messages. |
   | `timezone` | Used for "today" when checking dates, and for times in the emails. |

3. Keep the key out of git: add this to `.gitignore`

   ```gitignore
   # SendGrid settings for the form handler (holds the API key)
   public/api/mail-config.php
   ```

4. Block the settings from the web in `public/.htaccess`. Without this, if PHP ever stopped running on the server, Apache would serve the file as plain text, key included:

   ```apache
   # The form handler's settings hold the SendGrid API key: never serve them, even if PHP stops running
   <FilesMatch "^mail-config.*\.php$">
     Require all denied
   </FilesMatch>
   ```

5. In `send-mail.php`, check the form list near the top: `$formTypes` (names of the forms), `$required` (fields each form must have) and `$labels` (names shown in the emails). See [section 5](#5-adding-or-changing-a-field).

Because the files are in `public/`, `astro build` copies them to `dist/api/`, so uploading `dist` deploys the handler and its settings together.

### Step 2: Site settings

In `src/data/site.ts`:

```ts
// Form handler (public/api/send-mail.php): emails each request through SendGrid
formAction: '/api/send-mail.php',
// Where the forms send people after a request is sent
thankYouHref: '/thank-you/',
```

### Step 3: Form components

Copy `FormField.astro` and `FormStatus.astro` ([code below](#9-full-code)). The parts that matter for validation:

- Each field renders an empty error line with the id `<field id>-error` and `data-field-error`. The script fills it in, and sets `aria-invalid` and `aria-describedby` on the field.
- Invalid fields get a red border through `aria-[invalid=true]:border-accent`. Change `accent` to the new site's error colour.
- `maxlength` and `inputmode` props are passed through to the input.

### Step 4: The form markup

Every form that sends email needs these attributes, a hidden `formType`, the `FormStatus` component and the script:

```astro
---
import { site } from '../../data/site';
import FormField from '../ui/FormField.astro';
import FormStatus from '../ui/FormStatus.astro';
---

<form
  action={site.formAction}
  method="post"
  data-mail-form
  data-thank-you={site.thankYouHref}
  data-error-message={`Sorry, we couldn't send your request. Please try again or call us at ${site.phone.display}.`}
>
  <!-- Must match a name in $formTypes in send-mail.php -->
  <input type="hidden" name="formType" value="Contact request" />

  <FormField id="name" name="name" label="Full Name" autocomplete="name" maxlength={100} required />
  <FormField id="email" name="email" label="Email Address" type="email" autocomplete="email" maxlength={254} required />
  <FormField id="phone" name="phone" label="Phone Number" type="tel" autocomplete="tel" maxlength={20} required />
  <FormField id="zip" name="zip" label="ZIP Code" autocomplete="postal-code" inputmode="numeric" maxlength={10} required />
  <FormField id="message" name="message" label="Message" as="textarea" maxlength={2000} />

  <!-- idPrefix keeps ids unique when a form is on the page more than once -->
  <FormStatus idPrefix="contact" />
  <button type="submit">Send</button>
</form>

<script>
  import '../../scripts/mail-form.ts';
</script>
```

| Attribute | Purpose |
|---|---|
| `data-mail-form` | The script only handles forms that have it. |
| `data-thank-you` | Where to go after a successful send. |
| `data-error-message` | Shown when sending fails (network error, server error, missing key). |
| `name="formType"` | Picks the required fields on the server, and appears in the email subject. |

- **Field `id`s must be unique on the page.** If the same form appears twice (for example inline and in a popup), give each copy a prefix: `q-name`, `m-name`.
- **Required fields:** add `required`. The script reads it, and the PHP `$required` list must match.
- **Disabled fields are skipped** by both the validation and the browser. That's how a "Service type" select that stays disabled until a service is picked works.

### Step 5: The script

Copy `src/scripts/mail-form.ts` ([code below](#9-full-code)). It needs no setup: it finds every `form[data-mail-form]` on the page. Astro bundles the script once, even when several components import it.

What it does:

- Turns off the browser's own pop-up messages (`noValidate`) and shows its own under each field.
- Checks every field on submit and moves focus to the first wrong one.
- Checks a field again when the visitor leaves it, and keeps re-checking it while they type once it has been checked.
- While sending: disables the button and shows "Sending…".
- If the server rejects a field, shows the server's message under that field.
- On success: resets the form and opens the thank-you page.
- Re-enables the button if the visitor comes back with the Back button.

### Step 6: Thank-you page

Copy `src/pages/thank-you.astro` and change the wording. It must:

- pass `noindex` to the layout,
- be left out of the sitemap, in `astro.config.mjs`:

  ```js
  sitemap({
    // The thank-you page is only reached from the forms and is kept out of search
    filter: (page) => new URL(page).pathname !== '/thank-you/',
    // ...
  }),
  ```

- have a FAQ section with FAQPage schema if the site's rule is "every page has a FAQ" (this project's is). Add the questions to the FAQ data with `"page": "thank-you"`.

If the site tracks conversions (Google Ads, GA4, Meta), put the conversion tag on this page: it's only reached after a successful send.

## 5. Adding or changing a field

A field's rules live in **two places that must stay in step**: the browser script and the PHP handler.

| Change | `mail-form.ts` | `send-mail.php` |
|---|---|---|
| New field | Add its empty-field message to `requiredMessages` and, if needed, a check in `rules`. | Add it to `$labels`, to the form's list in `$required` (or `$optional`), and a `$check(...)` line if it needs one. |
| New form (e.g. "Careers") | Nothing. | Add the name to `$formTypes` and its fields to `$required`. Use the same name in the form's hidden `formType` input. |
| Optional field | Leave off `required`. | Put it in `$optional`. |

Built-in checks:

| Field `name` | Browser and server check |
|---|---|
| `name` | 2–100 characters, letters (any language), spaces, `' . , -` |
| `email` | Valid email address, up to 254 characters |
| `phone` | US number: 10 digits (optional leading 1); spaces, dashes, dots, brackets and `+` allowed; no letters |
| `address` | 5–200 characters |
| `zip` | `12345` or `12345-6789` |
| `service`, `serviceType` | Chosen; up to 100 characters |
| `serviceDate` | Valid date, today or later |
| `appointmentDateTime` | Valid date and time, not in the past (server: date not before today) |
| `message` | Up to 2,000 characters |

Fields the PHP handler doesn't list are ignored, so extra inputs never reach the emails by accident.

## 6. Testing

**`npm run dev` cannot send.** The Astro dev server doesn't run PHP, so in dev the forms show the "couldn't send" message. You can still test all the browser validation there.

**Test the handler locally** with PHP's built-in server on the build (needs PHP installed):

```bash
npm run build
cd dist
php -S 127.0.0.1:8099
```

Then send requests with curl. `Accept: application/json` makes it answer like it does to the form's script:

```bash
U=http://127.0.0.1:8099/api/send-mail.php

# Empty form → 422 with an error for each required field
curl -s -H "Accept: application/json" --data-urlencode "formType=Contact request" $U

# Spam trap filled in → {"ok":true}, nothing sent
curl -s -H "Accept: application/json" --data-urlencode "website=spam" $U

# Same without JSON → 303 redirect to /thank-you/
curl -s -o /dev/null -w "%{http_code} -> %{redirect_url}\n" --data-urlencode "website=spam" $U
```

**To see the emails without sending them,** run a fake SendGrid that saves what it receives:

```bash
mkdir mock && echo '<?php file_put_contents(__DIR__."/mail-".microtime(true).".json", file_get_contents("php://input")); http_response_code(202);' > mock/index.php
php -S 127.0.0.1:8098 -t mock
```

In `dist/api/send-mail.php` (the built copy, not the source), replace `https://api.sendgrid.com/v3/mail/send` with `http://127.0.0.1:8098/index.php`, put any key starting with `SG.` in `dist/api/mail-config.php`, then send a valid request. Each `mock/mail-*.json` file is one email exactly as SendGrid would get it. Run `npm run build` again afterwards to restore both files.

**On the live site,** with the real key: send one request from each form, and check that the business email, the confirmation, the CC/BCC copies and the thank-you page all arrive. Also check SendGrid → Activity.

## 7. Problems we already hit

| Problem | Cause | Fix |
|---|---|---|
| Popup close button stopped responding to clicks | The form was given `position: relative` (to place the spam-trap field). It comes after the absolutely positioned close button in the markup, so it was layered on top and took the clicks. | Don't make the form `relative`; the spam-trap field doesn't need it. Also give the close button `z-10`. |
| Server crashed with "Undefined array key" | The checks read fields the current form doesn't have (e.g. `zip` on a quote form). | Start every known field as `''` before reading the request (`array_fill_keys(array_keys($labels), '')`). |
| SendGrid rejects the email (400) | The same address is in two of To, CC and BCC, or CC/BCC is an empty list. | `recipients()` drops repeats and addresses already used; `personalization()` leaves out empty CC/BCC. Keep using them. |
| Emails go to spam, or 403 from SendGrid | Sending "from" an address on a domain not authenticated in SendGrid (e.g. Gmail). | Authenticate the site's domain; send from `no-reply@<domain>`. |
| Phone links in emails look strange | SendGrid click tracking rewrites links. | The handler turns click tracking off for these emails. |
| Error mentions `str_contains` or `curl_close` | `str_contains` needs PHP 8; `curl_close` is deprecated from PHP 8.5. | The code uses `strpos` and doesn't call `curl_close`. Keep it that way for older and newer hosts. |
| Form fields jump out of line when an error shows | A grid with `items-end` aligns fields by their bottom edge, so a field with an error line pushes its label up. | Use `items-start` on field grids. |

## 8. Launch checklist

- [ ] Sending domain authenticated in SendGrid (DNS records verified)
- [ ] API key created with **Mail Send** access only
- [ ] `public/api/mail-config.php` filled in, key starts with `SG.`
- [ ] `mail-config.php` is in `.gitignore`; `git status` doesn't list it
- [ ] `.htaccess` rule blocking `mail-config*.php` is in place; opening `https://<domain>/api/mail-config.php` gives **403**
- [ ] Every form has `data-mail-form`, `data-thank-you`, `data-error-message`, a hidden `formType` and `<FormStatus>`
- [ ] Every `formType` value is in `$formTypes`, and its `required` fields match `$required`
- [ ] Field ids unique on every page
- [ ] `/thank-you/` is `noindex` and not in `sitemap-0.xml`
- [ ] One test request from each form; both emails, CC/BCC and thank-you page checked
- [ ] Popup close buttons still work

## 9. Full code

### `public/api/send-mail.php`

```php
<?php
/**
 * Website form handler: checks a quote, appointment or contact request, then sends two emails
 * through the SendGrid API: the request to the business, and a confirmation to the customer.
 *
 * The forms post here with fetch and get JSON back. Without JavaScript the browser posts here
 * directly and is sent on to the thank-you page.
 *
 * Settings (API key, addresses) live in mail-config.php next to this file; see mail-config.example.php.
 */

declare(strict_types=1);

const THANK_YOU_PATH = '/thank-you/';

$wantsJson = stripos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'message' => 'Method not allowed.'], $wantsJson);
}

$configFile = __DIR__ . '/mail-config.php';
$config = is_file($configFile) ? require $configFile : [];
if (!is_array($config) || strpos((string) ($config['sendgrid_api_key'] ?? ''), 'SG.') !== 0
    || empty($config['from_email']) || empty($config['to_email'])) {
    error_log('send-mail.php: mail-config.php is missing or incomplete.');
    respond(500, ['ok' => false, 'message' => failureMessage($config)], $wantsJson);
}

date_default_timezone_set($config['timezone'] ?? 'America/New_York');

// ---------------------------------------------------------------------
// Read the request
// ---------------------------------------------------------------------

// Spam trap: people never see this field, bots fill it in. Pretend it worked and send nothing.
if (trim((string) ($_POST['website'] ?? '')) !== '') {
    respond(200, ['ok' => true], $wantsJson);
}

$formTypes = ['Free quote request', 'Appointment request', 'Contact request'];
$formType = in_array($_POST['formType'] ?? '', $formTypes, true) ? $_POST['formType'] : 'Contact request';

// Fields each form asks for; the rest are ignored.
$required = [
    'Free quote request' => ['name', 'email', 'phone', 'address', 'service', 'serviceType', 'serviceDate'],
    'Appointment request' => ['name', 'email', 'phone', 'address', 'service', 'serviceType', 'appointmentDateTime'],
    'Contact request' => ['name', 'email', 'phone', 'zip', 'service'],
][$formType];
$optional = ['message'];

$labels = [
    'name' => 'Full name',
    'email' => 'Email',
    'phone' => 'Phone',
    'address' => 'Address',
    'zip' => 'ZIP code',
    'service' => 'Service',
    'serviceType' => 'Service type',
    'serviceDate' => 'Preferred service date',
    'appointmentDateTime' => 'Appointment date & time',
    'message' => $formType === 'Contact request' ? 'Description of the problem' : 'Additional info',
];

// Fields this form doesn't ask for stay empty, so their checks are skipped.
$values = array_fill_keys(array_keys($labels), '');
foreach (array_merge($required, $optional) as $field) {
    $raw = $_POST[$field] ?? '';
    $values[$field] = is_string($raw) ? trim(str_replace("\r\n", "\n", $raw)) : '';
}

// ---------------------------------------------------------------------
// Check it (the same rules as the form's script)
// ---------------------------------------------------------------------

$errors = [];
foreach ($required as $field) {
    if ($values[$field] === '') {
        $errors[$field] = 'This field is required.';
    }
}

$check = static function (string $field, bool $valid, string $message) use (&$errors, $values): void {
    if (!isset($errors[$field]) && $values[$field] !== '' && !$valid) {
        $errors[$field] = $message;
    }
};

$today = date('Y-m-d');
$check('name', textLength($values['name']) >= 2 && textLength($values['name']) <= 100
    && preg_match("/^[\\p{L}\\p{M}][\\p{L}\\p{M}' .,-]*$/u", $values['name']) === 1,
    'Please enter your full name using letters only.');
$check('email', strlen($values['email']) <= 254 && filter_var($values['email'], FILTER_VALIDATE_EMAIL) !== false,
    'Please enter a valid email address, like name@example.com.');
$check('phone', phoneDigits($values['phone']) !== null, 'Please enter a valid 10-digit phone number.');
$check('address', textLength($values['address']) >= 5 && textLength($values['address']) <= 200,
    'Please enter your full street address.');
$check('zip', preg_match('/^\d{5}(-\d{4})?$/', $values['zip']) === 1, 'Please enter a valid 5-digit ZIP code.');
$check('service', textLength($values['service']) <= 100, 'Please select a service.');
$check('serviceType', textLength($values['serviceType']) <= 100, 'Please select a service type.');
$check('serviceDate', validDate($values['serviceDate'], 'Y-m-d') && $values['serviceDate'] >= $today,
    'Please choose today or a later date.');
$check('appointmentDateTime', validDate($values['appointmentDateTime'], 'Y-m-d\TH:i')
    && substr($values['appointmentDateTime'], 0, 10) >= $today,
    'Please choose a date and time that is not in the past.');
$check('message', textLength($values['message']) <= 2000, 'Please keep this under 2,000 characters.');

if ($errors) {
    respond(422, ['ok' => false, 'message' => 'Please correct the highlighted fields.', 'errors' => $errors], $wantsJson, $labels);
}

// ---------------------------------------------------------------------
// Build the emails
// ---------------------------------------------------------------------

// Readable versions of the values for the emails.
$display = $values;
$digits = phoneDigits($values['phone']);
if ($digits !== null) {
    $display['phone'] = sprintf('(%s) %s-%s', substr($digits, 0, 3), substr($digits, 3, 3), substr($digits, 6));
}
if ($values['serviceDate'] !== '') {
    $display['serviceDate'] = date('l, F j, Y', strtotime($values['serviceDate']));
}
if ($values['appointmentDateTime'] !== '') {
    $display['appointmentDateTime'] = date('l, F j, Y \a\t g:i A', strtotime($values['appointmentDateTime']));
}

$rows = [];
foreach (array_merge($required, $optional) as $field) {
    if ($display[$field] !== '') {
        $rows[$labels[$field]] = $display[$field];
    }
}

$business = $config['business_name'] ?? 'Pioneer Heating & Cooling';
$phone = $config['business_phone'] ?? '';
$customerName = oneLine($values['name']);
$firstName = preg_split('/\s+/', $customerName)[0];
$page = filter_var($_SERVER['HTTP_REFERER'] ?? '', FILTER_VALIDATE_URL) ?: '';
$sentAt = date('F j, Y \a\t g:i A T');

// To the business: every detail, and a reply goes straight to the customer.
$teamText = "New {$formType} from the website.\n\n" . textRows($rows)
    . ($page ? "\nSent from: {$page}" : '') . "\nReceived: {$sentAt}\n";
$teamHtml = emailHtml(
    $business,
    "New {$formType}",
    '<p style="margin:0 0 16px">A customer sent a ' . esc(strtolower($formType)) . ' from the website. Reply to this email to answer them directly.</p>'
        . htmlRows($rows)
        . '<p style="margin:16px 0 0;font-size:13px;color:#4f5d6e">'
        . ($page ? 'Sent from: <a href="' . esc($page) . '" style="color:#1e8ccc">' . esc($page) . '</a><br>' : '')
        . 'Received: ' . esc($sentAt) . '</p>'
);

// To the customer: a confirmation with a copy of what they sent.
$phoneText = $phone ? " If you need help right away, call us 24/7 at {$phone}." : '';
$customerText = "Hi {$firstName},\n\nThank you for contacting {$business}. We've received your "
    . strtolower($formType) . " and a member of our team will contact you shortly.{$phoneText}\n\n"
    . "Here is a copy of your request:\n\n" . textRows($rows) . "\n{$business}\n";
$customerHtml = emailHtml(
    $business,
    'We received your request',
    '<p style="margin:0 0 12px">Hi ' . esc($firstName) . ',</p>'
        . '<p style="margin:0 0 12px">Thank you for contacting ' . esc($business) . '. We\'ve received your '
        . esc(strtolower($formType)) . ' and a member of our team will contact you shortly.</p>'
        . ($phone ? '<p style="margin:0 0 20px">If you need help right away, call us 24/7 at <a href="tel:+1'
            . esc(preg_replace('/\D/', '', $phone)) . '" style="color:#d7262b;font-weight:700">' . esc($phone) . '</a>.</p>' : '')
        . '<p style="margin:0 0 8px;font-weight:700;color:#0f1f33">Here is a copy of your request:</p>'
        . htmlRows($rows)
        . '<p style="margin:20px 0 0">Thank you,<br>The ' . esc($business) . ' team</p>'
);

// ---------------------------------------------------------------------
// Send them
// ---------------------------------------------------------------------

$from = ['email' => $config['from_email'], 'name' => $config['from_name'] ?? $business];

$teamTo = recipients($config['to_email']);
$teamSent = sendgrid($config['sendgrid_api_key'], [
    'personalizations' => [personalization($teamTo, $config['cc_email'] ?? '', $config['bcc_email'] ?? '')],
    'from' => $from,
    'reply_to' => ['email' => $values['email'], 'name' => $customerName],
    'subject' => "New {$formType} from {$customerName}",
    'content' => [['type' => 'text/plain', 'value' => $teamText], ['type' => 'text/html', 'value' => $teamHtml]],
]);

if (!$teamSent) {
    respond(502, ['ok' => false, 'message' => failureMessage($config)], $wantsJson);
}

// The request reached the business, so a failed confirmation is only logged.
$customerTo = [['email' => $values['email'], 'name' => $customerName]];
sendgrid($config['sendgrid_api_key'], [
    'personalizations' => [
        personalization($customerTo, $config['confirmation_cc_email'] ?? '', $config['confirmation_bcc_email'] ?? ''),
    ],
    'from' => $from,
    'reply_to' => ['email' => $config['reply_to_email'] ?? explode(',', $config['to_email'])[0], 'name' => $business],
    'subject' => "We received your request | {$business}",
    'content' => [['type' => 'text/plain', 'value' => $customerText], ['type' => 'text/html', 'value' => $customerHtml]],
]);

respond(200, ['ok' => true], $wantsJson);

// =====================================================================
// Helpers
// =====================================================================

/** Ends the request: JSON for the form's script, otherwise a redirect or a short page. */
function respond(int $status, array $body, bool $json, array $labels = []): void
{
    if ($json) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($body);
        exit;
    }
    if ($body['ok']) {
        header('Location: ' . THANK_YOU_PATH, true, 303);
        exit;
    }
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    $details = '';
    foreach ($body['errors'] ?? [] as $field => $message) {
        $details .= '<li><strong>' . esc($labels[$field] ?? $field) . ':</strong> ' . esc($message) . '</li>';
    }
    echo '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex">'
        . '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Request not sent</title>'
        . '<body style="font-family:Arial,sans-serif;max-width:560px;margin:60px auto;padding:0 20px;color:#0f1f33">'
        . '<h1>Your request was not sent</h1><p>' . esc($body['errors'] ?? [] ? 'Please correct these fields:' : $body['message']) . '</p>'
        . ($details ? "<ul>{$details}</ul>" : '')
        . '<p><a href="javascript:history.back()">Go back to the form</a></p></body>';
    exit;
}

function failureMessage(array $config): string
{
    $phone = $config['business_phone'] ?? '';
    return "Sorry, we couldn't send your request. Please try again" . ($phone ? " or call us at {$phone}." : '.');
}

/** Sends one email; true when SendGrid accepts it. */
function sendgrid(string $apiKey, array $mail): bool
{
    // Phone links in the emails stay as they are.
    $mail['tracking_settings'] = ['click_tracking' => ['enable' => false, 'enable_text' => false]];
    $payload = json_encode($mail);
    $headers = ['Authorization: Bearer ' . $apiKey, 'Content-Type: application/json'];

    if (function_exists('curl_init')) {
        $curl = curl_init('https://api.sendgrid.com/v3/mail/send');
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 20,
        ]);
        $response = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $error = curl_error($curl);
    } else {
        $response = @file_get_contents('https://api.sendgrid.com/v3/mail/send', false, stream_context_create(['http' => [
            'method' => 'POST',
            'header' => implode("\r\n", $headers),
            'content' => $payload,
            'timeout' => 20,
            'ignore_errors' => true,
        ]]));
        $status = preg_match('{HTTP/\S+ (\d{3})}', $http_response_header[0] ?? '', $match) ? (int) $match[1] : 0;
        $error = '';
    }

    if ($status >= 200 && $status < 300) {
        return true;
    }
    error_log("send-mail.php: SendGrid returned {$status}. {$error} " . (is_string($response) ? $response : ''));
    return false;
}

/**
 * Addresses from a comma-separated list, as SendGrid wants them. Leaves out empty or invalid entries,
 * repeats, and any address already in $skip (SendGrid refuses one address in two of To, Cc and Bcc).
 */
function recipients(string $list, array $skip = []): array
{
    $seen = array_map(static fn(array $recipient): string => strtolower($recipient['email']), $skip);
    $recipients = [];
    foreach (explode(',', $list) as $email) {
        $email = trim($email);
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false || in_array(strtolower($email), $seen, true)) {
            continue;
        }
        $seen[] = strtolower($email);
        $recipients[] = ['email' => $email];
    }
    return $recipients;
}

/**
 * One SendGrid personalization: $to plus the Cc and Bcc addresses from comma-separated lists.
 * Cc and Bcc are left out when empty, as SendGrid refuses an empty list.
 */
function personalization(array $to, string $ccList, string $bccList): array
{
    $personalization = ['to' => $to];
    $cc = recipients($ccList, $to);
    if ($cc) {
        $personalization['cc'] = $cc;
    }
    $bcc = recipients($bccList, array_merge($to, $cc));
    if ($bcc) {
        $personalization['bcc'] = $bcc;
    }
    return $personalization;
}

/** US phone number as 10 digits, or null when it isn't one. */
function phoneDigits(string $phone): ?string
{
    if (preg_match('/[^\d\s().+-]/', $phone)) {
        return null;
    }
    $digits = preg_replace('/\D/', '', $phone);
    if (strlen($digits) === 11 && $digits[0] === '1') {
        $digits = substr($digits, 1);
    }
    return preg_match('/^[2-9]\d{2}[2-9]\d{6}$/', $digits) ? $digits : null;
}

function validDate(string $value, string $format): bool
{
    $date = DateTime::createFromFormat('!' . $format, $value);
    return $date !== false && $date->format($format) === $value;
}

function textLength(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : (int) preg_match_all('/./us', $value);
}

function oneLine(string $value): string
{
    return trim(preg_replace('/\s+/', ' ', $value));
}

function esc(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function textRows(array $rows): string
{
    $text = '';
    foreach ($rows as $label => $value) {
        $text .= strpos($value, "\n") !== false ? "{$label}:\n{$value}\n" : "{$label}: {$value}\n";
    }
    return $text;
}

function htmlRows(array $rows): string
{
    $html = '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;font-size:15px">';
    foreach ($rows as $label => $value) {
        $html .= '<tr><td style="padding:10px 12px;border:1px solid #e2e8f0;background:#f3f6fa;font-weight:700;color:#0f1f33;width:38%;vertical-align:top">'
            . esc($label) . '</td><td style="padding:10px 12px;border:1px solid #e2e8f0;color:#0f1f33;vertical-align:top">'
            . nl2br(esc($value)) . '</td></tr>';
    }
    return $html . '</table>';
}

/** Wraps an email body in a simple branded layout. */
function emailHtml(string $business, string $heading, string $body): string
{
    return '<!doctype html><html><body style="margin:0;padding:0;background:#f3f6fa">'
        . '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f3f6fa"><tr><td align="center" style="padding:24px 12px">'
        . '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background:#ffffff;border-top:4px solid #d7262b;border-radius:6px">'
        . '<tr><td style="padding:28px 28px 8px;font-family:Arial,sans-serif">'
        . '<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#1e8ccc">' . esc($business) . '</p>'
        . '<h1 style="margin:0;font-size:24px;color:#0f1f33">' . esc($heading) . '</h1></td></tr>'
        . '<tr><td style="padding:16px 28px 28px;font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#4f5d6e">' . $body . '</td></tr>'
        . '</table></td></tr></table></body></html>';
}
```

### `public/api/mail-config.example.php`

```php
<?php
/**
 * Settings for send-mail.php. Copy this file to mail-config.php in the same folder and fill it in.
 * mail-config.php holds the SendGrid API key: it is kept out of git and the server refuses to serve it.
 */

return [
    // SendGrid > Settings > API Keys. The key only needs the "Mail Send" permission.
    'sendgrid_api_key' => 'SG.xxxxxxxxxxxxxxxxxxxxxx.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',

    // Sender of both emails. Must be on a domain authenticated in SendGrid (Settings > Sender Authentication).
    'from_email' => 'no-reply@pioneer-hvac.com',
    'from_name' => 'Pioneer Heating & Cooling',

    // Who receives the website requests. Separate several addresses with commas.
    'to_email' => 'pioneerheatingcooling@gmail.com',

    // Visible copy of every website request sent to to_email. Separate several addresses with commas; '' for none.
    'cc_email' => '',

    // Hidden copy of every website request sent to to_email. Separate several addresses with commas; '' for none.
    'bcc_email' => '',

    // Visible copy of every confirmation email sent to customers (the customer sees these addresses).
    // Separate several addresses with commas; '' for none.
    'confirmation_cc_email' => '',

    // Hidden copy of every confirmation email sent to customers. Separate several addresses with commas; '' for none.
    'confirmation_bcc_email' => '',

    // Where customers' replies to the confirmation email go. Defaults to the first to_email address.
    'reply_to_email' => 'pioneerheatingcooling@gmail.com',

    // Shown in the emails and in error messages.
    'business_name' => 'Pioneer Heating & Cooling',
    'business_phone' => '(703) 420-5038',

    // Used for "today" when checking dates, and for the times in the emails.
    'timezone' => 'America/New_York',
];
```

### `src/scripts/mail-form.ts`

```ts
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
```

### `src/components/ui/FormField.astro`

```astro
---
import type { HTMLAttributes } from 'astro/types';

interface Props {
  id: string;
  name: string;
  label: string;
  as?: 'input' | 'select' | 'textarea';
  type?: 'text' | 'tel' | 'email' | 'date' | 'datetime-local';
  autocomplete?: HTMLAttributes<'input'>['autocomplete'];
  inputmode?: HTMLAttributes<'input'>['inputmode'];
  maxlength?: number;
  required?: boolean;
  disabled?: boolean;
  /** Options for `as="select"`. */
  options?: string[];
  placeholder?: string;
  class?: string;
}

const {
  id,
  name,
  label,
  as = 'input',
  type = 'text',
  autocomplete,
  inputmode,
  maxlength,
  required = false,
  disabled = false,
  options = [],
  placeholder,
  class: className,
} = Astro.props;

// The form script fills in the error below the field and marks the field invalid.
const errorId = `${id}-error`;

const control =
  'w-full rounded-card border-[1.5px] border-line bg-soft px-3.75 text-[16px] text-ink transition duration-200 focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/14 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-accent aria-[invalid=true]:focus:ring-accent/14';
---

<div class={className}>
  <label for={id} class="mb-1.5 block text-[14px] font-bold text-ink">
    {label}{required && ' *'}
  </label>
  {
    as === 'select' ? (
      <select id={id} name={name} required={required} disabled={disabled} class:list={[control, 'select-chevron h-12.5 cursor-pointer']}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option>{option}</option>
        ))}
      </select>
    ) : as === 'textarea' ? (
      <textarea id={id} name={name} required={required} maxlength={maxlength} class:list={[control, 'block min-h-26 resize-y py-3.25']} />
    ) : (
      <input
        id={id}
        name={name}
        type={type}
        autocomplete={autocomplete}
        inputmode={inputmode}
        maxlength={maxlength}
        required={required}
        disabled={disabled}
        class:list={[control, 'h-12.5']}
      />
    )
  }
  <p id={errorId} class="mt-1.5 text-[14px] leading-snug font-semibold text-accent-dark" data-field-error hidden></p>
</div>
```

### `src/components/ui/FormStatus.astro`

```astro
---
// Shared by every form that posts to the form handler:
// - a spam trap: a field people never see; bots that fill it in are ignored by the handler
// - the message shown when a request could not be sent, filled in by the form script
interface Props {
  idPrefix: string;
  class?: string;
}

const { idPrefix, class: className } = Astro.props;
---

<div class="absolute -left-2500 size-px overflow-hidden" aria-hidden="true">
  <label for={`${idPrefix}-website`}>Leave this field empty</label>
  <input id={`${idPrefix}-website`} name="website" type="text" tabindex="-1" autocomplete="off" />
</div>
<p
  role="alert"
  data-form-status
  hidden
  class:list={['rounded-card border border-accent/30 bg-accent/6 px-4 py-3 text-[15px] font-semibold text-accent-dark', className]}
>
</p>
```

### `src/pages/thank-you.astro`

Uses this project's layout and sections (`Layout`, `PageHero`, `SectionHeading`, `Faq`, `CtaBanner`, `faqSchema`). Swap in the new site's equivalents.

```astro
---
import CtaBanner from '../components/sections/CtaBanner.astro';
import Faq from '../components/sections/Faq.astro';
import PageHero from '../components/sections/PageHero.astro';
import Button from '../components/ui/Button.astro';
import Icon from '../components/ui/Icon.astro';
import SectionHeading from '../components/ui/SectionHeading.astro';
import Layout from '../layouts/Layout.astro';
import { site, type IconName } from '../data/site';
import { getFaqs } from '../lib/content';
import { faqSchema } from '../lib/seo';

// Shown after a form request is sent. Only reached from the forms, so it is kept out of search and the sitemap.
const title = `Thank You | ${site.name}`;
const description = 'Thank you for contacting Pioneer HVAC. We have received your request and our team will contact you shortly.';

const trail = [
  { name: 'Home', href: '/' },
  { name: 'Thank You', href: site.thankYouHref },
];

interface Step {
  icon: IconName;
  title: string;
  text: string;
}

const steps: Step[] = [
  {
    icon: 'mail',
    title: 'Check Your Inbox',
    text: "We've sent a confirmation email with a copy of your request. If you don't see it, check your spam folder.",
  },
  {
    icon: 'phone',
    title: "We'll Contact You",
    text: 'A member of our team will review your request and contact you shortly to confirm the details.',
  },
  {
    icon: 'wrench',
    title: 'We Help You Take the Next Step',
    text: 'We will explain your options clearly and schedule a visit at a time that works for you.',
  },
];

const faqs = await getFaqs('thank-you');
const pageUrl = new URL(site.thankYouHref, Astro.site).href;
const schema = [faqSchema(faqs, pageUrl)];
---

<Layout title={title} description={description} noindex schema={schema}>
  <PageHero
    title="Thank You! We've Received Your Request."
    description="Our team will contact you shortly. Need help right now? Call us any time, 24 hours a day, 7 days a week."
    trail={trail}
  />

  <section class="py-18 md:py-24" id="next-steps">
    <div class="wrap">
      <SectionHeading eyebrow="Request Sent" title="What Happens Next?" />
      <ol class="grid gap-5.5 md:grid-cols-3">
        {
          steps.map((step) => (
            <li class="flex h-full flex-col rounded-card border border-line bg-white p-5">
              <Icon name={step.icon} class="mb-5 size-12 rounded-card bg-brand-soft p-3 text-brand" />
              <h3 class="mb-3">{step.title}</h3>
              <p class="text-[15px]">{step.text}</p>
            </li>
          ))
        }
      </ol>
      <div class="mt-9 flex flex-wrap gap-3">
        <Button href="/">Back to Home <Icon name="arrow" /></Button>
        <Button href={site.phone.href} variant="dark"><Icon name="phone" /> Call {site.phone.display}</Button>
      </div>
    </div>
  </section>

  <Faq faqs={faqs} />
  <CtaBanner />
</Layout>
```
