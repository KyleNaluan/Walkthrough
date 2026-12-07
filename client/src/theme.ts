import {
  createTheme,
  Input,
  type CSSVariablesResolver,
  type MantineColorsTuple,
} from '@mantine/core';
import classes from './theme.module.css';

/**
 * The Walkthrough look: an official inspection record. Civic navy for the
 * chrome, one white panel per section on a grey page, solid grade placards,
 * and red kept for overdue and failing items. Public Sans for text and IBM
 * Plex Mono for record numbers and dates.
 */
const navy: MantineColorsTuple = [
  '#edf2f8',
  '#d8e1ec',
  '#adc1da',
  '#7f9fc7',
  '#5a83b7',
  '#426fad',
  '#3565a9',
  '#275494',
  '#1f4a85',
  '#163a6a',
];

/**
 * Mantine's red and green, rebuilt so shade 8 (the shade every filled and
 * outline button uses) is the app's red and green and shade 9, used on
 * hover, is a step darker. Red buttons then match overdue and failing
 * items, and green ones match a passed checklist answer.
 */
const red: MantineColorsTuple = [
  '#fdf3f2',
  '#fbe3e1',
  '#f5c2bd',
  '#ee9d95',
  '#e6766c',
  '#dc5246',
  '#d23b2f',
  '#cb3024',
  '#c4281c',
  '#a3201a',
];

const green: MantineColorsTuple = [
  '#eef7f1',
  '#d5ecdd',
  '#addbbe',
  '#80c79b',
  '#58b47c',
  '#3fa267',
  '#2f9058',
  '#25844e',
  '#1d7a45',
  '#15633a',
];

/**
 * Every design value in one place. Mantine reads some of them through the
 * theme below, and `cssVariablesResolver` publishes all of them as
 * `--wt-*` CSS variables (for example `--wt-color-grade-a` or
 * `--wt-radius-panel`) for the app's own CSS modules.
 */
export const tokens = {
  color: {
    /** The grey page every panel sits on. */
    page: '#f1f3f5',
    panel: '#ffffff',
    /** A summary strip inside a panel. */
    panelSoft: '#fafbfc',
    /** Panel borders and the hairlines between rows. */
    line: '#e3e6ea',
    /** Input, button and tab borders. */
    control: '#ced4da',
    ink: '#1a1d21',
    dim: '#5b6470',
    faint: '#6f7780',
    /** The top bar and the wordmark. */
    brand: navy[9],
    /** Primary buttons, links and the active tab. */
    primary: navy[8],
    primaryTint: navy[0],
    /** Overdue and failing only. */
    red: red[8],
    redTint: red[0],
    green: green[8],
    greenTint: green[0],
    gradeA: '#1d7a45',
    gradeB: '#2266b0',
    gradeC: '#bd580b',
    gradeF: '#c4281c',
    /** The dash drawn on a store that has no grade yet. */
    gradeNone: '#868e96',
    severityHighBg: '#fbe3e1',
    severityHighFg: '#a3201a',
    severityMediumBg: '#fcebd7',
    severityMediumFg: '#8a4207',
    severityLowBg: '#eceef1',
    severityLowFg: '#4a525c',
  },
  radius: {label: '2px', control: '4px', panel: '6px'},
  shadow: {panel: '0 1px 2px rgba(16, 24, 40, 0.04)'},
  fontSize: {
    h1: '1.5rem',
    h1Phone: '1.375rem',
    panelTitle: '1rem',
    body: '0.9375rem',
    small: '0.875rem',
    meta: '0.8125rem',
    tiny: '0.6875rem',
  },
} as const;

export const theme = createTheme({
  colors: {navy, red, green},
  primaryColor: 'navy',
  primaryShade: {light: 8, dark: 6},
  black: tokens.color.ink,
  defaultRadius: 'sm',
  radius: {
    xs: tokens.radius.label,
    sm: tokens.radius.control,
    md: tokens.radius.panel,
    lg: tokens.radius.panel,
    xl: tokens.radius.panel,
  },
  fontFamily: "'Public Sans Variable', system-ui, sans-serif",
  fontFamilyMonospace: "'IBM Plex Mono', ui-monospace, monospace",
  fontSizes: {
    xs: '0.75rem',
    sm: tokens.fontSize.meta,
    md: tokens.fontSize.body,
    lg: '1.0625rem',
    xl: '1.25rem',
  },
  lineHeights: {md: '1.5'},
  headings: {
    fontFamily: "'Public Sans Variable', system-ui, sans-serif",
    fontWeight: '700',
  },
  // Inputs and buttons are size "md" (42px tall) so they are easy to tap.
  components: {
    Input: Input.extend({classNames: {input: classes.input}}),
    Button: {defaultProps: {size: 'md'}},
    TextInput: {defaultProps: {size: 'md'}},
    Textarea: {defaultProps: {size: 'md'}},
    Select: {defaultProps: {size: 'md'}},
    FileInput: {defaultProps: {size: 'md'}},
    DateInput: {defaultProps: {size: 'md'}},
    NativeSelect: {defaultProps: {size: 'md'}},
    RadioGroup: {defaultProps: {size: 'md'}},
    // Phone tap targets are at least 42px tall too (story 21, AC 21.2).
    PasswordInput: {
      defaultProps: {size: 'md', rightSectionWidth: 42},
      // The show/hide button's size comes from Mantine's CSS, not `size`.
      styles: {
        visibilityToggle: {
          width: 42,
          height: 42,
          minWidth: 42,
          minHeight: 42,
        },
      },
    },
    SegmentedControl: {
      styles: {
        label: {
          minHeight: 42,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        },
      },
    },
    // A radio's label is its tap target, so the label row is 42px tall.
    Radio: {
      defaultProps: {size: 'md'},
      styles: {
        body: {alignItems: 'center'},
        label: {minHeight: 42, display: 'flex', alignItems: 'center'},
      },
    },
  },
});

/** `gradeA` becomes `grade-a`, `severityHighBg` becomes `severity-high-bg`. */
function kebabCase(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/** Every token as a `--wt-<group>-<name>` variable on `:root`. */
const tokenVariables: Record<string, string> = Object.fromEntries(
  Object.entries(tokens).flatMap(([group, values]) =>
    Object.entries(values).map(([name, value]) => [
      `--wt-${kebabCase(group)}-${kebabCase(name)}`,
      value,
    ]),
  ),
);

/**
 * Publishes the tokens, and points Mantine's page, border, dimmed and error
 * colours at them so every page picks up the grey page and a field's error
 * is the app's red. Text is ink through `black`.
 */
export const cssVariablesResolver: CSSVariablesResolver = () => ({
  variables: tokenVariables,
  light: {
    '--mantine-color-body': tokens.color.page,
    '--mantine-color-default-border': tokens.color.control,
    '--mantine-color-dimmed': tokens.color.dim,
    '--mantine-color-error': tokens.color.red,
  },
  dark: {},
});
