import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { GENDER_LABEL, INTEREST_OPTIONS, INTERESTED_LABEL, LOOKING_FOR, PROMPTS } from '@/lib/format';
import { cn } from '@/lib/utils';

export const emptyProfile = { name: '', age: '', gender: '', interestedIn: 'everyone', city: '', bio: '', interests: [], photos: [], jobTitle: '', company: '', school: '', height: '', lookingFor: '', prompts: [] };

export const toForm = (p) => ({ ...emptyProfile, ...p, age: p?.age ?? '', height: p?.height ?? '', prompts: p?.prompts || [], interests: p?.interests || [], photos: p?.photos || [] });

export const toPayload = (f) => ({ ...f, age: Number(f.age), height: f.height ? Number(f.height) : null });

export function Field({ label, hint, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <Label>{label}</Label>}
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ChoiceChips({ options, value, onChange, multiple, max }) {
  const isOn = (k) => (multiple ? value.includes(k) : value === k);
  const toggle = (k) => {
    if (!multiple) return onChange(k);
    if (value.includes(k)) onChange(value.filter((x) => x !== k));
    else if (!max || value.length < max) onChange([...value, k]);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([k, label]) => (
        <button
          type="button"
          key={k}
          onClick={() => toggle(k)}
          className={cn('rounded-full border px-4 py-2 text-sm font-medium transition active:scale-95', isOn(k) ? 'border-primary bg-primary text-white shadow-glow' : 'bg-background hover:border-primary/50')}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function BasicsFields({ f, set }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[1fr_110px] gap-3">
        <Field label="First name">
          <Input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Your name" maxLength={60} />
        </Field>
        <Field label="Age">
          <Input type="number" min={18} max={100} value={f.age} onChange={(e) => set({ age: e.target.value })} placeholder="18+" />
        </Field>
      </div>
      <Field label="I am a">
        <ChoiceChips options={Object.entries(GENDER_LABEL).filter(([k]) => k !== 'everyone')} value={f.gender} onChange={(v) => set({ gender: v })} />
      </Field>
      <Field label="Show me">
        <ChoiceChips options={Object.entries(INTERESTED_LABEL)} value={f.interestedIn} onChange={(v) => set({ interestedIn: v })} />
      </Field>
      <Field label="City">
        <Input value={f.city} onChange={(e) => set({ city: e.target.value })} placeholder="e.g. Mumbai" maxLength={60} />
      </Field>
    </div>
  );
}

export function AboutFields({ f, set }) {
  return (
    <div className="space-y-5">
      <Field label="Looking for">
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(LOOKING_FOR).map(([k, v]) => (
            <button
              type="button"
              key={k}
              onClick={() => set({ lookingFor: k })}
              className={cn('rounded-2xl border p-3 text-left transition', f.lookingFor === k ? 'border-primary bg-accent ring-2 ring-primary/20' : 'hover:border-primary/40')}
            >
              <div className="text-2xl">{v.emoji}</div>
              <div className="mt-1 text-sm font-semibold">{v.label}</div>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Bio" hint={`${f.bio.length}/500`}>
        <Textarea value={f.bio} onChange={(e) => set({ bio: e.target.value })} placeholder="A few lines about you — what makes you, you?" maxLength={500} rows={4} />
      </Field>
      <Field label={`Interests (${f.interests.length}/12)`}>
        <ChoiceChips options={INTEREST_OPTIONS.map((x) => [x, x])} value={f.interests} onChange={(v) => set({ interests: v })} multiple max={12} />
      </Field>
    </div>
  );
}

export function WorkFields({ f, set }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Job title">
        <Input value={f.jobTitle} onChange={(e) => set({ jobTitle: e.target.value })} placeholder="Product designer" maxLength={60} />
      </Field>
      <Field label="Company">
        <Input value={f.company} onChange={(e) => set({ company: e.target.value })} placeholder="Where you work" maxLength={60} />
      </Field>
      <Field label="School">
        <Input value={f.school} onChange={(e) => set({ school: e.target.value })} placeholder="College or university" maxLength={80} />
      </Field>
      <Field label="Height (cm)">
        <Input type="number" min={120} max={230} value={f.height} onChange={(e) => set({ height: e.target.value })} placeholder="170" />
      </Field>
    </div>
  );
}

export function PromptFields({ f, set }) {
  const [adding, setAdding] = useState('');
  const used = new Set(f.prompts.map((p) => p.q));
  const update = (i, a) => set({ prompts: f.prompts.map((p, j) => (j === i ? { ...p, a } : p)) });
  return (
    <div className="space-y-3">
      {f.prompts.map((p, i) => (
        <div key={p.q} className="relative rounded-2xl border bg-secondary/40 p-4">
          <button type="button" className="absolute right-3 top-3 text-muted-foreground hover:text-foreground" onClick={() => set({ prompts: f.prompts.filter((_, j) => j !== i) })} aria-label="Remove prompt">
            <X className="h-4 w-4" />
          </button>
          <div className="mb-2 pr-6 text-sm font-semibold">{p.q}</div>
          <Textarea value={p.a} onChange={(e) => update(i, e.target.value)} placeholder="Your answer…" maxLength={200} rows={2} className="bg-background" />
        </div>
      ))}
      {f.prompts.length < 3 && (
        <Select
          value={adding}
          onValueChange={(q) => {
            set({ prompts: [...f.prompts, { q, a: '' }] });
            setAdding('');
          }}
        >
          <SelectTrigger className="border-dashed">
            <span className="flex items-center gap-2 text-muted-foreground">
              <Plus className="h-4 w-4" />
              <SelectValue placeholder={`Add a prompt (${f.prompts.length}/3)`} />
            </span>
          </SelectTrigger>
          <SelectContent>
            {PROMPTS.filter((q) => !used.has(q)).map((q) => (
              <SelectItem key={q} value={q}>
                {q}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
