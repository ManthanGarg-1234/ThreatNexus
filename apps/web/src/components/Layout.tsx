import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, LogOut, Moon, Plus, ScanLine, Sun, Monitor } from 'lucide-react';

import { logout } from '../api';
import { useAuth } from '../auth/AuthContext';

type Theme = 'light' | 'dark' | 'system';

function applyTheme(theme: Theme) {
  const resolved =
    theme === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme;
  document.documentElement.dataset.theme = resolved;
}

export function Layout() {
  const { token, logout: clearSession, setNotice } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem('threatnexus.theme') as Theme) || 'system',
  );

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem('threatnexus.theme', theme);
  }, [theme]);

  useEffect(() => {
    if (theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => applyTheme('system');
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [theme]);

  async function handleLogout() {
    setNotice(null);
    if (token) {
      try {
        await logout(token);
      } catch {
        setNotice('Your local session was cleared, but the server could not confirm revocation.');
      }
    }
    clearSession();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Activity size={20} />
          </div>
          <div>
            <strong>THREATNEXUS</strong>
            <span>DIGITAL INTELLIGENCE</span>
          </div>
        </div>
        <nav aria-label="Primary navigation">
          <NavLink to="/overview">
            <Activity size={18} />
            Overview
          </NavLink>
          <NavLink to="/scans">
            <ScanLine size={18} />
            Scans
          </NavLink>
          <NavLink to="/scans/new">
            <Plus size={18} />
            New Scan
          </NavLink>
        </nav>
        <button className="logout-button" type="button" onClick={handleLogout} aria-label="Logout">
          <LogOut size={18} />
          Logout
        </button>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div>
            <span className="eyebrow">INDIVIDUAL PORTAL</span>
            <h1>Threat intelligence workspace</h1>
          </div>
          <div className="theme-control" role="group" aria-label="Theme selector">
            <button
              className={theme === 'light' ? 'active' : ''}
              onClick={() => setTheme('light')}
              aria-label="Light theme"
              aria-pressed={theme === 'light'}
            >
              <Sun size={16} />
            </button>
            <button
              className={theme === 'dark' ? 'active' : ''}
              onClick={() => setTheme('dark')}
              aria-label="Dark theme"
              aria-pressed={theme === 'dark'}
            >
              <Moon size={16} />
            </button>
            <button
              className={theme === 'system' ? 'active' : ''}
              onClick={() => setTheme('system')}
              aria-label="System theme"
              aria-pressed={theme === 'system'}
            >
              <Monitor size={16} />
            </button>
          </div>
        </header>
        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
