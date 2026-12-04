import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Download,
  Printer,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { api } from '../api';

function toLocalDateInput(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWeekRange(offsetWeeks = 0) {
  const now = new Date();
  const end = new Date(now);
  end.setDate(now.getDate() - offsetWeeks * 7);
  const start = new Date(end);
  start.setDate(end.getDate() - 6);
  return {
    startDate: toLocalDateInput(start),
    endDate: toLocalDateInput(end),
  };
}

function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(mins) {
  if (!mins) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function WeeklyReport({ students, mentors }) {
  const initial = getWeekRange(0);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [studentId, setStudentId] = useState('');
  const [mentorId, setMentorId] = useState('');
  const [report, setReport] = useState({
    summary: { totalSessions: 0, completedReports: 0, pendingCheckouts: 0, totalHours: 0 },
    records: [],
  });
  const [loading, setLoading] = useState(false);

  async function fetchReport() {
    setLoading(true);
    try {
      const data = await api.getWeeklyReport({ startDate, endDate, studentId, mentorId });
      setReport(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchReport();
  }, [startDate, endDate, studentId, mentorId]);

  function handleExportCsv() {
    const headers = [
      'Date',
      'Student ID',
      'Student Name',
      'Course',
      'Check In',
      'Check Out',
      'Duration',
      'Mentor',
      'Topic Covered',
      'Work Summary',
      'Status',
    ];
    const rows = report.records.map((r) => [
      r.date,
      r.student_code,
      r.student_name,
      r.course || '',
      formatTime(r.check_in_time),
      formatTime(r.check_out_time),
      formatDuration(r.duration_minutes),
      r.mentor_name || '',
      r.topic_covered || '',
      r.work_summary || '',
      r.status,
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weekly-attendance-report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Header + Actions (hidden on print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Weekly Attendance & Work Report
          </h1>
          <p className="text-sm text-slate-500">
            Filter student attendance, mentors, and daily topics covered — ready to print or export.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print Weekly Report
          </button>
        </div>
      </div>

      {/* Filters (hidden on print) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1">Quick Range:</span>
          <button
            onClick={() => {
              const r = getWeekRange(0);
              setStartDate(r.startDate);
              setEndDate(r.endDate);
            }}
            className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Last 7 Days
          </button>
          <button
            onClick={() => {
              const r = getWeekRange(1);
              setStartDate(r.startDate);
              setEndDate(r.endDate);
            }}
            className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Previous Week
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              From Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              To Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Student
            </label>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="">All Students</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.student_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Mentor
            </label>
            <select
              value={mentorId}
              onChange={(e) => setMentorId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="">All Mentors</option>
              {mentors.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <div className="print-container bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
        {/* Print Header */}
        <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Student Attendance & Daily Work Report
            </h2>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
              <Calendar className="w-3.5 h-3.5" />
              Period: <strong>{startDate}</strong> to <strong>{endDate}</strong>
            </p>
          </div>
          <div className="text-xs text-slate-500">
            Generated: {new Date().toLocaleString()}
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
              Total Sessions
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              {report.summary.totalSessions}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
            <div className="text-xs text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Completed Reports
            </div>
            <div className="text-2xl font-bold text-emerald-800 mt-1">
              {report.summary.completedReports}
            </div>
          </div>
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5">
            <div className="text-xs text-amber-700 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              Pending Check-Out
            </div>
            <div className="text-2xl font-bold text-amber-800 mt-1">
              {report.summary.pendingCheckouts}
            </div>
          </div>
          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3.5">
            <div className="text-xs text-indigo-700 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Total Hours
            </div>
            <div className="text-2xl font-bold text-indigo-800 mt-1">
              {report.summary.totalHours}h
            </div>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading weekly report...</div>
        ) : report.records.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No attendance or work report records found for this date range.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Student</th>
                  <th className="py-3 px-3">Check In</th>
                  <th className="py-3 px-3">Check Out</th>
                  <th className="py-3 px-3">Duration</th>
                  <th className="py-3 px-3">Mentor</th>
                  <th className="py-3 px-3">Topic Covered</th>
                  <th className="py-3 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {report.records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-700">
                      {r.date}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{r.student_name}</div>
                      <div className="text-xs text-slate-500">{r.student_code}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                      {formatTime(r.check_in_time)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                      {formatTime(r.check_out_time)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-800">
                      {formatDuration(r.duration_minutes)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                      {r.mentor_name || '—'}
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="text-slate-800 font-medium">
                        {r.topic_covered || '—'}
                      </div>
                      {r.work_summary && (
                        <div className="text-xs text-slate-500 mt-0.5">{r.work_summary}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {r.status === 'completed' ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                          Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                          Checked In
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
