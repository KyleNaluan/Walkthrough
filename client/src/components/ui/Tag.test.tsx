import {screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {renderWithTheme} from '../../test/renderWithAuth';
import {Flag} from './Flag';
import {AnswerLabel, SeverityLabel, Tag} from './Tag';

describe('SeverityLabel', () => {
  it.each([
    ['low', 'Low'],
    ['medium', 'Medium'],
    ['high', 'High'],
  ] as const)('shows severity %s as "%s" in its colour', (severity, label) => {
    renderWithTheme(<SeverityLabel severity={severity} />);
    expect(screen.getByText(label)).toHaveAttribute('data-tone', severity);
  });
});

describe('AnswerLabel', () => {
  it.each([
    ['pass', 'Pass', 'pass'],
    ['fail', 'Fail', 'fail'],
    ['na', 'N/A', 'neutral'],
  ] as const)('shows answer %s as "%s"', (answer, label, tone) => {
    renderWithTheme(<AnswerLabel answer={answer} />);
    expect(screen.getByText(label)).toHaveAttribute('data-tone', tone);
  });

  it('shows "Not answered" for an item with no answer yet', () => {
    renderWithTheme(<AnswerLabel answer={null} />);
    expect(screen.getByText('Not answered')).toHaveAttribute(
      'data-tone',
      'neutral',
    );
  });
});

describe('Tag', () => {
  it('shows any text in the tone it is given', () => {
    renderWithTheme(<Tag tone="info">In progress</Tag>);
    expect(screen.getByText('In progress')).toHaveAttribute(
      'data-tone',
      'info',
    );
  });
});

describe('Flag', () => {
  it.each(['Overdue', 'Suspended'])('shows "%s"', (text) => {
    renderWithTheme(<Flag>{text}</Flag>);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
