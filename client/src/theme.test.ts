import {DEFAULT_THEME, mergeMantineTheme} from '@mantine/core';
import {describe, expect, it} from 'vitest';
import {cssVariablesResolver, theme, tokens} from './theme';

// jsdom does no layout, so these check the theme settings that make every
// control at least 42px tall on a phone (story 21, AC 21.2). The real sizes
// are measured in Chrome at 375 x 812 as a manual test.
const components = theme.components as Record<
  string,
  {defaultProps?: Record<string, unknown>; styles?: Record<string, unknown>}
>;

describe('theme tap targets (AC 21.2)', () => {
  it.each([
    'Button',
    'TextInput',
    'PasswordInput',
    'Textarea',
    'Select',
    'NativeSelect',
    'FileInput',
    'DateInput',
    'RadioGroup',
    'Radio',
  ])('makes %s size "md" (42px) by default', (name) => {
    expect(components[name]?.defaultProps?.size).toBe('md');
  });

  it('makes the password show/hide button 42px square', () => {
    expect(components.PasswordInput.styles?.visibilityToggle).toMatchObject({
      minWidth: 42,
      minHeight: 42,
    });
    expect(components.PasswordInput.defaultProps?.rightSectionWidth).toBe(42);
  });

  it('makes each Pass / Fail / N/A choice 42px tall', () => {
    expect(components.SegmentedControl.styles?.label).toMatchObject({
      minHeight: 42,
    });
  });

  it("makes a radio's label row 42px tall", () => {
    expect(components.Radio.styles?.label).toMatchObject({minHeight: 42});
  });
});

const resolved = cssVariablesResolver(mergeMantineTheme(DEFAULT_THEME, theme));
const variables: Record<string, string> = resolved.variables;

/** WCAG 2 contrast ratio between two `#rrggbb` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('theme tokens', () => {
  it.each([
    ['--wt-color-page', '#f1f3f5'],
    ['--wt-color-ink', '#1a1d21'],
    ['--wt-color-line', '#e3e6ea'],
    ['--wt-color-grade-a', tokens.color.gradeA],
    ['--wt-color-grade-f', tokens.color.gradeF],
    ['--wt-color-grade-none', tokens.color.gradeNone],
    ['--wt-color-severity-high-bg', tokens.color.severityHighBg],
    ['--wt-color-severity-low-fg', tokens.color.severityLowFg],
    ['--wt-radius-panel', '6px'],
    ['--wt-shadow-panel', tokens.shadow.panel],
    ['--wt-font-size-body', '0.9375rem'],
  ])('publishes %s as a CSS variable', (name, value) => {
    expect(variables[name]).toBe(value);
  });

  it('publishes every token, and nothing else, as a --wt- variable', () => {
    const count = Object.values(tokens).reduce(
      (sum, group) => sum + Object.keys(group).length,
      0,
    );
    expect(Object.keys(variables)).toHaveLength(count);
    for (const name of Object.keys(variables)) {
      expect(name).toMatch(/^--wt-[a-z]+(-[a-z0-9]+)+$/);
    }
  });

  it('puts the grey page, control borders, dim text and error red into Mantine', () => {
    expect(resolved.light).toMatchObject({
      '--mantine-color-body': tokens.color.page,
      '--mantine-color-default-border': tokens.color.control,
      '--mantine-color-dimmed': tokens.color.dim,
      '--mantine-color-error': tokens.color.red,
    });
    expect(theme.black).toBe(tokens.color.ink);
  });

  it('fills red and green buttons with the token red and green', () => {
    const shade = (theme.primaryShade as {light: number}).light;
    expect(theme.colors?.red?.[shade]).toBe(tokens.color.red);
    expect(theme.colors?.green?.[shade]).toBe(tokens.color.green);
  });

  it('uses the token radii and type sizes for Mantine sizes', () => {
    expect(theme.radius).toMatchObject({
      xs: tokens.radius.label,
      sm: tokens.radius.control,
      md: tokens.radius.panel,
    });
    expect(theme.fontSizes).toMatchObject({
      sm: tokens.fontSize.meta,
      md: tokens.fontSize.body,
    });
  });
});

// WCAG AA asks for 4.5:1 for ordinary text.
describe('token contrast (WCAG AA, 4.5:1)', () => {
  it.each(['gradeA', 'gradeB', 'gradeC', 'gradeF'] as const)(
    'keeps a white letter readable on the %s placard',
    (grade) => {
      expect(contrast(tokens.color[grade], '#ffffff')).toBeGreaterThanOrEqual(
        4.5,
      );
    },
  );

  it.each(['High', 'Medium', 'Low'] as const)(
    'keeps the %s severity label readable',
    (level) => {
      const fg = tokens.color[`severity${level}Fg`];
      const bg = tokens.color[`severity${level}Bg`];
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(['ink', 'dim', 'faint', 'red', 'green', 'primary'] as const)(
    'keeps %s text readable on a white panel',
    (colour) => {
      expect(
        contrast(tokens.color[colour], tokens.color.panel),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(['red', 'green', 'primary'] as const)(
    'keeps a white label readable on a %s button',
    (colour) => {
      expect(contrast(tokens.color[colour], '#ffffff')).toBeGreaterThanOrEqual(
        4.5,
      );
    },
  );

  it.each(['ink', 'dim'] as const)(
    'keeps %s text readable on the grey page',
    (colour) => {
      expect(
        contrast(tokens.color[colour], tokens.color.page),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );
});
