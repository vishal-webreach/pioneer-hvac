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
// Logo at the top of both emails. A fixed address, since the site's own logo file is renamed on every build.
$logoUrl = $config['logo_url'] ?? 'https://pioneer-hvac.com/email-logo.png';
$sentAt = date('F j, Y \a\t g:i A T');

// To the business: every detail, and a reply goes straight to the customer.
$teamText = "New {$formType} from the website.\n\n" . textRows($rows) . "\nReceived: {$sentAt}\n";
$teamHtml = emailHtml(
    $business,
    $logoUrl,
    "New {$formType}",
    '<p style="margin:0 0 16px">A customer sent a ' . esc(strtolower($formType)) . ' from the website. Reply to this email to answer them directly.</p>'
        . htmlRows($rows)
        . '<p style="margin:16px 0 0;font-size:13px;color:#4f5d6e">'
        . 'Received: ' . esc($sentAt) . '</p>'
);

// To the customer: a confirmation with a copy of what they sent.
$phoneText = $phone ? " If you need help right away, call us 24/7 at {$phone}." : '';
$customerText = "Hi {$firstName},\n\nThank you for contacting {$business}. We've received your "
    . strtolower($formType) . " and a member of our team will contact you shortly.{$phoneText}\n\n"
    . "Here is a copy of your request:\n\n" . textRows($rows) . "\n{$business}\n";
$customerHtml = emailHtml(
    $business,
    $logoUrl,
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
function emailHtml(string $business, string $logoUrl, string $heading, string $body): string
{
    return '<!doctype html><html><body style="margin:0;padding:0;background:#f3f6fa">'
        . '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f3f6fa"><tr><td align="center" style="padding:24px 12px">'
        . '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background:#ffffff;border-top:4px solid #d7262b;border-radius:6px">'
        . '<tr><td style="padding:28px 28px 8px;font-family:Arial,sans-serif">'
        . '<img src="' . esc($logoUrl) . '" width="220" height="73" alt="' . esc($business) . '" style="display:block;width:220px;max-width:100%;height:auto;margin:0 0 20px;border:0">'
        . '<h1 style="margin:0;font-size:24px;color:#0f1f33">' . esc($heading) . '</h1></td></tr>'
        . '<tr><td style="padding:16px 28px 28px;font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#4f5d6e">' . $body . '</td></tr>'
        . '</table></td></tr></table></body></html>';
}
