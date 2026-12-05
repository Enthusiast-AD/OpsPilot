import { cn } from '@/lib/utils';

interface BrandMarkProps {
  compact?: boolean;
  subtitle?: string;
  className?: string;
}

export function BrandMark({ compact = false, subtitle, className }: BrandMarkProps) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary">
        <span className="size-3.5 rotate-45 rounded-[3px] bg-primary" />
      </div>
      {!compact ? (
        <div className="flex flex-col">
          <span className="font-heading text-base font-bold tracking-tight text-foreground">
            OpsPilot
          </span>
          {subtitle ? (
            <span className="text-xs text-muted-foreground">{subtitle}</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
