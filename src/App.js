import React, { useState, useEffect, useCallback, useRef } from 'react';
import './App.css';

const API_BASE = process.env.REACT_APP_API_URL || '';

// ─── Status Badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const map = {
    Pending: { cls: 'badge--pending', icon: '⏳', label: 'Pending' },
    Processing: { cls: 'badge--processing', icon: '⚙️', label: 'Processing' },
    Completed: { cls: 'badge--completed', icon: '✅', label: 'Completed' },
    Failed: { cls: 'badge--failed', icon: '❌', label: 'Failed' },
  };
  const { cls, icon, label } = map[status] || map['Pending'];
  return (
    <span className={`badge ${cls}`}>
      <span className="badge__icon">{icon}</span>
      {label}
      {status === 'Processing' && <span className="badge__pulse" />}
    </span>
  );
}

// ─── Log Viewer ───────────────────────────────────────────────────────────────
function LogViewer({ logs }) {
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  if (!logs?.length) return null;

  return (
    <div className="log-viewer">
      <div className="log-viewer__header">
        <span className="log-viewer__dot" /> Activity Log
      </div>
      <div className="log-viewer__body">
        {logs.map((log, i) => (
          <div key={i} className={`log-line log-line--${log.level}`}>
            <span className="log-line__time">
              {new Date(log.timestamp).toLocaleTimeString()}
            </span>
            <span className="log-line__msg">{log.message}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
}

// ─── Deployment Card ──────────────────────────────────────────────────────────
function DeploymentCard({ deployment, onSelect, isSelected }) {
  return (
    <div
      className={`dep-card ${isSelected ? 'dep-card--selected' : ''}`}
      onClick={() => onSelect(deployment.id || deployment._id)}
    >
      <div className="dep-card__header">
        <span className="dep-card__client">{deployment.clientName}</span>
        <StatusBadge status={deployment.status} />
      </div>
      <div className="dep-card__meta">
        <span className="dep-card__domain">🌐 {deployment.domain}</span>
        <span className="dep-card__image">🐳 {deployment.image}</span>
      </div>
      {deployment.containerId && (
        <div className="dep-card__container">
          Container: <code>{deployment.containerId}</code>
        </div>
      )}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [form, setForm] = useState({ clientName: '', domain: '', image: '' });
  const [submitting, setSubmitting] = useState(false);
  const [deployments, setDeployments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedDep, setSelectedDep] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const pollingRef = useRef(null);

  // ── Fetch all deployments for the dashboard ──
  const fetchAll = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/deployments`);
      const data = await res.json();
      if (data.success) setDeployments(data.deployments);
    } catch (_) {}
  }, []);

  // ── Fetch single deployment (for live status panel) ──
  const fetchOne = useCallback(async (id) => {
    try {
      const res = await fetch(`${API_BASE}/api/status/${id}`);
      const data = await res.json();
      if (data.success) {
        setSelectedDep(data.deployment);
        // Update the card in the list too
        setDeployments((prev) =>
          prev.map((d) =>
            (d._id || d.id) === id ? { ...d, ...data.deployment } : d
          )
        );
        // Stop polling once terminal state reached
        if (['Completed', 'Failed'].includes(data.deployment.status)) {
          clearInterval(pollingRef.current);
        }
      }
    } catch (_) {}
  }, []);

  // ── Initial load + refresh every 10s ──
  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 10000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  // ── Poll selected deployment every 3s for live updates ──
  useEffect(() => {
    clearInterval(pollingRef.current);
    if (!selectedId) { setSelectedDep(null); return; }
    fetchOne(selectedId);
    pollingRef.current = setInterval(() => fetchOne(selectedId), 3000);
    return () => clearInterval(pollingRef.current);
  }, [selectedId, fetchOne]);

  // ── Form submit ──
  const handleDeploy = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!form.clientName || !form.domain || !form.image) {
      setError('All fields are required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/deploy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);

      setSuccess(`Deployment queued! Tracking ID: ${data.deploymentId}`);
      setForm({ clientName: '', domain: '', image: '' });
      setSelectedId(data.deploymentId);
      await fetchAll();
    } catch (err) {
      setError(err.message || 'Failed to queue deployment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app">
      {/* ── Header ── */}
      <header className="app__header">
        <div className="app__header-inner">
          <div className="app__logo">
            <span className="app__logo-icon">⚡</span>
            <span className="app__logo-text">DeployPanel</span>
          </div>
          <div className="app__header-sub">Hosting Control Center</div>
        </div>
      </header>

      <main className="app__main">
        {/* ── LEFT: Form ── */}
        <section className="panel panel--form">
          <h2 className="panel__title">
            <span className="panel__title-num">01</span>
            New Client Onboarding
          </h2>

          <form className="form" onSubmit={handleDeploy}>
            <div className="form__group">
              <label className="form__label" htmlFor="clientName">
                Client Name
              </label>
              <input
                id="clientName"
                className="form__input"
                type="text"
                placeholder="e.g. Acme Corp"
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                disabled={submitting}
              />
            </div>

            <div className="form__group">
              <label className="form__label" htmlFor="domain">
                Domain
              </label>
              <input
                id="domain"
                className="form__input"
                type="text"
                placeholder="e.g. test.ourplatform.com"
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value })}
                disabled={submitting}
              />
            </div>

            <div className="form__group">
              <label className="form__label" htmlFor="image">
                Docker Image
              </label>
              <input
                id="image"
                className="form__input"
                type="text"
                placeholder="e.g. nginx:latest"
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
                disabled={submitting}
              />
            </div>

            {error && <div className="alert alert--error">{error}</div>}
            {success && <div className="alert alert--success">{success}</div>}

            <button className="btn btn--deploy" type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="btn__spinner" />
                  Queuing…
                </>
              ) : (
                <>
                  <span>🚀</span> Deploy
                </>
              )}
            </button>
          </form>

          {/* ── Architecture Note ── */}
          <div className="arch-note">
            <div className="arch-note__title">Pipeline</div>
            <div className="arch-note__steps">
              <div className="arch-step">
                <span>1</span> POST /api/deploy → MongoDB (Pending)
              </div>
              <div className="arch-step">
                <span>2</span> BullMQ job pushed to Redis queue
              </div>
              <div className="arch-step">
                <span>3</span> Worker: SSM → Docker on EC2
              </div>
              <div className="arch-step">
                <span>4</span> Worker: Lambda InvokeCommand
              </div>
              <div className="arch-step">
                <span>5</span> Status polled every 3s
              </div>
            </div>
          </div>
        </section>

        {/* ── RIGHT: Dashboard ── */}
        <section className="panel panel--dashboard">
          <h2 className="panel__title">
            <span className="panel__title-num">02</span>
            Live Deployments
            <span className="panel__live-dot" />
          </h2>

          {deployments.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__icon">📭</div>
              <div>No deployments yet. Submit a form to get started.</div>
            </div>
          ) : (
            <div className="dep-list">
              {deployments.map((d) => (
                <DeploymentCard
                  key={d._id || d.id}
                  deployment={d}
                  onSelect={setSelectedId}
                  isSelected={selectedId === (d._id || d.id)}
                />
              ))}
            </div>
          )}

          {/* ── Status Detail Panel ── */}
          {selectedDep && (
            <div className="detail-panel">
              <div className="detail-panel__header">
                <div>
                  <div className="detail-panel__name">{selectedDep.clientName}</div>
                  <div className="detail-panel__domain">{selectedDep.domain}</div>
                </div>
                <StatusBadge status={selectedDep.status} />
              </div>

              <div className="detail-panel__meta">
                <div>
                  <span className="detail-panel__meta-label">Image</span>
                  <code>{selectedDep.image}</code>
                </div>
                {selectedDep.containerId && (
                  <div>
                    <span className="detail-panel__meta-label">Container</span>
                    <code>{selectedDep.containerId}</code>
                  </div>
                )}
                {selectedDep.lambdaRequestId && (
                  <div>
                    <span className="detail-panel__meta-label">Lambda ReqID</span>
                    <code>{selectedDep.lambdaRequestId}</code>
                  </div>
                )}
              </div>

              {selectedDep.errorMessage && (
                <div className="alert alert--error" style={{ marginTop: '1rem' }}>
                  {selectedDep.errorMessage}
                </div>
              )}

              <LogViewer logs={selectedDep.logs} />
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
