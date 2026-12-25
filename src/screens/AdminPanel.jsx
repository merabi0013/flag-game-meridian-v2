import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthContext } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { fetchOverview, fetchUsers, setUserStatus, deleteUser, fetchAuditLog, AdminApiError } from '../utils/adminApi';
import AdminDashboard from '../components/admin/AdminDashboard';
import UserTable from '../components/admin/UserTable';
import AuditLogList from '../components/admin/AuditLogList';

/**
 * IMPORTANT: everything in this component is UX convenience, not
 * security. Hiding the "Administrative Panel" link for non-admins
 * (Profile.jsx) and showing "Access denied" here if user.isAdmin is
 * false are both purely cosmetic — the actual boundary is
 * server/middleware/requireAdmin.js, which independently re-checks
 * req.user.is_admin from the database on every /api/admin/* request
 * regardless of what this component thinks. If someone bypasses this
 * component entirely and calls the API directly, they get exactly the
 * same 401/403 a browser would.
 */
export default function AdminPanel() {
  const { user, checked } = useAuthContext();
  const showToast = useToast();

  const [accessDenied, setAccessDenied] = useState(false);
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [auditEntries, setAuditEntries] = useState([]);

  const handleApiError = useCallback((err) => {
    if (err instanceof AdminApiError && (err.status === 401 || err.status === 403)) {
      setAccessDenied(true);
      return true;
    }
    return false;
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      setOverview(await fetchOverview());
    } catch (err) {
      if (!handleApiError(err)) showToast('Could not load the dashboard overview.');
    }
  }, [handleApiError, showToast]);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const data = await fetchUsers({ search, page, pageSize: 20 });
      setUsers(data.users);
      setPagination(data.pagination);
    } catch (err) {
      if (!handleApiError(err)) showToast('Could not load the user list.');
    } finally {
      setLoadingUsers(false);
    }
  }, [search, page, handleApiError, showToast]);

  const loadAuditLog = useCallback(async () => {
    try {
      const data = await fetchAuditLog(15);
      setAuditEntries(data.entries);
    } catch (err) {
      handleApiError(err);
    }
  }, [handleApiError]);

  // Client-side gate is UX only (see the block comment above) — but there
  // is no reason to even attempt the calls if we already know the
  // signed-in user isn't flagged as an admin.
  useEffect(() => {
    if (!checked) return;
    if (!user || !user.isAdmin) {
      setAccessDenied(true);
      return;
    }
    loadOverview();
    loadAuditLog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, user]);

  useEffect(() => {
    if (!checked || !user || !user.isAdmin) return;
    loadUsers();
  }, [checked, user, loadUsers]);

  async function handleSetStatus(id, status) {
    try {
      await setUserStatus(id, status);
      showToast(status === 'disabled' ? 'Account paused.' : 'Account resumed.');
      await Promise.all([loadUsers(), loadOverview(), loadAuditLog()]);
    } catch (err) {
      if (!handleApiError(err)) showToast(err.message || 'Could not change this account.');
    }
  }

  async function handleDelete(id) {
    try {
      await deleteUser(id);
      showToast('User deleted.');
      await Promise.all([loadUsers(), loadOverview(), loadAuditLog()]);
    } catch (err) {
      if (!handleApiError(err)) showToast(err.message || 'Could not delete user.');
    }
  }

  if (accessDenied) {
    return (
      <main className="admin-shell">
        <div className="container admin-denied">
          <h2>Administrator access required</h2>
          <p>This page is restricted to administrators.</p>
          <Link to="/profile" className="btn btn-primary" style={{ marginTop: 16 }}>
            Back to profile
          </Link>
        </div>
      </main>
    );
  }

  if (!checked || !user) {
    return (
      <main className="admin-shell">
        <div className="container state-block">
          <div className="spinner" />
        </div>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <div className="container">
        <section className="admin-section">
          <h2>Administrative Panel</h2>
          <p className="panel-sub">Pause or remove accounts.</p>
          <AdminDashboard overview={overview} />
        </section>

        <section className="admin-section">
          <h2>Accounts</h2>
          <div className="panel" style={{ marginBottom: 16 }}>
            {loadingUsers ? (
              <div className="spinner" />
            ) : (
              <UserTable
                users={users}
                pagination={pagination}
                search={search}
                onSearchChange={(v) => { setSearch(v); setPage(1); }}
                onPageChange={setPage}
                onSetStatus={handleSetStatus}
                onDeleteUser={handleDelete}
                currentUserId={user.id}
              />
            )}
          </div>
        </section>

        <section className="admin-section">
          <h2>Recent admin activity</h2>
          <AuditLogList entries={auditEntries} />
        </section>
      </div>
    </main>
  );
}
