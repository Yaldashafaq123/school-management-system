/* eslint-disable react-hooks/set-state-in-effect */
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Header } from "../../../../components/Header";
import { Colors } from "../../../../constants/Colors";
import { teacherCoursesApi } from "../../../../src/config/teacherCoursesApi";

interface Student {
  id: number;
  name: string;
  email: string;
  progress: number;
  last_active: string;
  profile_image?: string;
}

interface Assignment {
  id: number;
  title: string;
  submissions: number;
  graded: number;
  average_grade: number;
  max_grade: number;
  due_date: string;
}

interface Exam {
  id: number;
  title: string;
  submissions: number;
  graded: number;
  average_grade: number;
  max_score: number;
  date: string;
}

interface CourseData {
  id: number;
  title: string;
  student_count: number;
  revenue: number;
  rating: number;
  is_active: boolean;
  created_at: string;
  thumbnail_url?: string;
}

export default function CourseManagement() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [course, setCourse] = useState<CourseData | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [lessonsCount, setLessonsCount] = useState<number>(0);
  const [rating, setRating] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<
    "overview" | "students" | "assignments" | "exams"
  >("overview");

  const fetchManagementData = useCallback(async () => {
    try {
      setLoading(true);

      // 1. Main management payload
      const response = await teacherCoursesApi.getCourseManagement(Number(id));
      if (response.success && response.data) {
        setCourse(response.data.course);
        setStudents(response.data.students || []);
        setAssignments(response.data.assignments || []);
        setExams(response.data.exams || []);
        setRating(response.data.course?.rating || 0);
      }

      // 2. Lessons count (separate call — read-only)
      try {
        const lessonsRes = await teacherCoursesApi.getCourseLessons(Number(id));
        if (lessonsRes.success && Array.isArray(lessonsRes.data)) {
          setLessonsCount(lessonsRes.data.length);
        }
      } catch {
        setLessonsCount(0);
      }

      // 3. Rating (from course detail — has it)
      try {
        const courseRes = await teacherCoursesApi.getCourse(Number(id));
        if (courseRes.success && courseRes.data) {
          setRating(courseRes.data.rating || 0);
          // Update course thumbnail if we didn't have it
          if (!course?.thumbnail_url && courseRes.data.thumbnail_url) {
            setCourse((prev) =>
              prev
                ? { ...prev, thumbnail_url: courseRes.data.thumbnail_url }
                : prev,
            );
          }
        }
      } catch {
        // ignore — rating stays 0
      }
    } catch (error) {
      console.error("Error fetching course management:", error);
      Alert.alert("خطا", "مشکلی در دریافت اطلاعات پیش آمد.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    fetchManagementData();
  }, [fetchManagementData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchManagementData();
  };

  // ── Compute assignment stats ──
  const totalSubmissions = assignments.reduce((s, a) => s + a.submissions, 0);
  const totalGraded = assignments.reduce((s, a) => s + a.graded, 0);
  const gradedAssignments = assignments.filter((a) => a.average_grade > 0);
  const overallAvgGrade =
    gradedAssignments.length > 0
      ? gradedAssignments.reduce((s, a) => s + a.average_grade, 0) /
        gradedAssignments.length
      : 0;

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header
          title="مدیریت دوره"
          showBack
          onBackPress={() => router.back()}
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>در حال بارگذاری...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ─────────────────────────────────────────────────────────
  // Overview Tab (pure read-only)
  // ─────────────────────────────────────────────────────────
  const renderOverview = () => (
    <View style={styles.tabContent}>
      {/* Course banner with thumbnail */}
      {course?.thumbnail_url ? (
        <Image
          source={{ uri: course.thumbnail_url }}
          style={styles.banner}
          resizeMode="cover"
        />
      ) : null}

      {/* Stats cards — read-only metrics */}
      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Ionicons name="people" size={22} color={Colors.primary} />
          <Text style={styles.statValue}>{students.length}</Text>
          <Text style={styles.statLabel}>دانش‌آموز</Text>
        </View>

        <View style={styles.statCard}>
          <Ionicons name="play-circle" size={22} color={Colors.info} />
          <Text style={styles.statValue}>{lessonsCount}</Text>
          <Text style={styles.statLabel}>درس</Text>
        </View>

        <View style={styles.statCard}>
          <Ionicons name="document-text" size={22} color={Colors.warning} />
          <Text style={styles.statValue}>{assignments.length}</Text>
          <Text style={styles.statLabel}>کارخانگی</Text>
        </View>

        <View style={styles.statCard}>
          <Ionicons name="clipboard" size={22} color="#8B5CF6" />
          <Text style={styles.statValue}>{exams.length}</Text>
          <Text style={styles.statLabel}>آزمون</Text>
        </View>
      </View>

      {/* Rating card */}
      <View style={styles.ratingCard}>
        <View style={styles.ratingLeft}>
          <Ionicons name="star" size={28} color={Colors.warning} />
          <View style={{ marginLeft: 12 }}>
            <Text style={styles.ratingLabel}>امتیاز دوره</Text>
            <Text style={styles.ratingValue}>
              {rating > 0 ? rating.toFixed(1) : "بدون امتیاز"}
            </Text>
          </View>
        </View>
        <View style={styles.ratingStars}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Ionicons
              key={star}
              name={rating >= star ? "star" : "star-outline"}
              size={18}
              color={Colors.warning}
            />
          ))}
        </View>
      </View>

      {/* Performance summary */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>خلاصه عملکرد</Text>

        <View style={styles.perfRow}>
          <Ionicons name="arrow-up-circle" size={20} color={Colors.primary} />
          <Text style={styles.perfLabel}>کل تحویل کارخانگی</Text>
          <Text style={styles.perfValue}>{totalSubmissions}</Text>
        </View>

        <View style={styles.perfRow}>
          <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
          <Text style={styles.perfLabel}>تصحیح شده</Text>
          <Text style={styles.perfValue}>
            {totalGraded} / {totalSubmissions}
          </Text>
        </View>

        <View style={styles.perfRow}>
          <Ionicons name="trending-up" size={20} color={Colors.warning} />
          <Text style={styles.perfLabel}>میانگین نمرات</Text>
          <Text style={styles.perfValue}>
            {overallAvgGrade > 0 ? overallAvgGrade.toFixed(1) : "—"}
          </Text>
        </View>

        <View style={styles.perfRow}>
          <Ionicons
            name={course?.is_active ? "checkmark-circle" : "close-circle"}
            size={20}
            color={course?.is_active ? Colors.success : Colors.danger}
          />
          <Text style={styles.perfLabel}>وضعیت دوره</Text>
          <Text
            style={[
              styles.perfValue,
              { color: course?.is_active ? Colors.success : Colors.danger },
            ]}
          >
            {course?.is_active ? "فعال" : "غیرفعال"}
          </Text>
        </View>
      </View>

      {/* Recent students preview */}
      {students.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>دانش‌آموزان اخیر</Text>
            {students.length > 3 && (
              <TouchableOpacity onPress={() => setActiveTab("students")}>
                <Text style={styles.seeAllText}>مشاهده همه</Text>
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.recentStudents}>
            {students.slice(0, 3).map((student) => (
              <View key={student.id} style={styles.studentCard}>
                <View style={styles.studentInfo}>
                  <View style={styles.studentAvatar}>
                    <Text style={styles.avatarText}>
                      {(student.name || "؟").charAt(0)}
                    </Text>
                  </View>
                  <View style={styles.studentDetails}>
                    <Text style={styles.studentName}>{student.name}</Text>
                    <Text style={styles.studentEmail}>{student.email}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );

  // ─────────────────────────────────────────────────────────
  // Students Tab — READ-ONLY (no add, no remove)
  // ─────────────────────────────────────────────────────────
  const renderStudents = () => (
    <View style={styles.tabContent}>
      <View style={styles.tabHeaderBar}>
        <Text style={styles.tabCount}>{students.length} دانش‌آموز</Text>
      </View>

      {students.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons
            name="people-outline"
            size={56}
            color={Colors.textSecondary}
          />
          <Text style={styles.emptyStateText}>
            این دوره هنوز دانش‌آموزی ندارد
          </Text>
          <Text style={styles.emptyStateHint}>
            برای افزودن دانش‌آموز به صفحه ویرایش دوره بروید
          </Text>
        </View>
      ) : (
        <View style={styles.studentsList}>
          {students.map((student) => (
            <View key={student.id} style={styles.studentRow}>
              <View style={styles.studentInfo}>
                {student.profile_image ? (
                  <Image
                    source={{ uri: student.profile_image }}
                    style={styles.studentAvatarImg}
                  />
                ) : (
                  <View style={styles.studentAvatar}>
                    <Text style={styles.avatarText}>
                      {(student.name || "؟").charAt(0)}
                    </Text>
                  </View>
                )}
                <View style={styles.studentDetails}>
                  <Text style={styles.studentName}>{student.name}</Text>
                  <Text style={styles.studentEmail}>{student.email}</Text>
                </View>
              </View>
              <View style={styles.studentBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={Colors.success}
                />
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  // ─────────────────────────────────────────────────────────
  // Assignments Tab — READ-ONLY
  // ─────────────────────────────────────────────────────────
  const renderAssignments = () => (
    <View style={styles.tabContent}>
      <View style={styles.tabHeaderBar}>
        <Text style={styles.tabCount}>{assignments.length} کارخانگی</Text>
      </View>

      {assignments.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons
            name="document-text-outline"
            size={56}
            color={Colors.textSecondary}
          />
          <Text style={styles.emptyStateText}>هنوز کارخانگی‌ای ایجاد نشده</Text>
          <Text style={styles.emptyStateHint}>
            برای ایجاد کارخانگی به صفحه ویرایش دوره بروید
          </Text>
        </View>
      ) : (
        <View style={styles.assignmentsList}>
          {assignments.map((assignment) => (
            <View key={assignment.id} style={styles.assignmentRow}>
              <View style={styles.assignmentInfo}>
                <Text style={styles.assignmentTitle}>{assignment.title}</Text>
                <View style={styles.assignmentStats}>
                  <View style={styles.assignmentStat}>
                    <Ionicons
                      name="arrow-up-circle"
                      size={14}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.assignmentStatText}>
                      {assignment.submissions} تحویل
                    </Text>
                  </View>
                  <View style={styles.assignmentStat}>
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.assignmentStatText}>
                      {assignment.graded} تصحیح
                    </Text>
                  </View>
                  <View style={styles.assignmentStat}>
                    <Ionicons
                      name="calendar"
                      size={14}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.assignmentStatText}>
                      {assignment.due_date}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.assignmentGrade}>
                {assignment.average_grade > 0 ? (
                  <>
                    <Text style={styles.gradeValue}>
                      {assignment.average_grade.toFixed(1)}
                    </Text>
                    <Text style={styles.gradeLabel}>
                      از {assignment.max_grade}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.ungradedText}>در انتظار</Text>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  // ─────────────────────────────────────────────────────────
  // Exams Tab — READ-ONLY
  // ─────────────────────────────────────────────────────────
  const renderExams = () => (
    <View style={styles.tabContent}>
      <View style={styles.tabHeaderBar}>
        <Text style={styles.tabCount}>{exams.length} آزمون</Text>
      </View>

      {exams.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons
            name="clipboard-outline"
            size={56}
            color={Colors.textSecondary}
          />
          <Text style={styles.emptyStateText}>هنوز آزمونی ایجاد نشده</Text>
          <Text style={styles.emptyStateHint}>
            برای ایجاد آزمون به صفحه ویرایش دوره بروید
          </Text>
        </View>
      ) : (
        <View style={styles.examsList}>
          {exams.map((exam) => (
            <View key={exam.id} style={styles.examRow}>
              <View style={styles.examInfo}>
                <Text style={styles.examTitle}>{exam.title}</Text>
                <View style={styles.examStats}>
                  <View style={styles.examStat}>
                    <Ionicons
                      name="calendar"
                      size={14}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.examStatText}>{exam.date}</Text>
                  </View>
                  <View style={styles.examStat}>
                    <Ionicons
                      name="star"
                      size={14}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.examStatText}>
                      {exam.max_score} نمره
                    </Text>
                  </View>
                  {exam.submissions > 0 && (
                    <View style={styles.examStat}>
                      <Ionicons
                        name="people"
                        size={14}
                        color={Colors.textSecondary}
                      />
                      <Text style={styles.examStatText}>
                        {exam.submissions} شرکت‌کننده
                      </Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.examGradeBox}>
                {exam.average_grade > 0 ? (
                  <>
                    <Text style={styles.gradeValue}>
                      {exam.average_grade.toFixed(1)}
                    </Text>
                    <Text style={styles.gradeLabel}>میانگین</Text>
                  </>
                ) : (
                  <Text style={styles.ungradedText}>—</Text>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Header
        title="مدیریت دوره"
        showBack
        onBackPress={() => router.back()}
        rightComponent={
          // ✅ Only "edit" remains — that's the escape hatch to the editable view
          <TouchableOpacity
            onPress={() => router.push(`/(teacher)/course/${id}/edit` as any)}
          >
            <Ionicons name="create" size={22} color={Colors.text} />
          </TouchableOpacity>
        }
      />

      {course && (
        <View style={styles.courseHeader}>
          <Text style={styles.courseTitle} numberOfLines={1}>
            {course.title}
          </Text>
          <View style={styles.courseStatus}>
            <Ionicons
              name={course.is_active ? "checkmark-circle" : "close-circle"}
              size={16}
              color={course.is_active ? Colors.success : Colors.danger}
            />
            <Text
              style={[
                styles.statusText,
                { color: course.is_active ? Colors.success : Colors.danger },
              ]}
            >
              {course.is_active ? "فعال" : "غیرفعال"}
            </Text>
          </View>
        </View>
      )}

      {/* Tabs */}
      <View style={styles.tabContainer}>
        {(
          [
            { key: "overview", icon: "grid", label: "خلاصه" },
            {
              key: "students",
              icon: "people",
              label: `دانش‌آموزان (${students.length})`,
            },
            {
              key: "assignments",
              icon: "document-text",
              label: `کارخانگی (${assignments.length})`,
            },
            {
              key: "exams",
              icon: "clipboard",
              label: `آزمون (${exams.length})`,
            },
          ] as const
        ).map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tab, activeTab === tab.key && styles.activeTab]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Ionicons
              name={tab.icon as any}
              size={20}
              color={
                activeTab === tab.key ? Colors.primary : Colors.textSecondary
              }
            />
            <Text
              style={[
                styles.tabText,
                activeTab === tab.key && styles.activeTabText,
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
          />
        }
      >
        {activeTab === "overview" && renderOverview()}
        {activeTab === "students" && renderStudents()}
        {activeTab === "assignments" && renderAssignments()}
        {activeTab === "exams" && renderExams()}
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: Colors.textSecondary },

  courseHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  courseTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: Colors.text,
    flex: 1,
  },
  courseStatus: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusText: { fontSize: 14, fontWeight: "500" },

  tabContainer: {
    flexDirection: "row",
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tab: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 4,
  },
  activeTab: { borderBottomWidth: 2, borderBottomColor: Colors.primary },
  tabText: { fontSize: 11, color: Colors.textSecondary },
  activeTabText: { color: Colors.primary, fontWeight: "500" },

  content: { flex: 1 },
  tabContent: { padding: 16 },

  banner: {
    width: "100%",
    height: 160,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: Colors.border,
  },

  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    width: "47.5%",
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: {
    fontSize: 20,
    fontWeight: "bold",
    color: Colors.text,
    marginTop: 6,
    marginBottom: 2,
  },
  statLabel: { fontSize: 11, color: Colors.textSecondary },

  ratingCard: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  ratingLeft: { flexDirection: "row", alignItems: "center" },
  ratingLabel: { fontSize: 12, color: Colors.textSecondary },
  ratingValue: {
    fontSize: 18,
    fontWeight: "bold",
    color: Colors.text,
    marginTop: 2,
  },
  ratingStars: { flexDirection: "row", gap: 3 },

  section: { marginBottom: 20 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 10,
  },
  seeAllText: { fontSize: 13, color: Colors.primary, fontWeight: "500" },

  perfRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: Colors.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  perfLabel: { flex: 1, fontSize: 13, color: Colors.text },
  perfValue: { fontSize: 14, fontWeight: "bold", color: Colors.text },

  recentStudents: { gap: 10 },
  studentCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.card,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  tabHeaderBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  tabCount: { fontSize: 15, fontWeight: "bold", color: Colors.text },

  studentsList: { gap: 10 },
  studentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.card,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  studentInfo: { flexDirection: "row", alignItems: "center", flex: 1, gap: 12 },
  studentAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  studentAvatarImg: { width: 40, height: 40, borderRadius: 20 },
  avatarText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  studentDetails: { flex: 1 },
  studentName: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 2,
  },
  studentEmail: { fontSize: 12, color: Colors.textSecondary },
  studentBadge: { padding: 6 },

  assignmentsList: { gap: 10 },
  assignmentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.card,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  assignmentInfo: { flex: 1 },
  assignmentTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 8,
  },
  assignmentStats: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  assignmentStat: { flexDirection: "row", alignItems: "center", gap: 4 },
  assignmentStatText: { fontSize: 11, color: Colors.textSecondary },
  assignmentGrade: { alignItems: "center", minWidth: 60 },
  gradeValue: { fontSize: 17, fontWeight: "bold", color: Colors.success },
  gradeLabel: { fontSize: 10, color: Colors.textSecondary, marginTop: 2 },
  ungradedText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontStyle: "italic",
  },

  examsList: { gap: 10 },
  examRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.card,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  examInfo: { flex: 1 },
  examTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 8,
  },
  examStats: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  examStat: { flexDirection: "row", alignItems: "center", gap: 4 },
  examStatText: { fontSize: 11, color: Colors.textSecondary },
  examGradeBox: { alignItems: "center", minWidth: 60 },

  emptyState: { alignItems: "center", paddingVertical: 50 },
  emptyStateText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 12,
    textAlign: "center",
  },
  emptyStateHint: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 6,
    textAlign: "center",
    opacity: 0.7,
  },
});
