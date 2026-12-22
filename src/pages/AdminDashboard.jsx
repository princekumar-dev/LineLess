import { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Plus,
  Play,
  CheckCircle2,
  SkipForward,
  Power,
  BarChart3,
  Users,
  Layers,
  Edit3,
  RefreshCw,
  QrCode,
  Download,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import apiClient from '../utils/apiClient.js';
import { getUser } from '../utils/auth.js';
import { useToast } from '../components/ToastContext.jsx';

// SCRUM-8, SCRUM-3, SCRUM-11: Admin Dashboard (Active Queues, Call Next, Complete, Skip, Services CRUD, Analytics, Users)
export default function AdminDashboard() {
  const toast = useToast();
  const currentUser = getUser();
  const isAdmin = currentUser?.role === 'admin';

  const [tab, setTab] = useState('queues');
  const [queues, setQueues] = useState([]);
  const [services, setServices] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [counterLabel, setCounterLabel] = useState('Counter 1');
  const [checkinCode, setCheckinCode] = useState('');

  const [showServiceForm, setShowServiceForm] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [svcForm, setSvcForm] = useState({
    name: '',
    code: '',
    category: 'Administration',
    location: '',
    description: '',
    avgServiceMinutes: 5,
    activeCounters: 1,
    openingHours: '09:00 AM - 05:00 PM',
  });

  const loadQueues = useCallback(async () => {
    const res = await apiClient.get('/api/admin/queues');
    setQueues(res.queues || []);
  }, []);

  const loadServices = useCallback(async () => {
    const res = await apiClient.get('/api/services?includeDisabled=true');
    setServices(res.services || []);
  }, []);

  const loadAnalytics = useCallback(async () => {
    const res = await apiClient.get('/api/admin/analytics');
    setAnalytics(res);
  }, []);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    const res = await apiClient.get('/api/users');
    setUsers(res.users || []);
  }, [isAdmin]);

  const refreshAll = useCallback(async () => {
    try {
      await Promise.all([loadQueues(), loadServices(), loadAnalytics(), loadUsers()]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [loadQueues, loadServices, loadAnalytics, loadUsers, toast]);

  useEffect(() => {
    refreshAll();
    const source = new EventSource(apiClient.streamUrl('/api/queues/stream'));
    ['token_joined', 'token_called', 'token_completed', 'token_skipped', 'token_cancelled', 'service_updated'].forEach(
      (evt) => source.addEventListener(evt, () => {
        loadQueues().catch(() => {});
        loadAnalytics().catch(() => {});
      })
    );
    return () => source.close();
  }, [refreshAll, loadQueues, loadAnalytics]);

  // SCRUM-38: Call Next Token
  const handleCallNext = async (serviceId) => {
    try {
      const res = await apiClient.post(`/api/admin/services/${serviceId}/call-next`, { counterLabel });
      toast.success(`Called token ${res.token.tokenNumber} to ${counterLabel}.`);
      loadQueues();
      loadAnalytics();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // SCRUM-39: Complete Token (auto-advances next waiting token!)
  const handleComplete = async (tokenId, tokenNumber) => {
    try {
      const res = await apiClient.post(`/api/admin/tokens/${tokenId}/complete`, { autoAdvance: true });
      if (res.autoCalledToken) {
        toast.success(`Completed ${tokenNumber} → Auto-called ${res.autoCalledToken.tokenNumber}!`);
      } else {
        toast.success(`Completed ${tokenNumber}.`);
      }
      loadQueues();
      loadAnalytics();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // SCRUM-40: Skip Token
  const handleSkip = async (tokenId, tokenNumber) => {
    try {
      await apiClient.post(`/api/admin/tokens/${tokenId}/skip`);
      toast.info(`Skipped ${tokenNumber}.`);
      loadQueues();
      loadAnalytics();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // SCRUM-19 & SCRUM-21: Add / Update Service
  const openCreateService = () => {
    setEditingService(null);
    setSvcForm({
      name: '',
      code: '',
      category: 'Administration',
      location: '',
      description: '',
      avgServiceMinutes: 5,
      activeCounters: 1,
      openingHours: '09:00 AM - 05:00 PM',
    });
    setShowServiceForm(true);
  };

  const openEditService = (svc) => {
    setEditingService(svc);
    setSvcForm({
      name: svc.name,
      code: svc.code,
      category: svc.category,
      location: svc.location || '',
      description: svc.description || '',
      avgServiceMinutes: svc.avgServiceMinutes,
      activeCounters: svc.activeCounters,
      openingHours: svc.openingHours || '09:00 AM - 05:00 PM',
    });
    setShowServiceForm(true);
  };

  const handleServiceSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingService) {
        await apiClient.put(`/api/services/${editingService.id}`, svcForm);
        toast.success(`Updated ${svcForm.name}.`);
      } else {
        await apiClient.post('/api/services', svcForm);
        toast.success(`Added service ${svcForm.name}.`);
      }
      setShowServiceForm(false);
      loadServices();
      loadQueues();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // SCRUM-22: Toggle Service Active/Disabled
  const handleToggleService = async (svc) => {
    try {
      await apiClient.patch(`/api/services/${svc.id}/toggle`, { isActive: !svc.isActive });
      toast.success(`${svc.name} ${svc.isActive ? 'disabled' : 'enabled'}.`);
      loadServices();
      loadQueues();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // SCRUM-11: Update user role / active status
  const handleRoleChange = async (userId, role) => {
    try {
      await apiClient.patch(`/api/users/${userId}/role`, { role });
      toast.success('User role updated.');
      loadUsers();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleStatusToggle = async (user) => {
    try {
      await apiClient.patch(`/api/users/${user.id}/status`, { isActive: !user.isActive });
      toast.success(`User ${user.isActive ? 'deactivated' : 'reactivated'}.`);
      loadUsers();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleQuickCheckin = async (e) => {
    e.preventDefault();
    if (!checkinCode.trim()) return;
    try {
      const res = await apiClient.post('/api/admin/tokens/checkin', {
        tokenNumber: checkinCode.trim(),
        counterLabel,
      });
      toast.success(res.message);
      setCheckinCode('');
      loadQueues();
      loadAnalytics();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExportCsv = async () => {
    try {
      const token = localStorage.getItem('lineless_token');
      const res = await fetch('/api/admin/analytics/export.csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lineless-analytics.csv';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Analytics CSV downloaded!');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleCounter = async (service, label) => {
    const current = Array.isArray(service.openCounters) && service.openCounters.length > 0 ? service.openCounters : ['Counter 1'];
    const next = current.includes(label) ? current.filter((c) => c !== label) : [...current, label];
    if (next.length === 0) {
      toast.info('At least 1 counter must remain open.');
      return;
    }
    try {
      await apiClient.patch(`/api/admin/services/${service.id}/counters`, { openCounters: next });
      toast.success(`${service.code} open counters: ${next.join(', ')}`);
      loadQueues();
      loadServices();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const tabs = [
    { id: 'queues', label: 'Queue Control', icon: LayoutDashboard },
    { id: 'services', label: 'Services', icon: Layers },
    { id: 'analytics', label: 'Reports & Analytics', icon: BarChart3 },
    ...(isAdmin ? [{ id: 'users', label: 'Users', icon: Users }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#26363A]">Admin & Queue Control</h1>
          <p className="text-sm text-slate-500">Call next tokens, manage campus services, and review live analytics.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleQuickCheckin} className="flex items-center gap-1.5">
            <div className="relative">
              <QrCode className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#387E89]" />
              <input
                type="text"
                value={checkinCode}
                onChange={(e) => setCheckinCode(e.target.value.toUpperCase())}
                className="ll-input w-32 pl-8 py-2 text-xs uppercase font-mono"
                placeholder="FEE-001"
                title="Scan QR or type token number for instant check-in"
              />
            </div>
            <button type="submit" className="ll-btn-primary py-2 px-3 text-xs">
              Check-In
            </button>
          </form>
          <input
            type="text"
            value={counterLabel}
            onChange={(e) => setCounterLabel(e.target.value)}
            className="ll-input w-28 py-2 text-xs"
            placeholder="Counter"
            title="Counter label used when calling next token"
          />
          <button type="button" onClick={refreshAll} className="ll-btn-secondary py-2 px-3 text-xs">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white/80 backdrop-blur-sm border border-[#E5EAE7] p-1.5 w-fit">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all duration-200 ${
              tab === id ? 'll-gradient-teal text-white shadow-sm' : 'text-[#26363A]/75 hover:bg-[#EAF6F4]/60 hover:text-[#387E89]'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="ll-card h-56 ll-shimmer" />
      ) : (
        <>
          {/* QUEUE CONTROL (SCRUM-37, 38, 39, 40) */}
          {tab === 'queues' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {queues.map(({ service, serving, waiting }) => (
                <div key={service.id} className="ll-card-hover overflow-hidden p-5 space-y-4">
                  <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] ll-gradient-bar opacity-80" />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#387E89]/10 px-2 py-0.5 text-[11px] font-bold text-[#387E89]">
                          {service.code}
                        </span>
                        {!service.isActive && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                            DISABLED
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1 text-lg font-bold text-[#26363A]">{service.name}</h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        {['Counter 1', 'Counter 2', 'Counter 3'].map((cLabel) => {
                          const openList = Array.isArray(service.openCounters) && service.openCounters.length > 0 ? service.openCounters : ['Counter 1'];
                          const isOpen = openList.includes(cLabel);
                          return (
                            <button
                              key={cLabel}
                              type="button"
                              onClick={() => handleToggleCounter(service, cLabel)}
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold border transition ${
                                isOpen
                                  ? 'bg-[#EAF6F4] border-[#66C7C0]/60 text-[#2D6D76]'
                                  : 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                              }`}
                            >
                              {cLabel.replace('Counter ', 'C')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={waiting.length === 0 || !service.isActive}
                      onClick={() => handleCallNext(service.id)}
                      className="ll-btn-primary py-2 px-3.5 text-xs shrink-0"
                    >
                      <Play className="h-3.5 w-3.5" /> Call Next ({waiting.length})
                    </button>
                  </div>

                  {/* Currently Serving */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Currently Serving</div>
                    {serving.length === 0 ? (
                      <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-400">No token currently serving.</div>
                    ) : (
                      serving.map((tok) => (
                        <div
                          key={tok.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5"
                        >
                          <div>
                            <span className="text-base font-extrabold text-[#26363A]">{tok.tokenNumber}</span>
                            <span className="ml-2 text-xs text-slate-600">
                              {tok.student?.name || 'Student'} • {tok.counterLabel}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleComplete(tok.id, tok.tokenNumber)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSkip(tok.id, tok.tokenNumber)}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
                            >
                              <SkipForward className="h-3.5 w-3.5" /> Skip
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Waiting List */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Waiting ({waiting.length})
                    </div>
                    {waiting.length === 0 ? (
                      <div className="text-xs text-slate-400">Queue is empty.</div>
                    ) : (
                      <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100">
                        {waiting.map((tok, i) => (
                          <div key={tok.id} className="flex items-center justify-between px-3 py-2 text-xs">
                            <div>
                              <span className="font-bold text-slate-400 mr-2">#{i + 1}</span>
                              <span className="font-bold text-[#26363A]">{tok.tokenNumber}</span>
                              <span className="ml-2 text-slate-500">{tok.student?.name || 'Student'}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSkip(tok.id, tok.tokenNumber)}
                              className="text-amber-600 hover:underline font-semibold"
                            >
                              Skip
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SERVICES CRUD (SCRUM-19, 21, 22) */}
          {tab === 'services' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button type="button" onClick={openCreateService} className="ll-btn-primary text-xs py-2">
                  <Plus className="h-4 w-4" /> Add Campus Service
                </button>
              </div>

              {showServiceForm && (
                <form onSubmit={handleServiceSubmit} className="ll-card p-5 space-y-4">
                  <h3 className="text-base font-bold text-[#26363A]">
                    {editingService ? `Edit ${editingService.name}` : 'New Campus Service'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <input
                      required
                      className="ll-input"
                      placeholder="Service Name"
                      value={svcForm.name}
                      onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
                    />
                    <input
                      required
                      disabled={Boolean(editingService)}
                      className="ll-input uppercase"
                      placeholder="Token Code (e.g. ADM)"
                      value={svcForm.code}
                      onChange={(e) => setSvcForm({ ...svcForm, code: e.target.value })}
                    />
                    <select
                      className="ll-input"
                      value={svcForm.category}
                      onChange={(e) => setSvcForm({ ...svcForm, category: e.target.value })}
                    >
                      {['Administration', 'Academics', 'Library', 'Finance', 'Cafeteria', 'Health', 'Support', 'Other'].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      className="ll-input"
                      placeholder="Location (Building / Room)"
                      value={svcForm.location}
                      onChange={(e) => setSvcForm({ ...svcForm, location: e.target.value })}
                    />
                    <input
                      type="number"
                      min={1}
                      className="ll-input"
                      placeholder="Avg Service Minutes"
                      value={svcForm.avgServiceMinutes}
                      onChange={(e) => setSvcForm({ ...svcForm, avgServiceMinutes: Number(e.target.value) })}
                    />
                    <input
                      type="number"
                      min={1}
                      className="ll-input"
                      placeholder="Active Counters"
                      value={svcForm.activeCounters}
                      onChange={(e) => setSvcForm({ ...svcForm, activeCounters: Number(e.target.value) })}
                    />
                  </div>
                  <input
                    className="ll-input"
                    placeholder="Short description"
                    value={svcForm.description}
                    onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setShowServiceForm(false)} className="ll-btn-secondary py-2 text-xs">
                      Cancel
                    </button>
                    <button type="submit" className="ll-btn-primary py-2 text-xs">
                      {editingService ? 'Save Changes' : 'Create Service'}
                    </button>
                  </div>
                </form>
              )}

              <div className="ll-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Service</th>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Avg Time</th>
                        <th className="px-4 py-3">Counters</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {services.map((svc) => (
                        <tr key={svc.id}>
                          <td className="px-4 py-3 font-semibold text-[#26363A]">{svc.name}</td>
                          <td className="px-4 py-3 font-mono text-xs">{svc.code}</td>
                          <td className="px-4 py-3">{svc.avgServiceMinutes} min</td>
                          <td className="px-4 py-3">{svc.activeCounters}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                svc.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {svc.isActive ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => openEditService(svc)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#387E89] hover:underline"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleService(svc)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-rose-600"
                            >
                              <Power className="h-3.5 w-3.5" /> {svc.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* REPORTS & ANALYTICS (SCRUM-20) */}
          {tab === 'analytics' && analytics && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Total Tokens', value: analytics.summary.totalTokens },
                  { label: 'Completion Rate', value: `${analytics.summary.completionRate}%` },
                  { label: 'Avg Wait Time', value: `${analytics.summary.avgWaitMin} min` },
                  { label: 'Avg Service Time', value: `${analytics.summary.avgServiceMin} min` },
                ].map((kpi) => (
                  <div key={kpi.label} className="ll-card p-4">
                    <div className="text-xs font-semibold text-slate-500">{kpi.label}</div>
                    <div className="mt-1 text-2xl font-extrabold text-[#26363A]">{kpi.value}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="ll-card p-5">
                  <h3 className="text-sm font-bold text-[#26363A] mb-4">Tokens by Campus Service</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.byService}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="code" fontSize={12} />
                        <YAxis fontSize={12} />
                        <Tooltip />
                        <Bar dataKey="completed" fill="#387E89" radius={[6, 6, 0, 0]} name="Completed" />
                        <Bar dataKey="active" fill="#E88B6B" radius={[6, 6, 0, 0]} name="Active" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="ll-card p-5">
                  <h3 className="text-sm font-bold text-[#26363A] mb-4">Peak Queue Hours</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.peakHours}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="hour" fontSize={11} />
                        <YAxis fontSize={12} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#48B0A8" radius={[6, 6, 0, 0]} name="Tokens Joined" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
              {/* Lightweight Online Time-Model Insights (Auto-Learned EWMA + Peak Hours) */}
              <div className="ll-card overflow-hidden">
                <div aria-hidden="true" className="h-[2.5px] w-full ll-gradient-bar" />
                <div className="px-5 py-4 border-b border-[#E5EAE7]/70 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold ll-gradient-text">Real-Time Auto-Learned Time Model</h3>
                    <p className="text-[11.5px] text-slate-500">
                      Lightweight EWMA + day/hour model automatically replaces manual avg time as tokens complete.
                    </p>
                  </div>
                  <button type="button" onClick={handleExportCsv} className="ll-btn-secondary py-1.5 px-3 text-xs">
                    <Download className="h-3.5 w-3.5 text-[#387E89]" /> Export CSV
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/80 uppercase text-[10.5px] font-bold text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-3">Service</th>
                        <th className="px-4 py-3">Manual Avg</th>
                        <th className="px-4 py-3">Auto-Learned</th>
                        <th className="px-4 py-3">Peak Hour</th>
                        <th className="px-4 py-3">Quietest</th>
                        <th className="px-4 py-3">Trend</th>
                        <th className="px-4 py-3">Model</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.byService.map((row) => (
                        <tr key={row.code}>
                          <td className="px-4 py-3 font-bold text-[#26363A]">{row.name}</td>
                          <td className="px-4 py-3 text-slate-400">{row.manualAvgMin}m</td>
                          <td className="px-4 py-3 font-extrabold text-[#387E89]">
                            {row.model?.effectiveServiceMinutes ?? row.manualAvgMin}m
                            {row.model?.autoLearned && <span className="ml-1 text-[10px] text-emerald-600">AUTO</span>}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{row.model?.peakHourLabel || 'Collecting...'}</td>
                          <td className="px-4 py-3 text-slate-600">{row.model?.quietestHourLabel || '—'}</td>
                          <td className="px-4 py-3 capitalize font-semibold">
                            <span
                              className={
                                row.model?.trend === 'faster'
                                  ? 'text-emerald-600'
                                  : row.model?.trend === 'slower'
                                  ? 'text-amber-600'
                                  : 'text-slate-500'
                              }
                            >
                              {row.model?.trend || 'steady'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                row.model?.modelStatus === 'trained'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : row.model?.modelStatus === 'warming'
                                  ? 'bg-teal-50 text-teal-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {row.model?.modelStatus || 'learning'} ({row.model?.sampleCount || 0})
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* USER MANAGEMENT (SCRUM-11) */}
          {tab === 'users' && isAdmin && (
            <div className="ll-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3 font-semibold text-[#26363A]">{u.name}</td>
                        <td className="px-4 py-3 text-slate-500">{u.email}</td>
                        <td className="px-4 py-3">
                          <select
                            className="rounded-lg border border-slate-200 text-xs py-1 px-2"
                            value={u.role}
                            onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          >
                            <option value="student">student</option>
                            <option value="staff">staff</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              u.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                            }`}
                          >
                            {u.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleStatusToggle(u)}
                            className="text-xs font-semibold text-slate-600 hover:text-[#387E89]"
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
