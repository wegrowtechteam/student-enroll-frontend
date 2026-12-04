import React, { useState } from 'react';
import { Plus, Trash2, UserCog, Mail, Phone, Briefcase } from 'lucide-react';
import { api } from '../api';

export default function MentorsManager({ mentors, onRefresh, onNotifyToast }) {
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleAddMentor(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.createMentor({ name, department, email, phone });
      setName('');
      setDepartment('');
      setEmail('');
      setPhone('');
      onNotifyToast('success', 'Mentor added successfully!');
      await onRefresh();
    } catch (err) {
      onNotifyToast('error', err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(mentor) {
    if (!window.confirm(`Remove mentor ${mentor.name}?`)) return;
    try {
      await api.deleteMentor(mentor.id);
      onNotifyToast('success', `${mentor.name} removed.`);
      await onRefresh();
    } catch (err) {
      onNotifyToast('error', err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Mentors</h1>
        <p className="text-sm text-slate-500">
          Manage mentors available in the student Check-Out & Daily Work Report dropdown.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add Mentor Form */}
        <div className="lg:col-span-4">
          <form
            onSubmit={handleAddMentor}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
          >
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <UserCog className="w-4 h-4 text-indigo-600" />
              Add New Mentor
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Mentor Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Suresh Babu"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Department / Subject
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Full Stack / Python"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="mentor@company.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Adding...' : 'Add Mentor'}
            </button>
          </form>
        </div>

        {/* Mentor List */}
        <div className="lg:col-span-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {mentors.map((m) => (
              <div
                key={m.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-start justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="font-bold text-slate-900 truncate">{m.name}</div>
                  {m.department && (
                    <div className="text-xs text-indigo-600 font-medium flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{m.department}</span>
                    </div>
                  )}
                  {m.email && (
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{m.email}</span>
                    </div>
                  )}
                  {m.phone && (
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>{m.phone}</span>
                    </div>
                  )}
                </div>
                <button
                  onClick={() => handleDelete(m)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                  title="Remove Mentor"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
