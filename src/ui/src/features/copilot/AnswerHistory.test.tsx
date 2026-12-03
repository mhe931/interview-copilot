import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { TranscriptAnswer } from '@/types/api';
import { AnswerHistory } from './AnswerHistory';

const history: TranscriptAnswer[] = [
  {
    id: 'older',
    createdAt: '2026-12-03T09:00:00Z',
    question: 'What did you learn?',
    questionType: 'Behavioral',
    version: 1,
    text: 'I learned to narrow the problem first.',
    origin: 'Generated',
    sourceDocument: null,
  },
  {
    id: 'newer',
    createdAt: '2026-12-03T09:05:00Z',
    question: 'How would you scale the service?',
    questionType: 'SystemDesign',
    version: 2,
    text: 'Start with the bottleneck and verify it under load.',
    origin: 'Prepared',
    sourceDocument: 'architecture.txt',
  },
];

describe('AnswerHistory', () => {
  it('orders questions newest first and keeps each answer paired and collapsed', () => {
    render(<AnswerHistory history={history} />);

    const list = screen.getByRole('list', { name: 'Previous questions' });
    const items = within(list).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('How would you scale the service?');
    expect(items[1]).toHaveTextContent('What did you learn?');
    expect(screen.queryByText(history[1]!.text)).not.toBeVisible();
    expect(screen.queryByText(history[0]!.text)).not.toBeVisible();
  });

  it('expands and collapses one answer by pointer and keyboard', async () => {
    const user = userEvent.setup();
    render(<AnswerHistory history={history} />);
    const newer = screen.getByRole('button', { name: 'How would you scale the service?' });

    await user.click(newer);
    expect(newer).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(history[1]!.text)).toBeVisible();
    expect(screen.getByText('Prepared · architecture.txt')).toBeVisible();

    newer.focus();
    await user.keyboard('{Enter}');
    expect(newer).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(history[1]!.text)).not.toBeVisible();

    await user.keyboard(' ');
    expect(newer).toHaveAttribute('aria-expanded', 'true');
  });

  it('renders a bounded, wrapping history scroller', () => {
    const { container } = render(<AnswerHistory history={history} compact />);
    const scroller = container.querySelector('[data-answer-history-scroll]');

    expect(scroller).toHaveClass('overflow-y-auto');
    expect(scroller).toHaveClass('min-h-0');
    expect(scroller).toHaveClass('[scrollbar-gutter:stable]');
    expect(screen.getAllByRole('button')[0]).toHaveClass('break-words');
  });
});
