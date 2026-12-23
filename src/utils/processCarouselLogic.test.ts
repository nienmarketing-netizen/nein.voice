import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveScrollCarouselIndex } from './processCarouselLogic';
import {
  formatSlideCounter,
  getNextSlideIndex,
  getPrevSlideIndex,
} from './comparisonCarouselLogic';

test('resolveScrollCarouselIndex returns 0 near left edge and last index near right edge', () => {
  const offsets = [0, 320, 640];

  assert.equal(
    resolveScrollCarouselIndex({
      scrollLeft: 0,
      clientWidth: 358,
      scrollWidth: 960,
      itemOffsets: offsets,
    }),
    0
  );

  assert.equal(
    resolveScrollCarouselIndex({
      scrollLeft: 8,
      clientWidth: 358,
      scrollWidth: 960,
      itemOffsets: offsets,
    }),
    0
  );

  assert.equal(
    resolveScrollCarouselIndex({
      scrollLeft: 598,
      clientWidth: 358,
      scrollWidth: 960,
      itemOffsets: offsets,
    }),
    2
  );
});

test('resolveScrollCarouselIndex picks nearest middle card during scroll', () => {
  const offsets = [0, 320, 640];

  assert.equal(
    resolveScrollCarouselIndex({
      scrollLeft: 310,
      clientWidth: 358,
      scrollWidth: 960,
      itemOffsets: offsets,
    }),
    1
  );

  assert.equal(
    resolveScrollCarouselIndex({
      scrollLeft: 180,
      clientWidth: 358,
      scrollWidth: 960,
      itemOffsets: offsets,
    }),
    1
  );
});

test('3-step carousel navigation wraps cleanly and formats counter', () => {
  assert.equal(formatSlideCounter(0, 3), '01 / 03');
  assert.equal(formatSlideCounter(1, 3), '02 / 03');
  assert.equal(formatSlideCounter(2, 3), '03 / 03');

  assert.equal(getNextSlideIndex(0, 3), 1);
  assert.equal(getNextSlideIndex(2, 3), 0);
  assert.equal(getPrevSlideIndex(0, 3), 2);
  assert.equal(getPrevSlideIndex(2, 3), 1);
});
