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
