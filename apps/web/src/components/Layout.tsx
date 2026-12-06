import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { PostmarkMark } from './PostmarkMark';

export function Layout({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.me,
    retry: false,
  });

  const logoutMutation = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      setMode('login');
      setPassword('');
      setError(null);
      queryClient.removeQueries();
      queryClient.invalidateQueries();
      navigate('/');
    },
  });

  const authMutation = useMutation({
    mutationFn: async () => {
      if (mode === 'login') {
        return api.login(email, password);
      }
      return api.signup(name, email, password);
    },
    onSuccess: () => {
      setError(null);
      setAuthModalOpen(false);
      queryClient.invalidateQueries();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    },
  });

  const demoLoginMutation = useMutation({
    mutationFn: () => api.login('demo@dakiya.local', 'dakiya-demo-2026'),
    onSuccess: () => {
      setError(null);
      setAuthModalOpen(false);
      queryClient.invalidateQueries();
      navigate('/people');
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Demo account not seeded yet');
    },
  });

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-1.5 text-sm border-b-2 transition-colors ${
      isActive
        ? 'text-ink font-semibold border-stamp'
        : 'text-ink-muted border-transparent hover:text-ink'
    }`;

  const user = meQuery.data?.user;

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <header className="bg-sheet border-b border-rule sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-7">
            <Link to="/" className="flex items-center gap-2.5 text-ink no-underline">
              <PostmarkMark label="डा" tone="postmark" size={32} />
              <span className="font-semibold text-base tracking-tight">Dakiya</span>
            </Link>
            <nav aria-label="Main navigation" className="hidden md:flex items-center gap-2">
              <NavLink to="/onboard" className={navLinkClass}>
                Background
              </NavLink>
              <NavLink to="/people" className={navLinkClass}>
                People
              </NavLink>
              <NavLink to="/review" className={navLinkClass}>
                Review
              </NavLink>
              <NavLink to="/pipeline" className={navLinkClass}>
                Pipeline
              </NavLink>
              <NavLink to="/method" className={navLinkClass}>
                Method
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                <span className="hidden sm:inline text-sm text-ink-muted">{user.name}</span>
                <button
                  type="button"
                  className="btn-secondary text-sm py-1 px-2.5"
                  onClick={() => logoutMutation.mutate()}
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-secondary text-sm py-1 px-2.5"
                  onClick={() => demoLoginMutation.mutate()}
                  disabled={demoLoginMutation.isPending}
                >
                  Demo account
                </button>
                <button
                  type="button"
                  className="btn-primary text-sm py-1 px-3"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setAuthModalOpen(true);
                  }}
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
        <nav aria-label="Mobile navigation" className="flex md:hidden border-t border-rule px-3 py-1.5 gap-1 overflow-x-auto">
          <NavLink to="/onboard" className={navLinkClass}>Background</NavLink>
          <NavLink to="/people" className={navLinkClass}>People</NavLink>
          <NavLink to="/review" className={navLinkClass}>Review</NavLink>
          <NavLink to="/pipeline" className={navLinkClass}>Pipeline</NavLink>
          <NavLink to="/method" className={navLinkClass}>Method</NavLink>
        </nav>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-8 sm:py-10">
        <div key={location.pathname} className="page-enter">
          {children}
        </div>
      </main>

      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/30 flex items-center justify-center p-4 backdrop-fade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
        >
          <div className="sheet-panel w-full max-w-md p-6 modal-pop">
            <div className="flex items-center justify-between mb-4">
              <h2 id="auth-dialog-title" className="text-lg font-semibold">
                {mode === 'login' ? 'Sign in to Dakiya' : 'Create your Dakiya account'}
              </h2>
              <button
                type="button"
                className="text-sm text-ink-muted hover:text-ink"
                onClick={() => setAuthModalOpen(false)}
              >
                Close
              </button>
            </div>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                authMutation.mutate();
              }}
            >
              {mode === 'signup' && (
                <div>
                  <label className="block text-sm font-medium mb-1" htmlFor="auth-name">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full border border-rule rounded-chip px-3 py-2 text-sm bg-sheet"
                    placeholder="Aarav Sharma"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-1" htmlFor="auth-email">
                  Email (test-sends go here)
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-rule rounded-chip px-3 py-2 text-sm bg-sheet"
                  placeholder="you@college.edu"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" htmlFor="auth-password">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full border border-rule rounded-chip px-3 py-2 text-sm bg-sheet"
                  placeholder="At least 8 characters"
                />
              </div>

              {error && <p className="text-sm text-postmark">{error}</p>}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  className="text-sm text-stamp hover:underline"
                  onClick={() => {
                    setMode(mode === 'login' ? 'signup' : 'login');
                    setError(null);
                  }}
                >
                  {mode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={authMutation.isPending}
                >
                  {authMutation.isPending ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
                </button>
              </div>
            </form>

            <div className="mt-4 pt-4 border-t border-rule flex items-center justify-between text-xs text-ink-muted">
              <span>Want to explore pre-loaded data?</span>
              <button
                type="button"
                className="text-stamp font-medium hover:underline"
                onClick={() => demoLoginMutation.mutate()}
              >
                Use demo account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
