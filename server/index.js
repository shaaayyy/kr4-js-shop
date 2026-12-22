import express from 'express';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createAPI, catalog } from './api.js';

const app = express();
app.disable('x-powered-by');
const dataFile = resolve(process.env.FREQ_DATA || '.freq-data/store.json');
app.use('/api', createAPI(dataFile));
app.get('/healthz', (_, res) => res.sendStatus(204));

const metadata = JSON.parse(
  await readFile(new URL('./metadata.json', import.meta.url), 'utf8'),
);
const pages = [
  '/',
  ...Object.keys(metadata).map((name) => '/' + name + '.html'),
];
const port = Number(process.env.PORT || 8098);
const base = new URL(process.env.FREQ_SITE_URL || 'http://127.0.0.1:' + port);
const absolute = (path) => new URL(path, base).href;
app.get('/robots.txt', (_, res) =>
  res
    .type('text/plain')
    .send(
      'User-agent: *\nAllow: /\nSitemap: ' + absolute('/sitemap.xml') + '\n',
    ),
);
app.get('/sitemap.xml', (_, res) => {
  const paths = [
    '/',
    '/catalog.html',
    '/about.html',
    '/contacts.html',
    ...catalog.map((p) => '/product.html?id=' + encodeURIComponent(p.id)),
  ];
  const xml = paths
    .map((path) => '<url><loc>' + escape(absolute(path)) + '</loc></url>')
    .join('');
  res
    .type('application/xml')
    .send(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        xml +
        '</urlset>',
    );
});
const production = process.argv.includes('--production');
const template = production
  ? resolve('dist/index.html')
  : resolve('index.html');
const escape = (input) =>
  input.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ],
  );
const vite = production
  ? null
  : await (
      await import('vite')
    ).createServer({
      server: {
        middlewareMode: true,
        fs: {
          allow: [resolve('.')],
          deny: [
            '.env',
            '.env.*',
            '*.{crt,pem}',
            '**/.git/**',
            '**/.freq-data/**',
            dataFile,
            dataFile + '.tmp',
          ],
        },
      },
      appType: 'custom',
    });
if (vite) app.use(vite.middlewares);

app.get(pages, async (req, res) => {
  const name =
    req.path
      .toLowerCase()
      .replace(/\/$/, '')
      .slice(1)
      .replace(/\.html$/, '') || 'index';
  const page = metadata[name];
  const item =
    name === 'product' &&
    catalog.find((p) => p.id === (req.query.id || 'korg-minilogue-xd'));
  const title = item ? item.title + ' — FREQ' : page.title;
  const description = item ? item.description : page.description;
  const noindex =
    ['order', 'favorites'].includes(name) ||
    (name === 'product' && !item) ||
    (name === 'catalog' && req.query.compare !== undefined);
  const canonical = absolute(
    item
      ? '/product.html?id=' + encodeURIComponent(item.id)
      : name === 'index'
        ? '/'
        : '/' + name + '.html',
  );
  const image =
    item &&
    (item.image || catalog.find((p) => p.id === item.items?.[0])?.image);
  let html = await readFile(template, 'utf8');
  html = html
    .replace(/<title>.*?<\/title>/, '<title>' + escape(title) + '</title>')
    .replace(
      /(<meta\s+name="description"\s+content=")[^"]*"/,
      (_match, prefix) => prefix + escape(description) + '"',
    )
    .replace(
      '</head>',
      [
        '<meta property="og:title" content="' + escape(title) + '">',
        '<meta property="og:description" content="' +
          escape(description) +
          '">',
        '<meta property="og:url" content="' + escape(canonical) + '">',
        image
          ? '<meta property="og:image" content="' +
            escape(absolute('/images/' + encodeURIComponent(image))) +
            '">'
          : '',
        noindex
          ? '<meta name="robots" content="noindex, follow">'
          : '<link rel="canonical" href="' + escape(canonical) + '">',
        '</head>',
      ].join('\n'),
    );
  if (vite) html = await vite.transformIndexHtml(req.originalUrl, html);
  res
    .status(name === 'product' && !item ? 404 : 200)
    .type('html')
    .send(html);
});
if (production) app.use(express.static(resolve('dist'), { index: false }));

app.listen(port, '127.0.0.1', () =>
  console.log('FREQ React: http://127.0.0.1:' + port),
);
