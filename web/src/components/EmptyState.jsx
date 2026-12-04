import { cn } from '@/lib/utils';

export default function EmptyState({ icon: Icon, title, text, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-16 text-center', className)}>
      {Icon && (
        <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-brand-soft">
          <Icon className="h-9 w-9 text-primary" strokeWidth={1.75} />
        </div>
      )}
      <h3 className="text-lg font-bold">{title}</h3>
      {text && <p className="mt-1.5 max-w-xs text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
