import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LoginPage from './LoginPage';
import { AuthProvider } from '../auth/AuthContext';
import { ApiError } from '../api';

const loginMock = vi.hoisted(() => vi.fn());

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...actual,
    login: loginMock,
  };
});

function renderLogin() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/overview" element={<h1>Overview</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    loginMock.mockReset();
  });

  it('validates missing credentials', () => {
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email and password.');
  });

  it('stores a session and redirects after successful login', async () => {
    loginMock.mockResolvedValue({
      accessToken: 'A'.repeat(43),
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    renderLogin();

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'Person@Example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument(),
    );
    expect(sessionStorage.getItem('threatnexus.session')).toBe('A'.repeat(43));
  });

  it('shows a non-revealing authentication error', async () => {
    loginMock.mockRejectedValue(
      new ApiError('UNAUTHENTICATED', 'The email or password is invalid.'),
    );
    renderLogin();

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'person@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('The email or password is invalid.'),
    );
  });
});
