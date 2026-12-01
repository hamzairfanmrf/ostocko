'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { StepNumber } from './StepNumber';

export interface StepperStep {
  key: string;
  label: string;
  /** Optional node rendered inside the circle in place of the step number. */
  icon?: ReactNode;
}

interface StepperProps {
  steps: StepperStep[];
  current: number;
  /**
   * When provided, steps render as buttons and this handler fires on click.
   * When omitted, steps render as static markers (not interactive).
   */
  onStepClick?: (index: number) => void;
  /** Return false to disable navigation to a step. Only used when onStepClick is set. */
  canGoTo?: (index: number) => boolean;
  className?: string;
}

/**
 * Consistent, responsive step indicator.
 *
 * Each step is a numbered circle with its label below it, so the label is never
 * lost on small screens. When the steps overflow the available width, the strip
 * scrolls horizontally and automatically centers the active step on step change.
 */
export function Stepper({ steps, current, onStepClick, canGoTo, className }: StepperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const didMount = useRef(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const scrollToCenter = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth') => {
      const container = containerRef.current;
      const el = stepRefs.current[index];
      if (!container || !el) return;
      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const target =
        container.scrollLeft +
        (elRect.left - containerRect.left) -
        (container.clientWidth - el.clientWidth) / 2;
      container.scrollTo({ left: Math.max(0, target), behavior });
    },
    [],
  );

  useEffect(() => {
    scrollToCenter(current, didMount.current ? 'smooth' : 'auto');
    didMount.current = true;
  }, [current, scrollToCenter]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const update = () => {
      setCanScrollLeft(container.scrollLeft > 4);
      setCanScrollRight(container.scrollLeft < container.scrollWidth - container.clientWidth - 4);
    };
    update();
    container.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      container.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div className={cn('relative border-b border-border', className)}>
      <div ref={containerRef} className="overflow-x-auto scrollbar-hide">
        <div className="flex w-max items-start py-4 pl-[calc(50%_-_1rem)] pr-4 sm:mx-auto sm:px-6">
          {steps.map((step, i) => {
            const label = (
              <span
                title={step.label}
                className={`mt-1.5 max-w-[8rem] truncate text-center text-xs font-medium sm:mt-0 sm:max-w-none ${
                  i === current
                    ? 'text-foreground'
                    : i < current
                      ? 'text-primary'
                      : 'text-muted-foreground'
                }`}
              >
                {step.label}
              </span>
            );

            const circle = (
              <StepNumber
                step={i}
                current={current}
                icon={step.icon}
                className="h-8 w-8 text-sm sm:h-10 sm:w-10 sm:text-base"
              />
            );

            return (
              <Fragment key={step.key}>
                <div
                  ref={(el) => {
                    stepRefs.current[i] = el;
                  }}
                  className="flex flex-none"
                >
                  {onStepClick ? (
                    <button
                      type="button"
                      aria-current={i === current ? 'step' : undefined}
                      disabled={canGoTo ? !canGoTo(i) : false}
                      onClick={() => onStepClick(i)}
                      className="flex flex-col items-center sm:flex-row sm:items-center sm:gap-2.5"
                    >
                      {circle}
                      {label}
                    </button>
                  ) : (
                    <div className="flex flex-col items-center sm:flex-row sm:items-center sm:gap-2.5">
                      {circle}
                      {label}
                    </div>
                  )}
                </div>
                {i < steps.length - 1 && (
                  <div className="mx-1 flex h-8 w-4 flex-none items-center sm:mx-2 sm:h-10 sm:w-10">
                    <div
                      className={`h-px w-full ${
                        i < current ? 'bg-primary' : 'bg-border'
                      }`}
                    />
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>

      {canScrollLeft && (
        <div className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-card to-transparent sm:w-6" />
      )}
      {canScrollRight && (
        <div className="pointer-events-none absolute inset-y-0 right-0 w-4 bg-gradient-to-l from-card to-transparent sm:w-6" />
      )}
    </div>
  );
}