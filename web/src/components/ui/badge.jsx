import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors [&_svg]:size-3', {
  variants: {
    variant: {
      default: 'border-transparent bg-primary text-primary-foreground',
      secondary: 'border-transparent bg-secondary text-secondary-foreground',
      soft: 'border-transparent bg-accent text-accent-foreground',
      success: 'border-transparent bg-emerald-50 text-emerald-700',
      warning: 'border-transparent bg-amber-50 text-amber-700',
      info: 'border-transparent bg-sky-50 text-sky-700',
      gold: 'border-transparent bg-goldgrad text-white',
      destructive: 'border-transparent bg-red-50 text-red-700',
      outline: 'text-foreground',
      glass: 'border-white/20 bg-white/20 text-white backdrop-blur-md',
    },
  },
  defaultVariants: { variant: 'default' },
});

function Badge({ className, variant, ...props }) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
