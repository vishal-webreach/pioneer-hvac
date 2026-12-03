import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import type { IconName } from './data/site';

// The main services; each one groups the entries in `services`.
const serviceCategories = defineCollection({
  loader: file('src/content/service-categories.json'),
  schema: ({ image }) =>
    z.object({
      /** URL segment for this category, e.g. "residential-hvac" in /services/residential-hvac/. */
      slug: z.string(),
      title: z.string(),
      summary: z.string(),
      image: image(),
      imageAlt: z.string(),
      order: z.number(),
      seoTitle: z.string(),
      seoDescription: z.string(),
      /** Heading and text of the page's hero. */
      heroTitle: z.string(),
      heroText: z.string(),
      /** Heading and paragraphs of the overview on the category's page. */
      heading: z.string(),
      intro: z.array(z.string()),
      /** Heading and cards of the page's service list. `service` is the id of the service page a card links to;
       * cards without one have no page of their own and aren't links. */
      offeringsTitle: z.string(),
      offerings: z.array(
        z.object({ icon: z.custom<IconName>(), title: z.string(), text: z.string(), service: z.string().optional() })
      ),
      /** Checklist of reasons shown below the service list. */
      reasons: z.object({ title: z.string(), items: z.array(z.string()) }).optional(),
      /** Statement shown in a panel below the service list. */
      statement: z.object({ heading: z.string(), paragraphs: z.array(z.string()) }).optional(),
      /** Heading and text of the closing banner; default to the site-wide ones. */
      cta: z.object({ title: z.string(), text: z.string() }).optional(),
      /** Dummy content: the page is kept out of search, the sitemap, schema and llms.txt. */
      placeholder: z.boolean().default(false),
    }),
});

const services = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/services' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string(),
      category: reference('serviceCategories'),
      image: image().optional(),
      imageAlt: z.string().optional(),
      /** Position within its category. */
      order: z.number(),
      /**
       * Last URL segment of the service's own page. Leave out until the page is ready.
       * Not named `slug`, which the loader would use as the entry id.
       */
      pageSlug: z.string().optional(),
      /** Name of the page, e.g. in the breadcrumb; defaults to the title. */
      heading: z.string().optional(),
      seoTitle: z.string().optional(),
      seoDescription: z.string().optional(),
      /** Heading and text of the page's hero; default to the page name and summary. */
      heroTitle: z.string().optional(),
      heroText: z.string().optional(),
      /** Shows a call button in the hero. */
      heroCall: z.boolean().default(false),
      /** Checklist shown on the service's page. */
      includesTitle: z.string().optional(),
      includes: z.array(z.string()).optional(),
      /** Notice shown below the checklist. */
      includesNote: z.object({ label: z.string().optional(), text: z.string() }).optional(),
      /** Heading and cards of the work this service covers. `service` is the id of a service the card links to. */
      offeringsTitle: z.string().optional(),
      offerings: z
        .array(
          z.object({ icon: z.custom<IconName>(), title: z.string(), text: z.string(), service: z.string().optional() })
        )
        .optional(),
      /** Statement shown in a panel below the checklist. */
      statement: z.object({ heading: z.string(), paragraphs: z.array(z.string()) }).optional(),
      /** The service's own process; defaults to the site-wide one. */
      process: z
        .object({ title: z.string(), steps: z.array(z.object({ title: z.string(), text: z.string().optional() })) })
        .optional(),
      /** Heading and text of the closing banner; default to the site-wide ones. */
      cta: z.object({ title: z.string(), text: z.string() }).optional(),
    }),
});

const gallery = defineCollection({
  loader: file('src/content/gallery.json'),
  schema: ({ image }) =>
    z.object({
      image: image(),
      alt: z.string(),
      order: z.number(),
    }),
});

const areas = defineCollection({
  // One file per area. An area gets its own page once its file has text below the front matter.
  loader: glob({ pattern: '*.md', base: './src/content/areas' }),
  schema: z.object({
    name: z.string(),
    order: z.number(),
    // The fields below are only used by areas that have their own page.
    county: z.string().optional(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    neighborhoods: z.array(z.string()).optional(),
    zipCodes: z.array(z.string()).optional(),
  }),
});

// Legal documents; each file becomes a page at /<file name>/.
const legal = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/legal' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    order: z.number(),
  }),
});

const faqs = defineCollection({
  loader: file('src/content/faqs.json'),
  schema: z.object({
    /** The page the question is shown on, e.g. "home" or "about". */
    page: z.string(),
    question: z.string(),
    answer: z.string(),
    order: z.number(),
  }),
});

const reviews = defineCollection({
  loader: file('src/content/reviews.json'),
  schema: z.object({
    author: z.string(),
    rating: z.number().int().min(1).max(5),
    /** Day the review was added, YYYY-MM-DD. */
    date: z.string(),
    text: z.string(),
    order: z.number(),
  }),
});

export const collections = { serviceCategories, services, gallery, areas, legal, faqs, reviews };
