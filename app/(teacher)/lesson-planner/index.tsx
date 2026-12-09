// app/(teacher)/lesson-planner/create.tsx
import { Header } from "@/components/Header";
import { Colors } from "@/constants/Colors";
import { teacherCoursesApi } from "@/src/config/teacherCoursesApi";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Tab = "lesson" | "homework" | "exam";

interface Course {
  id: number;
  title: string;
}

interface Question {
  id?: number;
  text: string;
  type: "MCQ" | "SHORT";
  options: string[];
  answer: string;
  marks: number;
}

export default function CreateOrEditLessonScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();

  // ── Mode detection ──
  const lessonId = params.lessonId ? Number(params.lessonId) : null;
  const isEditMode = !!lessonId;

  // ── State ──
  const [tab, setTab] = useState<Tab>("lesson");
  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingData, setLoadingData] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  // ── Lesson form ──
  const [lessonForm, setLessonForm] = useState({
    courseId: params.courseId ? Number(params.courseId) : null,
    title: "",
    description: "",
    videoUrl: "",
    duration: "",
    order: 1,
    isFree: false,
  });

  // ── Homework form ──
  const [enableHomework, setEnableHomework] = useState(false);
  const [existingHomeworkId, setExistingHomeworkId] = useState<number | null>(
    null,
  );
  const [hwForm, setHwForm] = useState({
    title: "",
    description: "",
    dueDate: "",
    maxPoints: "20",
    isPublished: true,
  });

  // ── Exam form ──
  const [enableExam, setEnableExam] = useState(false);
  const [existingExamId, setExistingExamId] = useState<number | null>(null);
  const [examForm, setExamForm] = useState({
    title: "",
    description: "",
    duration: "30",
    totalMarks: "100",
    isPublished: false,
  });
  const [questions, setQuestions] = useState<Question[]>([]);

  const [showCourseModal, setShowCourseModal] = useState(false);

  // ═══════════════════════════════════════════════════════════
  // Load courses
  // ═══════════════════════════════════════════════════════════
  useEffect(() => {
    (async () => {
      try {
        const res = await teacherCoursesApi.getCourses();
        setCourses(res.data || []);
      } catch (e) {
        Alert.alert("خطا", "دریافت دوره‌ها ناموفق بود");
      } finally {
        setLoadingCourses(false);
      }
    })();
  }, []);

  // ═══════════════════════════════════════════════════════════
  // Load lesson data in edit mode
  // ═══════════════════════════════════════════════════════════
  useEffect(() => {
    if (!lessonId) return;
    (async () => {
      try {
        setLoadingData(true);
        const res = await teacherCoursesApi.getLessonDetails(lessonId);
        if (!res.success || !res.data) {
          Alert.alert("خطا", "درس یافت نشد");
          router.back();
          return;
        }
        const lesson = res.data;

        // 1. Lesson fields
        setLessonForm({
          courseId: lesson.courseId ?? null,
          title: lesson.title || "",
          description: lesson.description || "",
          videoUrl: lesson.videoUrl || "",
          duration: lesson.duration?.toString() || "",
          order: lesson.order ?? 1,
          isFree: !!lesson.isFree,
        });

        // 2. Homework (first assignment linked to lesson)
        const hw = Array.isArray(lesson.Assignment)
          ? lesson.Assignment[0]
          : null;
        if (hw) {
          setEnableHomework(true);
          setExistingHomeworkId(hw.id);
          setHwForm({
            title: hw.title || "",
            description: hw.description || "",
            dueDate: hw.dueDate
              ? new Date(hw.dueDate).toISOString().slice(0, 10)
              : "",
            maxPoints: hw.maxGrade?.toString() || "20",
            isPublished: hw.status === "PUBLISHED",
          });
        }

        // 3. Exam (first exam linked to lesson)
        const ex = Array.isArray(lesson.LessonExam)
          ? lesson.LessonExam[0]
          : null;
        if (ex) {
          setEnableExam(true);
          setExistingExamId(ex.id);
          setExamForm({
            title: ex.title || "",
            description: ex.description || "",
            duration: ex.duration?.toString() || "30",
            totalMarks: ex.totalMarks?.toString() || "100",
            isPublished: !!ex.isPublished,
          });
          setQuestions(
            (ex.LessonExamQuestion || []).map((q: any) => ({
              id: q.id,
              text: q.text || "",
              type: (q.type === "SHORT" ? "SHORT" : "MCQ") as "MCQ" | "SHORT",
              options: Array.isArray(q.options) ? q.options : ["", "", "", ""],
              answer: q.answer || "",
              marks: q.marks || 1,
            })),
          );
        }
      } catch (e: any) {
        Alert.alert("خطا", e.message || "بارگذاری اطلاعات درس ناموفق");
      } finally {
        setLoadingData(false);
      }
    })();
  }, [lessonId]);

  // ═══════════════════════════════════════════════════════════
  // Video upload
  // ═══════════════════════════════════════════════════════════
  const pickVideo = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["video/*"],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      if (!asset.uri) return;
      setUploadingVideo(true);
      const up = await teacherCoursesApi.uploadMedia(
        asset.uri,
        asset.name || "video.mp4",
        asset.mimeType || "video/mp4",
      );
      if (up.success && up.url) {
        setLessonForm((p) => ({ ...p, videoUrl: up.url }));
      } else {
        Alert.alert("خطا", "آپلود ویدیو ناموفق");
      }
    } catch (e: any) {
      Alert.alert("خطا", e.message);
    } finally {
      setUploadingVideo(false);
    }
  };

  // ═══════════════════════════════════════════════════════════
  // Question helpers
  // ═══════════════════════════════════════════════════════════
  const addQuestion = (type: "MCQ" | "SHORT") => {
    setQuestions((prev) => [
      ...prev,
      {
        text: "",
        type,
        options: type === "MCQ" ? ["", "", "", ""] : [],
        answer: "",
        marks: 1,
      },
    ]);
  };

  const updateQuestion = (idx: number, patch: Partial<Question>) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)),
    );
  };

  const updateOption = (qIdx: number, oIdx: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const opts = [...q.options];
        opts[oIdx] = value;
        return { ...q, options: opts };
      }),
    );
  };

  const removeQuestion = (idx: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  // ═══════════════════════════════════════════════════════════
  // SAVE (create OR edit)
  // ═══════════════════════════════════════════════════════════
  const handleSave = async () => {
    if (!lessonForm.courseId) {
      Alert.alert("خطا", "اول یک دوره انتخاب کنید");
      return;
    }
    if (!lessonForm.title.trim()) {
      Alert.alert("خطا", "عنوان درس الزامی است");
      return;
    }

    setSaving(true);
    try {
      // ── STEP 1: Save the lesson (create or update) ──
      let savedLessonId = lessonId;

      if (isEditMode && lessonId) {
        // Update existing
        const upd = await teacherCoursesApi.updateLesson(lessonId, {
          title: lessonForm.title,
          description: lessonForm.description,
          videoUrl: lessonForm.videoUrl,
          duration: parseInt(lessonForm.duration) || 0,
          order: lessonForm.order,
          isFree: lessonForm.isFree,
        } as any);
        if (!upd.success) {
          Alert.alert("خطا", "به‌روزرسانی درس ناموفق بود");
          return;
        }
      } else {
        // Create new
        const lessonRes = await teacherCoursesApi.createLesson(
          lessonForm.courseId,
          {
            title: lessonForm.title,
            description: lessonForm.description,
            videoUrl: lessonForm.videoUrl,
            duration: parseInt(lessonForm.duration) || 0,
            order: lessonForm.order,
            isFree: lessonForm.isFree,
          } as any,
        );
        if (!lessonRes.success || !lessonRes.data?.id) {
          Alert.alert("خطا", "ایجاد درس ناموفق بود");
          return;
        }
        savedLessonId = lessonRes.data.id;
      }

      // ── STEP 2: Homework (create if enabling for first time; update otherwise) ──
      if (enableHomework && hwForm.title.trim() && hwForm.dueDate.trim()) {
        try {
          if (existingHomeworkId) {
            // Update existing homework
            await teacherCoursesApi.updateAssignment(existingHomeworkId, {
              title: hwForm.title,
              description: hwForm.description,
              dueDate: hwForm.dueDate,
              max_points: parseInt(hwForm.maxPoints) || 20,
              is_published: hwForm.isPublished,
            });
          } else {
            // Create new homework
            const hwRes = await teacherCoursesApi.createLessonHomework(
              savedLessonId!,
              {
                title: hwForm.title,
                description: hwForm.description,
                dueDate: hwForm.dueDate,
                max_points: parseInt(hwForm.maxPoints) || 20,
                is_published: hwForm.isPublished,
              },
            );
            if (hwRes.success && hwRes.data?.id) {
              setExistingHomeworkId(hwRes.data.id);
            }
          }
        } catch (e: any) {
          console.error("Homework save failed:", e);
          Alert.alert(
            "هشدار",
            "ذخیره کارخانگی ناموفق بود: " + (e.message || ""),
          );
        }
      }

      // ── STEP 3: Exam (create if enabling for first time; update otherwise) ──
      if (enableExam && examForm.title.trim()) {
        try {
          if (existingExamId) {
            // Update existing exam
            await teacherCoursesApi.updateLessonExam(existingExamId, {
              title: examForm.title,
              description: examForm.description,
              duration: parseInt(examForm.duration) || 0,
              totalMarks: parseInt(examForm.totalMarks) || 100,
              isPublished: examForm.isPublished,
              questions: questions
                .filter((q) => q.text.trim())
                .map((q) => ({
                  text: q.text,
                  type: q.type,
                  options: q.options,
                  answer: q.answer,
                  marks: q.marks,
                })),
            });
          } else {
            // Create new exam
            const exRes = await teacherCoursesApi.createLessonExam(
              savedLessonId!,
              {
                title: examForm.title,
                description: examForm.description,
                duration: parseInt(examForm.duration) || 0,
                totalMarks: parseInt(examForm.totalMarks) || 100,
                isPublished: examForm.isPublished,
                questions: questions.filter((q) => q.text.trim()),
              },
            );
            if (exRes.success && exRes.data?.id) {
              setExistingExamId(exRes.data.id);
            }
          }
        } catch (e: any) {
          console.error("Exam save failed:", e);
          Alert.alert("هشدار", "ذخیره آزمون ناموفق بود: " + (e.message || ""));
        }
      }

      Alert.alert(
        "موفقیت",
        isEditMode ? "تغییرات با موفقیت ذخیره شد" : "درس با موفقیت ایجاد شد",
        [{ text: "باشه", onPress: () => router.back() }],
      );
    } catch (e: any) {
      Alert.alert("خطا", e.message || "ذخیره ناموفق");
    } finally {
      setSaving(false);
    }
  };

  const selectedCourse = courses.find((c) => c.id === lessonForm.courseId);

  // ── Loading states ──
  if (loadingCourses) {
    return (
      <SafeAreaView style={styles.container}>
        <Header
          title={isEditMode ? "ویرایش درس" : "درس جدید"}
          showBack
          onBackPress={() => router.back()}
        />
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (loadingData) {
    return (
      <SafeAreaView style={styles.container}>
        <Header title="ویرایش درس" showBack onBackPress={() => router.back()} />
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>در حال بارگذاری...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Header
        title={isEditMode ? "ویرایش درس" : "درس جدید"}
        showBack
        onBackPress={() => router.back()}
      />

      {/* Tabs */}
      <View style={styles.tabs}>
        <TabBtn
          icon="play-circle"
          label="درس"
          active={tab === "lesson"}
          onPress={() => setTab("lesson")}
        />
        <TabBtn
          icon="document-text"
          label="کارخانگی"
          active={tab === "homework"}
          onPress={() => setTab("homework")}
          badge={enableHomework ? "✓" : undefined}
        />
        <TabBtn
          icon="clipboard"
          label="آزمون"
          active={tab === "exam"}
          onPress={() => setTab("exam")}
          badge={enableExam ? "✓" : undefined}
        />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* ═══ TAB: LESSON ═══ */}
        {tab === "lesson" && (
          <>
            <Text style={styles.sectionTitle}>اطلاعات درس</Text>

            <View style={styles.formGroup}>
              <Text style={styles.label}>دوره *</Text>
              <TouchableOpacity
                style={[styles.selector, isEditMode && { opacity: 0.6 }]}
                onPress={() => !isEditMode && setShowCourseModal(true)}
                disabled={isEditMode}
              >
                <Text
                  style={[
                    styles.selectorText,
                    !selectedCourse && { color: Colors.textSecondary },
                  ]}
                >
                  {selectedCourse ? selectedCourse.title : "انتخاب دوره"}
                </Text>
                {!isEditMode && (
                  <Ionicons
                    name="chevron-down"
                    size={20}
                    color={Colors.textSecondary}
                  />
                )}
              </TouchableOpacity>
              {isEditMode && (
                <Text style={styles.hint}>
                  دوره قابل تغییر نیست — برای تغییر، درس را حذف و در دوره‌ی دیگر
                  بسازید
                </Text>
              )}
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>عنوان درس *</Text>
              <TextInput
                style={styles.input}
                value={lessonForm.title}
                onChangeText={(t) => setLessonForm((p) => ({ ...p, title: t }))}
                placeholder="مثال: مقدمه بر جبر"
                textAlign="right"
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>توضیحات</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={lessonForm.description}
                onChangeText={(t) =>
                  setLessonForm((p) => ({ ...p, description: t }))
                }
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                textAlign="right"
                placeholder="توضیحات کامل درس..."
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>ویدیو</Text>
              {lessonForm.videoUrl ? (
                <View style={styles.videoPreview}>
                  <Ionicons name="videocam" size={20} color={Colors.success} />
                  <Text style={styles.videoText} numberOfLines={1}>
                    {lessonForm.videoUrl.split("/").pop()}
                  </Text>
                  <TouchableOpacity
                    onPress={() =>
                      setLessonForm((p) => ({ ...p, videoUrl: "" }))
                    }
                  >
                    <Ionicons
                      name="close-circle"
                      size={22}
                      color={Colors.danger}
                    />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.uploadBtn}
                  onPress={pickVideo}
                  disabled={uploadingVideo}
                >
                  {uploadingVideo ? (
                    <>
                      <ActivityIndicator size="small" color={Colors.primary} />
                      <Text style={styles.uploadText}>در حال آپلود...</Text>
                    </>
                  ) : (
                    <>
                      <Ionicons
                        name="cloud-upload"
                        size={20}
                        color={Colors.primary}
                      />
                      <Text style={styles.uploadText}>آپلود ویدیو</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
              <Text style={styles.hint}>یا لینک را وارد کنید</Text>
              <TextInput
                style={styles.input}
                value={lessonForm.videoUrl}
                onChangeText={(t) =>
                  setLessonForm((p) => ({ ...p, videoUrl: t }))
                }
                placeholder="https://..."
                textAlign="right"
              />
            </View>

            <View style={styles.row}>
              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>مدت (دقیقه)</Text>
                <TextInput
                  style={styles.input}
                  value={lessonForm.duration}
                  onChangeText={(t) =>
                    setLessonForm((p) => ({ ...p, duration: t }))
                  }
                  keyboardType="numeric"
                  textAlign="right"
                />
              </View>
              <View style={{ width: 12 }} />
              <View style={[styles.formGroup, { flex: 1 }]}>
                <Text style={styles.label}>ترتیب</Text>
                <TextInput
                  style={styles.input}
                  value={lessonForm.order.toString()}
                  onChangeText={(t) =>
                    setLessonForm((p) => ({ ...p, order: parseInt(t) || 1 }))
                  }
                  keyboardType="numeric"
                  textAlign="right"
                />
              </View>
            </View>

            <View style={styles.toggleRow}>
              <Text style={styles.label}>درس رایگان</Text>
              <Switch
                value={lessonForm.isFree}
                onValueChange={(v) =>
                  setLessonForm((p) => ({ ...p, isFree: v }))
                }
                trackColor={{ false: "#767577", true: Colors.success }}
              />
            </View>
          </>
        )}

        {/* ═══ TAB: HOMEWORK ═══ */}
        {tab === "homework" && (
          <>
            <View style={styles.toggleRow}>
              <Text style={styles.sectionTitle}>کارخانگی برای این درس</Text>
              <Switch
                value={enableHomework}
                onValueChange={setEnableHomework}
                trackColor={{ false: "#767577", true: Colors.primary }}
              />
            </View>

            {existingHomeworkId && enableHomework && (
              <View style={styles.editBadge}>
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={Colors.primary}
                />
                <Text style={styles.editBadgeText}>
                  در حال ویرایش کارخانگی موجود
                </Text>
              </View>
            )}

            {!enableHomework ? (
              <View style={styles.emptyState}>
                <Ionicons
                  name="document-text-outline"
                  size={60}
                  color={Colors.textSecondary}
                />
                <Text style={styles.emptyText}>
                  برای افزودن کارخانگی به این درس، سوئیچ بالا را روشن کنید
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.formGroup}>
                  <Text style={styles.label}>عنوان کارخانگی *</Text>
                  <TextInput
                    style={styles.input}
                    value={hwForm.title}
                    onChangeText={(t) => setHwForm((p) => ({ ...p, title: t }))}
                    placeholder="مثال: تمرین فصل ۱"
                    textAlign="right"
                  />
                </View>
                <View style={styles.formGroup}>
                  <Text style={styles.label}>توضیحات</Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    value={hwForm.description}
                    onChangeText={(t) =>
                      setHwForm((p) => ({ ...p, description: t }))
                    }
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    textAlign="right"
                  />
                </View>
                <View style={styles.row}>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.label}>تاریخ تحویل *</Text>
                    <TextInput
                      style={styles.input}
                      value={hwForm.dueDate}
                      onChangeText={(t) =>
                        setHwForm((p) => ({ ...p, dueDate: t }))
                      }
                      placeholder="YYYY-MM-DD"
                      textAlign="right"
                    />
                    <Text style={styles.hint}>مثال: 2026-03-15</Text>
                  </View>
                  <View style={{ width: 12 }} />
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.label}>نمره کل</Text>
                    <TextInput
                      style={styles.input}
                      value={hwForm.maxPoints}
                      onChangeText={(t) =>
                        setHwForm((p) => ({ ...p, maxPoints: t }))
                      }
                      keyboardType="numeric"
                      textAlign="right"
                    />
                  </View>
                </View>
                <View style={styles.toggleRow}>
                  <Text style={styles.label}>انتشار برای دانش‌آموزان</Text>
                  <Switch
                    value={hwForm.isPublished}
                    onValueChange={(v) =>
                      setHwForm((p) => ({ ...p, isPublished: v }))
                    }
                    trackColor={{ false: "#767577", true: Colors.success }}
                  />
                </View>
              </>
            )}
          </>
        )}

        {/* ═══ TAB: EXAM ═══ */}
        {tab === "exam" && (
          <>
            <View style={styles.toggleRow}>
              <Text style={styles.sectionTitle}>آزمون برای این درس</Text>
              <Switch
                value={enableExam}
                onValueChange={setEnableExam}
                trackColor={{ false: "#767577", true: Colors.primary }}
              />
            </View>

            {existingExamId && enableExam && (
              <View style={styles.editBadge}>
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={Colors.primary}
                />
                <Text style={styles.editBadgeText}>
                  در حال ویرایش آزمون موجود ({questions.length} سوال)
                </Text>
              </View>
            )}

            {!enableExam ? (
              <View style={styles.emptyState}>
                <Ionicons
                  name="clipboard-outline"
                  size={60}
                  color={Colors.textSecondary}
                />
                <Text style={styles.emptyText}>
                  برای افزودن آزمون، سوئیچ بالا را روشن کنید
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.formGroup}>
                  <Text style={styles.label}>عنوان آزمون *</Text>
                  <TextInput
                    style={styles.input}
                    value={examForm.title}
                    onChangeText={(t) =>
                      setExamForm((p) => ({ ...p, title: t }))
                    }
                    placeholder="مثال: آزمون فصل ۱"
                    textAlign="right"
                  />
                </View>
                <View style={styles.formGroup}>
                  <Text style={styles.label}>توضیحات</Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    value={examForm.description}
                    onChangeText={(t) =>
                      setExamForm((p) => ({ ...p, description: t }))
                    }
                    multiline
                    numberOfLines={2}
                    textAlignVertical="top"
                    textAlign="right"
                  />
                </View>
                <View style={styles.row}>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.label}>مدت (دقیقه)</Text>
                    <TextInput
                      style={styles.input}
                      value={examForm.duration}
                      onChangeText={(t) =>
                        setExamForm((p) => ({ ...p, duration: t }))
                      }
                      keyboardType="numeric"
                      textAlign="right"
                    />
                  </View>
                  <View style={{ width: 12 }} />
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.label}>کل نمره</Text>
                    <TextInput
                      style={styles.input}
                      value={examForm.totalMarks}
                      onChangeText={(t) =>
                        setExamForm((p) => ({ ...p, totalMarks: t }))
                      }
                      keyboardType="numeric"
                      textAlign="right"
                    />
                  </View>
                </View>

                <View style={styles.questionHeader}>
                  <Text style={styles.sectionTitle}>
                    سوالات ({questions.length})
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TouchableOpacity
                      style={styles.addQBntn}
                      onPress={() => addQuestion("MCQ")}
                    >
                      <Ionicons name="add" size={16} color="#fff" />
                      <Text style={styles.addQText}>MCQ</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.addQBntn,
                        { backgroundColor: Colors.warning },
                      ]}
                      onPress={() => addQuestion("SHORT")}
                    >
                      <Ionicons name="add" size={16} color="#fff" />
                      <Text style={styles.addQText}>تشریحی</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {questions.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Ionicons
                      name="help-circle-outline"
                      size={50}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.emptyText}>هنوز سوالی اضافه نشده</Text>
                  </View>
                ) : (
                  questions.map((q, qIdx) => (
                    <View key={qIdx} style={styles.questionCard}>
                      <View style={styles.qHeader}>
                        <Text style={styles.qBadge}>
                          سوال {qIdx + 1} —{" "}
                          {q.type === "MCQ" ? "چندگزینه‌ای" : "تشریحی"}
                        </Text>
                        <TouchableOpacity onPress={() => removeQuestion(qIdx)}>
                          <Ionicons
                            name="trash"
                            size={18}
                            color={Colors.danger}
                          />
                        </TouchableOpacity>
                      </View>

                      <TextInput
                        style={styles.input}
                        value={q.text}
                        onChangeText={(t) => updateQuestion(qIdx, { text: t })}
                        placeholder="متن سوال"
                        textAlign="right"
                      />

                      {q.type === "MCQ" && (
                        <>
                          <Text style={[styles.label, { marginTop: 8 }]}>
                            گزینه‌ها
                          </Text>
                          {q.options.map((opt, oIdx) => (
                            <View key={oIdx} style={styles.optionRow}>
                              <TouchableOpacity
                                onPress={() =>
                                  updateQuestion(qIdx, { answer: opt })
                                }
                                style={[
                                  styles.correctDot,
                                  q.answer === opt &&
                                    opt !== "" &&
                                    styles.correctDotActive,
                                ]}
                              >
                                {q.answer === opt && opt !== "" && (
                                  <Ionicons
                                    name="checkmark"
                                    size={12}
                                    color="#fff"
                                  />
                                )}
                              </TouchableOpacity>
                              <TextInput
                                style={[styles.input, { flex: 1 }]}
                                value={opt}
                                onChangeText={(t) =>
                                  updateOption(qIdx, oIdx, t)
                                }
                                placeholder={`گزینه ${oIdx + 1}`}
                                textAlign="right"
                              />
                            </View>
                          ))}
                          <Text style={styles.hint}>
                            دایره‌ی کنار گزینه، پاسخ صحیح را مشخص می‌کند
                          </Text>
                        </>
                      )}

                      {q.type === "SHORT" && (
                        <TextInput
                          style={[styles.input, { marginTop: 8 }]}
                          value={q.answer}
                          onChangeText={(t) =>
                            updateQuestion(qIdx, { answer: t })
                          }
                          placeholder="پاسخ صحیح (اختیاری)"
                          textAlign="right"
                        />
                      )}

                      <View style={styles.row}>
                        <Text style={styles.label}>نمره این سوال</Text>
                        <TextInput
                          style={[styles.input, { width: 80 }]}
                          value={q.marks.toString()}
                          onChangeText={(t) =>
                            updateQuestion(qIdx, { marks: parseInt(t) || 1 })
                          }
                          keyboardType="numeric"
                          textAlign="center"
                        />
                      </View>
                    </View>
                  ))
                )}

                <View style={styles.toggleRow}>
                  <Text style={styles.label}>انتشار آزمون</Text>
                  <Switch
                    value={examForm.isPublished}
                    onValueChange={(v) =>
                      setExamForm((p) => ({ ...p, isPublished: v }))
                    }
                    trackColor={{ false: "#767577", true: Colors.success }}
                  />
                </View>
              </>
            )}
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.btn, styles.cancelBtn]}
          onPress={() => router.back()}
        >
          <Text style={styles.cancelText}>لغو</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, styles.saveBtn, saving && { opacity: 0.5 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons
              name={isEditMode ? "save" : "checkmark"}
              size={20}
              color="#fff"
            />
          )}
          <Text style={styles.saveText}>
            {saving
              ? "در حال ذخیره..."
              : isEditMode
                ? "ذخیره تغییرات"
                : "ذخیره"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Course picker (create mode only) */}
      <Modal
        visible={showCourseModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCourseModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>انتخاب دوره</Text>
              <TouchableOpacity onPress={() => setShowCourseModal(false)}>
                <Ionicons name="close" size={24} color={Colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 400 }}>
              {courses.length === 0 ? (
                <Text style={styles.emptyText}>دوره‌ای ندارید</Text>
              ) : (
                courses.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.courseRow}
                    onPress={() => {
                      setLessonForm((p) => ({ ...p, courseId: c.id }));
                      setShowCourseModal(false);
                    }}
                  >
                    <Text style={styles.courseTitle}>{c.title}</Text>
                    {lessonForm.courseId === c.id && (
                      <Ionicons
                        name="checkmark"
                        size={20}
                        color={Colors.primary}
                      />
                    )}
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function TabBtn({
  icon,
  label,
  active,
  onPress,
  badge,
}: {
  icon: any;
  label: string;
  active: boolean;
  onPress: () => void;
  badge?: string;
}) {
  return (
    <TouchableOpacity
      style={[styles.tabBtn, active && styles.tabBtnActive]}
      onPress={onPress}
    >
      <Ionicons
        name={icon}
        size={18}
        color={active ? Colors.primary : Colors.textSecondary}
      />
      <Text style={[styles.tabText, active && styles.tabTextActive]}>
        {label}
        {badge ? ` ${badge}` : ""}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  loadingBox: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, color: Colors.textSecondary },
  tabs: {
    flexDirection: "row",
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabBtnActive: { borderBottomColor: Colors.primary },
  tabText: { fontSize: 13, color: Colors.textSecondary },
  tabTextActive: { color: Colors.primary, fontWeight: "600" },
  content: { flex: 1, padding: 16 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 8,
  },
  input: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    color: Colors.text,
  },
  textArea: { minHeight: 90, textAlignVertical: "top" },
  formGroup: { marginBottom: 16 },
  row: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  selector: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 14,
  },
  selectorText: { fontSize: 15, color: Colors.text },
  hint: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 4,
    marginBottom: 6,
  },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    backgroundColor: "rgba(59,130,246,0.1)",
    borderRadius: 8,
    gap: 8,
    marginBottom: 8,
  },
  uploadText: { color: Colors.primary, fontWeight: "600", fontSize: 14 },
  videoPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    backgroundColor: "rgba(16,185,129,0.1)",
    borderRadius: 8,
    marginBottom: 8,
  },
  videoText: { flex: 1, color: Colors.text, fontSize: 13 },
  emptyState: { alignItems: "center", paddingVertical: 30 },
  emptyText: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: 12,
  },
  editBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 10,
    backgroundColor: "rgba(59,130,246,0.1)",
    borderRadius: 8,
    marginBottom: 14,
  },
  editBadgeText: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: "600",
  },
  questionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    marginBottom: 12,
  },
  addQBntn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  addQText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  questionCard: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  qHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  qBadge: { fontSize: 12, fontWeight: "600", color: Colors.primary },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  correctDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.border,
    justifyContent: "center",
    alignItems: "center",
  },
  correctDotActive: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  footer: {
    flexDirection: "row",
    padding: 16,
    gap: 12,
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  btn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 15,
    borderRadius: 8,
    gap: 6,
  },
  cancelBtn: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelText: { fontSize: 15, color: Colors.text, fontWeight: "600" },
  saveBtn: { backgroundColor: Colors.primary },
  saveText: { fontSize: 15, color: "#fff", fontWeight: "bold" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: "70%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: "bold", color: Colors.text },
  courseRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
    backgroundColor: Colors.card,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  courseTitle: { fontSize: 15, color: Colors.text },
});
