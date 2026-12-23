import {
  AttributionParams,
  extractAttributionParams,
} from './voiceLabLogic';

declare global {
  interface Window {
    __NEIN_TRACKING_ENABLED__?: boolean;
    fbq?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
    dataLayer?: Array<Record<string, unknown> | IArguments>;
    clarity?: (...args: unknown[]) => void;
  }
}

const ATTRIBUTION_STORAGE_KEY = 'voicelab_attribution_v1';

const EMPTY_ATTRIBUTION: AttributionParams = {
  utm_source: '',
  utm_medium: '',
  utm_campaign: '',
  utm_content: '',
  fbclid: '',
  gclid: '',
  _fbp: '',
  _fbc: '',
};

export function initAttributionTracking(): AttributionParams {
  if (typeof window === 'undefined') {
    return { ...EMPTY_ATTRIBUTION };
  }

  const fresh = extractAttributionParams(
    window.location.search,
    document.cookie,
    Date.now()
  );

  let stored: Partial<AttributionParams> = {};
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (raw) {
      stored = JSON.parse(raw) as Partial<AttributionParams>;
    }
  } catch {
    stored = {};
  }

  const merged: AttributionParams = {
    utm_source: fresh.utm_source || stored.utm_source || '',
    utm_medium: fresh.utm_medium || stored.utm_medium || '',
    utm_campaign: fresh.utm_campaign || stored.utm_campaign || '',
    utm_content: fresh.utm_content || stored.utm_content || '',
    fbclid: fresh.fbclid || stored.fbclid || '',
    gclid: fresh.gclid || stored.gclid || '',
    _fbp: fresh._fbp || stored._fbp || '',
    _fbc: fresh._fbc || stored._fbc || '',
  };

  try {
    window.sessionStorage.setItem(
      ATTRIBUTION_STORAGE_KEY,
      JSON.stringify(merged)
    );
  } catch {
    // Ignore storage quota / private mode restrictions
  }

  return merged;
}

export function getAttributionData(): AttributionParams {
  return initAttributionTracking();
}

export type TrackEventName =
  | 'PageView'
  | 'ViewContent'
  | 'EngagedContent'
  | 'AddToCart'
  | 'play_audio_demo'
  | 'play_video_demo'
  | 'click_zalo_consult'
  | 'Lead'
  | 'InitiateCheckout'
  | 'Purchase'
  | 'voice_upload_complete';

export interface TrackEventPayload {
  [key: string]: string | number | boolean | undefined;
  value?: number;
  currency?: string;
  transaction_id?: string;
  orderCode?: string;
  eventID?: string;
}

const META_STANDARD_EVENTS = new Set<TrackEventName>([
  'PageView',
  'ViewContent',
  'AddToCart',
  'Lead',
  'InitiateCheckout',
  'Purchase',
]);

// Frontend ONLY forwards these 4 upper-funnel events to /api/meta-capi.
// Lead & InitiateCheckout are sent server-side by /api/submit-lead.
// Purchase is sent EXCLUSIVELY server-side by /api/sepay-webhook.
const FRONTEND_CAPI_EVENTS = new Set<TrackEventName>([
  'PageView',
  'ViewContent',
  'EngagedContent',
  'AddToCart',
]);

function generateUniqueEventId(eventName: TrackEventName): string {
  try {
    if (
      typeof globalThis.crypto !== 'undefined' &&
      typeof globalThis.crypto.randomUUID === 'function'
    ) {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  return `${eventName}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function mapToGa4EventName(eventName: TrackEventName): string {
  switch (eventName) {
    case 'PageView':
      return 'page_view';
    case 'ViewContent':
      return 'view_item';
    case 'AddToCart':
      return 'add_to_cart';
    case 'Lead':
      return 'generate_lead';
    case 'InitiateCheckout':
      return 'begin_checkout';
    case 'Purchase':
      return 'purchase';
    default:
      return eventName;
  }
}

export function trackEvent(
  eventName: TrackEventName,
  payload: TrackEventPayload = {}
): void {
  if (typeof window === 'undefined' || window.__NEIN_TRACKING_ENABLED__ !== true) {
    return;
  }

  const eventId =
    payload.eventID ||
    (eventName === 'Purchase'
      ? payload.transaction_id || payload.orderCode
      : undefined) ||
    generateUniqueEventId(eventName);

  const cleanPayload: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(payload)) {
    if (val !== undefined && key !== 'eventID') {
      cleanPayload[key] = val;
    }
  }

  // 1. Meta Pixel (fbq) with eventID deduplication
  try {
    if (typeof window.fbq === 'function') {
      const fbMethod = META_STANDARD_EVENTS.has(eventName)
        ? 'track'
        : 'trackCustom';
      window.fbq(fbMethod, eventName, cleanPayload, { eventID: String(eventId) });
    }
  } catch {
    // Safe no-op if pixel blocked
  }

  // 2. Meta CAPI via /api/meta-capi (ONLY for PageView, ViewContent, EngagedContent, AddToCart)
  if (FRONTEND_CAPI_EVENTS.has(eventName)) {
    try {
      const attr = getAttributionData();
      void fetch('/api/meta-capi', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          eventName,
          eventId: String(eventId),
          eventSourceUrl: window.location.href,
          fbp: attr._fbp,
          fbc: attr._fbc,
          customData: cleanPayload,
        }),
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      // Safe no-op
    }
  }

  // 3. Google Analytics 4 (gtag)
  try {
    if (typeof window.gtag === 'function') {
      const gaEventName = mapToGa4EventName(eventName);
      window.gtag('event', gaEventName, cleanPayload);
    }
  } catch {
    // Safe no-op
  }

  // 4. Microsoft Clarity
  try {
    if (typeof window.clarity === 'function') {
      window.clarity('event', eventName);
      if (eventName === 'Purchase') {
        window.clarity('set', 'stage', 'paid_voice');
      }
    }
  } catch {
    // Safe no-op
  }
}
