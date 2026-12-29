import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAiStudioPreviewHostname,
  resolveRootPreviewMode,
  shouldRenderLandingAtRoot,
  shouldUseUnlockedStudioPreview,
} from './previewHost';

test('isAiStudioPreviewHostname only allows localhost and AI Studio run.app preview hosts', () => {
  assert.equal(isAiStudioPreviewHostname('localhost'), true);
  assert.equal(isAiStudioPreviewHostname('127.0.0.1'), true);
  assert.equal(
    isAiStudioPreviewHostname('ais-dev-5e5kqo47ohhr6zzoys7u7q-186289028462.asia-southeast1.run.app'),
    true
  );
  assert.equal(
    isAiStudioPreviewHostname('ais-pre-5e5kqo47ohhr6zzoys7u7q-186289028462.asia-southeast1.run.app'),
    true
  );

  assert.equal(isAiStudioPreviewHostname('voice.nein.vn'), false);
  assert.equal(isAiStudioPreviewHostname('nein.vn'), false);
  assert.equal(isAiStudioPreviewHostname('voice-nein.vercel.app'), false);
  assert.equal(isAiStudioPreviewHostname('run.app'), false);
  assert.equal(isAiStudioPreviewHostname('evil-run.app'), false);
  assert.equal(isAiStudioPreviewHostname(''), false);
});

test('production hosts always render studio at root and never unlock preview studio', () => {
  assert.equal(resolveRootPreviewMode('voice.nein.vn', ''), 'studio');
  assert.equal(resolveRootPreviewMode('voice.nein.vn', '?view=seo'), 'studio');
  assert.equal(resolveRootPreviewMode('voice.nein.vn', '?view=ldp'), 'studio');
  assert.equal(resolveRootPreviewMode('voice.nein.vn', '?view=landing'), 'studio');
  assert.equal(resolveRootPreviewMode('voice.nein.vn', '?view=upload'), 'studio');
  assert.equal(resolveRootPreviewMode('voice-nein.vercel.app', '?view=ldp'), 'studio');
  assert.equal(shouldRenderLandingAtRoot('voice.nein.vn', ''), false);
  assert.equal(shouldRenderLandingAtRoot('voice.nein.vn', '?view=ldp'), false);
  assert.equal(shouldUseUnlockedStudioPreview('voice.nein.vn', '?preview=1', true), false);
  assert.equal(shouldUseUnlockedStudioPreview('voice-nein.vercel.app', '?preview=1', true), false);
});

test('preview hosts default to studio preview and support ?view=ldp, ?view=landing, ?view=upload, and ?view=seo', () => {
  assert.equal(resolveRootPreviewMode('localhost', ''), 'studio');
  assert.equal(resolveRootPreviewMode('127.0.0.1', ''), 'studio');
  assert.equal(resolveRootPreviewMode('localhost', '?view=studio'), 'studio');
  assert.equal(resolveRootPreviewMode('localhost', '?view=ldp'), 'landing');
  assert.equal(resolveRootPreviewMode('localhost', '?view=landing'), 'landing');
  assert.equal(resolveRootPreviewMode('localhost', '?view=upload'), 'upload');
  assert.equal(resolveRootPreviewMode('localhost', '?view=seo'), 'seo');
  assert.equal(shouldRenderLandingAtRoot('localhost', ''), false);
  assert.equal(shouldRenderLandingAtRoot('localhost', '?view=ldp'), true);
  assert.equal(shouldRenderLandingAtRoot('localhost', '?view=landing'), true);
  assert.equal(shouldUseUnlockedStudioPreview('localhost', '', true), true);
  assert.equal(shouldUseUnlockedStudioPreview('localhost', '?preview=1', false), true);
  assert.equal(shouldUseUnlockedStudioPreview('localhost', '', false), false);
});
