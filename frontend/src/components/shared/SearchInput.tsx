import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className = '',
}: SearchInputProps) {
  const t = useTranslations('common');
  return (
    <div className={`relative flex-1 max-w-sm ${className}`}>
      <Search
        size={16}
        className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground"
      />
      <input
        type="search"
        placeholder={placeholder ?? t('searchPlaceholder')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full pl-9 pr-4 py-2 rounded-input bg-card border border-border focus:outline-none focus:ring-2 focus:ring-ring text-sm text-foreground"
      />
    </div>
  );
}
