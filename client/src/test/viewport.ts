import {vi} from 'vitest';

/**
 * Makes the page as wide as a desktop for the rest of the test, so the
 * layout shows its sidebar. jsdom has no width, so the default is a phone;
 * the test setup restores this after each test.
 */
export function atDesktopWidth(): void {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('min-width'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}
