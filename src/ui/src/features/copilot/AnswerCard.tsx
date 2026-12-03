import { RefreshCw, Minimize2, Maximize2, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QUESTION_TYPE_LABELS, type AnswerModifier } from '@/types/api';
import type { AnswerState } from './useAnswerStream';

/** Shows the streaming answer with the Regenerate / Shorter / Longer buttons (FR-09, FR-10). */
export function AnswerCard({
  answer,
  canCancel,
  onCancel,
  onModify,
  compact = false,
}: {
  answer: AnswerState;
  canCancel: boolean;
  onCancel: () => void;
  onModify: (modifier: AnswerModifier) => void;
  compact?: boolean;
}) {
  if (answer.status === 'idle') {
    return <p className="text-sm text-muted-foreground">Suggested answers appear here when a question is asked.</p>;
  }

  const busy = answer.status === 'streaming';
  return (
    <article className="grid min-w-0 gap-3" aria-live="polite">
      <header className="grid min-w-0 gap-1">
        <p className="text-sm font-medium break-words [overflow-wrap:anywhere]">{answer.question}</p>
        {answer.questionType && (
          <span className="w-fit rounded-full bg-muted px-2 py-0.5 text-xs">
            {QUESTION_TYPE_LABELS[answer.questionType]} · v{answer.version}
          </span>
        )}
        {answer.origin && (
          <span className="text-xs text-muted-foreground">
            {answer.origin}{answer.sourceDocument ? ` · ${answer.sourceDocument}` : ''}
          </span>
        )}
      </header>
      <p className={`min-h-0 whitespace-pre-wrap break-words text-base leading-relaxed [overflow-wrap:anywhere] [scrollbar-gutter:stable] ${compact ? 'max-h-24 overflow-y-auto pr-1' : 'max-h-56 overflow-y-auto pr-1'}`}>
        {answer.text || (busy ? 'Thinking…' : '')}
      </p>
      {answer.error && (
        <p role="alert" className="text-sm text-destructive">
          {answer.error}
        </p>
      )}
      {answer.status === 'cancelled' && (
        <p role="status" className="text-sm text-muted-foreground">Answer stopped.</p>
      )}
      <div className="flex shrink-0 flex-wrap gap-2">
        {busy && canCancel && (
          <Button size="sm" variant="destructive" onClick={onCancel}>
            <Square className="size-3.5" /> Stop answer
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onModify('Regenerate')}>
          <RefreshCw className="size-3.5" /> Regenerate
        </Button>
        <Button size="sm" variant="outline" disabled={busy || !answer.text} onClick={() => onModify('Shorter')}>
          <Minimize2 className="size-3.5" /> Shorter
        </Button>
        <Button size="sm" variant="outline" disabled={busy || !answer.text} onClick={() => onModify('Longer')}>
          <Maximize2 className="size-3.5" /> Longer
        </Button>
      </div>
    </article>
  );
}
