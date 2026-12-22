import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { useToast } from '../components/ToastContext.jsx';

// SCRUM-13: Forgot & Reset Password
export default function ForgotPassword() {
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState('request');
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiClient.post('/api/auth/forgot-password', { email });
      toast.success(res.message);
      if (res.resetToken) setResetToken(res.resetToken);
      setStep('reset');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiClient.post('/api/auth/reset-password', { email, resetToken, newPassword });
      toast.success(res.message);
      navigate('/login');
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
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl ll-gradient text-white shadow-sm">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold ll-gradient-text">
            {step === 'request' ? 'Forgot password?' : 'Set a new password'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {step === 'request'
              ? 'Enter your email to generate a 15-minute reset token.'
              : 'Paste your reset token and choose a new password.'}
          </p>
        </div>

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-4">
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
            <button type="submit" disabled={loading} className="ll-btn-gradient w-full">
              {loading ? 'Generating token...' : 'Send reset token'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Reset Token</label>
              <input
                type="text"
                required
                className="ll-input font-mono text-xs"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste reset token"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">New Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  className="ll-input pl-10 pr-10"
                  placeholder="Minimum 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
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
            <button type="submit" disabled={loading} className="ll-btn-primary w-full">
              {loading ? 'Resetting...' : 'Reset password'}
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-sm text-slate-500">
          <Link to="/login" className="font-semibold text-[#387E89] hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
