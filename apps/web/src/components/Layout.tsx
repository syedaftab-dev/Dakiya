import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Avatar } from './Avatar';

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

  const [scrolledCompact, setScrolledCompact] = useState(false);
  const [forceExpanded, setForceExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isLanding = location.pathname === '/';

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      const compact = window.scrollY > 40;
      setScrolledCompact(compact);
      if (!compact) {
        setForceExpanded(false);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isCompact = scrolledCompact && !forceExpanded;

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
    `text-[15px] lg:text-[17px] leading-none no-underline whitespace-nowrap transition-opacity duration-200 ${
      isActive
        ? 'text-[#111418] font-semibold'
        : 'text-[#1e2128] font-normal hover:opacity-55'
    }`;

  const user = meQuery.data?.user;

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <header
        data-glaze-header
        className="fixed top-[12px] sm:top-[22px] left-[12px] right-[12px] md:left-[max(24px,calc(90*var(--u)))] md:right-[max(24px,calc(90*var(--u)))] z-40 pointer-events-none flex items-start justify-between gap-3"
      >
        <div
          className={`pointer-events-auto relative h-[46px] sm:h-[64px] rounded-[12px] sm:rounded-[16px] bg-[rgba(234,239,246,0.82)] backdrop-blur-[14px] border border-white/60 shadow-[0_6px_24px_rgba(14,26,43,0.06)] flex items-center pl-3.5 pr-11 sm:pl-[22px] sm:pr-[54px] overflow-hidden transition-[width] duration-[600ms] ease-[cubic-bezier(0.7,0,0.2,1)] ${
            isCompact ? 'w-[144px] md:w-[238px]' : 'w-[144px] md:w-[708px]'
          }`}
        >
          <Link
            to="/"
            aria-label="Dakiya home"
            className="flex items-baseline gap-[3px] text-[#111418] no-underline shrink-0 select-none"
          >
            <span className="font-serif italic font-medium text-[22px] sm:text-[31px] leading-none tracking-[-0.01em] inline-block -skew-x-6">
              Dakiya
            </span>
            <span
              aria-hidden="true"
              className="w-[3.5px] h-[3.5px] sm:w-[4px] sm:h-[4px] rounded-full bg-[#ff5512] inline-block"
            />
          </Link>

          <nav
            aria-label="Main navigation"
            aria-hidden={isCompact}
            className={`hidden md:flex items-center gap-5 lg:gap-[25px] ml-8 lg:ml-[48px] transition-opacity duration-[350ms] ${
              isCompact ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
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

          <button
            type="button"
            aria-label={isCompact ? 'Expand navigation menu' : 'Toggle navigation menu'}
            onClick={() => {
              if (window.innerWidth < 768) {
                setMobileMenuOpen((v) => !v);
              } else if (scrolledCompact) {
                setForceExpanded((v) => !v);
              } else {
                setMobileMenuOpen((v) => !v);
              }
            }}
            className="absolute right-2.5 sm:right-[18px] top-1/2 -translate-y-1/2 w-[26px] h-[26px] sm:w-[30px] sm:h-[30px] grid place-items-center shrink-0 rounded-full hover:bg-black/5 transition-colors duration-200 cursor-pointer"
          >
            <svg width="4" height="16" viewBox="0 0 4 16" fill="#1e2128" aria-hidden="true">
              <circle cx="2" cy="2" r="2" />
              <circle cx="2" cy="14" r="2" />
            </svg>
          </button>
        </div>

        <div className="pointer-events-auto h-[46px] sm:h-[60px] sm:mt-[2px] rounded-[12px] sm:rounded-[16px] bg-[rgba(234,239,246,0.82)] backdrop-blur-[14px] border border-white/60 shadow-[0_6px_24px_rgba(14,26,43,0.06)] flex items-center gap-2.5 sm:gap-[18px] px-2.5 sm:pl-[22px] sm:pr-[13px]">
          {user ? (
            <>
              <div className="flex items-center gap-2">
                <Avatar name={user.name} size="sm" toneIndex={0} />
                <span className="hidden sm:inline text-sm font-medium text-[#111418] whitespace-nowrap">
                  {user.name}
                </span>
              </div>
              <button
                type="button"
                className="glaze-cta rounded-[8px] sm:rounded-[9px] px-3 sm:px-4 py-1.5 sm:py-2 text-[14px] sm:text-[15px] font-medium whitespace-nowrap"
                onClick={() => logoutMutation.mutate()}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="text-[14px] sm:text-[17px] text-[#1e2128] font-normal hover:opacity-55 transition-opacity duration-200 whitespace-nowrap"
                onClick={() => demoLoginMutation.mutate()}
                disabled={demoLoginMutation.isPending}
              >
                Demo account
              </button>
              <button
                type="button"
                className="glaze-cta rounded-[8px] sm:rounded-[9px] px-3 sm:px-4 py-1.5 sm:py-2 text-[14px] sm:text-[16px] font-medium whitespace-nowrap"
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
      </header>

      {mobileMenuOpen && (
        <div
          className="fixed top-[66px] sm:top-[94px] left-[12px] md:left-[max(24px,calc(90*var(--u)))] z-40 w-56 rounded-[16px] bg-[rgba(234,239,246,0.95)] backdrop-blur-[14px] border border-white/70 shadow-card p-2 modal-pop"
          role="menu"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {(
              [
                ['/onboard', 'Background'],
                ['/people', 'People'],
                ['/review', 'Review'],
                ['/pipeline', 'Pipeline'],
                ['/method', 'Method'],
              ] as const
            ).map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `px-3.5 py-2.5 rounded-[10px] text-sm font-medium no-underline transition-colors duration-200 ${
                    isActive
                      ? 'bg-[#E6EDF8] text-stamp font-semibold'
                      : 'text-[#1e2128] hover:bg-black/5'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}

      <main
        className={
          isLanding
            ? 'flex-1 w-full'
            : 'flex-1 max-w-[1216px] w-full mx-auto px-4 sm:px-8 pt-24 sm:pt-28 pb-10'
        }
      >
        <div key={location.pathname} className={isLanding ? '' : 'page-enter'}>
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
