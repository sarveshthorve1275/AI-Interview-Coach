
import { useState, type FormEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';

export default function LoginPage() {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await axios.post('/api/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      });

      const user = response.data.user;
      const token = response.data.token || response.data.accessToken;

      if (!user || !token) {
        setError('Login response is missing user or authentication token.');
        return;
      }

      localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem('token', token);

      navigate('/dashboard');

    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const message =
          err.response?.data?.message ||
          err.response?.data?.error;

        if (!err.response) {
          setError('Cannot connect to the server. Please check your backend.');
        } else {
          setError(message || `Login failed. Status: ${status}`);
        }
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080B18] px-5 py-12 text-white">

      {/* Background effects */}
      <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-violet-600/20 blur-[110px]" />
      <div className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-blue-600/20 blur-[110px]" />

      <div className="relative z-10 grid w-full max-w-6xl items-center gap-12 lg:grid-cols-2">

        {/* Left introduction */}
        <div className="hidden space-y-8 lg:block">

          <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-blue-500">
              ✦
            </span>

            <span className="text-sm font-medium text-slate-200">
              AI-powered interview preparation
            </span>
          </div>

          <div>
            <h1 className="max-w-xl text-5xl font-bold leading-tight tracking-tight xl:text-6xl">
              Your next opportunity starts with
              <span className="block bg-gradient-to-r from-violet-400 to-blue-400 bg-clip-text text-transparent">
                better preparation.
              </span>
            </h1>

            <p className="mt-6 max-w-lg text-lg leading-8 text-slate-400">
              Practice real interview questions, improve your answers with AI
              feedback, and build the confidence to stand out.
            </p>
          </div>

          <div className="grid max-w-lg grid-cols-2 gap-4">

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <div className="text-2xl">✧</div>
              <h3 className="mt-3 font-semibold">AI evaluation</h3>
              <p className="mt-1 text-sm text-slate-400">
                Get feedback on every answer.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <div className="text-2xl">▤</div>
              <h3 className="mt-3 font-semibold">Smart reports</h3>
              <p className="mt-1 text-sm text-slate-400">
                Track your interview performance.
              </p>
            </div>

          </div>

          <p className="text-sm text-slate-500">
            Practice smarter. Communicate better. Get interview-ready.
          </p>
        </div>

        {/* Login card */}
        <div className="mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.07] p-7 shadow-2xl shadow-black/30 backdrop-blur-2xl sm:p-9">

          <div className="mb-8">

            <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-blue-500 text-2xl shadow-lg shadow-violet-500/20">
              ✦
            </div>

            <p className="text-sm font-medium uppercase tracking-[0.2em] text-violet-300">
              Welcome back
            </p>

            <h2 className="mt-2 text-3xl font-bold tracking-tight">
              Sign in to your account
            </h2>

            <p className="mt-3 text-sm leading-6 text-slate-400">
              Continue your interview preparation journey.
            </p>

          </div>

          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-300">
                Email address
              </label>

              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                className="w-full rounded-xl border border-white/10 bg-[#111629] px-4 py-3.5 text-white outline-none transition placeholder:text-slate-600 focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-medium text-slate-300">
                  Password
                </label>
              </div>

              <div className="relative">

                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#111629] px-4 py-3.5 pr-16 text-white outline-none transition placeholder:text-slate-600 focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-violet-300 hover:text-white"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>

              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-3.5 font-semibold text-white shadow-lg shadow-violet-600/20 transition hover:scale-[1.01] hover:from-violet-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign in →'}
            </button>

          </form>

          {/* Create Account Link */}
          <div className="mt-6 text-center">
            <p className="text-sm text-slate-400">
              Don't have an account?{' '}
              <Link
                to="/register"
                className="font-semibold text-violet-400 transition hover:text-violet-300"
              >
                Create Account
              </Link>
            </p>
          </div>

          <div className="mt-7 border-t border-white/10 pt-6 text-center">
            <p className="text-xs leading-5 text-slate-500">
              Your personal AI interview preparation workspace.
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}
