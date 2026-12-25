export default function AdminDashboard({ overview }) {
  if (!overview) return null;
  return (
    <div className="profile-grid">
      <div className="profile-stat"><b>{overview.totalUsers}</b><span>Total users</span></div>
      <div className="profile-stat"><b>{overview.totalAdmins}</b><span>Administrators</span></div>
      <div className="profile-stat"><b>{overview.disabledUsers}</b><span>Paused accounts</span></div>
    </div>
  );
}
