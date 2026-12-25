export type UserRole = 'admin' | 'teacher' | 'student' | 'parent';

export interface UserProfile {
  id: string;
  role: UserRole;
  fullName: string;
  avatar?: string;
  email: string;
  phone?: string;
  teacherId?: string;
  studentId?: string;
  studentIds?: string[];
  branchId?: string;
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
