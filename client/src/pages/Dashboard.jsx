import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api.js';

const budgets = [
  'Below ₹25,000',
  '₹25,000–₹50,000',
  '₹50,000–₹1,00,000',
  'Above ₹1,00,000'
];
const statuses = ['new', 'contacted', 'qualified', 'lost'];

function formatDate(value) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function StatusPill({ status }) {
  return <span className={`status-pill status-${status}`}>{status}</span>;
}

export default function Dashboard() {
  const [leads, setLeads] = useState([]);
  const [search, setSearch] = useState('');
  const [budget, setBudget] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [exporting, setExporting] = useState(false);
  const navigate = useNavigate();

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (budget) params.budget = budget;
      const response = await api.get('/api/admin/leads', { params });
      setLeads(response.data.leads);
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        navigate('/admin/login', { replace: true });
        return;
      }
      setError(requestError.response?.data?.error || 'Could not load leads. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [search, budget, navigate]);

  useEffect(() => {
    const timer = window.setTimeout(fetchLeads, 250);
    return () => window.clearTimeout(timer);
  }, [fetchLeads]);

  const selectedLead = useMemo(
    () => leads.find((lead) => lead._id === selectedLeadId) || null,
    [leads, selectedLeadId]
  );

  async function changeStatus(leadId, nextStatus) {
    setUpdatingId(leadId);
    setError('');
    try {
      const response = await api.patch(`/api/admin/leads/${leadId}/status`, { status: nextStatus });
      setLeads((current) => current.map((lead) => lead._id === leadId ? response.data.lead : lead));
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not update this lead.');
    } finally {
      setUpdatingId('');
    }
  }

  async function exportCsv() {
    setExporting(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (budget) params.budget = budget;
      const response = await api.get('/api/admin/leads/export.csv', { params, responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8;' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'leaddesk-leads.csv';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  }

  async function logout() {
    try {
      await api.post('/api/admin/logout');
    } finally {
      navigate('/admin/login', { replace: true });
    }
  }

  return (
    <div className="workspace-shell">
      <aside className="sidebar">
        <Link to="/" className="brand-lockup sidebar-brand"><span className="brand-mark">L</span><span>LeadDesk</span></Link>
        <div className="sidebar-label">WORKSPACE</div>
        <div className="sidebar-link active"><span className="nav-icon">▤</span><span>Leads</span><span className="active-indicator" /></div>
        <div className="sidebar-bottom">
          <div className="sidebar-divider" />
          <div className="admin-profile"><div className="admin-avatar">A</div><div><strong>Admin</strong><small>Administrator</small></div></div>
          <button className="logout-button" type="button" onClick={logout}>Sign out <span>↗</span></button>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="workspace-topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>Leads</strong></div>
          <div className="topbar-right"><span className="topbar-label">Lead management</span><div className="topbar-avatar">A</div></div>
        </header>

        <section className="dashboard-content">
          <div className="page-heading-row">
            <div>
              <p className="section-kicker">ENQUIRY MANAGEMENT</p>
              <h1>Leads</h1>
              <p className="page-subtitle">Review enquiries and keep their status up to date.</p>
            </div>
            <button className="secondary-button export-button" onClick={exportCsv} disabled={exporting}>{exporting ? 'Preparing…' : '↓  Export CSV'}</button>
          </div>

          <section className="leads-panel">
            <div className="leads-toolbar">
              <div className="leads-count"><strong>{leads.length}</strong><span>leads shown</span></div>
              <div className="filter-controls">
                <label className="search-control"><span aria-hidden="true">⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or phone" aria-label="Search leads" /></label>
                <select className="filter-select" aria-label="Filter by budget" value={budget} onChange={(event) => setBudget(event.target.value)}>
                  <option value="">All budgets</option>
                  {budgets.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </div>
            </div>

            {error && <div className="notice error dashboard-notice">{error}</div>}

            <div className="table-wrap">
              <table className="leads-table">
                <thead><tr><th>CONTACT</th><th>COMPANY</th><th>BUDGET</th><th>SUBMITTED</th><th>STATUS</th></tr></thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan="5" className="empty-state">Loading leads…</td></tr>
                  ) : leads.length === 0 ? (
                    <tr><td colSpan="5" className="empty-state">No leads match your search.</td></tr>
                  ) : leads.map((lead) => (
                    <tr key={lead._id} className={selectedLeadId === lead._id ? 'selected-row' : ''} onClick={() => setSelectedLeadId(selectedLeadId === lead._id ? null : lead._id)}>
                      <td><div className="contact-cell"><div className="contact-avatar">{lead.name?.trim()?.[0]?.toUpperCase() || 'L'}</div><div><strong>{lead.name}</strong><span>{lead.email}</span><small>{lead.phone}</small></div></div></td>
                      <td className="company-cell">{lead.company || '—'}</td>
                      <td className="budget-cell">{lead.budget}</td>
                      <td className="date-cell">{formatDate(lead.createdAt)}</td>
                      <td onClick={(event) => event.stopPropagation()}>
                        <div className="status-control-wrap">
                          <StatusPill status={lead.status} />
                          <select className="status-select" value={lead.status} disabled={updatingId === lead._id} onChange={(event) => changeStatus(lead._id, event.target.value)} aria-label={`Change status for ${lead.name}`}>
                            {statuses.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer"><span>Sorted by newest first</span><span>Click a lead row to view details</span></div>
          </section>

          {selectedLead && (
            <section className="detail-panel">
              <div className="detail-heading"><div><p className="section-kicker">LEAD DETAILS</p><h2>{selectedLead.name}</h2></div><button className="close-detail" onClick={() => setSelectedLeadId(null)} aria-label="Close lead details">×</button></div>
              <div className="detail-grid">
                <div><span>Email</span><strong>{selectedLead.email}</strong></div>
                <div><span>Phone</span><strong>{selectedLead.phone}</strong></div>
                <div><span>Company</span><strong>{selectedLead.company || '—'}</strong></div>
                <div><span>Budget</span><strong>{selectedLead.budget}</strong></div>
              </div>
              <div className="detail-message"><span>Project details</span><p>{selectedLead.message}</p></div>
              <div className="history-block"><h3>Status history</h3><div className="history-list">{(selectedLead.statusHistory || []).map((entry, index) => <div className="history-item" key={`${entry.status}-${entry.changedAt}-${index}`}><span className="history-dot" /><div><strong>{entry.status}</strong><small>{formatDate(entry.changedAt)}</small></div></div>)}</div></div>
            </section>
          )}
        </section>
      </main>
    </div>
  );
}
