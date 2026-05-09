export type UserRole = 'super' | 'staff' | 'student';

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  role: UserRole;
  deviceId?: string;
  registerNumber?: string;
  staffId?: string; // Persistent name-based ID for teachers
  adminId?: string; // Persistent ID for admin
}

export interface StaffAccount {
  id: string; // will be Name
  password: string;
  createdAt: number;
}

export interface LocationData {
  latitude: number;
  longitude: number;
  radius?: number;
}

export interface Session {
  id: string;
  title: string;
  creatorId: string;
  startTime: number;
  endTime: number;
  location?: LocationData;
  dynamicSecret: string;
  status: 'active' | 'closed';
  createdAt: number;
  allowedRegNumbers?: string[];
}

export interface AttendanceRecord {
  sessionId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentRegisterNumber?: string;
  timestamp: number;
  deviceInfo?: string;
  location?: LocationData;
}
