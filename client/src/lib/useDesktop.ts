import {useMediaQuery} from '@mantine/hooks';

/** The width where the sidebar and the stores table replace the phone layout. */
export const DESKTOP_QUERY = '(min-width: 62em)';

/**
 * Whether the screen is desktop wide. It reads the width on the first
 * render, so a desktop does not flash the phone layout first.
 */
export function useDesktop(): boolean {
  return useMediaQuery(DESKTOP_QUERY, false, {getInitialValueInEffect: false});
}
