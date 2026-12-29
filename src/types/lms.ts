export type UserRole = 'admin' | 'teacher' | 'student' | 'parent';

export type DbUserRole =
  | 'super_admin'
  | 'admin'
  | 'manager'
  | 'teacher'
  | 'student'
  | 'parent';

export interface UserProfile {
  id: string;
  username?: string;
  role: UserRole;
  dbRole?: DbUserRole;
  fullName: string;
  avatar?: string;
  email: string;
  phone?: string;
  teacherId?: string;
  studentId?: string;
  studentIds?: string[];
  branchId?: string;
  branchIds?: string[];
  isActive?: boolean;
  mustChangePassword?: boolean;
}

export interface ManagedUserRecord {
  id: string;
  username: string;
  fullName: string;
  dbRole: DbUserRole;
  email: string;
  phone?: string;
  branchId?: string | null;
  branchIds: string[];
  teacherId?: string | null;
  studentId?: string | null;
  studentIds: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface Lesson {
  id: string;
  code?: string;
  groupId: string;
  groupName?: string;
  teacherId: string;
  teacherName?: string;
  lessonNumber: number;
  title: string;
  description?: string;
  videoUrl?: string;
  materialsUrl?: string;
  date: string;
  createdAt?: string;
}

export interface HomeworkTask {
  id: string;
  code?: string;
  lessonId?: string;
  lessonTitle?: string;
  groupId: string;
  groupName?: string;
  teacherId: string;
  title: string;
  description: string;
  maxScore: number;
  deadline?: string;
  attachmentUrl?: string;
  createdAt?: string;
}

export type SubmissionStatus = 'pending' | 'graded' | 'late' | 'resubmit';

export interface HomeworkSubmission {
  id: string;
  taskId: string;
  taskTitle?: string;
  maxScore?: number;
  studentId: string;
  studentName?: string;
  studentAvatar?: string;
  groupId?: string;
  groupName?: string;
  submissionText?: string;
  attachmentUrl?: string;
  score?: number | null;
  teacherFeedback?: string;
  status: SubmissionStatus;
  submittedAt: string;
  gradedAt?: string;
  gradedByName?: string;
}

export interface StudentLeaderboardItem {
  studentId: string;
  studentName: string;
  avatar?: string;
  groupId: string;
  groupName: string;
  totalSubmissions: number;
  gradedSubmissions: number;
  averageScore: number;
  attendanceRate: number;
  totalPoints: number;
  rank: number;
}
