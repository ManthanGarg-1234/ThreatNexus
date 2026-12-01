import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import NewScanPage from './pages/NewScanPage';
import ScanDetailPage from './pages/ScanDetailPage';
import ScanHistoryPage from './pages/ScanHistoryPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

export default function App() {
  const { isAuthenticated, notice } = useAuth();

  return (
    <>
      {notice && (
        <div className="app-notice" role="status">
          {notice}
        </div>
      )}
      <Routes>
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to="/overview" replace /> : <LoginPage />}
        />
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/overview" replace />} />
          <Route path="/overview" element={<DashboardPage />} />
          <Route path="/scans" element={<ScanHistoryPage />} />
          <Route path="/scans/new" element={<NewScanPage />} />
          <Route path="/scans/:scanId" element={<ScanDetailPage />} />
        </Route>
        <Route
          path="*"
          element={<Navigate to={isAuthenticated ? '/overview' : '/login'} replace />}
        />
      </Routes>
    </>
  );
}
