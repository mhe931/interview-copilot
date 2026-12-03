import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWebPlatform } from '@/platform';
import { FakeWebSocket } from '@/test/fakeWebSocket';
import { fakeApi, json, renderWithApp } from '@/test/helpers';
import type { TranscriptAnswer } from '@/types/api';
import { LiveAssistant } from './LiveAssistant';

const saved: TranscriptAnswer[] = [
  {
    id: 'old',
    createdAt: '2026-12-03T08:00:00Z',
    question: 'Why did you choose this role?',
    questionType: 'Experience',
    version: 1,
    text: 'The role matches the work I want to deepen.',
    origin: 'Generated',
    sourceDocument: null,
  },
  {
    id: 'middle',
    createdAt: '2026-12-03T08:05:00Z',
    question: 'How did you handle conflict?',
    questionType: 'Behavioral',
    version: 1,
    text: 'I aligned on the outcome before comparing options.',
    origin: 'Prepared',
    sourceDocument: 'stories.txt',
  },
  {
    id: 'latest',
    createdAt: '2026-12-03T08:10:00Z',
    question: 'How would you reduce latency?',
    questionType: 'TechnicalKnowledge',
    version: 1,
    text: 'Measure the critical path, then remove the dominant cost.',
    origin: 'Generated',
    sourceDocument: null,
  },
];

async function connected() {
  const platform = createWebPlatform();
  await platform.setAuthTokens({ accessToken: 'token', refreshToken: 'refresh' });
  return platform;
}

describe('LiveAssistant answer history', () => {
  beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal('WebSocket', FakeWebSocket);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('hydrates persisted history, preserves scroll on streaming, and reconciles duplicate completion events', async () => {
    let persisted = [...saved];
    const { api } = fakeApi((url) => {
      if (url.endsWith('/transcript')) return json({ answers: persisted });
      return json({});
    });
    const { container } = renderWithApp(<LiveAssistant sessionId="s1" />, { api, platform: await connected() });
    await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThan(0));
    const socket = FakeWebSocket.last;
    act(() => socket.open());

    expect(await screen.findByText('How would you reduce latency?')).toBeInTheDocument();
    const history = screen.getByRole('list', { name: 'Previous questions' });
    const initialItems = within(history).getAllByRole('listitem');
    expect(initialItems).toHaveLength(2);
    expect(initialItems[0]).toHaveTextContent('How did you handle conflict?');
    expect(initialItems[1]).toHaveTextContent('Why did you choose this role?');

    act(() => socket.emit({ id: 1, type: 'question.detected', data: { segmentId: 'next', text: 'What would you improve next?' } }));
    const scroller = container.querySelector('[data-answer-history-scroll]') as HTMLElement;
    scroller.scrollTop = 37;
    act(() => socket.emit({ id: 2, type: 'answer.delta', data: { segmentId: 'next', token: 'I would ', version: 1, questionType: 'Experience' } }));
    expect(scroller.scrollTop).toBe(37);
    act(() => socket.emit({ id: 3, type: 'answer.delta', data: { segmentId: 'next', token: 'add a load test.', version: 1, questionType: 'Experience' } }));
    expect(screen.getByText('I would add a load test.')).toBeInTheDocument();
    expect(scroller.scrollTop).toBe(37);

    persisted = [...persisted, {
      id: 'next',
      createdAt: '2026-12-03T08:15:00Z',
      question: 'What would you improve next?',
      questionType: 'Experience',
      version: 1,
      text: 'I would add a load test.',
      origin: 'Generated',
      sourceDocument: null,
    }];
    act(() => socket.emit({ id: 4, type: 'answer.done', data: { segmentId: 'next', answerId: 'next', version: 1 } }));
    act(() => socket.emit({ id: 5, type: 'answer.done', data: { segmentId: 'next', answerId: 'next', version: 1 } }));

    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Previous questions' })).getAllByRole('listitem')).toHaveLength(3));
    expect(within(screen.getByRole('list', { name: 'Previous questions' })).getAllByRole('listitem')[0]).toHaveTextContent('How would you reduce latency?');
    expect(screen.getAllByText('What would you improve next?')).toHaveLength(1);
    expect(scroller.scrollTop).toBe(37);
  });

  it('does not carry a prior session history into a different session', async () => {
    const { api } = fakeApi((url) => json({
      answers: url.includes('/s1/') ? saved : [],
    }));
    const view = renderWithApp(<LiveAssistant sessionId="s1" />, { api, platform: await connected() });
    expect(await screen.findByText('How would you reduce latency?')).toBeInTheDocument();

    view.unmount();
    renderWithApp(<LiveAssistant sessionId="s2" />, { api, platform: await connected() });

    await waitFor(() => expect(screen.queryByRole('list', { name: 'Previous questions' })).not.toBeInTheDocument());
    expect(screen.queryByText('Why did you choose this role?')).not.toBeInTheDocument();
  });

  it('keeps the main and overlay assistants synchronized without duplicate history rows', async () => {
    const { api } = fakeApi((url) => (
      url.endsWith('/transcript') ? json({ answers: saved }) : json({})
    ));
    renderWithApp(
      <>
        <div data-testid="main-window"><LiveAssistant sessionId="s1" /></div>
        <div data-testid="overlay-window"><LiveAssistant sessionId="s1" compact /></div>
      </>,
      { api, platform: await connected() },
    );
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2));
    const sockets = FakeWebSocket.instances;
    sockets.forEach((socket) => act(() => socket.open()));

    await waitFor(() => expect(screen.getAllByText('How would you reduce latency?')).toHaveLength(2));
    sockets.forEach((socket) => {
      act(() => socket.emit({ id: 1, type: 'question.detected', data: { segmentId: 'shared', text: 'Shared question' } }));
      act(() => socket.emit({ id: 2, type: 'answer.delta', data: { segmentId: 'shared', token: 'Shared answer', version: 1, questionType: 'Experience' } }));
    });

    const main = screen.getByTestId('main-window');
    const overlay = screen.getByTestId('overlay-window');
    for (const window of [main, overlay]) {
      const items = within(window).getAllByRole('listitem');
      expect(items).toHaveLength(3);
      expect(items[0]).toHaveTextContent('How would you reduce latency?');
    }
    expect(within(main).getByText('Shared answer')).toBeInTheDocument();
    expect(within(overlay).getByText('Shared answer')).toBeInTheDocument();
  });
});
