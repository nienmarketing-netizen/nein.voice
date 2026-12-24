import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateSeoChecklist,
  extractDomainDisplay,
  parseJsonLdSummary,
  SeoHeadSnapshot,
} from './seoMeta';

function extractTagAttr(html: string, regex: RegExp): string {
  const match = html.match(regex);
  return match?.[1]?.trim() || '';
}

test('extractDomainDisplay strips www and falls back cleanly', () => {
  assert.equal(extractDomainDisplay('https://voice.nein.vn/'), 'voice.nein.vn');
  assert.equal(extractDomainDisplay('https://www.nein.vn/test'), 'nein.vn');
  assert.equal(extractDomainDisplay('invalid-url'), 'voice.nein.vn');
});

test('parseJsonLdSummary extracts @graph types and Offer price', () => {
  const raw = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: 'NEIN // VOICE' },
      {
        '@type': 'Service',
        offers: { '@type': 'Offer', price: '1368000', priceCurrency: 'VND' },
      },
    ],
  });
  const parsed = parseJsonLdSummary(raw);
  assert.equal(parsed.valid, true);
  assert.deepEqual(parsed.types, ['Organization', 'Service']);
  assert.equal(parsed.offerPrice, '1368000');
  assert.equal(parsed.offerCurrency, 'VND');
});

test('actual index.html passes 100% of SEO, OpenGraph, Twitter, Icon, and JSON-LD checks', () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const jsonLdMatch = indexHtml.match(
    /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/
  );

  const snapshot: SeoHeadSnapshot = {
    title: extractTagAttr(indexHtml, /<title>([^<]+)<\/title>/),
    description: extractTagAttr(
      indexHtml,
      /<meta\s+name="description"[\s\S]*?content="([^"]+)"/
    ),
    canonical: extractTagAttr(indexHtml, /<link\s+rel="canonical"\s+href="([^"]+)"/),
    themeColor: extractTagAttr(indexHtml, /<meta\s+name="theme-color"\s+content="([^"]+)"/),
    ogType: extractTagAttr(indexHtml, /<meta\s+property="og:type"\s+content="([^"]+)"/),
    ogLocale: extractTagAttr(indexHtml, /<meta\s+property="og:locale"\s+content="([^"]+)"/),
    ogSiteName: extractTagAttr(indexHtml, /<meta\s+property="og:site_name"\s+content="([^"]+)"/),
    ogUrl: extractTagAttr(indexHtml, /<meta\s+property="og:url"\s+content="([^"]+)"/),
    ogTitle: extractTagAttr(indexHtml, /<meta[\s\S]*?property="og:title"[\s\S]*?content="([^"]+)"/),
    ogDescription: extractTagAttr(
      indexHtml,
      /<meta[\s\S]*?property="og:description"[\s\S]*?content="([^"]+)"/
    ),
    ogImage: extractTagAttr(indexHtml, /<meta\s+property="og:image"\s+content="([^"]+)"/),
    ogImageWidth: extractTagAttr(
      indexHtml,
      /<meta\s+property="og:image:width"\s+content="([^"]+)"/
    ),
    ogImageHeight: extractTagAttr(
      indexHtml,
      /<meta\s+property="og:image:height"\s+content="([^"]+)"/
    ),
    ogImageAlt: extractTagAttr(
      indexHtml,
      /<meta[\s\S]*?property="og:image:alt"[\s\S]*?content="([^"]+)"/
    ),
    twitterCard: extractTagAttr(indexHtml, /<meta\s+name="twitter:card"\s+content="([^"]+)"/),
    twitterTitle: extractTagAttr(
      indexHtml,
      /<meta[\s\S]*?name="twitter:title"[\s\S]*?content="([^"]+)"/
    ),
    twitterDescription: extractTagAttr(
      indexHtml,
      /<meta[\s\S]*?name="twitter:description"[\s\S]*?content="([^"]+)"/
    ),
    twitterImage: extractTagAttr(indexHtml, /<meta\s+name="twitter:image"\s+content="([^"]+)"/),
    faviconSvg: extractTagAttr(
      indexHtml,
      /<link\s+rel="icon"\s+type="image\/svg\+xml"\s+href="([^"]+)"/
    ),
    faviconPng32: extractTagAttr(
      indexHtml,
      /<link\s+rel="icon"\s+type="image\/png"\s+sizes="32x32"\s+href="([^"]+)"/
    ),
    faviconIco: extractTagAttr(
      indexHtml,
      /<link\s+rel="icon"\s+href="([^"]+\.ico)"/
    ),
    appleTouchIcon: extractTagAttr(
      indexHtml,
      /<link\s+rel="apple-touch-icon"[^>]*href="([^"]+)"/
    ),
    manifest: extractTagAttr(indexHtml, /<link\s+rel="manifest"\s+href="([^"]+)"/),
    jsonLdRaw: jsonLdMatch?.[1]?.trim() || '',
  };

  const results = evaluateSeoChecklist(snapshot);
  for (const item of results) {
    assert.equal(item.ok, true, `Expected SEO check "${item.label}" to pass (${item.detail})`);
  }

  // Verify every referenced public asset physically exists on disk
  for (const asset of [
    'public/og-cover.png',
    'public/favicon.svg',
    'public/favicon-32x32.png',
    'public/favicon.ico',
    'public/apple-touch-icon.png',
    'public/favicon-192x192.png',
    'public/favicon-512x512.png',
    'public/site.webmanifest',
  ]) {
    const stat = fs.statSync(path.resolve(process.cwd(), asset));
    assert.ok(stat.size > 0, `Expected ${asset} to exist and be non-empty`);
  }
});
