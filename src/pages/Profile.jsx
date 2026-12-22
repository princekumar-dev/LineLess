import { useState } from 'react';
import { User, Save } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { getUser, getToken, setAuth, getRoleLabel } from '../utils/auth.js';
import { useToast } from '../components/ToastContext.jsx';

export default function Profile() {
  const toast = useToast();
  const current = getUser();
  const [form, setForm] = useState({
    name: current?.name || '',
    studentId: current?.studentId || '',
    department: current?.department || '',
    phoneNumber: current?.phoneNumber || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiClient.patch('/api/users/me', form);
      setAuth(getToken(), res.user);
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl">
      <div className="ll-card overflow-hidden p-6 sm:p-8">
        <div aria-hidden="true" className="absolute top-0 inset-x-0 h-[3px] ll-gradient-bar" />
        <div className="flex items-center gap-4 mb-6">
          <div className="h-14 w-14 rounded-2xl p-[2px] ll-pulse-rim">
            <div className="flex h-full w-full items-center justify-center rounded-[14px] ll-gradient-teal text-white">
              <User className="h-7 w-7" />
            </div>
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#26363A]">{current?.name}</h1>
            <p className="text-sm text-slate-500">
              {current?.email} • <span className="font-semibold text-[#387E89]">{getRoleLabel(current?.role)}</span>
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">Full Name</label>
            <input
              type="text"
              required
              className="ll-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Student ID</label>
              <input
                type="text"
                className="ll-input"
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">Department</label>
              <input
                type="text"
                className="ll-input"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">Phone Number</label>
            <input
              type="text"
              className="ll-input"
              value={form.phoneNumber}
              onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
            />
          </div>
          <button type="submit" disabled={saving} className="ll-btn-primary">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}
