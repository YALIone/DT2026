import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import TagInput from '../components/TagInput';
import { Alert, FieldError, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiError, errorDetail, errorMessage } from '../lib/api';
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
  if (f.password.length < 8) e.password = 'At least 8 characters';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match';
  if (f.affiliation.trim().length < 2) e.affiliation = 'Affiliation or role is required';
  if (f.bio.trim().length < 10) e.bio = 'At least 10 characters';
  if (f.bio.length > 500) e.bio = 'At most 500 characters';
  if (f.tags.length === 0) e.tags = 'Add at least one tag';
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
    if (Object.keys(next).length) return;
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
      // Validation problems read best as-is; server or network failures show their HTTP status.
      setFormError(err instanceof ApiError && err.status >= 400 && err.status < 500 ? errorMessage(err) : errorDetail(err));
    } finally {
      setSubmitting(false);
    }
  };

  const field = (key: keyof Form) => `input ${errors[key] ? 'input-error' : ''}`;

  return (
    <AuthShell
      title="Create account"
      footer={
        <p>
          Have an account?{' '}
          <Link to="/login" className="text-ink underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <Alert>{formError}</Alert>}
        <div>
          <label htmlFor="name" className="label">
            Full name
          </label>
          <input id="name" autoComplete="name" className={field('name')} value={form.name} onChange={(e) => set('name', e.target.value)} />
          <FieldError message={errors.name} />
        </div>
        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input id="email" type="email" autoComplete="email" className={field('email')} value={form.email} onChange={(e) => set('email', e.target.value)} />
          <FieldError message={errors.email} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <input id="password" type="password" autoComplete="new-password" className={field('password')} value={form.password} onChange={(e) => set('password', e.target.value)} />
            <FieldError message={errors.password} />
          </div>
          <div>
            <label htmlFor="confirm" className="label">
              Confirm
            </label>
            <input id="confirm" type="password" autoComplete="new-password" className={field('confirm')} value={form.confirm} onChange={(e) => set('confirm', e.target.value)} />
            <FieldError message={errors.confirm} />
          </div>
        </div>
        <div>
          <label htmlFor="affiliation" className="label">
            Affiliation / role
          </label>
          <input id="affiliation" className={field('affiliation')} value={form.affiliation} onChange={(e) => set('affiliation', e.target.value)} placeholder="PhD Student, Northbridge University" />
          <FieldError message={errors.affiliation} />
        </div>
        <div>
          <label htmlFor="bio" className="label">
            Bio
          </label>
          <textarea id="bio" rows={3} maxLength={500} className={`${field('bio')} resize-none`} value={form.bio} onChange={(e) => set('bio', e.target.value)} />
          <FieldError message={errors.bio} />
        </div>
        <div>
          <label htmlFor="tags" className="label">
            Expertise & interests
          </label>
          <TagInput id="tags" value={form.tags} onChange={(tags) => set('tags', tags)} suggestions={SUGGESTED_TAGS} invalid={!!errors.tags} />
          <FieldError message={errors.tags} />
        </div>
        <button type="submit" disabled={submitting} className="btn btn-primary w-full py-2">
          {submitting && <Spinner />}
          Create account
        </button>
      </form>
    </AuthShell>
  );
}
