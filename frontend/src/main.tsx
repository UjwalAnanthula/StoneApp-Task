import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Icon } from './components/ui/Icon';
import { ToastProvider } from './components/ui/Toast';
import { JobPage } from './pages/JobPage';
import { JobsPage } from './pages/JobsPage';
import { NewJobPage } from './pages/NewJobPage';
import './index.css';

function AppHeader() {
  // The editor and presentation have their own bars; keep the app header slim and consistent everywhere.
  const { pathname } = useLocation();
  return (
    <header className="app-header no-print">
      <Link to="/" className="brand">
        <span className="brand-mark" aria-hidden="true" />
        Counter Quote
      </Link>
      <nav className="app-nav" aria-label="Main">
        <NavLink to="/" end className={({ isActive }) => (isActive || pathname.startsWith('/jobs/') ? 'active' : '')}>
          Jobs
        </NavLink>
      </nav>
      {pathname !== '/' && (
        <Link to="/jobs/new" className="btn btn-primary btn-sm">
          <Icon name="plus" />
          New job
        </Link>
      )}
    </header>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
      <BrowserRouter>
        <AppHeader />
        <main>
          <Routes>
            <Route path="/" element={<JobsPage />} />
            <Route path="/jobs/new" element={<NewJobPage />} />
            <Route path="/jobs/:id" element={<JobPage />} />
          </Routes>
        </main>
      </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
