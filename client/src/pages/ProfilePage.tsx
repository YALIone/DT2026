import { useEffect, useState, type FormEvent } from 'react';
import PeopleTabs from '../components/PeopleTabs';
import TagInput from '../components/TagInput';
import { FieldError, Page, PageHeader, Spinner } from '../components/ui';
import { useAuth, useCurrentUser } from '../context/AuthContext';
import { ApiError, api, errorMessage } from '../lib/api';
import { initials } from '../lib/format';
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
    const id = window.setTimeout(() => setStatus(null), 2500);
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
    if (form.affiliation.trim().length < 2) next.affiliation = 'Affiliation or role is required';
    if (form.bio.trim().length < 10) next.bio = 'At least 10 characters';
    if (form.tags.length === 0) next.tags = 'Keep at least one tag';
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
      setStatus({ kind: 'success', message: 'Saved' });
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

  return (
    <Page>
      <PageHeader title="Profile" actions={<PeopleTabs />} />

      <form onSubmit={onSubmit} noValidate className="mt-8 max-w-xl space-y-6">
        <div>
          <span className="label">Avatar</span>
          <div className="flex flex-wrap items-center gap-2">
            {AVATAR_COLORS.map((color) => {
              const selected = form.avatarColor.toLowerCase() === color;
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => set('avatarColor', color)}
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-medium text-white ring-offset-2 transition ${
                    selected ? 'ring-2 ring-ink' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Use color ${color}`}
                  aria-pressed={selected}
                >
                  {selected && initials(form.name || user.name)}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="name" className="label">
              Name
            </label>
            <input id="name" className={`input ${errors.name ? 'input-error' : ''}`} value={form.name} onChange={(e) => set('name', e.target.value)} />
            <FieldError message={errors.name} />
          </div>
          <div>
            <label htmlFor="email" className="label">
              Email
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
          <FieldError message={errors.bio} />
        </div>
        <div>
          <label htmlFor="tags" className="label">
            Expertise & interests
          </label>
          <TagInput id="tags" value={form.tags} onChange={(tags) => set('tags', tags)} suggestions={SUGGESTED_TAGS} invalid={!!errors.tags} />
          <FieldError message={errors.tags} />
        </div>
        <div className="flex items-center gap-3 border-t border-line pt-6">
          <button type="submit" className="btn btn-primary" disabled={!dirty || saving}>
            {saving && <Spinner />}
            Save
          </button>
          {dirty && !saving && (
            <button type="button" className="btn btn-ghost" onClick={() => setForm(initial())}>
              Discard
            </button>
          )}
          {status && (
            <span className={`text-sm ${status.kind === 'error' ? 'text-red-600' : 'text-muted'}`} role="status">
              {status.message}
            </span>
          )}
        </div>
      </form>
    </Page>
  );
}
