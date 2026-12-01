'use client';

interface BuyFreeInputProps {
  buyValue: string;
  freeValue: string;
  onBuyChange: (value: string) => void;
  onFreeChange: (value: string) => void;
  buyLabel?: string;
  freeLabel?: string;
  buyError?: string;
  freeError?: string;
  max?: number;
  className?: string;
}

const inputClass = (error?: string) =>
  [
    'w-full min-w-0 rounded-input bg-card',
    'border',
    'text-foreground placeholder:text-muted-foreground',
    'transition-all duration-fast',
    'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0',
    error
      ? 'border-destructive focus:ring-destructive'
      : 'border-border',
    'pl-3 pr-2 py-3 text-base',
  ].join(' ');

export function BuyFreeInput({
  buyValue,
  freeValue,
  onBuyChange,
  onFreeChange,
  buyLabel = 'Buy',
  freeLabel = 'Free',
  buyError,
  freeError,
  max,
  className = '',
}: BuyFreeInputProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-stretch gap-2">
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <label className="text-sm font-medium text-foreground">{buyLabel}</label>
          <input
            type="number"
            min="0"
            max={max}
            placeholder="0"
            value={buyValue}
            onChange={(e) => onBuyChange(e.target.value)}
            aria-label={buyLabel}
            className={inputClass(buyError)}
          />
          {buyError && <p className="text-xs text-destructive">{buyError}</p>}
        </div>
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <label className="text-sm font-medium text-foreground">{freeLabel}</label>
          <input
            type="number"
            min="0"
            max={max}
            placeholder="0"
            value={freeValue}
            onChange={(e) => onFreeChange(e.target.value)}
            aria-label={freeLabel}
            className={inputClass(freeError)}
          />
          {freeError && <p className="text-xs text-destructive">{freeError}</p>}
        </div>
      </div>
    </div>
  );
}