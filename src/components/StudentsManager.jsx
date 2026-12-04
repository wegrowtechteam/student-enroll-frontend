import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
  AlertCircle,
} from 'lucide-react';
import { api } from '../api';
import { detectSingleFaceDescriptor, loadFaceModels } from '../utils/faceRecognition';

export default function StudentsManager({ students, mentors, onRefresh, onNotifyToast }) {
  const [query, setQuery] = useState('');
  const [showModal, setShowModal] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [course, setCourse] = useState('');
  const [batch, setBatch] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [defaultMentorId, setDefaultMentorId] = useState('');

  // Face capture state
  const [captureMode, setCaptureMode] = useState('camera'); // 'camera' | 'upload'
  const [photoData, setPhotoData] = useState('');
  const [faceDescriptor, setFaceDescriptor] = useState(null);
  const [faceStatus, setFaceStatus] = useState('');
  const [faceError, setFaceError] = useState('');
  const [cameraRunning, setCameraRunning] = useState(false);
  const [saving, setSaving] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    if (showModal) {
      loadFaceModels().catch(() => {});
    } else {
      stopCamera();
    }
  }, [showModal]);

  async function startCamera() {
    setFaceError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraRunning(true);
    } catch {
      setFaceError('Unable to access camera. You can upload a photo instead.');
      setCameraRunning(false);
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraRunning(false);
  }

  async function captureLiveFace() {
    if (!videoRef.current) return;
    setFaceError('');
    setFaceStatus('Analyzing face...');

    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setPhotoData(dataUrl);

    try {
      const res = await detectSingleFaceDescriptor(canvas);
      if (!res) {
        setFaceDescriptor(null);
        setFaceStatus('');
        setFaceError('No face detected in frame. Look directly at the camera and try again.');
        return;
      }
      setFaceDescriptor(res.descriptor);
      setFaceStatus('Live face captured & 128-D signature verified!');
      stopCamera();
    } catch (err) {
      setFaceStatus('');
      setFaceError(`Face analysis failed: ${err?.message || 'Please try again.'}`);
    }
  }

  function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFaceError('');
    setFaceStatus('Reading & analyzing uploaded photo...');

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        // Resize to max 640px for fast storage & detection
        const scale = Math.min(1, 640 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setPhotoData(dataUrl);

        try {
          const res = await detectSingleFaceDescriptor(canvas);
          if (!res) {
            setFaceDescriptor(null);
            setFaceStatus('');
            setFaceError('No clear face detected in this photo. Please upload a front-facing photo.');
            return;
          }
          setFaceDescriptor(res.descriptor);
          setFaceStatus('Photo uploaded & face signature verified!');
        } catch {
          setFaceStatus('');
          setFaceError('Could not process face in this image.');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function resetForm() {
    setName('');
    setStudentCode('');
    setCourse('');
    setBatch('');
    setPhone('');
    setEmail('');
    setDefaultMentorId('');
    setPhotoData('');
    setFaceDescriptor(null);
    setFaceStatus('');
    setFaceError('');
  }

  async function handleSaveStudent(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createStudent({
        name,
        student_code: studentCode,
        course,
        batch,
        phone,
        email,
        default_mentor_id: defaultMentorId ? Number(defaultMentorId) : null,
        photo_data: photoData,
        face_descriptor: faceDescriptor,
      });
      onNotifyToast('success', `${name} enrolled successfully!`);
      resetForm();
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      onNotifyToast('error', err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(student) {
    if (!window.confirm(`Remove ${student.name} (${student.student_code})?`)) return;
    try {
      await api.deleteStudent(student.id);
      onNotifyToast('success', `${student.name} removed.`);
      await onRefresh();
    } catch (err) {
      onNotifyToast('error', err.message);
    }
  }

  const filtered = students.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.student_code.toLowerCase().includes(q) ||
      (s.course && s.course.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Students & Face Enrollment
          </h1>
          <p className="text-sm text-slate-500">
            Register students with live face scan or photo upload for entrance check-in.
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <UserPlus className="w-4 h-4" /> Enroll New Student
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search students by name, ID, or course..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
        />
      </div>

      {/* Student Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
            <Plus className="w-6 h-6" />
          </div>
          <h3 className="font-semibold text-slate-800">No students registered yet</h3>
          <p className="text-sm text-slate-500 mt-1">
            Click &quot;Enroll New Student&quot; to capture a live face and save student details.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3.5">
                {s.photo_data ? (
                  <img
                    src={s.photo_data}
                    alt={s.name}
                    className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-lg shrink-0">
                    {s.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-slate-900 truncate">{s.name}</h3>
                  <p className="text-xs font-medium text-indigo-600">{s.student_code}</p>
                  <p className="text-xs text-slate-500 mt-1 truncate">
                    {s.course || 'General'} {s.batch ? `• ${s.batch}` : ''}
                  </p>
                  {s.default_mentor_name && (
                    <p className="text-xs text-slate-500 truncate">
                      Mentor: {s.default_mentor_name}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                {Array.isArray(s.face_descriptor) && s.face_descriptor.length === 128 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Face Enrolled
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full">
                    No Face Data
                  </span>
                )}

                <button
                  onClick={() => handleDelete(s)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                  title="Delete Student"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Enroll Student Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Enroll Student & Capture Face
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* Face Capture Section */}
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-800">
                    1. Student Face Data
                  </span>
                  <div className="flex gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setCaptureMode('camera');
                        startCamera();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        captureMode === 'camera'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5" /> Live Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCaptureMode('upload');
                        stopCamera();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        captureMode === 'upload'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" /> Upload Photo
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  {captureMode === 'camera' ? (
                    <div className="space-y-2">
                      <div className="aspect-[4/3] bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center relative">
                        <video
                          ref={videoRef}
                          muted
                          playsInline
                          className={`w-full h-full object-cover ${
                            cameraRunning ? 'block' : 'hidden'
                          }`}
                        />
                        {!cameraRunning && (
                          <button
                            type="button"
                            onClick={startCamera}
                            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 cursor-pointer"
                          >
                            Start Camera Preview
                          </button>
                        )}
                      </div>
                      {cameraRunning && (
                        <button
                          type="button"
                          onClick={captureLiveFace}
                          className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Capture Live Face
                        </button>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="flex flex-col items-center justify-center aspect-[4/3] border-2 border-dashed border-slate-300 rounded-xl bg-white hover:border-indigo-400 cursor-pointer p-4 text-center">
                        <Upload className="w-7 h-7 text-indigo-500 mb-2" />
                        <span className="text-xs font-semibold text-slate-700">
                          Click to upload face photo
                        </span>
                        <span className="text-[11px] text-slate-400 mt-1">
                          JPG, PNG (front-facing)
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}

                  {/* Preview */}
                  <div className="flex flex-col items-center justify-center text-center space-y-2">
                    {photoData ? (
                      <img
                        src={photoData}
                        alt="Captured Preview"
                        className="w-32 h-32 rounded-2xl object-cover border-2 border-indigo-200 shadow-sm"
                      />
                    ) : (
                      <div className="w-32 h-32 rounded-2xl bg-slate-200/70 flex items-center justify-center text-slate-400 text-xs">
                        No Photo Yet
                      </div>
                    )}
                    {faceStatus && (
                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{faceStatus}</span>
                      </div>
                    )}
                    {faceError && (
                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{faceError}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Student Details */}
              <div className="space-y-3">
                <span className="text-sm font-bold text-slate-800 block">
                  2. Student Information
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Karthik Raja"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Student ID / Code (Optional)
                    </label>
                    <input
                      type="text"
                      value={studentCode}
                      onChange={(e) => setStudentCode(e.target.value)}
                      placeholder="Auto-generated if blank"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Course / Program
                    </label>
                    <input
                      type="text"
                      value={course}
                      onChange={(e) => setCourse(e.target.value)}
                      placeholder="e.g., Full Stack Web"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Batch
                    </label>
                    <input
                      type="text"
                      value={batch}
                      onChange={(e) => setBatch(e.target.value)}
                      placeholder="e.g., Morning Batch A"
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
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Default Mentor
                    </label>
                    <select
                      value={defaultMentorId}
                      onChange={(e) => setDefaultMentorId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    >
                      <option value="">-- Optional --</option>
                      {mentors.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
