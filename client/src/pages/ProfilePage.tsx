import { Check, Palette, Save, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import Avatar from '../components/Avatar';
import PeopleTabs from '../components/PeopleTabs';
import TagInput from '../components/TagInput';
import TagPill from '../components/TagPill';
import { Alert, FieldError, PageHeader, Spinner } from '../components/ui';
import { useAuth, useCurrentUser } from '../context/AuthContext';
import { ApiError, api, errorMessage } from '../lib/api';
import { AVATAR_COLORS, SUGGESTED_TAGS } from '../lib/tags';

interface Form {
  name: string;
  affiliation: string;
  bio: string;
  tags: string[];
  avatarColor: string;
}
type Errors = Partial<Record<keyof Form, string>>;

export default function ProfilePage() {
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const initial = (): Form => ({
    name: user.name,
    affiliation: user.affiliation,
    bio: user.bio,
    tags: user.tags,
    avatarColor: user.avatarColor,
  });
  const [form, setForm] = useState<Form>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<{ kind: 'error' | 'success'; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (status?.kind !== 'success') return;
    const id = window.setTimeout(() => setStatus(null), 3000);
    return () => window.clearTimeout(id);
  }, [status]);

  const dirty =
    form.name !== user.name ||
    form.affiliation !== user.affiliation ||
    form.bio !== user.bio ||
    form.avatarColor !== user.avatarColor ||
    form.tags.join('\u0000') !== user.tags.join('\u0000');

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next: Errors = {};
    if (form.name.trim().length < 2) next.name = 'Name must be at least 2 characters';
    if (form.affiliation.trim().length < 2) next.affiliation = 'Affiliation / role is required';
    if (form.bio.trim().length < 10) next.bio = 'Bio must be at least 10 characters';
    if (form.tags.length === 0) next.tags = 'Keep at least one tag so others can find you';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    setStatus(null);
    try {
      const { user: updated } = await api.updateProfile({
        name: form.name.trim(),
        affiliation: form.affiliation.trim(),
        bio: form.bio.trim(),
        tags: form.tags,
        avatarColor: form.avatarColor,
      });
      setUser(updated);
      setForm({
        name: updated.name,
        affiliation: updated.affiliation,
        bio: updated.bio,
        tags: updated.tags,
        avatarColor: updated.avatarColor,
      });
      setStatus({ kind: 'success', message: 'Profile saved.' });
    } catch (err) {
      if (err instanceof ApiError) {
        const fe: Errors = {};
        for (const [k, v] of Object.entries(err.fieldErrors)) if (v?.[0]) fe[k as keyof Form] = v[0];
        setErrors(fe);
      }
      setStatus({ kind: 'error', message: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const preview = { ...user, ...form };

  return (
    <div className="scrollbar-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <PageHeader icon={UserRound} title="My profile" subtitle="This is how other attendees see you" actions={<PeopleTabs />} />

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <form onSubmit={onSubmit} noValidate className="card space-y-5 p-5 sm:p-6">
            {status && <Alert kind={status.kind}>{status.message}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="name" className="label">
                  Full name
                </label>
                <input id="name" className={`input ${errors.name ? 'input-error' : ''}`} value={form.name} onChange={(e) => set('name', e.target.value)} />
                <FieldError message={errors.name} />
              </div>
              <div>
                <label htmlFor="email" className="label">
                  Email <span className="font-normal text-slate-400">(private)</span>
                </label>
                <input id="email" className="input" value={user.email} disabled />
              </div>
            </div>
            <div>
              <label htmlFor="affiliation" className="label">
                Affiliation / role
              </label>
              <input id="affiliation" className={`input ${errors.affiliation ? 'input-error' : ''}`} value={form.affiliation} onChange={(e) => set('affiliation', e.target.value)} />
              <FieldError message={errors.affiliation} />
            </div>
            <div>
              <label htmlFor="bio" className="label">
                Bio
              </label>
              <textarea id="bio" rows={4} maxLength={500} className={`input resize-none ${errors.bio ? 'input-error' : ''}`} value={form.bio} onChange={(e) => set('bio', e.target.value)} />
              <div className="flex">
                <FieldError message={errors.bio} />
                <span className="mt-1.5 ml-auto text-xs text-slate-400">{form.bio.length}/500</span>
              </div>
            </div>
            <div>
              <span className="label flex items-center gap-1.5">
                <Palette className="h-4 w-4 text-slate-400" /> Avatar color
              </span>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => set('avatarColor', color)}
                    className={`flex h-9 w-9 items-center justify-center rounded-full ring-offset-2 transition ${
                      form.avatarColor.toLowerCase() === color ? 'ring-2 ring-slate-900' : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`Use color ${color}`}
                  >
                    {form.avatarColor.toLowerCase() === color && <Check className="h-4 w-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="tags" className="label">
                Expertise & interest tags
              </label>
              <TagInput id="tags" value={form.tags} onChange={(tags) => set('tags', tags)} suggestions={SUGGESTED_TAGS} invalid={!!errors.tags} />
              <FieldError message={errors.tags} />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-5">
              <button type="button" className="btn btn-ghost" disabled={!dirty || saving} onClick={() => setForm(initial())}>
                Discard changes
              </button>
              <button type="submit" className="btn btn-primary" disabled={!dirty || saving}>
                {saving ? <Spinner className="h-4 w-4 text-white" /> : <Save className="h-4 w-4" />}
                Save profile
              </button>
            </div>
          </form>

          <aside className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Live preview</p>
            <div className="card p-5">
              <div className="flex items-start gap-3">
                <Avatar user={preview} size="lg" online />
                <div className="min-w-0">
                  <h3 className="truncate font-semibold text-slate-900">{preview.name || 'Your name'}</h3>
                  <p className="text-sm text-slate-500">{preview.affiliation || 'Your affiliation'}</p>
                </div>
              </div>
              <p className="mt-3 text-sm whitespace-pre-wrap text-slate-600">{preview.bio || 'Your bio'}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {preview.tags.map((tag) => (
                  <TagPill key={tag} tag={tag} size="xs" />
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
