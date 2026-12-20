import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { ToastProvider } from './lib/toast';
import Landing from './pages/Landing';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import AppLayout from './pages/app/AppLayout';
import Dashboard from './pages/app/Dashboard';
import Accounts from './pages/app/Accounts';
import AccountDetail from './pages/app/AccountDetail';
import Inbox from './pages/app/Inbox';
import Leads from './pages/app/Leads';
import Automations from './pages/app/Automations';
import Workflows from './pages/app/Workflows';
import Stats from './pages/app/Stats';
import Settings from './pages/app/Settings';
import More from './pages/app/More';
import AdminGate from './pages/admin/AdminGate';
import AdminLayout from './pages/admin/AdminLayout';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminUsers from './pages/admin/AdminUsers';
import AdminAccounts from './pages/admin/AdminAccounts';
import AdminAI from './pages/admin/AdminAI';
import AdminRules from './pages/admin/AdminRules';
import AdminLeads from './pages/admin/AdminLeads';
import AdminSubscriptions from './pages/admin/AdminSubscriptions';
import AdminNotifications from './pages/admin/AdminNotifications';
import AdminAnalytics from './pages/admin/AdminAnalytics';
import AdminDatabase from './pages/admin/AdminDatabase';
import AdminSettings from './pages/admin/AdminSettings';

function Protected({ children }: { children: JSX.Element }) {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="h-10 w-10 rounded-full border-2 border-emerald border-t-transparent animate-spin" />
      </div>
    );
  }
  if (!session) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route
            path="/app"
            element={
              <Protected>
                <AppLayout />
              </Protected>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="accounts" element={<Accounts />} />
            <Route path="accounts/:id" element={<AccountDetail />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="leads" element={<Leads />} />
            <Route path="automations" element={<Automations />} />
            <Route path="workflows" element={<Workflows />} />
            <Route path="stats" element={<Stats />} />
            <Route path="settings" element={<Settings />} />
            <Route path="more" element={<More />} />
          </Route>

          <Route path="/admin" element={<AdminGate />}>
            <Route element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="accounts" element={<AdminAccounts />} />
              <Route path="ai" element={<AdminAI />} />
              <Route path="rules" element={<AdminRules />} />
              <Route path="leads" element={<AdminLeads />} />
              <Route path="subscriptions" element={<AdminSubscriptions />} />
              <Route path="notifications" element={<AdminNotifications />} />
              <Route path="analytics" element={<AdminAnalytics />} />
              <Route path="database" element={<AdminDatabase />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </ToastProvider>
  );
}
