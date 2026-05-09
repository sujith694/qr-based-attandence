import React, { useState, useEffect } from 'react';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  doc, 
  deleteDoc,
  serverTimestamp,
  getDocs
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile, Session, AttendanceRecord } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Calendar, 
  Clock, 
  MapPin, 
  Trash2, 
  Users, 
  ChevronRight, 
  QrCode as QrIcon,
  X,
  CheckCircle2,
  AlertCircle,
  FileDown,
  UserPlus,
  UserCheck
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { cn, formatDate } from '../lib/utils';
import { setDoc } from 'firebase/firestore';

interface AdminDashboardProps {
  profile: UserProfile;
}

export default function TeacherDashboard({ profile }: AdminDashboardProps) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'sessions' | 'students'>('sessions');

  // New Student Form State
  const [studentInput, setStudentInput] = useState('');
  const [allowedStudents, setAllowedStudents] = useState<string[]>([]);

  // New Session Form State
  const [newTitle, setNewTitle] = useState('');
  const [duration, setDuration] = useState('60'); // minutes
  const [qrCounter, setQrCounter] = useState(0);

  useEffect(() => {
    if (selectedSession && selectedSession.status === 'active') {
      const interval = setInterval(() => {
        setQrCounter(prev => prev + 1);
      }, 30000); // 30 seconds
      return () => clearInterval(interval);
    }
  }, [selectedSession]);

  useEffect(() => {
    // Priority: Persistent staffId, fallback to uid
    const filterId = profile.staffId || profile.uid;
    const q = query(
      collection(db, 'sessions'),
      where('staffId', '==', filterId)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Session));
      setSessions(docs.sort((a, b) => b.createdAt - a.createdAt));
      setLoading(false);
    });

    return () => unsubscribe();
  }, [profile.staffId, profile.uid]);

  useEffect(() => {
    const q = query(collection(db, 'allowed_students'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAllowedStudents(snapshot.docs.map(doc => doc.id));
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (selectedSession) {
      const q = query(collection(db, 'sessions', selectedSession.id, 'records'), orderBy('timestamp', 'desc'));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        setAttendance(snapshot.docs.map(doc => doc.data() as AttendanceRecord));
      });
      return () => unsubscribe();
    } else {
      setAttendance([]);
    }
  }, [selectedSession]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const now = Date.now();
      const end = now + parseInt(duration) * 60 * 1000;
      
      const newSession = {
        title: newTitle,
        creatorId: profile.uid,
        staffId: profile.staffId || profile.uid,
        staffName: profile.displayName,
        startTime: now,
        endTime: end,
        status: 'active',
        dynamicSecret: Math.random().toString(36).substring(2, 15),
        createdAt: now,
        location: null
      };

      await addDoc(collection(db, 'sessions'), newSession).catch(err => handleFirestoreError(err, OperationType.CREATE, 'sessions'));
      setIsModalOpen(false);
      setNewTitle('');
    } catch (err) {
      console.error("Error creating session:", err);
    }
  };

  const handleCloseSession = async (sessionId: string) => {
    await updateDoc(doc(db, 'sessions', sessionId), { status: 'closed' }).catch(err => handleFirestoreError(err, OperationType.UPDATE, `sessions/${sessionId}`));
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (confirm('Are you sure you want to delete this session? All attendance records will be lost.')) {
      await deleteDoc(doc(db, 'sessions', sessionId)).catch(err => handleFirestoreError(err, OperationType.DELETE, `sessions/${sessionId}`));
      setSelectedSession(null);
    }
  };

  const handleAddStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentInput.trim()) return;

    const ids = studentInput
      .split(/[\n, ]+/)
      .map(s => s.trim().toUpperCase())
      .filter(s => s.length > 0);

    try {
      setLoading(true);
      await Promise.all(ids.map(id => 
        setDoc(doc(db, 'allowed_students', id), { 
          id, 
          addedBy: profile.uid, 
          addedAt: Date.now() 
        })
      ));
      setStudentInput('');
      setLoading(false);
    } catch (err) {
      console.error("Error adding students:", err);
    }
  };

  const handleRemoveStudent = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'allowed_students', id));
    } catch (err) {
      console.error("Error removing student:", err);
    }
  };

  const exportToCSV = () => {
    if (!selectedSession || attendance.length === 0) return;
    const headers = ['Register No', 'Name', 'Email', 'Time', 'Device Info'];
    const rows = attendance.map(rec => [
      rec.studentRegisterNumber || 'N/A',
      rec.studentName,
      rec.studentEmail,
      formatDate(rec.timestamp),
      rec.deviceInfo || 'N/A'
    ]);
    
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `attendance_${selectedSession.title}_${new Date().toLocaleDateString()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-gray-900">Teacher Dashboard</h2>
          <div className="flex gap-4 mt-2">
            <button 
              onClick={() => setActiveTab('sessions')}
              className={cn(
                "text-sm font-bold pb-2 px-1 transition-all border-b-2",
                activeTab === 'sessions' ? "text-blue-600 border-blue-600" : "text-gray-400 border-transparent hover:text-gray-600"
              )}
            >
              Sessions
            </button>
            <button 
              onClick={() => setActiveTab('students')}
              className={cn(
                "text-sm font-bold pb-2 px-1 transition-all border-b-2",
                activeTab === 'students' ? "text-blue-600 border-blue-600" : "text-gray-400 border-transparent hover:text-gray-600"
              )}
            >
              Manage Students
            </button>
          </div>
        </div>
        {activeTab === 'sessions' && (
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl shadow-md transition-all active:scale-95"
          >
            <Plus className="w-5 h-5" />
            New Session
          </button>
        )}
      </div>

      {activeTab === 'sessions' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sessions List */}
        <div className="lg:col-span-1 space-y-4">
          <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider px-1">Recent Sessions</h3>
          {sessions.length === 0 && !loading ? (
            <div className="bg-white rounded-2xl p-8 text-center border-2 border-dashed border-gray-200">
              <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-medium">No sessions found</p>
              <button 
                onClick={() => setIsModalOpen(true)}
                className="mt-3 text-blue-600 text-sm font-semibold hover:underline"
              >
                Create your first session
              </button>
            </div>
          ) : (
            sessions.map((session) => (
              <motion.div
                layoutId={session.id}
                key={session.id}
                onClick={() => setSelectedSession(session)}
                className={cn(
                  "p-4 rounded-2xl border cursor-pointer transition-all",
                  selectedSession?.id === session.id 
                    ? "bg-blue-50 border-blue-200 shadow-sm" 
                    : "bg-white border-gray-100 hover:border-gray-200"
                )}
              >
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-bold text-gray-900 group-hover:text-blue-600 transition-colors uppercase truncate">
                    {session.title}
                  </h4>
                  <span className={cn(
                    "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase",
                    session.status === 'active' ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                  )}>
                    {session.status}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatDate(session.startTime)}</span>
                </div>
              </motion.div>
            ))
          )}
        </div>

        {/* Session Detail & Results */}
        <div className="lg:col-span-2">
          {selectedSession ? (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
            >
              <div className="p-6 border-b border-gray-100 bg-gray-50/50">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-2xl font-bold text-gray-900 mb-1">{selectedSession.title}</h3>
                    <div className="flex items-center gap-4 text-sm text-gray-500">
                      <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" /> {new Date(selectedSession.startTime).toLocaleDateString()}</span>
                      <span className="flex items-center gap-1.5"><Users className="w-4 h-4" /> {attendance.length} Present</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => handleDeleteSession(selectedSession.id)}
                      className="p-2 text-gray-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={() => setSelectedSession(null)}
                      className="p-2 text-gray-400 hover:text-gray-900 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* QR Code Section */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-gray-900 flex items-center gap-2">
                        <QrIcon className="w-5 h-5 text-blue-600" />
                        Session QR Code
                      </h4>
                      {selectedSession.status === 'active' && (
                        <button 
                          onClick={() => handleCloseSession(selectedSession.id)}
                          className="text-xs font-bold text-red-600 hover:underline px-2 py-1 rounded hover:bg-red-50"
                        >
                          Close Session
                        </button>
                      )}
                    </div>
                    
                    <div className="bg-white p-6 rounded-3xl border-2 border-gray-50 flex flex-col items-center justify-center shadow-inner aspect-square">
                      {selectedSession.status === 'active' ? (
                        <>
                          <QRCodeSVG 
                            value={JSON.stringify({
                              id: selectedSession.id,
                              secret: selectedSession.dynamicSecret,
                              t: Date.now(),
                              v: qrCounter // Version/Rotation counter
                            })} 
                            size={200}
                            level="H"
                            includeMargin={false}
                          />
                          <p className="mt-4 text-[10px] text-gray-400 font-mono">ID: {selectedSession.id}</p>
                        </>
                      ) : (
                        <div className="text-center">
                          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <X className="w-8 h-8 text-gray-400" />
                          </div>
                          <p className="text-gray-500 font-medium">QR Code Expired</p>
                          <p className="text-xs text-gray-400">This session has been closed.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Attendance List */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-gray-900 flex items-center gap-2">
                        <Users className="w-5 h-5 text-blue-600" />
                        Attendance Log
                      </h4>
                      <button 
                        onClick={exportToCSV}
                        disabled={attendance.length === 0}
                        className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1 disabled:text-gray-300"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        Export
                      </button>
                    </div>

                    <div className="max-h-[400px] overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                      {attendance.length === 0 ? (
                        <div className="py-12 text-center">
                          <Users className="w-8 h-8 text-gray-200 mx-auto mb-2" />
                          <p className="text-gray-400 text-sm">No one has checked in yet.</p>
                        </div>
                      ) : (
                        attendance.map((record, idx) => (
                          <div key={idx} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex justify-between items-center">
                            <div className="flex items-center gap-3">
                              <div className="bg-white px-2 py-1 rounded-lg border border-gray-100 text-[10px] font-bold text-blue-600 font-mono">
                                {record.studentRegisterNumber || 'N/A'}
                              </div>
                              <div>
                                <p className="text-sm font-bold text-gray-900">{record.studentName}</p>
                                <p className="text-[10px] text-gray-500">{record.studentEmail}</p>
                              </div>
                            </div>
                            <span className="text-[10px] text-gray-400 bg-white px-2 py-1 rounded-lg border border-gray-100">
                              {new Date(record.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <div className="h-[600px] flex flex-col items-center justify-center bg-white rounded-3xl border-2 border-dashed border-gray-100 text-center p-8">
              <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
                <Users className="w-10 h-10 text-gray-200" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">Select a session to view details</h3>
              <p className="text-gray-500 max-w-xs">Once you select a session, you'll see the QR code and real-time attendance tracking.</p>
            </div>
          )}
        </div>
      </div>
    ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Add Students Form */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm">
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-600" />
                Add Authorized Students
              </h3>
              <form onSubmit={handleAddStudents} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Register Numbers</label>
                  <textarea 
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm font-mono min-h-[200px]"
                    placeholder="Enter reg numbers separated by comma, space or newline&#10;e.g. REG101, REG102, REG103"
                    value={studentInput}
                    onChange={(e) => setStudentInput(e.target.value)}
                    required
                  />
                </div>
                <button 
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-lg transition-all active:scale-95 disabled:opacity-50"
                >
                  {loading ? "Adding..." : "Add to Allowed List"}
                </button>
              </form>
            </div>
            
            <div className="bg-blue-50 rounded-2xl p-4 border border-blue-100">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-blue-900">Why manage students?</p>
                  <p className="text-xs text-blue-700 mt-1">Only students whose Register Number is in this list can login and mark attendance.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Allowed Students List */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
                Authorized Register Numbers ({allowedStudents.length})
              </h3>
            </div>
            
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-2">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 max-h-[600px] overflow-y-auto p-2 custom-scrollbar">
                {allowedStudents.length === 0 ? (
                  <div className="col-span-full py-20 text-center">
                    <UserCheck className="w-12 h-12 text-gray-200 mx-auto mb-4" />
                    <p className="text-gray-500 font-medium">No students authorized yet</p>
                    <p className="text-xs text-gray-400">Use the form on the left to add your class list.</p>
                  </div>
                ) : (
                  allowedStudents.sort().map(id => (
                    <div key={id} className="group flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100 hover:border-blue-200 transition-all">
                      <span className="text-xs font-bold text-gray-700">{id}</span>
                      <button 
                        onClick={() => handleRemoveStudent(id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Session Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-8 max-w-md w-full relative z-10 shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-2xl font-bold text-gray-900">New Session</h3>
                <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleCreateSession} className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Class / Session Title</label>
                  <input 
                    type="text" 
                    required
                    placeholder="e.g. Mathematics - Lecture 1"
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Duration (minutes)</label>
                  <select 
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                  >
                    <option value="15">15 Minutes</option>
                    <option value="30">30 Minutes</option>
                    <option value="60">1 Hour</option>
                    <option value="120">2 Hours</option>
                  </select>
                </div>

                <button 
                  type="submit"
                  className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-lg transition-all active:scale-95"
                >
                  Create Session
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
