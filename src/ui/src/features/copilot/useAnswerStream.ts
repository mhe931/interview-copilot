import { useCallback, useEffect, useRef, useState } from 'react';
import type { SessionEvent } from './useSessionEvents';
import { useApp } from '@/lib/app-context';
import type { AnswerModifier, AnswerOrigin, QuestionType, TranscriptAnswer } from '@/types/api';

export interface AnswerState {
  id: string | null;
  createdAt: string | null;
  question: string;
  text: string;
  questionType: QuestionType | null;
  version: number;
  origin: AnswerOrigin | null;
  sourceDocument: string | null;
  status: 'idle' | 'streaming' | 'done' | 'error' | 'cancelled';
  error: string | null;
}

const IDLE: AnswerState = { id: null, createdAt: null, question: '', text: '', questionType: null, version: 0, origin: null, sourceDocument: null, status: 'idle', error: null };

/** Streams answers for one session; a new question cancels the previous stream (atlas/copilot-pipeline.md). */
export function useAnswerStream(sessionId: string, fallbackProvider = 'ollama') {
  const { api, platform } = useApp();
  const [answer, setAnswer] = useState<AnswerState>(IDLE);
  const [history, setHistory] = useState<TranscriptAnswer[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [canCancel, setCanCancel] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const activeEvent = useRef<{ segmentId: string } | { requestId: string } | null>(null);
  const localRequests = useRef(new Set<string>());
  const answerStartedAt = useRef<number | null>(null);
  const firstDisplayedLogged = useRef(false);
  const generation = useRef(0);
  const answerRef = useRef(answer);
  answerRef.current = answer;

  const synchronizePersisted = useCallback(async (expectedGeneration: number, exposeLatest: boolean) => {
    try {
      const transcript = await api.getTranscript(sessionId);
      if (generation.current !== expectedGeneration) return;
      const answers = [...(transcript.answers ?? [])].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      setHistoryError(null);
      if (exposeLatest && answers.length > 0) {
        const latest = answers[answers.length - 1]!;
        setAnswer(fromPersisted(latest));
        setHistory(answers.slice(0, -1).reverse());
      } else {
        setHistory(answers.reverse());
      }
    } catch (err) {
      if (generation.current === expectedGeneration) {
        setHistoryError(err instanceof Error ? err.message : 'Could not load answer history.');
      }
    }
  }, [api, sessionId]);

  useEffect(() => {
    const requestIds = localRequests.current;
    generation.current += 1;
    const currentGeneration = generation.current;
    setAnswer(IDLE);
    setHistory([]);
    setHistoryError(null);
    setCanCancel(false);
    activeEvent.current = null;
    requestIds.clear();
    void synchronizePersisted(currentGeneration, true);
    return () => {
      generation.current += 1;
      controller.current?.abort();
      controller.current = null;
      activeEvent.current = null;
      requestIds.clear();
    };
  }, [sessionId, synchronizePersisted]);

  useEffect(() => {
    if (answer.text.length > 0 && answerStartedAt.current !== null && !firstDisplayedLogged.current) {
      firstDisplayedLogged.current = true;
      logAnswerTiming('first-displayed', answerStartedAt.current);
    }
  }, [answer.text]);

  const beginTiming = useCallback(() => {
    answerStartedAt.current = performance.now();
    firstDisplayedLogged.current = false;
  }, []);

  const effectiveProvider = useCallback(async () => {
    try {
      const prefs = await api.getPreferences();
      return prefs.llmProvider || prefs.defaultLlmProvider || fallbackProvider;
    } catch {
      return fallbackProvider;
    }
  }, [api, fallbackProvider]);

  const beginRuntime = useCallback((question: string) => {
    controller.current?.abort();
    const current = answerRef.current;
    if (current.id && current.status !== 'idle' && current.status !== 'streaming') {
      setHistory((existing) => prependUnique(existing, toPersistedAnswer(current)));
    }
    generation.current += 1;
    const currentGeneration = generation.current;
    beginTiming();
    setAnswer({ ...IDLE, question, status: 'streaming' });
    void synchronizePersisted(currentGeneration, false);
    return currentGeneration;
  }, [beginTiming, synchronizePersisted]);

  const ask = useCallback(
    async (question: string, modifier: AnswerModifier = 'None', previous?: AnswerState) => {
      const currentGeneration = beginRuntime(question);
      activeEvent.current = null;
      const abort = new AbortController();
      controller.current = abort;
      setCanCancel(true);
      const requestId = crypto.randomUUID();
      localRequests.current.add(requestId);
      setAnswer({ ...IDLE, question, status: 'streaming', version: previous?.version ?? 0 });

      // Manual answers of a session without a live key hand-off carry the key of the account's chat provider (#30).
      try {
        const llmApiKey = (await platform.getApiKey(await effectiveProvider())) ?? undefined;
        if (abort.signal.aborted) return;
        await api.ask(
          sessionId,
          {
            question,
            modifier,
            previousAnswer: previous?.text,
            previousVersion: previous?.version ?? 0,
            requestId,
            llmApiKey,
          },
          {
            onHeader: (header) => { if (!abort.signal.aborted) setAnswer((s) => ({ ...s, questionType: header.questionType, version: header.version, origin: header.origin ?? null, sourceDocument: header.sourceDocument ?? null })); },
            onToken: (token) => { if (!abort.signal.aborted) setAnswer((s) => ({ ...s, text: s.text + token })); },
            onError: (message) => { if (!abort.signal.aborted) setAnswer((s) => ({ ...s, status: 'error', error: message })); },
            onDone: () => {
              if (!abort.signal.aborted) {
                setCanCancel(false);
                if (answerStartedAt.current !== null) logAnswerTiming('display-complete', answerStartedAt.current);
                setAnswer((s) => ({ ...s, status: 'done' }));
                void synchronizePersisted(currentGeneration, true);
              }
            },
          },
          abort.signal,
        );
      } catch (err) {
        if (!abort.signal.aborted) {
          setCanCancel(false);
          setAnswer((s) => ({ ...s, status: 'error', error: err instanceof Error ? err.message : 'The answer failed.' }));
        }
      }
    },
    [api, platform, sessionId, effectiveProvider, beginRuntime, synchronizePersisted],
  );

  const cancel = useCallback(async () => {
    if (controller.current && !controller.current.signal.aborted) {
      controller.current.abort();
      controller.current = null;
      setCanCancel(false);
      setAnswer((s) => s.status === 'streaming' ? { ...s, status: 'cancelled' } : s);
      return;
    }

    const current = activeEvent.current;
    if (!current || !('segmentId' in current)) return;
    try {
      await api.cancelAutomaticAnswer(sessionId, current.segmentId);
    } catch (err) {
      if (activeEvent.current === current) {
        setAnswer((s) => ({
          ...s,
          error: err instanceof Error ? `Could not stop the answer: ${err.message}` : 'Could not stop the answer.',
        }));
      }
      return;
    }

    if (activeEvent.current === current) {
      activeEvent.current = null;
      setCanCancel(false);
      setAnswer((s) => s.status === 'streaming' ? { ...s, status: 'cancelled' } : s);
    }
  }, [api, sessionId]);

  /** Starts showing an automatic answer for a detected question (#22); a newer one replaces it. */
  const beginAuto = useCallback((question: string, segmentId: string) => {
    beginRuntime(question);
    activeEvent.current = { segmentId };
    setCanCancel(true);
  }, [beginRuntime]);

  const beginExternal = useCallback((question: string, requestId: string) => {
    if (localRequests.current.has(requestId)) return;
    beginRuntime(question);
    activeEvent.current = { requestId };
    setCanCancel(false);
  }, [beginRuntime]);

  /**
   * Applies `answer.delta` / `answer.done` / `error` events of the automatic answer. Ignored unless one is in
   * progress, so the events a manual answer also publishes don't double up with its own stream.
   */
  const applyEvent = useCallback((event: SessionEvent) => {
    const data = (event.data ?? {}) as { token?: string; version?: number; questionType?: QuestionType; origin?: AnswerOrigin; sourceDocument?: string | null; message?: string; segmentId?: string; requestId?: string; answerId?: string };
    if (data.requestId && localRequests.current.has(data.requestId)) return;
    const current = activeEvent.current;
    if (!current || ('segmentId' in current ? data.segmentId !== current.segmentId : data.requestId !== current.requestId)) {
      return;
    }
    switch (event.type) {
      case 'answer.delta':
        setAnswer((s) => ({
          ...s,
          text: s.text + (data.token ?? ''),
          version: data.version ?? s.version,
          questionType: data.questionType ?? s.questionType,
          origin: data.origin ?? s.origin,
          sourceDocument: data.sourceDocument ?? s.sourceDocument,
        }));
        break;
      case 'answer.done':
        activeEvent.current = null;
        setCanCancel(false);
        if (answerStartedAt.current !== null) logAnswerTiming('display-complete', answerStartedAt.current);
        setAnswer((s) => ({ ...s, id: data.answerId ?? s.id, status: 'done' }));
        void synchronizePersisted(generation.current, true);
        break;
      case 'answer.cancelled':
        activeEvent.current = null;
        setCanCancel(false);
        setAnswer((s) => s.status === 'streaming' ? { ...s, status: 'cancelled' } : s);
        break;
      case 'error':
        activeEvent.current = null;
        setCanCancel(false);
        setAnswer((s) => ({ ...s, status: 'error', error: data.message ?? 'The answer failed.' }));
        break;
    }
  }, [synchronizePersisted]);

  const reloadHistory = useCallback(() => {
    const currentGeneration = generation.current;
    const isStreaming = answerRef.current.status === 'streaming';
    void synchronizePersisted(currentGeneration, !isStreaming);
  }, [synchronizePersisted]);

  return { answer, history, historyError, reloadHistory, ask, cancel, canCancel, beginAuto, beginExternal, applyEvent };
}

function fromPersisted(answer: TranscriptAnswer): AnswerState {
  return {
    id: answer.id,
    createdAt: answer.createdAt,
    question: answer.question,
    text: answer.text,
    questionType: answer.questionType,
    version: answer.version,
    origin: answer.origin,
    sourceDocument: answer.sourceDocument,
    status: 'done',
    error: null,
  };
}

function toPersistedAnswer(answer: AnswerState): TranscriptAnswer {
  return {
    id: answer.id!,
    createdAt: answer.createdAt ?? new Date().toISOString(),
    question: answer.question,
    questionType: answer.questionType!,
    version: answer.version,
    text: answer.text,
    origin: answer.origin ?? 'Generated',
    sourceDocument: answer.sourceDocument,
  };
}

function prependUnique(history: TranscriptAnswer[], answer: TranscriptAnswer): TranscriptAnswer[] {
  return [answer, ...history.filter((item) => item.id !== answer.id)];
}

function logAnswerTiming(stage: 'first-displayed' | 'display-complete', startedAt: number) {
  console.debug('[answer-timing]', { stage, elapsedMs: Math.round(performance.now() - startedAt) });
}
