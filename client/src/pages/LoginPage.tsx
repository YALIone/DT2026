import { Eye, EyeOff, LogIn, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import { Alert, FieldError, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';

const DEMO = { email: 'demo@conf.app', password: 'password123' };

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/people';

  const submit = async (creds = { email, password }) => {
    const next: typeof errors = {};
    if (!creds.email.trim()) next.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(creds.email.trim())) next.email = 'Enter a valid email address';
    if (!creds.password) next.password = 'Password is required';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      await login(creds.email.trim(), creds.password);
      navigate(from, { replace: true });
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const signInAsDemo = () => {
    setEmail(DEMO.email);
    setPassword(DEMO.password);
    void submit(DEMO);
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle={
        <>
          New to the conference?{' '}
          <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
            Create your attendee profile
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <Alert>{formError}</Alert>}
        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className={`input ${errors.email ? 'input-error' : ''}`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@university.edu"
          />
          <FieldError message={errors.email} />
        </div>
        <div>
          <label htmlFor="password" className="label">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className={`input pr-11 ${errors.password ? 'input-error' : ''}`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <FieldError message={errors.password} />
        </div>
        <button type="submit" disabled={submitting} className="btn btn-primary w-full py-3">
          {submitting ? <Spinner className="h-4 w-4 text-white" /> : <LogIn className="h-4 w-4" />}
          Sign in
        </button>
      </form>

      <div className="mt-8 rounded-2xl border border-dashed border-brand-200 bg-brand-50/60 p-4">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
          <div className="flex-1 text-sm">
            <p className="font-semibold text-slate-900">Just exploring?</p>
            <p className="mt-0.5 text-slate-600">
              Sign in as the demo attendee: <code className="font-mono text-xs">{DEMO.email}</code> /{' '}
              <code className="font-mono text-xs">{DEMO.password}</code>
            </p>
            <button type="button" onClick={signInAsDemo} disabled={submitting} className="btn btn-secondary btn-sm mt-3">
              Use demo account
            </button>
          </div>
        </div>
      </div>
    </AuthShell>
  );
}
