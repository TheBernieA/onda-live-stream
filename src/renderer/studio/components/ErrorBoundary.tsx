import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from './Button';

/**
 * The last line of defence: if a part of the studio fails to draw, Onda shows what happened and
 * a way back instead of a blank window. Settings are saved as they change, so reloading loses
 * nothing but the moment.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('studio crashed', error.message, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="grid h-full place-items-center p-8">
        <div className="surface flex max-w-md flex-col items-center gap-3 rounded-(--radius-panel) p-8 text-center">
          <TriangleAlert size={26} className="text-warn" />
          <h1 className="text-[16px] font-semibold">Something in the studio stopped working</h1>
          <p className="text-[12.5px] leading-relaxed text-ink-3">
            Your scenes and settings are saved. Reload to carry on.
          </p>
          <code className="max-w-full truncate rounded-md bg-black/30 px-2 py-1 font-mono text-[11px] text-ink-3">
            {error.message}
          </code>
          <Button variant="primary" icon={RotateCcw} onClick={() => location.reload()}>
            Reload the studio
          </Button>
        </div>
      </div>
    );
  }
}
