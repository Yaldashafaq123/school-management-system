/* eslint-disable react-hooks/set-state-in-effect */
// app/(teacher)/course/[id].tsx
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Header } from "../../../components/Header";
import { Colors } from "../../../constants/Colors";
import {
  Course,
  Lesson,
  teacherCoursesApi,
} from "../../../src/config/teacherCoursesApi";

export default function CourseDetails() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [course, setCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [isActive, setIsActive] = useState(false);
  const [toggling, setToggling] = useState(false);

  const fetchCourse = useCallback(async () => {
    try {
      const response = await teacherCoursesApi.getCourse(Number(id));
      if (response.success && response.data) {
        setCourse(response.data);
        setIsActive(response.data.is_active);
        // ✅ lessons come inline from getCourse response
        const lessonsFromCourse = (response.data as any).lessons;
        if (Array.isArray(lessonsFromCourse)) {
          setLessons(lessonsFromCourse);
        } else {
          // fallback: fetch separately
          try {
            const lres = await teacherCoursesApi.getCourseLessons(Number(id));
            if (lres.success) setLessons(lres.data || []);
          } catch {}
        }
      }
    } catch (error) {
      console.error("Error fetching course:", error);
      Alert.alert("خطا", "مشکلی در دریافت اطلاعات دوره پیش آمد.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    fetchCourse();
  }, [fetchCourse]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchCourse();
  };

  // ✅ FIXED: real share URL
  const handleShare = async () => {
    if (!course) return;
    const baseUrl = process.env.EXPO_PUBLIC_APP_URL || "https://edukon.app";
    try {
      await Share.share({
        message: `دوره ${course.title} - ${(course.description || "").slice(0, 100)}...`,
        url: `${baseUrl}/courses/${id}`,
        title: course.title,
      });
    } catch (error) {
      console.error("Error sharing:", error);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      "حذف دوره",
      "آیا مطمئن هستید که می‌خواهید این دوره را حذف کنید؟ این عمل قابل بازگشت نیست.",
      [
        { text: "لغو", style: "cancel" },
        {
          text: "حذف",
          style: "destructive",
          onPress: async () => {
            try {
              const response = await teacherCoursesApi.deleteCourse(Number(id));
              if (response.success) {
                Alert.alert("موفقیت", "دوره با موفقیت حذف شد.");
                router.replace("/(teacher)/courses" as any);
              }
            } catch {
              Alert.alert("خطا", "مشکلی در حذف دوره پیش آمد.");
            }
          },
        },
      ]
    );
  };

  const handleEdit = () => {
    router.push(`/(teacher)/course/${id}/edit` as any);
  };

  const handleManage = () => {
    router.push(`/(teacher)/course/${id}/manage` as any);
  };

  const handleToggleStatus = async (value: boolean) => {
    if (toggling) return;
    setToggling(true);
    try {
      const response = await teacherCoursesApi.toggleCourseStatus(Number(id));
      if (response.success) {
        const newVal =
          typeof response.is_active === "boolean" ? response.is_active : value;
        setIsActive(newVal);
        setCourse((prev) => (prev ? { ...prev, is_active: newVal } : prev));
      }
    } catch {
      Alert.alert("خطا", "مشکلی در تغییر وضعیت دوره پیش آمد.");
    } finally {
      setToggling(false);
    }
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="جزئیات دوره" showBack onBackPress={() => router.back()} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>در حال بارگذاری...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!course) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="جزئیات دوره" showBack onBackPress={() => router.back()} />
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={60} color={Colors.danger} />
          <Text style={styles.errorText}>دوره یافت نشد</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Header
        title="جزئیات دوره"
        showBack
        onBackPress={() => router.back()}
        rightComponent={
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={handleShare} style={styles.headerIcon}>
              <Ionicons name="share-social" size={22} color={Colors.text} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleEdit} style={styles.headerIcon}>
              <Ionicons name="create" size={22} color={Colors.text} />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Thumbnail */}
        <Image
          source={{
            uri:
              course.thumbnail_url ||
              "https://via.placeholder.com/800x400/3B82F6/FFFFFF?text=دوره",
          }}
          style={styles.courseImage}
        />

        {/* Header */}
        <View style={styles.courseHeader}>
          <View style={styles.courseHeaderTop}>
            <Text style={styles.courseTitle}>{course.title}</Text>
            <View style={styles.courseBadge}>
              <Ionicons
                name={isActive ? "checkmark-circle" : "close-circle"}
                size={16}
                color={isActive ? Colors.success : Colors.danger}
              />
              <Text
                style={[
                  styles.courseStatus,
                  { color: isActive ? Colors.success : Colors.danger },
                ]}
              >
                {isActive ? "فعال" : "غیرفعال"}
              </Text>
            </View>
          </View>

          <View style={styles.courseMeta}>
            <View style={styles.metaItem}>
              <Ionicons name="book" size={16} color={Colors.textSecondary} />
              <Text style={styles.metaText}>{course.subject || "عمومی"}</Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="time" size={16} color={Colors.textSecondary} />
              <Text style={styles.metaText}>{course.duration || 0} ساعت</Text>
            </View>
          </View>
        </View>

        {/* Stats — real data only */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Ionicons name="people" size={24} color={Colors.primary} />
            <Text style={styles.statValue}>{course.student_count || 0}</Text>
            <Text style={styles.statLabel}>دانش‌آموز</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="play-circle" size={24} color={Colors.info} />
            <Text style={styles.statValue}>{lessons.length}</Text>
            <Text style={styles.statLabel}>درس</Text>
          </View>
        </View>

        {/* Lessons Section — NEW */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>درس‌های دوره</Text>
            <TouchableOpacity onPress={handleEdit}>
              <Text style={styles.linkText}>مدیریت درس‌ها</Text>
            </TouchableOpacity>
          </View>

          {lessons.length === 0 ? (
            <View style={styles.emptyLessons}>
              <Ionicons
                name="play-circle-outline"
                size={48}
                color={Colors.textSecondary}
              />
              <Text style={styles.emptyLessonsText}>
                هنوز درسی اضافه نشده است
              </Text>
              <TouchableOpacity
                style={styles.emptyLessonBtn}
                onPress={handleEdit}
              >
                <Ionicons name="add" size={18} color="#fff" />
                <Text style={styles.emptyLessonBtnText}>افزودن درس</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.lessonsList}>
              {[...lessons]
                .sort((a, b) => (a.order || 0) - (b.order || 0))
                .map((lesson, index) => (
                  <TouchableOpacity
                    key={lesson.id || index}
                    style={styles.lessonRow}
                    onPress={handleEdit}
                  >
                    <View style={styles.lessonOrder}>
                      <Text style={styles.lessonOrderText}>
                        {lesson.order || index + 1}
                      </Text>
                    </View>
                    <View style={styles.lessonInfo}>
                      <Text style={styles.lessonTitle} numberOfLines={1}>
                        {lesson.title}
                      </Text>
                      <View style={styles.lessonMeta}>
                        <Ionicons
                          name="time-outline"
                          size={12}
                          color={Colors.textSecondary}
                        />
                        <Text style={styles.lessonMetaText}>
                          {lesson.duration || 0} دقیقه
                        </Text>
                        {lesson.isFree && (
                          <View style={styles.freeBadge}>
                            <Text style={styles.freeBadgeText}>رایگان</Text>
                          </View>
                        )}
                      </View>
                    </View>
                    <Ionicons
                      name="chevron-back"
                      size={18}
                      color={Colors.textSecondary}
                    />
                  </TouchableOpacity>
                ))}
            </View>
          )}
        </View>

        {/* Description */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>توضیحات دوره</Text>
          <Text style={styles.courseDescription}>
            {course.description || "توضیحاتی ثبت نشده است."}
          </Text>
        </View>

        {/* Objectives */}
        {course.objectives && course.objectives.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>اهداف یادگیری</Text>
            <View style={styles.list}>
              {course.objectives.map((objective, index) => (
                <View key={index} style={styles.listItem}>
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={Colors.success}
                  />
                  <Text style={styles.listText}>{objective.text}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Requirements */}
        {course.requirements && course.requirements.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>پیش‌نیازها</Text>
            <View style={styles.list}>
              {course.requirements.map((requirement, index) => (
                <View key={index} style={styles.listItem}>
                  <Ionicons
                    name="alert-circle"
                    size={16}
                    color={Colors.warning}
                  />
                  <Text style={styles.listText}>{requirement.text}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Management */}
        <View style={styles.section}>
          <View style={styles.actionSection}>
            <Text style={styles.sectionTitle}>مدیریت دوره</Text>
            <View style={styles.toggleContainer}>
              <Text style={styles.toggleLabel}>وضعیت</Text>
              <Switch
                value={isActive}
                onValueChange={handleToggleStatus}
                disabled={toggling}
                trackColor={{ false: Colors.border, true: Colors.primary }}
              />
            </View>
          </View>

          <View style={styles.actionsGrid}>
            <TouchableOpacity style={styles.actionButton} onPress={handleManage}>
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: "rgba(59, 130, 246, 0.1)" },
                ]}
              >
                <Ionicons name="settings" size={22} color={Colors.primary} />
              </View>
              <Text style={styles.actionText}>مدیریت دوره</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionButton}
              onPress={() =>
                router.push(
                  `/(teacher)/assignment/create?course=${id}` as any
                )
              }
            >
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: "rgba(16, 185, 129, 0.1)" },
                ]}
              >
                <Ionicons
                  name="document-text"
                  size={22}
                  color={Colors.success}
                />
              </View>
              <Text style={styles.actionText}>تکلیف جدید</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionButton}
              onPress={() =>
                router.push(`/(teacher)/exam/create?course=${id}` as any)
              }
            >
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: "rgba(245, 158, 11, 0.1)" },
                ]}
              >
                <Ionicons name="clipboard" size={22} color={Colors.warning} />
              </View>
              <Text style={styles.actionText}>آزمون جدید</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton} onPress={handleEdit}>
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: "rgba(139, 92, 246, 0.1)" },
                ]}
              >
                <Ionicons name="create" size={22} color="#8B5CF6" />
              </View>
              <Text style={styles.actionText}>ویرایش دوره</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Danger Zone */}
        <View style={styles.dangerZone}>
          <Text style={styles.dangerZoneTitle}>منطقه خطر</Text>
          <Text style={styles.dangerZoneDescription}>
            این عملیات قابل بازگشت نیستند.
          </Text>
          <TouchableOpacity style={styles.deleteButton} onPress={handleDelete}>
            <Ionicons name="trash" size={20} color="#fff" />
            <Text style={styles.deleteButtonText}>حذف دوره</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: Colors.textSecondary },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  errorText: { fontSize: 18, color: Colors.text, marginTop: 16 },
  headerActions: { flexDirection: "row", gap: 12 },
  headerIcon: { padding: 4 },
  content: { flex: 1 },
  courseImage: { width: "100%", height: 200, backgroundColor: Colors.border },
  courseHeader: {
    padding: 20,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  courseHeaderTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  courseTitle: { fontSize: 20, fontWeight: "bold", color: Colors.text, flex: 1 },
  courseBadge: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 8 },
  courseStatus: { fontSize: 14, fontWeight: "500" },
  courseMeta: { flexDirection: "row", gap: 16 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: Colors.textSecondary },
  statsGrid: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: { fontSize: 20, fontWeight: "bold", color: Colors.text, marginTop: 8, marginBottom: 4 },
  statLabel: { fontSize: 12, color: Colors.textSecondary },
  section: {
    padding: 20,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: "bold", color: Colors.text, marginBottom: 12 },
  linkText: { fontSize: 14, color: Colors.primary, fontWeight: "500" },
  emptyLessons: { alignItems: "center", paddingVertical: 24 },
  emptyLessonsText: { fontSize: 14, color: Colors.textSecondary, marginTop: 12, marginBottom: 16 },
  emptyLessonBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  emptyLessonBtnText: { color: "#fff", fontSize: 14, fontWeight: "500" },
  lessonsList: { gap: 8 },
  lessonRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.background,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  lessonOrder: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  lessonOrderText: { color: "#fff", fontSize: 13, fontWeight: "bold" },
  lessonInfo: { flex: 1 },
  lessonTitle: { fontSize: 14, fontWeight: "600", color: Colors.text, marginBottom: 4 },
  lessonMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  lessonMetaText: { fontSize: 12, color: Colors.textSecondary },
  freeBadge: {
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 4,
  },
  freeBadgeText: { fontSize: 10, color: Colors.success, fontWeight: "bold" },
  courseDescription: { fontSize: 14, color: Colors.text, lineHeight: 24, textAlign: "justify" },
  list: { gap: 8 },
  listItem: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  listText: { fontSize: 14, color: Colors.text, lineHeight: 20, flex: 1 },
  actionSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  toggleContainer: { flexDirection: "row", alignItems: "center", gap: 8 },
  toggleLabel: { fontSize: 14, color: Colors.text },
  actionsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  actionButton: {
    width: "48%",
    alignItems: "center",
    backgroundColor: Colors.background,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  actionText: { fontSize: 12, color: Colors.text, fontWeight: "500", textAlign: "center" },
  dangerZone: {
    margin: 20,
    padding: 20,
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.danger,
  },
  dangerZoneTitle: { fontSize: 18, fontWeight: "bold", color: Colors.danger, marginBottom: 8 },
  dangerZoneDescription: { fontSize: 14, color: Colors.textSecondary, marginBottom: 16, lineHeight: 20 },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.danger,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  deleteButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});