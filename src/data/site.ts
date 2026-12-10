export type IconName =
  | 'phone'
  | 'arrow'
  | 'check'
  | 'clock'
  | 'shield'
  | 'mail'
  | 'pin'
  | 'user'
  | 'tag'
  | 'wrench'
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'linkedin'
  | 'menu'
  | 'chevron'
  | 'close'
  | 'flame'
  | 'snow';

export interface SocialLink {
  label: string;
  icon: IconName;
  href: string;
}

export const site = {
  name: 'Pioneer Heating & Cooling',
  shortName: 'Pioneer HVAC',
  title: 'HVAC Repair in Northern Virginia | Pioneer Heating & Cooling',
  description:
    'Pioneer HVAC is a locally owned heating and cooling company serving Northern Virginia, Washington, DC and nearby Maryland communities. The company has built its reputation over 10 years through honest recommendations, quality workmanship, fair pricing, repeat customers and referrals.',
  phone: {
    display: '(703) 420-5038',
    href: 'tel:+17034205038',
  },
  email: {
    display: 'pioneerheatingcooling@gmail.com',
    href: 'mailto:pioneerheatingcooling@gmail.com',
  },
  // True only for the client preview build; keeps every page out of search engines
  preview: import.meta.env.PUBLIC_PREVIEW === 'true',
  // Form handler (public/api/send-mail.php): emails each request through SendGrid
  formAction: '/api/send-mail.php',
  // Where the forms send people after a request is sent
  thankYouHref: '/thank-you/',
  // Google "write a review" page for the business. Temporarily '#' until the renamed listing is ready;
  // while it is '#', the Review Us buttons (reviews section and footer) are hidden.
  reviewHref: '#' as string,
  // TEMPORARY dummy address, used only in the structured data. Replace it with the address on the
  // business's Google Business Profile before launch.
  address: {
    street: '123 Main Street',
    city: 'Fairfax',
    region: 'VA',
    postalCode: '22030',
    country: 'US',
  },
  termsHref: '/terms/',
  privacyHref: '/privacy-policy/',
} as const;

export const socialLinks: SocialLink[] = [
  { label: 'Facebook', icon: 'facebook', href: '#' },
  { label: 'Instagram', icon: 'instagram', href: '#' },
  { label: 'X', icon: 'x', href: '#' },
  { label: 'LinkedIn', icon: 'linkedin', href: '#' },
];
