import {render, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {SoloPage} from './SoloPage';

describe('SoloPage', () => {
  it('puts the wordmark, record line, title, sub line and content in the main panel', () => {
    render(
      <SoloPage
        record="Error 404"
        title="Page not found"
        sub="The link may be old or mistyped."
        foot="Accounts are issued by your agency."
      >
        <button type="button">Go</button>
      </SoloPage>,
    );
    const main = screen.getByRole('main');
    expect(within(main).getByText('Walkthrough')).toBeInTheDocument();
    expect(within(main).getByText('Error 404')).toBeInTheDocument();
    expect(
      within(main).getByRole('heading', {level: 1, name: 'Page not found'}),
    ).toBeInTheDocument();
    expect(
      within(main).getByText('The link may be old or mistyped.'),
    ).toBeInTheDocument();
    expect(within(main).getByRole('button', {name: 'Go'})).toBeInTheDocument();
    expect(
      within(main).getByText('Accounts are issued by your agency.'),
    ).toBeInTheDocument();
  });

  it('leaves out the record, sub and foot lines when not given', () => {
    const {container} = render(
      <SoloPage title="Log in">
        <p>Form</p>
      </SoloPage>,
    );
    expect(container.querySelectorAll('p')).toHaveLength(2);
    expect(screen.getByRole('heading', {name: 'Log in'})).toBeInTheDocument();
  });
});
