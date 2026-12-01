import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthProvider, useAuth } from './AuthContext';

function AuthenticationStatus() {
  const { isAuthenticated } = useAuth();
  return <span>{isAuthenticated ? 'Authenticated' : 'Signed out'}</span>;
}

describe('AuthProvider session expiry', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('clears an active session when its expiry time is reached', () => {
    const expiresAt = new Date(Date.now() + 1_000).toISOString();
    sessionStorage.setItem('threatnexus.session', 'A'.repeat(43));
    sessionStorage.setItem('threatnexus.sessionExpiry', expiresAt);

    render(
      <AuthProvider>
        <AuthenticationStatus />
      </AuthProvider>,
    );
    expect(screen.getByText('Authenticated')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1_000));

    expect(screen.getByText('Signed out')).toBeInTheDocument();
    expect(sessionStorage.getItem('threatnexus.session')).toBeNull();
  });
});
