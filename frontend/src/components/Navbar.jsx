import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="navbar">
      <Link to="/" className="brand">
        <span className="brand-mark">RK</span>
        RenalScan AI
      </Link>
      {user ? (
        <nav className="nav-links">
          <NavLink to="/upload">Upload Scan</NavLink>
          <NavLink to="/history">History</NavLink>
          <span style={{ color: 'var(--text-muted)' }}>{user.name}</span>
          <button className="btn btn-danger" onClick={handleLogout}>
            Log out
          </button>
        </nav>
      ) : (
        <nav className="nav-links">
          <NavLink to="/login">Log in</NavLink>
          <Link to="/register" className="btn btn-primary">
            Get started
          </Link>
        </nav>
      )}
    </header>
  );
}
