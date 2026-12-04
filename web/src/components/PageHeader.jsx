import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export default function PageHeader({ title, subtitle, back, actions, className, children }) {
  const navigate = useNavigate();
  return (
    <header className={cn('sticky top-0 z-20 flex items-center gap-3 border-b bg-background/85 px-4 py-3 backdrop-blur-xl md:px-6', className)}>
      {back && (
        <Button variant="ghost" size="icon" onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))} aria-label="Back">
          <ArrowLeft className="!size-5" />
        </Button>
      )}
      <div className="min-w-0 flex-1">
        {children || (
          <>
            <h1 className="truncate text-xl font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
          </>
        )}
      </div>
      {actions && <div className="flex items-center gap-1">{actions}</div>}
    </header>
  );
}
