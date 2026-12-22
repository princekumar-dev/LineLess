import { useState } from 'react';
import { User, Save, Calendar, Plus, Trash2 } from 'lucide-react';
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
    classSchedule: current?.classSchedule || [],
  });
  const [newClass, setNewClass] = useState({ label: '', startTime: '11:00', endTime: '12:00' });
  const [saving, setSaving] = useState(false);

  const addClassSlot = () => {
    if (!newClass.label.trim()) return;
    setForm((prev) => ({ ...prev, classSchedule: [...prev.classSchedule, newClass] }));
    setNewClass({ label: '', startTime: '14:00', endTime: '15:00' });
  };

  const removeClassSlot = (idx) => {
    setForm((prev) => ({ ...prev, classSchedule: prev.classSchedule.filter((_, i) => i !== idx) }));
  };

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

          {/* Class Schedule for Clash Warnings */}
          <div className="pt-3 border-t border-[#E5EAE7]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#387E89] mb-2">
              <Calendar className="h-4 w-4" /> My Class Schedule (for Smart Clash Warnings)
            </div>
            <div className="space-y-1.5 mb-2">
              {form.classSchedule.map((c, idx) => (
                <div key={`${c.label}-${idx}`} className="flex items-center justify-between rounded-xl bg-[#F6F9F8] border border-[#E5EAE7] px-3 py-1.5 text-xs">
                  <span>
                    <strong className="text-[#26363A]">{c.label}</strong> • {c.startTime}–{c.endTime}
                  </span>
                  <button type="button" onClick={() => removeClassSlot(idx)} className="text-rose-500 hover:text-rose-700">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Class name (e.g. DBMS)"
                className="ll-input flex-1 min-w-[140px] py-2 text-xs"
                value={newClass.label}
                onChange={(e) => setNewClass({ ...newClass, label: e.target.value })}
              />
              <input
                type="time"
                className="ll-input w-28 py-2 text-xs"
                value={newClass.startTime}
                onChange={(e) => setNewClass({ ...newClass, startTime: e.target.value })}
              />
              <input
                type="time"
                className="ll-input w-28 py-2 text-xs"
                value={newClass.endTime}
                onChange={(e) => setNewClass({ ...newClass, endTime: e.target.value })}
              />
              <button type="button" onClick={addClassSlot} className="ll-btn-secondary py-2 px-3 text-xs">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          <button type="submit" disabled={saving} className="ll-btn-primary">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}
