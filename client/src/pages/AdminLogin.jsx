import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api.js';

export default function AdminLogin() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/api/admin/login', { password });
      navigate('/admin', { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-shell">
      <header className="public-nav login-nav">
        <Link to="/" className="brand-lockup"><span className="brand-mark">L</span><span>LeadDesk</span></Link>
        <Link className="nav-login" to="/">Back to enquiry page</Link>
      </header>
      <section className="login-card">
        <div className="login-icon">L</div>
        <p className="section-kicker">LEADDESK WORKSPACE</p>
        <h1>Welcome back</h1>
        <p className="login-copy">Enter the admin password to manage enquiries.</p>
        <form onSubmit={handleSubmit} className="login-form">
          <label className="field">
            <span>Admin password</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter admin password" autoComplete="current-password" required />
          </label>
          {error && <div className="notice error" role="alert">{error}</div>}
          <button className="primary-button login-button" type="submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">→</span></button>
        </form>
        <p className="login-security"><span className="security-dot" /> Secure administrator access</p>
      </section>
    </main>
  );
}
