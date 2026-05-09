import React, { useState, useEffect, useRef } from 'react';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  doc, 
  getDoc,
  setDoc,
  serverTimestamp,
  collectionGroup
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile, AttendanceRecord, Session } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  QrCode as QrIcon, 
  History, 
  CheckCircle2, 
  X, 
  Camera, 
  AlertCircle,
  MapPin,
  Clock,
  Loader2
} from 'lucide-react';
import { Html5QrcodeScanner, Html5Qrcode } from 'html5-qrcode';
import { cn, formatDate } from '../lib/utils';

interface StudentDashboardProps {
  profile: UserProfile;
}

export default function StudentDashboard({ profile }: StudentDashboardProps) {
  const [activeSessions, setActiveSessions] = useState<Session[]>([]);
  const [history, setHistory] = useState<(AttendanceRecord & { sessionTitle: string })[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{ status: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState<{ lat: number, lng: number } | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    // 1. Fetch Active Sessions
    const sessionsQuery = query(
      collection(db, 'sessions'),
      where('status', '==', 'active')
    );

    const unsubscribeSessions = onSnapshot(sessionsQuery, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Session));
      setActiveSessions(docs.sort((a, b) => b.startTime - a.startTime));
      setLoading(false);
    });

    // 2. Fetch Student Attendance History (simplified)
    // In a real app we'd use a top-level collection or collectionGroup
    // For now we'll rely on the active session scan flow to populate history or just show empty
    
    return () => {
      unsubscribeSessions();
    };
  }, []);

  const startScanner = async () => {
    setIsScanning(true);
    setScanResult(null);

    // Get location
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => console.warn("Location access denied", err)
      );
    }

    setTimeout(() => {
      const html5QrCode = new Html5Qrcode("reader");
      scannerRef.current = html5QrCode;
      
      const qrCodeSuccessCallback = async (decodedText: string) => {
        try {
          await html5QrCode.stop();
          setIsScanning(false);
          await processScan(decodedText);
        } catch (err) {
          console.error("Scanner stop error", err);
        }
      };

      html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        qrCodeSuccessCallback,
        undefined
      ).catch(err => {
        console.error("Scanner start error", err);
        setScanResult({ status: 'error', message: "Could not start camera. Please check permissions." });
        setIsScanning(false);
      });
    }, 100);
  };

  const processScan = async (data: string) => {
    try {
      setLoading(true);
      const sessionData = JSON.parse(data);
      if (!sessionData.id) throw new Error("Invalid QR Code");

      const sessionDoc = await getDoc(doc(db, 'sessions', sessionData.id));
      if (!sessionDoc.exists()) throw new Error("Session not found");

      const session = sessionDoc.data() as Session;
      const now = Date.now();

      // Basic validation
      if (session.status !== 'active') throw new Error("Session is no longer active");
      if (now < session.startTime || now > session.endTime) throw new Error("Session is outside its time window");
      if (session.dynamicSecret !== sessionData.secret) throw new Error("QR Code is invalid or expired");

      // Record attendance
      const record: AttendanceRecord = {
        sessionId: session.id,
        studentId: profile.uid,
        studentName: profile.displayName,
        studentEmail: profile.email,
        studentRegisterNumber: profile.registerNumber,
        timestamp: now,
        deviceInfo: navigator.userAgent,
        location: location ? { latitude: location.lat, longitude: location.lng } : undefined
      };

      await setDoc(doc(db, 'sessions', session.id, 'records', profile.uid), record).catch(err => handleFirestoreError(err, OperationType.WRITE, `sessions/${session.id}/records/${profile.uid}`));
      setScanResult({ status: 'success', message: `Marked present for ${session.title}` });
    } catch (err: any) {
      console.error("Scan processing error", err);
      if (err.message?.startsWith('{')) {
        const info = JSON.parse(err.message);
        setScanResult({ status: 'error', message: `Permission Denied: Ensure your email is verified and the session is active.` });
      } else {
        setScanResult({ status: 'error', message: err.message || "Failed to mark attendance." });
      }
    } finally {
      setLoading(false);
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
      } catch (e) {}
    }
    setIsScanning(false);
  };

  return (
    <div className="space-y-8 max-w-2xl mx-auto">
      <div className="text-center space-y-2">
        <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-200">
          <QrIcon className="w-8 h-8 text-white" />
        </div>
        <h2 className="text-3xl font-bold text-gray-900">Scan & Mark</h2>
        <p className="text-gray-500">Welcome student, Register No: <span className="font-bold text-blue-600">{profile.registerNumber}</span></p>
        <p className="text-xs text-gray-400 mt-1 uppercase tracking-tight">Scan the session QR code to mark your attendance instantly.</p>
      </div>

      <div className="bg-white rounded-3xl p-8 border border-gray-100 shadow-sm transition-all hover:shadow-md">
        {!isScanning ? (
          <div className="space-y-6">
            <div className="flex flex-col items-center gap-6">
              <button
                onClick={startScanner}
                disabled={loading}
                className="w-full sm:w-64 py-5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-bold rounded-2xl shadow-xl shadow-blue-100 flex items-center justify-center gap-3 transition-all active:scale-95"
              >
                {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
                {loading ? "Processing..." : "Open Scanner"}
              </button>
              <p className="text-xs text-gray-400 font-medium uppercase tracking-widest flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5" />
                Location Access Recommended
              </p>
            </div>

            {activeSessions.length > 0 && (
              <div className="pt-6 border-t border-gray-50">
                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Active Sessions Available</h4>
                <div className="space-y-3">
                  {activeSessions.map(session => (
                    <div key={session.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                      <div>
                        <p className="font-bold text-gray-900">{session.title}</p>
                        <p className="text-[10px] text-gray-500 uppercase tracking-tight">Started {formatDate(session.startTime)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                        <span className="text-[10px] font-bold text-green-600 uppercase">Live</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div id="reader" className="overflow-hidden rounded-2xl border-4 border-blue-50"></div>
            <button
              onClick={stopScanner}
              className="w-full py-3 text-gray-500 font-semibold hover:text-red-500 transition-colors"
            >
              Cancel Scan
            </button>
          </div>
        )}

        {scanResult && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "mt-8 p-6 rounded-2xl border flex items-center gap-4",
              scanResult.status === 'success' ? "bg-green-50 border-green-100 text-green-700" : "bg-red-50 border-red-100 text-red-700"
            )}
          >
            {scanResult.status === 'success' ? (
              <CheckCircle2 className="w-8 h-8 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-8 h-8 flex-shrink-0" />
            )}
            <div>
              <h4 className="font-bold text-lg leading-tight">{scanResult.status === 'success' ? "Attendance Marked!" : "Check-in Failed"}</h4>
              <p className="text-sm opacity-90">{scanResult.message}</p>
            </div>
          </motion.div>
        )}
      </div>

      <div className="space-y-4">
        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest px-1 flex items-center gap-2">
          <History className="w-4 h-4" />
          Quick Instructions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 bg-white rounded-2xl border border-gray-100 flex flex-col gap-2">
            <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center font-bold">1</div>
            <p className="text-xs font-semibold text-gray-900">Open Scanner</p>
            <p className="text-[10px] text-gray-500">Allow camera and location access.</p>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-gray-100 flex flex-col gap-2">
            <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center font-bold">2</div>
            <p className="text-xs font-semibold text-gray-900">Scan QR Code</p>
            <p className="text-[10px] text-gray-500">Aim your camera at the teacher's screen.</p>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-gray-100 flex flex-col gap-2">
            <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center font-bold">3</div>
            <p className="text-xs font-semibold text-gray-900">Success</p>
            <p className="text-[10px] text-gray-500">Your presence is recorded instantly.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
