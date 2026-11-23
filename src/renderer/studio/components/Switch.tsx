import { cn } from '../lib/cn';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

export function Switch({ checked, onChange, label, disabled, size = 'md' }: SwitchProps) {
  const sm = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'no-drag relative inline-flex shrink-0 items-center rounded-full transition duration-200 disabled:opacity-40',
        sm ? 'h-4 w-7' : 'h-5 w-9',
        checked ? 'accent-gradient' : 'bg-white/10 hover:bg-white/15',
      )}
    >
      <span
        className={cn(
          'absolute rounded-full bg-white shadow transition-transform duration-200',
          sm ? 'top-0.5 left-0.5 size-3' : 'top-0.5 left-0.5 size-4',
          checked && (sm ? 'translate-x-3' : 'translate-x-4'),
        )}
      />
    </button>
  );
}
