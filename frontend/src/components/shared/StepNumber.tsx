import { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StepNumberProps {
  step: number;
  current: number;
  /** Optional node rendered inside the circle in place of the step number (e.g. a review icon). */
  icon?: ReactNode;
  /** Size/overrides applied on top of the default 40px circle (e.g. responsive sizing). */
  className?: string;
}

export function StepNumber({ step, current, icon, className }: StepNumberProps) {
  const isActive = step === current;
  const isCompleted = step < current;
  const base =
    'flex items-center justify-center w-10 h-10 rounded-full text-base font-bold transition-all shrink-0';

  if (isCompleted) {
    return (
      <div
        className={cn(
          base,
          'bg-primary text-primary-foreground',
          className,
        )}
      >
        <Check className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        base,
        isActive
          ? 'bg-primary text-primary-foreground ring-2 ring-primary/20 sm:ring-4'
          : 'bg-muted text-muted-foreground border-2 border-transparent',
        className,
      )}
    >
      {icon ?? step + 1}
    </div>
  );
}