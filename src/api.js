const BACKEND_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = BACKEND_URL ? `${BACKEND_URL}/api` : '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // Mentors
  getMentors: () => request('/mentors'),
  createMentor: (payload) =>
    request('/mentors', { method: 'POST', body: JSON.stringify(payload) }),
  updateMentor: (id, payload) =>
    request(`/mentors/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteMentor: (id) => request(`/mentors/${id}`, { method: 'DELETE' }),

  // Students
  getStudents: () => request('/students'),
  createStudent: (payload) =>
    request('/students', { method: 'POST', body: JSON.stringify(payload) }),
  updateStudent: (id, payload) =>
    request(`/students/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteStudent: (id) => request(`/students/${id}`, { method: 'DELETE' }),

  // Attendance & Daily Report
  getTodayAttendance: () => request('/attendance/today'),
  checkIn: (studentId) =>
    request('/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ student_id: studentId }),
    }),
  checkOut: (payload) =>
    request('/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Weekly Reports
  getWeeklyReport: ({ startDate, endDate, studentId, mentorId } = {}) => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (studentId) params.set('studentId', studentId);
    if (mentorId) params.set('mentorId', mentorId);
    return request(`/reports/weekly?${params.toString()}`);
  },

  // Notifications
  getNotifications: () => request('/notifications'),
  alertPendingCheckouts: () =>
    request('/notifications/alert-pending', { method: 'POST' }),
  markNotificationRead: (id) =>
    request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    request('/notifications/mark-all-read', { method: 'POST' }),
  deleteNotification: (id) =>
    request(`/notifications/${id}`, { method: 'DELETE' }),

  // Admin PIN
  verifyAdminPin: (pin) =>
    request('/admin/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  changeAdminPin: (currentPin, newPin) =>
    request('/admin/change-pin', {
      method: 'POST',
      body: JSON.stringify({ currentPin, newPin }),
    }),
};
