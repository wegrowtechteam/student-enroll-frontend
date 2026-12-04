import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  Search,
  Sparkles,
  UserCheck,
  BookOpen,
  User,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  PartyPopper,
} from 'lucide-react';
import { api } from '../api';
import {
  detectSingleFaceDescriptor,
  loadFaceModels,
  matchStudentFace,
} from '../utils/faceRecognition';

function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatElapsed(checkInIso) {
  if (!checkInIso) return '';
  const mins = Math.max(0, Math.floor((Date.now() - new Date(checkInIso).getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function EntranceKiosk({
  isAdmin,
  students,
  mentors,
  todayAttendance,
  onActionSuccess,
  onNotifyToast,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanningRef = useRef(false);
  const livenessTrackerRef = useRef({
    studentId: null,
    frames: 0,
    minEar: 1,
    maxEar: 0,
    minYaw: 1,
    maxYaw: 0,
    minPitch: 1,
    maxPitch: 0,
  });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [modelsReady, setModelsReady] = useState(false);
  const [scanStatus, setScanStatus] = useState('Initializing face scanner...');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [matchConfidence, setMatchConfidence] = useState(null);
  const [livenessVerified, setLivenessVerified] = useState(false);
  const [manualQuery, setManualQuery] = useState('');

  // Thank You confirmation screen state
  const [thankYouInfo, setThankYouInfo] = useState(null);

  // Check-out & Daily Work Report form
  const [mentorId, setMentorId] = useState('');
  const [topicCovered, setTopicCovered] = useState('');
  const [workSummary, setWorkSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-reset Thank You screen after 4.5s so kiosk is ready for next student
  useEffect(() => {
    if (!thankYouInfo) return;
    const timer = setTimeout(() => {
      resetSelection();
    }, 4500);
    return () => clearTimeout(timer);
  }, [thankYouInfo]);

  // Keep selectedStudent synced with latest students list
  useEffect(() => {
    if (selectedStudent) {
      const updated = students.find((s) => s.id === selectedStudent.id);
      if (updated) {
        setSelectedStudent(updated);
        if (!mentorId && updated.default_mentor_id) {
          setMentorId(String(updated.default_mentor_id));
        }
      }
    }
  }, [students]);

  useEffect(() => {
    let mounted = true;
    loadFaceModels()
      .then(() => {
        if (mounted) {
          setModelsReady(true);
          setScanStatus('Ready — Look at the camera to scan face');
          startCamera();
        }
      })
      .catch(() => {
        if (mounted) {
          setScanStatus('Face models failed to load.');
        }
      });

    return () => {
      mounted = false;
      stopCamera();
    };
  }, []);

  async function startCamera() {
    setCameraError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API is not available in this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setScanStatus('Scanning for student face...');
    } catch (err) {
      setCameraActive(false);
      setCameraError(
        err.name === 'NotAllowedError'
          ? 'Camera permission denied. Please allow camera access on this tablet.'
          : 'No camera detected on this device.'
      );
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  function resetLivenessTracker(studentId = null) {
    livenessTrackerRef.current = {
      studentId,
      frames: 0,
      minEar: 1,
      maxEar: 0,
      minYaw: 1,
      maxYaw: 0,
      minPitch: 1,
      maxPitch: 0,
    };
  }

  // Real-time face recognition + anti-spoof liveness loop
  useEffect(() => {
    if (!cameraActive || !modelsReady || thankYouInfo) return;

    const interval = setInterval(async () => {
      if (scanningRef.current || !videoRef.current || videoRef.current.readyState < 2) {
        return;
      }
      scanningRef.current = true;
      try {
        const result = await detectSingleFaceDescriptor(videoRef.current);

        if (result) {
          const match = matchStudentFace(result.descriptor, students);
          if (match) {
            const stu = match.student;
            const tracker = livenessTrackerRef.current;

            if (tracker.studentId !== stu.id) {
              resetLivenessTracker(stu.id);
              setLivenessVerified(false);
              setSelectedStudent(stu);
              setMatchConfidence(match.confidence);
              if (stu.default_mentor_id) {
                setMentorId(String(stu.default_mentor_id));
              }
            }

            // Update liveness metrics if not yet verified
            let verifiedNow = livenessVerified;
            if (!verifiedNow && result.liveness) {
              const { ear, yawRatio, pitchRatio } = result.liveness;
              const t = livenessTrackerRef.current;
              t.frames += 1;
              t.minEar = Math.min(t.minEar, ear);
              t.maxEar = Math.max(t.maxEar, ear);
              t.minYaw = Math.min(t.minYaw, yawRatio);
              t.maxYaw = Math.max(t.maxYaw, yawRatio);
              t.minPitch = Math.min(t.minPitch, pitchRatio);
              t.maxPitch = Math.max(t.maxPitch, pitchRatio);

              const blinked = t.frames >= 2 && t.maxEar - t.minEar >= 0.042;
              const turnedHead = t.frames >= 2 && t.maxYaw - t.minYaw >= 0.08;
              const noddedHead = t.frames >= 2 && t.maxPitch - t.minPitch >= 0.05;

              if (blinked || turnedHead || noddedHead) {
                verifiedNow = true;
                setLivenessVerified(true);
              }
            }

            drawOverlay(result.box, verifiedNow);
            setScanStatus(
              verifiedNow
                ? `Live Verified: ${stu.name} (${match.confidence}%)`
                : `Matched ${stu.name} — Blink or move head slightly to verify`
            );
          } else {
            drawOverlay(result.box, false);
            setScanStatus('Face detected — not recognized. Ask Admin to enroll.');
          }
        } else {
          drawOverlay(null, false);
          setScanStatus('Scanning for student face...');
        }
      } catch {
        // Ignore transient frame errors
      } finally {
        scanningRef.current = false;
      }
    }, 380);

    return () => clearInterval(interval);
  }, [cameraActive, modelsReady, students, livenessVerified, thankYouInfo]);

  function drawOverlay(box, verified) {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    if (box) {
      ctx.strokeStyle = verified ? '#10b981' : '#f59e0b';
      ctx.lineWidth = 3;
      ctx.strokeRect(box.x, box.y, box.width, box.height);
    }
  }

  function handleSelectManual(student) {
    setThankYouInfo(null);
    setSelectedStudent(student);
    setMatchConfidence(null);
    // Admin manual override bypasses camera liveness
    setLivenessVerified(true);
    setMentorId(student.default_mentor_id ? String(student.default_mentor_id) : '');
    setTopicCovered('');
    setWorkSummary('');
  }

  function resetSelection() {
    setThankYouInfo(null);
    setSelectedStudent(null);
    setMatchConfidence(null);
    setLivenessVerified(false);
    resetLivenessTracker(null);
    setMentorId('');
    setTopicCovered('');
    setWorkSummary('');
  }

  async function handleCheckIn() {
    if (!selectedStudent) return;
    setSubmitting(true);
    try {
      const res = await api.checkIn(selectedStudent.id);
      setThankYouInfo({
        type: 'check_in',
        studentName: selectedStudent.name,
        studentCode: selectedStudent.student_code,
        photoData: selectedStudent.photo_data,
        time: formatTime(res.attendance.check_in_time),
      });
      await onActionSuccess();
    } catch (err) {
      onNotifyToast('error', err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckOut(e) {
    e.preventDefault();
    if (!selectedStudent) return;
    setSubmitting(true);
    try {
      const res = await api.checkOut({
        student_id: selectedStudent.id,
        mentor_id: Number(mentorId),
        topic_covered: topicCovered,
        work_summary: workSummary,
      });
      setThankYouInfo({
        type: 'check_out',
        studentName: selectedStudent.name,
        studentCode: selectedStudent.student_code,
        photoData: selectedStudent.photo_data,
        time: formatTime(res.attendance.check_out_time),
        mentorName: res.attendance.mentor_name,
        topicCovered: res.attendance.topic_covered,
      });
      setTopicCovered('');
      setWorkSummary('');
      await onActionSuccess();
    } catch (err) {
      onNotifyToast('error', err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const filteredStudents = students.filter((s) => {
    const q = manualQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.student_code.toLowerCase().includes(q) ||
      (s.course && s.course.toLowerCase().includes(q))
    );
  });

  const todayAtt = selectedStudent?.today_attendance || null;
  const isCheckedIn = todayAtt?.status === 'checked_in';
  const isCompleted = todayAtt?.status === 'completed';

  return (
    <div className="space-y-6">
      {/* Kiosk Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-700 text-white rounded-2xl p-5 shadow-lg">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/15 text-xs font-medium mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Company Entrance Face Kiosk
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Face Scan Check-In & Daily Work Report
          </h1>
          <p className="text-indigo-100 text-sm mt-0.5">
            Look at the camera and blink or move slightly to verify & check in / check out.
          </p>
        </div>
        <div className="bg-white/10 backdrop-blur-sm rounded-xl px-4 py-3 text-left sm:text-right shrink-0 border border-white/15">
          <div className="text-2xl font-bold tabular-nums">
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
          <div className="text-xs text-indigo-100">
            {now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
          </div>
        </div>
      </div>

      {/* Thank You Confirmation Screen */}
      {thankYouInfo ? (
        <div className="bg-white rounded-3xl border border-emerald-200 shadow-xl p-8 sm:p-12 text-center max-w-xl mx-auto space-y-5">
          <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <PartyPopper className="w-10 h-10" />
          </div>
          {thankYouInfo.photoData && (
            <img
              src={thankYouInfo.photoData}
              alt={thankYouInfo.studentName}
              className="w-20 h-20 rounded-2xl object-cover mx-auto border-2 border-emerald-200 shadow-sm"
            />
          )}
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Thank you, {thankYouInfo.studentName}!
            </h2>
            <p className="text-sm text-slate-500 mt-1">{thankYouInfo.studentCode}</p>
          </div>

          {thankYouInfo.type === 'check_in' ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-emerald-900">
              <div className="font-bold text-base">Checked In at {thankYouInfo.time}</div>
              <div className="text-sm mt-1 text-emerald-700">
                Your attendance has been recorded. Have a great class!
              </div>
            </div>
          ) : (
            <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 text-indigo-950 space-y-1.5">
              <div className="font-bold text-base">
                Checked Out at {thankYouInfo.time}
              </div>
              <div className="text-sm">
                Mentor: <strong>{thankYouInfo.mentorName}</strong>
              </div>
              <div className="text-sm">
                Topic Covered: <strong>{thankYouInfo.topicCovered}</strong>
              </div>
              <div className="text-xs text-indigo-700 pt-1">
                Daily work report saved. See you tomorrow!
              </div>
            </div>
          )}

          <button
            onClick={resetSelection}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
          >
            Scan Next Student
          </button>
        </div>
      ) : (
        /* Main Two-Column Kiosk Grid */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Live Face Scanner (+ Admin-only Quick Search) */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      cameraActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'
                    }`}
                  />
                  <span className="font-semibold text-sm text-slate-800">
                    Live Face Recognition (Anti-Spoof Active)
                  </span>
                </div>
                {isAdmin && (
                  <button
                    onClick={cameraActive ? stopCamera : startCamera}
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                  >
                    {cameraActive ? (
                      <>
                        <CameraOff className="w-3.5 h-3.5" /> Stop Camera
                      </>
                    ) : (
                      <>
                        <Camera className="w-3.5 h-3.5" /> Start Camera
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="relative bg-slate-900 aspect-[4/3] flex items-center justify-center overflow-hidden">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                <canvas
                  ref={canvasRef}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />

                {!cameraActive && (
                  <div className="text-center p-6 max-w-sm">
                    <div className="w-14 h-14 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-3">
                      <CameraOff className="w-7 h-7" />
                    </div>
                    <p className="text-slate-200 font-medium text-sm">
                      {cameraError || 'Camera is turned off'}
                    </p>
                    <button
                      onClick={startCamera}
                      className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition cursor-pointer"
                    >
                      <Camera className="w-4 h-4" /> Enable Face Scanner
                    </button>
                  </div>
                )}

                {/* Status pill */}
                <div className="absolute bottom-3 left-3 right-3 flex justify-center">
                  <div
                    className={`px-3.5 py-1.5 rounded-full backdrop-blur-md text-white text-xs font-medium border border-white/15 shadow ${
                      selectedStudent && !livenessVerified
                        ? 'bg-amber-600/90'
                        : livenessVerified
                        ? 'bg-emerald-700/90'
                        : 'bg-slate-900/80'
                    }`}
                  >
                    {scanStatus}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Student Search — Admin Only */}
            {isAdmin && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-slate-800">
                    Admin Quick Lookup ({students.length})
                  </h2>
                  <span className="text-xs text-slate-500">Admin override</span>
                </div>

                <div className="relative mb-3">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={manualQuery}
                    onChange={(e) => setManualQuery(e.target.value)}
                    placeholder="Search by student name or ID..."
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                {filteredStudents.length === 0 ? (
                  <div className="text-center py-6 text-sm text-slate-500">
                    {students.length === 0
                      ? 'No students enrolled yet. Go to "Students & Face" to register.'
                      : 'No matching students found.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                    {filteredStudents.map((student) => {
                      const att = student.today_attendance;
                      const active = selectedStudent?.id === student.id;
                      return (
                        <button
                          key={student.id}
                          onClick={() => handleSelectManual(student)}
                          className={`flex items-center gap-3 p-2.5 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20'
                              : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                          }`}
                        >
                          {student.photo_data ? (
                            <img
                              src={student.photo_data}
                              alt={student.name}
                              className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm shrink-0">
                              {student.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-slate-800 truncate">
                              {student.name}
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-1.5">
                              <span>{student.student_code}</span>
                              {att?.status === 'checked_in' && (
                                <span className="inline-block w-2 h-2 rounded-full bg-amber-500" title="Checked In" />
                              )}
                              {att?.status === 'completed' && (
                                <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" title="Completed" />
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Recognized Student Action Card */}
          <div className="lg:col-span-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 h-full flex flex-col justify-between">
              {!selectedStudent ? (
                <div className="flex flex-col items-center justify-center text-center py-14 px-4">
                  <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                    <UserCheck className="w-8 h-8" />
                  </div>
                  <h2 className="text-lg font-bold text-slate-800">
                    Waiting for Student Face Scan
                  </h2>
                  <p className="text-sm text-slate-500 mt-1 max-w-sm">
                    Stand in front of the entrance camera and blink or turn your head slightly to verify your identity.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Student Profile Header */}
                  <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-100">
                    <div className="flex items-center gap-4">
                      {selectedStudent.photo_data ? (
                        <img
                          src={selectedStudent.photo_data}
                          alt={selectedStudent.name}
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-indigo-100 shadow-sm"
                        />
                      ) : (
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center text-2xl font-bold">
                          {selectedStudent.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-xl font-bold text-slate-900">
                            {selectedStudent.name}
                          </h2>
                          {matchConfidence !== null && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                              {matchConfidence}% Match
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-500 mt-0.5">
                          ID: <span className="font-medium text-slate-700">{selectedStudent.student_code}</span>
                          {selectedStudent.course ? ` • ${selectedStudent.course}` : ''}
                          {selectedStudent.batch ? ` (${selectedStudent.batch})` : ''}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {livenessVerified ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                              <ShieldCheck className="w-3.5 h-3.5" /> Live Person Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                              <ShieldAlert className="w-3.5 h-3.5" /> Blink or Move Head
                            </span>
                          )}

                          {isCheckedIn && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              <Clock className="w-3.5 h-3.5" />
                              In at {formatTime(todayAtt.check_in_time)} ({formatElapsed(todayAtt.check_in_time)})
                            </span>
                          )}
                          {isCompleted && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Completed Today
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={resetSelection}
                      className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                      title="Reset Scanner"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Liveness Gate */}
                  {!livenessVerified ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center space-y-2">
                      <ShieldAlert className="w-9 h-9 text-amber-600 mx-auto" />
                      <h3 className="font-bold text-amber-950">
                        Liveness Check Required
                      </h3>
                      <p className="text-sm text-amber-800 max-w-sm mx-auto">
                        To prevent photo spoofing, please <strong>blink your eyes</strong> or <strong>turn/nod your head slightly</strong> in front of the camera.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Action Body */}
                      {!todayAtt && (
                        <div className="bg-slate-50 rounded-2xl p-6 text-center border border-slate-200/70">
                          <p className="text-sm text-slate-600 mb-4">
                            Welcome, <strong>{selectedStudent.name}</strong>! Click below to record your Check-In time.
                          </p>
                          <button
                            onClick={handleCheckIn}
                            disabled={submitting}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-base shadow-lg shadow-emerald-600/20 transition cursor-pointer"
                          >
                            <LogIn className="w-5 h-5" />
                            {submitting ? 'Checking In...' : 'Check In Now'}
                          </button>
                        </div>
                      )}

                      {isCheckedIn && (
                        <form onSubmit={handleCheckOut} className="space-y-4">
                          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-center justify-between">
                            <span>
                              Class started at <strong>{formatTime(todayAtt.check_in_time)}</strong>
                            </span>
                            <span className="font-semibold">Submit report to Check Out</span>
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              <span className="inline-flex items-center gap-1.5">
                                <User className="w-4 h-4 text-indigo-600" />
                                Choose Mentor *
                              </span>
                            </label>
                            <select
                              required
                              value={mentorId}
                              onChange={(e) => setMentorId(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            >
                              <option value="">-- Select Today&apos;s Mentor --</option>
                              {mentors.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name} {m.department ? `(${m.department})` : ''}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              <span className="inline-flex items-center gap-1.5">
                                <BookOpen className="w-4 h-4 text-indigo-600" />
                                Today&apos;s Topic Covered *
                              </span>
                            </label>
                            <input
                              type="text"
                              required
                              value={topicCovered}
                              onChange={(e) => setTopicCovered(e.target.value)}
                              placeholder="e.g., React Components, SQL Joins, Figma Wireframing..."
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              Work Summary / Notes (Optional)
                            </label>
                            <textarea
                              rows={2}
                              value={workSummary}
                              onChange={(e) => setWorkSummary(e.target.value)}
                              placeholder="Brief summary of tasks or practice completed today..."
                              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-base shadow-lg shadow-indigo-600/20 transition cursor-pointer"
                          >
                            <LogOut className="w-5 h-5" />
                            {submitting ? 'Submitting Report...' : 'Check Out & Submit Report'}
                          </button>
                        </form>
                      )}

                      {isCompleted && (
                        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-3">
                          <div className="flex items-center gap-2 text-emerald-800 font-bold">
                            <CheckCircle2 className="w-5 h-5" />
                            Thank you, {selectedStudent.name}! Today&apos;s report is already submitted.
                          </div>
                          <div className="grid grid-cols-2 gap-3 text-sm">
                            <div className="bg-white rounded-xl p-3 border border-emerald-100">
                              <div className="text-xs text-slate-500">Check In</div>
                              <div className="font-semibold text-slate-800">
                                {formatTime(todayAtt.check_in_time)}
                              </div>
                            </div>
                            <div className="bg-white rounded-xl p-3 border border-emerald-100">
                              <div className="text-xs text-slate-500">Check Out</div>
                              <div className="font-semibold text-slate-800">
                                {formatTime(todayAtt.check_out_time)}
                              </div>
                            </div>
                          </div>
                          <div className="bg-white rounded-xl p-3 border border-emerald-100 text-sm space-y-1">
                            <div>
                              <span className="text-slate-500">Mentor:</span>{' '}
                              <span className="font-semibold text-slate-800">
                                {todayAtt.mentor_name || '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">Topic Covered:</span>{' '}
                              <span className="font-semibold text-slate-800">
                                {todayAtt.topic_covered || '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Today's Live Entrance Summary Footer */}
              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Today&apos;s Check-Ins:{' '}
                  <strong className="text-slate-800">{todayAttendance.length}</strong>
                </span>
                <span>
                  Currently In Class:{' '}
                  <strong className="text-amber-600">
                    {todayAttendance.filter((a) => a.status === 'checked_in').length}
                  </strong>
                </span>
                <span>
                  Reports Submitted:{' '}
                  <strong className="text-emerald-600">
                    {todayAttendance.filter((a) => a.status === 'completed').length}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
