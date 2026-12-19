import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidyHref } from '../components/chat/tidyHref';

test("Isha's own link styles all become the site path", () => {
  assert.equal(tidyHref('prayana://monuments'), '/monuments');
  assert.equal(tidyHref('app:/monuments/search?name=Taj'), '/monuments/search?name=Taj');
  assert.equal(tidyHref('monuments/search?name=Taj%20Mahal'), '/monuments/search?name=Taj%20Mahal');
  assert.equal(tidyHref('travel-guides'), '/travel-guides');
});

test('real links are left alone', () => {
  assert.equal(tidyHref('/packages/goa'), '/packages/goa');
  assert.equal(tidyHref('https://www.prayanaai.com/bus'), 'https://www.prayanaai.com/bus');
  assert.equal(tidyHref('mailto:help@prayanaai.com'), 'mailto:help@prayanaai.com');
  assert.equal(tidyHref('tel:+911234'), 'tel:+911234');
});
