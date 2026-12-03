import type { APIRoute } from 'astro';
import { site } from '../data/site';
import { areaPath, categoryPath, getFaqs, getOrdered, getServiceGroups, servicePath } from '../lib/content';

// Plain-text summary of the business for AI assistants and crawlers.
export const GET: APIRoute = async ({ site: siteUrl }) => {
  const [allServiceGroups, areas, faqs] = await Promise.all([
    getServiceGroups(),
    getOrdered('areas'),
    // Only the general questions; page-specific FAQs stay on their own pages.
    getFaqs('home'),
  ]);

  // Categories with dummy content are left out.
  const serviceGroups = allServiceGroups.filter(({ category }) => !category.data.placeholder);
  const home = new URL('/', siteUrl).href;

  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    '## Pages',
    '',
    `- [Home](${home}): Services, service areas, FAQs and free quote request`,
    `- [Service areas](${new URL('/cities/', siteUrl).href}): Every community we serve in Northern Virginia`,
    ...areas.flatMap((area) => {
      const path = areaPath(area);
      return path ? [`- [HVAC in ${area.data.name}, VA](${new URL(path, siteUrl).href}): ${area.data.seoDescription}`] : [];
    }),
    `- [About](${new URL('/about/', siteUrl).href}): Company background, what to expect and how the process works`,
    `- [Services](${new URL('/services/', siteUrl).href}): Residential and commercial HVAC services`,
    `- [Gallery](${new URL('/gallery/', siteUrl).href}): Photos of heating and cooling work`,
    `- [Contact](${new URL('/contact-us/', siteUrl).href}): Phone, email, hours and free quote request`,
    `- [Privacy Policy](${new URL(site.privacyHref, siteUrl).href}): How personal information is collected and used`,
    `- [Terms & Conditions](${new URL(site.termsHref, siteUrl).href}): Terms for using the website, our services and SMS messaging`,
    `- [Sitemap](${new URL('/sitemap-index.xml', siteUrl).href}): All pages on the site`,
    '',
    '## Contact',
    '',
    `- Website: ${home}`,
    `- Phone: ${site.phone.display}`,
    `- Email: ${site.email.display}`,
    '- Hours: Open 24 hours, 7 days a week',
    '- Service area: Northern Virginia, Washington, DC and nearby Maryland communities',
    '',
    '## Services',
    '',
    ...serviceGroups.flatMap(({ category, services }) => [
      `### [${category.data.title}](${new URL(categoryPath(category), siteUrl).href})`,
      '',
      category.data.summary,
      '',
      ...services.map((service) => {
        const path = servicePath(category, service);
        const name = path ? `[${service.data.title}](${new URL(path, siteUrl).href})` : service.data.title;
        return `- ${name}: ${service.data.summary}`;
      }),
      '',
    ]),
    '## Service areas',
    '',
    `${areas.map((area) => area.data.name).join(', ')} (all in Virginia).`,
    '',
    '## Frequently asked questions',
    '',
    ...faqs.flatMap((faq) => [`### ${faq.data.question}`, '', faq.data.answer, '']),
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
