import { BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export function VerifiedBadge({ className }) {
  return <BadgeCheck className={cn('inline h-5 w-5 shrink-0 fill-sky-500 text-white', className)} aria-label="Verified" />;
}
