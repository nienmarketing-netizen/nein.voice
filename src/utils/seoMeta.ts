export interface SeoHeadSnapshot {
  title: string;
  description: string;
  canonical: string;
  themeColor: string;
  ogType: string;
  ogLocale: string;
  ogSiteName: string;
  ogUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogImageWidth: string;
  ogImageHeight: string;
  ogImageAlt: string;
  twitterCard: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
  faviconSvg: string;
  faviconPng32: string;
  faviconIco: string;
  appleTouchIcon: string;
  manifest: string;
  jsonLdRaw: string;
}

export interface SeoCheckItem {
  id: string;
  label: string;
  detail: string;
  ok: boolean;
}

export interface ParsedJsonLdSummary {
  valid: boolean;
  types: string[];
  offerPrice: string | null;
  offerCurrency: string | null;
  formattedJson: string;
}

export function extractDomainDisplay(urlString: string): string {
  try {
    const parsed = new URL(urlString);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'voice.nein.vn';
  }
}

export function parseJsonLdSummary(raw: string): ParsedJsonLdSummary {
  if (!raw.trim()) {
    return {
      valid: false,
      types: [],
      offerPrice: null,
      offerCurrency: null,
      formattedJson: '',
    };
  }

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const nodes: Array<Record<string, unknown>> = Array.isArray(parsed['@graph'])
      ? (parsed['@graph'] as Array<Record<string, unknown>>)
      : [parsed];

    const types = nodes
      .map((node) => (typeof node['@type'] === 'string' ? node['@type'] : ''))
      .filter(Boolean);

    let offerPrice: string | null = null;
    let offerCurrency: string | null = null;
    for (const node of nodes) {
      const offers = node.offers as Record<string, unknown> | undefined;
      if (offers && typeof offers === 'object') {
        if (offers.price !== undefined) offerPrice = String(offers.price);
        if (typeof offers.priceCurrency === 'string') {
          offerCurrency = offers.priceCurrency;
        }
      }
    }

    return {
      valid: true,
      types,
      offerPrice,
      offerCurrency,
      formattedJson: JSON.stringify(parsed, null, 2),
    };
  } catch {
    return {
      valid: false,
      types: [],
      offerPrice: null,
      offerCurrency: null,
      formattedJson: raw,
    };
  }
}

export function evaluateSeoChecklist(snapshot: SeoHeadSnapshot): SeoCheckItem[] {
  const jsonLd = parseJsonLdSummary(snapshot.jsonLdRaw);
  const titleLen = snapshot.title.trim().length;
  const descLen = snapshot.description.trim().length;

  return [
    {
      id: 'title',
      label: 'Tiêu đề trang (<title>)',
      detail: `${titleLen} ký tự · Khuyến nghị 30–65 ký tự`,
      ok: titleLen >= 30 && titleLen <= 70,
    },
    {
      id: 'description',
      label: 'Mô tả SEO (meta description)',
      detail: `${descLen} ký tự · Khuyến nghị 120–160 ký tự`,
      ok: descLen >= 115 && descLen <= 165,
    },
    {
      id: 'og-core',
      label: 'OpenGraph Facebook / Zalo',
      detail: `${snapshot.ogSiteName || 'Thiếu site_name'} · ${snapshot.ogLocale || 'Thiếu locale'} · ${snapshot.ogType || 'Thiếu type'}`,
      ok: Boolean(
        snapshot.ogTitle &&
          snapshot.ogDescription &&
          snapshot.ogSiteName &&
          snapshot.ogLocale &&
          snapshot.ogUrl
      ),
    },
    {
      id: 'og-image',
      label: 'Ảnh bìa Social (og:image)',
      detail: `${snapshot.ogImageWidth || '?'}×${snapshot.ogImageHeight || '?'} px · ${snapshot.ogImage || 'Chưa cấu hình'}`,
      ok:
        Boolean(snapshot.ogImage) &&
        snapshot.ogImageWidth === '1200' &&
        snapshot.ogImageHeight === '630',
    },
    {
      id: 'twitter',
      label: 'Thẻ X / Twitter Card',
      detail: `${snapshot.twitterCard || 'Thiếu card'} · Đủ title, description, image`,
      ok: Boolean(
        snapshot.twitterCard === 'summary_large_image' &&
          snapshot.twitterTitle &&
          snapshot.twitterDescription &&
          snapshot.twitterImage
      ),
    },
    {
      id: 'icons',
      label: 'Bộ Favicon & Apple Touch Icon',
      detail: 'SVG + PNG 32px + ICO + Apple 180px + Web Manifest',
      ok: Boolean(
        snapshot.faviconSvg &&
          snapshot.faviconPng32 &&
          snapshot.faviconIco &&
          snapshot.appleTouchIcon &&
          snapshot.manifest
      ),
    },
    {
      id: 'json-ld',
      label: 'Dữ liệu cấu trúc Schema.org (JSON-LD)',
      detail: jsonLd.valid
        ? `Hợp lệ · ${jsonLd.types.join(' + ')}`
        : 'Chưa hợp lệ hoặc thiếu script JSON-LD',
      ok: jsonLd.valid && jsonLd.types.length >= 2,
    },
  ];
}

export function readDocumentSeoSnapshot(doc: Document): SeoHeadSnapshot {
  const getMeta = (selector: string): string =>
    doc.querySelector<HTMLMetaElement>(selector)?.getAttribute('content')?.trim() || '';

  const getLink = (selector: string): string =>
    doc.querySelector<HTMLLinkElement>(selector)?.getAttribute('href')?.trim() || '';

  const jsonLdScript = doc.querySelector<HTMLScriptElement>(
    'script[type="application/ld+json"]'
  );

  return {
    title: doc.title?.trim() || '',
    description: getMeta('meta[name="description"]'),
    canonical: getLink('link[rel="canonical"]'),
    themeColor: getMeta('meta[name="theme-color"]'),
    ogType: getMeta('meta[property="og:type"]'),
    ogLocale: getMeta('meta[property="og:locale"]'),
    ogSiteName: getMeta('meta[property="og:site_name"]'),
    ogUrl: getMeta('meta[property="og:url"]'),
    ogTitle: getMeta('meta[property="og:title"]'),
    ogDescription: getMeta('meta[property="og:description"]'),
    ogImage: getMeta('meta[property="og:image"]'),
    ogImageWidth: getMeta('meta[property="og:image:width"]'),
    ogImageHeight: getMeta('meta[property="og:image:height"]'),
    ogImageAlt: getMeta('meta[property="og:image:alt"]'),
    twitterCard: getMeta('meta[name="twitter:card"]'),
    twitterTitle: getMeta('meta[name="twitter:title"]'),
    twitterDescription: getMeta('meta[name="twitter:description"]'),
    twitterImage: getMeta('meta[name="twitter:image"]'),
    faviconSvg: getLink('link[rel="icon"][type="image/svg+xml"]'),
    faviconPng32: getLink('link[rel="icon"][sizes="32x32"]'),
    faviconIco: getLink('link[rel="icon"][href$=".ico"]'),
    appleTouchIcon: getLink('link[rel="apple-touch-icon"]'),
    manifest: getLink('link[rel="manifest"]'),
    jsonLdRaw: jsonLdScript?.textContent?.trim() || '',
  };
}
