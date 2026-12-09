/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/immutability */
// app/(teacher)/course/[id]/edit.tsx
import { Header } from "@/components/Header";
import { Colors } from "@/constants/Colors";
import { Lesson, teacherCoursesApi } from "@/src/config/teacherCoursesApi";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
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

// ── Where to send the user after a successful save ──
// Change this single constant if your teacher home route is different
// (e.g. "/(teacher)/home").
const HOME_ROUTE = "/(teacher)";

// ── Route of the lesson planner (manages lesson create/edit) ──
const LESSON_PLANNER_ROUTE = "/(teacher)/lesson-planner";

interface Subject {
  id: number;
  name: string;
}
interface Class {
  id: number;
  name: string;
}

export default function EditCourse() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    subject: "",
    duration: "",
    capacity: "",
    schedule: "",
    thumbnail: "",
    classId: null as number | null,
    is_active: true,
    objectives: [] as string[],
    requirements: [] as string[],
  });

  const [lessons, setLessons] = useState<Lesson[]>([]);

  // ── Attachments modal state ──
  const [showAttachmentsModal, setShowAttachmentsModal] = useState(false);
  const [attachLesson, setAttachLesson] = useState<Lesson | null>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  // ── Fetch course data ──
  const fetchCourseData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await teacherCoursesApi.getCourse(Number(id));
      if (response.success && response.data) {
        const course = response.data;
        setFormData({
          title: course.title || "",
          description: course.description || "",
          subject: course.subject || "",
          duration: course.duration?.toString() || "",
          capacity: (course as any).capacity?.toString() || "",
          schedule: course.schedule || "",
          thumbnail: course.thumbnail_url || "",
          classId: course.class_id,
          is_active: course.is_active,
          objectives: course.objectives?.map((obj: any) => obj.text) || [],
          requirements: course.requirements?.map((req: any) => req.text) || [],
        });
        setImage(course.thumbnail_url || "");
        await fetchCourseLessons();
      }
    } catch {
      Alert.alert("خطا", "مشکلی در دریافت اطلاعات دوره پیش آمد.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchCourseLessons = async () => {
    try {
      const res = await teacherCoursesApi.getCourseLessons(Number(id));
      if (res.success) setLessons(res.data || []);
    } catch {}
  };

  const fetchSubjectsAndClasses = async () => {
    try {
      const token = await AsyncStorage.getItem("auth_token");
      const [cRes, sRes] = await Promise.all([
        fetch(`${process.env.EXPO_PUBLIC_API_URL}/teacher/available-classes`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${process.env.EXPO_PUBLIC_API_URL}/teacher/subjects`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      const cJson = await cRes.json();
      const sJson = await sRes.json();
      setClasses(cJson.data || []);
      setSubjects(sJson.data || []);
    } catch {}
  };

  useEffect(() => {
    fetchCourseData();
    fetchSubjectsAndClasses();
  }, [fetchCourseData]);

  // ── Image picker for course thumbnail ──
  const handleImagePick = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });
      if (!result.canceled) {
        setImage(result.assets[0].uri);
        setFormData((prev) => ({ ...prev, thumbnail: result.assets[0].uri }));
      }
    } catch {
      Alert.alert("خطا", "مشکلی در انتخاب تصویر پیش آمد.");
    }
  };

  // ── Navigation to the lesson planner (create / edit lessons there) ──
  const goToLessonPlanner = () => {
    router.push({
      pathname: LESSON_PLANNER_ROUTE,
      params: { courseId: String(id) },
    } as any);
  };

  const goToEditLesson = (lesson: Lesson) => {
    router.push({
      pathname: LESSON_PLANNER_ROUTE,
      params: { courseId: String(id), lessonId: String(lesson.id) },
    } as any);
  };

  const handleDeleteLesson = (lessonId: number) => {
    Alert.alert("حذف درس", "آیا از حذف این درس اطمینان دارید؟", [
      { text: "لغو", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: async () => {
          try {
            const r = await teacherCoursesApi.deleteLesson(lessonId);
            if (r.success) {
              setLessons((prev) => prev.filter((l) => l.id !== lessonId));
            }
          } catch {
            Alert.alert("خطا", "حذف ناموفق");
          }
        },
      },
    ]);
  };

  // ── Attachments management ──
  const openAttachments = async (lesson: Lesson) => {
    setAttachLesson(lesson);
    setAttachments([]);
    setShowAttachmentsModal(true);
    try {
      const r = await teacherCoursesApi.getLessonDetails(lesson.id!);
      if (r.success && r.data?.LessonAttachment) {
        setAttachments(r.data.LessonAttachment);
      } else if (r.success && r.data?.attachments) {
        setAttachments(r.data.attachments);
      }
    } catch {}
  };

  const handleAddAttachment = async () => {
    if (!attachLesson?.id) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["video/*", "audio/*", "application/pdf", "image/*"],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      if (!asset.uri) return;

      setUploadingAttachment(true);
      const up = await teacherCoursesApi.uploadMedia(
        asset.uri,
        asset.name || "file",
        asset.mimeType || "application/octet-stream",
      );
      if (up.success && up.url) {
        await teacherCoursesApi.addLessonAttachment(attachLesson.id, {
          title: asset.name || "فایل ضمیمه",
          type: up.type,
          url: up.url,
          fileSize: String(up.size || 0),
        });
        // reload
        await openAttachments(attachLesson);
      } else {
        Alert.alert("خطا", "آپلود فایل ناموفق بود");
      }
    } catch (e: any) {
      Alert.alert("خطا", e.message || "خطا");
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleDeleteAttachment = (attId: number) => {
    if (!attachLesson?.id) return;
    Alert.alert("حذف ضمیمه", "این فایل حذف شود؟", [
      { text: "لغو", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: async () => {
          try {
            await teacherCoursesApi.deleteLessonAttachment(
              attachLesson.id!,
              attId,
            );
            setAttachments((prev) => prev.filter((a) => a.id !== attId));
          } catch {
            Alert.alert("خطا", "حذف ناموفق");
          }
        },
      },
    ]);
  };

  // ── Objectives & requirements ──
  const handleAddItem = (type: "objectives" | "requirements") => {
    setFormData({ ...formData, [type]: [...formData[type], ""] });
  };
  const handleUpdateItem = (
    type: "objectives" | "requirements",
    index: number,
    value: string,
  ) => {
    const copy = [...formData[type]];
    copy[index] = value;
    setFormData({ ...formData, [type]: copy });
  };
  const handleRemoveItem = (
    type: "objectives" | "requirements",
    index: number,
  ) => {
    setFormData({
      ...formData,
      [type]: formData[type].filter((_, i) => i !== index),
    });
  };

  // ── Save course ──
  const handleSubmit = async () => {
    if (!formData.title.trim()) {
      Alert.alert("خطا", "عنوان دوره الزامی است");
      return;
    }
    setSaving(true);
    try {
      let thumbnailUrl = formData.thumbnail;
      if (image && image !== formData.thumbnail) {
        const up = await teacherCoursesApi.uploadImage(image);
        thumbnailUrl = up.url;
      }
      await teacherCoursesApi.updateCourse(Number(id), {
        title: formData.title,
        description: formData.description,
        subject: formData.subject,
        duration: parseInt(formData.duration) || 0,
        schedule: formData.schedule,
        capacity: formData.capacity ? parseInt(formData.capacity) : undefined,
        thumbnail: thumbnailUrl,
        classId: formData.classId,
        is_active: formData.is_active,
        objectives: formData.objectives
          .filter((o) => o.trim())
          .map((text) => ({ text })),
        requirements: formData.requirements
          .filter((r) => r.trim())
          .map((text) => ({ text })),
      } as any);

      // After editing → redirect to the HOME page only.
      Alert.alert("موفقیت", "ذخیره شد", [
        { text: "باشه", onPress: () => router.replace(HOME_ROUTE as any) },
      ]);
    } catch (e: any) {
      Alert.alert("خطا", e.message || "ذخیره ناموفق");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert("حذف دوره", "این عمل قابل بازگشت نیست", [
      { text: "لغو", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: async () => {
          try {
            await teacherCoursesApi.deleteCourse(Number(id));
            router.replace("/(teacher)/courses" as any);
          } catch {
            Alert.alert("خطا", "حذف ناموفق");
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <Header
          title="ویرایش دوره"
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

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Header
        title="ویرایش دوره"
        showBack
        onBackPress={() => router.back()}
        rightComponent={
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={goToLessonPlanner}
              style={{ padding: 4 }}
            >
              <Ionicons name="add-circle" size={24} color={Colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDelete} style={{ padding: 4 }}>
              <Ionicons name="trash-outline" size={24} color={Colors.danger} />
            </TouchableOpacity>
          </View>
        }
      />
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Thumbnail */}
        <View style={styles.imageSection}>
          <Text style={styles.sectionTitle}>تصویر دوره</Text>
          <TouchableOpacity
            style={styles.imagePicker}
            onPress={handleImagePick}
          >
            {image ? (
              <Image source={{ uri: image }} style={styles.selectedImage} />
            ) : (
              <View style={styles.imagePlaceholder}>
                <Ionicons
                  name="image-outline"
                  size={40}
                  color={Colors.textSecondary}
                />
                <Text style={styles.imagePlaceholderText}>انتخاب تصویر</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Lessons — add/edit now happens in the lesson planner */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>درس‌های دوره</Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={goToLessonPlanner}
            >
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.addButtonText}>درس جدید</Text>
            </TouchableOpacity>
          </View>

          {lessons.length === 0 ? (
            <View style={styles.emptyLessons}>
              <Ionicons
                name="play-circle-outline"
                size={56}
                color={Colors.textSecondary}
              />
              <Text style={styles.emptyLessonsText}>
                هنوز درسی اضافه نکرده‌اید
              </Text>
              <TouchableOpacity
                style={styles.addFirstButton}
                onPress={goToLessonPlanner}
              >
                <Text style={styles.addFirstButtonText}>
                  اضافه کردن اولین درس
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.lessonsContainer}>
              {[...lessons]
                .sort((a, b) => (a.order || 0) - (b.order || 0))
                .map((lesson, index) => (
                  <View key={lesson.id || index} style={styles.lessonItem}>
                    <View style={styles.lessonContent}>
                      <View style={styles.lessonHeader}>
                        <View style={styles.lessonOrder}>
                          <Text style={styles.lessonOrderText}>
                            {lesson.order || index + 1}
                          </Text>
                        </View>
                        <Text style={styles.lessonTitle} numberOfLines={1}>
                          {lesson.title}
                        </Text>
                        {lesson.isFree && (
                          <View style={styles.freeBadge}>
                            <Text style={styles.freeBadgeText}>رایگان</Text>
                          </View>
                        )}
                      </View>
                      {lesson.description ? (
                        <Text
                          style={styles.lessonDescription}
                          numberOfLines={2}
                        >
                          {lesson.description}
                        </Text>
                      ) : null}
                      <View style={styles.lessonFooter}>
                        <View style={styles.lessonMeta}>
                          <Ionicons
                            name="time-outline"
                            size={14}
                            color={Colors.textSecondary}
                          />
                          <Text style={styles.lessonMetaText}>
                            {lesson.duration || 0} دقیقه
                          </Text>
                        </View>
                        <View style={styles.lessonActions}>
                          <TouchableOpacity
                            style={styles.lessonAction}
                            onPress={() => openAttachments(lesson)}
                          >
                            <Ionicons
                              name="attach"
                              size={18}
                              color={Colors.warning}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.lessonAction}
                            onPress={() => goToEditLesson(lesson)}
                          >
                            <Ionicons
                              name="create-outline"
                              size={18}
                              color={Colors.primary}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.lessonAction}
                            onPress={() =>
                              lesson.id && handleDeleteLesson(lesson.id)
                            }
                          >
                            <Ionicons
                              name="trash-outline"
                              size={18}
                              color={Colors.danger}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  </View>
                ))}
            </View>
          )}
        </View>

        {/* Basic info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>اطلاعات اصلی</Text>
          <View style={styles.formGroup}>
            <Text style={styles.label}>عنوان دوره *</Text>
            <TextInput
              style={styles.input}
              value={formData.title}
              onChangeText={(text) =>
                setFormData((p) => ({ ...p, title: text }))
              }
              placeholder="عنوان"
            />
          </View>
          <View style={styles.formGroup}>
            <Text style={styles.label}>توضیحات *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={formData.description}
              onChangeText={(text) =>
                setFormData((p) => ({ ...p, description: text }))
              }
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>
          <View style={styles.formGroup}>
            <Text style={styles.label}>موضوع</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.chipContainer}>
                {subjects.map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={[
                      styles.chip,
                      formData.subject === s.name && styles.chipSelected,
                    ]}
                    onPress={() =>
                      setFormData((p) => ({ ...p, subject: s.name }))
                    }
                  >
                    <Text
                      style={[
                        styles.chipText,
                        formData.subject === s.name && styles.chipTextSelected,
                      ]}
                    >
                      {s.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>
          <View style={styles.formGroup}>
            <Text style={styles.label}>مدت دوره (ساعت)</Text>
            <TextInput
              style={styles.input}
              value={formData.duration}
              onChangeText={(text) =>
                setFormData((p) => ({ ...p, duration: text }))
              }
              keyboardType="numeric"
            />
          </View>
        </View>

        {/* Objectives & Requirements */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>محتوای دوره</Text>
          <View style={styles.formGroup}>
            <Text style={styles.label}>اهداف یادگیری</Text>
            {formData.objectives.map((obj, i) => (
              <View key={i} style={styles.listItem}>
                <TextInput
                  style={[styles.input, styles.listInput]}
                  value={obj}
                  onChangeText={(t) => handleUpdateItem("objectives", i, t)}
                  placeholder={`هدف ${i + 1}`}
                />
                {formData.objectives.length > 1 && (
                  <TouchableOpacity
                    style={styles.removeItemButton}
                    onPress={() => handleRemoveItem("objectives", i)}
                  >
                    <Ionicons name="close" size={20} color={Colors.danger} />
                  </TouchableOpacity>
                )}
              </View>
            ))}
            <TouchableOpacity
              style={styles.addItemButton}
              onPress={() => handleAddItem("objectives")}
            >
              <Ionicons name="add" size={18} color={Colors.primary} />
              <Text style={styles.addItemText}>افزودن هدف</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>پیش‌نیازها</Text>
            {formData.requirements.map((req, i) => (
              <View key={i} style={styles.listItem}>
                <TextInput
                  style={[styles.input, styles.listInput]}
                  value={req}
                  onChangeText={(t) => handleUpdateItem("requirements", i, t)}
                  placeholder={`پیش‌نیاز ${i + 1}`}
                />
                {formData.requirements.length > 1 && (
                  <TouchableOpacity
                    style={styles.removeItemButton}
                    onPress={() => handleRemoveItem("requirements", i)}
                  >
                    <Ionicons name="close" size={20} color={Colors.danger} />
                  </TouchableOpacity>
                )}
              </View>
            ))}
            <TouchableOpacity
              style={styles.addItemButton}
              onPress={() => handleAddItem("requirements")}
            >
              <Ionicons name="add" size={18} color={Colors.primary} />
              <Text style={styles.addItemText}>افزودن پیش‌نیاز</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Status */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تنظیمات</Text>
          <View style={styles.toggleGroup}>
            <View style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>فعال‌سازی دوره</Text>
              <Switch
                value={formData.is_active}
                onValueChange={(v) =>
                  setFormData((p) => ({ ...p, is_active: v }))
                }
                trackColor={{ false: "#767577", true: Colors.success }}
              />
            </View>
            <Text style={styles.toggleDescription}>
              دوره غیرفعال برای دانش‌آموزان نمایش داده نمی‌شود
            </Text>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.button, styles.cancelButton]}
            onPress={() => router.back()}
          >
            <Text style={styles.cancelButtonText}>لغو</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.button,
              styles.submitButton,
              (saving || uploadingImage) && styles.submitButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={saving || uploadingImage}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="save" size={20} color="#fff" />
            )}
            <Text style={styles.submitButtonText}>
              {saving ? "در حال ذخیره..." : "ذخیره"}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ═══ Attachments Modal (kept; lessons are managed in lesson-planner) ═══ */}
      <Modal
        visible={showAttachmentsModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAttachmentsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                ضمائم: {attachLesson?.title}
              </Text>
              <TouchableOpacity onPress={() => setShowAttachmentsModal(false)}>
                <Ionicons name="close" size={24} color={Colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              {attachments.length === 0 ? (
                <View style={styles.emptyAttach}>
                  <Ionicons
                    name="attach"
                    size={48}
                    color={Colors.textSecondary}
                  />
                  <Text style={styles.emptyAttachText}>هیچ ضمیمه‌ای نیست</Text>
                </View>
              ) : (
                attachments.map((att) => (
                  <View key={att.id} style={styles.attachRow}>
                    <Ionicons
                      name={
                        att.type === "VIDEO"
                          ? "videocam"
                          : att.type === "AUDIO"
                            ? "musical-notes"
                            : att.type === "PDF"
                              ? "document-text"
                              : "image"
                      }
                      size={24}
                      color={Colors.primary}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.attachTitle} numberOfLines={1}>
                        {att.title}
                      </Text>
                      <Text style={styles.attachMeta}>{att.type}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDeleteAttachment(att.id)}
                      style={{ padding: 6 }}
                    >
                      <Ionicons name="trash" size={20} color={Colors.danger} />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalSaveButton]}
                onPress={handleAddAttachment}
                disabled={uploadingAttachment}
              >
                {uploadingAttachment ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="cloud-upload" size={20} color="#fff" />
                )}
                <Text style={styles.modalSaveButtonText}>
                  {uploadingAttachment ? "آپلود..." : "افزودن فایل"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  loadingText: { fontSize: 16, color: Colors.textSecondary },
  headerActions: { flexDirection: "row", gap: 8 },
  content: { flex: 1 },
  imageSection: {
    backgroundColor: Colors.card,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  section: {
    backgroundColor: Colors.card,
    marginTop: 16,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 18, fontWeight: "bold", color: Colors.text },
  imagePicker: {
    height: 180,
    backgroundColor: Colors.background,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.border,
    borderStyle: "dashed",
    overflow: "hidden",
  },
  selectedImage: { width: "100%", height: "100%", resizeMode: "cover" },
  imagePlaceholder: { flex: 1, justifyContent: "center", alignItems: "center" },
  imagePlaceholderText: { fontSize: 16, color: Colors.text, marginTop: 8 },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  addButtonText: { color: "#fff", fontSize: 13, fontWeight: "bold" },
  emptyLessons: { alignItems: "center", paddingVertical: 32 },
  emptyLessonsText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 12,
    marginBottom: 16,
  },
  addFirstButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  addFirstButtonText: { color: "#fff", fontSize: 14, fontWeight: "bold" },
  lessonsContainer: { gap: 10 },
  lessonItem: {
    backgroundColor: Colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: "hidden",
  },
  lessonContent: { padding: 12 },
  lessonHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  lessonOrder: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  lessonOrderText: { color: "#fff", fontSize: 12, fontWeight: "bold" },
  lessonTitle: { flex: 1, fontSize: 14, fontWeight: "600", color: Colors.text },
  freeBadge: {
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  freeBadgeText: { fontSize: 10, color: Colors.success, fontWeight: "bold" },
  lessonDescription: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 10,
    lineHeight: 18,
  },
  lessonFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  lessonMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  lessonMetaText: { fontSize: 12, color: Colors.textSecondary },
  lessonActions: { flexDirection: "row", gap: 4 },
  lessonAction: { padding: 6 },
  formGroup: { marginBottom: 18 },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 8,
  },
  input: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    color: Colors.text,
    textAlign: "right",
  },
  textArea: { minHeight: 100, textAlignVertical: "top" },
  chipContainer: { flexDirection: "row", gap: 8, paddingVertical: 8 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: Colors.background,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: { fontSize: 13, color: Colors.text },
  chipTextSelected: { color: "#fff", fontWeight: "bold" },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  listInput: { flex: 1 },
  removeItemButton: { padding: 8 },
  addItemButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    backgroundColor: "rgba(59, 130, 246, 0.1)",
    borderRadius: 8,
    gap: 8,
  },
  addItemText: { fontSize: 14, color: Colors.primary, fontWeight: "500" },
  toggleGroup: { marginBottom: 12 },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  toggleLabel: { fontSize: 14, fontWeight: "600", color: Colors.text },
  toggleDescription: { fontSize: 12, color: Colors.textSecondary },
  actions: { flexDirection: "row", padding: 16, gap: 12, marginTop: 16 },
  button: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 8,
    gap: 8,
  },
  cancelButton: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelButtonText: { fontSize: 16, color: Colors.text },
  submitButton: { backgroundColor: Colors.primary },
  submitButtonDisabled: { opacity: 0.5 },
  submitButtonText: { fontSize: 16, color: "#fff", fontWeight: "bold" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalContent: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    width: "100%",
    maxHeight: "85%",
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: { fontSize: 17, fontWeight: "bold", color: Colors.text, flex: 1 },
  modalBody: { padding: 16, maxHeight: 450 },
  modalFooter: {
    flexDirection: "row",
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  modalButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    borderRadius: 8,
    gap: 8,
  },
  modalSaveButton: { backgroundColor: Colors.primary },
  modalSaveButtonText: { fontSize: 14, color: "#fff", fontWeight: "bold" },
  // Attachments
  emptyAttach: { alignItems: "center", paddingVertical: 32 },
  emptyAttachText: { fontSize: 14, color: Colors.textSecondary, marginTop: 12 },
  attachRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    backgroundColor: Colors.card,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  attachTitle: { fontSize: 14, fontWeight: "600", color: Colors.text },
  attachMeta: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
});
