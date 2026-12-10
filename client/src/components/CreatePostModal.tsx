import { Moon, Presentation, Send } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../lib/api';
import { SUGGESTED_TAGS } from '../lib/tags';
import type { Post, PostType } from '../lib/types';
import Modal from './Modal';
import TagInput from './TagInput';
import { Alert, FieldError, Spinner } from './ui';

interface Props {
  open: boolean;
  initialType: PostType;
  onClose: () => void;
  onCreated: (post: Post) => void;
}

interface Form {
  type: PostType;
  title: string;
  content: string;
  eventTime: string;
  location: string;
  maxSpots: string;
  sessionTitle: string;
  tags: string[];
}
type Errors = Partial<Record<keyof Form, string>>;

const empty = (type: PostType): Form => ({
  type,
  title: '',
  content: '',
  eventTime: '',
  location: '',
  maxSpots: '',
  sessionTitle: '',
  tags: [],
});

const TYPES = [
  {
    type: 'MEETUP' as const,
    icon: Moon,
    title: 'Evening Integration',
    description: 'Dinner, drinks, a city walk, board games…',
    active: 'border-amber-400 bg-amber-50 ring-4 ring-amber-100',
    iconColor: 'text-amber-600',
  },
  {
    type: 'DISCUSSION' as const,
    icon: Presentation,
    title: 'Session Discussion',
    description: 'Recap or debate a talk, workshop or topic',
    active: 'border-sky-400 bg-sky-50 ring-4 ring-sky-100',
    iconColor: 'text-sky-600',
  },
];

function validate(f: Form): Errors {
  const e: Errors = {};
  if (f.title.trim().length < 3) e.title = 'Title must be at least 3 characters';
  if (f.title.trim().length > 140) e.title = 'Title must be at most 140 characters';
  if (!f.content.trim()) e.content = 'Write a short description';
  if (f.type === 'MEETUP') {
    if (f.eventTime && Number.isNaN(new Date(f.eventTime).getTime())) e.eventTime = 'Enter a valid date and time';
    else if (f.eventTime && new Date(f.eventTime).getTime() < Date.now() - 60_000) e.eventTime = 'The meetup should be in the future';
    if (f.maxSpots) {
      const n = Number(f.maxSpots);
      if (!Number.isInteger(n) || n < 2 || n > 1000) e.maxSpots = 'Enter a whole number between 2 and 1000';
    }
  }
  return e;
}

export default function CreatePostModal({ open, initialType, onClose, onCreated }: Props) {
  const [form, setForm] = useState<Form>(() => empty(initialType));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(empty(initialType));
      setErrors({});
      setFormError(null);
    }
  }, [open, initialType]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = validate(form);
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    const isMeetup = form.type === 'MEETUP';
    setSubmitting(true);
    try {
      const { post } = await api.createPost({
        type: form.type,
        title: form.title.trim(),
        content: form.content.trim(),
        tags: form.tags,
        eventTime: isMeetup && form.eventTime ? new Date(form.eventTime).toISOString() : null,
        location: isMeetup ? form.location.trim() || null : null,
        maxSpots: isMeetup && form.maxSpots ? Number(form.maxSpots) : null,
        sessionTitle: !isMeetup ? form.sessionTitle.trim() || null : null,
      });
      onCreated(post);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        const fe: Errors = {};
        for (const [k, v] of Object.entries(err.fieldErrors)) if (v?.[0]) fe[k as keyof Form] = v[0];
        setErrors(fe);
      }
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const input = (key: keyof Form) => `input ${errors[key] ? 'input-error' : ''}`;
  const isMeetup = form.type === 'MEETUP';

  return (
    <Modal open={open} onClose={onClose} title="Create a community post" size="lg">
      <form onSubmit={onSubmit} noValidate className="space-y-5 p-5">
        {formError && <Alert>{formError}</Alert>}

        <div className="grid gap-3 sm:grid-cols-2">
          {TYPES.map((t) => (
            <button
              key={t.type}
              type="button"
              onClick={() => set('type', t.type)}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                form.type === t.type ? t.active : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
              aria-pressed={form.type === t.type}
            >
              <t.icon className={`mt-0.5 h-5 w-5 shrink-0 ${t.iconColor}`} />
              <span>
                <span className="block text-sm font-semibold text-slate-900">{t.title}</span>
                <span className="block text-xs text-slate-500">{t.description}</span>
              </span>
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="post-title" className="label">
            Title
          </label>
          <input
            id="post-title"
            className={input('title')}
            value={form.title}
            maxLength={140}
            onChange={(e) => set('title', e.target.value)}
            placeholder={isMeetup ? 'e.g. Sushi dinner near the venue' : 'e.g. Thoughts on the zero-trust panel'}
          />
          <FieldError message={errors.title} />
        </div>

        {isMeetup ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="post-time" className="label">
                Date & time <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input id="post-time" type="datetime-local" className={input('eventTime')} value={form.eventTime} onChange={(e) => set('eventTime', e.target.value)} />
              <FieldError message={errors.eventTime} />
            </div>
            <div>
              <label htmlFor="post-location" className="label">
                Location <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input id="post-location" className={input('location')} maxLength={160} value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="Hotel lobby" />
              <FieldError message={errors.location} />
            </div>
            <div>
              <label htmlFor="post-spots" className="label">
                Max participants <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input id="post-spots" type="number" min={2} max={1000} inputMode="numeric" className={input('maxSpots')} value={form.maxSpots} onChange={(e) => set('maxSpots', e.target.value)} placeholder="No limit" />
              <FieldError message={errors.maxSpots} />
            </div>
          </div>
        ) : (
          <div>
            <label htmlFor="post-session" className="label">
              Session / topic title <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input id="post-session" className={input('sessionTitle')} maxLength={160} value={form.sessionTitle} onChange={(e) => set('sessionTitle', e.target.value)} placeholder="e.g. Keynote: The Future of Threat Detection" />
            <FieldError message={errors.sessionTitle} />
          </div>
        )}

        <div>
          <label htmlFor="post-content" className="label">
            Description
          </label>
          <textarea
            id="post-content"
            rows={5}
            maxLength={5000}
            className={`${input('content')} resize-y`}
            value={form.content}
            onChange={(e) => set('content', e.target.value)}
            placeholder={isMeetup ? 'What is the plan? Who should join? Any costs or things to bring?' : 'Key takeaways, open questions, links to slides…'}
          />
          <FieldError message={errors.content} />
        </div>

        <div>
          <label htmlFor="post-tags" className="label">
            Tags <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <TagInput id="post-tags" value={form.tags} onChange={(tags) => set('tags', tags)} suggestions={isMeetup ? ['Food', 'Drinks', 'City Walk', 'Board Games', 'Sports'] : SUGGESTED_TAGS.slice(0, 8)} />
          <FieldError message={errors.tags} />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="btn btn-primary">
            {submitting ? <Spinner className="h-4 w-4 text-white" /> : <Send className="h-4 w-4" />}
            Publish post
          </button>
        </div>
      </form>
    </Modal>
  );
}
