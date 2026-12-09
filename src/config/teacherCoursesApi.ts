// src/config/teacherCoursesApi.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiRequest } from "./api";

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

// ═══════════════════════════════════════════════════════════════════
// API CLIENT
// ═══════════════════════════════════════════════════════════════════

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000/api";

const authHeaders = async (): Promise<Record<string, string>> => {
  const token = await AsyncStorage.getItem("auth_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const teacherCoursesApi = {
  // ─────────────────────────────────────────────────────────────
  // COURSES
  // ─────────────────────────────────────────────────────────────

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

  getCourse: async (
    id: number,
  ): Promise<{ success: boolean; data: Course }> => {
    return await apiRequest(`/teacher/courses/${id}`, { method: "GET" });
  },

  getCourseManagement: async (
    id: number,
  ): Promise<{
    success: boolean;
    data: {
      course: Course;
      students: Student[];
      assignments: Assignment[];
      exams: Exam[];
    };
  }> => {
    return await apiRequest(`/teacher/courses/${id}/manage`, { method: "GET" });
  },

  updateCourse: async (
    id: number,
    data: any,
  ): Promise<{ success: boolean; message: string }> => {
    return await apiRequest(`/teacher/courses/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  toggleCourseStatus: async (
    id: number,
  ): Promise<{ success: boolean; is_active: boolean }> => {
    return await apiRequest(`/teacher/courses/${id}/toggle`, {
      method: "PATCH",
    });
  },

  deleteCourse: async (
    id: number,
  ): Promise<{ success: boolean; message: string }> => {
    return await apiRequest(`/teacher/courses/${id}`, { method: "DELETE" });
  },

  createCourse: async (
    data: any,
  ): Promise<{ success: boolean; data: Course }> => {
    return await apiRequest("/teacher/courses", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  // ─────────────────────────────────────────────────────────────
  // STUDENTS IN COURSE
  // ─────────────────────────────────────────────────────────────

  getCourseStudents: async (
    id: number,
  ): Promise<{ success: boolean; data: Student[] }> => {
    return await apiRequest(`/teacher/courses/${id}/students`, {
      method: "GET",
    });
  },

  addStudent: async (
    courseId: number,
    email: string,
  ): Promise<{ success: boolean; message: string }> => {
    return await apiRequest(`/teacher/courses/${courseId}/students`, {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },

  addStudentById: async (
    courseId: number,
    studentId: number,
  ): Promise<{ success: boolean; message: string }> => {
    return await apiRequest(`/teacher/courses/${courseId}/students`, {
      method: "POST",
      body: JSON.stringify({ studentId }),
    });
  },

  removeStudent: async (
    courseId: number,
    studentId: number,
  ): Promise<{ success: boolean; message: string }> => {
    return await apiRequest(
      `/teacher/courses/${courseId}/students/${studentId}`,
      { method: "DELETE" },
    );
  },

  getAvailableStudents: async (
    courseId: number,
  ): Promise<{ success: boolean; data: AvailableStudent[] }> => {
    return await apiRequest(`/teacher/courses/${courseId}/available-students`, {
      method: "GET",
    });
  },

  // ─────────────────────────────────────────────────────────────
  // COURSE SUB-RESOURCES
  // ─────────────────────────────────────────────────────────────

  getCourseAssignments: async (
    id: number,
  ): Promise<{ success: boolean; data: Assignment[] }> => {
    return await apiRequest(`/teacher/courses/${id}/assignments`, {
      method: "GET",
    });
  },

  getCourseExams: async (
    id: number,
  ): Promise<{ success: boolean; data: Exam[] }> => {
    return await apiRequest(`/teacher/courses/${id}/exams`, { method: "GET" });
  },

  // ─────────────────────────────────────────────────────────────
  // LESSONS
  // ─────────────────────────────────────────────────────────────

  getCourseLessons: async (
    courseId: number,
  ): Promise<{ success: boolean; data: Lesson[] }> => {
    return await apiRequest(`/teacher/courses/${courseId}/lessons`, {
      method: "GET",
    });
  },

  createLesson: async (
    courseId: number,
    lessonData: Partial<Lesson>,
  ): Promise<{ success: boolean; data: Lesson }> => {
    const payload = {
      title: lessonData.title,
      description: lessonData.description,
      videoUrl: lessonData.videoUrl,
      duration: lessonData.duration,
      order: lessonData.order,
      is_free: lessonData.isFree,
      isFree: lessonData.isFree,
      thumbnail: lessonData.thumbnail,
    };
    return await apiRequest(`/teacher/courses/${courseId}/lessons`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateLesson: async (
    lessonId: number,
    lessonData: Partial<Lesson>,
  ): Promise<{ success: boolean; data: Lesson }> => {
    const payload = {
      title: lessonData.title,
      description: lessonData.description,
      videoUrl: lessonData.videoUrl,
      duration: lessonData.duration,
      order: lessonData.order,
      is_free: lessonData.isFree,
      isFree: lessonData.isFree,
      thumbnail: lessonData.thumbnail,
    };
    return await apiRequest(`/teacher/lessons/${lessonId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteLesson: async (
    lessonId: number,
  ): Promise<{ success: boolean; message: string }> => {
    return await apiRequest(`/teacher/lessons/${lessonId}`, {
      method: "DELETE",
    });
  },

  reorderLessons: async (
    courseId: number,
    orders: { id: number; order: number }[],
  ): Promise<{ success: boolean }> => {
    return await apiRequest(`/teacher/courses/${courseId}/lessons/reorder`, {
      method: "POST",
      body: JSON.stringify({ orders }),
    });
  },

  getLessonDetails: async (
    lessonId: number,
  ): Promise<{ success: boolean; data?: any }> => {
    return await apiRequest(`/teacher/lessons/${lessonId}/details`, {
      method: "GET",
    });
  },

  // ─────────────────────────────────────────────────────────────
  // LESSON ATTACHMENTS
  // ─────────────────────────────────────────────────────────────

  addLessonAttachment: async (
    lessonId: number,
    data: { title: string; type: string; url: string; fileSize?: string },
  ): Promise<{ success: boolean; data?: LessonAttachment }> => {
    return await apiRequest(`/teacher/lessons/${lessonId}/attachments`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  deleteLessonAttachment: async (
    lessonId: number,
    attachmentId: number,
  ): Promise<{ success: boolean }> => {
    return await apiRequest(
      `/teacher/lessons/${lessonId}/attachments/${attachmentId}`,
      { method: "DELETE" },
    );
  },

  // ─────────────────────────────────────────────────────────────
  // UPLOADS
  // ─────────────────────────────────────────────────────────────

  uploadImage: async (
    imageUri: string,
  ): Promise<{ success: boolean; url: string }> => {
    const formData = new FormData();
    formData.append("image", {
      uri: imageUri,
      type: "image/jpeg",
      name: "course.jpg",
    } as any);

    const headers = await authHeaders();
    const response = await fetch(`${API_BASE}/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    const data = await response.json();
    return {
      success: !!data.url,
      url: data.url || data.imageUrl || "",
    };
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
    const formData = new FormData();
    formData.append("file", {
      uri: fileUri,
      type: mimeType,
      name: fileName,
    } as any);

    const headers = await authHeaders();
    const response = await fetch(`${API_BASE}/teacher/upload/media`, {
      method: "POST",
      headers,
      body: formData,
    });
    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Upload failed (${response.status}): ${err}`);
    }
    return await response.json();
  },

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
  ): Promise<{ success: boolean; data?: any }> => {
    return await apiRequest(`/teacher/lessons/${lessonId}/homework`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  createLessonExam: async (
    lessonId: number,
    data: {
      title: string;
      description?: string;
      duration: number;
      totalMarks: number;
      isPublished: boolean;
      questions: {
        text: string;
        type: "MCQ" | "SHORT";
        options?: string[];
        answer?: string;
        marks: number;
      }[];
    },
  ): Promise<{ success: boolean; data?: any }> => {
    return await apiRequest(`/teacher/lessons/${lessonId}/exams`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getLessonFullDetails: async (
    lessonId: number,
  ): Promise<{ success: boolean; data?: any }> => {
    return await apiRequest(`/teacher/lessons/${lessonId}/details`, {
      method: "GET",
    });
  },

  // ─────────────────────────────────────────────────────────────
  // SUBJECTS / CLASSES (needed by edit + create)
  // ─────────────────────────────────────────────────────────────

  getAvailableClasses: async (): Promise<{
    success: boolean;
    data: { id: number; name: string; section?: string }[];
  }> => {
    return await apiRequest("/teacher/available-classes", { method: "GET" });
  },

  getSubjects: async (): Promise<{
    success: boolean;
    data: { id: number; name: string }[];
  }> => {
    return await apiRequest("/teacher/subjects", { method: "GET" });
  },

  getSubjectsByClass: async (
    classId: number,
  ): Promise<{ success: boolean; data: { id: number; name: string }[] }> => {
    return await apiRequest(`/teacher/subjects/by-class/${classId}`, {
      method: "GET",
    });
  },
};
