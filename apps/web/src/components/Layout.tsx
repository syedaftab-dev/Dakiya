import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Avatar } from './Avatar';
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
    `px-3.5 py-2 text-[14px] font-medium rounded-full no-underline transition-all duration-200 whitespace-nowrap ${
      isActive
        ? 'bg-[#E6EDF8] text-stamp'
        : 'text-ink-muted hover:bg-[#EDF1F6] hover:text-ink'
    }`;

  const user = meQuery.data?.user;

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <header className="bg-sheet border-b border-rule sticky top-0 z-30">
        <div className="max-w-[1216px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1">
            <Link to="/" className="flex items-center gap-2.5 text-ink no-underline mr-5">
              <PostmarkMark label="डा" tone="postmark" size={30} rotate={false} />
              <span className="font-bold text-[18px] tracking-tight">Dakiya</span>
            </Link>
            <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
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
                <div className="flex items-center gap-2">
                  <Avatar name={user.name} size="sm" toneIndex={0} />
                  <span className="hidden sm:inline text-sm font-medium text-ink">
                    {user.name}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => logoutMutation.mutate()}
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => demoLoginMutation.mutate()}
                  disabled={demoLoginMutation.isPending}
                >
                  Demo account
                </button>
                <button
                  type="button"
                  className="btn-primary btn-sm"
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
        <nav
          aria-label="Mobile navigation"
          className="flex md:hidden border-t border-[#EDF1F6] px-3 py-2 gap-1 overflow-x-auto bg-sheet"
        >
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
      </header>

      <main className="flex-1 max-w-[1216px] w-full mx-auto px-4 sm:px-8 py-7 sm:py-9">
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
          <div className="sheet-panel w-full max-w-md p-6 sm:p-7 modal-pop">
            <div className="flex items-center justify-between mb-5">
              <h2 id="auth-dialog-title" className="text-lg font-semibold text-ink">
                {mode === 'login' ? 'Sign in to Dakiya' : 'Create your Dakiya account'}
              </h2>
              <button
                type="button"
                className="text-sm font-medium text-ink-muted hover:text-ink transition-colors duration-200 px-2 py-1 rounded-full hover:bg-paper"
                onClick={() => setAuthModalOpen(false)}
              >
                Close
              </button>
            </div>

            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                authMutation.mutate();
              }}
            >
              {mode === 'signup' && (
                <div>
                  <label className="block text-sm font-medium text-ink mb-1.5" htmlFor="auth-name">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input-field w-full"
                    placeholder="Aarav Sharma"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-ink mb-1.5" htmlFor="auth-email">
                  Email (test-sends go here)
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field w-full"
                  placeholder="you@college.edu"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink mb-1.5" htmlFor="auth-password">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field w-full"
                  placeholder="At least 8 characters"
                />
              </div>

              {error && (
                <p className="text-sm font-medium text-[#9F2A1E] bg-[#FDECEA] rounded-[12px] px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between pt-2 gap-3">
                <button
                  type="button"
                  className="text-sm font-medium text-stamp hover:underline transition-colors duration-200"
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

            <div className="mt-5 pt-4 border-t border-[#EDF1F6] flex items-center justify-between text-xs text-ink-muted">
              <span>Want to explore pre-loaded data?</span>
              <button
                type="button"
                className="text-stamp font-semibold hover:underline transition-colors duration-200"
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
