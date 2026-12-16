import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LifeBuoy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ErrorBox } from '../components/ui';

const DEMO = [
  { role: 'Admin', email: 'admin@helpdesk.local', password: 'Admin123!' },
  { role: 'Technician', email: 'budi@helpdesk.local', password: 'Tech123!' },
  { role: 'Employee', email: 'andi@helpdesk.local', password: 'Employee123!' },
];

export function AuthShell({ title, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-100 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2">
          <div className="rounded-xl bg-indigo-600 p-2 text-white"><LifeBuoy className="h-6 w-6" /></div>
          <span className="text-2xl font-semibold">HelpDesk IT</span>
        </div>
        <div className="card p-6">
          <h1 className="mb-4 text-lg font-semibold">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(form.email, form.password);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in to your account">
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" required autoComplete="email"
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" className="input" required autoComplete="current-password"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>

      <p className="mt-4 text-center text-sm text-slate-600">
        No account? <Link to="/register" className="font-medium text-indigo-600 hover:underline">Register as employee</Link>
      </p>

      <div className="mt-6 border-t border-slate-200 pt-4">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Demo accounts (click to fill)</p>
        <div className="grid grid-cols-3 gap-2">
          {DEMO.map((d) => (
            <button key={d.role} type="button" className="btn-secondary px-2 text-xs"
              onClick={() => setForm({ email: d.email, password: d.password })}>
              {d.role}
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
