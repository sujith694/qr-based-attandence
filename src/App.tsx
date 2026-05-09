import React, { useState, useEffect } from 'react';
import { 
  onAuthStateChanged, 
  signOut,
  signInAnonymously,
  type User as FirebaseUser 
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  onSnapshot,
  collection,
  query,
  where,
  orderBy
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { UserProfile, UserRole, StaffAccount } from './types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  QrCode, 
  LogOut, 
  User as UserIcon, 
  ShieldCheck, 
  BookOpen, 
  Plus, 
  ArrowLeft,
  Loader2,
  AlertTriangle,
  Lock,
  ChevronRight,
  ShieldAlert
} from 'lucide-react';
import TeacherDashboard from './components/TeacherDashboard';
import StudentDashboard from './components/StudentDashboard';
import SuperAdminDashboard from './components/SuperAdminDashboard';

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'home' | 'student-login' | 'teacher-login' | 'admin-login'>('home');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Form States
  const [regNo, setRegNo] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [teacherPass, setTeacherPass] = useState('');
  const [adminPass, setAdminPass] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);
      if (firebaseUser) {
        setUser(firebaseUser);
        try {
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            setProfile(userDoc.data() as UserProfile);
          }
        } catch (err) {
          console.error("Critical: Profile fetch failed", err);
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regNo.trim() || isLoggingIn) return;

    try {
      setIsLoggingIn(true);
      setError(null);
      
      const { user: anonUser } = await signInAnonymously(auth);
      const regDoc = await getDoc(doc(db, 'allowed_students', regNo.trim().toUpperCase()));
      
      if (regDoc.exists()) {
        const newProfile: UserProfile = {
          uid: anonUser.uid,
          displayName: `Student ${regNo.toUpperCase()}`,
          role: 'student',
          registerNumber: regNo.toUpperCase(),
        };
        await setDoc(doc(db, 'users', anonUser.uid), newProfile);
        setProfile(newProfile);
      } else {
        await signOut(auth);
        setError("Register Number not authorized.");
      }
    } catch (err: any) {
      console.error("Student login error:", err);
      if (err.code === 'auth/admin-restricted-operation') {
        setError("Anonymous Login is disabled. Please enable 'Anonymous' in Firebase Console > Authentication > Sign-in method.");
      } else {
        setError("Login failed. Check connection.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleTeacherLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherName.trim() || !teacherPass.trim() || isLoggingIn) return;

    try {
      setIsLoggingIn(true);
      setError(null);
      
      const { user: anonUser } = await signInAnonymously(auth);
      const staffDoc = await getDoc(doc(db, 'staff_accounts', teacherName.trim()));
      
      if (staffDoc.exists() && staffDoc.data().password === teacherPass.trim()) {
        const newProfile: UserProfile = {
          uid: anonUser.uid,
          displayName: teacherName.trim(),
          role: 'staff',
          staffId: teacherName.trim(), // Link to persistent staff account
        };
        await setDoc(doc(db, 'users', anonUser.uid), newProfile);
        setProfile(newProfile);
      } else {
        await signOut(auth);
        setError("Invalid Name or Password.");
      }
    } catch (err: any) {
      console.error("Teacher login error:", err);
      if (err.code === 'auth/admin-restricted-operation') {
        setError("Anonymous Login is disabled. Please enable it in Firebase Console.");
      } else {
        setError("Login failed.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPass !== 'password' || isLoggingIn) {
      setError("Incorrect Admin Password.");
      return;
    }

    try {
      setIsLoggingIn(true);
      setError(null);
      const { user: anonUser } = await signInAnonymously(auth);
      const newProfile: UserProfile = {
        uid: anonUser.uid,
        displayName: "System Admin",
        role: 'super',
        adminId: 'master_admin', // Persistent admin ID
      };
      await setDoc(doc(db, 'users', anonUser.uid), newProfile);
      setProfile(newProfile);
    } catch (err: any) {
      if (err.code === 'auth/admin-restricted-operation') {
        setError("Anonymous Login is disabled. Please enable it in Firebase Console.");
      } else {
        setError("Admin login failed.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setView('home');
    setRegNo('');
    setTeacherName('');
    setTeacherPass('');
    setAdminPass('');
    signOut(auth);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-10 h-10 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center border border-gray-100"
        >
          <div className="w-20 h-20 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <QrCode className="w-10 h-10 text-blue-600" />
          </div>
          <h1 className="text-3xl font-black text-gray-900 mb-2 uppercase tracking-tighter">QR-Based Attendance</h1>
          <p className="text-gray-500 mb-8 font-medium">Smart institutional attendance tracking.</p>

          {error && (
            <div className={`mb-6 p-5 border-2 rounded-3xl space-y-3 text-left shadow-sm ${
              error.includes("Anonymous") ? "bg-amber-50 border-amber-100" : "bg-red-50 border-red-100"
            }`}>
              <div className={`flex items-center gap-3 font-black uppercase text-xs tracking-widest ${
                error.includes("Anonymous") ? "text-amber-600" : "text-red-600"
              }`}>
                {error.includes("Anonymous") ? <ShieldAlert className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                <span>{error.includes("Anonymous") ? "Initial Setup Required" : "Security Notice / Error"}</span>
              </div>
              <div className={`text-sm leading-relaxed font-medium ${
                error.includes("Anonymous") ? "text-amber-700" : "text-red-700"
              }`}>
                {error.includes("Anonymous") ? (
                  <>
                    <p className="mb-2"><strong>The system can't authenticate temporary users yet.</strong></p>
                    <p className="text-xs opacity-80 mb-3">Please follow these 30-second steps in your Firebase Console to fix this:</p>
                    <ol className="text-xs list-decimal list-inside space-y-1 opacity-80 mb-4">
                      <li>Use the button below to open your Auth settings</li>
                      <li>Click <strong>"Add new provider"</strong></li>
                      <li>Select <strong>"Anonymous"</strong> and toggle <strong>"Enable"</strong></li>
                      <li>Click <strong>"Save"</strong> and return here to login</li>
                    </ol>
                    <div className="flex flex-wrap gap-2">
                      <a 
                        href="https://console.firebase.google.com/project/_/authentication/providers" 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-xl text-xs font-bold hover:bg-amber-700 transition-all shadow-sm"
                      >
                        Open Firebase Console <ChevronRight className="w-3 h-3" />
                      </a>
                      <button 
                        onClick={() => setError(null)}
                        className="px-4 py-2 bg-white border border-amber-200 text-amber-700 rounded-xl text-xs font-bold hover:bg-amber-100 transition-all"
                      >
                        Try Again
                      </button>
                    </div>
                  </>
                ) : (
                  <p>{error}</p>
                )}
              </div>
            </div>
          )}

          <div className="space-y-4">
            {view === 'home' && (
              <div className="grid grid-cols-1 gap-4">
                <button
                  onClick={() => setView('student-login')}
                  className="w-full py-5 px-6 bg-white border-2 border-blue-500 text-blue-600 font-bold rounded-2xl shadow-sm hover:bg-blue-50 transition-all flex items-center gap-4 text-left"
                >
                  <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                    <BookOpen className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="block text-lg font-black uppercase tracking-tight">Student Login</span>
                    <span className="block text-xs font-medium text-blue-400">Scan QR & Mark Presence</span>
                  </div>
                  <ChevronRight className="w-5 h-5 ml-auto opacity-30" />
                </button>

                <button
                  onClick={() => setView('teacher-login')}
                  className="w-full py-5 px-6 bg-blue-600 text-white font-bold rounded-2xl shadow-lg hover:bg-blue-700 transition-all flex items-center gap-4 text-left"
                >
                  <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="block text-lg font-black uppercase tracking-tight">Teacher Login</span>
                    <span className="block text-xs font-medium text-blue-200">Manage Classes & Students</span>
                  </div>
                  <ChevronRight className="w-5 h-5 ml-auto opacity-30" />
                </button>

                <button
                  onClick={() => setView('admin-login')}
                  className="w-full py-5 px-6 bg-indigo-600 text-white font-bold rounded-2xl shadow-lg hover:bg-indigo-700 transition-all flex items-center gap-4 text-left"
                >
                  <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                    <Lock className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="block text-lg font-black uppercase tracking-tight">Admin Login</span>
                    <span className="block text-xs font-medium text-indigo-200">System Control & Teachers</span>
                  </div>
                  <ChevronRight className="w-5 h-5 ml-auto opacity-30" />
                </button>

                <div className="mt-8 p-6 bg-gray-100 rounded-3xl text-center space-y-2">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">System Overview</p>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    <strong>Admin</strong> creates Teacher accounts. <strong>Teachers</strong> create attendance sessions. <strong>Students</strong> scan QR codes from the board.
                  </p>
                </div>
              </div>
            )}

            {view === 'student-login' && (
              <form onSubmit={handleStudentLogin} className="space-y-4 text-left">
                <button type="button" onClick={() => setView('home')} className="flex items-center gap-2 text-sm text-gray-400 mb-2">
                  <ArrowLeft className="w-4 h-4" /> Back to options
                </button>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">Register Number</label>
                  <input 
                    type="text"
                    required
                    placeholder="Enter your Reg No."
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 font-bold"
                    value={regNo}
                    onChange={(e) => setRegNo(e.target.value.toUpperCase())}
                  />
                </div>
                <button 
                  disabled={isLoggingIn}
                  className="w-full py-4 bg-blue-600 text-white rounded-2xl font-bold shadow-lg hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
                >
                  {isLoggingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : "Student Login"}
                </button>
              </form>
            )}

            {view === 'teacher-login' && (
              <form onSubmit={handleTeacherLogin} className="space-y-4 text-left">
                <button type="button" onClick={() => setView('home')} className="flex items-center gap-2 text-sm text-gray-400 mb-2">
                  <ArrowLeft className="w-4 h-4" /> Back to options
                </button>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">Teacher Name</label>
                  <input 
                    type="text"
                    required
                    placeholder="Enter assigned name"
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 font-bold"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">Password</label>
                  <input 
                    type="password"
                    required
                    placeholder="••••••••"
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500"
                    value={teacherPass}
                    onChange={(e) => setTeacherPass(e.target.value)}
                  />
                </div>
                <button 
                  disabled={isLoggingIn}
                  className="w-full py-4 bg-blue-600 text-white rounded-2xl font-bold shadow-lg hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
                >
                  {isLoggingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : "Teacher Login"}
                </button>
              </form>
            )}

            {view === 'admin-login' && (
              <form onSubmit={handleAdminLogin} className="space-y-4 text-left">
                <button type="button" onClick={() => setView('home')} className="flex items-center gap-2 text-sm text-gray-400 mb-2">
                  <ArrowLeft className="w-4 h-4" /> Back to options
                </button>
                <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-xl flex gap-3 text-indigo-700 text-xs mb-2">
                  <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                  <p>System Admin access: Use password "password" to manage teachers.</p>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">Admin Password</label>
                  <input 
                    type="password"
                    required
                    placeholder="••••••••"
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500"
                    value={adminPass}
                    onChange={(e) => setAdminPass(e.target.value)}
                  />
                </div>
                <button 
                  disabled={isLoggingIn}
                  className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-2"
                >
                  {isLoggingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : "Admin Access"}
                </button>
              </form>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-1.5 rounded-lg">
              <QrCode className="w-6 h-6 text-white" />
            </div>
            <span className="font-bold text-lg hidden sm:block">AttendancePro</span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 bg-gray-50 px-3 py-1.5 rounded-full border border-gray-100">
              <div className="text-right">
                <p className="text-sm font-semibold leading-none">{profile.displayName}</p>
                <p className="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">
                  {profile.role === 'super' ? 'System Admin' : profile.role === 'staff' ? 'Teacher' : `Student [${profile.registerNumber}]`}
                </p>
              </div>
              <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-blue-600">
                <UserIcon className="w-4 h-4" />
              </div>
            </div>
            <button 
              onClick={handleLogout}
              className="p-2 text-gray-400 hover:text-red-600 transition-colors"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        <AnimatePresence mode="wait">
          {profile.role === 'super' ? (
            <SuperAdminDashboard />
          ) : profile.role === 'staff' ? (
            <TeacherDashboard profile={profile} />
          ) : (
            <StudentDashboard profile={profile} />
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
