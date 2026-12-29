// src/config/studentCoursesApi.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiRequest } from "./api";

const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || "https://asraschools.cloud/api"
).replace(/\/+$/, "");
const DEFAULT_ERROR = "مشکلی در ارتباط با سرور پیش آمد";

// =====================================================================
// EXISTING: course catalog types
// =====================================================================

export interface Course {
  id: number;
  title: string;
  slug: string;
  description: string;
  thumbnail_url: string;
  teacher_id: number;
  teacher_name: string;
  class_id: number | null;
  subject_id: number | null;
  is_general: boolean;
  progress?: number;
  enrolled?: boolean;
  instructor?: string;
  rating?: number;
  student_count?: number;
  duration?: number;
  is_active: boolean;
  created_at: string;
  objectives?: CourseObjective[];
  requirements?: CourseRequirement[];
  assignments_count?: number;
  exams_count?: number;
}

export interface CourseObjective {
  id: number;
  text: string;
}

export interface CourseRequirement {
  id: number;
  text: string;
}

export interface Class {
  id: number;
  class_name: string;
  description?: string;
  student_count?: number;
}

export interface Subject {
  id: number;
  subject_name: string;
  class_id?: number;
}

export interface CourseFilter {
  class_id?: number;
  subject_id?: number;
  difficulty?: "beginner" | "intermediate" | "advanced";
  is_free?: boolean;
  has_certificate?: boolean;
  rating_min?: number;
  price_range?: [number, number];
}

export interface SortOption {
  id: string;
  label: string;
  field: string;
  order: "asc" | "desc";
}

export type ViewMode = "grid" | "list";

export interface CourseStats {
  total: number;
  enrolled: number;
  completed: number;
  in_progress: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
  hasMore: boolean;
}

export const SORT_OPTIONS: SortOption[] = [
  { id: "popular", label: "محبوب‌ترین", field: "enrollments", order: "desc" },
  { id: "newest", label: "جدیدترین", field: "created_at", order: "desc" },
  { id: "title-asc", label: "نام (الف تا ی)", field: "title", order: "asc" },
  { id: "title-desc", label: "نام (ی تا الف)", field: "title", order: "desc" },
  { id: "rating", label: "بالاترین امتیاز", field: "rating", order: "desc" },
  { id: "duration-asc", label: "کوتاه‌ترین", field: "duration", order: "asc" },
  { id: "duration-desc", label: "بلندترین", field: "duration", order: "desc" },
];

// =====================================================================
// NEW: lesson / homework / exam types
// =====================================================================

export interface ApiResult<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  status?: number;
}

export interface LessonAttachment {
  id: number;
  title: string;
  type: string;
  url: string;
  fileSize?: string | null;
}

export interface HomeworkSubmission {
  id: number;
  submittedAt: string;
  submittedAtFormatted?: string;
  grade: number | null;
  feedback: string | null;
  status: string;
  fileUrl: string | null;
  fileType: string | null;
  content: string | null;
}

export interface Homework {
  id: number;
  title: string;
  description?: string | null;
  instructions?: string | null;
  dueDate: string;
  dueDateFormatted?: string;
  maxGrade: number;
  status: string;
  isOverdue: boolean;
  submission: HomeworkSubmission | null;
}

export type ExamAttemptStatus =
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "AUTO_SUBMITTED"
  | "TIMEOUT";

/** An exam entry as listed inside a lesson (with the student's attempt state). */
export interface ExamAttempt {
  id: number;
  title: string;
  description?: string | null;
  duration: number; // minutes
  totalMarks: number;
  questionCount: number;
  isAttempted: boolean;
  attemptStatus: ExamAttemptStatus | null;
  submittedAt?: string | null;
  grade?: number | null;
  canStart: boolean;
  canViewResult: boolean;
}

export interface Lesson {
  id: number;
  title: string;
  description?: string | null;
  videoUrl?: string | null; // OPTIONAL
  duration?: string | number | null;
  order: number;
  isFree: boolean;
  thumbnail?: string | null; // OPTIONAL lesson picture
  courseId: number;
  courseTitle?: string;
  teacherName?: string;
  teacherImage?: string | null;
  attachments: LessonAttachment[];
  comments?: unknown[];
  quizzes?: unknown[];
  homework: Homework[];
  exams: ExamAttempt[];
  isCompleted: boolean;
  lastPosition: number;
  prevLesson: { id: number; title: string; order?: number } | null;
  nextLesson: { id: number; title: string; order?: number } | null;
  courseProgress: number;
}

export type ExamQuestionType = "MCQ" | "SHORT" | "FILE";

export interface ExamQuestion {
  id: number;
  text: string;
  type: ExamQuestionType;
  options?: unknown[] | null;
  marks: number;
  order: number;
}

/** Payload returned by POST /student/lesson-exams/:id/start */
export interface ExamSubmission {
  submissionId: number;
  examId: number;
  title: string;
  description?: string | null;
  duration: number;
  totalMarks: number;
  questions: ExamQuestion[];
  startedAt: number; // epoch ms
  endsAt: number; // epoch ms
  serverNow: number; // epoch ms
}

export interface ExamSubmitData {
  submissionId: number;
  status: string;
  autoGrade: number;
  autoMax: number;
}

export interface ExamResultQuestion {
  id: number;
  text: string;
  type: ExamQuestionType;
  marks: number;
  yourAnswer: string | null;
  correctAnswer?: string | null;
  isCorrect: boolean | null;
}

export interface ExamResult {
  examTitle: string;
  status: string;
  grade: number | null;
  totalMarks: number;
  percentage: number | null;
  submittedAt: string | null;
  submittedAtFormatted?: string;
  questions: ExamResultQuestion[];
  isFullyGraded: boolean;
}

export type ExamAnswers = Record<string, string>;

export interface HomeworkFileInput {
  uri: string;
  name: string;
  mimeType?: string | null;
}

// =====================================================================
// NEW: helpers
// =====================================================================

const hostOf = (u: string) =>
  u
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .toLowerCase();

/**
 * Turns whatever the server stored into a link THIS device can open:
 *  - "/uploads/x.jpg"            -> "<server>/uploads/x.jpg"
 *  - "http://localhost:3000/..." -> "<server>/..."   (saved while testing locally)
 *  - "file://..." / "content://" -> ""               (device-local, can never work)
 */
export function resolveMediaUrl(url?: string | null): string {
  if (!url) return "";
  const raw = url.trim();
  if (!raw) return "";
  const origin = API_URL.replace(/\/api\/?$/i, "");

  if (/^https?:\/\//i.test(raw)) {
    const rawHost = hostOf(raw);
    const isDevHost =
      /^(localhost|127\.0\.0\.1|10\.0\.2\.2|0\.0\.0\.0)(:\d+)?$/.test(rawHost);
    if (isDevHost || rawHost === hostOf(origin)) {
      return `${origin}${raw.replace(/^https?:\/\/[^/]+/i, "")}`;
    }
    return raw;
  }
  if (/^(file|content|blob|data):/i.test(raw)) return "";
  return `${origin}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

export function isAlreadyAttempted(res: ApiResult<any>): boolean {
  if (res.success) return false;
  if (res.status === 409) return true;
  const data: any = res.data;
  if (data && typeof data === "object" && data.submissionId) return true;
  return typeof res.message === "string" && res.message.includes("قبلاً");
}

export function isForbidden(res: ApiResult<any>): boolean {
  return !res.success && res.status === 403;
}

/**
 * Wraps apiRequest so that it NEVER throws. If apiRequest throws on non-2xx
 * we try to recover the status code / server message from the error object.
 */
async function jsonRequest<T>(
  path: string,
  options?: { method?: string; body?: string },
): Promise<ApiResult<T>> {
  try {
    const res: any = await apiRequest(path, options as any);
    if (res && typeof res === "object") return res as ApiResult<T>;
    return { success: false, message: DEFAULT_ERROR };
  } catch (err: any) {
    const body = err?.data ?? err?.response?.data ?? err?.body;
    return {
      success: false,
      status: err?.status ?? err?.response?.status,
      message: body?.message ?? err?.message ?? DEFAULT_ERROR,
      data: body?.data,
    };
  }
}

// =====================================================================
// NEW: lesson / homework / exam API functions
// =====================================================================

export async function getLessonDetail(
  lessonId: number,
): Promise<ApiResult<Lesson>> {
  return jsonRequest<Lesson>(`/student/lessons/${lessonId}`, {
    method: "GET",
  });
}

export async function completeLesson(
  lessonId: number,
  lastPosition: number,
): Promise<ApiResult<{ courseCompleted: boolean }>> {
  return jsonRequest(`/student/lessons/${lessonId}/complete`, {
    method: "POST",
    body: JSON.stringify({ lastPosition }),
  });
}

export async function saveLessonProgress(
  lessonId: number,
  lastPosition: number,
): Promise<ApiResult<undefined>> {
  return jsonRequest(`/student/lessons/${lessonId}/progress`, {
    method: "POST",
    body: JSON.stringify({ lastPosition }),
  });
}

/**
 * Multipart upload. We deliberately do NOT use apiRequest here because it
 * forces Content-Type: application/json, which breaks multipart boundaries.
 */
export async function submitHomework(
  assignmentId: number,
  input: { file?: HomeworkFileInput | null; content?: string },
): Promise<ApiResult<{ submissionId: number }>> {
  try {
    const token = await AsyncStorage.getItem("auth_token");

    const form = new FormData();
    if (input.content && input.content.trim()) {
      form.append("content", input.content.trim());
    }
    if (input.file) {
      form.append("file", {
        uri: input.file.uri,
        name: input.file.name || "upload",
        type: input.file.mimeType || "application/octet-stream",
      } as any);
    }

    const response = await fetch(
      `${API_URL}/student/assignments/${assignmentId}/submit`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          // NO Content-Type here: fetch sets multipart boundary itself.
        },
        body: form,
      },
    );

    let json: any = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }

    if (!response.ok || !json?.success) {
      return {
        success: false,
        status: response.status,
        message: json?.message || DEFAULT_ERROR,
      };
    }
    return { success: true, status: response.status, ...json };
  } catch (err: any) {
    return { success: false, message: err?.message || DEFAULT_ERROR };
  }
}

export async function startLessonExam(
  examId: number,
): Promise<ApiResult<ExamSubmission>> {
  return jsonRequest<ExamSubmission>(`/student/lesson-exams/${examId}/start`, {
    method: "POST",
  });
}

export async function saveLessonExamProgress(
  examId: number,
  payload: { answers: ExamAnswers; autoSubmitted?: boolean },
): Promise<ApiResult<{ status: string }>> {
  return jsonRequest(`/student/lesson-exams/${examId}/save-progress`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function submitLessonExam(
  examId: number,
  payload: { answers: ExamAnswers },
): Promise<ApiResult<ExamSubmitData>> {
  return jsonRequest<ExamSubmitData>(`/student/lesson-exams/${examId}/submit`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getLessonExamResult(
  examId: number,
): Promise<ApiResult<ExamResult>> {
  return jsonRequest<ExamResult>(`/student/lesson-exams/${examId}/result`, {
    method: "GET",
  });
}

// =====================================================================
// EXISTING object (unchanged methods) + NEW lesson/exam methods
// =====================================================================

export const studentCoursesApi = {
  // Get all courses with pagination and filters
  getCourses: async (
    page: number = 1,
    limit: number = 10,
    filters?: CourseFilter,
    sort?: SortOption,
    search?: string,
  ): Promise<{ success: boolean; data: PaginatedResponse<Course> }> => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append("page", page.toString());
      queryParams.append("limit", limit.toString());

      if (filters) {
        Object.entries(filters).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            queryParams.append(key, value.toString());
          }
        });
      }

      if (sort) {
        queryParams.append("sortField", sort.field);
        queryParams.append("sortOrder", sort.order);
      }

      if (search) {
        queryParams.append("search", search);
      }

      const response = await apiRequest(
        `/student/courses?${queryParams.toString()}`,
        {
          method: "GET",
        },
      );
      return response;
    } catch (error) {
      console.error("Error fetching courses:", error);
      throw error;
    }
  },

  // Get course details
  getCourse: async (
    id: number,
  ): Promise<{ success: boolean; data: Course }> => {
    try {
      const response = await apiRequest(`/student/courses/${id}`, {
        method: "GET",
      });
      return response;
    } catch (error) {
      console.error("Error fetching course:", error);
      throw error;
    }
  },

  // Get all classes
  getClasses: async (): Promise<{ success: boolean; data: Class[] }> => {
    try {
      const response = await apiRequest("/student/courses/classes", {
        method: "GET",
      });
      return response;
    } catch (error) {
      console.error("Error fetching classes:", error);
      throw error;
    }
  },

  // Get all subjects
  getSubjects: async (): Promise<{ success: boolean; data: Subject[] }> => {
    try {
      const response = await apiRequest("/student/courses/subjects", {
        method: "GET",
      });
      return response;
    } catch (error) {
      console.error("Error fetching subjects:", error);
      throw error;
    }
  },

  // Get subjects by class
  getSubjectsByClass: async (
    classId: number,
  ): Promise<{ success: boolean; data: Subject[] }> => {
    try {
      const response = await apiRequest(
        `/student/courses/subjects/class/${classId}`,
        {
          method: "GET",
        },
      );
      return response;
    } catch (error) {
      console.error("Error fetching subjects by class:", error);
      throw error;
    }
  },

  // Enroll in a course
  enrollCourse: async (
    courseId: number,
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const response = await apiRequest(`/student/courses/${courseId}/enroll`, {
        method: "POST",
      });
      return response;
    } catch (error) {
      console.error("Error enrolling in course:", error);
      throw error;
    }
  },

  // Get enrolled courses
  getEnrolledCourses: async (): Promise<{
    success: boolean;
    data: Course[];
  }> => {
    try {
      const response = await apiRequest("/student/courses/enrolled", {
        method: "GET",
      });
      return response;
    } catch (error) {
      console.error("Error fetching enrolled courses:", error);
      throw error;
    }
  },

  // Get course stats
  getCourseStats: async (): Promise<{
    success: boolean;
    data: CourseStats;
  }> => {
    try {
      const response = await apiRequest("/student/courses/stats", {
        method: "GET",
      });
      return response;
    } catch (error) {
      console.error("Error fetching course stats:", error);
      throw error;
    }
  },

  // Search courses
  searchCourses: async (
    query: string,
  ): Promise<{ success: boolean; data: Course[] }> => {
    try {
      const response = await apiRequest(
        `/student/courses/search?q=${encodeURIComponent(query)}`,
        {
          method: "GET",
        },
      );
      return response;
    } catch (error) {
      console.error("Error searching courses:", error);
      throw error;
    }
  },

  // ---- NEW: lessons / homework / exams ----
  getLessonDetail,
  completeLesson,
  saveLessonProgress,
  submitHomework,
  startLessonExam,
  saveLessonExamProgress,
  submitLessonExam,
  getLessonExamResult,
};
