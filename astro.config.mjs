// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';

/** @type {Record<string, string | undefined>} */
const env = /** @type {any} */ (globalThis).process?.env ?? {};

// SITE_URL overrides; on Railway use its public domain until piroliswiss.com is live.
const site =
  env.SITE_URL ??
  (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : 'https://piroliswiss.com');

export default defineConfig({
  site,
  // Static pages plus one on-demand route (/api/contact) served by the Node adapter.
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'es', locales: { es: 'es', pt: 'pt-BR', en: 'en', zh: 'zh-Hans' } },
      // redirect stubs are not real pages; draft legal pages stay out of search (noindex)
      filter: (page) => !/\/(maderas|trazabilidad|modelo-operativo|escalabilidad|madeiras|woods|rastreabilidade|modelo-operacional|escalabilidade|traceability|operating-model|scalability|aviso-legal|informacoes-legais|legal-notice|privacidad|privacidade|privacy)\/$/.test(page),
    }),
  ],
  // The woods page became /fichas-tecnicas/ (Spanish only).
  redirects: {
    '/maderas': '/fichas-tecnicas',
    '/pt/madeiras': '/fichas-tecnicas',
    '/en/woods': '/fichas-tecnicas',
    '/zh/woods': '/fichas-tecnicas',
    // Traceability merged into Process; operating model and scale into Company.
    '/trazabilidad': '/proceso/#control',
    '/pt/rastreabilidade': '/pt/processo/#control',
    '/en/traceability': '/en/process/#control',
    '/zh/traceability': '/zh/process/#control',
    '/modelo-operativo': '/empresa/#model',
    '/pt/modelo-operacional': '/pt/empresa/#model',
    '/en/operating-model': '/en/company/#model',
    '/zh/operating-model': '/zh/company/#model',
    '/escalabilidad': '/empresa/#scale',
    '/pt/escalabilidade': '/pt/empresa/#scale',
    '/en/scalability': '/en/company/#scale',
    '/zh/scalability': '/zh/company/#scale',
  },
  // Behind Railway's proxy the app sees http + an internal host; trust X-Forwarded-Proto/Host
  // for these domains so Astro's origin check accepts same-site form posts.
  security: {
    allowedDomains: [
      { hostname: 'piroliswiss.com', protocol: 'https' },
      { hostname: 'www.piroliswiss.com', protocol: 'https' },
      { hostname: '**.up.railway.app', protocol: 'https' },
    ],
  },
  // Allow Railway's generated domain in dev/preview.
  server: { host: true, allowedHosts: true },
  // CSS for these browsers: the build then writes -webkit-backdrop-filter next to backdrop-filter, so the header's blur
  // works in Safari 16-17 and in Chrome (2026-12-21; without a target it kept only one of the two).
  vite: { build: { cssTarget: ['chrome107', 'edge107', 'firefox104', 'safari16'] } },
  i18n: {
    defaultLocale: 'es',
    locales: ['es', 'pt', 'en', 'zh'],
    routing: { prefixDefaultLocale: false },
  },
});
