'use client';

import { Button, IconButton } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Form';
import { useAuth } from '@/contexts/AuthContext';
import { Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';

export default function SignInPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading: isCheckingSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isCheckingSession && isAuthenticated) router.replace('/dashboard');
  }, [isAuthenticated, isCheckingSession, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    const result = await login(email, password);
    if (result.success) {
      router.replace('/dashboard');
    } else {
      setError(result.error || 'Invalid credentials.');
    }
    setIsLoading(false);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-2xl border border-line bg-surface p-2.5 shadow-card">
            <img src="/kuet-logo.png" alt="KUET" className="h-full w-full object-contain" />
          </span>
          <h1 className="mt-5 text-xl font-semibold text-ink">KUET CSE Interface</h1>
          <p className="mt-1 text-sm text-ink-muted">Department of Computer Science &amp; Engineering</p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-6 shadow-card">
          <h2 className="text-[15px] font-semibold text-ink">Sign in</h2>
          <p className="mt-0.5 text-sm text-ink-muted">Use your department account.</p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            {error && <Alert tone="danger">{error}</Alert>}
            <Input
              label="Email"
              type="email"
              icon={Mail}
              autoComplete="username"
              placeholder="name@cse.kuet.ac.bd"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={isLoading}
            />
            <div className="relative">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-10"
                required
                disabled={isLoading}
              />
              <IconButton
                label={showPassword ? 'Hide password' : 'Show password'}
                icon={showPassword ? EyeOff : Eye}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute bottom-0.5 right-0.5"
              />
            </div>
            <Button type="submit" size="lg" icon={LogIn} loading={isLoading} className="w-full" disabled={!email || !password}>
              Sign in
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-ink-subtle">
          On the department PC the dashboard opens automatically; this page is only needed elsewhere.
        </p>
      </div>
    </main>
  );
}
