import { UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import TagInput from '../components/TagInput';
import { Alert, FieldError, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiError, errorMessage } from '../lib/api';
import { SUGGESTED_TAGS } from '../lib/tags';

interface Form {
  name: string;
  email: string;
  password: string;
  confirm: string;
  affiliation: string;
  bio: string;
  tags: string[];
}

type Errors = Partial<Record<keyof Form, string>>;

function validate(f: Form): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (f.password.length < 8) e.password = 'Password must be at least 8 characters';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match';
  if (f.affiliation.trim().length < 2) e.affiliation = 'Tell others where you are from (university, company, role)';
  if (f.bio.trim().length < 10) e.bio = 'Write a short bio of at least 10 characters';
  if (f.bio.length > 500) e.bio = 'Bio must be at most 500 characters';
  if (f.tags.length === 0) e.tags = 'Add at least one expertise or interest tag';
  return e;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>({
    name: '',
    email: '',
    password: '',
    confirm: '',
    affiliation: '',
    bio: '',
    tags: [],
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = validate(form);
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) {
      setFormError('Please fix the highlighted fields.');
      return;
    }
    setSubmitting(true);
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        affiliation: form.affiliation.trim(),
        bio: form.bio.trim(),
        tags: form.tags,
      });
      navigate('/people', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const fieldErrors: Errors = {};
        for (const [key, messages] of Object.entries(err.fieldErrors)) {
          if (messages?.[0]) fieldErrors[key as keyof Form] = messages[0];
        }
        setErrors(fieldErrors);
      }
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const field = (key: keyof Form) => `input ${errors[key] ? 'input-error' : ''}`;

  return (
    <AuthShell
      title="Create your attendee profile"
      subtitle={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-8">
        {formError && <Alert>{formError}</Alert>}

        <section className="space-y-4">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Account</h2>
          <div>
            <label htmlFor="name" className="label">
              Full name
            </label>
            <input id="name" autoComplete="name" className={field('name')} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Ada Lovelace" />
            <FieldError message={errors.name} />
          </div>
          <div>
            <label htmlFor="email" className="label">
              Email
            </label>
            <input id="email" type="email" autoComplete="email" className={field('email')} value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@university.edu" />
            <FieldError message={errors.email} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="password" className="label">
                Password
              </label>
              <input id="password" type="password" autoComplete="new-password" className={field('password')} value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="At least 8 characters" />
              <FieldError message={errors.password} />
            </div>
            <div>
              <label htmlFor="confirm" className="label">
                Confirm password
              </label>
              <input id="confirm" type="password" autoComplete="new-password" className={field('confirm')} value={form.confirm} onChange={(e) => set('confirm', e.target.value)} />
              <FieldError message={errors.confirm} />
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">About you</h2>
          <div>
            <label htmlFor="affiliation" className="label">
              Affiliation / role
            </label>
            <input id="affiliation" className={field('affiliation')} value={form.affiliation} onChange={(e) => set('affiliation', e.target.value)} placeholder="PhD Student, Northbridge University" />
            <FieldError message={errors.affiliation} />
          </div>
          <div>
            <label htmlFor="bio" className="label">
              Short bio
            </label>
            <textarea id="bio" rows={3} maxLength={500} className={`${field('bio')} resize-none`} value={form.bio} onChange={(e) => set('bio', e.target.value)} placeholder="What are you working on? What would you like to talk about at the conference?" />
            <div className="flex justify-between">
              <FieldError message={errors.bio} />
              <span className="mt-1.5 ml-auto text-xs text-slate-400">{form.bio.length}/500</span>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Expertise & interests</h2>
          <p className="text-sm text-slate-500">Pick from the suggestions or type your own. Others can find you by these tags.</p>
          <TagInput id="tags" value={form.tags} onChange={(tags) => set('tags', tags)} suggestions={SUGGESTED_TAGS} invalid={!!errors.tags} />
          <FieldError message={errors.tags} />
        </section>

        <button type="submit" disabled={submitting} className="btn btn-primary w-full py-3">
          {submitting ? <Spinner className="h-4 w-4 text-white" /> : <UserPlus className="h-4 w-4" />}
          Create account & join
        </button>
      </form>
    </AuthShell>
  );
}
