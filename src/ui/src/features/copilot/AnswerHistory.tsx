import { ChevronDown } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { QUESTION_TYPE_LABELS, type TranscriptAnswer } from '@/types/api';

export function AnswerHistory({
  history,
  compact = false,
}: {
  history: TranscriptAnswer[];
  compact?: boolean;
}) {
  const headingId = useId();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const answers = useMemo(
    () => [...history].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [history],
  );

  if (answers.length === 0) return null;

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className={compact ? 'flex max-h-[45%] min-h-0 shrink-0 flex-col gap-2' : 'grid min-h-0 gap-2'}>
      <h3 id={headingId} className="shrink-0 text-sm font-semibold text-muted-foreground">
        Previous questions
      </h3>
      <div
        data-answer-history-scroll
        className={compact
          ? 'min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-gutter:stable] overscroll-contain'
          : 'max-h-72 min-h-0 overflow-y-auto pr-1 [scrollbar-gutter:stable] overscroll-contain'}
      >
        <ul aria-label="Previous questions" className="grid gap-2">
          {answers.map((answer) => {
            const open = expanded.has(answer.id);
            const answerId = `${headingId}-answer-${answer.id}`;
            return (
              <li key={answer.id} className="min-w-0 rounded-md border border-border bg-muted/40">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={answerId}
                  className="flex min-h-10 w-full items-start gap-2 rounded-md px-3 py-2 text-left text-sm font-medium break-words hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  onClick={() => toggle(answer.id)}
                >
                  <ChevronDown
                    aria-hidden="true"
                    className={`mt-0.5 size-4 shrink-0 transition-transform ${open ? '' : '-rotate-90'}`}
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{answer.question}</span>
                </button>
                <div id={answerId} hidden={!open} className="grid gap-2 border-t border-border px-3 py-3">
                  <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{QUESTION_TYPE_LABELS[answer.questionType]} · v{answer.version}</span>
                    <span>{answer.origin}{answer.sourceDocument ? ` · ${answer.sourceDocument}` : ''}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed break-words [overflow-wrap:anywhere]">
                    {answer.text}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
