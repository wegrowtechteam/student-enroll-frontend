import * as faceapi from '@vladmandic/face-api';

let modelsLoaded = false;
let loadingPromise = null;

export async function loadFaceModels() {
  if (modelsLoaded) return true;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const MODEL_URL = '/models';
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
    modelsLoaded = true;
    return true;
  })();

  return loadingPromise;
}

const ssdOptions = new faceapi.SsdMobilenetv1Options({
  minConfidence: 0.35,
});

const tinyOptions = new faceapi.TinyFaceDetectorOptions({
  inputSize: 416,
  scoreThreshold: 0.25,
});

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function eyeAspectRatio(pts) {
  const v1 = dist(pts[1], pts[5]);
  const v2 = dist(pts[2], pts[4]);
  const h = dist(pts[0], pts[3]);
  return h > 0 ? (v1 + v2) / (2 * h) : 0;
}

/**
 * Computes liveness metrics from 68-point facial landmarks:
 * - ear: Eye Aspect Ratio (drops during a blink)
 * - yawRatio: 3D left/right head turn ratio (resistant to flat 2D photo translation)
 * - pitchRatio: 3D up/down head nod ratio
 */
export function computeLivenessMetrics(landmarks) {
  if (!landmarks?.positions || landmarks.positions.length < 68) return null;
  const p = landmarks.positions;

  const leftEye = p.slice(36, 42);
  const rightEye = p.slice(42, 48);
  const ear = (eyeAspectRatio(leftEye) + eyeAspectRatio(rightEye)) / 2;

  const noseTip = p[30];
  const leftOuter = p[36];
  const rightOuter = p[45];
  const chin = p[8];

  const dLeft = dist(noseTip, leftOuter);
  const dRight = dist(noseTip, rightOuter);
  const yawRatio = dLeft + dRight > 0 ? dLeft / (dLeft + dRight) : 0.5;

  const midEye = {
    x: (leftOuter.x + rightOuter.x) / 2,
    y: (leftOuter.y + rightOuter.y) / 2,
  };
  const eyeToChin = dist(midEye, chin);
  const pitchRatio = eyeToChin > 0 ? dist(midEye, noseTip) / eyeToChin : 0.4;

  return { ear, yawRatio, pitchRatio };
}

/**
 * Detects a single face from a video, img, or canvas element and returns its 128-d descriptor, box, and liveness metrics.
 */
export async function detectSingleFaceDescriptor(inputEl) {
  await loadFaceModels();

  let detection = await faceapi
    .detectSingleFace(inputEl, ssdOptions)
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) {
    detection = await faceapi
      .detectSingleFace(inputEl, tinyOptions)
      .withFaceLandmarks()
      .withFaceDescriptor();
  }

  if (!detection) return null;
  return {
    box: detection.detection.box,
    score: detection.detection.score,
    descriptor: Array.from(detection.descriptor),
    liveness: computeLivenessMetrics(detection.landmarks),
  };
}

/**
 * Matches a detected 128-d descriptor against enrolled students.
 * Returns { student, distance, confidence } or null if no match within threshold.
 */
export function matchStudentFace(descriptor, students, maxDistance = 0.56) {
  if (!descriptor || !students || students.length === 0) return null;

  const enrolled = students.filter(
    (s) => Array.isArray(s.face_descriptor) && s.face_descriptor.length === 128
  );
  if (enrolled.length === 0) return null;

  const labeledDescriptors = enrolled.map(
    (s) =>
      new faceapi.LabeledFaceDescriptors(String(s.id), [
        new Float32Array(s.face_descriptor),
      ])
  );

  const matcher = new faceapi.FaceMatcher(labeledDescriptors, maxDistance);
  const bestMatch = matcher.findBestMatch(new Float32Array(descriptor));

  if (bestMatch.label === 'unknown') return null;

  const matchedStudent = enrolled.find((s) => String(s.id) === bestMatch.label);
  if (!matchedStudent) return null;

  return {
    student: matchedStudent,
    distance: bestMatch.distance,
    confidence: Math.round(Math.max(0, Math.min(1, 1 - bestMatch.distance)) * 100),
  };
}
