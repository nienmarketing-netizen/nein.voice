import {
  AttributionParams,
  extractAttributionParams,
} from './voiceLabLogic';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
    dataLayer?: Array<Record<string, unknown>>;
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
  'Lead',
  'InitiateCheckout',
  'Purchase',
]);

export function trackEvent(
  eventName: TrackEventName,
  payload: TrackEventPayload = {}
): void {
  if (typeof window === 'undefined') return;

  const eventId =
    payload.eventID || payload.transaction_id || payload.orderCode;

  const cleanPayload: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(payload)) {
    if (val !== undefined && key !== 'eventID') {
      cleanPayload[key] = val;
    }
  }

  // 1. Meta Pixel (fbq) with eventID deduplication for Meta CAPI
  try {
    if (typeof window.fbq === 'function') {
      const fbMethod = META_STANDARD_EVENTS.has(eventName)
        ? 'track'
        : 'trackCustom';
      if (eventId) {
        window.fbq(fbMethod, eventName, cleanPayload, { eventID: String(eventId) });
      } else {
        window.fbq(fbMethod, eventName, cleanPayload);
      }
    }
  } catch {
    // Safe no-op if pixel blocked
  }

  // 2. Google Ads / GA4 (gtag)
  try {
    if (typeof window.gtag === 'function') {
      const gaEventName =
        eventName === 'PageView'
          ? 'page_view'
          : eventName === 'Lead'
            ? 'generate_lead'
            : eventName === 'InitiateCheckout'
              ? 'begin_checkout'
              : eventName === 'Purchase'
                ? 'purchase'
                : eventName;
      window.gtag('event', gaEventName, cleanPayload);
    }
  } catch {
    // Safe no-op
  }

  // 3. Google Tag Manager (dataLayer)
  try {
    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({
        event: eventName,
        ...(eventId ? { event_id: String(eventId) } : {}),
        ...cleanPayload,
      });
    }
  } catch {
    // Safe no-op
  }

  // 4. Microsoft Clarity
  try {
    if (typeof window.clarity === 'function') {
      window.clarity('event', eventName);
    }
  } catch {
    // Safe no-op
  }
}
