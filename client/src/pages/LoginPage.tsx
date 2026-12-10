import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import { Alert, FieldError, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiError, errorDetail, errorMessage } from '../lib/api';

const DEMO = { email: 'demo@conf.app', password: 'password123' };

export default function LoginPage() {
  const { login, notice, retry } = useAuth();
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
      // Wrong credentials read best as-is; anything unexpected shows its HTTP status too.
      setFormError(err instanceof ApiError && err.status === 401 ? errorMessage(err) : errorDetail(err));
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
      title="Sign in"
      footer={
        <div className="space-y-2">
          <p>
            No account?{' '}
            <Link to="/register" className="text-ink underline-offset-4 hover:underline">
              Create one
            </Link>
          </p>
          <p>
            Demo: {DEMO.email} / {DEMO.password}{' '}
            <button type="button" onClick={signInAsDemo} disabled={submitting} className="text-ink underline-offset-4 hover:underline">
              Use it
            </button>
          </p>
        </div>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError ? (
          <Alert>{formError}</Alert>
        ) : (
          notice && <Alert onRetry={notice.startsWith("Couldn't") ? retry : undefined}>{notice}</Alert>
        )}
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
              className={`input pr-10 ${errors.password ? 'input-error' : ''}`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-neutral-400 hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <FieldError message={errors.password} />
        </div>
        <button type="submit" disabled={submitting} className="btn btn-primary w-full py-2">
          {submitting && <Spinner />}
          Sign in
        </button>
      </form>
    </AuthShell>
  );
}
