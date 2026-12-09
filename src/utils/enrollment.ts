// utils/enrollment.ts
import { studentApi } from "@/src/config/studentApi";

/**
 * Idempotent enrollment helper.
 * Returns true if the student is (or became) enrolled.
 * Never throws — errors are logged and false is returned.
 */
export async function ensureEnrolled(courseId: number): Promise<boolean> {
  if (!courseId || Number.isNaN(courseId)) return false;

  try {
    const result = await studentApi.enrollCourse(courseId);
    if (result.success) return true;

    const msg = (result as any)?.message?.toLowerCase?.() ?? "";
    if (
      msg.includes("already") ||
      msg.includes("قبلا") ||
      msg.includes("قبلاً")
    ) {
      return true;
    }
    return false;
  } catch (error: any) {
    const status = error?.response?.status;
    const data = error?.response?.data;
    const msg = (data?.message ?? error?.message ?? "").toLowerCase();

    // Treat "already enrolled" as success
    if (
      status === 409 ||
      msg.includes("already") ||
      msg.includes("قبلا") ||
      msg.includes("قبلاً")
    ) {
      return true;
    }

    console.error("ensureEnrolled failed:", error);
    return false;
  }
}
