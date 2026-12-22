import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { setAuth } from '../utils/auth.js';
import { useToast } from '../components/ToastContext.jsx';

// SCRUM-10: Student / Staff / Admin Login
export default function Login() {
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiClient.post('/api/auth/login', { email, password });
      setAuth(res.token, res.user);
      toast.success(`Welcome back, ${res.user.name}!`);
      navigate(res.user.role === 'student' ? '/services' : '/admin');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="ll-card overflow-hidden p-6 sm:p-8">
        <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[3px] ll-gradient-bar" />
        <div className="mb-6 text-center">
          <img src="/images/logo.svg" alt="LineLess" className="mx-auto h-10 mb-3" />
          <h1 className="text-2xl font-extrabold ll-gradient-text">Sign in to LineLess</h1>
          <p className="mt-1 text-sm text-slate-500">Skip physical lines with smart campus queues.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">Email address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                className="ll-input pl-10"
                placeholder="you@campus.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-600">Password</label>
              <Link to="/forgot-password" className="text-xs font-semibold text-[#387E89] hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                className="ll-input pl-10 pr-10"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-[#387E89] transition"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="ll-btn-gradient w-full">
            <LogIn className="h-4 w-4" />
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-500">
          New to LineLess?{' '}
          <Link to="/signup" className="font-semibold text-[#387E89] hover:underline">
            Create student account
          </Link>
        </p>
      </div>
    </div>
  );
}
