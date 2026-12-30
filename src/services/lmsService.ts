import {
  Lesson,
  HomeworkTask,
  HomeworkSubmission,
  StudentLeaderboardItem,
} from '../types/lms';
import { Student, AttendanceRecord } from '../types/crm';
import { isSupabaseConfigured, requireSupabase } from '../lib/supabase';
import { resolveEntityUuid } from '../lib/entityResolver';
import { formatSupabaseError } from '../lib/crmUtils';
import { isUuid } from '../lib/ids';

interface CodeJoinRef {
  code?: string | null;
}

function resolveJoinedCode(
  joined: CodeJoinRef | CodeJoinRef[] | null | undefined,
  rawUuid: string | null | undefined
): string {
  if (!rawUuid) return '';
  if (Array.isArray(joined)) {
    return joined[0]?.code || rawUuid;
  }
  return joined?.code || rawUuid;
}

// ─────────────────────────────────────────────────────────────────────────────
// LESSONS SERVICE (Supabase-backed with code/UUID normalization)
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchAllLessons(): Promise<Lesson[]> {
  if (!isSupabaseConfigured) return [];
  const client = requireSupabase();

  const { data, error } = await client
    .from('lessons')
    .select('*, groups(code), teachers(code)')
    .order('lesson_number', { ascending: true })
    .limit(2000);

  if (error) {
    throw formatSupabaseError(error, 'Darslarni bazadan yuklashda xatolik yuz berdi.');
  }

  return (data || []).map((item: any) => ({
    id: item.code || item.id,
    code: item.code,
    groupId: resolveJoinedCode(item.groups, item.group_id),
    teacherId: resolveJoinedCode(item.teachers, item.teacher_id),
    lessonNumber: item.lesson_number ?? 1,
    title: item.title,
    description: item.description || undefined,
    videoUrl: item.video_url || undefined,
    materialsUrl: item.materials_url || undefined,
    date: item.date || new Date().toISOString().split('T')[0],
    createdAt: item.created_at,
  }));
}

export async function saveLesson(lesson: Lesson): Promise<Lesson> {
  const client = requireSupabase();
  const groupUuid = await resolveEntityUuid('groups', lesson.groupId);
  const teacherUuid = lesson.teacherId
    ? await resolveEntityUuid('teachers', lesson.teacherId).catch(() => null)
    : null;

  const payload = {
    code: lesson.code || lesson.id,
    group_id: groupUuid,
    teacher_id: teacherUuid && isUuid(teacherUuid) ? teacherUuid : null,
    lesson_number: lesson.lessonNumber || 1,
    title: lesson.title,
    description: lesson.description || null,
    video_url: lesson.videoUrl || null,
    materials_url: lesson.materialsUrl || null,
    date: lesson.date || new Date().toISOString().split('T')[0],
  };

  const { data, error } = await client
    .from('lessons')
    .upsert(payload, { onConflict: 'code' })
    .select()
    .single();

  if (error) {
    throw formatSupabaseError(error, 'Darsni bazaga saqlashda xatolik yuz berdi.');
  }

  return {
    ...lesson,
    id: data.code || data.id,
    code: data.code || lesson.code,
    createdAt: data.created_at || lesson.createdAt,
  };
}

export async function deleteLesson(lessonId: string): Promise<void> {
  const client = requireSupabase();
  const query = isUuid(lessonId)
    ? client.from('lessons').delete().eq('id', lessonId)
    : client.from('lessons').delete().eq('code', lessonId);

  const { error } = await query;
  if (error) {
    throw formatSupabaseError(error, 'Darsni o‘chirishda xatolik yuz berdi.');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HOMEWORK TASKS SERVICE (Supabase-backed with code/UUID normalization)
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchAllHomeworkTasks(): Promise<HomeworkTask[]> {
  if (!isSupabaseConfigured) return [];
  const client = requireSupabase();

  const { data, error } = await client
    .from('homework_tasks')
    .select('*, groups(code), teachers(code), lessons(code)')
    .order('created_at', { ascending: false })
    .limit(2000);

  if (error) {
    throw formatSupabaseError(error, 'Uyga vazifalarni bazadan yuklashda xatolik yuz berdi.');
  }

  return (data || []).map((item: any) => ({
    id: item.code || item.id,
    code: item.code,
    lessonId: item.lesson_id ? resolveJoinedCode(item.lessons, item.lesson_id) : undefined,
    groupId: resolveJoinedCode(item.groups, item.group_id),
    teacherId: resolveJoinedCode(item.teachers, item.teacher_id),
    title: item.title,
    description: item.description,
    maxScore: item.max_score || 100,
    deadline: item.deadline || undefined,
    attachmentUrl: item.attachment_url || undefined,
    createdAt: item.created_at,
  }));
}

export async function saveHomeworkTask(task: HomeworkTask): Promise<HomeworkTask> {
  const client = requireSupabase();
  const groupUuid = await resolveEntityUuid('groups', task.groupId);
  const teacherUuid = task.teacherId
    ? await resolveEntityUuid('teachers', task.teacherId).catch(() => null)
    : null;

  let lessonUuid: string | null = null;
  if (task.lessonId) {
    if (isUuid(task.lessonId)) {
      lessonUuid = task.lessonId;
    } else {
      const { data: lessonRow } = await client
        .from('lessons')
        .select('id')
        .eq('code', task.lessonId)
        .maybeSingle();
      lessonUuid = lessonRow?.id ?? null;
    }
  }

  const payload = {
    code: task.code || task.id,
    lesson_id: lessonUuid,
    group_id: groupUuid,
    teacher_id: teacherUuid && isUuid(teacherUuid) ? teacherUuid : null,
    title: task.title,
    description: task.description,
    max_score: Math.max(1, task.maxScore || 100),
    deadline: task.deadline || null,
    attachment_url: task.attachmentUrl || null,
  };

  const { data, error } = await client
    .from('homework_tasks')
    .upsert(payload, { onConflict: 'code' })
    .select()
    .single();

  if (error) {
    throw formatSupabaseError(error, 'Uyga vazifani bazaga saqlashda xatolik yuz berdi.');
  }

  return {
    ...task,
    id: data.code || data.id,
    code: data.code || task.code,
    createdAt: data.created_at || task.createdAt,
  };
}

export async function deleteHomeworkTask(taskId: string): Promise<void> {
  const client = requireSupabase();
  const query = isUuid(taskId)
    ? client.from('homework_tasks').delete().eq('id', taskId)
    : client.from('homework_tasks').delete().eq('code', taskId);

  const { error } = await query;
  if (error) {
    throw formatSupabaseError(error, 'Uyga vazifani o‘chirishda xatolik yuz berdi.');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HOMEWORK SUBMISSIONS & GRADING (Supabase-backed with code/UUID normalization)
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchAllSubmissions(): Promise<HomeworkSubmission[]> {
  if (!isSupabaseConfigured) return [];
  const client = requireSupabase();

  const { data, error } = await client
    .from('homework_submissions')
    .select('*, homework_tasks(code, title, max_score), students(code, full_name, avatar)')
    .order('submitted_at', { ascending: false })
    .limit(3000);

  if (error) {
    throw formatSupabaseError(error, 'Vazifa topshiriqlarini bazadan yuklashda xatolik yuz berdi.');
  }

  return (data || []).map((item: any) => {
    const taskJoin = Array.isArray(item.homework_tasks)
      ? item.homework_tasks[0]
      : item.homework_tasks;
    const studentJoin = Array.isArray(item.students) ? item.students[0] : item.students;

    return {
      id: item.id,
      taskId: taskJoin?.code || item.task_id,
      taskTitle: taskJoin?.title || undefined,
      maxScore: taskJoin?.max_score || undefined,
      studentId: studentJoin?.code || item.student_id,
      studentName: studentJoin?.full_name || undefined,
      studentAvatar: studentJoin?.avatar || undefined,
      submissionText: item.submission_text || undefined,
      attachmentUrl: item.attachment_url || undefined,
      score: item.score !== null ? Number(item.score) : null,
      teacherFeedback: item.teacher_feedback || undefined,
      status: item.status,
      submittedAt: item.submitted_at,
      gradedAt: item.graded_at || undefined,
    };
  });
}

async function resolveTaskUuid(taskIdOrCode: string): Promise<string> {
  if (isUuid(taskIdOrCode)) return taskIdOrCode;
  const client = requireSupabase();
  const { data, error } = await client
    .from('homework_tasks')
    .select('id')
    .eq('code', taskIdOrCode)
    .maybeSingle();
  if (error || !data?.id) {
    throw new Error('Topshiriq bazada topilmadi.');
  }
  return data.id;
}

export async function submitStudentHomework(
  submission: Omit<HomeworkSubmission, 'id' | 'status' | 'submittedAt'>
): Promise<HomeworkSubmission> {
  const client = requireSupabase();
  const taskUuid = await resolveTaskUuid(submission.taskId);
  const studentUuid = await resolveEntityUuid('students', submission.studentId);

  const payload = {
    task_id: taskUuid,
    student_id: studentUuid,
    submission_text: submission.submissionText || null,
    attachment_url: submission.attachmentUrl || null,
    status: 'pending',
    submitted_at: new Date().toISOString(),
  };

  const { data, error } = await client
    .from('homework_submissions')
    .upsert(payload, { onConflict: 'task_id,student_id' })
    .select()
    .single();

  if (error) {
    throw formatSupabaseError(error, 'Vazifani yuborishda xatolik yuz berdi.');
  }

  return {
    ...submission,
    id: data.id,
    status: data.status,
    submittedAt: data.submitted_at,
  };
}

export async function gradeHomeworkSubmission(
  submissionId: string,
  score: number,
  teacherFeedback: string,
  teacherName = 'O‘qituvchi'
): Promise<HomeworkSubmission> {
  const client = requireSupabase();
  const validScore = Math.max(0, Math.min(100, Math.round(score)));
  const gradedAt = new Date().toISOString();

  const { data, error } = await client
    .from('homework_submissions')
    .update({
      score: validScore,
      teacher_feedback: teacherFeedback,
      status: 'graded',
      graded_at: gradedAt,
    })
    .eq('id', submissionId)
    .select('*, homework_tasks(code), students(code)')
    .single();

  if (error) {
    throw formatSupabaseError(error, 'Bahoni saqlashda xatolik yuz berdi.');
  }

  return {
    id: data.id,
    taskId: resolveJoinedCode((data as any).homework_tasks, data.task_id),
    studentId: resolveJoinedCode((data as any).students, data.student_id),
    submissionText: data.submission_text || undefined,
    attachmentUrl: data.attachment_url || undefined,
    score: data.score !== null ? Number(data.score) : validScore,
    teacherFeedback: data.teacher_feedback || teacherFeedback,
    status: 'graded',
    submittedAt: data.submitted_at,
    gradedAt: data.graded_at || gradedAt,
    gradedByName: teacherName,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// LEADERBOARD & RANKINGS GENERATOR
// ─────────────────────────────────────────────────────────────────────────────

export function calculateLeaderboard(
  students: Student[],
  submissions: HomeworkSubmission[],
  attendanceRecords: AttendanceRecord[],
  groupId?: string | null
): StudentLeaderboardItem[] {
  const targetStudents = groupId
    ? students.filter((s) => s.groupId === groupId)
    : students.filter((s) => s.status === 'Active' || s.status === 'Trial');

  const leaderboard: StudentLeaderboardItem[] = targetStudents.map((student) => {
    const studentSubs = submissions.filter((s) => s.studentId === student.id);
    const gradedSubs = studentSubs.filter(
      (s) => s.status === 'graded' && s.score !== null && s.score !== undefined
    );

    const totalScore = gradedSubs.reduce((acc, curr) => acc + (curr.score || 0), 0);
    const averageScore =
      gradedSubs.length > 0 ? Math.round(totalScore / gradedSubs.length) : 0;

    const studentAttendance = attendanceRecords.filter((r) => r.studentId === student.id);
    const attended = studentAttendance.filter(
      (r) => r.status === 'Present' || r.status === 'Late'
    ).length;
    const attendanceRate =
      studentAttendance.length > 0
        ? Math.round((attended / studentAttendance.length) * 100)
        : 0;

    const compositePoints =
      gradedSubs.length > 0 || studentAttendance.length > 0
        ? Math.round(averageScore * 0.75 + attendanceRate * 0.25)
        : 0;

    return {
      studentId: student.id,
      studentName: student.fullName,
      avatar: student.avatar,
      groupId: student.groupId,
      groupName: student.groupName,
      totalSubmissions: studentSubs.length,
      gradedSubmissions: gradedSubs.length,
      averageScore,
      attendanceRate,
      totalPoints: compositePoints,
      rank: 0,
    };
  });

  leaderboard.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) {
      return b.totalPoints - a.totalPoints;
    }
    return b.averageScore - a.averageScore;
  });

  return leaderboard.map((item, index) => ({
    ...item,
    rank: index + 1,
  }));
}
