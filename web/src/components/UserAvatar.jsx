import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { avatarColor } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Round photo with initials fallback and an optional online dot / story ring. */
export default function UserAvatar({ src, name = '?', online, ring, seen, className, size = 'md' }) {
  const sizes = { xs: 'h-7 w-7 text-[10px]', sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-14 w-14 text-base', xl: 'h-20 w-20 text-xl', '2xl': 'h-28 w-28 text-3xl' };
  const avatar = (
    <Avatar className={cn(sizes[size], ring && 'border-2 border-background', className)}>
      {src && <AvatarImage src={src} alt={name} />}
      <AvatarFallback style={{ background: avatarColor(name), color: 'white' }}>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
  return (
    <div className="relative inline-flex shrink-0">
      {ring ? <div className={cn('rounded-full p-[2.5px]', seen ? 'bg-muted' : 'bg-brand')}>{avatar}</div> : avatar}
      {online && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-background bg-success" />}
    </div>
  );
}
