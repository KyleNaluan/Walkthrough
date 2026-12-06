import '@testing-library/jest-dom/vitest';
import {configure} from '@testing-library/react';
import {afterEach, vi} from 'vitest';

// findBy and waitFor wait this long for a page to load before failing. The
// default second is too short for a whole page on a busy machine.
configure({asyncUtilTimeout: 5000});

// Browser APIs Mantine uses that jsdom does not provide.
window.matchMedia = (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList;
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.HTMLElement.prototype.scrollIntoView = () => {};
// Textarea autosize listens for web fonts loading.
Object.defineProperty(document, 'fonts', {
  configurable: true,
  value: {addEventListener: () => {}, removeEventListener: () => {}},
});

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
