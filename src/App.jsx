import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ScanFace,
  Users,
  UserCog,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Lock,
  Unlock,
  KeyRound,
  X,
} from 'lucide-react';
import { api } from './api';
import EntranceKiosk from './components/EntranceKiosk';
import StudentsManager from './components/StudentsManager';
import MentorsManager from './components/MentorsManager';
import WeeklyReport from './components/WeeklyReport';
import NotificationsPanel from './components/NotificationsPanel';

const NAV_ITEMS = [
  { id: 'kiosk', label: 'Entrance Kiosk', shortLabel: 'Kiosk', icon: ScanFace },
  { id: 'students', label: 'Students & Face', shortLabel: 'Students', icon: Users },
  { id: 'mentors', label: 'Mentors', shortLabel: 'Mentors', icon: UserCog },
  { id: 'reports', label: 'Weekly Report', shortLabel: 'Reports', icon: FileSpreadsheet },
];

export default function App() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState('kiosk');
  const [students, setStudents] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [todayAttendance, setTodayAttendance] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Admin PIN modal states
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);

  // Change PIN modal states
  const [changePinOpen, setChangePinOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [changePinMsg, setChangePinMsg] = useState('');

  const showToast = useCallback((type, message) => {
    setToast({ type, message, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3800 ? null : prev));
    }, 4000);
  }, []);

  const loadAllData = useCallback(async () => {
    try {
      const [stu, men, today, notif] = await Promise.all([
        api.getStudents(),
        api.getMentors(),
        api.getTodayAttendance(),
        api.getNotifications(),
      ]);
      setStudents(stu);
      setMentors(men);
      setTodayAttendance(today);
      setNotifications(notif.items || []);
      setUnreadCount(notif.unreadCount || 0);
    } catch (err) {
      console.error('Failed to load data:', err);
    }
  }, []);

  useEffect(() => {
    loadAllData();
    const interval = setInterval(loadAllData, 30000);
    return () => clearInterval(interval);
  }, [loadAllData]);

  async function handleAdminUnlock(e) {
    e.preventDefault();
    setPinError('');
    setVerifyingPin(true);
    try {
      await api.verifyAdminPin(pinInput);
      setIsAdmin(true);
      setPinModalOpen(false);
      setPinInput('');
      showToast('success', 'Admin mode unlocked');
    } catch (err) {
      setPinError(err.message || 'Incorrect PIN');
    } finally {
      setVerifyingPin(false);
    }
  }

  function handleLockKiosk() {
    setIsAdmin(false);
    setActiveTab('kiosk');
    setNotifOpen(false);
    showToast('success', 'Kiosk locked to Student Entrance mode');
  }

  async function handleChangePin(e) {
    e.preventDefault();
    setChangePinMsg('');
    try {
      await api.changeAdminPin(currentPin, newPin);
      setChangePinOpen(false);
      setCurrentPin('');
      setNewPin('');
      showToast('success', 'Admin PIN updated!');
    } catch (err) {
      setChangePinMsg(err.message || 'Failed to update PIN');
    }
  }

  async function handleMarkRead(id) {
    await api.markNotificationRead(id);
    await loadAllData();
  }

  async function handleMarkAllRead() {
    await api.markAllNotificationsRead();
    await loadAllData();
  }

  async function handleDeleteNotification(id) {
    await api.deleteNotification(id);
    await loadAllData();
  }

  async function handleSendPendingAlert() {
    const res = await api.alertPendingCheckouts();
    if (res.created > 0) {
      showToast('success', 'Pending check-out reminder notification created.');
      await loadAllData();
    } else {
      showToast('success', res.message || 'No pending check-outs!');
    }
  }

  return (
    <div className={`min-h-screen bg-slate-50 flex flex-col ${isAdmin ? 'pb-20 md:pb-6' : 'pb-6'}`}>
      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm">
              <ScanFace className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900 leading-tight">FaceTrack</div>
              <div className="text-[11px] text-slate-500 leading-tight">
                {isAdmin ? 'Admin Console' : 'Student Entrance Kiosk'}
              </div>
            </div>
          </div>

          {/* Desktop / Tablet Nav — Admin Only */}
          {isAdmin && (
            <nav className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {isAdmin ? (
              <>
                <button
                  onClick={() => setNotifOpen(true)}
                  className="relative p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition cursor-pointer"
                  title="Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center shadow">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => {
                    setChangePinMsg('');
                    setChangePinOpen(true);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  title="Change Admin PIN"
                >
                  <KeyRound className="w-4 h-4" /> PIN
                </button>
                <button
                  onClick={handleLockKiosk}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" /> Lock Kiosk
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  setPinError('');
                  setPinInput('');
                  setPinModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5 text-indigo-600" /> Admin Login
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {(!isAdmin || activeTab === 'kiosk') && (
          <EntranceKiosk
            isAdmin={isAdmin}
            students={students}
            mentors={mentors}
            todayAttendance={todayAttendance}
            onActionSuccess={loadAllData}
            onNotifyToast={showToast}
          />
        )}
        {isAdmin && activeTab === 'students' && (
          <StudentsManager
            students={students}
            mentors={mentors}
            onRefresh={loadAllData}
            onNotifyToast={showToast}
          />
        )}
        {isAdmin && activeTab === 'mentors' && (
          <MentorsManager
            mentors={mentors}
            onRefresh={loadAllData}
            onNotifyToast={showToast}
          />
        )}
        {isAdmin && activeTab === 'reports' && (
          <WeeklyReport students={students} mentors={mentors} />
        )}
      </main>

      {/* Mobile Bottom Navigation — Admin Only */}
      {isAdmin && (
        <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 grid grid-cols-4 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
                  active ? 'text-indigo-600' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Admin PIN Unlock Modal */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Lock className="w-5 h-5 text-indigo-600" /> Admin Access
              </h2>
              <button
                onClick={() => setPinModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Enter Admin PIN to manage students, mentors, weekly reports, and notifications. (Default PIN: <strong>1234</strong>)
            </p>
            <form onSubmit={handleAdminUnlock} className="space-y-3">
              <input
                type="password"
                autoFocus
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter Admin PIN"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tracking-widest text-center font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              {pinError && (
                <div className="text-xs font-semibold text-rose-600 text-center">
                  {pinError}
                </div>
              )}
              <button
                type="submit"
                disabled={verifyingPin}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                {verifyingPin ? 'Verifying...' : 'Unlock Admin Options'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Change Admin PIN Modal */}
      {changePinOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Change Admin PIN</h2>
              <button
                onClick={() => setChangePinOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePin} className="space-y-3">
              <input
                type="password"
                required
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                placeholder="Current PIN"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="password"
                required
                minLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="New PIN (min 4 chars)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              {changePinMsg && (
                <div className="text-xs font-semibold text-rose-600">{changePinMsg}</div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                Update PIN
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Notifications Drawer */}
      {isAdmin && (
        <NotificationsPanel
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkRead={handleMarkRead}
          onMarkAllRead={handleMarkAllRead}
          onDelete={handleDeleteNotification}
          onSendPendingAlert={handleSendPendingAlert}
        />
      )}

      {/* Toast Banner */}
      {toast && (
        <div className="no-print fixed bottom-20 md:bottom-6 right-4 z-50 max-w-sm">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold text-white ${
              toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
