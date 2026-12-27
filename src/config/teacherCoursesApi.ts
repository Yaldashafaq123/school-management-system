// src/config/teacherCoursesApi.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { apiRequest, BASE_URL } from "./api";

// ═══════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════

export interface CourseObjective {
  id?: number;
  text: string;
}
export interface CourseRequirement {
  id?: number;
  text: string;
}

export interface LessonAttachment {
  id: number;
  lessonId: number;
  title: string;
  type: "VIDEO" | "AUDIO" | "PDF" | "IMAGE" | "LINK";
  url: string;
  fileSize?: string;
  createdAt?: string;
}

export interface Lesson {
  id?: number;
  title: string;
  description: string;
  videoUrl: string;
  duration: number;
  isFree: boolean;
  order: number;
  thumbnail?: string;
  course_id?: number;
  LessonAttachment?: LessonAttachment[];
  Assignment?: LessonAssignment[];
  LessonExam?: LessonExam[];
}

export interface Course {
  id: number;
  title: string;
  description: string;
  subject: string;
  duration: number;
  schedule?: string;
  capacity?: number;
  thumbnail_url?: string;
  teacher_id: number;
  teacher_name?: string;
  class_id: number | null;
  class_name?: string;
  student_count: number;
  revenue: number;
  rating: number;
  is_active: boolean;
  created_at: string;
  objectives?: CourseObjective[];
  requirements?: CourseRequirement[];
  lessons?: Lesson[];
}

export interface CourseStats {
  total: number;
  active: number;
  inactive: number;
  totalStudents: number;
  totalRevenue: number;
}

export interface Student {
  id: number;
  name: string;
  email: string;
  progress: number;
  last_active: string;
  profile_image?: string;
}

export interface AvailableStudent {
  id: number;
  name: string;
  email: string;
  class_name?: string;
  class_section?: string;
  profile_image?: string;
}

export interface Assignment {
  id: number;
  title: string;
  submissions: number;
  graded: number;
  average_grade: number;
  max_grade: number;
  due_date: string;
}

export interface Exam {
  id: number;
  title: string;
  submissions: number;
  graded: number;
  average_grade: number;
  max_score: number;
  date: string;
}

export interface LessonAssignment {
  id: number;
  title: string;
  description?: string | null;
  instructions?: string | null;
  dueDate: string;
  maxGrade: number;
  status: string;
  lessonId?: number | null;
  classId?: number;
  teacherId?: number;
}

export interface LessonExamQuestion {
  id?: number;
  text: string;
  type: "MCQ" | "SHORT" | "FILE";
  options?: any;
  answer?: string | null;
  marks: number;
  order?: number;
}

export interface LessonExam {
  id: number;
  lessonId: number;
  title: string;
  description?: string | null;
  duration: number;
  totalMarks: number;
  isPublished: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  LessonExamQuestion?: LessonExamQuestion[];
  _count?: { LessonExamSubmission: number };
}

// ═══════════════════════════════════════════════════════════════════
// MEDIA HELPERS
// ═══════════════════════════════════════════════════════════════════

const MEDIA_ORIGIN = BASE_URL.replace(/\/api\/?$/i, "");

const hostOf = (u: string) =>
  u
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .toLowerCase();

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return "";
  const raw = url.trim();
  if (!raw) return "";

  if (/^https?:\/\//i.test(raw)) {
    const rawHost = hostOf(raw);
    const isDevHost =
      /^(localhost|127\.0\.0\.1|10\.0\.2\.2|0\.0\.0\.0)(:\d+)?$/.test(rawHost);
    if (isDevHost || rawHost === hostOf(MEDIA_ORIGIN)) {
      return `${MEDIA_ORIGIN}${raw.replace(/^https?:\/\/[^/]+/i, "")}`;
    }
    return raw;
  }
  if (/^(file|content|blob|data|ph|assets-library):/i.test(raw)) return raw;
  return `${MEDIA_ORIGIN}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

function safeMediaUrl(v: any): string | undefined {
  if (!v) return undefined;
  const s = String(v).trim();
  if (!s) return undefined;
  if (/^(file|content|ph|blob|data|assets-library):/i.test(s)) return undefined;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/uploads/")) return s;
  if (/^uploads\//i.test(s)) return `/${s}`;
  return undefined;
}

function buildLessonBody(d: Partial<Lesson>) {
  const body: any = {
    title: d.title,
    description: d.description,
    videoUrl: d.videoUrl || "",
    duration: d.duration,
    order: d.order,
    isFree: d.isFree ?? (d as any).is_free,
  };
  // thumbnail: "" = remove; undefined = keep; "/uploads/..." or https:// = set
  if (d.thumbnail === "") {
    body.thumbnail = "";
  } else {
    const t = safeMediaUrl(d.thumbnail);
    if (t) body.thumbnail = t;
  }
  return body;
}

// ═══════════════════════════════════════════════════════════════════
// FILE UPLOAD
// ═══════════════════════════════════════════════════════════════════

type UploadKind = "image" | "video";

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  heic: "image/heic",
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  webm: "video/webm",
  "3gp": "video/3gpp",
};

function describeFile(
  uri: string,
  kind: UploadKind,
  hintName?: string,
  hintMime?: string,
) {
  const clean = uri.split("?")[0].toLowerCase();
  const ext = clean.includes(".") ? clean.split(".").pop() || "" : "";
  const mime =
    hintMime ||
    EXT_MIME[ext] ||
    (kind === "image" ? "image/jpeg" : "video/mp4");
  const finalExt = EXT_MIME[ext] ? ext : kind === "image" ? "jpg" : "mp4";
  return { mime, name: hintName || `${kind}-${Date.now()}.${finalExt}` };
}

async function appendFile(
  form: FormData,
  field: string,
  uri: string,
  name: string,
  mime: string,
) {
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    const typed = blob.type ? blob : new Blob([blob], { type: mime });
    (form as any).append(field, typed, name);
  } else {
    form.append(field, { uri, name, type: mime } as any);
  }
}

async function postFile(
  path: string,
  field: string,
  uri: string,
  name: string,
  mime: string,
): Promise<string> {
  const form = new FormData();
  await appendFile(form, field, uri, name, mime);
  const token = await AsyncStorage.getItem("auth_token");
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: form,
  });
  const raw = await response.text();
  let json: any = null;
  try {
    json = JSON.parse(raw);
  } catch {
    json = null;
  }
  if (!response.ok) {
    const detail = json?.message || (raw ? raw.slice(0, 100) : "");
    throw new Error(
      `${path} → HTTP ${response.status}${detail ? `: ${detail}` : ""}`,
    );
  }
  const url =
    json?.url ||
    json?.imageUrl ||
    json?.videoUrl ||
    json?.fileUrl ||
    json?.data?.url ||
    json?.file?.url ||
    "";
  if (!url) throw new Error(`${path} → پاسخ سرور آدرس فایل ندارد`);
  return String(url);
}

async function uploadWithFallback(
  kind: UploadKind,
  uri: string,
  hintName?: string,
  hintMime?: string,
): Promise<string> {
  const { name, mime } = describeFile(uri, kind, hintName, hintMime);
  const attempts: [string, string][] =
    kind === "image"
      ? [
          ["/teacher/upload/media", "file"],
          ["/upload", "image"],
        ]
      : [
          ["/teacher/upload/media", "file"],
          ["/upload/video", "video"],
        ];
  const errors: string[] = [];
  for (const [path, field] of attempts) {
    try {
      return await postFile(path, field, uri, name, mime);
    } catch (e: any) {
      errors.push(e?.message || String(e));
    }
  }
  throw new Error(errors.join("\n"));
}

// ═══════════════════════════════════════════════════════════════════
// API
// ═══════════════════════════════════════════════════════════════════

export const teacherCoursesApi = {
  // ── COURSES ──
  getCourses: async (): Promise<{
    success: boolean;
    data: Course[];
    stats: CourseStats;
  }> => {
    const response = await apiRequest("/teacher/courses", { method: "GET" });
    if (response.courses) {
      return {
        success: true,
        data: response.courses,
        stats: response.stats || {
          total: response.courses.length,
          active: 0,
          inactive: 0,
          totalStudents: 0,
          totalRevenue: 0,
        },
      };
    }
    return response;
  },
  getCourse: async (id: number): Promise<{ success: boolean; data: Course }> =>
    apiRequest(`/teacher/courses/${id}`, { method: "GET" }),
  getCourseManagement: async (id: number): Promise<any> =>
    apiRequest(`/teacher/courses/${id}/manage`, { method: "GET" }),
  createCourse: async (
    data: any,
  ): Promise<{ success: boolean; data: Course }> =>
    apiRequest("/teacher/courses", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateCourse: async (id: number, data: any): Promise<any> =>
    apiRequest(`/teacher/courses/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  toggleCourseStatus: async (id: number): Promise<any> =>
    apiRequest(`/teacher/courses/${id}/toggle`, { method: "PATCH" }),
  deleteCourse: async (id: number): Promise<any> =>
    apiRequest(`/teacher/courses/${id}`, { method: "DELETE" }),

  // ── STUDENTS IN COURSE ──
  getCourseStudents: async (id: number): Promise<any> =>
    apiRequest(`/teacher/courses/${id}/students`, { method: "GET" }),
  addStudent: async (courseId: number, email: string): Promise<any> =>
    apiRequest(`/teacher/courses/${courseId}/students`, {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  addStudentById: async (courseId: number, studentId: number): Promise<any> =>
    apiRequest(`/teacher/courses/${courseId}/students`, {
      method: "POST",
      body: JSON.stringify({ studentId }),
    }),
  removeStudent: async (courseId: number, studentId: number): Promise<any> =>
    apiRequest(`/teacher/courses/${courseId}/students/${studentId}`, {
      method: "DELETE",
    }),
  getAvailableStudents: async (
    courseId: number,
  ): Promise<{ success: boolean; data: AvailableStudent[] }> =>
    apiRequest(`/teacher/courses/${courseId}/available-students`, {
      method: "GET",
    }),
  getCourseAssignments: async (id: number): Promise<any> =>
    apiRequest(`/teacher/courses/${id}/assignments`, { method: "GET" }),
  getCourseExams: async (id: number): Promise<any> =>
    apiRequest(`/teacher/courses/${id}/exams`, { method: "GET" }),

  // ── UPLOADS ──
  uploadImage: async (
    imageUri: string,
    fileName?: string,
    mimeType?: string,
  ): Promise<{ success: boolean; url: string }> => {
    const url = await uploadWithFallback("image", imageUri, fileName, mimeType);
    return { success: true, url };
  },
  uploadVideo: async (
    videoUri: string,
    fileName?: string,
    mimeType?: string,
  ): Promise<{ success: boolean; url: string }> => {
    const url = await uploadWithFallback("video", videoUri, fileName, mimeType);
    return { success: true, url };
  },
  uploadMedia: async (
    fileUri: string,
    fileName: string,
    mimeType: string,
  ): Promise<{
    success: boolean;
    url: string;
    type: string;
    size: number;
    mimeType?: string;
  }> => {
    const kind: UploadKind = mimeType.startsWith("video") ? "video" : "image";
    const url = await uploadWithFallback(kind, fileUri, fileName, mimeType);
    return { success: true, url, type: kind, size: 0, mimeType };
  },

  // ── LESSONS ──
  getCourseLessons: async (
    courseId: number,
  ): Promise<{ success: boolean; data: Lesson[] }> =>
    apiRequest(`/teacher/courses/${courseId}/lessons`, { method: "GET" }),
  createLesson: async (
    courseId: number,
    lessonData: Partial<Lesson>,
  ): Promise<{ success: boolean; data: Lesson; message?: string }> =>
    apiRequest(`/teacher/courses/${courseId}/lessons`, {
      method: "POST",
      body: JSON.stringify(buildLessonBody(lessonData)),
    }),
  updateLesson: async (
    lessonId: number,
    lessonData: Partial<Lesson>,
  ): Promise<{ success: boolean; data: Lesson; message?: string }> =>
    apiRequest(`/teacher/lessons/${lessonId}`, {
      method: "PUT",
      body: JSON.stringify(buildLessonBody(lessonData)),
    }),
  deleteLesson: async (lessonId: number): Promise<any> =>
    apiRequest(`/teacher/lessons/${lessonId}`, { method: "DELETE" }),
  reorderLessons: async (
    courseId: number,
    orders: { id: number; order: number }[],
  ): Promise<{ success: boolean }> =>
    apiRequest(`/teacher/courses/${courseId}/lessons/reorder`, {
      method: "POST",
      body: JSON.stringify({ orders }),
    }),
  getLessonDetails: async (
    lessonId: number,
  ): Promise<{ success: boolean; data: Lesson }> =>
    apiRequest(`/teacher/lessons/${lessonId}/details`, { method: "GET" }),
  getLessonFullDetails: async (
    lessonId: number,
  ): Promise<{ success: boolean; data?: any }> =>
    apiRequest(`/teacher/lessons/${lessonId}/details`, { method: "GET" }),
  addLessonAttachment: async (
    lessonId: number,
    data: { title: string; type: string; url: string; fileSize?: string },
  ): Promise<{ success: boolean; data?: LessonAttachment }> =>
    apiRequest(`/teacher/lessons/${lessonId}/attachments`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  deleteLessonAttachment: async (
    lessonId: number,
    attachmentId: number,
  ): Promise<{ success: boolean }> =>
    apiRequest(`/teacher/lessons/${lessonId}/attachments/${attachmentId}`, {
      method: "DELETE",
    }),

  // ── HOMEWORK ──
  createLessonHomework: async (
    lessonId: number,
    data: {
      title: string;
      description?: string;
      instructions?: string;
      dueDate: string;
      max_points: number;
      is_published: boolean;
    },
  ): Promise<{ success: boolean; data?: any; message?: string }> =>
    apiRequest(`/teacher/lessons/${lessonId}/homework`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  createAssignment: async (
    lessonIdOrCourseId: number,
    data: {
      title: string;
      description?: string;
      instructions?: string;
      dueDate: string;
      max_points?: number;
      is_published?: boolean;
      courseId?: number;
      lessonId?: number;
      notify_students?: boolean;
    },
  ): Promise<{ success: boolean; data?: any; message?: string }> => {
    // If lessonId given → lesson homework endpoint
    if (data.lessonId) {
      return apiRequest(`/teacher/lessons/${data.lessonId}/homework`, {
        method: "POST",
        body: JSON.stringify({
          title: data.title,
          description: data.description ?? "",
          instructions: data.instructions ?? "",
          dueDate: data.dueDate,
          max_points: data.max_points ?? 20,
          is_published: data.is_published ?? true,
          courseId: data.courseId,
        }),
      });
    }
    // Otherwise course-level assignment
    return apiRequest(`/teacher/assignments`, {
      method: "POST",
      body: JSON.stringify({
        title: data.title,
        description: data.description || data.title,
        instructions: data.instructions ?? "",
        dueDate: data.dueDate,
        max_points: data.max_points ?? 20,
        is_published: data.is_published ?? true,
        courseId: data.courseId ?? lessonIdOrCourseId,
        notify_students: data.notify_students ?? false,
      }),
    });
  },

  updateAssignment: async (
    assignmentId: number,
    data: {
      title?: string;
      description?: string;
      instructions?: string;
      dueDate?: string;
      max_points?: number;
      is_published?: boolean;
      status?: string;
    },
  ): Promise<{ success: boolean; data?: any; message?: string }> => {
    const body: any = { ...data };
    if (data.is_published !== undefined && body.status === undefined) {
      body.status = data.is_published ? "PUBLISHED" : "DRAFT";
    }
    return apiRequest(`/teacher/assignments/${assignmentId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  },

  deleteAssignment: async (assignmentId: number): Promise<any> =>
    apiRequest(`/teacher/assignments/${assignmentId}`, { method: "DELETE" }),

  // ── EXAMS ──
  createLessonExam: async (
    lessonId: number,
    data: {
      title: string;
      description?: string;
      duration: number;
      totalMarks: number;
      isPublished?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
      questions?: LessonExamQuestion[];
    },
  ): Promise<{ success: boolean; data?: LessonExam; message?: string }> => {
    const body = {
      title: data.title,
      description: data.description ?? "",
      duration: data.duration ?? 0,
      totalMarks: data.totalMarks ?? 100,
      isPublished: !!data.isPublished,
      startsAt: data.startsAt ?? null,
      endsAt: data.endsAt ?? null,
      questions: (data.questions || []).map((q, i) => ({
        text: q.text,
        type: q.type || "MCQ",
        options: q.options ?? undefined,
        answer: q.answer ?? null,
        marks: q.marks ?? 1,
        order: q.order ?? i,
      })),
    };
    return apiRequest(`/teacher/lessons/${lessonId}/exams`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  updateLessonExam: async (
    examId: number,
    data: {
      title?: string;
      description?: string;
      duration?: number;
      totalMarks?: number;
      isPublished?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
      questions?: LessonExamQuestion[];
    },
  ): Promise<{
    success: boolean;
    data?: LessonExam;
    message?: string;
    questionsLocked?: boolean;
  }> => {
    const body: any = { ...data };
    if (Array.isArray(data.questions)) {
      body.questions = data.questions.map((q, i) => ({
        text: q.text,
        type: q.type || "MCQ",
        options: q.options ?? undefined,
        answer: q.answer ?? null,
        marks: q.marks ?? 1,
        order: q.order ?? i,
      }));
    }
    return apiRequest(`/teacher/lesson-exams/${examId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  },

  deleteLessonExam: async (examId: number): Promise<any> =>
    apiRequest(`/teacher/lesson-exams/${examId}`, { method: "DELETE" }),

  // ── CLASSES / SUBJECTS ──
  getAvailableClasses: async (): Promise<{
    success: boolean;
    data: { id: number; name: string; section?: string }[];
  }> => apiRequest("/teacher/available-classes", { method: "GET" }),
  getSubjects: async (): Promise<{
    success: boolean;
    data: { id: number; name: string }[];
  }> => apiRequest("/teacher/subjects", { method: "GET" }),
  getSubjectsByClass: async (
    classId: number,
  ): Promise<{ success: boolean; data: { id: number; name: string }[] }> =>
    apiRequest(`/teacher/subjects/by-class/${classId}`, { method: "GET" }),
};
