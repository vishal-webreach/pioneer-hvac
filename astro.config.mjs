// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import react from '@astrojs/react';
import sitemap, { ChangeFreqEnum } from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://pioneer-hvac.com',
  // Every page URL ends with a slash, e.g. /about/
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    react(),
    sitemap({
      // The thank-you page is only reached from the forms and is kept out of search
      filter: (page) => new URL(page).pathname !== '/thank-you/',
      // Date of the build, on every page
      lastmod: new Date(),
      // How often each kind of page changes and how important it is; first match wins
      serialize(item) {
        const path = new URL(item.url).pathname;
        const [changefreq, priority] =
          path === '/' ? [ChangeFreqEnum.WEEKLY, 1.0]
          : /^\/(services|cities)\/$/.test(path) ? [ChangeFreqEnum.WEEKLY, 0.9]
          : /^\/services\/[^/]+\/$/.test(path) ? [ChangeFreqEnum.MONTHLY, 0.9]
          : /^\/(services|cities)\/[^/]+\/([^/]+\/)?$/.test(path) ? [ChangeFreqEnum.MONTHLY, 0.8]
          : /^\/(about|contact-us)\/$/.test(path) ? [ChangeFreqEnum.MONTHLY, 0.7]
          : /^\/gallery\/$/.test(path) ? [ChangeFreqEnum.MONTHLY, 0.6]
          : /^\/(privacy-policy|terms)\/$/.test(path) ? [ChangeFreqEnum.YEARLY, 0.3]
          : [ChangeFreqEnum.MONTHLY, 0.5];
        return { ...item, changefreq, priority };
      },
    }),
  ],
  fonts: [
    // Body text
    {
      provider: fontProviders.google(),
      name: 'Barlow',
      cssVariable: '--font-barlow',
      weights: [400, 600, 700],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['Arial', 'sans-serif'],
    },
    // Headings, buttons and labels
    {
      provider: fontProviders.google(),
      name: 'Barlow Condensed',
      cssVariable: '--font-barlow-condensed',
      weights: [700, 800],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['Arial Narrow', 'Arial', 'sans-serif'],
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
